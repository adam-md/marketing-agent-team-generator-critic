"""
v2 Campaigns router — mounted at /v2/campaigns.

Does NOT touch or import from routers/campaigns.py.
All persistence uses the new 'campaigns' Supabase table
(created in migration_phase1.sql).
"""
from __future__ import annotations

import asyncio
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import re
import json

from ..auth import verify_token
from ..database import get_supabase
from ..models import CampaignCreate, CampaignUpdate, CampaignOut, CampaignStatus
from ..services.critic_graph import run_critic_loop
from ..services.chat_graph import run_chat_v2
from langchain_core.messages import HumanMessage, AIMessage, BaseMessage

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v2/campaigns", tags=["v2-campaigns"])


# ---------------------------------------------------------------------------
# Request / Response bodies (local to this router)
# ---------------------------------------------------------------------------

class GenerateV2Request(BaseModel):
    prompt: str
    platform: str = "linkedin"
    provider: str = "gemini"
    session_id: Optional[str] = None
    scheduled_time: Optional[str] = None  # ISO-8601

class BatchGenerateRequest(BaseModel):
    prompt: str
    provider: str = "gemini"
    platforms: list[str] = ["linkedin", "x", "facebook", "instagram"]

class ChatRequest(BaseModel):
    message: str
    thread_id: Optional[str] = None
    provider: str = "gemini"
    use_web_search: bool = False

class ChatMessageOut(BaseModel):
    role: str
    content: str
    created_at: str

class ThreadOut(BaseModel):
    id: str
    title: str
    created_at: str


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_workspace(user_id: str) -> Optional[str]:
    """Reuse workspace resolution from existing pattern without importing campaigns.py."""
    supabase = get_supabase()
    res = supabase.table("users").select("workspace_id").eq("id", user_id).execute()
    if res.data:
        return res.data[0]["workspace_id"]
    # Create workspace if missing (mirrors existing routers/campaigns.py logic)
    wk = supabase.table("workspaces").insert({"name": "Default Workspace"}).execute()
    workspace_id = wk.data[0]["id"]
    supabase.table("users").insert({
        "id": user_id,
        "workspace_id": workspace_id,
        "role": "owner",
    }).execute()
    return workspace_id


# ---------------------------------------------------------------------------
# POST /v2/campaigns/generate
# ---------------------------------------------------------------------------

@router.post("/generate", response_model=CampaignOut)
async def generate_v2_campaign(
    request: GenerateV2Request,
    user=Depends(verify_token),
):
    """
    Run the Generator → Critic LangGraph loop for a single platform.
    Saves the result to the campaigns table with status='pending'.
    """
    workspace_id = _get_workspace(user.id)

    try:
        final = await asyncio.wait_for(
            run_critic_loop(
                platform=request.platform,
                prompt=request.prompt,
                provider=request.provider,
                session_id=request.session_id,
                user_id=user.id,
                workspace_id=workspace_id,
            ),
            timeout=60.0,
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Campaign generation timed out.")
    except Exception as exc:
        logger.error(f"generate_v2_campaign error: {exc}")
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "GRAPH_ERROR"})

    if final.get("error"):
        raise HTTPException(
            status_code=500,
            detail={"detail": final["error"], "error_code": "GRAPH_ERROR"},
        )

    task_id = final.get("task_id")
    if not task_id:
        raise HTTPException(status_code=500, detail={"detail": "Campaign was not persisted.", "error_code": "PERSIST_ERROR"})

    # Fetch and return the saved row
    supabase = get_supabase()
    row = supabase.table("campaigns").select("*").eq("task_id", task_id).single().execute()
    return row.data


@router.post("/batch")
async def generate_v2_campaign_batch(
    request: BatchGenerateRequest,
    user=Depends(verify_token),
):
    """
    Generate posts for multiple platforms in parallel using V2 logic.
    """
    workspace_id = _get_workspace(user.id)
    
    tasks = []
    for platform in request.platforms:
        tasks.append(
            run_critic_loop(
                platform=platform,
                prompt=request.prompt,
                provider=request.provider,
                user_id=user.id,
                workspace_id=workspace_id
            )
        )
    
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    successfully_created = []
    for res in results:
        if isinstance(res, dict) and res.get("task_id"):
            successfully_created.append(res["task_id"])
            
    if not successfully_created:
        raise HTTPException(status_code=500, detail="Failed to generate any campaigns in batch.")
        
    # Return the first one as representative or just a success message
    supabase = get_supabase()
    rows = supabase.table("campaigns").select("*").in_("task_id", successfully_created).execute()
    return rows.data


# ---------------------------------------------------------------------------
# GET /v2/campaigns
# ---------------------------------------------------------------------------

@router.get("", response_model=list[CampaignOut])
def list_v2_campaigns(
    status: Optional[str] = None,
    platform: Optional[str] = None,
    limit: int = 50,
    user=Depends(verify_token),
):
    """List campaigns for the authenticated user, with optional filters."""
    supabase = get_supabase()
    query = (
        supabase.table("campaigns")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .limit(limit)
    )
    if status:
        query = query.eq("status", status)
    if platform:
        query = query.eq("platform", platform)

    try:
        res = query.execute()
        return res.data
    except Exception as exc:
        logger.error(f"list_v2_campaigns error: {exc}")
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "DB_ERROR"})


