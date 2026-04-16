from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import asyncio
from typing import Optional
from ..auth import verify_token
from ..services.agent import build_graph, AgentState
from ..database import get_supabase
from langgraph.checkpoint.memory import MemorySaver
import uuid

router = APIRouter(prefix="/campaigns", tags=["campaigns"])

class GenerateRequest(BaseModel):
    prompt: str
    provider: str = "gemini"

class PostUpdate(BaseModel):
    content: Optional[str] = None
    status: Optional[str] = None

mem_saver = MemorySaver()
agent_graph = build_graph(mem_saver)

def get_user_workspace(user_id: str) -> str:
    supabase = get_supabase()
    res = supabase.table("users").select("workspace_id").eq("id", user_id).execute()
    if res.data: return res.data[0]["workspace_id"]
    wk_res = supabase.table("workspaces").insert({"name": "Default Workspace"}).execute()
    workspace_id = wk_res.data[0]["id"]
    supabase.table("users").insert({"id": user_id, "workspace_id": workspace_id, "role": "owner"}).execute()
    return workspace_id

@router.post("/generate")
async def generate_campaign(request: GenerateRequest, user = Depends(verify_token)):
    workspace_id = get_user_workspace(user.id)
    session_id = str(uuid.uuid4())
    
    config = {"configurable": {"thread_id": session_id}}
    initial_state = {
        "prompt": request.prompt,
        "workspace_id": workspace_id,
        "user_id": user.id,
        "session_id": session_id,
        "provider": request.provider,
        "rag_context": "",
        "web_context": "",
        "drafts": [],
        "error": None
    }
    
    try:
        final_state = await asyncio.wait_for(
            asyncio.to_thread(agent_graph.invoke, initial_state, config),
            timeout=30.0
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Agent timeout")
    except Exception as e:
        if "429" in str(e):
             raise HTTPException(status_code=429, detail="AI rate limit reached, try again shortly")
        raise HTTPException(status_code=500, detail=str(e))
        
    if final_state.get("error"):
        err_msg = final_state["error"]
        if "429" in err_msg:
            raise HTTPException(status_code=429, detail="AI rate limit reached, try again shortly")
        raise HTTPException(status_code=500, detail=f"Generation failed: {err_msg}")
    return {"session_id": session_id, "posts": final_state.get("drafts", [])}

@router.get("")
def get_campaigns(status: Optional[str] = None, user = Depends(verify_token)):
    supabase = get_supabase()
    workspace_id = get_user_workspace(user.id)
    query = supabase.table("posts").select("*").eq("workspace_id", workspace_id)
    if status:
        query = query.eq("status", status)
    res = query.execute()
    return {"posts": res.data}

@router.patch("/{id}")
def update_campaign(id: str, request: PostUpdate, user = Depends(verify_token)):
    supabase = get_supabase()
    workspace_id = get_user_workspace(user.id)
    updates = {}
    if request.content is not None:
        updates["content"] = request.content
    if request.status is not None:
        updates["status"] = request.status
        
    if not updates:
        return {}
        
    res = supabase.table("posts").update(updates).eq("id", id).eq("workspace_id", workspace_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Post not found")
        
    return res.data[0]
