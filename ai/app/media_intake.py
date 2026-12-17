"""Bounded media intake with optional fail-closed ClamAV scanning.

Signature checks are not malware scanning. Enable OPEX_AI_MALWARE_SCAN_REQUIRED
and install ClamAV on the host to require a scan before accepting an upload.
"""
import asyncio
import hashlib
import os
import tempfile
from pathlib import Path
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


async def _scan_with_clamav(path: str, executable: str, timeout: float) -> str:
    """Return clean/infected; scanner absence/errors are not treated as clean."""
    try:
        process = await asyncio.create_subprocess_exec(
            executable,
            "--no-summary",
            "--",
            path,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _stdout, _stderr = await asyncio.wait_for(process.communicate(), timeout=timeout)
    except FileNotFoundError as exc:
        raise RuntimeError("Configured malware scanner is unavailable.") from exc
    except asyncio.TimeoutError as exc:
        process.kill()
        await process.communicate()
        raise RuntimeError("Malware scan timed out.") from exc
    if process.returncode == 0:
        return "clean"
    if process.returncode == 1:
        return "infected"
    # Do not echo scanner output: it may contain untrusted filenames/details.
    raise RuntimeError("Malware scanner failed unexpectedly.")


@router.post("/intake")
async def intake_media(file: Annotated[UploadFile, File(...)]):
    if file.content_type not in _ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported media type.")

    settings = get_settings()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    digest = hashlib.sha256()
    total = 0
    first_chunk = b""
    temp_path: str | None = None

    try:
        with tempfile.NamedTemporaryFile(prefix="opex-media-", delete=False) as temp:
            temp_path = temp.name
            while chunk := await file.read(1024 * 1024):
                total += len(chunk)
                if total > max_bytes:
                    raise HTTPException(status_code=413, detail="Media file exceeds the configured limit.")
                if not first_chunk:
                    first_chunk = chunk[:32]
                digest.update(chunk)
                temp.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if not _signature_matches(file.content_type, first_chunk):
            raise HTTPException(status_code=415, detail="File content does not match its declared media type.")

        scan_status = "not_configured"
        if settings.malware_scan_required:
            try:
                scan_status = await _scan_with_clamav(
                    temp_path,
                    settings.malware_scanner_executable,
                    settings.malware_scan_timeout_seconds,
                )
            except RuntimeError as exc:
                raise HTTPException(status_code=503, detail="Malware scanning is unavailable; upload rejected.") from exc
            if scan_status != "clean":
                raise HTTPException(status_code=422, detail="Upload rejected by malware scanner.")

        return {
            "accepted": True,
            "media_type": file.content_type,
            "size_bytes": total,
            "sha256": digest.hexdigest(),
            "analysis_status": "not_configured",
            "malware_scan_status": scan_status,
            "message": (
                "File signature and size validated. AI content analysis is not enabled."
                if scan_status == "clean"
                else "File type and size validated; malware scanning was not configured."
            ),
        }
    finally:
        await file.close()
        if temp_path:
            try:
                os.unlink(temp_path)
            except FileNotFoundError:
                pass
