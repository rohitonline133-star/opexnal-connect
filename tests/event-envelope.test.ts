import assert from "node:assert/strict";
import test from "node:test";
import { parseEventEnvelope } from "../backend/event-envelope.js";

const valid = {
  id: "evt-1",
  type: "feed.post.created",
  occurredAt: "2026-12-14T00:00:00Z",
  version: 1,
  payload: { postId: "p1" },
};

test("accepts the shared event envelope", () => {
  assert.deepEqual(parseEventEnvelope(valid), valid);
});

test("rejects missing and unexpected fields", () => {
  const { version: _version, ...missing } = valid;
  assert.throws(() => parseEventEnvelope(missing), TypeError);
  assert.throws(() => parseEventEnvelope({ ...valid, extra: true }), TypeError);
});

test("rejects invalid event type", () => {
  assert.throws(() => parseEventEnvelope({ ...valid, type: "Feed Post" }), TypeError);
});

test("rejects timestamps without timezone or with invalid dates", () => {
  assert.throws(
    () => parseEventEnvelope({ ...valid, occurredAt: "2026-12-14T00:00:00" }),
    TypeError,
  );
  assert.throws(
    () => parseEventEnvelope({ ...valid, occurredAt: "2026-02-30T00:00:00Z" }),
    TypeError,
  );
});

test("rejects invalid version and non-object payload", () => {
  assert.throws(() => parseEventEnvelope({ ...valid, version: 0 }), TypeError);
  assert.throws(() => parseEventEnvelope({ ...valid, version: 1.5 }), TypeError);
  assert.throws(() => parseEventEnvelope({ ...valid, payload: [] }), TypeError);
});

test("rejects oversized identifiers", () => {
  assert.throws(() => parseEventEnvelope({ ...valid, id: "x".repeat(129) }), TypeError);
});
