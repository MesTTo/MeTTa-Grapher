/**
 * Purpose: a program's trace reads, from the run the workspace draws, what
 *   TSMeTTa's own tracer reads of it, and the matches and effects that tracer
 *   leaves out.
 * Assumes: the exact TSMeTTa dependency is installed with its bundled runtime.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { open, text } from "../src/engine.js";
import { trace, type Step } from "../src/trace.js";

/** One engine per trace, disposed after it, so no program reads another's atoms. */
async function traced<T>(read: (engine: Awaited<ReturnType<typeof open>>) => T): Promise<T> {
  const engine = await open();
  try {
    return read(engine);
  } finally {
    engine.dispose();
  }
}

const line = (step: Step): string =>
  `d${step.depth} ${step.kind} ${step.term}${step.answer === undefined ? "" : ` -> ${step.answer}`}`;

/**
 * Programs of calls, each a family grown by one number: a recursion one level
 * a step, one that branches, two that recurse through each other, a call
 * entered again for each argument backtracking computes it, a call that
 * answers nothing, and calls answering booleans.
 */
const FAMILIES: Readonly<Record<string, (n: number) => string>> = {
  factorial: (n) => `(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact ${n})`,
  fibonacci: (n) => `(= (fib $n) (if (< $n 2) $n (+ (fib (- $n 1)) (fib (- $n 2)))))\n!(fib ${n})`,
  parity: (n) => `(= (even $n) (if (== $n 0) True (odd (- $n 1))))\n(= (odd $n) (if (== $n 0) False (even (- $n 1))))\n!(even ${n})`,
  reentered: (n) => `(= (pick) (superpose (1 2 3)))\n(= (big $x) (if (> $x ${n}) $x (empty)))\n!(big (pick))`,
  failing: (n) => `(= (dead $n) (empty))\n!(dead ${n})`,
  boolean: (n) => `(= (same $a $b) (== $a $b))\n!(same ${n} ${n})\n!(same ${n} ${n + 1})`,
};

