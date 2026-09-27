/**
 * Purpose: check the closure table in src/closures.ts: what it draws a value
 *   as, what an alignment teaches it and what it refuses, which variables a
 *   lambda keeps from the walk, and the engine behaviour the table rests on,
 *   that one lambda form evaluates to one closure in every job.
 * Owns resources: one engine for the content-naming test, disposed however it
 *   ends.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, G, Var, alphaEqual, exprOf, sym, variable, type Atom } from "tsmetta";
import { Closures, solvesFor } from "../src/closures.js";
import { isLambda } from "../src/lambda.js";
import { open } from "../src/engine.js";
import { replaceAt } from "../src/reduce-walk.js";

const LAMBDA = exprOf([sym("|->"), exprOf([variable("x")]), exprOf([sym("+"), variable("x"), G(1)])]);
const OTHER = exprOf([sym("|->"), exprOf([variable("x")]), exprOf([sym("*"), variable("x"), G(2)])]);
const CLOSURE = sym("lambda_0123456789abcdef");
const CAPTURED = exprOf([sym("partial"), sym("lambda_fedcba9876543210"), exprOf([G(10)])]);

/** Small atoms: symbols, numbers, two variables and expressions of them, never a lambda. */
const atoms: fc.Arbitrary<Atom> = fc.letrec<{ atom: Atom }>((tie) => ({
  atom: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.constantFrom("a", "b", "pair", "+").map((name): Atom => sym(name)),
    fc.integer({ min: 0, max: 9 }).map((value): Atom => G(value)),
    fc.constantFrom("u", "v").map((name): Atom => variable(name)),
    fc.array(tie("atom"), { minLength: 1, maxLength: 3 }).map((items): Atom => exprOf(items)),
  ),
})).atom;

/** Every place inside an atom, as the child indexes down to it, with what stands there. */
function places(atom: Atom): (readonly [readonly number[], Atom])[] {
  const found: (readonly [readonly number[], Atom])[] = [];
  const pending: (readonly [readonly number[], Atom])[] = [[[], atom]];
  while (pending.length > 0) {
    const [path, current] = pending.pop() as readonly [readonly number[], Atom];
    found.push([path, current]);
    if (current instanceof Expression) {
      current.items.forEach((child, at) => pending.push([[...path, at], child]));
    }
  }
  return found;
}

/** An atom and one place in it. */
const holes = atoms.chain((atom) =>
  fc.constantFrom(...places(atom).map(([path]) => path)).map((path) => [atom, path] as const),
);

test("a lambda form is (|-> Params Body) with the symbol head, and nothing else is", () => {
  assert.ok(isLambda(LAMBDA));
  assert.ok(!isLambda(exprOf([sym("|->"), exprOf([variable("x")])])));
  assert.ok(!isLambda(exprOf([sym("->"), exprOf([variable("x")]), variable("x")])));
  assert.ok(!isLambda(sym("|->")));
});

test("a variable inside a lambda form is the lambda's own, and one outside is one evaluation could bind", () => {
  assert.equal(solvesFor(LAMBDA), false);
  assert.equal(solvesFor(exprOf([sym("map-atom"), exprOf([G(1), G(2)]), LAMBDA])), false);
  assert.equal(solvesFor(exprOf([sym("f"), variable("y"), LAMBDA])), true);
  fc.assert(
    fc.property(atoms, (atom) => {
      assert.equal(solvesFor(atom), places(atom).some(([, held]) => held instanceof Var));
    }),
    { seed: 1, numRuns: 300 },
  );
});

test("a table that holds nothing draws every atom as itself, the same object", () => {
  const closures = new Closures();
  fc.assert(
    fc.property(atoms, (atom) => {
      assert.equal(closures.drawn(atom), atom);
    }),
    { seed: 2, numRuns: 300 },
  );
});

