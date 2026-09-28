/**
 * Purpose: exercise TSMeTTa examples through the application's reduction seam.
 * Owns resources: engines are disposed after each test, including failures.
 * [source 2026-09-29T02:36:46+10:00: the engine.dispose finally clauses below]
 * Guarantees: routed native-answer mismatches are scoped per program; frame and
 *   collected-answer consistency remain ordinary assertions for every catalog entry.
 * [source 2026-09-29T02:36:46+10:00: the catalog subtests and test/catalog-pending.ts exampleTodo]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { S, sym, type TraceEvent } from "tsmetta";
import { open, text } from "../src/engine.js";
import { atomKey } from "../src/canonical.js";
import { programReduction } from "../src/program.js";
import { failedTraceCalls, traceFrames } from "../src/reduce-trace.js";
import { reductionTrace } from "../src/reduction.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { exampleTodo } from "./catalog-pending.js";
import { readFixture } from "./fixture.js";

test("every catalog example reduces on one shared TSMeTTa engine", async (t) => {
  const engine = await open();
  const expected = readFixture<Record<string, string[]>>("showcase-answers.json");
  try {
    for (const [index, { id, title: name, source }] of CATALOG.entries()) {
      await t.test(id, async (one) => {
        const space = engine.space(`&opening-${index}`);
        try {
          const run = await programReduction(engine, space, source);
          assert.ok(run.frames.length > 0, name);
          assert.ok(run.answers.length > 0, name);
          assert.deepEqual(run.frames.at(-1)?.collected.map(({ atom }) => text(atom)), run.answers.map(text), name);
          await one.test("native answers", { todo: exampleTodo(id, "answers") }, () =>
            assert.deepEqual(run.answers.map(atomKey), expected[id], name));
        } finally {
          space.release();
        }
      });
    }
  } finally {
    engine.dispose();
  }
});

// The host-defined function follows TSMeTTa's example API [source
// 2026-09-29T02:36:46+10:00: https://github.com/MesTTo/TSMeTTa/tree/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/examples].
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
