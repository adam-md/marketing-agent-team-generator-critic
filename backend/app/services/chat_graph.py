"""
Generic RAG Chat Graph (Phase 3+ Update).

Provides a standard conversational interface with access to the 
Knowledge Base (RAG) using the 'documents' table.
"""
from __future__ import annotations

import logging
import asyncio
from typing import Annotated, List, Optional

from langchain_core.messages import BaseMessage, HumanMessage, AIMessage
from langgraph.graph import StateGraph, END, add_messages
from typing_extensions import TypedDict

from .llm import llm_factory
from .rag import query_context

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# State
# ---------------------------------------------------------------------------

class ChatState(TypedDict):
    """
    State for the generic RAG chat.
    """
    messages: Annotated[List[BaseMessage], add_messages]
    workspace_id: str
    user_id: str
    thread_id: Optional[str]
    use_web_search: bool
    provider: str
    intent: str # "chat" or "campaign"
    context: str
    web_context: str
    error: Optional[str]


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------

async def router_node(state: ChatState) -> dict:
    """Classify user intent with conversation context."""
    messages = state["messages"]
    last_msg = str(messages[-1].content).lower()
    
    # Simple semantic hints for campaign creation (standalone)
    campaign_keywords = ["create a campaign", "make a post", "generate a post", "draft a campaign", "write a linkedin", "write an instagram"]
    
    # Use LLM for classification with CONTEXT
    try:
        llm = llm_factory(state["provider"])
        
        # Include last 3 messages for context
        history_context = ""
        for m in messages[-3:-1]:
            role = "User" if isinstance(m, HumanMessage) else "AI"
            history_context += f"{role}: {m.content[:200]}\n"
        
        extraction_prompt = (
            "You are a strict intent classifier for a marketing platform.\n"
            "Classify the user's intent into ONE of two categories: 'campaign' or 'chat'.\n\n"
            
            "1. 'campaign': The user EXPLICITLY wants to generate, draft, or edit SOCIAL MEDIA POSTS "
            "(e.g., LinkedIn posts, X/Twitter threads, Instagram captions, Facebook updates). "
            "Examples: 'write a linkedin post about AI', 'create a campaign for our new feature', 'draft a tweet'.\n\n"
            
            "2. 'chat': The user wants to chat, ask questions, or generate general text that is NOT a social media campaign. "
            "Examples: 'write me a poem', 'explain marketing concepts', 'write an email', 'give me a marketing strategy'.\n\n"
            
            "CRITICAL GUARDRAILS:\n"
            "- If the user asks you to 'write' something (like a poem, an article, an email), route to 'chat' UNLESS they explicitly mention a social media platform or campaign.\n"
            "- Do NOT route to 'campaign' just because the user mentions 'marketing' or 'write'.\n\n"
            
            "CONVERSATION CONTEXT:\n"
            f"{history_context}"
            f"CURRENT MESSAGE: \"{last_msg}\"\n\n"
            "Output ONLY the word 'campaign' or 'chat'."
        )
        
        resp = await llm.ainvoke([{"role": "user", "content": extraction_prompt}])
        intent = str(resp.content).strip().lower()
        return {"intent": "campaign" if "campaign" in intent else "chat"}
    except Exception as e:
        logger.warning(f"Router node failed: {e}. Falling back to keyword check.")
        if any(k in last_msg for k in campaign_keywords):
            return {"intent": "campaign"}
        return {"intent": "chat"}


