"""Opexnal event-envelope validator.

The wire format is defined by ../contracts/event-envelope.schema.json.
Queue delivery, retries, dead-letter handling and durable idempotency are
intentionally supplied by the deployment adapter, not this parser.
"""
from __future__ import annotations

import json
import logging
import re
import sys
from dataclasses import dataclass
from datetime import datetime
from typing import Any

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("opexnal.worker")

EVENT_TYPE = re.compile(r"^[a-z][a-z0-9]*(\.[a-z][a-z0-9_-]*)+$")
REQUIRED_FIELDS = {"id", "type", "occurredAt", "version", "payload"}


@dataclass(frozen=True)
class EventEnvelope:
    event_id: str
    event_type: str
    occurred_at: str
    version: int
    payload: dict[str, Any]


def parse_event(raw: str) -> EventEnvelope:
    if len(raw.encode("utf-8")) > 1_048_576:
        raise ValueError("event payload exceeds 1 MiB")
    value = json.loads(raw)
    if not isinstance(value, dict):
        raise ValueError("event must be a JSON object")
    if set(value) != REQUIRED_FIELDS:
        raise ValueError("event must contain exactly the shared contract fields")

    event_id = value["id"]
    event_type = value["type"]
    occurred_at = value["occurredAt"]
    version = value["version"]
    payload = value["payload"]
    if not isinstance(event_id, str) or not event_id.strip() or len(event_id) > 128:
        raise ValueError("id must be a non-empty string of at most 128 characters")
    if not isinstance(event_type, str) or len(event_type) > 160 or not EVENT_TYPE.fullmatch(event_type):
        raise ValueError("type must be a valid namespaced event type")
    if not isinstance(occurred_at, str):
        raise ValueError("occurredAt must be an ISO-8601 date-time")
    try:
        parsed_time = datetime.fromisoformat(occurred_at.replace("Z", "+00:00"))
        if parsed_time.tzinfo is None:
            raise ValueError("occurredAt must include a timezone")
    except ValueError as exc:
        raise ValueError("occurredAt must be an ISO-8601 date-time") from exc
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise ValueError("version must be a positive integer")
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    return EventEnvelope(event_id, event_type, occurred_at, version, payload)


def main() -> int:
    raw = sys.stdin.read(1_048_577)
    if not raw:
        logger.info("worker validator ready; no event supplied")
        return 0
    try:
        event = parse_event(raw)
    except (ValueError, json.JSONDecodeError) as exc:
        logger.error("rejected event envelope: %s", exc)
        return 2
    logger.info("validated event envelope type=%s id=%s version=%s", event.event_type, event.event_id, event.version)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
