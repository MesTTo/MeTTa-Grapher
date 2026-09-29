/**
 * Purpose: compare bounded step playback with the recorded transition in both
 *   directions, including generated programs drawn by both existing lanes.
 * Owns resources: settledSource disposes each engine before rendering; each
 *   generated run is released before the next one is made.
 * Decides: step time comes from Pace.morphMs, without the settled hold or GIF
 *   centisecond rounding [source 2026-09-29T21:35:26+10:00:
 *   src/workspace/model.ts beginStep and src/gif.ts transitionSamples].
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import fc from "fast-check";
import { transitionSamples, type Pace } from "../src/gif.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import {
  advancePlayback, advanceStep, beginStep, program, sampleAt, stepDrawing,
  type Program, type Run, type StepMotion,
} from "../src/workspace/model.js";
import { blockAt, drawingOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

function clock(paces: readonly Pace[]): Program {
  const samples = [...transitionSamples(paces, 120)];
  const count = samples.length + 1;
  const run: Run = {
    semantic: Array.from({ length: paces.length + 1 }, () => ({}) as never),
    frames: [], prepared: [], demands: paces.map(() => 1), paces,
    durations: [120, ...samples.map(p => p.duration)], count,
    width: 720, height: 360, layoutWidth: 720,
    drawings: Array.from({ length: count }, () => null), blocks: null,
  };
  return { ...program("p", "p", "", { x: 0, y: 0 }), run };
}

const pace = fc.record({ drawings: fc.integer({ min: 2, max: 80 }), morphMs: fc.integer({ min: 1, max: 4000 }) });
const paces = fc.array(pace, { minLength: 1, maxLength: 12 });

test("a step traverses exactly its recorded indices in either direction over its own time", () => {
  fc.assert(fc.property(paces, fc.integer({ min: 1, max: 40 }), (paces, speedTenths) => {
    const one = clock(paces), speed = speedTenths / 10;
    let from = 0;
    for (const pace of paces) {
      const to = from + pace.drawings;
      for (const direction of [1, -1] as const) {
        one.cursor = direction === 1 ? from : to;
        const start = beginStep(one, direction, null);
        assert.equal(start.cursor, one.cursor);
        assert.equal(start.motion?.duration, pace.morphMs);
        for (let frame = 0; frame <= pace.drawings; frame++) {
          const at = advanceStep(start.motion!, pace.morphMs * frame / pace.drawings / speed, speed);
          assert.equal(at.cursor, one.cursor + direction * frame);
          assert.equal(at.motion === null, frame === pace.drawings);
        }
        assert.deepEqual(advanceStep(start.motion!, pace.morphMs * 100, speed),
          { cursor: direction === 1 ? to : from, motion: null }, "an overdue turn stops without wrapping");
      }
      from = to;
    }
  }), { seed: 93001, numRuns: 300 });
});

test("partial steps keep the remaining duration and elapsed chunks preserve order", () => {
  fc.assert(fc.property(pace, fc.nat(100), fc.array(fc.integer({ min: 0, max: 150 }), { minLength: 1, maxLength: 40 }),
    (pace, offset, chunks) => {
      const one = clock([pace]);
      one.cursor = 1 + offset % (pace.drawings - 1);
      for (const by of [1, -1] as const) {
        const start = beginStep(one, by, null), end = by === 1 ? pace.drawings : 0;
        assert.equal(start.motion!.to, end);
        assert.equal(start.motion!.duration, pace.morphMs * Math.abs(end - one.cursor) / pace.drawings);
        let motion: StepMotion | null = start.motion, cursor = start.cursor, time = 0;
        for (const chunk of chunks) {
          time += chunk;
          if (motion !== null) ({ motion, cursor } = advanceStep(motion, chunk, .5));
          const whole = advanceStep(start.motion!, time, .5);
          assert.equal(cursor, whole.cursor);
          assert.equal(motion === null, whole.motion === null);
        }
        assert.deepEqual(advanceStep(start.motion!, -100, 1), start);
      }
    }), { seed: 93002, numRuns: 300 });
});

test("repeated presses finish the active destination and replace it without queued work", () => {
  fc.assert(fc.property(fc.array(pace, { minLength: 2, maxLength: 12 }), fc.array(fc.constantFrom(-1 as const, 1 as const), { minLength: 1, maxLength: 50 }),
    (paces, presses) => {
      const one = clock(paces), ends = [0];
      for (const pace of paces) ends.push(ends.at(-1)! + pace.drawings);
      let target = 0, motion: StepMotion | null = null;
      for (const by of presses) {
        const start = ends[target]!;
        target = Math.max(0, Math.min(paces.length, target + by));
        const next = beginStep(one, by, motion);
        assert.equal(next.cursor, start);
        assert.equal(next.motion?.to ?? next.cursor, ends[target]);
        assert.equal(next.motion?.elapsed ?? 0, 0);
        one.cursor = next.cursor; one.playing = next.motion !== null; motion = next.motion;
        if (motion !== null) {
          const middle = advanceStep(motion, motion.duration / 3, 1);
          motion = middle.motion; one.cursor = middle.cursor;
        }
      }
      if (motion !== null) assert.deepEqual(advanceStep(motion, 1e9, 1), { cursor: ends[target], motion: null });
    }), { seed: 93003, numRuns: 300 });
});

test("speed changes preserve elapsed run time and zero motion, boundaries and frame grain seek directly", () => {
  const one = clock([{ drawings: 28, morphMs: 550 }, { drawings: 56, morphMs: 1100 }]);
  assert.deepEqual(beginStep(one, -1, null), { cursor: 0, motion: null });
  const first = beginStep(one, 1, null).motion!;
  const halfway = advanceStep(first, 550, .5);
  assert.equal(halfway.cursor, 14);
  assert.deepEqual(advanceStep(halfway.motion!, 137.5, 2), { cursor: 28, motion: null });
  assert.deepEqual(advanceStep(first, 550 / .05, 0), { cursor: 28, motion: null });
  assert.deepEqual(advanceStep(halfway.motion!, 0, 1, true), { cursor: 28, motion: null });
  assert.deepEqual(beginStep(one, 1, null, true), { cursor: 28, motion: null });
  one.grain = "frame";
  assert.deepEqual(beginStep(one, 1, null), { cursor: 1, motion: null });
  one.grain = "step"; one.cursor = 14;
  assert.equal(beginStep(one, 1, first).motion!.from, 14, "a paused step does not consume its old destination");
  one.cursor = one.run!.count - 1;
  assert.deepEqual(beginStep(one, 1, null), { cursor: 84, motion: null });
  assert.deepEqual(beginStep(clock([{ drawings: 1, morphMs: 0 }]), 1, null), { cursor: 1, motion: null });
  assert.deepEqual(beginStep(clock([]), 1, null), { cursor: 0, motion: null });
  one.run = null;
  assert.deepEqual(beginStep(one, 1, null), { cursor: 0, motion: null });
});

test("generated programs show the playback drawings in forward and reversed step order in both lanes", async () => {
  const sources = [
    (a: number, b: number) => `(= (inc $x) (+ $x ${a}))\n!(inc ${b})`,
    (a: number, b: number) => `!(let* (($x ${a}) ($y (+ $x ${b}))) (+ $y $x))`,
    (a: number, b: number) => `(edge ${a} ${b})\n(edge ${b} ${a})\n!(match &self (edge $x $y) (pair $y $x))`,
    (a: number, b: number) => `!(collapse (+ (superpose (${a} ${b})) 1))`,
  ];
  await fc.assert(fc.asyncProperty(fc.integer({ min: 0, max: sources.length - 1 }), fc.integer({ min: 1, max: 9 }), fc.integer({ min: 1, max: 9 }),
    async (family, a, b) => {
      const source = sources[family]!(a, b);
      const run = runOf(await settledSource(source));
      const one = { ...program("p", "p", source, { x: 0, y: 0 }), run };
      // sampleAt supplies positions, with no settled hold attached to them.
      const samples = [null, ...transitionSamples(run.paces, 0)];
      const hash = (lane: "graph" | "blocks", cursor: number) => createHash("sha256").update(lane === "graph"
        ? drawingOf(run, cursor, settings, "step", undefined, "none", undefined, "run")
        : blockAt(run, cursor, settings, "none", undefined, "run", "step")).digest("hex");
      for (const lane of ["graph", "blocks"] as const) {
        // Continuous playback is the oracle: visit every sample by its duration.
        const played: string[] = [];
        let cursor = 0;
        do {
          played.push(hash(lane, cursor));
          cursor = advancePlayback(run, cursor, 0, run.durations[cursor]!, 1).cursor;
        } while (cursor !== 0);
        assert.equal(played.length, run.count);
        for (let step = 1; step < run.semantic.length; step++) {
          const pace = run.paces[step - 1]!;
          const from = stepDrawing(run, step - 1), to = stepDrawing(run, step);
          for (const by of [1, -1] as const) {
            one.cursor = by === 1 ? from : to;
            const start = beginStep(one, by, null);
            assert.equal(start.motion!.duration, pace.morphMs);
            for (let at = 0; at <= pace.drawings; at++) {
              const shown = advanceStep(start.motion!, pace.morphMs * at / pace.drawings, 1);
              const expected = by === 1 ? from + at : to - at;
              assert.deepEqual(sampleAt(run, shown.cursor), samples[expected]);
              assert.equal(hash(lane, shown.cursor), played[expected], `${lane}: ${source}, step ${step}, direction ${by}, sample ${at}`);
            }
          }
        }
      }
    }), { seed: 93004, numRuns: 12 });
});
