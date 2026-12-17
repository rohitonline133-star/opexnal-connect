from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


AgentName = Literal[
    "research",
    "software_engineering",
    "multimodal_analysis",
    "data_analysis",
    "language",
    "career",
]


class TaskPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    objective: str = Field(min_length=1, max_length=2_000)
    agents: list[AgentName] = Field(min_length=1, max_length=4)
    steps: list[str] = Field(min_length=1, max_length=12)
    requires_user_approval: bool = True


def create_safe_plan(objective: str) -> TaskPlan:
    """Return a conservative deterministic plan until model-based planning is enabled."""
    cleaned = objective.strip()
    if not cleaned:
        raise ValueError("Task objective cannot be empty.")

    lowered = cleaned.casefold()
    agents: list[AgentName] = ["research"]
    if any(word in lowered for word in ("code", "app", "website", "software", "bug")):
        agents.append("software_engineering")
    if any(word in lowered for word in ("video", "image", "audio", "pdf")):
        agents.append("multimodal_analysis")
    if any(word in lowered for word in ("data", "sql", "spreadsheet")):
        agents.append("data_analysis")
    if any(word in lowered for word in ("translate", "language", "hindi", "english")):
        agents.append("language")
    if any(word in lowered for word in ("job", "career", "resume")):
        agents.append("career")

    return TaskPlan(
        objective=cleaned,
        agents=list(dict.fromkeys(agents))[:4],
        steps=[
            "Clarify the expected deliverable and constraints.",
            "Gather relevant information from approved sources.",
            "Prepare the work using authorized tools only.",
            "Verify the result and report limitations.",
        ],
        requires_user_approval=True,
    )
