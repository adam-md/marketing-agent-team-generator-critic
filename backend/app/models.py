"""
Pydantic schemas for request/response validation.
This project uses Supabase as the database; these models are NOT SQLAlchemy ORM
models. They represent the shape of data flowing through the API.

Existing Supabase tables (DO NOT rename/alter): posts, sessions, messages,
documents, workspaces, users.

New tables added in migration_phase1.sql: threads, chat_messages, campaigns.
"""

from __future__ import annotations

import enum
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Shared enums
# ---------------------------------------------------------------------------

class CampaignStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    posted = "posted"
    rejected = "rejected"
    failed = "failed"


class MessageRole(str, enum.Enum):
    human = "human"
    ai = "ai"
    tool = "tool"


# ---------------------------------------------------------------------------
# (read-only / reference — not altered)
# ---------------------------------------------------------------------------

class PostOut(BaseModel):
    """Mirrors the existing 'posts' Supabase table."""
    id: str
    workspace_id: str
    platform: str
    content: str
    status: str
    created_at: Optional[datetime] = None


class SessionOut(BaseModel):
    """Mirrors the existing 'sessions' Supabase table."""
    id: str
    workspace_id: str
    user_id: str
    title: Optional[str] = None
    created_at: Optional[datetime] = None



# --- Threads -----------------------------------------------------------------

class ThreadCreate(BaseModel):
    """Body when creating a new chat thread."""
    session_id: Optional[str] = None
    title: Optional[str] = None


class ThreadOut(BaseModel):
    """Row returned from the 'threads' table."""
    id: str
    session_id: Optional[str] = None
    title: Optional[str] = None
    created_at: Optional[datetime] = None


# --- Chat Messages -----------------------------------------------------------

class ChatMessageCreate(BaseModel):
    """Body when adding a message to a thread."""
    thread_id: str
    role: MessageRole
    content: str
    tool_call_id: Optional[str] = None
    tool_name: Optional[str] = None


class ChatMessageOut(BaseModel):
    """Row returned from the 'chat_messages' table."""
    id: str
    thread_id: str
    role: MessageRole
    content: str
    tool_call_id: Optional[str] = None
    tool_name: Optional[str] = None
    created_at: Optional[datetime] = None


# --- Campaigns ---------------------------------------------------------------

class CampaignCreate(BaseModel):
    """Body when scheduling a new campaign (post)."""
    platform: str = Field(..., description="e.g. 'linkedin', 'x', 'instagram', 'facebook'")
    content: str
    scheduled_time: Optional[datetime] = None
    session_id: Optional[str] = None


class CampaignUpdate(BaseModel):
    """Partial update for a campaign row."""
    content: Optional[str] = None
    status: Optional[CampaignStatus] = None
    scheduled_time: Optional[datetime] = None


class CampaignOut(BaseModel):
    """Row returned from the 'campaigns' table."""
    task_id: str
    platform: str
    content: str
    scheduled_time: Optional[datetime] = None
    status: CampaignStatus
    session_id: Optional[str] = None
    user_id: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
