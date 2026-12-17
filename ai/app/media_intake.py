"""Bounded media intake. This validates metadata and signatures only; it does not analyze content."""
import hashlib
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.settings import get_settings

router = APIRouter(prefix="/v1/media", tags=["multimodal"])

_ALLOWED_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/mp4",
    "application/pdf",
}


def _signature_matches(content_type: str, header: bytes) -> bool:
    if content_type == "image/jpeg":
        return header.startswith(bytes.fromhex("FFD8FF"))
    if content_type == "image/png":
        return header.startswith(bytes.fromhex("89504E470D0A1A0A"))
    if content_type == "image/gif":
        return header.startswith((b"GIF87a", b"GIF89a"))
    if content_type == "image/webp":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"
    if content_type == "video/mp4":
        return len(header) >= 8 and header[4:8] == b"ftyp"
    if content_type == "audio/mpeg":
        return header.startswith((b"ID3", b"\xff\xfb"))
    if content_type == "audio/wav":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WAVE"
    if content_type == "audio/mp4":
        return len(header) >= 8 and header[4:8] == b"ftyp"
    if content_type == "application/pdf":
        return header.startswith(b"%PDF-")
    return False


@router.post("/intake")
async def intake_media(file: Annotated[UploadFile, File(...)]):
    if file.content_type not in _ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported media type.")

    settings = get_settings()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    digest = hashlib.sha256()
    total = 0
    first_chunk = b""

    try:
        while chunk := await file.read(1024 * 1024):
            total += len(chunk)
            if total > max_bytes:
                raise HTTPException(status_code=413, detail="Media file exceeds the configured limit.")
            if not first_chunk:
                first_chunk = chunk[:32]
            digest.update(chunk)
    finally:
        await file.close()

    if total == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if not _signature_matches(file.content_type, first_chunk):
        raise HTTPException(status_code=415, detail="File content does not match its declared media type.")

    return {
        "accepted": True,
        "media_type": file.content_type,
        "size_bytes": total,
        "sha256": digest.hexdigest(),
        "analysis_status": "not_configured",
        "message": "File type and size validated. Malware scanning and AI analysis are not yet enabled.",
    }
