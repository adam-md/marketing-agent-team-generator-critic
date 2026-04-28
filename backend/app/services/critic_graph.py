"""
Critic LangGraph workflow (Phase 2).

Completely separate from the existing services/agent.py graph.
Implements a Generator → Critic loop:
  - Generator drafts a post for a single platform.
  - Critic scores the draft against platform best-practices.
  - If rejected and attempts < MAX_ATTEMPTS, loops back to Generator.
  - Otherwise saves the final draft to the 'campaigns' Supabase table
    with status='pending'.
"""
from __future__ import annotations

import logging
import uuid
from typing import Optional

from langgraph.graph import StateGraph, END
from pydantic import BaseModel, Field
from typing_extensions import TypedDict

from ..config import settings
from ..database import get_supabase
from .llm import llm_factory

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 3

# ---------------------------------------------------------------------------
# Graph state
# ---------------------------------------------------------------------------

class CriticState(TypedDict):
    platform: str
    prompt: str
    provider: str
    session_id: Optional[str]
    user_id: Optional[str]
    workspace_id: Optional[str]
    draft: str
    feedback: str
    verdict: str          # "approved" | "rejected"
    attempts: int
    task_id: Optional[str]
    error: Optional[str]


# ---------------------------------------------------------------------------
# Structured output schemas
# ---------------------------------------------------------------------------

class DraftOutput(BaseModel):
    content: str = Field(description="The drafted social media post text.")


class CriticOutput(BaseModel):
    verdict: str = Field(description="'approved' or 'rejected'.")
    feedback: str = Field(description="One-sentence rationale for the verdict.")


# ---------------------------------------------------------------------------
# Platform character limits
# ---------------------------------------------------------------------------

PLATFORM_LIMITS = {
    "linkedin": 700,
    "x": 280,
    "twitter": 280,
    "facebook": 500,
    "instagram": 300,
}

PLATFORM_TIPS = {
    "linkedin": "professional tone, no hashtag spam, value-led insight",
    "x": "punchy, under 280 chars, 1-2 hashtags max",
    "twitter": "punchy, under 280 chars, 1-2 hashtags max",
    "facebook": "conversational, encourages engagement, emojis optional",
    "instagram": "visual storytelling tone, 3-5 relevant hashtags",
}


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------

def generator_node(state: CriticState) -> dict:
    """Draft a post for the target platform."""
    if state.get("error"):
        return {}

    platform = state["platform"].lower()
    char_limit = PLATFORM_LIMITS.get(platform, 500)
    feedback = state.get("feedback", "")
    previous_draft = state.get("draft", "")
    attempts = state.get("attempts", 0)

    feedback_block = ""
    if feedback and previous_draft:
        feedback_block = (
            f"\n\nYour previous draft was REJECTED. Critic feedback: '{feedback}'\n"
            f"Previous draft:\n{previous_draft}\n"
            f"Fix the issues above in your new draft."
        )

    system = (
        f"You are an expert social media copywriter specialising in {platform}.\n"
        f"Write a single post. Max {char_limit} characters. "
        f"Style tips: {PLATFORM_TIPS.get(platform, '')}.\n"
        f"Output ONLY the post text — no labels, no quotation marks.{feedback_block}"
    )

    try:
        llm = llm_factory(state.get("provider", "gemini")).with_structured_output(DraftOutput)
        response: DraftOutput = llm.invoke([
            {"role": "system", "content": system},
            {"role": "user", "content": state["prompt"]},
        ])
        return {
            "draft": response.content,
            "attempts": attempts + 1,
        }
    except Exception as exc:
        logger.error(f"generator_node error: {exc}")
        error_msg = str(exc).lower()
        if "429" in error_msg or "quota" in error_msg or "exhausted" in error_msg or "too many requests" in error_msg:
            return {"error": "Gemini API Free Tier Limit Exceeded (429 Too Many Requests). Please wait a moment or use Llama 3 (Groq)."}
        return {"error": str(exc)}


