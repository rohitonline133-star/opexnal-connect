import { test } from "node:test";
import assert from "node:assert/strict";
import { createHealthHandlers } from "../backend/health-checks.js";

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("liveness does not depend on PostgreSQL availability", () => {
  const handlers = createHealthHandlers({ pool: null });
  const response = responseRecorder();

  handlers.live({}, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.status, "ok");
});

test("readiness reports an unconfigured database as unavailable", async () => {
  const handlers = createHealthHandlers({ pool: null });
  const response = responseRecorder();

  await handlers.ready({}, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.reason, "database_not_configured");
});

test("readiness checks PostgreSQL before accepting traffic", async () => {
  let queryCount = 0;
  const handlers = createHealthHandlers({
    pool: {
      async query(sql) {
        queryCount += 1;
        assert.equal(sql, "SELECT 1");
        return { rowCount: 1 };
      },
    },
  });
  const response = responseRecorder();

  await handlers.ready({}, response);

  assert.equal(queryCount, 1);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.database, "connected");
});

test("readiness fails closed when PostgreSQL is unavailable", async () => {
  const handlers = createHealthHandlers({
    pool: {
      async query() {
        throw new Error("database unavailable");
      },
    },
  });
  const response = responseRecorder();

  await handlers.ready({}, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.reason, "database_unavailable");
});

test("readiness stops routing traffic while the instance is draining", async () => {
  let queryCount = 0;
  const handlers = createHealthHandlers({
    pool: {
      async query() {
        queryCount += 1;
      },
    },
    isShuttingDown: () => true,
  });
  const response = responseRecorder();

  await handlers.ready({}, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.reason, "shutting_down");
  assert.equal(queryCount, 0);
});