describe("a program's trace", () => {
  test("reads a recursion as one call per level, each entered with its argument computed", async () => {
    const { steps, stopped } = await traced((engine) => trace(engine, FAMILIES.factorial!(3)));

    assert.equal(stopped, null, "the whole run fits inside the bound");
    assert.deepEqual(steps.map(line), [
      "d0 call (fact 3)",
      "d1 call (fact 2)",
      "d2 call (fact 1)",
      "d3 call (fact 0)",
      "d3 exit (fact 0) -> 1",
      "d2 exit (fact 1) -> 1",
      "d1 exit (fact 2) -> 2",
      "d0 exit (fact 3) -> 6",
    ]);
  });

  test("spells a boolean the way MeTTa does, not the way JavaScript does", async () => {
    // The engine answers with a grounded HOST value, so `String(atom)` gives
    // JavaScript's `true`. MeTTa writes `True`, and that is what is drawn.
    const { steps } = await traced((engine) => trace(engine, FAMILIES.boolean!(1)));
    assert.deepEqual(steps.filter((step) => step.kind === "exit").map((step) => step.answer), ["True", "False"]);
  });

  test("a call that answers nothing fails", async () => {
    const { steps } = await traced((engine) => trace(engine, "(= (dead) (empty))\n!(dead)"));
    assert.deepEqual(steps.map(line), ["d0 call (dead)", "d0 fail (dead)"]);
  });

  test("enters a call again for each argument backtracking computes it, and fails each entry that answers nothing", async () => {
    const { steps } = await traced((engine) => trace(engine, FAMILIES.reentered!(1)));
    assert.deepEqual(steps.map(line), [
      "d0 call (pick)",
      "d0 exit (pick) -> 1",
      "d0 call (big 1)",
      "d0 fail (big 1)",
      "d0 exit (pick) -> 2",
      "d0 call (big 2)",
      "d0 exit (big 2) -> 2",
      "d0 exit (pick) -> 3",
      "d0 call (big 3)",
      "d0 exit (big 3) -> 3",
    ]);
  });

  // TSMeTTa's tracer follows function calls alone, so a program asking only
  // `match` traced as nothing at all [reported 2026-10-01: `mettagrapher trace
  // grapher/facts.metta` printed no lines].
  test("a program whose questions are matches traces its matches", async () => {
    const source = "(depends app express)\n(depends express debug)\n\n" +
      "!(match &self (depends app $x) $x)\n!(match &self (depends $who debug) $who)\n";
    const { steps } = await traced((engine) => trace(engine, source));
    assert.deepEqual(steps.map(line), [
      "d0 call (match &self (depends app $x) $x)",
      "d0 exit (match &self (depends app $x) $x) -> express",
      "d0 call (match &self (depends $who debug) $who)",
      "d0 exit (match &self (depends $who debug) $who) -> express",
    ]);
  });

  // A join written as a rule stopped the drawing of it at 0bc999c, with
  // "PeTTa trace exit event 5 has no matching open call" from the grapher's own
  // reading of the tracer's events [reported 2026-10-01, chapter 4's join].
  test("a join written as a rule traces its calls and the matches inside them", async () => {
    const source = "(depends app express)\n(depends express debug)\n" +
      "(= (dep $x) (match &self (depends $x $y) $y))\n\n!(dep (dep app))\n";
    const { steps, refusals } = await traced((engine) => trace(engine, source));
    assert.deepEqual(refusals, []);
    assert.deepEqual(steps.map(line), [
      "d0 call (dep app)",
      "d1 call (match &self (depends app $_0) $_0)",
      "d1 exit (match &self (depends app $_0) $_0) -> express",
      "d0 exit (dep app) -> express",
      "d0 call (dep express)",
      "d1 call (match &self (depends express $_0) $_0)",
      "d1 exit (match &self (depends express $_0) $_0) -> debug",
      "d0 exit (dep express) -> debug",
    ]);
  });

  test("a call that changes a space is traced inside the call that made it", async () => {
    const source = "(= (remember $x) (add-atom &self (likes sam $x)))\n!(remember tea)\n!(match &self (likes sam $what) $what)\n";
    const { steps } = await traced((engine) => trace(engine, source));
    assert.deepEqual(steps.map((step) => `d${step.depth} ${step.kind} ${step.term}`), [
      "d0 call (remember tea)",
      "d1 call (add-atom &self (likes sam tea))",
      "d1 exit (add-atom &self (likes sam tea))",
      "d0 exit (remember tea)",
      "d0 call (match &self (likes sam $what) $what)",
      "d0 exit (match &self (likes sam $what) $what)",
    ]);
    assert.equal(steps.at(-1)!.answer, "tea");
  });

  // A trace that does not admit to missing rows would say a call never
  // answered where its answer was not kept.
  test("says how many rows a program's own bound left out", async () => {
    const source = "!(add-atom &mettagrapher (= (setting evaluation max-events) 6))\n" +
      "(= (down $n) (if (> $n 0) (down (- $n 1)) 0))\n!(down 40)\n";
    const bounded = await traced((engine) => trace(engine, source));
    const whole = await traced((engine) => trace(engine, source.replace("max-events) 6", "max-events) 100000")));

    assert.equal(whole.stopped, null);
    assert.match(bounded.stopped ?? "", /^[\d,]+ rows of explanation past max-events$/);
    assert.ok(bounded.steps.length < whole.steps.length, `${bounded.steps.length} steps kept of ${whole.steps.length}`);
  });

  test("names a form the engine refused, with its reason", async () => {
    const { refusals } = await traced((engine) => trace(engine, "!(import! &self nosuchmodule)\n!(+ 1 2)\n"));
    assert.equal(refusals.length, 1);
    assert.match(refusals[0]!, /nosuchmodule/);
  });

  // Wherever TSMeTTa's own tracer reads a program, the trace reads it line for
  // line: its call port is the function's entry, with the arguments computed,
  // and its depth counts the entries around it.
  test("reads what TSMeTTa's own tracer reads, for every program of calls it reads", async () => {
    await fc.assert(fc.asyncProperty(fc.constantFrom(...Object.keys(FAMILIES)), fc.integer({ min: 0, max: 6 }), async (family, n) => {
      const source = FAMILIES[family]!(n);
      const engine = await traced((native) => native.trace(source, { maxEvents: 1_000_000 }).map((event) =>
        `d${event.depth} ${event.kind} ${text(event.term)}${event.kind === "exit" ? ` -> ${text(event.answer)}` : ""}`));
      const ours = await traced((recorded) => trace(recorded, source).steps.map(line));
      assert.deepEqual(ours, engine, `${family} ${n}`);
    }), { seed: 20261001, numRuns: 30 });
  });
});
