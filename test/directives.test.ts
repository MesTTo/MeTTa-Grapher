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

  test("the record covers both drawing and refusing", () => {
    const refused = Object.values(EXPECTED).filter((one) => one.error !== null);
    const drawn = Object.values(EXPECTED).filter((one) => one.error === null);
    assert.equal(Object.keys(EXPECTED).length, CASES.directives.length);
    assert.ok(refused.length >= 15, `only ${refused.length} refusals`);
    assert.ok(drawn.length >= 15, `only ${drawn.length} drawings`);
    // Not every drawing is the same drawing, or a directive that changed
    // nothing would pass.
    assert.ok(new Set(drawn.map((one) => one.svg)).size > 1);
  });

  test("a size reads an underscore between digits and refuses hexadecimal", () => {
    // `parseNumber` in `src/text.ts` refuses `0x10` and reads `1_000` as 1000,
    // where `Number` would take the first and refuse the second.
    const refuses = EXPECTED["(size heat 0x10)"];
    const draws = EXPECTED["(size heat 1_000)"];
    assert.ok(refuses?.error?.includes("must be a finite number"), "0x10 is refused");
    assert.equal(draws?.error, null, "1_000 is a number");
  });
});
