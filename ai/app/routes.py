from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.agent_planner import create_safe_plan
from app.model_gateway import (
    ModelNotConfiguredError,
    ModelProviderError,
    generate_text,
)
from app.settings import get_settings
from app.task_store import create_task, get_task

router = APIRouter(prefix="/v1")


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=12_000)


class ChatResponse(BaseModel):
    reply: str
    model_status: str


class PlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    objective: str = Field(min_length=1, max_length=2_000)


@router.post("/chat", response_model=ChatResponse, tags=["llm"])
async def chat(request: ChatRequest) -> ChatResponse:
    settings = get_settings()
    if len(request.message) > settings.max_prompt_chars:
        raise HTTPException(status_code=413, detail="Message is too long.")
    try:
        reply = await generate_text(request.message)
        return ChatResponse(reply=reply, model_status="connected")
    except ModelNotConfiguredError as exc:
        raise HTTPException(
            status_code=503,
            detail="LLM provider is not configured. Set provider secrets on the server.",
        ) from exc
    except ModelProviderError as exc:
        raise HTTPException(status_code=502, detail="LLM provider request failed.") from exc


@router.post("/tasks/plan", tags=["agents"])
async def plan_task(request: PlanRequest):
    try:
        plan = create_safe_plan(request.objective)
        record = create_task(request.objective, plan.model_dump(mode="json"))
        return {"task": record, "approval_required": True}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/tasks/{task_id}", tags=["agents"])
async def read_task(task_id: str):
    record = get_task(task_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Task not found.")
    return record
