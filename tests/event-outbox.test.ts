import assert from "node:assert/strict";
import test from "node:test";
import { enqueueEvent } from "../backend/event-outbox.js";

test("enqueueEvent writes a versioned event using the caller transaction", async () => {
  const calls = [];
  const client = {
    query: async (...args) => {
      calls.push(args);
      return { rowCount: 1 };
    },
  };
  const id = await enqueueEvent(client, "message.created", { messageId: "m-1" }, "event-1");
  assert.equal(id, "event-1");
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /INSERT INTO opexnal_event_outbox/);
  assert.deepEqual(calls[0][1], ["event-1", "message.created", '{"messageId":"m-1"}']);
});

test("enqueueEvent rejects malformed event types and non-object payloads", async () => {
  const client = {
    query: async () => {
      throw new Error("must not write");
    },
  };
  await assert.rejects(() => enqueueEvent(client, "Message Created", {}), TypeError);
  await assert.rejects(() => enqueueEvent(client, "message.created", []), TypeError);
  await assert.rejects(() => enqueueEvent(client, "message.created", null), TypeError);
});
