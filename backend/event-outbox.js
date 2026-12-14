import { createHmac, randomUUID } from "node:crypto";

export async function enqueueEvent(client, type, payload, id = randomUUID()) {
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9_-]*)+$/.test(type)) {
    throw new TypeError("Invalid event type.");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Event payload must be an object.");
  }
  await client.query(
    "INSERT INTO opexnal_event_outbox (id,event_type,occurred_at,version,payload) VALUES ($1,$2,NOW(),1,$3::jsonb)",
    [id, type, JSON.stringify(payload)],
  );
  return id;
}

export function signEventBody(secret, timestamp, body) {
  return createHmac("sha256", secret)
    .update(timestamp + "." + body)
    .digest("hex");
}
