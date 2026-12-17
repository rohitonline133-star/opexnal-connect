"""In-memory task state for the first development milestone.

Replace with PostgreSQL persistence before multi-worker or production use.
"""
from datetime import datetime, timezone
from enum import StrEnum
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field


class TaskStatus(StrEnum):
    PROPOSED = "proposed"
    AWAITING_APPROVAL = "awaiting_approval"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class TaskRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: str
    objective: str
    status: TaskStatus
    created_at: datetime
    plan: dict = Field(default_factory=dict)


_TASKS: dict[str, TaskRecord] = {}


def create_task(objective: str, plan: dict) -> TaskRecord:
    record = TaskRecord(
        task_id=str(uuid4()),
        objective=objective,
        status=TaskStatus.AWAITING_APPROVAL,
        created_at=datetime.now(timezone.utc),
        plan=plan,
    )
    _TASKS[record.task_id] = record
    return record


def get_task(task_id: str) -> TaskRecord | None:
    return _TASKS.get(task_id)
