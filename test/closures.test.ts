/**
 * Purpose: verify closure reconstruction uses recorded identities and captures.
 * Owns resources: native integration cases dispose their own engine.
 * [source 2026-09-29T01:59:30+10:00: src/closures.ts:Closures]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, G, exprOf, sym, variable, type Atom } from "tsmetta";
import { Closures } from "../src/closures.js";
import { isLambda } from "../src/lambda.js";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { replaceAt } from "../src/reduce-walk.js";

const x = variable("x"), a = variable("a");
const LAMBDA = exprOf([sym("|->"), exprOf([x]), exprOf([sym("+"), x, G(1)])]);
const CLOSURE = sym("lambda_0123456789abcdef");
const atoms: fc.Arbitrary<Atom> = fc.letrec<{ atom: Atom }>(tie => ({
  atom: fc.oneof({ depthSize: "small", withCrossShrink: true },
    fc.constantFrom("a", "b", "pair", "+").map(sym),
    fc.integer({ min: 0, max: 9 }).map(value => G(value)),
    fc.constantFrom("u", "v").map(variable),
    fc.array(tie("atom"), { minLength: 1, maxLength: 3 }).map(exprOf)),
})).atom;

function places(atom: Atom): (readonly number[])[] {
  const found: (readonly number[])[] = [];
  const pending: [Atom, readonly number[]][] = [[atom, []]];
  while (pending.length > 0) {
    const [current, path] = pending.pop()!;
    found.push(path);
    if (current instanceof Expression) current.items.forEach((child, at) => pending.push([child, [...path, at]]));
  }
  return found;
}

test("a lambda has the native three-part source form", () => {
  assert.ok(isLambda(LAMBDA));
  assert.ok(!isLambda(exprOf([sym("|->"), exprOf([x])])));
  assert.ok(!isLambda(exprOf([sym("->"), exprOf([x]), x])));
});

test("an empty record preserves every original atom object", () => {
  const closures = new Closures();
  fc.assert(fc.property(atoms, atom => assert.equal(closures.drawn(atom), atom)), { seed: 2, numRuns: 300 });
});

test("a recorded value is reconstructed at every structural position", () => {
  fc.assert(fc.property(atoms, fc.nat(), (atom, index) => {
    const locations = places(atom), path = locations[index % locations.length]!;
    const closures = new Closures();
    closures.learn([[CLOSURE, LAMBDA]]);
    assert.equal(closures.drawn(replaceAt(atom, path, CLOSURE)), replaceAt(atom, path, LAMBDA));
    assert.equal(closures.drawn(atom), atom);
  }), { seed: 3, numRuns: 300 });
});

test("capture counts belong to partial values and not to the shared function", () => {
  const closures = new Closures();
  const body = exprOf([sym("+"), a, x]);
  closures.define(CLOSURE, [a, x], body);
  assert.equal(closures.drawn(CLOSURE), exprOf([sym("|->"), exprOf([a, x]), body]));
  for (const value of fc.sample(fc.integer(), { seed: 6, numRuns: 100 })) {
    const partial = exprOf([sym("partial"), CLOSURE, exprOf([G(value)])]);
    assert.equal(closures.drawn(partial), exprOf([sym("|->"), exprOf([x]), exprOf([sym("+"), G(value), x])]));
  }
});

test("distinct open captured values are never merged by alpha renaming", () => {
  const closures = new Closures();
  const value = (name: string) => exprOf([sym("partial"), CLOSURE, exprOf([variable(name)])]);
  const first = exprOf([sym("|->"), exprOf([x]), variable("u")]);
  const second = exprOf([sym("|->"), exprOf([x]), variable("v")]);
  closures.learn([[value("u"), first], [value("v"), second]]);
  assert.equal(closures.drawn(value("u")), first);
  assert.equal(closures.drawn(value("v")), second);
  assert.equal(closures.drawn(value("w")), value("w"));
});

test("a captured closure is reconstructed inside the outer closure's body", () => {
  const closures = new Closures();
  const outer = sym("lambda_fedcba9876543210");
  closures.learn([[CLOSURE, LAMBDA]]);
  closures.define(outer, [a, x], exprOf([a, x]));
  assert.equal(closures.drawn(exprOf([sym("partial"), outer, exprOf([CLOSURE])])),
    exprOf([sym("|->"), exprOf([x]), exprOf([LAMBDA, x])]));
});

test("native creation can use the same function with different capture prefixes", async () => {
  const engine = await open();
  try {
    const source = "!(let $two (|-> ($a $b) (+ $a $b)) (let $one (let $a 4 (|-> ($b) (+ $a $b))) (collapse (superpose (($two 1 2) ($one 5))))))";
    const run = programReduction(engine, engine.self, source);
    assert.deepEqual(run.answers.map(text), ["(3 9)"]);
    assert.deepEqual(run.refusals, []);
    for (const frame of run.frames) for (const atom of frame.frontier) assert.doesNotMatch(text(atom), /lambda_[0-9a-f]{16}/);
  } finally { engine.dispose(); }
});
