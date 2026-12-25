import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../backend/password.js";

describe("Backend password hashing", () => {
  test("stores a salted scrypt hash and verifies the original password", async () => {
    const password = "Opexnal-Test-Password-2026!";
    const stored = await hashPassword(password);

    assert.match(stored, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.strictEqual(await verifyPassword(password, stored), true);
  });

  test("rejects an incorrect password", async () => {
    const stored = await hashPassword("Correct-Test-Password-2026!");
    assert.strictEqual(await verifyPassword("Incorrect-Test-Password-2026!", stored), false);
  });

  test("rejects malformed or unsupported stored hashes without throwing", async () => {
    assert.strictEqual(await verifyPassword("password", "bcrypt:not-a-valid-hash"), false);
    assert.strictEqual(await verifyPassword("password", "scrypt:xyz:123"), false);
    assert.strictEqual(await verifyPassword("password", null), false);
    assert.strictEqual(
      await verifyPassword(
        null,
        "scrypt:00000000000000000000000000000000:" + "0".repeat(128),
      ),
      false,
    );
  });
});
