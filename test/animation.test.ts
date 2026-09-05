/**
 * Purpose: hold the block lane's animation to what the Python it was ported from
 *   answered, and to what it promises whatever it is given.
 * Assumes: `fixtures/animation-cases.json` was written by
 *   `ai-tmp/port/animation_py.py --capture` spying on `raster._block_animation`,
 *   so the frames and the pacing are the ones the real pipeline produces;
 *   `fixtures/animation-expected.json` is what the Python drew from them.
 * Guarantees: every one of the 2,026 frames across the thirteen cases is compared
 *   by SHA-256 of its SVG, so a frame differing by one character fails, and
 *   three whole frames per case are compared as text so a failure can be read.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "metta-node";
import {
  MAX_TOTAL_PIXELS,
  blockAnimation,
  blockStage,
  milliseconds,
  positiveInteger,
  renderScale,
  tokenWidth,
  transitionSamples,
  withinPixelBudget,
} from "../src/animation.js";
import { bindingGroups } from "../src/regions.js";
import { CAMERA_RELEASE } from "../src/field.js";
import { open } from "../src/engine.js";
import { frame } from "../src/reduce-model.js";
import {
  CASES,
  EXPECTED,
  animate,
  digestOf,
  frameOf,
  pacingOf,
  teachPalette,
} from "./animation-record.js";

let engine: MeTTa;

before(async () => {
  engine = await open();
  teachPalette(engine);
});

after(() => {
  engine.dispose();
});

describe("what the block lane draws", () => {
  for (const [name, each] of Object.entries(CASES)) {
    test(`${name}, every frame to the character`, () => {
      assert.deepEqual(digestOf(animate(engine, each)), EXPECTED[name]);
    });
  }
});

describe("what the animation promises whatever it is given", () => {
  test("nothing it was given is written into", () => {
    // Every belt item, primitive and placement it changes is rebuilt, so a
    // caller can animate the same frames twice and get the same picture.
    for (const [name, each] of Object.entries(CASES)) {
      const frames = each.frames.map((record) => frameOf(engine, record));
      const paced = pacingOf(each.pacing);
      const before_ = JSON.stringify(each);
      const first = blockAnimation(frames, paced);
      const second = blockAnimation(frames, paced);
      assert.equal(JSON.stringify(each), before_, `${name}: the case was written into`);
      assert.deepEqual(second.frames, first.frames, `${name}: two runs drew differently`);
    }
  });

  test("there is one frame settled and `perStep` for every step after it", () => {
    for (const [name, each] of Object.entries(CASES)) {
      const drawn = animate(engine, each);
      const wanted = 1 + (each.frames.length - 1) * each.pacing.perStep;
      assert.equal(drawn.frames.length, wanted, `${name}: frame count`);
      assert.equal(drawn.durations.length, wanted, `${name}: duration count`);
    }
  });

  test("no animation asks for more than the pixel budget", () => {
    for (const [name, each] of Object.entries(CASES)) {
      const drawn = animate(engine, each);
      assert.ok(
        drawn.width * drawn.height * drawn.frames.length <= MAX_TOTAL_PIXELS,
        `${name}: ${drawn.width}x${drawn.height} over ${drawn.frames.length} frames`,
      );
      assert.ok(Number.isInteger(drawn.width) && drawn.width >= 1);
      assert.ok(Number.isInteger(drawn.height) && drawn.height >= 1);
      for (const duration of drawn.durations) {
        assert.ok(Number.isInteger(duration) && duration >= 0, `${name}: ${duration}`);
      }
    }
  });

  test("a run whose belt never fills draws no belt at all", () => {
    // The `else` branch: no frame collected anything, so the stage is not
    // widened for a belt and no belt furniture is drawn.
    const each = CASES["a program whose belt is never drawn"];
    assert.ok(each !== undefined, "the case that has no belt is missing");
    for (const record of each.frames) assert.deepEqual(record.collected, []);
    for (const svg of animate(engine, each).frames) {
      assert.ok(!svg.includes("stroke-dasharray=\"3 4\""), "a belt lane was drawn");
    }
  });

  test("the camera release is obeyed", () => {
    // It reaches `blockStage` through the pacing, which is the repair this port
    // carries: at 1.5 rather than the shipped 1.06, 1,282 of the 2,026 frames
    // are framed differently. Every captured pacing is at the shipped value, so
    // the repair changes nothing about what these cases record.
    let moved = 0;
    let total = 0;
    for (const one of Object.values(CASES)) {
      assert.equal(one.pacing.cameraRelease, CAMERA_RELEASE);
      const settled = animate(engine, one);
      const opened = animate(engine, one, { cameraRelease: 1.5 });
      total += settled.frames.length;
      settled.frames.forEach((svg, at) => {
        if (svg !== opened.frames[at]) moved += 1;
      });
    }
    assert.ok(moved > total / 2, `only ${moved} of ${total} frames moved`);
  });

  test("a travelling value is measured in CODE POINTS, the way Python is", () => {
    // Python's `len` counts code points and JavaScript's `String.length` counts
    // UTF-16 units, so an astral glyph is where the two spellings of "how long
    // is this text" come apart. There is no end-to-end case for this in the
    // fixture, because the only program that would show it also reaches five
    // expressions in `src/substitution.ts` and `src/frames.ts` that still
    // measure a travelling value in UTF-16 units; `ai-tmp/ai-animation-notes.md`
    // reports them.
    assert.equal(tokenWidth("abc", 1), 40);
    assert.equal(tokenWidth("abc", 2), 80);
    // Three astral glyphs are three code points and six UTF-16 units.
    assert.equal(tokenWidth("\u{1d518}\u{1d518}\u{1d518}", 1), 40);
    assert.notEqual(tokenWidth("\u{1d518}\u{1d518}\u{1d518}", 1), 70);
    // And nothing narrower than the floor, whatever the text.
    assert.equal(tokenWidth("", 1), 26);
    assert.equal(tokenWidth("a", 1), 26);
  });

  test("the packing effort does not reach this lane at all", () => {
    // There is no packer here to search: `blockStage` flows its rows and its
    // boxes deterministically, so `packEffort` is carried by the pacing for the
    // graph lane and read by nothing on this side. Which is why this layer has
    // no arrangement difference to report, unlike `src/stage.ts`.
    for (const [name, one] of Object.entries(CASES)) {
      assert.deepEqual(
        animate(engine, one, { packEffort: 0 }).frames,
        animate(engine, one).frames,
        `${name}: the packing effort changed the picture`,
      );
    }
  });

  test("a frame naming a different number of heads from its terms is refused", () => {
    assert.throws(
      () =>
        blockStage([
          frame([engine.parse("(f 1)"), engine.parse("(g 2)")], "reduce", "two", {
            slots: ["h0"],
          }),
        ]),
      /names 1 heads and holds 2 terms/,
    );
  });

  test("a match naming a head the frame has not got is refused", () => {
    assert.throws(
      () =>
        bindingGroups(
          frame([engine.parse("(f 1)")], "reduce", "one", {
            slots: ["h0"],
            focus: [0, 1],
            matches: [
              {
                path: 0,
                call: 4,
                atom: engine.parse("(= (f $a) $a)"),
                bindings: [{ name: "a", value: engine.parse("1"), path: [1] }],
                carried: [],
              },
            ],
          }),
        ),
      /a match names head 4, and this frame has 1/,
    );
  });

  test("a run of one settled frame draws exactly that frame", () => {
    // No step, so no transition: the animation is the opening frame and the
    // hold it is shown for, and nothing is interpolated with anything.
    const one = CASES["one call"] as (typeof CASES)[string];
    const opening = one.frames[0] as (typeof one.frames)[number];
    const drawn = blockAnimation([frameOf(engine, opening)], pacingOf(one.pacing));
    assert.equal(drawn.frames.length, 1);
    assert.deepEqual(drawn.durations, [120]);
    assert.ok((drawn.frames[0] as string).startsWith("<svg "));
  });

  test("a run with no frames at all is refused", () => {
    const one = Object.values(CASES)[0] as (typeof CASES)[string];
    assert.throws(
      () => blockAnimation([], pacingOf(one.pacing)),
      /an animation needs at least one frame to open on/,
    );
  });

  test("a frame with no matches names no binding groups", () => {
    assert.deepEqual(
      bindingGroups(frame([engine.parse("(f 1)")], "reduce", "one", { slots: ["h0"] })),
      [],
    );
  });
});

describe("the bounds a rendering has to fall inside", () => {
  test("a whole number from 1 to its maximum, and nothing else", () => {
    assert.equal(positiveInteger("width", 720, 4096), 720);
    for (const bad of [0, -1, 4097, 1.5, Number.NaN, "720", null, true, undefined]) {
      assert.throws(
        () => positiveInteger("width", bad, 4096),
        /width must be an integer from 1 to 4096/,
        `${String(bad)} was accepted`,
      );
    }
  });

  test("a duration from zero, or from one where it may not be zero", () => {
    assert.equal(milliseconds("hold_ms", 0), 0);
    assert.equal(milliseconds("hold_ms", 60_000), 60_000);
    assert.equal(milliseconds("step_ms", 1, { positive: true }), 1);
    assert.throws(
      () => milliseconds("step_ms", 0, { positive: true }),
      /step_ms must be a finite number from 1 to 60000/,
    );
    for (const bad of [-1, 60_001, Number.POSITIVE_INFINITY, Number.NaN, "1", true]) {
      assert.throws(
        () => milliseconds("hold_ms", bad),
        /hold_ms must be a finite number from 0 to 60000/,
        `${String(bad)} was accepted`,
      );
    }
  });

  test("a refusal names what it was actually handed, the way Python names it", () => {
    // Named through `pythonRepr`, because the Python this reproduces writes
    // `{value!r}` and a refusal is compared by its message: not-a-number is
    // `nan` rather than `NaN`, and a string keeps quotes -- single ones -- so
    // it cannot be read as the number it looks like.
    assert.throws(() => positiveInteger("width", Number.NaN, 4096), /got nan$/);
    assert.throws(() => positiveInteger("width", "720", 4096), /got '720'$/);
    assert.throws(() => milliseconds("hold_ms", Number.NaN), /got nan$/);
    assert.throws(() => renderScale(Number.NaN), /got nan$/);
  });

  test("a scale greater than zero", () => {
    assert.equal(renderScale(0.5), 0.5);
    for (const bad of [0, -1, Number.POSITIVE_INFINITY, Number.NaN, "2", true, null]) {
      assert.throws(
        () => renderScale(bad),
        /scale must be a finite number greater than 0/,
        `${String(bad)} was accepted`,
      );
    }
  });

  test("an image inside the budget is left alone, and one over it shrinks", () => {
    assert.deepEqual(withinPixelBudget(800, 440, 100), [800, 440]);
    const [width, height] = withinPixelBudget(4000, 3000, 100);
    assert.ok(width * height * 100 <= MAX_TOTAL_PIXELS);
    // Both axes come down by the square root of the overshoot, so the aspect
    // holds to within the truncation of each.
    assert.ok(Math.abs(width / height - 4000 / 3000) < 0.01, `${width}x${height}`);
  });

  test("whatever it is handed, the budget is met and nothing collapses", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20_000 }),
        fc.integer({ min: 1, max: 20_000 }),
        fc.integer({ min: 1, max: 4_000 }),
        (width, height, count) => {
          const [w, h] = withinPixelBudget(width, height, count);
          assert.ok(Number.isInteger(w) && w >= 1);
          assert.ok(Number.isInteger(h) && h >= 1);
          assert.ok(w <= width && h <= height, "the budget grew an image");
          const total = width * height * count;
          if (total <= MAX_TOTAL_PIXELS) {
            assert.equal(w, width);
            assert.equal(h, height);
          } else {
            // Truncating each axis can only take pixels away, so the shrunk
            // image is inside the budget except where a floor of 1 holds an
            // axis up, which is an image the budget cannot hold at all.
            assert.ok(
              w * h * count <= MAX_TOTAL_PIXELS || w === 1 || h === 1,
              `${w}x${h} over ${count} is still over the budget`,
            );
          }
        },
      ),
      { numRuns: 2_000 },
    );
  });
});

describe("how a step is sampled", () => {
  test("the last frame of a step is the settled one and is held", () => {
    assert.deepEqual(
      [...transitionSamples(3, 2, 120, 550)],
      [
        { index: 1, amount: 0.5, duration: 550 },
        { index: 1, amount: 1, duration: 120 },
        { index: 2, amount: 0.5, duration: 550 },
        { index: 2, amount: 1, duration: 120 },
      ],
    );
  });

  test("one frame per step is all hold, because there is no morph to share", () => {
    assert.deepEqual(
      [...transitionSamples(2, 1, 120, 550)],
      [{ index: 1, amount: 1, duration: 120 }],
    );
  });

  test("a run of one settled frame is sampled not at all", () => {
    assert.deepEqual([...transitionSamples(1, 8, 120, 550)], []);
  });

  test("a duration is rounded half to EVEN, the way Python rounds", () => {
    // 550/4 is 137.5 and rounds to 138; 450/4 is 112.5 and rounds to 112.
    assert.equal([...transitionSamples(2, 5, 0, 550)][0]?.duration, 138);
    assert.equal([...transitionSamples(2, 5, 0, 450)][0]?.duration, 112);
  });

  test("every step is sampled the same number of times, in order", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 1, max: 30 }),
        (frameCount, perStep) => {
          const samples = [...transitionSamples(frameCount, perStep, 120, 550)];
          assert.equal(samples.length, (frameCount - 1) * perStep);
          samples.forEach((sample, at) => {
            assert.equal(sample.index, 1 + Math.floor(at / perStep));
            assert.equal(sample.amount, ((at % perStep) + 1) / perStep);
          });
        },
      ),
      { numRuns: 500 },
    );
  });
});
