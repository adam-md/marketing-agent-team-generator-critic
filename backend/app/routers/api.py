from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import Optional
import asyncio
import uuid
import httpx
from io import BytesIO
from pypdf import PdfReader
import re
import logging

from ..auth import verify_token
from ..database import get_supabase
from ..services.agent import build_graph
from langgraph.checkpoint.memory import MemorySaver
from ..services.rag import chunk_and_embed, get_embeddings
from ..models import CampaignCreate, CampaignUpdate, CampaignOut, CampaignStatus
from ..services.critic_graph import run_critic_loop
from ..services.chat_graph import run_chat_v2
from langchain_core.messages import HumanMessage, AIMessage, BaseMessage
from langchain_text_splitters import RecursiveCharacterTextSplitter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")

# ---------------------------------------------------------------------------
# SHARED HELPERS
# ---------------------------------------------------------------------------
def get_user_workspace(user_id: str) -> str:
    supabase = get_supabase()
    res = supabase.table("users").select("workspace_id").eq("id", user_id).execute()
    if res.data: return res.data[0]["workspace_id"]
    wk_res = supabase.table("workspaces").insert({"name": "Default Workspace"}).execute()
    workspace_id = wk_res.data[0]["id"]
    supabase.table("users").insert({"id": user_id, "workspace_id": workspace_id, "role": "owner"}).execute()
    return workspace_id

# ---------------------------------------------------------------------------
# V1 CAMPAIGNS (Legacy)
# ---------------------------------------------------------------------------
class GenerateRequest(BaseModel):
    prompt: str
    provider: str = "gemini"

class PostUpdate(BaseModel):
    content: Optional[str] = None
    status: Optional[str] = None

mem_saver = MemorySaver()
agent_graph = build_graph(mem_saver)