async def campaign_node(state: ChatState) -> dict:
    """Handoff to the Critic Graph for campaign generation (Multi-platform)."""
    # Import locally to avoid circular dependencies
    from .critic_graph import critic_graph
    import uuid
    import asyncio
    
    messages = state["messages"]
    last_msg = str(messages[-1].content)
    
    # 1. Platform Detection
    all_platforms = ["linkedin", "x", "instagram", "facebook"]
    target_platforms = []
    search_text = last_msg.lower()
    for p in all_platforms:
        if p in search_text:
            target_platforms.append(p)
    
    if not target_platforms:
        target_platforms = all_platforms

    # 2. Extract conversation history context
    history_context = ""
    for m in messages[:-1]:
        role = "User" if isinstance(m, HumanMessage) else "AI"
        history_context += f"{role}: {m.content}\n"

    # 3. Retrieve context from Knowledge Base (RAG)
    kb_context = ""
    try:
        from .llm import get_embeddings
        from ..database import get_supabase
        import math, json
        
        embeddings_model = get_embeddings()
        query_embedding = embeddings_model.embed_query(str(last_msg))[:768]
        
        supabase = get_supabase()
        query = supabase.table("documents").select("content, embedding").eq("workspace_id", state["workspace_id"])
        
        if state.get("thread_id"):
            query = query.or_(f'thread_id.eq.{state["thread_id"]},thread_id.is.null')
        else:
            query = query.is_("thread_id", "null")
            
        res = await asyncio.to_thread(query.execute)
        data = res.data
        
        if data:
            def cosine_sim(a, b):
                dot = sum(x*y for x,y in zip(a,b))
                mag_a = math.sqrt(sum(x*x for x in a))
                mag_b = math.sqrt(sum(y*y for y in b))
                return dot / (mag_a * mag_b) if mag_a and mag_b else 0.0
                
            scored = []
            for row in data:
                emb_val = row["embedding"]
                if isinstance(emb_val, str): emb_val = json.loads(emb_val)
                scored.append((cosine_sim(query_embedding, emb_val), row["content"]))
                
            scored.sort(key=lambda x: x[0], reverse=True)
            top_docs = [item[1] for item in scored[:5]]
            kb_context = "\n\n".join(top_docs)
    except Exception as e:
        logger.error(f"Campaign node KB retrieve error: {e}")

    # 4. Use LLM to compile a rich, detailed briefing prompt using history and KB context
    detailed_prompt = last_msg
    try:
        llm = llm_factory(state["provider"])
        brief_compiler_prompt = (
            "You are an expert marketing brief compiler.\n"
            "Your task is to synthesize a highly detailed, complete copywriting brief for generating social media posts.\n"
            "You must gather all relevant context about the product, service, brand, unique selling points, audience, or "
            "any instructions mentioned in the conversation history and the retrieved Knowledge Base documents.\n\n"
            
            "RETRIEVED KNOWLEDGE BASE DOCUMENTS:\n"
            f"{kb_context}\n\n"
            
            "CONVERSATION HISTORY:\n"
            f"{history_context}\n"
            f"LATEST REQUEST: \"{last_msg}\"\n\n"
            
            "Draft a comprehensive copywriting brief. Include:\n"
            "1. Product/Service description and core value proposition.\n"
            "2. Specific instructions for the posts (topics, tone, key details to mention).\n"
            "3. Any constraints or facts extracted from the conversation/documents.\n\n"
            "Keep the brief factual, high-quality, and highly focused. Output ONLY the compiled brief text."
        )
        
        resp = await llm.ainvoke([{"role": "user", "content": brief_compiler_prompt}])
        detailed_prompt = str(resp.content).strip()
        logger.info(f"Compiled rich brief for campaign drafting: {detailed_prompt[:200]}...")
    except Exception as e:
        logger.error(f"Brief compiler failed: {e}. Falling back to default prompt extraction.")
        if len(last_msg.split()) < 5:
            for m in reversed(messages[:-1]):
                if isinstance(m, HumanMessage) and len(str(m.content).split()) > 10:
                    detailed_prompt = str(m.content)
                    break

    # 5. Serial Execution of Platform Campaigns
    successfully_drafted = []
    errors = []
    
    for platform in target_platforms:
        initial_critic_state = {
            "platform": platform,
            "prompt": detailed_prompt,
            "provider": state["provider"],
            "session_id": state.get("thread_id"),
            "user_id": state["user_id"],
            "workspace_id": state["workspace_id"],
            "draft": "",
            "feedback": "",
            "verdict": "",
            "attempts": 0,
            "task_id": None,
            "error": None,
        }
        
        try:
            res = await asyncio.to_thread(critic_graph.invoke, initial_critic_state)
            
            if res.get("task_id"):
                successfully_drafted.append(platform)
            elif res.get("error"):
                errors.append(f"{platform}: {res['error']}")
            else:
                errors.append(f"{platform}: No data returned")
        except Exception as e:
            logger.error(f"Campaign node platform {platform} failed: {e}")
            errors.append(f"{platform}: {str(e)}")

    # 6. Final Response Logic
    if not successfully_drafted:
        error_details = "\n".join(errors[:2])
        return {"messages": [AIMessage(content=f"❌ I tried to generate those posts but encountered errors:\n{error_details}")]}
        
    platforms_str = ", ".join([p.capitalize() for p in successfully_drafted])
    response_test = (
        f"🎯 **Campaign Drafted Successfully!**\n\n"
        f"I've generated drafts for **{len(successfully_drafted)} platforms** ({platforms_str}).\n\n"
        "You can find them all on your **[Post Review](/post-review)** board."
    )
    
    if errors:
        response_test += f"\n\n⚠️ Some platforms encountered issues: {', '.join([e.split(':')[0] for e in errors])}"
        
    return {"messages": [AIMessage(content=response_test)]}


