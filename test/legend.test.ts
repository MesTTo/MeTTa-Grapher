/**
 * Purpose: hold the committed key to the graph view to what the drawing's own
 *   writers draw now, outlined in the faces it is set in, and to a row for
 *   every role, each in its role's face.
 * Assumes: `npm run docs:gifs` writes `docs/media/legend.svg` from `legendSvg`
 *   through `outlined` [source 2026-09-28T02:10:00+10:00: tools/readme-gifs.mjs].
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { PLAIN_FACE, ROLE_STYLES } from "../src/color.js";
import { outlined } from "../src/fonts-node.js";
import { legendSvg } from "../src/legend.js";
import { faceAttributes } from "../src/typefaces.js";

describe("the key to the graph view", () => {
  test("is the committed one, and draws every role once", async () => {
    const drawn = legendSvg();
    // The compiled test runs from build/test, two levels under the repository.
    const committed = readFileSync(new URL("../../docs/media/legend.svg", import.meta.url), "utf8");
    assert.equal(committed, await outlined(drawn), "docs/media/legend.svg is stale: run npm run docs:gifs");
    assert.ok(!committed.includes("<text"), "the committed key carries its text as outlines, not as text");
    for (const role of Object.keys(ROLE_STYLES)) {
      assert.equal(drawn.split(`class="mg-node mg-${role}"`).length - 1, 1, `${role} is drawn other than once`);
    }
    assert.equal((drawn.match(/stroke-dasharray/g) ?? []).length, 8, "the held line is not drawn dotted in all eight segments");
  });

  test("draws each role's sample in that role's face, and every caption in the plain face", () => {
    const drawn = legendSvg();
    for (const [role, style] of Object.entries(ROLE_STYLES)) {
      // The sample is the one node of its role; its label is the text inside it.
      const node = drawn.split(`class="mg-node mg-${role}"`)[1]?.split("</g>")[0] ?? "";
      const labels = node.match(/<text [^>]*>/g) ?? [];
      assert.equal(labels.length, 1, `${role}'s sample has one label`);
      assert.ok((labels[0] as string).includes(faceAttributes(style.face)), `${role}'s label is not in ${style.face.file}`);
    }
    const captions = drawn.split(/<g class="mg-node[^"]*"[^>]*>.*?<\/g>/s).join("").match(/<text [^>]*>/g) ?? [];
    assert.ok(captions.length > 0);
    for (const caption of captions) assert.ok(caption.includes(faceAttributes(PLAIN_FACE)), `a caption is not in the plain face: ${caption}`);
  });
});
