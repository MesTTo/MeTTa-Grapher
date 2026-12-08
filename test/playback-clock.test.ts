/** Purpose: compare skipped playback against frame-by-frame time accounting.
 * [tested 2026-09-27T03:05:04+10:00: node --test build/test/playback-clock.test.js]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { advancePlayback } from "../src/workspace/model.js";

test("elapsed playback preserves every frame duration, including full skipped cycles", () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: 1, maxLength: 100 }),
    fc.nat(500), fc.nat(100_000), fc.integer({ min: 1, max: 8 }), (durations, start, elapsed, speed) => {
      const run = { durations, count: durations.length };
      const initial = start % durations.length;
      let cursor = initial, held = elapsed;
      while (held >= durations[cursor]! / speed) {
        held -= durations[cursor]! / speed; cursor = (cursor + 1) % durations.length;
      }
      const next = advancePlayback(run, initial, 0, elapsed, speed);
      assert.equal(next.cursor, cursor);
      assert.ok(Math.abs(next.held - held) < 1e-6);
      const cycles = durations.reduce((sum, duration) => sum + duration, 0) / speed * 1_000_000;
      const skipped = advancePlayback(run, initial, 0, elapsed + cycles, speed);
      assert.equal(skipped.cursor, next.cursor);
      assert.ok(Math.abs(skipped.held - next.held) < 1e-4);
    }), { seed: 924, numRuns: 200 });
});

test("playback stops on the last drawing when it does not loop", () => {
  const run = { durations: [100, 200, 300], count: 3 };
  assert.deepEqual(advancePlayback(run, 0, 0, 50, 1, false), { cursor: 0, held: 50, ended: false });
  assert.deepEqual(advancePlayback(run, 0, 0, 250, 1, false), { cursor: 1, held: 150, ended: false });
  assert.deepEqual(advancePlayback(run, 0, 0, 600, 1, false), { cursor: 2, held: 0, ended: true });
  assert.deepEqual(advancePlayback(run, 0, 0, 5000, 1, false), { cursor: 2, held: 0, ended: true });
  // The same run with looping on wraps onto its opening drawing.
  assert.deepEqual(advancePlayback(run, 0, 0, 600, 1, true), { cursor: 0, held: 0, ended: false });
});
