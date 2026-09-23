/**
 * Purpose: exercise TSMeTTa examples through the application's reduction seam.
 * Owns resources: engines are disposed after each test, including failures.
 * [source: https://github.com/MesTTo/TSMeTTa/tree/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/examples]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { S, sym, type TraceEvent } from "tsmetta";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { failedTraceCalls, traceFrames } from "../src/reduce-trace.js";
import { reductionTrace } from "../src/reduction.js";
import { OPENING } from "../src/workspace/examples.js";

test("every opening example reduces on one shared TSMeTTa engine", async () => {
  const engine = await open();
  const expected = new Map([
    ["a bounded stream from TSMeTTa", ["(1 2 3)"]],
    ["TSMeTTa: a grandparent query", ["ann"]],
    ["TSMeTTa: nested equations", ["12"]],
  ]);
  try {
    for (const [index, [name, source]] of OPENING.entries()) {
      const space = engine.space(`&opening-${index}`);
      try {
        const run = programReduction(engine, space, source);
        assert.ok(run.frames.length > 0, name);
        assert.ok(run.answers.length > 0, name);
        assert.deepEqual(run.frames.at(-1)?.collected.map(({ atom }) => text(atom)), run.answers.map(text), name);
        if (expected.has(name)) {
          assert.deepEqual(run.answers.map(text), expected.get(name), name);
          expected.delete(name);
        }
      } finally {
        space.release();
      }
    }
    assert.equal(expected.size, 0, "every upstream example was exercised");
  } finally {
    engine.dispose();
  }
});

test("a TypeScript function from the README lowers to a drawable equation", async () => {
  const engine = await open();
  try {
    const twice = engine.define(function twice(n: number): number { return n * 2; });
    assert.equal(String(await twice(21).one()), "42");
    const run = reductionTrace(engine, S.twice!(21));
    assert.deepEqual(run.answers.map(text), ["42"]);
    assert.ok(run.frames.some(({ matches }) => matches.length > 0));
  } finally {
    engine.dispose();
  }
});

test("only explicit failure prunes a trace, for generated call depths", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), (depth) => {
    const calls: TraceEvent[] = Array.from({ length: depth }, (_, index) => ({
      seq: index, time: index, depth: index, kind: "call", term: S.f!(index),
    }));
    assert.deepEqual(failedTraceCalls(calls), []);
    assert.deepEqual(traceFrames(calls, { includeFailed: true, includeSuccess: true }), []);
    const last = calls.at(-1)!;
    const failed: TraceEvent[] = [...calls, { ...last, seq: depth, kind: "fail" }];
    assert.deepEqual(failedTraceCalls(failed).map(text), [text(last.term)]);
    const frames = traceFrames(failed, { includeFailed: true, includeSuccess: true });
    assert.deepEqual(frames.map(({ kind }) => kind), depth === 1 ? [] : ["query", "prune"]);
    const answered: TraceEvent[] = [...calls, { ...last, seq: depth, kind: "exit", answer: sym("ok") }];
    assert.deepEqual(failedTraceCalls(answered), []);
    assert.deepEqual(failedTraceCalls([...answered, { ...last, seq: depth + 1, kind: "fail" }]), []);
  }));
});
