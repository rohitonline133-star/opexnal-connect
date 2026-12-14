import unittest

from worker import EventEnvelope, parse_event


class ParseEventTests(unittest.TestCase):
    VALID = (
        '{"id":"evt-1","type":"feed.post.created",'
        '"occurredAt":"2026-12-14T00:00:00Z","version":1,'
        '"payload":{"postId":"p1"}}'
    )

    def test_accepts_shared_contract(self):
        event = parse_event(self.VALID)
        self.assertEqual(event, EventEnvelope(
            "evt-1", "feed.post.created", "2026-12-14T00:00:00Z", 1, {"postId": "p1"}
        ))

    def test_rejects_non_object(self):
        with self.assertRaises(ValueError):
            parse_event("[]")

    def test_rejects_missing_contract_field(self):
        with self.assertRaises(ValueError):
            parse_event('{"id":"evt-1","type":"feed.post.created","occurredAt":"2026-12-14T00:00:00Z","payload":{}}')

    def test_rejects_legacy_field_names(self):
        with self.assertRaises(ValueError):
            parse_event('{"event_id":"evt-1","event_type":"feed.post.created","occurred_at":"2026-12-14T00:00:00Z","version":1,"payload":{}}')

    def test_rejects_extra_fields(self):
        with self.assertRaises(ValueError):
            parse_event(self.VALID[:-1] + ',"unexpected":true}')

    def test_rejects_invalid_timestamp(self):
        raw = self.VALID.replace("2026-12-14T00:00:00Z", "not-a-date")
        with self.assertRaises(ValueError):
            parse_event(raw)

    def test_rejects_invalid_event_type(self):
        raw = self.VALID.replace("feed.post.created", "Feed Post")
        with self.assertRaises(ValueError):
            parse_event(raw)

    def test_rejects_timestamp_without_timezone(self):
        raw = self.VALID.replace("2026-12-14T00:00:00Z", "2026-12-14T00:00:00")
        with self.assertRaises(ValueError):
            parse_event(raw)

    def test_rejects_invalid_version(self):
        raw = self.VALID.replace('"version":1', '"version":0')
        with self.assertRaises(ValueError):
            parse_event(raw)

    def test_rejects_oversized_event(self):
        with self.assertRaises(ValueError):
            parse_event(" " * 1_048_577)


if __name__ == "__main__":
    unittest.main()
