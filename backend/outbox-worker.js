import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || "";
const webhookUrl = process.env.OUTBOX_WEBHOOK_URL || "";
const secret = process.env.OUTBOX_WEBHOOK_SECRET || "";
const pollMs = Math.max(250, Math.min(Number(process.env.OUTBOX_POLL_MS || 1500), 30000));
const batchSize = Math.max(1, Math.min(Number(process.env.OUTBOX_BATCH_SIZE || 10), 100));
const maxAttempts = Math.max(1, Math.min(Number(process.env.OUTBOX_MAX_ATTEMPTS || 12), 30));
const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      max: 3,
    })
  : null;
let stopping = false;
let busy = false;

if (!pool) throw new Error("DATABASE_URL is required for the outbox worker.");
if (!webhookUrl || !secret || secret.length < 32) {
  throw new Error("OUTBOX_WEBHOOK_URL and a 32+ character OUTBOX_WEBHOOK_SECRET are required.");
}
const target = new URL(webhookUrl);
if (
  target.protocol !== "https:" &&
  !(target.hostname === "localhost" && target.protocol === "http:")
) {
  throw new Error("OUTBOX_WEBHOOK_URL must use HTTPS (HTTP is allowed only for localhost).");
}

function signature(timestamp, body) {
  return createHmac("sha256", secret)
    .update(timestamp + "." + body)
    .digest("hex");
}

async function claimBatch() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE opexnal_event_outbox
       SET dead_lettered_at=NOW(),locked_at=NULL,lock_token=NULL
       WHERE delivered_at IS NULL AND dead_lettered_at IS NULL
         AND attempts >= $1
         AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '2 minutes')`,
      [maxAttempts],
    );
    const selected = await client.query(
      `SELECT id,event_type,occurred_at,version,payload,attempts
       FROM opexnal_event_outbox
       WHERE delivered_at IS NULL AND available_at <= NOW()
         AND attempts < $1
         AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '2 minutes')
       ORDER BY created_at
       LIMIT $2
       FOR UPDATE SKIP LOCKED`,
      [maxAttempts, batchSize],
    );
    const claimed = [];
    for (const row of selected.rows) {
      const lockToken = randomUUID();
      await client.query(
        "UPDATE opexnal_event_outbox SET lock_token=$2,locked_at=NOW(),attempts=attempts+1 WHERE id=$1",
        [row.id, lockToken],
      );
      claimed.push({ ...row, lockToken });
    }
    await client.query("COMMIT");
    return claimed;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function deliver(event) {
  const body = JSON.stringify({
    id: event.id,
    type: event.event_type,
    occurredAt: new Date(event.occurred_at).toISOString(),
    version: event.version,
    payload: event.payload,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const mac = signature(timestamp, body);
  const response = await fetch(target, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-opexnal-event-timestamp": timestamp,
      "x-opexnal-event-signature": "sha256=" + mac,
      "x-opexnal-event-id": event.id,
    },
    body,
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Consumer returned HTTP " + response.status);
  await pool.query(
    "UPDATE opexnal_event_outbox SET delivered_at=NOW(),locked_at=NULL,lock_token=NULL,last_error=NULL WHERE id=$1 AND lock_token=$2",
    [event.id, event.lockToken],
  );
}

async function fail(event, error) {
  const message = String(error?.message || "Delivery failed").slice(0, 500);
  await pool.query(
    `UPDATE opexnal_event_outbox
     SET locked_at=NULL,lock_token=NULL,last_error=$3,
         dead_lettered_at=CASE WHEN attempts >= $4 THEN NOW() ELSE dead_lettered_at END,
         available_at=NOW() + (LEAST(3600, POWER(2, LEAST(attempts, 10))::integer) * INTERVAL '1 second')
     WHERE id=$1 AND lock_token=$2 AND delivered_at IS NULL`,
    [event.id, event.lockToken, message, maxAttempts],
  );
  console.error("Outbox delivery failed", {
    eventId: event.id,
    attempt: event.attempts + 1,
    error: message,
  });
}

async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    const events = await claimBatch();
    for (const event of events) {
      if (stopping) break;
      try {
        await deliver(event);
      } catch (error) {
        await fail(event, error);
      }
    }
  } finally {
    busy = false;
  }
}

async function shutdown() {
  stopping = true;
  while (busy) await new Promise((resolve) => setTimeout(resolve, 50));
  if (pool) await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
console.info("Opexnal transactional outbox worker started.");
while (!stopping) {
  await tick();
  if (!stopping) await new Promise((resolve) => setTimeout(resolve, pollMs));
}
await pool.end();
