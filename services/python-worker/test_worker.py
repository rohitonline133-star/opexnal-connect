import unittest

from worker import EventEnvelope, parse_event


class ParseEventTests(unittest.TestCase):
    def test_accepts_valid_event(self):
        event = parse_event(
            '{"event_id":"evt-1","event_type":"feed.post.created",'
            '"occurred_at":"2026-12-14T00:00:00Z","payload":{"post_id":"p1"}}'
        )
        self.assertEqual(event, EventEnvelope(
            "evt-1", "feed.post.created", "2026-12-14T00:00:00Z", {"post_id": "p1"}
        ))

    def test_rejects_non_object(self):
        with self.assertRaises(ValueError):
            parse_event("[]")

    def test_rejects_missing_payload(self):
        with self.assertRaises(ValueError):
            parse_event('{"event_id":"evt-1","event_type":"x","occurred_at":"now"}')

    def test_rejects_oversized_event(self):
        with self.assertRaises(ValueError):
            parse_event(" " * 1_048_577)


if __name__ == "__main__":
    unittest.main()
