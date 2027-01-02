import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";

test("admin user and report screens use protected first-party APIs, not local sample records", async () => {
  const source = await readFile(
    new URL("../src/routes/_authenticated/admin.tsx", import.meta.url),
    "utf8",
  );

  assert.match(source, /apiUrl\("\/api\/v1\/admin\/users"\)/);
  assert.match(source, /apiUrl\("\/api\/v1\/admin\/reports\?status=pending"\)/);
  assert.match(source, /\/api\/v1\/admin\/users\/\$\{encodeURIComponent\(user\.id\)\}\/status/);
  assert.match(source, /\/api\/v1\/admin\/reports\/\$\{encodeURIComponent\(reportId\)\}/);
  assert.match(source, /Authorization:/);
  assert.match(source, /session\.token/);
  assert.match(source, /response\.status === 403/);
  assert.match(source, /response\.status === 401/);
  assert.doesNotMatch(source, /alex_creator|spammer_bot_99|Automated crypto giveaway scam link/);
});
