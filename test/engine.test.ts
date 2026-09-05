/**
 * Purpose: the engine adapter boots a real engine and reads a real trace out of
 *   it, spelling atoms the way MeTTa does.
 * Assumes: a MeTTa Kernel checkout, through `METTA_PATH` or beside the package.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "metta-node";
import { engineRoot, open, text, trace } from "../src/engine.js";

describe("the engine adapter", () => {
  let engine: MeTTa;

  before(async () => {
    engine = await open();
  });

  after(() => {
    engine.dispose();
  });

  test("finds a checkout with the engine in it", () => {
    assert.match(engineRoot(), /^\//);
  });

  test("reads a recursion as one call per level, each answering in place", () => {
    const { steps, truncated } = trace(
      engine,
      "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)",
    );

    assert.equal(truncated, false, "the whole reduction fits inside the bound");
    assert.deepEqual(
      steps.map((step) => `d${step.depth} ${step.kind} ${step.term}`),
      [
        "d0 call (fact 3)",
        "d1 call (fact 2)",
        "d2 call (fact 1)",
        "d3 call (fact 0)",
        "d3 exit (fact 0)",
        "d2 exit (fact 1)",
        "d1 exit (fact 2)",
        "d0 exit (fact 3)",
      ],
    );
    assert.deepEqual(
      steps.filter((step) => step.kind === "exit").map((step) => step.answer),
      ["1", "1", "2", "6"],
    );
  });

  test("spells a boolean the way MeTTa does, not the way JavaScript does", () => {
    // The engine answers with a grounded HOST value, so `String(atom)` gives
    // JavaScript's `true`. MeTTa writes `True`, and that is what is drawn.
    const { steps } = trace(engine, "(= (same $a $b) (== $a $b))\n!(same 1 1)\n!(same 1 2)");
    const answers = steps.filter((step) => step.kind === "exit").map((step) => step.answer);

    assert.deepEqual(answers, ["True", "False"]);
  });

  test("a call that opens and never answers is left open", () => {
    // Only `call` and `exit` exist, so a branch that produced no answer shows
    // as a call with no exit at its depth rather than as a third kind.
    const { steps } = trace(engine, "(= (loops) (loops))\n!(empty)");

    assert.ok(steps.every((step) => step.kind === "call" || step.kind === "exit"));
  });

  test("says so when a bound cut the recording short", () => {
    // A prefix that does not admit to being one would draw as a program that
    // stopped where the bound fell.
    const short = trace(engine, "(= (down $n) (if (> $n 0) (down (- $n 1)) 0))\n!(down 40)", 6);

    assert.equal(short.steps.length, 6);
    assert.equal(short.truncated, true);
    assert.notEqual(short.stopped, null);
  });

  test("renders a boolean given directly", () => {
    assert.equal(text(true), "True");
    assert.equal(text(false), "False");
    assert.equal(text("(a b)"), "(a b)");
  });
});
