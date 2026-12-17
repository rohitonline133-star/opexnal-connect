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
