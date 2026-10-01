/**
 * Purpose: hold the lanes' per-sample memo to what computing every sample
 *   afresh draws: a run asked for any sequence of drawings and lanes answers
 *   exactly what an identical run answers when each answer is made new.
 * Assumes: `runOf` over the same settled states makes two runs that share no
 *   memo, and asking a run for another drawing replaces what it kept
 *   [source 2026-09-30T12:08:55+10:00: src/animation.ts sampleEntry;
 *   src/workspace/run.ts frameAtSample].
 * Owns resources: one engine, through `settledSource`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blockAt, blockSceneOf, frameAt, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

test("a run asked for any sequence of samples draws what a run computing each afresh draws, and a repeated question is a read", async () => {
  const example = CATALOG.find((one) => one.id === "factorial");
  assert.ok(example, "the factorial example");
  const states = await settledSource(example.source);
  const kept = runOf(states, settings);
  const fresh = runOf(states, settings);
  const count = kept.count;
  const question = fc.record({
    drawing: fc.nat({ max: count - 1 }),
    lane: fc.constantFrom("graph" as const, "blocks" as const),
  });
  // Asking `fresh` for another drawing first replaces whatever it kept, so its
  // answer is made new.
  const elsewhere = (drawing: number): number => (drawing + 1) % count;
  fc.assert(fc.property(fc.array(question, { minLength: 1, maxLength: 10 }), (questions) => {
    for (const { drawing, lane } of questions) {
      if (lane === "graph") {
        const answer = frameAt(kept, drawing, settings);
        assert.equal(frameAt(kept, drawing, settings), answer, "asked again, the same frame");
        frameAt(fresh, elsewhere(drawing), settings);
        assert.deepEqual(answer, frameAt(fresh, drawing, settings));
      } else {
        const scene = blockSceneOf(kept, drawing, settings);
        const markup = blockAt(kept, drawing, settings, "none", undefined);
        assert.equal(blockSceneOf(kept, drawing, settings), scene, "asked again, the same scene");
        blockSceneOf(fresh, elsewhere(drawing), settings);
        assert.deepEqual(scene, blockSceneOf(fresh, drawing, settings));
        blockAt(fresh, elsewhere(drawing), settings, "none", undefined);
        assert.equal(markup, blockAt(fresh, drawing, settings, "none", undefined));
      }
    }
  }), { seed: 30014, numRuns: 40 });
});
