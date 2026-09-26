/**
 * Purpose: hold every visual directive to what it was recorded drawing, or
 *   being refused with.
 * Assumes: `fixtures/directive-expected.json` is what `directives-record.ts`
 *   answered when `npm run record` last ran.
 * Guarantees: each directive is compared by the whole SVG it drew or by the
 *   whole message it was refused with, and the record is checked for covering
 *   both.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Atom, MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { DIRECTIVE_NAMES } from "../src/graph.js";
import { CASES, directiveAnswers, directiveProgram } from "./directives-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, { error: string | null; svg?: string }>>(
  "directive-expected.json",
);

let engine: MeTTa;
let atoms: Atom[];
let answers: Record<string, { error: string | null; svg?: string }>;

before(async () => {
  engine = await open();
  atoms = directiveProgram(engine);
  answers = directiveAnswers(engine, atoms);
});

after(() => {
  engine.dispose();
});

describe("what a program may ask a drawing to look like", () => {
  test("every directive draws or is refused exactly as recorded", () => {
    assert.deepEqual(answers, EXPECTED);
  });

  test("the record draws every directive the drawing reads, and refuses some", () => {
    // The drawing's own vocabulary, `DIRECTIVE_NAMES` with `background` read
    // beside it; `shade-by` and `size-by` are mapper directives a request
    // resolves, and the drawing refuses them.
    const refused = Object.values(EXPECTED).filter((one) => one.error !== null);
    const drawn = Object.entries(EXPECTED).filter(([, one]) => one.error === null);
    assert.equal(Object.keys(EXPECTED).length, CASES.directives.length);
    assert.ok(refused.length > 0, "no case is refused");
    for (const name of ["background", ...DIRECTIVE_NAMES]) {
      assert.ok(drawn.some(([source]) => source.startsWith(`(${name} `)), `no case draws ${name}`);
    }
    // Not every drawing is the same drawing, or a directive that changed
    // nothing would pass.
    assert.ok(new Set(drawn.map(([, one]) => one.svg)).size > 1);
  });

  test("a size is a number only where the MeTTa reader reads one", () => {
    // `numberOf` in `src/engine.ts` takes the number the reader made: `4`, `4.5`
    // and `1e3` are numbers, `0x10` and `1_000` are symbols, and `"7"` a string.
    for (const draws of ["(size heat 4)", "(size heat 4.5)", "(size heat 1e3)"]) {
      assert.equal(EXPECTED[draws]?.error, null, `${draws} draws`);
    }
    for (const refused of ["(size heat 0x10)", "(size heat 1_000)", '(size heat "7")']) {
      assert.match(EXPECTED[refused]?.error ?? "", /must be a finite number/, `${refused} is refused`);
    }
  });
});
