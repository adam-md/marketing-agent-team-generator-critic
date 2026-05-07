from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .routers import campaigns, documents, v2_campaigns, composio

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.CORS_ORIGINS.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(campaigns.router)
app.include_router(documents.router)
app.include_router(v2_campaigns.router)
app.include_router(composio.router)

@app.get("/")
def read_root():
    return {"status": "ok"}
