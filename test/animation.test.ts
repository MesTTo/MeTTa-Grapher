/**
 * Purpose: hold the block lane's animation to its recorded drawings, and to what
 *   it promises whatever it is given.
 * Assumes: `fixtures/animation-expected.json` is what `animation-record.ts` drew
 *   from the programs it names when `npm run record` last ran [tested
 *   2026-09-27T11:19:08+10:00: every program here matched the file that run
 *   rewrote at 2026-09-27T11:11:47+10:00].
 * Guarantees: every frame of every program is compared by SHA-256 of its SVG,
 *   so a frame differing by one character fails, and three whole frames per
 *   program are compared as text so a failure can be read; and every one of them
 *   is compared again as the drawing `blockDrawing` answers for the same index and raster size,
 *   so the two doors onto the lane cannot part [tested
 *   2026-09-27T11:19:08+10:00: "<program>, every frame to the character" over
 *   test/animation-record.ts `digestOf`, and "every drawing of a plan at its raster size is the
 *   frame the whole animation drew"].
 *   Landing preserves the value's aspect and centres its largest contained
 *   fit in the waiting hole, and reflow restores its natural size [source
 *   2026-09-30T00:05:13+10:00: src/blocks.ts fitBlockInk and the 2026-09-29
 *   16:30 uniform-shape ruling].
 * Owns resources: the before hook opens one engine; the after hook disposes
 *   it [source 2026-09-30T00:05:13+10:00: test/animation.test.ts before and after].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import { Sym, type MeTTa } from "tsmetta";
import {
  MAX_TOTAL_PIXELS,
  blockAnimation,
  blockDrawing,
  blockDrawingAt,
  blockPlan,
  blockStage,
  milliseconds,
  pacing,
  positiveInteger,
  renderScale,
  tokenWidth,
  withinPixelBudget,
  type BlockPlan,
  type Pacing,
} from "../src/animation.js";
import { SITE_SETTINGS, pathBounds, type Primitive } from "../src/blocks.js";
import { transitionSamples, type Pace } from "../src/gif.js";
import { programReduction } from "../src/program.js";
import { bindingGroups } from "../src/regions.js";
import { CAMERA_RELEASE } from "../src/field.js";
import { open } from "../src/engine.js";
import { reductionFrameRecord } from "../src/reduce-json.js";
import { frame, type ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, grapherSettings } from "../src/settings.js";
import { blockPacing, blocksOf, runOf } from "../src/workspace/run.js";
import { OPENING } from "../src/workspace/examples.js";
import { DRAWN, animate, digestOf, type AnimationDigest } from "./animation-record.js";
import { readFixture } from "./fixture.js";
import { settledAll } from "./programs.js";

const EXPECTED = readFixture<Record<string, AnimationDigest>>("animation-expected.json");

let engine: MeTTa;
let SETTLED: ReadonlyMap<string, readonly ReductionFrame[]>;

before(async () => {
  engine = await open();
  SETTLED = await settledAll(DRAWN);
});

after(() => {
  engine.dispose();
});

/** A program's settled frames, refused rather than skipped if it is not drawn. */
function framesOf(name: string): readonly ReductionFrame[] {
  const frames = SETTLED.get(name);
  if (frames === undefined) throw new Error(`the block lane draws no program named ${name}`);
  return frames;
}

