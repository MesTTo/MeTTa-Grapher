/**
 * Purpose: hold the ported geometry, palette and alignment to what the Python
 *   they were ported from answers.
 * Assumes: `test/fixtures/pure.json` was written by `ai-tmp/port/pure_py.py`
 *   against the Python package, and is the record of it.
 * Guarantees: every role's outline, every blend, every shortening and every
 *   alignment case is compared, so a drift anywhere in these four modules
 *   fails here rather than in a picture.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { numbering, pair, type Tree } from "../src/align.js";
import {
  ROLE_STYLES,
  heatColor,
  lerpColor,
  regionStyleRecords,
  roleOf,
  roleStyleRecords,
} from "../src/color.js";
import { codePoints, shorten, textUnits } from "../src/layout.js";
import { pointsAttr, sampleShape } from "../src/shapes.js";

/**
 * What the Python answers, frozen.
 *
 * The port's oracle is the package it was ported from, and that package is
 * being removed, so its answers are kept here rather than being re-derived by
 * running it. A change to any of these four modules that changes a drawing
 * fails against this file.
 */
const EXPECTED = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("./fixtures/pure.json", import.meta.url)),
    "utf8",
  ),
) as {
  palette: Record<string, unknown>;
  paletteAliases: Record<string, unknown>;
  regions: Record<string, unknown>;
  shapes: Record<string, string>;
  blend: Record<string, string>;
  heat: Record<string, string>;
  shorten: Record<string, string>;
  units: Record<string, number>;
  roles: Record<string, string>;
  align: Record<
    string,
    {
      found: Record<string, string>;
      emerged: Record<string, string>;
      numbers: Record<string, number>[];
    }
  >;
};

/** Python writes a whole float as `1.0`; a key here is spelled the same way. */
const key = (value: number): string =>
  Number.isInteger(value) ? value.toFixed(1) : String(value);

describe("the drawing the Python decided", () => {
  test("the palette itself: every role's fill, border, opacity and shape", () => {
    // Nothing else compared these. Breaking a fill to check that the gate
    // catches it found that the gate did not look at the colours at all.
    assert.deepEqual(JSON.parse(JSON.stringify(roleStyleRecords())), EXPECTED.palette);
    assert.deepEqual(
      JSON.parse(JSON.stringify(roleStyleRecords(true))),
      EXPECTED.paletteAliases,
    );
    assert.deepEqual(JSON.parse(JSON.stringify(regionStyleRecords())), EXPECTED.regions);
  });

  test("every role's outline, at four widths and two sizes", () => {
    const drawn: Record<string, string> = {};
    for (const role of Object.keys(ROLE_STYLES).sort()) {
      for (const width of [24, 47, 68, 131]) {
        for (const scale of [1.0, 0.6]) {
          for (const count of [8, 24]) {
            drawn[`${role}@${width}x${key(scale)}`] = pointsAttr(
              sampleShape(role, width, count, scale),
            );
          }
        }
      }
    }
    assert.deepEqual(drawn, EXPECTED.shapes);
  });

  test("every blend, in OKLab", () => {
    const drawn: Record<string, string> = {};
    for (const a of ["#0d1117", "#a371f7", "#ffffff"]) {
      for (const b of ["#f85149", "#39c5cf", "#000000"]) {
        for (const amount of [0.0, 0.25, 0.5, 0.75, 1.0]) {
          drawn[`${a}->${b}@${key(amount)}`] = lerpColor(a, b, amount);
        }
      }
    }
    assert.deepEqual(drawn, EXPECTED.blend);
  });

  test("the heat ramp, either side of its middle", () => {
    const drawn: Record<string, string> = {};
    for (const amount of [0.0, 0.1, 0.49, 0.5, 0.51, 0.9, 1.0]) {
      drawn[key(amount)] = heatColor(amount);
    }
    assert.deepEqual(drawn, EXPECTED.heat);
  });

  test("a long label is cut in the middle, and an astral one is not cut in half", () => {
    const drawn: Record<string, string> = {};
    for (const [name, text] of [
      ["short", "short"],
      ["long", "a".repeat(60)],
      ["quoted", `"${"x".repeat(70)}"`],
      ["greek", "π".repeat(60)],
      ["astral", "𝔘".repeat(40)],
    ] as const) {
      for (const limit of [48, 10, 4]) drawn[`${name}:${limit}`] = shorten(text, limit);
    }
    assert.deepEqual(drawn, EXPECTED.shorten);
    // A surrogate pair costs two units and is never split, so the astral case
    // keeps whole characters on both sides of the ellipsis.
    assert.ok(!(drawn["astral:10"] as string).includes("�"));
  });

  test("text is measured in UTF-16 units", () => {
    const drawn: Record<string, number> = {};
    for (const text of ["abc", "π", "𝔘", "a𝔘b"]) drawn[text] = textUnits(text);
    assert.deepEqual(drawn, EXPECTED.units);
  });

  test("a travelling value is measured in code points, which is a different count", () => {
    // A block's own width comes from `textUnits`, because the Python encodes to
    // UTF-16 to compute it. A value TRAVELLING between blocks is measured with a
    // bare `len` on that side, which counts code points, and the two numbers
    // part company at an astral character: measuring a travelling value the
    // block's way drew its pill 69.08 units wide where the run drew it 40.80.
    const texts = ["abc", "π", "𝔘", "a𝔘b", "𝔘𝔘𝔘"];
    assert.deepEqual(texts.map(codePoints), [3, 1, 1, 3, 3]);
    assert.deepEqual(texts.map(textUnits), [3, 1, 2, 4, 6]);
  });

  test("what each name is", () => {
    const drawn: Record<string, string> = {};
    for (const name of [
      "$x", "&self", "@here", "True", "False", "+", "if", "hyperpose",
      "collapse", "spawn", "42", "foo", "=", "let*", "settled?",
      // Literals, which say whether the engine's classes reached this host at
      // all: the string class opens with an inline flag one of the two hosts
      // took where it stood and the other threw away, so a quoted string was a
      // symbol here and a string there [reported 2026-09-06].
      '"hi"', '""', '"a b"', "-3", "1.5", "1.0e-9", "42.", "0x10",
    ]) {
      drawn[name] = roleOf(name);
    }
    assert.deepEqual(drawn, EXPECTED.roles);
  });
});

