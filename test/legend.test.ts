/**
 * Purpose: hold the committed key to the graph view to what the drawing's own
 *   writers draw now, and to a row for every role.
 * Assumes: `npm run docs:gifs` writes `docs/media/legend.svg` from `legendSvg`
 *   [source 2026-09-27T18:35:27+10:00: tools/readme-gifs.mjs].
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { ROLE_STYLES } from "../src/color.js";
import { legendSvg } from "../src/legend.js";

describe("the key to the graph view", () => {
  test("is the committed one, and draws every role once", () => {
    const drawn = legendSvg();
    // The compiled test runs from build/test, two levels under the repository.
    const committed = readFileSync(new URL("../../docs/media/legend.svg", import.meta.url), "utf8");
    assert.equal(committed, drawn, "docs/media/legend.svg is stale: run npm run docs:gifs");
    for (const role of Object.keys(ROLE_STYLES)) {
      assert.equal(drawn.split(`class="mg-node mg-${role}"`).length - 1, 1, `${role} is drawn other than once`);
    }
    assert.equal((drawn.match(/stroke-dasharray/g) ?? []).length, 8, "the held line is not drawn dotted in all eight segments");
  });
});
