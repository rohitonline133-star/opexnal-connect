import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeMessageRequestText } from "../backend/message-request-policy.js";

test("trims and accepts a non-empty first-contact message", () => {
  assert.equal(normalizeMessageRequestText("  Hello there  "), "Hello there");
});

test("rejects empty and whitespace-only message requests", () => {
  assert.equal(normalizeMessageRequestText(""), null);
  assert.equal(normalizeMessageRequestText("   "), null);
});

test("rejects non-string and overlong message requests", () => {
  assert.equal(normalizeMessageRequestText(null), null);
  assert.equal(normalizeMessageRequestText(123), null);
  assert.equal(normalizeMessageRequestText("x".repeat(501)), null);
});

test("accepts the 500-character boundary", () => {
  assert.equal(normalizeMessageRequestText("x".repeat(500))?.length, 500);
});
