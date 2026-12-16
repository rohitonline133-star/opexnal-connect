import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyAgeBand } from "../backend/age-policy.js";

const today = new Date("2026-12-16T12:00:00.000Z");

test("classifies a 13-year-old as a teen on their birthday", () => {
  assert.equal(classifyAgeBand("2013-12-16", today), "teen");
});

test("classifies a 17-year-old as a teen until their 18th birthday", () => {
  assert.equal(classifyAgeBand("2008-12-17", today), "teen");
  assert.equal(classifyAgeBand("2008-12-16", today), "adult");
});

test("rejects signup dates that would make the account younger than 13", () => {
  assert.equal(classifyAgeBand("2013-12-17", today), "underage");
});

test("rejects malformed, impossible and future dates", () => {
  assert.equal(classifyAgeBand("2026-02-30", today), null);
  assert.equal(classifyAgeBand("not-a-date", today), null);
  assert.equal(classifyAgeBand("2027-01-01", today), null);
  assert.equal(classifyAgeBand("2000-1-01", today), null);
});