@router.post("/v1/campaigns/generate", tags=["v1-campaigns"])
async def generate_campaign(request: GenerateRequest, user = Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    session_id = str(uuid.uuid4())
    config = {"configurable": {"thread_id": session_id}}
    initial_state = {
        "prompt": request.prompt, "workspace_id": workspace_id, "user_id": user.id,
        "session_id": session_id, "provider": request.provider, "rag_context": "",
        "web_context": "", "drafts": [], "error": None
    }
    try:
        final_state = await asyncio.wait_for(
            asyncio.to_thread(agent_graph.invoke, initial_state, config), timeout=30.0
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Agent timeout")
    except Exception as e:
        if "429" in str(e): raise HTTPException(status_code=429, detail="AI rate limit reached")
        raise HTTPException(status_code=500, detail=str(e))
        
    if final_state.get("error"):
        if "429" in final_state["error"]: raise HTTPException(status_code=429, detail="AI rate limit reached")
        raise HTTPException(status_code=500, detail=f"Generation failed: {final_state['error']}")
    return {"session_id": session_id, "posts": final_state.get("drafts", [])}

@router.get("/v1/campaigns", tags=["v1-campaigns"])
def get_campaigns(status: Optional[str] = None, user = Depends(verify_token)):
    supabase = get_supabase()
    workspace_id = get_user_workspace(user.id)
    query = supabase.table("posts").select("*").eq("workspace_id", workspace_id)
    if status: query = query.eq("status", status)
    return {"posts": query.execute().data}

@router.patch("/v1/campaigns/{id}", tags=["v1-campaigns"])
def update_campaign(id: str, request: PostUpdate, user = Depends(verify_token)):
    supabase = get_supabase()
    workspace_id = get_user_workspace(user.id)
    updates = {}
    if request.content is not None: updates["content"] = request.content
    if request.status is not None: updates["status"] = request.status
    if not updates: return {}
    res = supabase.table("posts").update(updates).eq("id", id).eq("workspace_id", workspace_id).execute()
    if not res.data: raise HTTPException(status_code=404, detail="Post not found")
    return res.data[0]

# ---------------------------------------------------------------------------
# DOCUMENTS
# ---------------------------------------------------------------------------
class UrlUploadRequest(BaseModel):
    url: str

@router.post("/documents/upload", tags=["documents"])
async def upload_document(file: UploadFile = File(...), user = Depends(verify_token)):
    if not file.filename.lower().endswith('.pdf') and file.content_type != 'application/pdf':
        raise HTTPException(status_code=422, detail="Only PDF files accepted")
    try:
        content = await file.read()
        pdf = PdfReader(BytesIO(content))
        text_content = "".join([page.extract_text() + "\n" for page in pdf.pages if page.extract_text()])
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to read PDF: {e}")
    if not text_content.strip(): raise HTTPException(status_code=422, detail="No text extracted from PDF")
    
    workspace_id = get_user_workspace(user.id)
    try:
        document_id, chunk_count = chunk_and_embed(workspace_id, file.filename, "pdf", text_content)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Embedding failure: {e}")
    return {"document_id": document_id, "chunk_count": chunk_count}

@router.post("/documents/url", tags=["documents"])
async def upload_url(request: UrlUploadRequest, user = Depends(verify_token)):
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(request.url, timeout=10.0)
            response.raise_for_status()
            text_content = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', response.text)).strip()
            if not text_content: raise ValueError("No text found at URL")
        except Exception:
            raise HTTPException(status_code=422, detail="Could not fetch URL")
            
    workspace_id = get_user_workspace(user.id)
    try:
        document_id, chunk_count = chunk_and_embed(workspace_id, request.url, "url", text_content)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Embedding failure: {e}")
    return {"document_id": document_id, "chunk_count": chunk_count}

@router.get("/documents/list", tags=["documents"])
async def list_documents(user = Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    supabase = get_supabase()
    res = supabase.table("documents").select("title, source_type").eq("workspace_id", workspace_id).execute()
    docs_map = {r["title"]: r["source_type"] for r in (res.data or [])}
    return {"documents": [{"title": k, "source_type": v} for k, v in docs_map.items()]}

@router.delete("/documents/{title:path}", tags=["documents"])
async def delete_document(title: str, user = Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    supabase = get_supabase()
    try:
        supabase.table("documents").delete().eq("workspace_id", workspace_id).eq("title", title).execute()
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ---------------------------------------------------------------------------
# V2 CAMPAIGNS
# ---------------------------------------------------------------------------
class GenerateV2Request(BaseModel):
    prompt: str
    platform: str = "linkedin"
    provider: str = "gemini"
    session_id: Optional[str] = None
    scheduled_time: Optional[str] = None

class BatchGenerateRequest(BaseModel):
    prompt: str
    provider: str = "gemini"
    platforms: list[str] = ["linkedin", "x", "facebook", "instagram"]

@router.post("/v2/campaigns/generate", response_model=CampaignOut, tags=["v2-campaigns"])
async def generate_v2_campaign(request: GenerateV2Request, user=Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    try:
        final = await asyncio.wait_for(
            run_critic_loop(
                platform=request.platform, prompt=request.prompt, provider=request.provider,
                session_id=request.session_id, user_id=user.id, workspace_id=workspace_id,
            ), timeout=60.0,
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Campaign generation timed out.")
    except Exception as exc:
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "GRAPH_ERROR"})

    if final.get("error"):
        raise HTTPException(status_code=500, detail={"detail": final["error"], "error_code": "GRAPH_ERROR"})
    task_id = final.get("task_id")
    if not task_id: raise HTTPException(status_code=500, detail={"detail": "Campaign not persisted.", "error_code": "PERSIST_ERROR"})
    
    supabase = get_supabase()
    return supabase.table("campaigns").select("*").eq("task_id", task_id).single().execute().data

@router.post("/v2/campaigns/batch", tags=["v2-campaigns"])
async def generate_v2_campaign_batch(request: BatchGenerateRequest, user=Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    tasks = [run_critic_loop(platform=p, prompt=request.prompt, provider=request.provider, user_id=user.id, workspace_id=workspace_id) for p in request.platforms]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    successfully_created = [res["task_id"] for res in results if isinstance(res, dict) and res.get("task_id")]
    if not successfully_created: raise HTTPException(status_code=500, detail="Failed to generate any campaigns in batch.")
    
    supabase = get_supabase()
    return supabase.table("campaigns").select("*").in_("task_id", successfully_created).execute().data

@router.get("/v2/campaigns", response_model=list[CampaignOut], tags=["v2-campaigns"])
def list_v2_campaigns(status: Optional[str] = None, platform: Optional[str] = None, limit: int = 50, user=Depends(verify_token)):
    supabase = get_supabase()
    query = supabase.table("campaigns").select("*").eq("user_id", user.id).order("created_at", desc=True).limit(limit)
    if status: query = query.eq("status", status)
    if platform: query = query.eq("platform", platform)
    return query.execute().data

@router.get("/v2/campaigns/{task_id}", response_model=CampaignOut, tags=["v2-campaigns"])
def get_v2_campaign(task_id: str, user=Depends(verify_token)):
    supabase = get_supabase()
    try: return supabase.table("campaigns").select("*").eq("task_id", task_id).eq("user_id", user.id).single().execute().data
    except Exception: raise HTTPException(status_code=404, detail="Campaign not found.")

@router.patch("/v2/campaigns/{task_id}", response_model=CampaignOut, tags=["v2-campaigns"])
def update_v2_campaign(task_id: str, request: CampaignUpdate, user=Depends(verify_token)):
    supabase = get_supabase()
    updates = request.model_dump(exclude_none=True)
    if not updates: raise HTTPException(status_code=400, detail="No fields to update.")
    if "status" in updates and isinstance(updates["status"], CampaignStatus): updates["status"] = updates["status"].value
    try:
        res = supabase.table("campaigns").update(updates).eq("task_id", task_id).eq("user_id", user.id).execute()
        if not res.data: raise HTTPException(status_code=404, detail="Campaign not found.")
        return res.data[0]
    except Exception as exc: raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "DB_ERROR"})

@router.post("/v2/campaigns/{task_id}/regenerate", response_model=CampaignOut, tags=["v2-campaigns"])
async def regenerate_v2_campaign(task_id: str, provider: str = "groq", user=Depends(verify_token)):
    supabase = get_supabase()
    try: existing = supabase.table("campaigns").select("*").eq("task_id", task_id).eq("user_id", user.id).single().execute()
    except Exception: raise HTTPException(status_code=404, detail="Campaign not found.")
    
    workspace_id = get_user_workspace(user.id)
    try:
        final = await asyncio.wait_for(
            run_critic_loop(
                platform=existing.data["platform"], prompt=existing.data.get("content", ""), provider=provider,
                session_id=existing.data.get("session_id"), user_id=user.id, workspace_id=workspace_id, task_id=task_id,
            ), timeout=60.0,
        )
    except Exception as exc: raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "GRAPH_ERROR"})
    
    if final.get("error"): raise HTTPException(status_code=500, detail={"detail": final["error"], "error_code": "GRAPH_ERROR"})
    return supabase.table("campaigns").select("*").eq("task_id", task_id).single().execute().data

@router.delete("/v2/campaigns/{task_id}", tags=["v2-campaigns"])
def delete_v2_campaign(task_id: str, user=Depends(verify_token)):
    print(f"DEBUG: [DELETE ENDPOINT] Entering delete_v2_campaign for task_id: {task_id}")
    supabase = get_supabase()
    try:
        print(f"DEBUG: [DELETE ENDPOINT] Executing delete for user_id: {user.id}...")
        res = supabase.table("campaigns").delete().eq("task_id", task_id).eq("user_id", user.id).execute()
        print(f"DEBUG: [DELETE ENDPOINT] Supabase execute finished. Data: {res.data}")
        if not res.data:
            print("DEBUG: [DELETE ENDPOINT] No row deleted (unauthorized or not found).")
            raise HTTPException(status_code=404, detail="Campaign not found.")
        return {"status": "deleted", "task_id": task_id}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"DEBUG: [DELETE ENDPOINT] Exception during delete: {exc}")
        raise HTTPException(status_code=500, detail={"detail": str(exc), "error_code": "DB_ERROR"})

