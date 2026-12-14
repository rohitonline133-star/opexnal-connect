import hashlib
import hmac
import unittest

from consumer import insert_inbox_once, verify_signed_event


class SignedEventTests(unittest.TestCase):
    def test_accepts_valid_signature(self):
        secret = "s" * 32
        timestamp = "1765670400"
        body = b'{"id":"evt-1"}'
        mac = hmac.new(secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256).hexdigest()
        self.assertTrue(verify_signed_event(secret, timestamp, body, "sha256=" + mac, now=1765670400))

    def test_rejects_tampering_stale_and_short_secrets(self):
        secret = "s" * 32
        timestamp = "1765670400"
        body = b'{"id":"evt-1"}'
        mac = hmac.new(secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256).hexdigest()
        self.assertFalse(verify_signed_event(secret, timestamp, body + b" ", "sha256=" + mac, now=1765670400))
        self.assertFalse(verify_signed_event(secret, timestamp, body, "sha256=" + mac, now=1765671000))
        self.assertFalse(verify_signed_event("short", timestamp, body, "sha256=" + mac, now=1765670400))

    def test_inbox_insert_reports_first_delivery_only(self):
        class Cursor:
            def __init__(self, row): self.row = row
            def execute(self, sql, params): self.params = params
            def fetchone(self): return self.row
        self.assertTrue(insert_inbox_once(Cursor(("evt",)), "feed-consumer", "123e4567-e89b-12d3-a456-426614174000", "feed.post.created", 1, {"postId": "p1"}))
        self.assertFalse(insert_inbox_once(Cursor(None), "feed-consumer", "123e4567-e89b-12d3-a456-426614174000", "feed.post.created", 1, {"postId": "p1"}))

    def test_rejects_invalid_consumer_name(self):
        with self.assertRaises(ValueError):
            insert_inbox_once(object(), "bad consumer name", "123e4567-e89b-12d3-a456-426614174000", "feed.post.created", 1, {})


if __name__ == "__main__":
    unittest.main()
