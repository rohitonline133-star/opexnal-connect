from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_reports_service_ready():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "opex-ai"}


def test_capabilities_do_not_claim_unimplemented_features():
    response = client.get("/v1/capabilities")
    assert response.status_code == 200
    payload = response.json()
    assert payload["stage"] == "foundation"
    statuses = {item["name"]: item["status"] for item in payload["capabilities"]}
    assert statuses["text_llm"] == "not_configured"
    assert statuses["agent_orchestration"] == "planned"
    assert statuses["video_analysis"] == "planned"
