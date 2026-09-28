/**
 * Purpose: hold the walk to leaving an argument to its form exactly where
 *   TSMeTTa passes it as written, with the engine's own answer as the oracle.
 * Assumes: TSMeTTa answers `!(f A)` for `(= (f $x) (got $x))` with `(got A)`
 *   when it passes `f`'s argument as written, and otherwise with what the
 *   argument evaluated to or with the type error that value raised; each
 *   argument below evaluates to something spelled differently from itself
 *   [tested 2026-09-27T18:01:30+10:00: ai-tmp/ai-shapes/held-oracle.mjs].
 * Owns resources: one engine for the table, disposed in `after`, and one for
 *   each drawn query, disposed in `drawn`'s `finally` [source
 *   2026-09-27T18:13:28+10:00: test/held-arguments.test.ts `after` and
 *   `drawn`].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open, text } from "../src/engine.js";
import { recordedHolding } from "../src/record-run.js";
import { reductionTrace } from "../src/reduction.js";

// Every branch of the engine's rule for a parameter it does not evaluate, and
// the types around each that it does: `Expression` beside `(:Expression T)`,
// a refinement of a held type beside a refinement of an evaluated one, a
// registered modifier beside an unregistered head and a three-item form, and
// a type declared `DontEvalType` beside one declared nothing.
const TYPES: readonly (readonly [type: string, argument: string])[] = [
  ["Atom", "(+ 1 2)"],
  ["Expression", "(car-atom ((a) b))"],
  ["Number", "(+ 1 2)"],
  ["Symbol", "(car-atom (s t))"],
  ["Variable", "(+ 1 2)"],
  ["%Undefined%", "(+ 1 2)"],
  ["(Annotated Atom (MinLen 2))", "(+ 1 2)"],
  ["(Annotated (Annotated Atom (MinLen 2)) (MaxLen 5))", "(+ 1 2)"],
  ["(Annotated Number (Min 0))", "(+ 1 2)"],
  ["(:Atom Number)", "(+ 1 2)"],
  ["(:Expression Number)", "(+ 1 2)"],
  ["(:Other Number)", "(+ 1 2)"],
  ["(:Atom Number Extra)", "(+ 1 2)"],
  ["Held", "(+ 1 2)"],
  ["Plain", "(+ 1 2)"],
];

describe("an argument the walk leaves to its form", () => {
  let engine: MeTTa;

  before(async () => {
    engine = await open();
    engine.run(
      "(: Held DontEvalType)\n" +
        TYPES.map(([type], index) => `(: f${index} (-> ${type} Atom))\n(= (f${index} $x) (got $x))`).join("\n"),
    );
  });

  after(() => {
    engine.dispose();
  });

  test("is one the engine passes as written, whatever the parameter's type", () => {
    const space = engine.space("&self");
    let held = 0;
    TYPES.forEach(([type, argument], index) => {
      const answers = (engine.run(`!(f${index} ${argument})`).at(-1)?.answers ?? []).map((one) => text(one));
      const engineHolds = answers.length === 1 && answers[0] === `(got ${argument})`;
      const metadata = recordedHolding(engine, space, engine.parse(`(f${index} ${argument})`));
      const walkHolds = metadata.find(([head]) => text(head) === `f${index}`)?.[1].has(1) ?? false;
      assert.equal(walkHolds, engineHolds, `${type}: the engine answered ${answers.join(" ")}`);
      if (engineHolds) held += 1;
    });
    // Both answers occur, so the table cannot pass by every type going one way.
    assert.ok(held > 0 && held < TYPES.length, `the engine held ${held} of ${TYPES.length}`);
  });
});

describe("the step a form's argument takes before the form", () => {
  /** Every term the walk draws for a query, frame by frame. */
  async function drawn(program: string, query: string): Promise<readonly string[]> {
    const engine = await open();
    try {
      if (program !== "") engine.run(program);
      const reduction = reductionTrace(engine, engine.parse(query), { space: engine.space("&self") });
      return reduction.frames.map((frame) => frame.frontier.map((one) => text(one)).join("  "));
    } finally {
      engine.dispose();
    }
  }

  test("is drawn where the engine evaluates the argument first", async () => {
    // A call's argument declared `Expression`, and a collection form's list,
    // which its own clause evaluates first. Both jumped from the call to its
    // answer.
    assert.ok((await drawn("", "(car-atom (cdr-atom ((a) (b))))")).includes("(car-atom ((b)))"));
    assert.ok((await drawn("", "(map-atom (cdr-atom (a b)) $y (q $y))")).includes("(map-atom (b) $y (q $y))"));
  });

  test("is not drawn where a special form takes the argument as written", async () => {
    // `superpose` makes a branch of each element and never evaluates its list
    // whole, so nothing inside the list reduces in place.
    const terms = await drawn("(= (choose) (superpose ((dead) live)))\n(= (dead) (empty))", "(choose)");
    assert.ok(terms.includes("(superpose ((dead) live))"), terms.join(" | "));
    assert.ok(!terms.some((term) => term.includes("(empty)")), terms.join(" | "));
  });
});
