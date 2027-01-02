import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";

const sqlSources = ["backend/server.js", "backend/sms-bridge.js"];

test("SQL query templates never interpolate request-controlled values", async () => {
  for (const file of sqlSources) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    const templateLiterals = source.matchAll(/(?:pool|client)\.query\(\s*`([\s\S]*?)`/g);

    for (const [, sql] of templateLiterals) {
      const expressions = [...sql.matchAll(/\$\{([^}]+)\}/g)].map((match) => match[1].trim());
      for (const expression of expressions) {
        assert.ok(
          [
            "tables[targetType]",
            'updates.join(", ")',
            'updates.join(",")',
            "column",
            "values.length",
          ].includes(expression),
          `${file} contains an unapproved SQL template expression: ${expression}`,
        );
      }
    }

    assert.doesNotMatch(
      source,
      /(?:pool|client)\.query\([^\n]*\$\{\s*(?:req\.|request\.|body\.|query\.)/,
      `${file} must not concatenate request data into SQL`,
    );
  }
});

test("dynamic SQL identifiers are selected only from fixed server-side allow-lists", async () => {
  const source = await readFile(new URL("../backend/server.js", import.meta.url), "utf8");

  assert.match(
    source,
    /const tables = \{\s*post:\s*"posts",\s*comment:\s*"post_comments",\s*user:\s*"users",\s*story:\s*"stories",\s*message:\s*"messages",\s*\};/,
  );

  assert.match(
    source,
    /const add = \(column, value\) => \{\s*values\.push\(value\);\s*updates\.push\(\x60\$\{column\}=\$\$\{values\.length\}\x60\);\s*\};/,
  );

  assert.match(source, /add\("display_name",/);
  assert.match(source, /add\("username",/);
  assert.match(source, /add\("is_private",/);
  assert.match(source, /add\("bio",/);
  assert.match(source, /add\("website",/);
  assert.match(source, /add\("location",/);
  assert.match(source, /add\("account_type",/);
  assert.match(source, /add\("show_activity_status",/);
  assert.match(
    source,
    /for \(const \[inputKey, column\] of \[\s*\["allowMentionsFrom", "allow_mentions_from"\],\s*\["allowTagsFrom", "allow_tags_from"\],\s*\]\)/,
  );
});
