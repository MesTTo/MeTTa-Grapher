/**
 * Purpose: hold the geometry, palette, measurement and alignment to their
 *   recorded answers.
 * Assumes: `fixtures/pure.json` is what `pure-record.ts` answered when
 *   `npm run record` last ran.
 * Guarantees: every role's outline, every blend, every shortening and every
 *   alignment case is compared, so a drift anywhere in these four modules fails
 *   here rather than in a picture.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { numbering } from "../src/align.js";
import { codePoints, textUnits } from "../src/layout.js";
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

  test("a long label is cut in the middle, and an astral one is not cut in half", () => {
    assert.deepEqual(ANSWERS.shorten, EXPECTED.shorten);
    // A surrogate pair costs two units and is never split, so the astral case
    // keeps whole characters on both sides of the ellipsis.
    assert.ok(!(ANSWERS.shorten["astral:10"] as string).includes("�"));
  });

  test("text is measured in UTF-16 units", () => {
    assert.deepEqual(ANSWERS.units, EXPECTED.units);
  });

  test("a travelling value is measured in code points, which is a different count", () => {
    // A block's own width comes from `textUnits`, which counts UTF-16 units. A
    // value TRAVELLING between blocks is measured in code points, and the two
    // numbers part company at an astral character: measuring a travelling value
    // the block's way drew its pill 69.08 units wide where the run drew it 40.80.
    const texts = ["abc", "π", "𝔘", "a𝔘b", "𝔘𝔘𝔘"];
    assert.deepEqual(texts.map(codePoints), [3, 1, 1, 3, 3]);
    assert.deepEqual(texts.map(textUnits), [3, 1, 2, 4, 6]);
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
