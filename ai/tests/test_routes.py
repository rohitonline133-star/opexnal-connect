from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_task_plan_endpoint_creates_approval_gated_task():
    response = client.post(
        "/v1/tasks/plan",
        json={"objective": "Build a website and analyze a video"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["approval_required"] is True
    assert payload["task"]["status"] == "awaiting_approval"
    assert "software_engineering" in payload["task"]["plan"]["agents"]


def test_task_status_endpoint_returns_created_task():
    created = client.post(
        "/v1/tasks/plan",
        json={"objective": "Prepare a research summary"},
    ).json()
    task_id = created["task"]["task_id"]

    response = client.get(f"/v1/tasks/{task_id}")
    assert response.status_code == 200
    assert response.json()["task_id"] == task_id


def test_unknown_task_returns_404():
    response = client.get("/v1/tasks/not-found")
    assert response.status_code == 404


def test_chat_reports_missing_model_provider_cleanly(monkeypatch):
    from app.routes import chat
    from app.routes import ChatRequest
    from fastapi import HTTPException
    import asyncio

    async def run():
        try:
            await chat(ChatRequest(message="Hello"))
        except HTTPException as exc:
            assert exc.status_code == 503

    asyncio.run(run())
