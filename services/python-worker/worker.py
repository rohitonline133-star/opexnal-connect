"""Opexnal background-worker foundation.

This module validates an event envelope only. A durable queue adapter, retries,
dead-letter handling and database idempotency must be configured before workers
consume production events.
"""
from __future__ import annotations

import json
import logging
import sys
from dataclasses import dataclass
from typing import Any

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("opexnal.worker")


@dataclass(frozen=True)
class EventEnvelope:
    event_id: str
    event_type: str
    occurred_at: str
    payload: dict[str, Any]


def parse_event(raw: str) -> EventEnvelope:
    if len(raw.encode("utf-8")) > 1_048_576:
        raise ValueError("event payload exceeds 1 MiB")
    value = json.loads(raw)
    if not isinstance(value, dict):
        raise ValueError("event must be a JSON object")

    event_id = value.get("event_id")
    event_type = value.get("event_type")
    occurred_at = value.get("occurred_at")
    payload = value.get("payload")
    if not all(isinstance(item, str) and item.strip() for item in (event_id, event_type, occurred_at)):
        raise ValueError("event_id, event_type and occurred_at are required")
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    if len(event_id) > 128 or len(event_type) > 128:
        raise ValueError("event metadata is too long")
    return EventEnvelope(event_id, event_type, occurred_at, payload)


def main() -> int:
    raw = sys.stdin.read(1_048_577)
    if not raw:
        logger.info("worker foundation ready; no event supplied")
        return 0
    try:
        event = parse_event(raw)
    except (ValueError, json.JSONDecodeError) as exc:
        logger.error("rejected event envelope: %s", exc)
        return 2

    # Do not mark an event processed here: production handling must first use a
    # durable queue and a database-backed idempotency key in the same transaction.
    logger.info("validated event envelope type=%s id=%s", event.event_type, event.event_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