async def retrieve_node(state: ChatState) -> dict:
# ... (rest of search/assistant logic remains the same)
    """Retrieve context from Knowledge Base based on the last user message."""
    messages = state["messages"]
    last_user_message = next((m.content for m in reversed(messages) if isinstance(m, HumanMessage)), None)
    
    if not last_user_message:
        return {"context": ""}
        
    try:
        # Custom retrieval that considers thread_id
        from .llm import get_embeddings
        from ..database import get_supabase
        import math, json
        
        embeddings_model = get_embeddings()
        query_embedding = embeddings_model.embed_query(str(last_user_message))[:768]
        
        supabase = get_supabase()
        # Fetch documents for this workspace that are either GLOBAL (thread_id null) or for THIS THREAD
        query = supabase.table("documents").select("content, embedding").eq("workspace_id", state["workspace_id"])
        
        # Build the thread filter
        if state.get("thread_id"):
            # Supabase Python client 'or' syntax: "column.eq.value,column.is.null"
            query = query.or_(f'thread_id.eq.{state["thread_id"]},thread_id.is.null')
        else:
            query = query.is_("thread_id", "null")
            
        res = await asyncio.to_thread(query.execute)
        data = res.data
        
        if not data:
            return {"context": ""}
            
        def cosine_sim(a, b):
            dot = sum(x*y for x,y in zip(a,b))
            mag_a = math.sqrt(sum(x*x for x in a))
            mag_b = math.sqrt(sum(y*y for y in b))
            return dot / (mag_a * mag_b) if mag_a and mag_b else 0.0
            
        scored = []
        for row in data:
            emb_val = row["embedding"]
            if isinstance(emb_val, str): emb_val = json.loads(emb_val)
            scored.append((cosine_sim(query_embedding, emb_val), row["content"]))
            
        scored.sort(key=lambda x: x[0], reverse=True)
        top_docs = [item[1] for item in scored[:5]]
        
        return {"context": "\n\n".join(top_docs)}
    except Exception as e:
        logger.error(f"Chat retrieve_node error: {e}")
        return {"context": "", "error": f"Retrieval failed: {e}"}


