/**
 * Purpose: hold the geometry, palette, measurement and alignment to their
 *   recorded answers.
 * Assumes: `fixtures/pure.json` is what `pure-record.ts` answered when
 *   `npm run record` last ran [tested 2026-09-27T11:19:08+10:00: every
 *   comparison here passed against the file that run rewrote at
 *   2026-09-27T11:11:47+10:00].
 * Guarantees: every role's outline, every blend, every shortening and every
 *   alignment case is compared, so a drift anywhere in these four modules fails
 *   here rather than in a picture [source 2026-09-27T11:25:47+10:00: one
 *   comparison for each of the ten sections of fixtures/pure.json, and one for
 *   each case of `ALIGNMENTS`].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { numbering } from "../src/align.js";
import { graphemes, shorten, textUnits } from "../src/layout.js";
import { readFixture } from "./fixture.js";
import { ALIGNMENTS, alignment, pureAnswers, tree, type PureAnswers } from "./pure-record.js";

const EXPECTED = readFixture<PureAnswers>("pure.json");
const ANSWERS = pureAnswers();

describe("the drawing each module decides", () => {
  test("the palette itself: every role's fill, border, opacity and shape", () => {
    // Nothing else compared these. Breaking a fill to check that the gate
    // catches it found that the gate did not look at the colours at all.
    assert.deepEqual(ANSWERS.palette, EXPECTED.palette);
    assert.deepEqual(ANSWERS.paletteAliases, EXPECTED.paletteAliases);
    assert.deepEqual(ANSWERS.regions, EXPECTED.regions);
  });

  test("every role's outline, at four widths and two sizes", () => {
    assert.deepEqual(ANSWERS.shapes, EXPECTED.shapes);
  });

  test("every blend, in OKLab", () => {
    assert.deepEqual(ANSWERS.blend, EXPECTED.blend);
  });

  test("the heat ramp, either side of its middle", () => {
    assert.deepEqual(ANSWERS.heat, EXPECTED.heat);
  });

  test("a long label is cut in the middle, and no character is cut in two", () => {
    assert.deepEqual(ANSWERS.shorten, EXPECTED.shorten);
    // A surrogate pair is one cluster and never split, so the astral case
    // keeps whole characters on both sides of the ellipsis.
    assert.ok(!(ANSWERS.shorten["astral:10"] as string).includes("�"));
  });

  test("text is measured in the cells a monospace face draws it in", () => {
    assert.deepEqual(ANSWERS.units, EXPECTED.units);
  });

  test("shortened text fits its limit in cells, keeps a head and a tail of whole clusters, and fills its room", () => {
    const cluster = fc.constantFrom("a", "Z", "(", "漢", "字", "👍", "👨‍👩‍👧", "é", "\u{1d518}", "π", "×");
    fc.assert(fc.property(fc.array(cluster, { maxLength: 80 }), fc.integer({ min: 1, max: 60 }), (clusters, limit) => {
      const text = clusters.join("");
      const cut = shorten(text, limit);
      if (textUnits(text) <= limit) {
        assert.equal(cut, text);
        return;
      }
      assert.ok(textUnits(cut) <= limit, `${textUnits(cut)} cells over ${limit}: ${cut}`);
      const at = cut.lastIndexOf("…");
      const head = graphemes(cut.slice(0, at)), tail = graphemes(cut.slice(at + 1));
      const whole = graphemes(text);
      assert.deepEqual(head, whole.slice(0, head.length));
      assert.deepEqual(tail, tail.length === 0 ? [] : whole.slice(-tail.length));
      // The head stops only where the next cluster would not fit its budget.
      const budget = Math.floor(((limit - 1) * 2) / 3);
      assert.ok(textUnits(head.join("")) + textUnits(whole[head.length] as string) > budget);
    }), { numRuns: 2000 });
  });

  test("what each name is", () => {
    assert.deepEqual(ANSWERS.roles, EXPECTED.roles);
  });
});

describe("aligning one frame with the next", () => {
  for (const [name, pairOfTrees] of Object.entries(ALIGNMENTS)) {
    test(name, () => {
      assert.deepEqual(alignment(pairOfTrees), EXPECTED.align[name]);
    });
  }

  test("two equal subtrees get one number, wherever they stand", () => {
    // Which is what makes the contraction search a comparison of integers
    // rather than a walk per candidate.
    const shared = tree(
      {
        a: ["f", "symbol"],
        b: ["g", "symbol"],
        c: ["1", "number"],
        d: ["g", "symbol"],
        e: ["1", "number"],
      },
      { a: ["b", "d"], b: ["c"], d: ["e"] },
      ["a"],
    );
    const [numbers] = numbering(shared);
    assert.equal(numbers?.get("b"), numbers?.get("d"));
    assert.equal(numbers?.get("c"), numbers?.get("e"));
    assert.notEqual(numbers?.get("a"), numbers?.get("b"));
  });
});