# ---------------------------------------------------------------------------
# CHAT (RAG-ENABLED)
# ---------------------------------------------------------------------------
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

@router.post("/chat", tags=["chat"])
async def chat_v2(request: ChatRequest, user=Depends(verify_token)):
    supabase = get_supabase()
    workspace_id = get_user_workspace(user.id)
    thread_id = request.thread_id
    if not thread_id:
        res = supabase.table("threads").insert({"user_id": user.id, "title": request.message[:50], "session_id": None}).execute()
        thread_id = res.data[0]["id"]
    
    history_res = supabase.table("chat_messages").select("*").eq("thread_id", thread_id).order("created_at").execute()
    messages = [HumanMessage(content=m["content"]) if m["role"] == "human" else AIMessage(content=m["content"]) for m in history_res.data]
    messages.append(HumanMessage(content=request.message))
    
    supabase.table("chat_messages").insert({"thread_id": thread_id, "role": "human", "content": request.message}).execute()
    try:
        final = await run_chat_v2(
            workspace_id=workspace_id, user_id=user.id, thread_id=thread_id,
            messages=messages, provider=request.provider, use_web_search=request.use_web_search
        )
    except Exception as e: raise HTTPException(status_code=500, detail="Chat processing failed")
        
    ai_response = final["messages"][-1].content
    supabase.table("chat_messages").insert({"thread_id": thread_id, "role": "ai", "content": ai_response}).execute()
    return {"thread_id": thread_id, "response": ai_response}

