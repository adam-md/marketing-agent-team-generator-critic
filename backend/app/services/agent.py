from typing import TypedDict, Optional
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from .llm import llm_factory
from .rag import query_context
from ..database import get_supabase
from tavily import TavilyClient
from ..config import settings
import uuid
import json
import logging
import re

logger = logging.getLogger(__name__)

class AgentState(TypedDict):
    prompt: str
    workspace_id: str
    user_id: str
    provider: str
    rag_context: str
    session_id: str
    web_context: str
    drafts: list[dict]
    error: Optional[str]

def retrieve_context(state: AgentState):
    try:
        context = query_context(state["workspace_id"], state["prompt"])
        return {"rag_context": context}
    except Exception as e:
        logger.error(f"Error in retrieve_context: {e}")
        return {"error": str(e), "rag_context": ""}

def web_search(state: AgentState):
    if not settings.TAVILY_API_KEY:
        logger.warning("No Tavily API Key set")
        return {"web_context": ""}
    
    try:
        provider = state.get("provider", "gemini")
        llm = llm_factory(provider)
        
        extraction_prompt = f"""You are a search engine optimization master.
Analyze this user task and generate an optimal Google search query (maximum 6 words) to retrieve the freshest statistics or data required for the task.
Output ONLY the raw search string. Do NOT use quotation marks. Do not output any conversational text! If you believe no web context is needed, output EXACTLY the phrase 'NO_SEARCH_NEEDED'.

Target Task: {state['prompt']}"""
        
        extracted_resp = llm.invoke([{"role": "user", "content": extraction_prompt}])
        search_query = str(extracted_resp.content).strip(' "\'\n\r')
        
        if "NO_SEARCH_NEEDED" in search_query or not search_query:
            return {"web_context": ""}
            
        client = TavilyClient(api_key=settings.TAVILY_API_KEY)
        response = client.search(query=search_query[:400], search_depth="basic", max_results=3)
        results = [res["content"] for res in response.get("results", [])]
        return {"web_context": "\n\n".join(results)}
    except Exception as e:
        logger.warning(f"Tavily web search failed: {e}")
        return {"web_context": ""}

from pydantic import BaseModel, Field

class Draft(BaseModel):
    platform: str = Field(description="'linkedin', 'x', 'facebook', or 'instagram'")
    content: str = Field(description="The generated social media text")

class DraftsResponse(BaseModel):
    drafts: list[Draft]

def generate_drafts(state: AgentState):
    if state.get("error"): return {}
    provider = state.get("provider", "gemini")
    llm = llm_factory(provider).with_structured_output(DraftsResponse)
    system_prompt = f"""You are an expert marketing assistant.
Based on the user's prompt, generate robust social media posts for 'linkedin', 'x', 'facebook', and 'instagram'.
Use the following documentation context (RAG):
{state.get('rag_context', '')}

Use the following web search context:
{state.get('web_context', '')}

Constraints:
- LinkedIn: max 700 characters
- X: max 280 characters
- Facebook: max 500 characters
- Instagram: max 300 characters

CRITICAL INSTRUCTION: You MUST use the provided tool/schema to format your response. Do NOT output raw conversational text, you must invoke the structured output function!
"""
    try:
        response = llm.invoke([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": state["prompt"]}
        ])
        if not response or not getattr(response, "drafts", None):
            return {"error": "Model refused to execute the structured output tool and returned a null response. Context window might be overloaded or output hallucinated."}
            
        drafts = [{"platform": d.platform, "content": d.content} for d in response.drafts]
        return {"drafts": drafts}
    except Exception as e:
        logger.error(f"Error in generate_drafts: {e}")
        return {"error": str(e)}

def persist_drafts(state: AgentState):
    supabase = get_supabase()
    drafts = state.get("drafts", [])
    session_id = state["session_id"]
    
    try:
        # Check sessions
        res = supabase.table("sessions").select("id").eq("id", session_id).execute()
        if not res.data:
            supabase.table("sessions").insert({
                "id": session_id,
                "workspace_id": state["workspace_id"],
                "user_id": state["user_id"],
                "title": state["prompt"][:50]
            }).execute()
        
        supabase.table("messages").insert([
            {"session_id": session_id, "role": "user", "content": {"text": state["prompt"]}},
            {"session_id": session_id, "role": "assistant", "content": {"drafts": drafts}}
        ]).execute()
        
        posts = []
        for d in drafts:
            posts.append({
                "id": str(uuid.uuid4()),
                "workspace_id": state["workspace_id"],
                "platform": d.get("platform", "linkedin"),
                "content": d.get("content", ""),
                "status": "draft"
            })
            
        if posts:
            supabase.table("posts").insert(posts).execute()
            
        return {"drafts": posts}
    except Exception as e:
        logger.error(f"persist_drafts error: {e}")
        return {"error": str(e)}

def build_graph(checkpointer: MemorySaver):
    graph = StateGraph(AgentState)
    graph.add_node("retrieve_context", retrieve_context)
    graph.add_node("web_search", web_search)
    graph.add_node("generate_drafts", generate_drafts)
    graph.add_node("persist_drafts", persist_drafts)
    
    graph.set_entry_point("retrieve_context")
    graph.add_edge("retrieve_context", "web_search")
    graph.add_edge("web_search", "generate_drafts")
    graph.add_edge("generate_drafts", "persist_drafts")
    graph.add_edge("persist_drafts", END)
    
    return graph.compile(checkpointer=checkpointer)