test("a value is drawn as the lambda it was met as, wherever it stands, and nothing else is rebuilt", () => {
  fc.assert(
    fc.property(holes, ([atom, path]) => {
      const closures = new Closures();
      closures.meet(LAMBDA, () => [CLOSURE]);
      assert.equal(closures.drawn(replaceAt(atom, path, CLOSURE)), replaceAt(atom, path, LAMBDA));
      assert.equal(closures.drawn(atom), atom);
    }),
    { seed: 3, numRuns: 300 },
  );
});

test("an alignment pairs the closure with the lambda the walk holds at its place, and nothing else", () => {
  fc.assert(
    fc.property(holes, ([atom, path]) => {
      const closures = new Closures();
      assert.deepEqual(
        closures.alignment(replaceAt(atom, path, LAMBDA), replaceAt(atom, path, CAPTURED)),
        [[CAPTURED, LAMBDA]],
      );
    }),
    { seed: 4, numRuns: 300 },
  );
});

test("an alignment refuses two terms that differ where the walk holds no lambda", () => {
  fc.assert(
    fc.property(atoms, atoms, (held, value) => {
      const closures = new Closures();
      // Neither holds a lambda, so the two align exactly when they are the same term up to renaming.
      assert.equal(closures.alignment(held, value) !== null, alphaEqual(held, value));
    }),
    { seed: 5, numRuns: 500 },
  );
  const closures = new Closures();
  const u = variable("u");
  const v = variable("v");
  assert.equal(closures.alignment(exprOf([sym("pair"), u, u]), exprOf([sym("pair"), u, v])), null);
  assert.deepEqual(closures.alignment(exprOf([sym("pair"), u, v]), exprOf([sym("pair"), v, u])), []);
  // A lambda the engine answers as data is that lambda or a different term, never a closure of it.
  assert.equal(closures.alignment(LAMBDA, OTHER), null);
});

test("an aligned closure is drawn as its lambda once learned, and refuses a walk holding another lambda there", () => {
  const closures = new Closures();
  const aligned = closures.alignment(exprOf([sym("pair"), LAMBDA, G(1)]), exprOf([sym("pair"), CAPTURED, G(1)]));
  assert.ok(aligned !== null);
  closures.learn(aligned);
  assert.equal(closures.drawn(exprOf([sym("cell"), CAPTURED])), exprOf([sym("cell"), LAMBDA]));
  assert.equal(closures.alignment(OTHER, CAPTURED), null);
  assert.deepEqual(closures.alignment(LAMBDA, CAPTURED), []);
});

test("the first lambda learned for a value is the one drawn", () => {
  const closures = new Closures();
  closures.meet(LAMBDA, () => [CLOSURE]);
  closures.meet(OTHER, () => [CLOSURE]);
  assert.equal(closures.drawn(CLOSURE), LAMBDA);
});

test("a lambda form is asked about once however often the walk meets it", () => {
  const closures = new Closures();
  let asked = 0;
  for (let meeting = 0; meeting < 3; meeting += 1) {
    closures.meet(LAMBDA, () => {
      asked += 1;
      return [CLOSURE];
    });
  }
  assert.equal(asked, 1);
});

test("a value holding the engine's variables is drawn however the engine numbered them", () => {
  const closures = new Closures();
  const named = (number: number): Atom =>
    exprOf([sym("partial"), sym("lambda_f910a5e147d32bca"), exprOf([variable(`_${number}`)])]);
  closures.meet(LAMBDA, () => [named(12)]);
  assert.equal(closures.drawn(exprOf([sym("cell"), named(40)])), exprOf([sym("cell"), LAMBDA]));
});

test("one lambda form evaluates to one closure in two separate jobs", async () => {
  const engine = await open();
  try {
    for (const source of ["(|-> ($x) (+ $x 1))", "(let $k 3 (|-> ($x) (* $x $k)))"]) {
      const closureOf = (): Atom => {
        const scope = engine.speculative();
        try {
          return engine.evalStatus(engine.parse(source))[0]?.answer as Atom;
        } finally {
          scope.release();
        }
      };
      assert.equal(closureOf(), closureOf(), source);
    }
  } finally {
    engine.dispose();
  }
});
