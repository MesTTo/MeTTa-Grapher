/**
 * Purpose: exercise TSMeTTa examples through the application's reduction seam.
 * Owns resources: engines are disposed after each test, including failures.
 * [source 2026-09-29T08:04:09+10:00: test/tsmetta.test.ts finally clauses]
 * Guarantees: every program compares native answers on one reused engine,
 * including super, native assertions and stored generated closures.
 * [source 2026-09-29T08:04:09+10:00: test/tsmetta.test.ts native-answer subtests]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { S } from "tsmetta";
import { Closures } from "../src/closures.js";
import { open, text } from "../src/engine.js";
import { atomKey } from "../src/canonical.js";
import { programReduction } from "../src/program.js";
import { analyseRecord } from "../src/record-analysis.js";
import { recordCall } from "../src/record-run.js";
import { reductionTrace } from "../src/reduction.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { readFixture } from "./fixture.js";

test("every catalog example reduces on one shared TSMeTTa engine", async (t) => {
  const engine = await open();
  const expected = readFixture<Record<string, string[]>>("showcase-answers.json");
  try {
    for (const [index, { id, title: name, source }] of CATALOG.entries()) {
      await t.test(id, async (one) => {
        const space = engine.space(`&opening-${index}`);
        try {
          // An equation home is a native program world: new-space inherits
          // this program's definitions. An ordinary named storage space has
          // no such relationship and native super fails there too.
          // [measured 2026-09-29T03:13:18+10:00:
          // ai-tmp/ai-super-world-27.jsonl; alpha.2 lifecycle.pl
          // metta_space_world_home/1 and metta_declare_space_equation_home/2]
          engine.engine.once("spaces:metta_declare_space_equation_home(Child,'&self')", { Child: space.name });
          const run = await programReduction(engine, space, source);
          assert.ok(run.frames.length > 0, name);
          assert.ok(run.answers.length > 0, name);
          assert.deepEqual(run.refusals, [], name);
          assert.deepEqual(run.frames.at(-1)?.collected.map(({ atom }) => text(atom)), run.answers.map(text), name);
          await one.test("native answers", () =>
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

test("native failure prunes while exhausting a successful invocation does not", async () => {
  const engine = await open();
  try {
    engine.load("(= (descend $n) (if (== $n 0) (empty) (descend (- $n 1))))");
    fc.assert(fc.property(fc.integer({ min: 1, max: 20 }), depth => {
      for (const [query, failed] of [[S.descend!(depth), true], [S["+"]!(depth, 1), false]] as const) {
        const run = recordCall(engine, query);
        const answers = run.result.filter(row => row.status !== "empty").map(row => row.answer);
        assert.equal(answers.length, failed ? 0 : 1);
        assert.equal(run.events.some(event => event.kind === "failed"), failed);
        assert.ok(run.events.some(event => event.kind === "exhausted"));
        for (const showPruned of [false, true]) {
          const drawn = analyseRecord(query, answers, run.events, { maxSteps: 10000, showPruned, stepOver: [], closures: new Closures() });
          assert.deepEqual(drawn.missing, []);
          assert.equal(drawn.frames.some(one => one.kind === "prune"), failed && showPruned);
        }
      }
    }), { seed: 290931, numRuns: 30 });
  } finally { engine.dispose(); }
});
