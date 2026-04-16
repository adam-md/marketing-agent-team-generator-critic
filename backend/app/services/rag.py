from langchain_text_splitters import RecursiveCharacterTextSplitter
from .llm import get_embeddings
from ..database import get_supabase
import uuid
import math
import json

def chunk_and_embed(workspace_id: str, title: str, source_type: str, text_content: str):
    splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
    chunks = splitter.split_text(text_content)
    
    if not chunks:
        return str(uuid.uuid4()), 0
        
    embeddings_model = get_embeddings()
    embeddings = embeddings_model.embed_documents(chunks)
    
    supabase = get_supabase()
    
    # 🧹 Upsert Behavior: Prevent Duplication by deleting any old matching files first!
    supabase.table("documents").delete().eq("workspace_id", workspace_id).eq("title", title).execute()
    
    document_id = str(uuid.uuid4())
    records = []
    
    for i, chunk in enumerate(chunks):
        records.append({
            "id": document_id if i == 0 else str(uuid.uuid4()),
            "workspace_id": workspace_id,
            "title": title,
            "source_type": source_type,
            "content": chunk,
            "embedding": embeddings[i][:768]
        })
        
    supabase.table("documents").insert(records).execute()
    return document_id, len(chunks)

def query_context(workspace_id: str, query: str, top_k: int = 5) -> str:
    embeddings_model = get_embeddings()
    # Ensure query embedding matches the shortened 768-D architecture in the database
    query_embedding = embeddings_model.embed_query(query)[:768]
    
    supabase = get_supabase()
    res = supabase.table("documents").select("content, embedding").eq("workspace_id", workspace_id).execute()
    data = res.data
    
    if not data:
        return ""
        
    def cosine_sim(a, b):
        dot = sum(x*y for x,y in zip(a,b))
        mag_a = math.sqrt(sum(x*x for x in a))
        mag_b = math.sqrt(sum(y*y for y in b))
        if mag_a == 0 or mag_b == 0: return 0.0
        return dot / (mag_a * mag_b)
        
    scored = []
    for row in data:
        emb_val = row["embedding"]
        if isinstance(emb_val, str):
            emb_val = json.loads(emb_val)
            
        sim = cosine_sim(query_embedding, emb_val)
        scored.append((sim, row["content"]))
        
    scored.sort(key=lambda x: x[0], reverse=True)
    top_docs = [item[1] for item in scored[:top_k]]
    
    return "\n\n".join(top_docs)
