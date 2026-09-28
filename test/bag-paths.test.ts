/**
 * Purpose: verify that refining alternative identity preserves multiplicity,
 *   provenance and simultaneous births even when alternatives converge.
 * Owns resources: each engine is disposed in its test.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { exprOf, sym, variable } from "tsmetta";
import { open, text } from "../src/engine.js";
import { apart, clash, ties } from "../src/match-witness.js";
import { pathState } from "../src/reduce-model.js";
import { combinePaths } from "../src/reduce-walk.js";
import { parallelTraceFrames } from "../src/reduce-trace.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";

test("parallel alternatives are born together and every completion is shown together", () => {
  const frames = parallelTraceFrames([], [sym("a"), sym("b")], {
    showPruned: false, prunedIndices: new Set(), collapsedCompletions: [sym("a"), sym("a")],
  });
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0]!.born, [{ head: 0, from: 0, at: [] }, { head: 1, from: 0, at: [] }]);
  assert.deepEqual(frames[1]!.frontier.map(text), ["a", "a"]);
});

test("a bag splits once by explicit identity and equal later values retain every child", () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 2, maxLength: 12 }), keys => {
    const query = sym("query"), answer = sym("answer");
    const paths = keys.map((key, index) => [
      pathState(query, "query", "query"),
      pathState(query, "branch", "fork", { fork: String(key) }),
      pathState(sym(`child${index}`), "reduce", "split"),
      pathState(answer, "answer", "answer"),
    ]);
    const frames = combinePaths(query, keys.map(() => answer), paths, 20);
    const split = frames.find(frame => frame.frontier.length === keys.length)!;
    assert.ok(split);
    const last = frames.at(-1)!;
    assert.equal(last.frontier.length, keys.length);
    assert.deepEqual(last.names, split.names);
    assert.ok(last.frontier.every(atom => atom === answer));
    for (let i = 1; i < frames.length; i += 1) {
      const frame = frames[i]!, before = frames[i - 1]!;
      assert.ok(frame.frontier.length >= before.frontier.length);
      for (const born of frame.born) {
        assert.ok(born.from >= 0 && born.from < before.frontier.length);
        assert.ok(born.head >= 0 && born.head < frame.frontier.length);
        assert.ok(frame.born.filter(one => one.from === born.from).length > 1);
      }
    }
  }), { seed: 2809, numRuns: 100 });
});

test("renaming apart visits occurrences, including interned repeated subtrees", () => {
  const child = exprOf([sym("f"), variable("x")]);
  const pair = exprOf([child, child]);
  const [first, second] = apart([pair, pair]);
  assert.equal(text(first!), "((f $bagOccurrence0) (f $bagOccurrence1))");
  assert.equal(text(second!), "((f $bagOccurrence2) (f $bagOccurrence3))");
  assert.deepEqual(ties([pair]), [[0, 1], [1, 1]]);
  assert.deepEqual(clash(exprOf([sym("a"), sym("b")]), exprOf([sym("a"), sym("c")])), [[1]]);
});

test("the engine decides near misses for repeats in either the pattern or stored atom", async () => {
  const engine = await open();
  try {
    for (const source of [
      "(edge a a)\n(edge a b)\n(edge b b)\n!(match &self (edge a $x) $x)",
      "(edge a a)\n(edge a b)\n!(match &self (edge $x $x) $x)",
      "(edge $x $x)\n!(match &self (edge a b) found)",
    ]) {
      const frames = reduceWorkspace(engine, source);
      const verdicts = frames.flatMap(frame => frame.verdicts);
      assert.ok(verdicts.length > 0, source);
      for (const verdict of verdicts) {
        if (verdict.kind === "near") assert.deepEqual(verdict.witnesses, [[1], [2]], source);
      }
      const expected = source.includes("(edge a $x)") ? ["taken", "taken", "refused"]
        : source.startsWith("(edge $x") ? ["near"] : ["taken", "near"];
      assert.deepEqual(verdicts.map(one => one.kind), expected, source);
    }
  } finally { engine.dispose(); }
});