@router.delete("/chat/threads/{thread_id}", tags=["chat"])
def delete_chat_thread(thread_id: str, user=Depends(verify_token)):
    supabase = get_supabase()
    try:
        res = supabase.table("threads").delete().eq("id", thread_id).eq("user_id", user.id).execute()
        if not res.data: raise HTTPException(status_code=404, detail="Thread not found")
        return {"status": "success"}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@router.post("/chat/threads/{thread_id}/upload", tags=["chat"])
async def upload_to_thread(thread_id: str, file: UploadFile = File(...), user=Depends(verify_token)):
    supabase = get_supabase()
    if not supabase.table("threads").select("id").eq("id", thread_id).eq("user_id", user.id).execute().data:
        raise HTTPException(status_code=404, detail="Thread not found")
        
    workspace_id = get_user_workspace(user.id)
    content = await file.read()
    filename = file.filename.lower()
    if filename.endswith(".txt"): text = content.decode("utf-8")
    elif filename.endswith(".pdf"):
        import io
        try:
            reader = PdfReader(io.BytesIO(content))
            text = " ".join([page.extract_text() for page in reader.pages if page.extract_text()])
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to read PDF: {e}")
    else: raise HTTPException(status_code=400, detail="Unsupported file type. Only PDF and TXT are supported.")
    text = re.sub(r'\s+', ' ', text).strip()
    
    try:
        splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        chunks = splitter.split_text(text)
        embs = get_embeddings().embed_documents(chunks)
        
        doc_id = str(uuid.uuid4())
        records = [{
            "id": doc_id if i == 0 else str(uuid.uuid4()), "workspace_id": workspace_id, "thread_id": thread_id,
            "title": file.filename, "source_type": "upload", "content": chunk, "embedding": embs[i][:768]
        } for i, chunk in enumerate(chunks)]
        supabase.table("documents").insert(records).execute()
        return {"status": "success", "chunks": len(chunks)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@router.get("/chat/threads", response_model=list[ThreadOut], tags=["chat"])
def get_chat_threads(user=Depends(verify_token)):
    return get_supabase().table("threads").select("*").eq("user_id", user.id).order("created_at", desc=True).execute().data

@router.get("/chat/messages/{thread_id}", response_model=list[ChatMessageOut], tags=["chat"])
def get_chat_messages(thread_id: str, user=Depends(verify_token)):
    supabase = get_supabase()
    if not supabase.table("threads").select("id").eq("id", thread_id).eq("user_id", user.id).execute().data:
        raise HTTPException(status_code=404, detail="Thread not found")
    return supabase.table("chat_messages").select("*").eq("thread_id", thread_id).order("created_at").execute().data
