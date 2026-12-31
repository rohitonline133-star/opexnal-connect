from fastapi.testclient import TestClient

from app.main import app
from app.settings import Settings

client = TestClient(app)


def test_health_endpoint_reports_service():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "opex-ai"}


def test_capabilities_do_not_claim_missing_local_model_is_ready(monkeypatch, tmp_path):
    missing_model = tmp_path / "not-provisioned"
    monkeypatch.setattr(
        "app.main.get_settings",
        lambda: Settings(local_model_path=str(missing_model)),
    )

    response = client.get("/v1/capabilities")

    assert response.status_code == 200
    capabilities = {item["name"]: item["status"] for item in response.json()["capabilities"]}
    assert capabilities["text_llm_gateway"] == "not_configured"
    assert capabilities["image_analysis"] == "planned"
    assert capabilities["video_analysis"] == "planned"


def test_capabilities_report_configured_local_model_directory(monkeypatch, tmp_path):
    model_dir = tmp_path / "local-model"
    model_dir.mkdir()
    monkeypatch.setattr(
        "app.main.get_settings",
        lambda: Settings(local_model_path=str(model_dir)),
    )

    response = client.get("/v1/capabilities")

    assert response.status_code == 200
    capabilities = {item["name"]: item["status"] for item in response.json()["capabilities"]}
    assert capabilities["text_llm_gateway"] == "ready"
    assert "configuration status" in response.json()["note"]
