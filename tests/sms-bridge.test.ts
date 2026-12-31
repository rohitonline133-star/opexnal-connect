import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone } from "../backend/sms-bridge.js";

describe("normalizePhone", () => {
  it("normalizes a valid Indian mobile number", () => {
    assert.equal(normalizePhone("9876543210"), "+919876543210");
  });
  it("normalizes an Indian number with a leading zero", () => {
    assert.equal(normalizePhone("09876543210"), "+919876543210");
  });
  it("preserves valid E.164 international numbers", () => {
    assert.equal(normalizePhone("+14155552671"), "+14155552671");
  });
  it("rejects short, malformed, and non-string destinations", () => {
    assert.equal(normalizePhone("12345"), "");
    assert.equal(normalizePhone("call-me"), "");
    assert.equal(normalizePhone(null), "");
  });
});