# ---------------------------------------------------------------------------
# GET /v2/campaigns/{task_id}
# ---------------------------------------------------------------------------

@router.get("/{task_id}", response_model=CampaignOut)
def get_v2_campaign(task_id: str, user=Depends(verify_token)):
    """Retrieve a single campaign by task_id."""
    supabase = get_supabase()
    try:
        res = (
            supabase.table("campaigns")
            .select("*")
            .eq("task_id", task_id)
            .eq("user_id", user.id)
            .single()
            .execute()
        )
    except Exception as exc:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    return res.data


# ---------------------------------------------------------------------------
# PATCH /v2/campaigns/{task_id}
# ---------------------------------------------------------------------------

@router.patch("/{task_id}", response_model=CampaignOut)
def update_v2_campaign(
    task_id: str,
    request: CampaignUpdate,
    user=Depends(verify_token),
):
    """Update a campaign's content and/or status (approve, reject, etc.)."""
    supabase = get_supabase()

    updates = request.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update.")

    # Convert enums to their string values for Supabase
    if "status" in updates and isinstance(updates["status"], CampaignStatus):
        updates["status"] = updates["status"].value

    try:
        res = (
            supabase.table("campaigns")
            .update(updates)
            .eq("task_id", task_id)
            .eq("user_id", user.id)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "DB_ERROR"})

    if not res.data:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    return res.data[0]


# ---------------------------------------------------------------------------
# POST /v2/campaigns/{task_id}/regenerate
# ---------------------------------------------------------------------------

@router.post("/{task_id}/regenerate", response_model=CampaignOut)
async def regenerate_v2_campaign(task_id: str, user=Depends(verify_token)):
    """
    Re-run the Generator→Critic loop for an existing campaign.
    The same task_id is retained; content and status are updated in-place.
    """
    supabase = get_supabase()

    # Fetch existing row to get platform / prompt context
    try:
        existing = (
            supabase.table("campaigns")
            .select("*")
            .eq("task_id", task_id)
            .eq("user_id", user.id)
            .single()
            .execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    row = existing.data
    workspace_id = _get_workspace(user.id)

    try:
        final = await asyncio.wait_for(
            run_critic_loop(
                platform=row["platform"],
                prompt=row.get("content", ""),  # re-use original content as prompt seed
                provider="gemini",
                session_id=row.get("session_id"),
                user_id=user.id,
                workspace_id=workspace_id,
                task_id=task_id,               # keeps same task_id → save_node upserts
            ),
            timeout=60.0,
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Regeneration timed out.")
    except Exception as exc:
        logger.error(f"regenerate_v2_campaign error: {exc}")
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "GRAPH_ERROR"})

    if final.get("error"):
        raise HTTPException(
            status_code=500,
            detail={"detail": final["error"], "error_code": "GRAPH_ERROR"},
        )

    # Return updated row
    updated = (
        supabase.table("campaigns")
        .select("*")
        .eq("task_id", task_id)
        .single()
        .execute()
    )
    return updated.data


# ---------------------------------------------------------------------------
# DELETE /v2/campaigns/{task_id}
# ---------------------------------------------------------------------------

@router.delete("/{task_id}")
def delete_v2_campaign(task_id: str, user=Depends(verify_token)):
    """Cancel (hard-delete) a campaign."""
    supabase = get_supabase()
    try:
        res = (
            supabase.table("campaigns")
            .delete()
            .eq("task_id", task_id)
            .eq("user_id", user.id)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "DB_ERROR"})

    if not res.data:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    return {"status": "deleted", "task_id": task_id}


# ---------------------------------------------------------------------------
# GENERIC CHAT (RAG-ENABLED)
# ---------------------------------------------------------------------------

