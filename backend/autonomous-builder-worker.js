import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || "";
const pollMs = Math.max(1000, Math.min(Number(process.env.OPEXNAL_BUILDER_POLL_MS || 5000), 60000));
const workerId = `builder-${process.env.RENDER_INSTANCE_ID || randomUUID()}`;
const maxOutputChars = 12000;
const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      max: 2,
      connectionTimeoutMillis: 10000,
    })
  : null;

if (!pool) throw new Error("DATABASE_URL is required for the Opexnal builder worker.");

let stopping = false;
let busy = false;

async function claimTask() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selected = await client.query(
      `SELECT id, task_type, instruction, attempts, max_attempts, status
       FROM opexnal_builder_tasks
       WHERE (status='queued' AND available_at <= NOW())
          OR (status='running' AND locked_at < NOW() - INTERVAL '5 minutes')
       ORDER BY CASE WHEN status='running' THEN 0 ELSE 1 END, available_at, created_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
    );
    if (!selected.rowCount) {
      await client.query("COMMIT");
      return null;
    }
    const task = selected.rows[0];
    const lockToken = randomUUID();
    await client.query(
      `UPDATE opexnal_builder_tasks
       SET status='running', attempts=attempts+1, locked_at=NOW(),
           lock_token=$2, worker_id=$3, started_at=COALESCE(started_at,NOW()),
           updated_at=NOW(), last_error=NULL
       WHERE id=$1`,
      [task.id, lockToken, workerId],
    );
    await client.query(
      "INSERT INTO opexnal_builder_task_events (task_id,from_status,to_status,message) VALUES ($1,$2,'running',$3)",
      [task.id, task.status, task.status === "running" ? "Recovered expired worker lease" : "Claimed by worker"],
    );
    await client.query("COMMIT");
    return { ...task, lockToken, attempts: task.attempts + 1 };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function requestPlan(instruction) {
  const apiKey = process.env.OPEXNAL_AI_API_KEY || "";
  const model = process.env.OPEXNAL_AI_MODEL || "";
  const baseUrl = (process.env.OPEXNAL_AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  if (!apiKey || !model) {
    const error = new Error("AI provider is not configured. Set OPEXNAL_AI_API_KEY and OPEXNAL_AI_MODEL in the worker's private environment.");
    error.permanent = true;
    throw error;
  }
  const endpoint = new URL(baseUrl + "/chat/completions");
  if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost") {
    const error = new Error("AI provider endpoint must use HTTPS.");
    error.permanent = true;
    throw error;
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 1800,
      messages: [
        {
          role: "system",
          content: "You are Opexnal's planning assistant. Produce an actionable, test-first engineering plan only. Do not output executable shell commands, credentials, secrets, exploit instructions, or claim work was completed. Respect P0-to-P5 order and require human review before code changes, merges, migrations, or deployments. Return concise Markdown.",
        },
        { role: "user", content: instruction },
      ],
    }),
    signal: AbortSignal.timeout(120000),
    redirect: "error",
  });
  if (!response.ok) {
    const error = new Error("AI provider returned HTTP " + response.status);
    error.retryable = response.status === 429 || response.status >= 500;
    throw error;
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("AI provider returned an empty plan.");
  return {
    model: String(data.model || model).slice(0, 120),
    plan: content.slice(0, maxOutputChars),
    generatedAt: new Date().toISOString(),
  };
}

async function finishTask(task, result) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE opexnal_builder_tasks
       SET status='succeeded', result=$3::jsonb, locked_at=NULL, lock_token=NULL,
           worker_id=NULL, finished_at=NOW(), updated_at=NOW(), last_error=NULL
       WHERE id=$1 AND lock_token=$2 AND status='running'`,
      [task.id, task.lockToken, JSON.stringify(result)],
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return;
    }
    await client.query(
      "INSERT INTO opexnal_builder_task_events (task_id,from_status,to_status,message) VALUES ($1,'running','succeeded','Plan generated; awaiting human review')",
      [task.id],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function failTask(task, error) {
  const message = String(error?.message || "Task failed").slice(0, 1000);
  const permanent = error?.permanent === true || task.attempts >= task.max_attempts;
  const nextStatus = permanent ? "blocked" : "queued";
  const delaySeconds = Math.min(3600, 15 * (2 ** Math.min(task.attempts, 8)));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE opexnal_builder_tasks
       SET status=$3, locked_at=NULL, lock_token=NULL, worker_id=NULL,
           last_error=$4, available_at=CASE WHEN $3='queued'
             THEN NOW() + ($5 * INTERVAL '1 second') ELSE available_at END,
           finished_at=CASE WHEN $3='blocked' THEN NOW() ELSE NULL END,
           updated_at=NOW()
       WHERE id=$1 AND lock_token=$2 AND status='running'`,
      [task.id, task.lockToken, nextStatus, message, delaySeconds],
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return;
    }
    await client.query(
      "INSERT INTO opexnal_builder_task_events (task_id,from_status,to_status,message) VALUES ($1,'running',$2,$3)",
      [task.id, nextStatus, message],
    );
    await client.query("COMMIT");
  } catch (writeError) {
    await client.query("ROLLBACK");
    throw writeError;
  } finally {
    client.release();
  }
  console.error("Builder task did not complete", { taskId: task.id, status: nextStatus, message });
}

async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    const task = await claimTask();
    if (!task) return;
    try {
      if (task.task_type !== "ai.plan") throw Object.assign(new Error("Unsupported task type."), { permanent: true });
      const result = await requestPlan(task.instruction);
      await finishTask(task, result);
      console.info("Builder plan completed", { taskId: task.id });
    } catch (error) {
      await failTask(task, error);
    }
  } finally {
    busy = false;
  }
}

async function shutdown() {
  stopping = true;
  while (busy) await new Promise((resolve) => setTimeout(resolve, 100));
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
console.info("Opexnal autonomous builder worker started", { workerId, pollMs });
while (!stopping) {
  await tick().catch((error) => console.error("Builder polling failed", error?.message || "unknown error"));
  if (!stopping) await new Promise((resolve) => setTimeout(resolve, pollMs));
}
await pool.end();
