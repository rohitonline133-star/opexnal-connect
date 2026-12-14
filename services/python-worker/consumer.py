"""Security primitives for polyglot webhook consumers.

The HTTP adapter supplies raw request bytes and headers. The caller must run
insert_inbox_once and its business side effect in the same database transaction.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import time
from typing import Any

_SIGNATURE = re.compile(r"^sha256=([0-9a-f]{64})$")


def verify_signed_event(
    secret: str,
    timestamp: str,
    body: bytes,
    signature: str,
    *,
    now: int | None = None,
    tolerance_seconds: int = 300,
) -> bool:
    if len(secret) < 32 or not timestamp.isdigit() or len(timestamp) > 12:
        return False
    match = _SIGNATURE.fullmatch(signature)
    if not match:
        return False
    current = int(time.time()) if now is None else now
    sent = int(timestamp)
    if abs(current - sent) > tolerance_seconds:
        return False
    expected = hmac.new(secret.encode("utf-8"), timestamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, match.group(1))


def insert_inbox_once(cursor: Any, consumer_name: str, event_id: str, event_type: str, version: int, payload: dict[str, Any]) -> bool:
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,120}", consumer_name):
        raise ValueError("Invalid consumer name.")
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", event_id):
        raise ValueError("Invalid event id.")
    if not re.fullmatch(r"[a-z][a-z0-9]*(\\.[a-z][a-z0-9_-]*)+", event_type):
        raise ValueError("Invalid event type.")
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise ValueError("Invalid event version.")
    if not isinstance(payload, dict):
        raise ValueError("Invalid event payload.")
    import json
    cursor.execute(
        """INSERT INTO opexnal_event_inbox (consumer_name,event_id,event_type,version,payload)
           VALUES (%s,%s,%s,%s,%s::jsonb) ON CONFLICT (consumer_name,event_id) DO NOTHING
           RETURNING event_id""",
        (consumer_name, event_id, event_type, version, json.dumps(payload, separators=(",", ":"))),
    )
    return cursor.fetchone() is not None
