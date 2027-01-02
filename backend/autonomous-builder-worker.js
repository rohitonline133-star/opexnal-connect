import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL || "";
const pollMs = Math.max(1000, Math.min(Number(process.env.OPEXNAL_BUILDER_POLL_MS || 5000), 60000));
const workerId = "builder-" + (process.env.RENDER_INSTANCE_ID || randomUUID());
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
      "SELECT id, task_type, attempts, max_attempts, status FROM opexnal_builder_tasks WHERE (status='queued' AND available_at <= NOW()) OR (status='running' AND locked_at < NOW() - INTERVAL '5 minutes') ORDER BY CASE WHEN status='running' THEN 0 ELSE 1 END, available_at, created_at LIMIT 1 FOR UPDATE SKIP LOCKED",
    );
    if (!selected.rowCount) {
      await client.query("COMMIT");
      return null;
    }
    const task = selected.rows[0];
    const lockToken = randomUUID();
    await client.query(
      "UPDATE opexnal_builder_tasks SET status='running', attempts=attempts+1, locked_at=NOW(), lock_token=$2, worker_id=$3, started_at=COALESCE(started_at,NOW()), updated_at=NOW(), last_error=NULL WHERE id=$1",
      [task.id, lockToken, workerId],
    );
    await client.query(
      "INSERT INTO opexnal_builder_task_events (task_id,from_status,to_status,message) VALUES ($1,$2,'running',$3)",
      [
        task.id,
        task.status,
        task.status === "running" ? "Recovered expired worker lease" : "Claimed by worker",
      ],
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

async function runBuiltInTask(type) {
  if (type === "db.health") {
    const result = await pool.query("SELECT 1 AS ok, NOW() AS checked_at");
    return {
      task: type,
      status: result.rows[0].ok === 1 ? "healthy" : "unhealthy",
      checkedAt: result.rows[0].checked_at,
    };
  }
  if (type === "queue.stats") {
    const result = await pool.query(
      "SELECT status, COUNT(*)::int AS count FROM opexnal_builder_tasks GROUP BY status ORDER BY status",
    );
    return {
      task: type,
      counts: Object.fromEntries(result.rows.map((row) => [row.status, row.count])),
      checkedAt: new Date().toISOString(),
    };
  }
  const error = new Error("Unsupported built-in task type.");
  error.permanent = true;
  throw error;
}

async function finishTask(task, result) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      "UPDATE opexnal_builder_tasks SET status='succeeded', result=$3::jsonb, locked_at=NULL, lock_token=NULL, worker_id=NULL, finished_at=NOW(), updated_at=NOW(), last_error=NULL WHERE id=$1 AND lock_token=$2 AND status='running'",
      [task.id, task.lockToken, JSON.stringify(result)],
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return;
    }
    await client.query(
      "INSERT INTO opexnal_builder_task_events (task_id,from_status,to_status,message) VALUES ($1,'running','succeeded','Built-in check completed')",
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
  const message = String((error && error.message) || "Task failed").slice(0, 1000);
  const permanent = error.permanent === true || task.attempts >= task.max_attempts;
  const nextStatus = permanent ? "blocked" : "queued";
  const delaySeconds = Math.min(3600, 15 * 2 ** Math.min(task.attempts, 8));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      "UPDATE opexnal_builder_tasks SET status=$3, locked_at=NULL, lock_token=NULL, worker_id=NULL, last_error=$4, available_at=CASE WHEN $3='queued' THEN NOW() + ($5 * INTERVAL '1 second') ELSE available_at END, finished_at=CASE WHEN $3='blocked' THEN NOW() ELSE NULL END, updated_at=NOW() WHERE id=$1 AND lock_token=$2 AND status='running'",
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
      const result = await runBuiltInTask(task.task_type);
      await finishTask(task, result);
      console.info("Builder task completed", { taskId: task.id, taskType: task.task_type });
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
console.info("Opexnal API-free builder worker started", { workerId, pollMs });
while (!stopping) {
  await tick().catch((error) =>
    console.error("Builder polling failed", (error && error.message) || "unknown error"),
  );
  if (!stopping) await new Promise((resolve) => setTimeout(resolve, pollMs));
}
await pool.end();
