import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createMonetizationRouter } from "../backend/monetization-router.js";

const creatorId = "11111111-1111-4111-8111-111111111111";
const accountA = "22222222-2222-4222-8222-222222222222";
const accountB = "33333333-3333-4333-8333-333333333333";

async function withServer(
  run: (
    base: string,
    calls: Array<{ sql: string; params: unknown[] }>,
  ) => Promise<void>,
) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const client = {
    async query(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      if (sql.includes("SELECT id,currency FROM monetization_accounts")) {
        return {
          rowCount: 2,
          rows: [
            { id: accountA, currency: "INR" },
            { id: accountB, currency: "INR" },
          ],
        };
      }
      if (sql.includes("INSERT INTO monetization_transactions")) {
        return { rowCount: 1, rows: [{ id: params[0] }] };
      }
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pool = {
    async query(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      if (sql.includes("active_subscribers")) {
        return { rows: [{ active_subscribers: 2 }] };
      }
      if (sql.includes("GROUP BY a.currency")) {
        return {
          rows: [
            {
              currency: "INR",
              account_type: "creator",
              balance_minor: "12500",
            },
          ],
        };
      }
      if (sql.includes("FROM monetization_entries e")) return { rows: [] };
      return { rows: [] };
    },
    async connect() {
      return client;
    },
  };
  const app = express();
  app.use(express.json());
  const authRequired = (
    req: express.Request & { user?: { id: string } },
    _res: express.Response,
    next: express.NextFunction,
  ) => {
    req.user = { id: creatorId };
    next();
  };
  const adminRequired = (
    _req: express.Request,
    _res: express.Response,
    next: express.NextFunction,
  ) => next();
  app.use(
    "/api/v1/monetization",
    createMonetizationRouter({
      pool: pool as never,
      authRequired,
      adminRequired,
    }),
  );
  const server = createServer(app);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", resolve),
  );
  try {
    await run(
      `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}`,
      calls,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("creator summary returns server-derived ledger balance", async () => {
  await withServer(async (base) => {
    const response = await fetch(base + "/api/v1/monetization/summary");
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      balances: Array<{ balance_minor: string }>;
      activeSubscribers: number;
    };
    assert.equal(body.balances[0].balance_minor, "12500");
    assert.equal(body.activeSubscribers, 2);
  });
});

test("creator ledger query is scoped to the authenticated user", async () => {
  await withServer(async (base, calls) => {
    const response = await fetch(
      base + "/api/v1/monetization/ledger?limit=5000",
    );
    assert.equal(response.status, 200);
    assert.ok(
      calls.some(
        (call) =>
          call.sql.includes("a.owner_user_id=$1") &&
          call.params[0] === creatorId,
      ),
    );
  });
});

test("unbalanced accounting transaction is rejected before database writes", async () => {
  await withServer(async (base, calls) => {
    const response = await fetch(
      base + "/api/v1/monetization/admin/transactions",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: "provider:event:0001",
          source: "tip",
          description: "Creator tip",
          currency: "INR",
          postings: [
            { accountId: accountA, direction: "debit", amountMinor: 1000 },
            { accountId: accountB, direction: "credit", amountMinor: 900 },
          ],
        }),
      },
    );
    assert.equal(response.status, 400);
    assert.equal(calls.length, 0);
  });
});

test("balanced transaction is posted atomically with two ledger entries", async () => {
  await withServer(async (base, calls) => {
    const response = await fetch(
      base + "/api/v1/monetization/admin/transactions",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: "provider:event:0002",
          source: "tip",
          description: "Creator tip",
          currency: "INR",
          postings: [
            { accountId: accountA, direction: "debit", amountMinor: 1000 },
            { accountId: accountB, direction: "credit", amountMinor: 1000 },
          ],
        }),
      },
    );
    assert.equal(response.status, 201);
    const body = (await response.json()) as { status: string };
    assert.equal(body.status, "posted");
    assert.equal(
      calls.filter((call) =>
        call.sql.includes("INSERT INTO monetization_entries"),
      ).length,
      2,
    );
    assert.ok(calls.some((call) => call.sql === "COMMIT"));
  });
});