def critic_node(state: CriticState) -> dict:
    """Evaluate the draft and return approved/rejected + feedback."""
    if state.get("error"):
        return {"verdict": "approved"}  # skip critic on error path

    platform = state["platform"].lower()
    char_limit = PLATFORM_LIMITS.get(platform, 500)
    draft = state.get("draft", "")

    system = (
        f"You are a strict social media quality reviewer for {platform}.\n"
        f"Evaluate the following post draft.\n"
        f"Reject it if ANY of these apply:\n"
        f"  - Exceeds {char_limit} characters\n"
        f"  - Off-brand, spammy, or factually misleading\n"
        f"  - Missing key message from the brief\n"
        f"  - Violates {platform} best practices: {PLATFORM_TIPS.get(platform, '')}\n"
        f"Output verdict as 'approved' or 'rejected' and one-sentence feedback."
    )

    try:
        llm = llm_factory(state.get("provider", "gemini")).with_structured_output(CriticOutput)
        response: CriticOutput = llm.invoke([
            {"role": "system", "content": system},
            {"role": "user", "content": f"Brief: {state['prompt']}\n\nDraft:\n{draft}"},
        ])
        return {
            "verdict": response.verdict.lower(),
            "feedback": response.feedback,
        }
    except Exception as exc:
        logger.error(f"critic_node error: {exc}")
        # On critic failure, approve to avoid infinite loop
        return {"verdict": "approved", "feedback": "Critic unavailable, auto-approved."}


def save_node(state: CriticState) -> dict:
    """Persist the final draft to the 'campaigns' Supabase table."""
    if state.get("error"):
        return {}

    supabase = get_supabase()
    task_id = state.get("task_id") or str(uuid.uuid4())

    row = {
        "task_id": task_id,
        "platform": state["platform"],
        "content": state.get("draft", ""),
        "status": "pending",
        "session_id": state.get("session_id"),
        "user_id": state.get("user_id"),
        "workspace_id": state.get("workspace_id"),
    }

    try:
        existing = (
            supabase.table("campaigns")
            .select("task_id")
            .eq("task_id", task_id)
            .execute()
        )
        if existing.data:
            supabase.table("campaigns").update(row).eq("task_id", task_id).execute()
        else:
            supabase.table("campaigns").insert(row).execute()
        return {"task_id": task_id}
    except Exception as exc:
        logger.error(f"save_node error: {exc}")
        return {"error": str(exc)}


# ---------------------------------------------------------------------------
# Routing
# ---------------------------------------------------------------------------

def should_loop(state: CriticState) -> str:
    """After critic: loop to generator or proceed to save."""
    if state.get("error"):
        return "save"
    if state.get("verdict") == "rejected" and state.get("attempts", 0) < MAX_ATTEMPTS:
        return "generator"
    return "save"


# ---------------------------------------------------------------------------
# Graph builder
# ---------------------------------------------------------------------------

def build_critic_graph():
    g = StateGraph(CriticState)
    g.add_node("generator", generator_node)
    g.add_node("critic", critic_node)
    g.add_node("save", save_node)

    g.set_entry_point("generator")
    g.add_edge("generator", "critic")
    g.add_conditional_edges("critic", should_loop, {"generator": "generator", "save": "save"})
    g.add_edge("save", END)

    return g.compile()


# Module-level singleton — compiled once, reused across requests
critic_graph = build_critic_graph()


# ---------------------------------------------------------------------------
# Public helper
# ---------------------------------------------------------------------------

async def run_critic_loop(
    *,
    platform: str,
    prompt: str,
    provider: str = "gemini",
    session_id: str | None = None,
    user_id: str | None = None,
    workspace_id: str | None = None,
    task_id: str | None = None,  # supply when regenerating an existing task
) -> CriticState:
    """
    Invoke the Generator→Critic graph synchronously in a thread pool.
    Returns the final state dict.
    """
    import asyncio

    initial: CriticState = {
        "platform": platform,
        "prompt": prompt,
        "provider": provider,
        "session_id": session_id,
        "user_id": user_id,
        "workspace_id": workspace_id,
        "draft": "",
        "feedback": "",
        "verdict": "",
        "attempts": 0,
        "task_id": task_id,
        "error": None,
    }

    final = await asyncio.to_thread(critic_graph.invoke, initial)
    return final
