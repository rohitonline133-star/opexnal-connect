import test from "node:test";
import assert from "node:assert/strict";
import {
  formatLocaleDate,
  formatLocaleNumber,
  formatLocaleTime,
  getIntlLocale,
  getLocaleDirection,
} from "../src/lib/locale-format";

test("normalizes supported and unsupported Intl locales", () => {
  assert.equal(getIntlLocale("hi"), "hi");
  assert.equal(getIntlLocale("not-a-locale"), "en");
});

test("formats numbers using the selected locale", () => {
  assert.equal(formatLocaleNumber(123456.7, "en"), "123,456.7");
  assert.equal(formatLocaleNumber(123456.7, "de"), "123.456,7");
});

test("formats valid dates and returns an empty string for invalid dates", () => {
  assert.notEqual(formatLocaleDate("2026-01-02T12:00:00Z", "en"), "");
  assert.equal(formatLocaleDate("not-a-date", "en"), "");
});

test("formats time with locale-aware hour conventions", () => {
  assert.notEqual(formatLocaleTime("2026-01-02T12:00:00Z", "en"), "");
});

test("sets RTL direction only for supported RTL locales", () => {
  assert.equal(getLocaleDirection("ar"), "rtl");
  assert.equal(getLocaleDirection("ur"), "rtl");
  assert.equal(getLocaleDirection("hi"), "ltr");
  assert.equal(getLocaleDirection("unknown"), "ltr");
});
