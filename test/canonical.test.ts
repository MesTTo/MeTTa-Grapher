/**
 * Purpose: the engine's own numbering of a variable it named does not reach the
 *   drawing, and an author's variable is left exactly as written.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { G, Var, exprOf, mapTerm, sym, termVars, variable, type Atom } from "tsmetta";
import { readable } from "tsmetta/derivation";
import { renameVariables } from "tsmetta/matching";
import { canonicalAtom, canonicalText } from "../src/canonical.js";
import { open, text } from "../src/engine.js";
import { machineVariables } from "../src/reduce-walk.js";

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

/** A term of symbols, numbers, author variables and engine-numbered ones, nested. */
const term: fc.Arbitrary<Atom> = fc.letrec<{ atom: Atom }>((tie) => ({
  atom: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.oneof(
      fc.constantFrom("a", "f", "_", "_x").map((name) => sym(name)),
      fc.integer({ min: -3, max: 30 }).map((value) => G(value)),
      fc.constantFrom("a", "b", "x", "v26", "_").map((name) => variable(name)),
      fc.integer({ min: 0, max: 40 }).map((index) => variable(`_${index}`)),
    ),
    fc.array(tie("atom"), { maxLength: 5 }).map((items) => exprOf(items)),
  ),
})).atom;

const engineNamed = (name: string): boolean => /^_\d+$/.test(name);

describe("what renaming the engine's variables keeps", () => {
  test("canonicalAtom changes only engine-numbered variables, numbers them by first appearance, and is idempotent", () => {
    fc.assert(fc.property(term, (atom) => {
      const canonical = canonicalAtom(atom);
      const blind = (one: Atom): Atom => mapTerm(one, (leaf) => (leaf instanceof Var && engineNamed(leaf.name) ? sym("<engine>") : leaf));
      assert.equal(blind(canonical), blind(atom));
      const numbered = termVars(canonical).map((one) => one.name).filter(engineNamed);
      assert.deepEqual(numbered, numbered.map((_name, index) => `_${index}`));
      assert.equal(canonicalAtom(canonical), canonical);
      if (!termVars(atom).some((one) => engineNamed(one.name))) assert.equal(canonical, atom);
    }), { numRuns: 2000 });
  });

  test("canonicalAtom reads the same whatever numbers the engine gave its variables", () => {
    fc.assert(fc.property(term, fc.integer({ min: 1, max: 1000 }), (atom, offset) => {
      const renumbered = renameVariables(atom, (name) => (engineNamed(name) ? `_${Number(name.slice(1)) + offset}` : name));
      assert.equal(canonicalAtom(renumbered), canonicalAtom(atom));
    }), { numRuns: 1000 });
  });

  test("machineVariables names what readable named, and its map says which name each engine variable got", () => {
    // Every variable `readable` renames, the anonymous `$_` included, which
    // `termVars` and `renameVariables` pass over.
    const renamed = (atom: Atom): string[] => {
      const found = new Set<string>();
      mapTerm(atom, (leaf) => {
        if (leaf instanceof Var && leaf.name.startsWith("_")) found.add(leaf.name);
        return leaf;
      });
      return [...found].sort();
    };
    fc.assert(fc.property(term, (atom) => {
      const [display, names] = machineVariables(atom);
      assert.equal(display, readable(atom));
      assert.deepEqual([...names.keys()].sort(), renamed(atom));
      assert.equal(mapTerm(atom, (leaf) => (leaf instanceof Var && names.has(leaf.name) ? variable(names.get(leaf.name)!) : leaf)), display);
    }), { numRuns: 2000 });
  });
});
