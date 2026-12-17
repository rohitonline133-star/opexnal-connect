from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_media_intake_accepts_valid_png_signature():
    response = client.post(
        "/v1/media/intake",
        files={"file": ("pixel.png", b"\x89PNG\r\n\x1a\n" + b"payload", "image/png")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["accepted"] is True
    assert payload["analysis_status"] == "not_configured"
    assert payload["size_bytes"] > 0


def test_media_intake_rejects_mismatched_file_signature():
    response = client.post(
        "/v1/media/intake",
        files={"file": ("fake.png", b"not a png", "image/png")},
    )
    assert response.status_code == 415


def test_media_intake_rejects_unsupported_media_type():
    response = client.post(
        "/v1/media/intake",
        files={"file": ("script.sh", b"echo unsafe", "text/x-shellscript")},
    )
    assert response.status_code == 415


def test_media_intake_reports_scanning_not_configured_by_default():
    response = client.post(
        "/v1/media/intake",
        files={"file": ("pixel.png", b"\\x89PNG\\r\\n\\x1a\\n" + b"payload", "image/png")},
    )
    assert response.status_code == 200
    assert response.json()["malware_scan_status"] == "not_configured"


def test_media_intake_fails_closed_when_required_scanner_is_missing(monkeypatch):
    from app.settings import Settings

    monkeypatch.setattr(
        "app.media_intake.get_settings",
        lambda: Settings(malware_scan_required=True, malware_scanner_executable="missing-clamav"),
    )
    response = client.post(
        "/v1/media/intake",
        files={"file": ("pixel.png", b"\\x89PNG\\r\\n\\x1a\\n" + b"payload", "image/png")},
    )
    assert response.status_code == 503
    assert response.json()["detail"] == "Malware scanning is unavailable; upload rejected."