@router.post("/chat")
async def chat_v2(request: ChatRequest, user=Depends(verify_token)):
    """Generic RAG chat endpoint."""
    supabase = get_supabase()
    workspace_id = _get_workspace(user.id)
    thread_id = request.thread_id
    
    # 1. Thread management
    if not thread_id:
        title = request.message[:50]
        res = supabase.table("threads").insert({
            "user_id": user.id,
            "title": title,
            "session_id": None
        }).execute()
        thread_id = res.data[0]["id"]
    
    # 2. Fetch History for Context
    history_res = supabase.table("chat_messages").select("*").eq("thread_id", thread_id).order("created_at").execute()
    messages: list[BaseMessage] = []
    for m in history_res.data:
        if m["role"] == "human": messages.append(HumanMessage(content=m["content"]))
        elif m["role"] == "ai": messages.append(AIMessage(content=m["content"]))
        
    # Add current user message
    messages.append(HumanMessage(content=request.message))
    
    # 3. Save User Message
    supabase.table("chat_messages").insert({
        "thread_id": thread_id,
        "role": "human",
        "content": request.message
    }).execute()
    
    # 4. Graph Execution & Streaming
    async def generate_response():
        # First yield the thread_id
        yield f"data: {json.dumps({'thread_id': thread_id})}\n\n"
        
        initial_state = {
            "messages": messages,
            "workspace_id": workspace_id,
            "user_id": user.id,
            "thread_id": thread_id,
            "use_web_search": request.use_web_search,
            "provider": request.provider,
            "intent": "chat",
            "context": "",
            "web_context": "",
            "error": None
        }
        
        from ..services.chat_graph import chat_graph
        final_ai_message = ""
        
        try:
            async for event in chat_graph.astream_events(initial_state, version="v2"):
                kind = event["event"]
                tags = event.get("tags", [])
                
                # Stream LLM tokens from assistant
                if kind == "on_chat_model_stream" and "assistant_llm" in tags:
                    chunk = event["data"]["chunk"].content
                    if chunk:
                        final_ai_message += chunk
                        yield f"data: {json.dumps({'chunk': chunk})}\n\n"
                        
                # Handle Campaign Gen complete response
                elif kind == "on_chain_end" and event["name"] == "campaign_gen":
                    output = event["data"].get("output", {})
                    if "messages" in output and output["messages"]:
                        msg_content = output["messages"][0].content
                        final_ai_message += msg_content
                        yield f"data: {json.dumps({'chunk': msg_content})}\n\n"
                        
        except Exception as e:
            logger.error(f"Chat stream execution failed: {e}")
            error_msg = "\n\n⚠️ Encountered an error while generating response."
            final_ai_message += error_msg
            yield f"data: {json.dumps({'chunk': error_msg})}\n\n"
            
        # 5. Save AI Message at the end
        if final_ai_message:
            supabase.table("chat_messages").insert({
                "thread_id": thread_id,
                "role": "ai",
                "content": final_ai_message
            }).execute()

    return StreamingResponse(generate_response(), media_type="text/event-stream")


@router.delete("/chat/threads/{thread_id}")
def delete_chat_thread(thread_id: str, user=Depends(verify_token)):
    """Delete a thread and all associated ephemeral documents."""
    supabase = get_supabase()
    try:
        # Cascade delete (should be handled by DB, but we verify ownership)
        res = supabase.table("threads").delete().eq("id", thread_id).eq("user_id", user.id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Thread not found")
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/threads/{thread_id}/upload")
async def upload_to_thread(thread_id: str, file: UploadFile = File(...), user=Depends(verify_token)):
    """Upload a file to a specific thread's ephemeral knowledge base."""
    from ..services.rag import chunk_and_embed
    
    supabase = get_supabase()
    # verify thread
    t_res = supabase.table("threads").select("id").eq("id", thread_id).eq("user_id", user.id).execute()
    if not t_res.data:
        raise HTTPException(status_code=404, detail="Thread not found")
        
    workspace_id = _get_workspace(user.id)
    content = await file.read()
    text = ""
    
    # Simple extraction (similar to legacy routers/documents.py)
    if file.filename.endswith(".txt"):
        text = content.decode("utf-8")
    elif file.filename.endswith(".pdf"):
        from pypdf import PdfReader
        import io
        reader = PdfReader(io.BytesIO(content))
        text = " ".join([page.extract_text() for page in reader.pages])
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type")
        
    # Clean up whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    
    try:
        # Custom chunk_and_embed call that includes thread_id
        # We'll need to slightly modify the service to accept thread_id
        from ..services.rag import get_embeddings
        import uuid
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        
        splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        chunks = splitter.split_text(text)
        
        emb_model = get_embeddings()
        embs = emb_model.embed_documents(chunks)
        
        records = []
        doc_id = str(uuid.uuid4())
        for i, chunk in enumerate(chunks):
            records.append({
                "id": doc_id if i == 0 else str(uuid.uuid4()),
                "workspace_id": workspace_id,
                "thread_id": thread_id,
                "title": file.filename,
                "source_type": "upload",
                "content": chunk,
                "embedding": embs[i][:768]
            })
            
        supabase.table("documents").insert(records).execute()
        return {"status": "success", "chunks": len(chunks)}
    except Exception as e:
        logger.error(f"Thread upload failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/chat/threads", response_model=list[ThreadOut])
def get_chat_threads(user=Depends(verify_token)):
    """Get all chat threads for user."""
    supabase = get_supabase()
    res = supabase.table("threads").select("*").eq("user_id", user.id).order("created_at", desc=True).execute()
    return res.data


@router.get("/chat/messages/{thread_id}", response_model=list[ChatMessageOut])
def get_chat_messages(thread_id: str, user=Depends(verify_token)):
    """Get messages for a specific thread."""
    supabase = get_supabase()
    # Confirm thread ownership
    thread = supabase.table("threads").select("id").eq("id", thread_id).eq("user_id", user.id).execute()
    if not thread.data:
        raise HTTPException(status_code=404, detail="Thread not found")
        
    res = supabase.table("chat_messages").select("*").eq("thread_id", thread_id).order("created_at").execute()
    return res.data