/** The pacing the workspace draws a program's run at, under the shipped settings. */
function pacedOf(frames: readonly ReductionFrame[]): Pacing {
  return blockPacing(runOf(frames, DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
}

/** A program's plan, as the workspace makes it. */
function planOf(name: string): BlockPlan {
  return blocksOf(runOf(framesOf(name), DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
}

describe("what the block lane draws", () => {
  for (const name of DRAWN) {
    test(`${name}, every frame to the character`, () => {
      assert.deepEqual(digestOf(animate(framesOf(name))), EXPECTED[name]);
    });
  }
});

describe("what the animation promises whatever it is given", () => {
  test("nothing it was given is written into", () => {
    // Every belt item, primitive and placement it changes is rebuilt, so a
    // caller can animate the same frames twice and get the same picture.
    for (const name of DRAWN) {
      const frames = framesOf(name);
      const paced = pacedOf(frames);
      const before_ = JSON.stringify(frames.map(reductionFrameRecord));
      const first = blockAnimation(frames, paced);
      const second = blockAnimation(frames, paced);
      assert.equal(JSON.stringify(frames.map(reductionFrameRecord)), before_, `${name}: the frames were written into`);
      assert.deepEqual(second.frames, first.frames, `${name}: two runs drew differently`);
    }
  });

  test("there is one frame settled and then each step's own drawings", () => {
    for (const name of DRAWN) {
      const frames = framesOf(name);
      const drawn = animate(frames);
      const wanted = 1 + pacedOf(frames).paces.reduce((sum, pace) => sum + pace.drawings, 0);
      assert.equal(drawn.frames.length, wanted, `${name}: frame count`);
      assert.equal(drawn.durations.length, wanted, `${name}: duration count`);
    }
  });

  test("no animation asks for more than the pixel budget", () => {
    for (const name of DRAWN) {
      const drawn = animate(framesOf(name));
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
    const frames = framesOf("a-program-whose-belt-is-never-drawn");
    for (const one of frames) assert.deepEqual(one.collected, []);
    for (const svg of animate(frames).frames) {
      assert.ok(!svg.includes("stroke-dasharray=\"3 4\""), "a belt lane was drawn");
    }
  });

  test("the camera release is obeyed", () => {
    // Release limits zoom between two calls, while the wide first call keeps
    // one fit throughout. A quota of moving drawings would penalise that hold.
    assert.equal(DEFAULT_GRAPHER_SETTINGS.cameraRelease, CAMERA_RELEASE);
    const frames = [
      frame([new Sym("x".repeat(60))], "query", "wide", { slots: ["h0"] }),
      frame([new Sym("x")], "answer", "wide answered", { slots: ["h0"] }),
      frame([new Sym("x")], "query", "small", { slots: ["h1"] }),
      frame([new Sym("x")], "answer", "small answered", { slots: ["h1"] }),
    ];
    const releases = [CAMERA_RELEASE, 1.5, 2];
    const plans = releases.map(cameraRelease => {
      const settings = grapherSettings({ cameraRelease });
      return blocksOf(runOf(frames, settings), settings);
    });
    const scales = plans.map(plan => plan.views.map(view => plan.stageWidth / view[2]));
    for (const [at, release] of releases.entries()) {
      const scale = scales[at]!;
      assert.ok(Math.abs(scale[0]! - scale[1]!) < 1e-10, "the wide call keeps its scale");
      assert.ok(Math.abs(scale[2]! - Math.min(scales[2]![2]!, scale[1]! * release)) < 1e-10);
      for (let index = 1; index < scale.length; index++) {
        assert.ok(Math.max(scale[index]! / scale[index - 1]!, scale[index - 1]! / scale[index]!) <= release + 1e-10);
      }
      assert.deepEqual(plans[at]!.whole, plans[0]!.whole, "release never changes the workspace camera");
    }
    assert.ok(scales[1]![2]! > scales[0]![2]!, "the larger release zooms in faster");
    assert.notEqual(blockDrawing(plans[0]!, plans[0]!.count - 1), blockDrawing(plans[1]!, plans[1]!.count - 1));
  });

  test("a travelling value is measured in the cells its block is", () => {
    // `tokenWidth` counts what a block's `textUnits` counts, so a value takes as
    // much room in its pill as in the block it leaves or lands in: three
    // cells of the block lane's and its padding.
    assert.equal(tokenWidth("abc", 1), 3 * SITE_SETTINGS.unitWidth + 10);
    assert.equal(tokenWidth("abc", 2), 2 * (3 * SITE_SETTINGS.unitWidth + 10));
    // Three astral letters are three cells, the room three narrow characters
    // take, and two wide characters are four.
    assert.equal(tokenWidth("\u{1d518}\u{1d518}\u{1d518}", 1), tokenWidth("abc", 1));
    assert.equal(tokenWidth("漢字", 1), tokenWidth("abcd", 1));
    // And nothing narrower than the floor, whatever the text.
    assert.equal(tokenWidth("", 1), 26);
    assert.equal(tokenWidth("a", 1), 26);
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
                holes: [],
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
    const frames = framesOf("one-call");
    const drawn = blockAnimation([frames[0] as ReductionFrame], pacing({ ...pacedOf(frames), paces: [] }));
    assert.equal(drawn.frames.length, 1);
    assert.deepEqual(drawn.durations, [120]);
    assert.ok((drawn.frames[0] as string).startsWith("<svg "));
  });

  test("a run with no frames at all is refused", () => {
    assert.throws(
      () => blockAnimation([], pacedOf(framesOf("one-call"))),
      /an animation needs at least one frame to open on/,
    );
  });

  test("a frame with no matches names no binding groups", () => {
    assert.deepEqual(
      bindingGroups(frame([engine.parse("(f 1)")], "reduce", "one", { slots: ["h0"] })),
      [],
    );
  });

  test("a hole opens before its value sets out and stays in place until the fitted value lands", () => {
    // The catalog's closure example binds `$offset` to 10, a hole wider than
    // its value. Laid out as the bound turn, the hole was squeezed into the
    // value's room and slid left over `let` before anything had arrived. Its
    // name leaves before the value travels. The 2026-09-29 user ruling
    // replaces landing at the value's own size and widening over this hole:
    // fitting ends at arrival, then reflow makes room for natural-size ink.
    // The later 16:30 ruling centres a uniform fit inside the hole.
    const source = (OPENING.find(([title]) => title.startsWith("Map a closure")) as readonly [string, string])[1];
    const plan = blocksOf(runOf(programReduction(engine, engine.space("&landing"), source).frames), DEFAULT_GRAPHER_SETTINGS);
    const turn = plan.routed.findIndex((records) =>
      records.some((one) => one.phase === "transfer" && one.drawing !== undefined && one.into === "h0" && one.targetPath?.join() === "1"));
    assert.ok(turn > 0, "no value lands in $offset");
    const hole = plan.primitives[turn - 1]!.find((primitive) => primitive.key === "b:[h0,1]");
    assert.ok(hole !== undefined && hole.kind === "path", "the hole has no pill");
    const name = plan.primitives[turn - 1]!.find((primitive) => primitive.key === "t:[h0,1]");
    assert.ok(name !== undefined && name.kind === "text", "the hole has no name");
    const [left, top, right, bottom] = pathBounds(hole);
    let named = 1;
    let setOut = false;
    let lit = false;
    plan.samples.forEach((sample, at) => {
      if (sample.index !== turn) return;
      let drawn: readonly Primitive[] = [];
      const svg = blockDrawing(plan, at + 1, undefined, (primitives) => {
        drawn = primitives;
      });
      const standing = drawn.find((primitive) => primitive.key === "b:[h0,1]" && primitive.opacity > 0.02);
      if (standing !== undefined) {
        assert.ok(Math.abs(pathBounds(standing)[0] - left) < 1e-6, `drawing ${at + 1}: the hole's left edge moved from ${left} to ${pathBounds(standing)[0]}`);
      }
      // The name leaves as the hole opens and does not come back, and it has
      // gone before the value sets out; the hole is lit while it is open.
      const shown = drawn.find((primitive) => primitive.kind === "text" && primitive.text === name.text && primitive.key === "t:[h0,1]");
      const strength = shown?.opacity ?? 0;
      assert.ok(strength <= named + 1e-9, `drawing ${at + 1}: the hole's name came back from ${named} to ${strength}`);
      named = strength;
      const travelling = /class="mg-sub-value"[^>]* opacity="([\d.]+)"/.exec(svg);
      if (travelling !== null && Number(travelling[1]) > 0.02) {
        setOut = true;
        assert.ok(strength <= 0.02, `drawing ${at + 1}: the value is on its way while the hole still reads ${name.text} at ${strength}`);
      }
      const pills = svg.split("<path ").filter((tag) => tag.startsWith(`class="blk-block" d="${hole.path}"`));
      if (strength < 0.98 && pills.some((tag) => tag.split(">")[0]!.includes('stroke="#f2cc60"'))) lit = true;
      assert.ok(!svg.includes("mg-sub-cover"), "landing needs no widening cover");
    });
    assert.ok(setOut, "the value never set out");
    assert.ok(lit, "the hole was never lit while it opened");
    // The 16:30 uniform-shape ruling leaves an inset on the unconstrained
    // axis. Landing centres the largest contained copy; reflow restores its
    // natural size on the next turn.
    const rest = plan.primitives[turn]!.find((primitive) => primitive.key === "r:[h0,1]");
    const bound = plan.primitives[turn + 1]!.find((primitive) => primitive.key === "r:[h0,1]");
    assert.ok(rest !== undefined && bound !== undefined, "landing and reflow both draw the value's room");
    const scale = Math.min((right - left) / bound.w, (bottom - top) / bound.h);
    assert.ok(Math.abs(rest.x + rest.w / 2 - (left + right) / 2) < 1e-6 &&
      Math.abs(rest.y + rest.h / 2 - (top + bottom) / 2) < 1e-6, "the fitted value is centred in its hole");
    assert.ok(Math.abs(rest.w - bound.w * scale) < 1e-6 && Math.abs(rest.h - bound.h * scale) < 1e-6,
      "the value reaches the largest uniform fit before reflow");
    let settled: readonly Primitive[] = [];
    blockDrawingAt(plan, { index: turn + 1, amount: 1, duration: 0 }, undefined, ink => { settled = ink; });
    const natural = plan.primitives[turn + 1]!.find(one => one.kind === "text" && one.key === name.key);
    const restored = settled.find(one => one.kind === "text" && one.key === name.key);
    assert.ok(natural !== undefined && restored !== undefined, "reflow leaves the value drawn");
    for (const field of ["x", "y", "size"] as const) assert.ok(Math.abs(restored[field] - natural[field]) < 1e-6,
      `reflow restores the value's natural ${field}`);
    assert.equal(restored.opacity, natural.opacity);
  });
});

describe("one drawing at a time", () => {
  test("every drawing of a plan at its raster size is the frame the whole animation drew", () => {
    // The two doors onto this lane, over every case: `blockAnimation` for a GIF,
    // which wants all of them at once, and `blockPlan` then `blockDrawing` for a
    // workspace, which wants one. Only the raster dimensions differ: the
    // workspace keeps its natural size. Every frame is compared as
    // the whole string it draws, because the whole string is the only thing that
    // says the split between the two doors changes nothing.
    for (const name of DRAWN) {
      const frames = framesOf(name);
      const drawn = animate(frames);
      const plan = planOf(name);
      assert.equal(plan.count, drawn.frames.length, `${name}: drawing count`);
      assert.deepEqual([...plan.durations], drawn.durations, `${name}: durations`);
      const [width, height] = withinPixelBudget(plan.width, plan.height, plan.count);
      assert.deepEqual([width, height], [drawn.width, drawn.height], `${name}: raster size`);
      assert.equal(
        plan.count,
        1 + pacedOf(frames).paces.reduce((sum, pace) => sum + pace.drawings, 0),
        `${name}: one drawing settled and then each step's own drawings`,
      );
      for (let index = 0; index < plan.count; index += 1) {
        assert.equal(
          blockDrawing({ ...plan, width, height }, index),
          drawn.frames[index],
          `${name}: drawing ${index} is not the frame the animation drew`,
        );
      }
    }
  });

  test("a drawing is the same asked for out of order, and asked for twice", () => {
    // What a workspace does: it scrubs backwards, it jumps, and it redraws the
    // frame it is already on. The reference is a whole animation, which has its
    // own plan and drew in order, so a plan written into by drawing from it
    // cannot agree with itself and pass.
    const animation = animate(framesOf("a-recursive-call"));
    const forwards = animation.frames;
    const plan = { ...planOf("a-recursive-call"), width: animation.width, height: animation.height };
    assert.equal(plan.count, forwards.length);

    // Seven before three, which is the whole of the request.
    assert.equal(blockDrawing(plan, 7), forwards[7], "drawing 7 asked for first");
    assert.equal(blockDrawing(plan, 3), forwards[3], "drawing 3 asked for after 7");
    assert.equal(blockDrawing(plan, 7), forwards[7], "drawing 7 asked for again");

    // And the whole run backwards, each drawing twice.
    for (let index = plan.count - 1; index >= 0; index -= 1) {
      assert.equal(blockDrawing(plan, index), forwards[index], `backwards at ${index}`);
      assert.equal(blockDrawing(plan, index), forwards[index], `twice at ${index}`);
    }

    // And in whatever order this asks for them, from that same worn plan.
    fc.assert(
      fc.property(fc.integer({ min: 0, max: plan.count - 1 }), (index) => {
        assert.equal(blockDrawing(plan, index), forwards[index], `at ${index}`);
      }),
      { numRuns: 200 },
    );
  });

  test("a drawing the plan has not got is refused", () => {
    // Rather than clamped. A workspace holds a cursor per program, and answering
    // the last drawing for an index the run does not have would show a picture of
    // something the caller did not ask about.
    const plan = planOf("one-call");
    for (const bad of [-1, plan.count, plan.count + 1, 1.5, Number.NaN]) {
      assert.throws(
        () => blockDrawing(plan, bad),
        new RegExp(`of a run that has ${plan.count}, numbered 0 to ${plan.count - 1}`),
        `${String(bad)} was accepted`,
      );
    }
    assert.equal(typeof blockDrawing(plan, plan.count - 1), "string");
  });

  test("a plan holds no drawings, and does not grow with how finely it is sampled", () => {
    // The whole point of the split. `!(fact 3)` is 342 drawings and 6.3 million
    // characters of SVG at the shipped pacing, and a workspace shows
    // one of them: nothing on the plan may be a drawing, and asking for ten times
    // as many drawings must not make the plan ten times the size.
    const frames = framesOf("a-recursive-call");
    const plan = planOf("a-recursive-call");
    const held = JSON.stringify(plan);
    assert.ok(!held.includes("<svg "), "a drawing is being kept on the plan");

    const paced = pacedOf(frames);
    const finer = blockPlan(frames, pacing({ ...paced, paces: paced.paces.map((pace) => ({ ...pace, drawings: pace.drawings * 10 })) }));
    assert.equal(finer.count, 1 + paced.paces.reduce((sum, pace) => sum + pace.drawings * 10, 0));
    const grown = (JSON.stringify(finer).length - held.length) / (finer.count - plan.count);
    // A duration and one sample each, which measured 54.5 characters against the
    // 18,524 characters of SVG a drawing is.
    assert.ok(grown < 100, `the plan grew ${grown.toFixed(1)} characters a drawing`);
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

  test("a refusal names what it was actually handed", () => {
    // Named through `quoted` in `src/engine.ts`, in MeTTa's spelling: a string
    // keeps its quotes, so it cannot be read as the number it looks like.
    assert.throws(() => positiveInteger("width", Number.NaN, 4096), /got NaN$/);
    assert.throws(() => positiveInteger("width", "720", 4096), /got "720"$/);
    assert.throws(() => milliseconds("hold_ms", Number.NaN), /got NaN$/);
    assert.throws(() => renderScale(Number.NaN), /got NaN$/);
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
  const even = (steps: number, drawings: number, morphMs = 550): Pace[] => Array.from({ length: steps }, () => ({ drawings, morphMs }));

  test("the last frame of a step is the settled one and is held", () => {
    assert.deepEqual(
      [...transitionSamples(even(2, 2), 120)],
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
      [...transitionSamples(even(1, 1), 120)],
      [{ index: 1, amount: 1, duration: 120 }],
    );
  });

  test("a run of one settled frame is sampled not at all", () => {
    assert.deepEqual([...transitionSamples([], 120)], []);
  });

  test("a duration is rounded half to even, so ties do not drift upward", () => {
    // 550/4 is 137.5 and rounds to 138; 450/4 is 112.5 and rounds to 112.
    assert.equal([...transitionSamples(even(1, 5, 550), 0)][0]?.duration, 138);
    assert.equal([...transitionSamples(even(1, 5, 450), 0)][0]?.duration, 112);
  });

  test("every step is sampled its own pace's number of times, in order, over its own morph", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ drawings: fc.integer({ min: 1, max: 30 }), morphMs: fc.integer({ min: 0, max: 3000 }) }), { maxLength: 40 }),
        (paces) => {
          const samples = [...transitionSamples(paces, 120)];
          assert.equal(samples.length, paces.reduce((sum, pace) => sum + pace.drawings, 0));
          let at = 0;
          paces.forEach((pace, step) => {
            let morph = 0;
            for (let within = 1; within <= pace.drawings; within += 1, at += 1) {
              const sample = samples[at]!;
              assert.equal(sample.index, step + 1);
              assert.equal(sample.amount, within / pace.drawings);
              if (within < pace.drawings) morph += sample.duration;
              else assert.equal(sample.duration, 120);
            }
            // Each frame's share is rounded, so the whole morph is within half a
            // millisecond a frame of what the pace says.
            if (pace.drawings > 1) assert.ok(Math.abs(morph - pace.morphMs) <= (pace.drawings - 1) / 2 + 1e-9);
          });
        },
      ),
      { numRuns: 500 },
    );
  });
});
