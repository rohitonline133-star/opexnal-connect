import test from "node:test";
import assert from "node:assert/strict";
import { SUPPORTED_LOCALES, normalizeLocale, isRtlLocale } from "../src/lib/supported-locales";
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

test("all 59 configured locales normalize and have valid Intl number formatting", () => {
  assert.equal(SUPPORTED_LOCALES.length, 59);
  for (const item of SUPPORTED_LOCALES) {
    assert.equal(normalizeLocale(item.code), item.code);
    assert.notEqual(formatLocaleNumber(1234.5, item.code), "");
  }
});

test("only the configured Arabic-script locales use RTL direction", () => {
  for (const code of ["ar", "fa", "he", "ur"]) assert.equal(isRtlLocale(code), true);
  for (const code of ["en", "hi", "gu", "bn", "zh-TW"]) assert.equal(isRtlLocale(code), false);
});


import { navigationMessages } from "../src/components/opexnal/locale-provider";

test("provides all five navigation labels for every supported locale", () => {
  const fallbackLocales = new Set(["en", "hi", "gu"]);
  for (const locale of SUPPORTED_LOCALES) {
    if (fallbackLocales.has(locale.code)) continue;
    const labels = navigationMessages[locale.code];
    assert.ok(labels, `Missing navigation translations for ${locale.code}`);
    for (const key of ["home", "reels", "create", "search", "profile"] as const) {
      assert.equal(typeof labels[key], "string", `Missing ${key} label for ${locale.code}`);
      assert.ok(labels[key].trim().length > 0, `Empty ${key} label for ${locale.code}`);
    }
  }
});
