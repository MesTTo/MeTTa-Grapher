/**
 * Purpose: hold the export panel's arithmetic to what it promises: the size
 *   each kind of export is asked for, the moments a video samples its run at,
 *   and the export choices as they are read back from storage.
 * Assumes: nothing beyond the module under test; runs are stood for by paces,
 *   which is all a video's timing reads of one.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import type { Pace, TransitionSample } from "../src/gif.js";
import {
  BACKDROPS,
  DEFAULT_CHOICES,
  END_HOLDS,
  EXPORT_KINDS,
  FRAME_RATES,
  MAX_CUSTOM_WIDTH,
  PICTURE_TYPES,
  QUALITIES,
  RESOLUTIONS,
  SCALES,
  SPEEDS,
  VIDEO_ENCODINGS,
  atSpeed,
  decodeChoices,
  outputSize,
  presetsOf,
  runLength,
  videoLength,
  videoSamples,
  type ExportChoices,
  type ExportKind,
  type SizeChoice,
} from "../src/workspace/export-options.js";
import { RefusedPreference } from "../src/workspace/preferences.js";

const drawing = fc.record({ width: fc.integer({ min: 1, max: 4000 }), height: fc.integer({ min: 1, max: 4000 }) });
const paces = fc.array(fc.record({ drawings: fc.integer({ min: 1, max: 60 }), morphMs: fc.integer({ min: 0, max: 3000 }) }), { maxLength: 12 });

describe("the size an export is asked for", () => {
  test("a picture or GIF preset multiplies the drawing, and a width scales it to that width", () => {
    fc.assert(fc.property(drawing, fc.constantFrom<ExportKind>("picture", "gif"), fc.constantFrom(...SCALES), (size, kind, scale) => {
      const out = outputSize(kind, size, { preset: scale });
      assert.deepEqual(out, { width: Math.round(size.width * scale), height: Math.round(size.height * scale), scale });
    }));
    fc.assert(fc.property(drawing, fc.integer({ min: 2, max: MAX_CUSTOM_WIDTH }), (size, width) => {
      const out = outputSize("picture", size, { width });
      assert.equal(out.width, width);
      assert.equal(out.height, Math.max(1, Math.round(size.height * (width / size.width))));
    }));
  });

  test("a video preset is its short side, both sides even, the drawing's shape kept to a pixel", () => {
    fc.assert(fc.property(drawing, fc.constantFrom(...RESOLUTIONS), (size, short) => {
      const out = outputSize("video", size, { preset: short });
      assert.equal(out.width % 2, 0);
      assert.equal(out.height % 2, 0);
      assert.equal(Math.min(out.width, out.height), short, `${size.width}x${size.height} at ${short}p is ${out.width}x${out.height}`);
      // Rounding each side to even moves it at most one pixel from the drawing's shape.
      assert.ok(Math.abs(out.width - size.width * out.scale) <= 1 && Math.abs(out.height - size.height * out.scale) <= 1);
    }));
  });

  test("each kind offers its own presets", () => {
    assert.deepEqual(presetsOf("video"), RESOLUTIONS);
    assert.deepEqual(presetsOf("picture"), SCALES);
    assert.deepEqual(presetsOf("gif"), SCALES);
  });
});

describe("the moments a video shows", () => {
  const settings = fc.record({
    paces,
    holdMs: fc.integer({ min: 0, max: 400 }),
    endHoldMs: fc.constantFrom(0, 1000, 2000, 3000),
    fps: fc.constantFrom(...FRAME_RATES),
  });

  test("a video has one frame for every 1/fps of its run, and ends on the run's final state", () => {
    fc.assert(fc.property(settings, ({ paces, holdMs, endHoldMs, fps }) => {
      const samples = [...videoSamples(paces, holdMs, endHoldMs, fps)];
      const { frames, durationMs } = videoLength(paces, holdMs, endHoldMs, fps);
      assert.equal(durationMs, runLength(paces, holdMs, endHoldMs));
      assert.equal(samples.length, frames);
      assert.ok(frames >= Math.max(1, Math.ceil((durationMs * fps) / 1000)));
      // At most one frame more than the run's length asks for, and only to reach its final state.
      assert.ok(frames <= Math.max(1, Math.ceil((durationMs * fps) / 1000)) + 1);
      assert.deepEqual(samples.at(-1), paces.length === 0 ? null : { index: paces.length, amount: 1, duration: 1000 / fps });
    }));
  });

  test("frame n shows the run n/fps seconds in: the opening, a morph at the share of it passed, or a settled state", () => {
    fc.assert(fc.property(settings, ({ paces, holdMs, endHoldMs, fps }) => {
      const samples = [...videoSamples(paces, holdMs, endHoldMs, fps)];
      // Where each step's morph starts, and its settled hold ends.
      const starts: number[] = [];
      let at = holdMs;
      for (const pace of paces) {
        starts.push(at);
        at += pace.morphMs + holdMs;
      }
      samples.forEach((sample, frame) => {
        const time = (frame * 1000) / fps;
        let step = 0;
        while (step < paces.length && time >= (starts[step] as number) + (paces[step] as Pace).morphMs + holdMs) step += 1;
        if (step === paces.length) {
          assert.deepEqual(sample, paces.length === 0 ? null : { index: paces.length, amount: 1, duration: 1000 / fps });
          return;
        }
        const start = starts[step] as number;
        const morph = (paces[step] as Pace).morphMs;
        if (time <= start) {
          assert.deepEqual(sample, step === 0 ? null : { index: step, amount: 1, duration: 1000 / fps }, `frame ${frame}`);
        } else if (time < start + morph) {
          assert.deepEqual(sample, { index: step + 1, amount: (time - start) / morph, duration: 1000 / fps }, `frame ${frame}`);
        } else {
          assert.deepEqual(sample, { index: step + 1, amount: 1, duration: 1000 / fps }, `frame ${frame}`);
        }
      });
    }));
  });

  test("a video never goes back: every frame is at or after the one before it", () => {
    const order = (sample: TransitionSample | null): readonly [number, number] => sample === null ? [0, 1] : [sample.index, sample.amount];
    fc.assert(fc.property(settings, ({ paces, holdMs, endHoldMs, fps }) => {
      const samples = [...videoSamples(paces, holdMs, endHoldMs, fps)].map(order);
      for (let at = 1; at < samples.length; at += 1) {
        const [index, amount] = samples[at] as readonly [number, number];
        const [before, was] = samples[at - 1] as readonly [number, number];
        assert.ok(index > before || (index === before && amount >= was), `frame ${at} goes back from ${before}:${was} to ${index}:${amount}`);
        assert.ok(amount > 0 && amount <= 1);
      }
    }));
  });

  test("a step whose morph lasts several frames is drawn at that many moments of it", () => {
    fc.assert(fc.property(fc.integer({ min: 100, max: 3000 }), fc.constantFrom(...FRAME_RATES), (morphMs, fps) => {
      const samples = [...videoSamples([{ drawings: 1, morphMs }], 0, 0, fps)];
      const inFlight = samples.filter((sample) => sample !== null && sample.amount < 1).length;
      // Frames at times in (0, morphMs): every multiple of 1000/fps strictly inside.
      assert.equal(inFlight, Math.ceil((morphMs * fps) / 1000) - 1);
    }));
  });

  test("a faster video is the same run in less time", () => {
    fc.assert(fc.property(paces, fc.constantFrom(...SPEEDS), (steps, speed) => {
      const quick = atSpeed(steps, speed);
      assert.deepEqual(quick.map((pace) => pace.drawings), steps.map((pace) => pace.drawings));
      quick.forEach((pace, at) => assert.equal(pace.morphMs, (steps[at] as Pace).morphMs / speed));
    }));
    assert.throws(() => atSpeed([], 0), RangeError);
    assert.throws(() => [...videoSamples([], 0, 0, 0)], RangeError);
  });
});

describe("export choices as they are kept", () => {
  const size = (kind: ExportKind): fc.Arbitrary<SizeChoice> => fc.oneof(
    fc.constantFrom(...presetsOf(kind)).map((preset) => ({ preset })),
    fc.integer({ min: 2, max: MAX_CUSTOM_WIDTH }).map((width) => ({ width })),
  );
  const choices: fc.Arbitrary<ExportChoices> = fc.record({
    kind: fc.constantFrom(...EXPORT_KINDS),
    backdrop: fc.constantFrom(...BACKDROPS),
    sizes: fc.record({ picture: size("picture"), gif: size("gif"), video: size("video") }),
    pictureType: fc.constantFrom(...PICTURE_TYPES),
    encoding: fc.constantFrom(...VIDEO_ENCODINGS),
    fps: fc.constantFrom(...FRAME_RATES),
    quality: fc.constantFrom(...QUALITIES),
    speed: fc.constantFrom(...SPEEDS),
    endHold: fc.constantFrom(...END_HOLDS),
  });

  /** Choices as JSON gives them back: plain objects, whatever prototype fast-check built them with. */
  const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

  test("any choices read back as themselves through JSON", () => {
    fc.assert(fc.property(choices, (kept) => {
      assert.deepEqual(decodeChoices(plain(kept)), plain(kept));
    }));
  });

  test("a choice missing from what was kept takes its default, so older choices still read", () => {
    fc.assert(fc.property(choices, fc.subarray(Object.keys(DEFAULT_CHOICES)), (kept, dropped) => {
      const stored = plain(kept) as unknown as Record<string, unknown>;
      for (const key of dropped) delete stored[key];
      const read = decodeChoices(stored);
      for (const key of Object.keys(DEFAULT_CHOICES) as (keyof ExportChoices)[]) {
        assert.deepEqual(read[key], dropped.includes(key) ? DEFAULT_CHOICES[key] : plain(kept)[key], key);
      }
    }));
  });

  test("anything else stored is refused by name, and nothing else is thrown", () => {
    fc.assert(fc.property(fc.jsonValue(), (stored) => {
      try {
        const read = decodeChoices(stored);
        // Whatever was accepted is choices this module could have written.
        assert.deepEqual(decodeChoices(JSON.parse(JSON.stringify(read))), read);
      } catch (error) {
        assert.ok(error instanceof RefusedPreference, `threw ${String(error)}`);
      }
    }));
    assert.throws(() => decodeChoices({ kind: "sculpture" }), /the export kind was "sculpture"/);
    assert.throws(() => decodeChoices({ sizes: { video: { preset: 1000 } } }), /the video preset was 1000/);
    assert.throws(() => decodeChoices({ sizes: { gif: { width: 0 } } }), /the gif size was neither/);
    assert.throws(() => decodeChoices([]), RefusedPreference);
  });
});
