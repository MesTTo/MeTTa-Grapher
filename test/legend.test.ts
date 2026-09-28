/**
 * Purpose: hold the key to what a drawing shows: the committed picture to what
 *   the drawing's own writers draw now, outlined in the faces it is set in; a
 *   row for every role, both kinds of line and every region style; each
 *   role's sample in that role's face, and every heading and caption in the
 *   plain face.
 * Assumes: `npm run docs:gifs` writes `docs/media/legend.svg` from `legendSvg`
 *   through `outlined` [source 2026-09-28T02:10:00+10:00: tools/readme-gifs.mjs].
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { PLAIN_FACE, REGION_STYLES, ROLE_STYLES } from "../src/color.js";
import { outlined } from "../src/fonts-node.js";
import { keyGroups, legendSvg, type KeyGroup } from "../src/legend.js";
import { escapeText } from "../src/svg.js";
import { faceAttributes } from "../src/typefaces.js";

/** The group under a heading. */
function group(heading: string): KeyGroup {
  const found = keyGroups().find((one) => one.heading === heading);
  assert.ok(found !== undefined, `the key has no "${heading}"`);
  return found;
}

/** Each sample of a group, drawn where a row would draw it. */
const samples = (heading: string): string[] => group(heading).entries.map((entry) => entry.draw(0, 16));

describe("the key to what a drawing shows", () => {
  test("is the committed one", async () => {
    // The compiled test runs from build/test, two levels under the repository.
    const committed = readFileSync(new URL("../../docs/media/legend.svg", import.meta.url), "utf8");
    assert.equal(committed, await outlined(legendSvg()), "docs/media/legend.svg is stale: run npm run docs:gifs");
    assert.ok(!committed.includes("<text"), "the committed key carries its text as outlines, not as text");
  });

  test("has a row for every role, both kinds of line and every region style", () => {
    const roles = [...samples("What a head does"), ...samples("What an atom is")];
    for (const role of Object.keys(ROLE_STYLES)) {
      assert.equal(roles.filter((svg) => svg.includes(`class="mg-node mg-${role}"`)).length, 1, `${role} has other than one row`);
    }
    assert.equal(roles.length, Object.keys(ROLE_STYLES).length, "a row names no role");
    const lines = samples("What a line means");
    assert.equal(lines.length, 2);
    assert.equal(lines.filter((svg) => svg.includes("stroke-dasharray")).length, 1, "one of the two lines is dotted");
    const marks = samples("What else a drawing shows").join("");
    for (const [name, style] of Object.entries(REGION_STYLES)) {
      assert.ok(marks.includes(`stroke="${style.stroke}" stroke-width="1.25" stroke-dasharray="${style.dash}"`), `no row draws a ${name} box`);
    }
  });

  test("draws each role's sample in that role's face, and every heading and caption in the plain face", () => {
    for (const svg of [...samples("What a head does"), ...samples("What an atom is")]) {
      const role = /class="mg-node mg-([a-z]+)"/.exec(svg)?.[1] as keyof typeof ROLE_STYLES;
      const labels = svg.match(/<text [^>]*>/g) ?? [];
      assert.equal(labels.length, 1, `${role}'s sample has one label`);
      assert.ok((labels[0] as string).includes(faceAttributes(ROLE_STYLES[role].face)), `${role}'s label is not in ${ROLE_STYLES[role].face.file}`);
    }
    const drawn = legendSvg();
    for (const { heading, entries } of keyGroups()) {
      for (const text of [heading, ...entries.map((entry) => entry.meaning)]) {
        const at = drawn.indexOf(`>${escapeText(text)}</text>`);
        assert.ok(at >= 0, `"${text}" is not drawn`);
        const tag = drawn.slice(drawn.lastIndexOf("<text ", at), at);
        assert.ok(tag.includes(faceAttributes(PLAIN_FACE)), `"${text}" is not in the plain face`);
      }
    }
  });

  test("is the same picture every time it is drawn", () => {
    assert.equal(legendSvg(), legendSvg());
  });

  test("explains every verdict, its failure witness, and a sibling's hatch and shadow", () => {
    const alternatives = samples("Alternatives move together");
    assert.equal(alternatives.length, 5);
    for (const kind of ["taken", "near", "refused", "born", "query"]) {
      assert.equal(alternatives.filter(svg => svg.includes(`class="mg-bag-${kind}"`)).length, 1);
    }
    const ink = alternatives.join("");
    assert.ok(ink.includes('class="mg-match-witness"'));
    assert.ok(ink.includes('class="mg-match-tie"'));
    assert.ok(ink.includes('class="mg-bag-shadow"'));
    assert.ok(ink.includes('mg-bag-hatch'));
  });
});
