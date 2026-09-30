/**
 * Purpose: the engine adapter boots a real engine and spells its atoms the way
 *   MeTTa does.
 * Assumes: the exact TSMeTTa dependency is installed with its bundled runtime.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { engineRoot, open, text } from "../src/engine.js";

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
  test("the default runtime is the locked TSMeTTa dependency", () => {
    const root = engineRoot();
    assert.ok(root !== null);
    assert.match(root, /\/tsmetta\/_runtime$/);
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
