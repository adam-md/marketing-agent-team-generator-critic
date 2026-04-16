import asyncio
from app.services.llm import llm_factory
from pydantic import BaseModel, Field

class Draft(BaseModel):
    platform: str
    content: str
class DraftsResponse(BaseModel):
    drafts: list[Draft]

async def test():
    llm = llm_factory("groq").with_structured_output(DraftsResponse)
    try:
        res = llm.invoke("Write 1 linkedin post and 1 x post")
        print("RES:", res)
    except Exception as e:
        print("ERROR:", e)

if __name__ == "__main__":
    asyncio.run(test())
