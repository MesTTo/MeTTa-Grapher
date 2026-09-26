/**
 * Purpose: the engine's own numbering of a variable it named does not reach the
 *   drawing, and an author's variable is left exactly as written.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { canonicalAtom, canonicalText } from "../src/canonical.js";
import { open, text } from "../src/engine.js";

describe("taking the engine's numbering off a variable", () => {
  test("the same program reads the same whatever the engine has counted", async () => {
    // The engine numbers a `$_` from its own counter, so one program's anonymous
    // variable reads `$_7` in an engine that has done more work and `$_4` in one
    // that has done less. The number means nothing; which occurrences are the
    // same variable does.
    const engine = await open();
    try {
      const [form] = engine.forms("(= (visit alpha) (let $_ (remove-atom &self (item beta)) alpha))");
      assert.ok(form !== undefined);
      assert.match(text(form.atom), /\$_\d+/);
      assert.equal(
        text(canonicalAtom(form.atom)),
        "(= (visit alpha) (let $_0 (remove-atom &self (item beta)) alpha))",
      );
    } finally {
      engine.dispose();
    }
  });

  test("a variable the author wrote keeps its name", async () => {
    const engine = await open();
    try {
      const [form] = engine.forms("(= (twice $n) (* 2 $n))");
      assert.ok(form !== undefined);
      // And the atom comes back unchanged rather than rebuilt, because nothing
      // in it was engine-named.
      assert.equal(canonicalAtom(form.atom), form.atom);
    } finally {
      engine.dispose();
    }
  });

  test("occurrences of one variable stay one variable", () => {
    assert.equal(
      canonicalText("($_9 $_3 $_9 $_3 $_12)"),
      "($_0 $_1 $_0 $_1 $_2)",
    );
  });
});
