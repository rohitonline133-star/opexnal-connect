import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL || "";

if (!databaseUrl) {
  console.log("DATABASE_URL is not configured; skipping database migrations.");
  process.exit(0);
}

const client = new Client({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  connectionTimeoutMillis: 10000,
});

const migrations = [
  { id: "0000_base_schema", file: "backend/schema.sql" },
  {
    id: "20261022_first_party_security_social",
    file: "backend/migrations/20261022_first_party_security_social.sql",
  },
  { id: "20261104_account_recovery", file: "backend/migrations/20261104_account_recovery.sql" },
  { id: "20261106_post_archive", file: "backend/migrations/20261106_post_archive.sql" },
  {
    id: "20261106_post_like_visibility",
    file: "backend/migrations/20261106_post_like_visibility.sql",
  },
  { id: "20261201_email_signup_otp", file: "backend/migrations/20261201_email_signup_otp.sql" },
  {
    id: "20261202_username_case_insensitive",
    file: "backend/migrations/20261202_username_case_insensitive.sql",
  },
  { id: "20261214_event_outbox", file: "backend/migrations/20261214_event_outbox.sql" },
  {
    id: "20261215_shared_api_rate_limits",
    file: "backend/migrations/20261215_shared_api_rate_limits.sql",
  },
  {
    id: "20261216_age_appropriate_account_controls",
    file: "backend/migrations/20261216_age_appropriate_account_controls.sql",
  },
  { id: "20261216_message_requests", file: "backend/migrations/20261216_message_requests.sql" },
];

async function main() {
  await client.connect();
  await client.query("SELECT pg_advisory_lock(hashtext('opexnal-schema-migrations'))");
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS opexnal_schema_migrations (
        id VARCHAR(120) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const migration of migrations) {
      const applied = await client.query("SELECT 1 FROM opexnal_schema_migrations WHERE id = $1", [
        migration.id,
      ]);
      if (applied.rowCount > 0) {
        console.log(`Already applied: ${migration.id}`);
        continue;
      }

      const sql = await readFile(path.resolve(process.cwd(), migration.file), "utf8");
      console.log(`Applying: ${migration.id}`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO opexnal_schema_migrations (id) VALUES ($1)", [
          migration.id,
        ]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${migration.id} failed: ${error.message}`, { cause: error });
      }
    }
    console.log("Database schema is up to date.");
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext('opexnal-schema-migrations'))");
    await client.end();
  }
}

main().catch((error) => {
  console.error("Database migration failed:", error.message);
  process.exitCode = 1;
});
