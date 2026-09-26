/**
 * Purpose: hold docs/settings.md to the settings the parser reads: every
 *   setting a program may write has one row, no row names a setting it may not,
 *   and each row's default is the default, which a program writing that value
 *   shows by resolving to the defaults unchanged.
 * Assumes: a row is a Markdown table line whose first cell is a backticked
 *   `family key` and whose last cell is the backticked default, written as a
 *   program writes it. A row's range is prose the parser's refusals state and
 *   test/settings.test.ts holds; this does not read it.
 * Owns resources: one engine, disposed after the tests, and the scratch space
 *   `&pg-settings-doc`, emptied after each use.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { byCodePoint, type MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { DEFAULT_GRAPHER_SETTINGS, SETTING_PATHS, settingsFromSpace } from "../src/settings.js";

const DOC = readFileSync(new URL("../../docs/settings.md", import.meta.url), "utf8");
const ROWS = [...DOC.matchAll(/^\| `([a-z-]+ [a-z-]+)` \|.*\| `([^`]+)` \|$/gm)].map((match) => ({
  path: match[1] as string,
  written: match[2] as string,
}));

let engine: MeTTa;

before(async () => {
  engine = await open();
});

after(() => {
  engine.dispose();
});

test("every setting a program may write has one row, and no row names another", () => {
  assert.deepEqual(
    ROWS.map((row) => row.path).sort(byCodePoint),
    [...SETTING_PATHS].sort(byCodePoint),
  );
});

test("a program writing a row's default resolves to the defaults unchanged", () => {
  const space = engine.space("&pg-settings-doc");
  try {
    for (const { path, written } of ROWS) {
      space.clear();
      space.add(engine.parse(`(= (setting ${path}) ${written})`));
      assert.deepEqual(settingsFromSpace(engine, "&pg-settings-doc"), DEFAULT_GRAPHER_SETTINGS, path);
    }
  } finally {
    space.clear();
  }
});
