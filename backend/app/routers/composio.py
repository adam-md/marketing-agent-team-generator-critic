from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import logging

from ..auth import verify_token
from ..database import get_supabase
from ..services.composio_client import get_toolset

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v2/composio", tags=["v2-composio"])

class PostRequest(BaseModel):
    task_id: str

@router.get("/connect/{app_name}")
def get_connection_link(app_name: str, user=Depends(verify_token)):
    toolset = get_toolset()
    if toolset is None:
        raise HTTPException(status_code=500, detail="Composio not available.")
    
    try:
        entity = toolset.client.get_entity(id=user.id)
        # Composio SDK init connection
        connection = entity.initiate_connection(app_name=app_name.upper())
        # The result object might be `connection` directly or have a redirectUrl
        url = connection.redirectUrl if hasattr(connection, 'redirectUrl') else connection
        return {"url": url}
    except Exception as e:
        logger.error(f"Error generating Composio link for {app_name}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/connections")
def list_connections(user=Depends(verify_token)):
    toolset = get_toolset()
    if toolset is None:
        return []
    
    try:
        entity = toolset.client.get_entity(id=user.id)
        # Composio get connections for this entity
        connections = toolset.client.connected_accounts.get(entity_ids=[user.id])
        
        res = []
        # connected_accounts returns a paginated list or list of objects
        data = connections.get("data", connections) if isinstance(connections, dict) else connections
        for c in data:
            if hasattr(c, "appName"):
                res.append({
                    "app": c.appName,
                    "status": c.status,
                    "id": c.id
                })
            elif isinstance(c, dict):
                res.append({
                    "app": c.get("appName") or c.get("appId"),
                    "status": c.get("status"),
                    "id": c.get("id")
                })
        return res
    except Exception as e:
        logger.error(f"Error fetching Composio connections: {e}")
        return []

@router.post("/post")
def execute_post(request: PostRequest, user=Depends(verify_token)):
    toolset = get_toolset()
    if toolset is None:
        raise HTTPException(status_code=500, detail="Composio not available.")
        
    supabase = get_supabase()
    res = supabase.table("campaigns").select("*").eq("task_id", request.task_id).eq("user_id", user.id).single().execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    post = res.data
    platform = str(post["platform"]).upper()
    content = post["content"]
    
    try:
        from composio_langchain import Action
    except ImportError:
        raise HTTPException(status_code=500, detail="composio_langchain missing")
        
    action_map = {
        "TWITTER": Action.TWITTER_CREATETWEET,
        "X": Action.TWITTER_CREATETWEET,
        "LINKEDIN": Action.LINKEDIN_CREATE_LINKEDIN_TEXT_POST,
        "FACEBOOK": Action.FACEBOOK_CREATE_PAGE_POST,
        "INSTAGRAM": Action.INSTAGRAM_UPLOAD_MEDIA
    }
    
    action = action_map.get(platform)
    if not action:
        raise HTTPException(status_code=400, detail=f"Posting to {platform} not directly supported yet.")
        
    try:
        # Params required by composio vary by platform
        params = {"text": content}
        
        # We use execute_action directly with entity_id
        result = toolset.execute_action(action=action, params=params, entity_id=user.id)
        
        # Check if success
        supabase.table("campaigns").update({"status": "posted"}).eq("task_id", request.task_id).execute()
        return {"status": "success", "result": result}
        
    except Exception as e:
        logger.error(f"Error posting via Composio: {e}")
        raise HTTPException(status_code=500, detail=str(e))
