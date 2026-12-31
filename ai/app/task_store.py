"""Task persistence with PostgreSQL support and a local in-memory fallback."""
import json
from datetime import UTC, datetime
from enum import StrEnum
from uuid import uuid4

import psycopg
from pydantic import BaseModel, ConfigDict, Field

from app.settings import get_settings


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


def _database_url() -> str | None:
    return get_settings().database_url


def _ensure_table(connection: psycopg.Connection) -> None:
    # CREATE IF NOT EXISTS is safe to run per connection and avoids a process-
    # global flag incorrectly assuming every database has been initialized.
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS opex_ai_tasks (
            task_id TEXT PRIMARY KEY,
            objective TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL,
            plan JSONB NOT NULL DEFAULT '{}'::jsonb
        )
        """
    )


def _record_from_row(row) -> TaskRecord:
    task_id, objective, status, created_at, plan = row
    if isinstance(plan, str):
        plan = json.loads(plan)
    return TaskRecord(
        task_id=task_id,
        objective=objective,
        status=TaskStatus(status),
        created_at=created_at,
        plan=plan,
    )


def create_task(objective: str, plan: dict) -> TaskRecord:
    record = TaskRecord(
        task_id=str(uuid4()),
        objective=objective,
        status=TaskStatus.AWAITING_APPROVAL,
        created_at=datetime.now(UTC),
        plan=plan,
    )
    database_url = _database_url()
    if database_url:
        with psycopg.connect(database_url) as connection:
            _ensure_table(connection)
            row = connection.execute(
                """
                INSERT INTO opex_ai_tasks (task_id, objective, status, created_at, plan)
                VALUES (%s, %s, %s, %s, %s::jsonb)
                RETURNING task_id, objective, status, created_at, plan
                """,
                (record.task_id, record.objective, record.status.value,
                 record.created_at, json.dumps(record.plan)),
            ).fetchone()
        return _record_from_row(row)

    _TASKS[record.task_id] = record
    return record


def get_task(task_id: str) -> TaskRecord | None:
    database_url = _database_url()
    if database_url:
        with psycopg.connect(database_url) as connection:
            _ensure_table(connection)
            row = connection.execute(
                """
                SELECT task_id, objective, status, created_at, plan
                FROM opex_ai_tasks WHERE task_id = %s
                """,
                (task_id,),
            ).fetchone()
        return _record_from_row(row) if row else None

    return _TASKS.get(task_id)