async def web_search_node(state: ChatState) -> dict:
    """Smart web search: distill query and fetch results if enabled."""
    if not state.get("use_web_search") or state.get("error"):
        return {"web_context": ""}
        
    from tavily import TavilyClient
    from ..config import settings
    
    if not settings.TAVILY_API_KEY:
        return {"web_context": "Web search skipped: API key missing."}
        
    try:
        messages = state["messages"]
        last_user_message = next((m.content for m in reversed(messages) if isinstance(m, HumanMessage)), "recent events")
        
        llm = llm_factory(state["provider"])
        extraction_prompt = (
            "You are a search query optimizer. Distill the user's intent into a single, "
            "effective Google search query (max 6 words). "
            "Output ONLY the search query text, no quotes.\n\n"
            f"User message: {last_user_message}"
        )
        
        resp = await llm.ainvoke([{"role": "user", "content": extraction_prompt}])
        search_query = str(resp.content).strip(' "')
        
        client = TavilyClient(api_key=settings.TAVILY_API_KEY)
        response = await asyncio.to_thread(client.search, query=search_query, search_depth="basic", max_results=3)
        results = [res["content"] for res in response.get("results", [])]
        
        return {"web_context": "\n\n".join(results)}
    except Exception as e:
        logger.warning(f"Chat web_search_node failed: {e}")
        return {"web_context": ""}


async def assistant_node(state: ChatState) -> dict:
    """Generate a response using the context and message history."""
    if state.get("error"):
        return {"messages": [AIMessage(content=f"Error: {state['error']}")]}
        
    llm = llm_factory(state.get("provider", "gemini")) 
    
    context = state.get("context", "")
    web_context = state.get("web_context", "")
    
    system_prompt = (
        "You are an expert marketing assistant. Use the following sources to answer the user.\n\n"
        f"KNOWLEDGE BASE CONTEXT:\n{context}\n\n"
        f"WEB SEARCH CONTEXT:\n{web_context}\n\n"
        "Instructions:\n"
        "1. Prioritize Knowledge Base if relevant.\n"
        "2. If Web Search was used, synthesize it with KB findings.\n"
        "3. If neither have the answer, use your internal knowledge but be transparent."
    )
    
    full_messages = [{"role": "system", "content": system_prompt}] + state["messages"]
    
    try:
        response = await llm.ainvoke(full_messages, config={"tags": ["assistant_llm"]})
        return {"messages": [response]}
    except Exception as e:
        logger.error(f"Chat assistant_node error: {e}")
        error_msg = str(e).lower()
        if "429" in error_msg or "quota" in error_msg or "exhausted" in error_msg or "too many requests" in error_msg:
            return {"messages": [AIMessage(content="⚠️ **Gemini API Limit Reached.**\n\nYou've hit the Google Gemini Free Tier rate limit (15 requests per minute). Please wait a moment and try again, or switch your model to **Llama 3 (Groq)** using the dropdown above.")]}
        return {"messages": [AIMessage(content="I encountered an error processing your request.")]}



# ---------------------------------------------------------------------------
# Graph Builder
# ---------------------------------------------------------------------------

def build_chat_graph():
    g = StateGraph(ChatState)
    g.add_node("router", router_node)
    g.add_node("retrieve", retrieve_node)
    g.add_node("web_search", web_search_node)
    g.add_node("assistant", assistant_node)
    g.add_node("campaign_gen", campaign_node)
    
    g.set_entry_point("router")
    
    # Branching
    g.add_conditional_edges(
        "router",
        lambda x: x["intent"],
        {
            "chat": "retrieve",
            "campaign": "campaign_gen"
        }
    )
    
    g.add_edge("retrieve", "web_search")
    g.add_edge("web_search", "assistant")
    g.add_edge("assistant", END)
    g.add_edge("campaign_gen", END)
    
    return g.compile()

# Singleton
chat_graph = build_chat_graph()

# Helper for the router
async def run_chat_v2(workspace_id: str, user_id: str, thread_id: Optional[str], messages: list[BaseMessage], provider: str, use_web_search: bool):
    """Execute the chat graph."""
    import asyncio
    
    initial_state = {
        "messages": messages,
        "workspace_id": workspace_id,
        "user_id": user_id,
        "thread_id": thread_id,
        "use_web_search": use_web_search,
        "provider": provider,
        "intent": "chat",
        "context": "",
        "web_context": "",
        "error": None
    }
    
    final = await chat_graph.ainvoke(initial_state)
    return final
