from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, status
from pydantic import BaseModel
import httpx
from io import BytesIO
from pypdf import PdfReader
from ..auth import verify_token
from ..services.rag import chunk_and_embed
from ..database import get_supabase
import re

router = APIRouter(prefix="/documents", tags=["documents"])

class UrlUploadRequest(BaseModel):
    url: str

def get_or_create_user_workspace(user_id: str) -> str:
    supabase = get_supabase()
    users_res = supabase.table("users").select("workspace_id").eq("id", user_id).execute()
    if users_res.data:
        return users_res.data[0]["workspace_id"]
    
    wk_res = supabase.table("workspaces").insert({"name": "Default Workspace"}).execute()
    workspace_id = wk_res.data[0]["id"]
    
    supabase.table("users").insert({
        "id": user_id,
        "workspace_id": workspace_id,
        "role": "owner"
    }).execute()
    return workspace_id

@router.post("/upload")
async def upload_document(file: UploadFile = File(...), user = Depends(verify_token)):
    if not file.filename.lower().endswith('.pdf') and file.content_type != 'application/pdf':
        raise HTTPException(status_code=422, detail="Only PDF files accepted")
    
    try:
        content = await file.read()
        pdf = PdfReader(BytesIO(content))
        text_content = ""
        for page in pdf.pages:
            t = page.extract_text()
            if t:
                text_content += t + "\n"
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to read PDF: {e}")

    if not text_content.strip():
        raise HTTPException(status_code=422, detail="No text extracted from PDF")

    workspace_id = get_or_create_user_workspace(user.id)
    
    try:
        document_id, chunk_count = chunk_and_embed(workspace_id, file.filename, "pdf", text_content)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Embedding failure: {e}")
        
    return {"document_id": document_id, "chunk_count": chunk_count}

@router.post("/url")
async def upload_url(request: UrlUploadRequest, user = Depends(verify_token)):
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(request.url, timeout=10.0)
            response.raise_for_status()
            html = response.text
            # Basic HTML strip
            text_content = re.sub(r'<[^>]+>', ' ', html)
            # Replace multiple spaces/newlines
            text_content = re.sub(r'\s+', ' ', text_content).strip()
            if not text_content:
                raise ValueError("No text found at URL")
        except Exception:
            raise HTTPException(status_code=422, detail="Could not fetch URL")
            
    workspace_id = get_or_create_user_workspace(user.id)
    
    try:
        document_id, chunk_count = chunk_and_embed(workspace_id, request.url, "url", text_content)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Embedding failure: {e}")
        
    return {"document_id": document_id, "chunk_count": chunk_count}

@router.get("/list")
async def list_documents(user = Depends(verify_token)):
    workspace_id = get_or_create_user_workspace(user.id)
    supabase = get_supabase()
    res = supabase.table("documents").select("title, source_type").eq("workspace_id", workspace_id).execute()
    
    docs_map = {}
    if res.data:
        for r in res.data:
            docs_map[r["title"]] = r["source_type"]
            
    return {"documents": [{"title": k, "source_type": v} for k, v in docs_map.items()]}

@router.delete("/{title:path}")
async def delete_document(title: str, user = Depends(verify_token)):
    workspace_id = get_or_create_user_workspace(user.id)
    supabase = get_supabase()
    
    try:
        supabase.table("documents").delete().eq("workspace_id", workspace_id).eq("title", title).execute()
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
