from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_reports_service_ready():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "opex-ai"}


def test_capabilities_report_configured_and_planned_features_honestly():
    response = client.get("/v1/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["stage"] == "llm-gateway-and-planner"
    statuses = {item["name"]: item["status"] for item in payload["capabilities"]}
    assert statuses["text_llm_gateway"] in {"ready", "not_configured"}
    assert statuses["bounded_task_planner"] == "ready"
    assert statuses["agent_orchestration"] == "planned"
    assert statuses["video_analysis"] == "planned"