const tree = (
  marks: Record<string, [string, string]>,
  children: Record<string, string[]>,
  roots: string[],
): Tree => ({
  marks: new Map(Object.entries(marks)),
  children: new Map(Object.entries(children)),
  roots,
});

/** The four things a reduction step does to a subtree, and one that does none. */
const CASES: Record<string, [Tree, Tree]> = {
  unchanged: [
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
  ],
  "head rewritten": [
    tree({ a: ["f", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
    tree({ a: ["g", "symbol"], b: ["1", "number"], c: ["2", "number"] }, { a: ["b", "c"] }, ["a"]),
  ],
  "contracted to a descendant": [
    tree(
      { a: ["if", "control"], b: ["True", "boolean"], c: ["X", "symbol"], d: ["1", "number"] },
      { a: ["b", "c", "d"] },
      ["a"],
    ),
    tree({ a: ["X", "symbol"] }, {}, ["a"]),
  ],
  "hole filled": [
    tree({ a: ["$n", "variable"] }, {}, ["a"]),
    tree({ a: ["3", "number"] }, {}, ["a"]),
  ],
  "nothing survived": [
    tree({ a: ["f", "symbol"], b: ["1", "number"] }, { a: ["b"] }, ["a"]),
    tree({ a: ["k", "control"], b: ["9", "number"], c: ["8", "number"] }, { a: ["b", "c"] }, ["a"]),
  ],
};

describe("aligning one frame with the next", () => {
  for (const [name, [before, after]] of Object.entries(CASES)) {
    test(name, () => {
      const found = new Map<string, string>();
      const emerged = new Map<string, string>();
      pair(before, after, "a", "a", found, emerged);
      assert.deepEqual(
        {
          found: Object.fromEntries(found),
          emerged: Object.fromEntries(emerged),
          numbers: numbering(before, after).map((each) => Object.fromEntries(each)),
        },
        EXPECTED.align[name],
      );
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
