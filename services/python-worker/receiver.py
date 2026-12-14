"""Minimal signed HTTP adapter for the Opexnal event inbox."""
from __future__ import annotations

import json
import logging
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from consumer import insert_inbox_once, verify_signed_event
from worker import parse_event

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("opexnal.event_receiver")
SECRET = os.environ.get("OUTBOX_WEBHOOK_SECRET", "")
DATABASE_URL = os.environ.get("DATABASE_URL", "")
PORT = int(os.environ.get("PORT", "8080"))
CONSUMER_NAME = os.environ.get("OPEXNAL_CONSUMER_NAME", "python-event-inbox")


class Handler(BaseHTTPRequestHandler):
    server_version = "OpexnalEventInbox"

    def do_GET(self):
        if self.path != "/health":
            self.send_error(404)
            return
        ready = False
        if SECRET and len(SECRET) >= 32 and DATABASE_URL:
            try:
                import psycopg
                with psycopg.connect(DATABASE_URL, connect_timeout=3) as connection:
                    connection.execute("SELECT 1")
                ready = True
            except Exception:
                ready = False
        self.send_response(200 if ready else 503)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps({"status": "ok" if ready else "not_ready", "service": "opexnal-python-inbox"}).encode())

    def do_POST(self):
        if self.path != "/events":
            self.send_error(404)
            return
        if not SECRET or len(SECRET) < 32 or not DATABASE_URL:
            self.send_error(503)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(400)
            return
        if length < 1 or length > 1_048_576:
            self.send_error(413)
            return
        body = self.rfile.read(length)
        timestamp = self.headers.get("x-opexnal-event-timestamp", "")
        signature = self.headers.get("x-opexnal-event-signature", "")
        if not verify_signed_event(SECRET, timestamp, body, signature):
            self.send_error(401)
            return
        try:
            event = parse_event(body.decode("utf-8"))
        except (UnicodeDecodeError, ValueError, json.JSONDecodeError):
            self.send_error(400)
            return
        try:
            import psycopg
            with psycopg.connect(DATABASE_URL, connect_timeout=5) as connection:
                with connection.cursor() as cursor:
                    inserted = insert_inbox_once(
                        cursor, CONSUMER_NAME, event.event_id,
                        event.event_type, event.version, event.payload,
                    )
            self.send_response(202 if inserted else 200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(json.dumps({"accepted": True, "duplicate": not inserted}).encode())
        except Exception:
            logger.exception("Could not persist incoming event")
            self.send_error(503)

    def log_message(self, fmt, *args):
        logger.info("request %s", args[1] if len(args) > 1 else "completed")


if __name__ == "__main__":
    if len(SECRET) < 32 or not DATABASE_URL:
        raise RuntimeError("OUTBOX_WEBHOOK_SECRET (32+ chars) and DATABASE_URL are required.")
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    logger.info("Opexnal Python event inbox listening on port %s", PORT)
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
