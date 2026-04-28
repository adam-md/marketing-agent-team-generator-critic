from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    LLM_PROVIDER: str = "gemini"
    TAVILY_API_KEY: str = ""
    CORS_ORIGINS: str = "http://localhost:5173"
    COMPOSIO_API_KEY: str = ""  # optional — set in .env to enable Composio posting tools

    model_config = {"env_file": ".env"}

settings = Settings()
