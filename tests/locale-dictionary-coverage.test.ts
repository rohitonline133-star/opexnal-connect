import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const providerSource = readFileSync(
  new URL("../src/components/opexnal/locale-provider.tsx", import.meta.url),
  "utf8",
);

function localeKeys(locale: "en" | "hi" | "gu"): Set<string> {
  const start = providerSource.indexOf(`  ${locale}: {`);
  assert.notEqual(start, -1, `Missing ${locale} dictionary`);
  const end = providerSource.indexOf("\\n  },", start);
  assert.notEqual(end, -1, `Unterminated ${locale} dictionary`);
  const block = providerSource.slice(start, end);
  return new Set(
    [...block.matchAll(/^\\s{4}([A-Za-z][A-Za-z0-9]*):/gm)].map((match) => match[1]),
  );
}

test("Hindi and Gujarati have a translation for every English message key", () => {
  const englishKeys = localeKeys("en");
  assert.equal(englishKeys.size, 151);
  for (const locale of ["hi", "gu"] as const) {
    const translatedKeys = localeKeys(locale);
    const missing = [...englishKeys].filter((key) => !translatedKeys.has(key));
    assert.deepEqual(missing, [], `Missing ${locale} translations`);
  }
});
