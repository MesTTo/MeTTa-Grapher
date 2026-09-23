/**
 * Purpose: the engine adapter boots a real engine and reads a real trace out of
 *   it, spelling atoms the way MeTTa does.
 * Assumes: the exact TSMeTTa dependency is installed with its bundled runtime.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { engineRoot, open, text, trace } from "../src/engine.js";

/**
 * One engine per test, disposed after it.
 *
 * A shared engine carries the last program's atoms into the next: four corpus
 * programs run in one engine answered `(bob liz)`, then it doubled, then
 * tripled, then came back eight times over [measured 2026-09-05]. A test that
 * reuses an engine is testing whatever ran before it.
 */
async function traced<T>(read: (engine: Awaited<ReturnType<typeof open>>) => T): Promise<T> {
  const engine = await open();
  try {
    return read(engine);
  } finally {
    engine.dispose();
  }
}

describe("the engine adapter", () => {
  test("the default runtime is the locked dependency even with a Python reference override", () => {
    const root = engineRoot();
    assert.ok(root !== null);
    assert.match(root, /\/tsmetta\/_runtime$/);
    const previous = process.env["METTA_PATH"];
    try {
      process.env["METTA_PATH"] = "/missing-python-reference";
      assert.equal(engineRoot(), root);
    } finally {
      if (previous === undefined) delete process.env["METTA_PATH"];
      else process.env["METTA_PATH"] = previous;
    }
  });

  test("reads a recursion as one call per level, each answering in place", async () => {
    const { steps, truncated } = await traced((engine) =>
      trace(engine, "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)"),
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

  test("spells a boolean the way MeTTa does, not the way JavaScript does", async () => {
    // The engine answers with a grounded HOST value, so `String(atom)` gives
    // JavaScript's `true`. MeTTa writes `True`, and that is what is drawn.
    const { steps } = await traced((engine) =>
      trace(engine, "(= (same $a $b) (== $a $b))\n!(same 1 1)\n!(same 1 2)"),
    );
    const answers = steps.filter((step) => step.kind === "exit").map((step) => step.answer);

    assert.deepEqual(answers, ["True", "False"]);
  });

  test("a failed call retains TSMeTTa's explicit failure event", async () => {
    const { steps } = await traced((engine) => trace(engine, "(= (dead) (empty))\n!(dead)"));
    assert.deepEqual(steps.map(({ kind }) => kind), ["call", "fail"]);
    assert.ok(steps.every(({ term, answer }) => term === "(dead)" && answer === undefined));
  });

  test("says so when a bound cut the recording short", async () => {
    // A prefix that does not admit to being one would draw as a program that
    // stopped where the bound fell.
    const short = await traced((engine) =>
      trace(engine, "(= (down $n) (if (> $n 0) (down (- $n 1)) 0))\n!(down 40)", 6),
    );

    assert.equal(short.steps.length, 6);
    assert.equal(short.truncated, true);
    assert.notEqual(short.stopped, null);
  });

  test("renders a boolean given directly", () => {
    assert.equal(text(true), "True");
    assert.equal(text(false), "False");
    assert.equal(text("(a b)"), "(a b)");
  });

  test("spells a boolean nested inside a term, not just one standing alone", async () => {
    // A boolean is usually INSIDE something. A program's own
    // `(test (assertEqual (+ 40 2) 42) True)` came back spelled `true` while a
    // check on the whole string left it alone, because only the nested atom was
    // a boolean.
    const written = await traced((engine) =>
      engine.forms("(test (assertEqual (+ 40 2) 42) True)\n(holds False)").map((form) =>
        text(form.atom),
      ),
    );

    assert.deepEqual(written, [
      "(test (assertEqual (+ 40 2) 42) True)",
      "(holds False)",
    ]);
  });
});
