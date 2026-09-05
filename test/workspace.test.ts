/**
 * Purpose: hold the workspace's arithmetic to what it promises, without a
 *   browser.
 * Assumes: nothing. Every function under test is pure, which is why they are in
 *   modules of their own rather than inside the application.
 * Guarantees: the two stepping grains address the same pictures; a frame that
 *   is in flight is never editable; the lag settles and never runs away; and
 *   organising never overlaps two programs.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import {
  drawingStep,
  editable,
  holdMs,
  moved,
  program,
  settled,
  stepDrawing,
  type Program,
  type Run,
} from "../src/workspace/model.js";
import { GAP, apart, organised, type Boxed } from "../src/workspace/pack.js";
import { CARD_LAW, follow, follows, spring, wobble } from "../src/workspace/spring.js";

/** A run of `steps` settled states drawn at `perStep` frames a step. */
function run(steps: number, perStep: number): Run {
  const count = 1 + (steps - 1) * perStep;
  return {
    semantic: Array.from({ length: steps }, () => ({}) as never),
    frames: [],
    prepared: [],
    perStep,
    durations: Array.from({ length: count }, (_unused, at) => (at % perStep === 0 ? 900 : 40)),
    count,
    width: 720,
    height: 360,
    drawings: Array.from({ length: count }, () => null),
    blocks: null,
  };
}

function paused(one: Run, cursor: number): Program {
  return { ...program("p", "p", "", { x: 0, y: 0 }), run: one, cursor };
}

describe("the two grains address the same pictures", () => {
  test("a step's drawing is settled, and reading it back gives the step", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 40 }),
        fc.integer({ min: 1, max: 30 }),
        (steps, perStep) => {
          const one = run(steps, perStep);
          for (let step = 0; step < steps; step += 1) {
            const drawing = stepDrawing(one, step);
            assert.ok(settled(one, drawing), `${drawing} is not settled`);
            assert.equal(drawingStep(one, drawing), step);
            assert.ok(drawing < one.count, `${drawing} is past the run`);
          }
        },
      ),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("stepping by frame moves one drawing and stepping by step moves one state", () => {
    const one = run(6, 11);
    const byFrame = { ...paused(one, 0), grain: "frame" as const };
    assert.equal(moved(byFrame, 1), 1);
    assert.equal(moved({ ...byFrame, cursor: one.count - 1 }, 1), one.count - 1, "and stops");
    const byStep = paused(one, 0);
    assert.equal(moved(byStep, 1), 11);
    assert.equal(moved({ ...byStep, cursor: 11 }, -1), 0);
  });
});

describe("what can be pointed at", () => {
  test("a frame in flight is never editable, whatever the grain", () => {
    const one = run(5, 8);
    for (let drawing = 0; drawing < one.count; drawing += 1) {
      const stepping = paused(one, drawing);
      assert.equal(
        editable(stepping),
        drawing % 8 === 0,
        `drawing ${drawing} by step`,
      );
      // By frame nothing is, because the reader is looking at motion.
      assert.equal(editable({ ...stepping, grain: "frame" }), false, `drawing ${drawing} by frame`);
    }
  });

  test("a program that is playing or has not run is never editable", () => {
    const one = run(4, 6);
    assert.equal(editable({ ...paused(one, 0), playing: true }), false);
    assert.equal(editable({ ...paused(one, 0), run: null }), false);
  });

  test("a drawing is held for its own duration, divided by the speed", () => {
    const one = run(3, 4);
    const at = paused(one, 0);
    assert.equal(holdMs(at, 0), 900);
    assert.equal(holdMs({ ...at, speed: 2 }, 0), 450);
    assert.equal(holdMs({ ...at, speed: 0.5 }, 1), 80);
  });
});

describe("the lag", () => {
  test("it reaches its target and stops, from anywhere", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -4000, max: 4000, noNaN: true }),
        fc.double({ min: -4000, max: 4000, noNaN: true }),
        (from, to) => {
          const one = spring(from);
          let frames = 0;
          while (follow(one, to, 1 / 60, CARD_LAW) && frames < 2000) frames += 1;
          assert.equal(one.value, to);
          assert.equal(one.velocity, 0);
          assert.ok(frames < 2000, `still moving after ${frames} frames`);
        },
      ),
      { numRuns: 200, seed: 0x5eed },
    );
  });

  test("a step of any size is stable, including one a background tab hands back", () => {
    const one = wobble(0, 0);
    assert.equal(follows(one, 300, 200, 4, CARD_LAW), true);
    assert.ok(Number.isFinite(one.x.value) && Number.isFinite(one.y.value));
    assert.ok(Math.abs(one.x.value) <= 400, `${one.x.value} overshot`);
  });

  test("a target that is not a number is ignored rather than poisoning the lag", () => {
    const one = spring(5);
    assert.equal(follow(one, Number.NaN, 1 / 60, CARD_LAW), false);
    assert.equal(one.value, 5);
  });
});

describe("putting programs where they can be read", () => {
  const boxes = (count: number): Boxed[] =>
    Array.from({ length: count }, (_unused, at) => ({
      id: `p${at}`,
      width: 200 + ((at * 137) % 500),
      height: 120 + ((at * 89) % 300),
    }));

  test("organising answers one place per program, in the order it was given them", () => {
    const given = boxes(9);
    const placed = organised(given, 1200);
    assert.deepEqual(
      placed.map((one) => one.id),
      given.map((one) => one.id),
    );
  });

  test("organising never overlaps two programs", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 14 }), fc.integer({ min: 600, max: 2400 }), (count, room) => {
        const given = boxes(count);
        const placed = organised(given, room);
        const rects = placed.map((one, at) => {
          const box = given[at] as Boxed;
          return { x: one.x - box.width / 2, y: one.y - box.height / 2, w: box.width, h: box.height };
        });
        for (let a = 0; a < rects.length; a += 1) {
          for (let b = a + 1; b < rects.length; b += 1) {
            const left = rects[a] as (typeof rects)[number];
            const right = rects[b] as (typeof rects)[number];
            const apartX = left.x + left.w <= right.x + 1e-9 || right.x + right.w <= left.x + 1e-9;
            const apartY = left.y + left.h <= right.y + 1e-9 || right.y + right.h <= left.y + 1e-9;
            assert.ok(apartX || apartY, `${left.x},${left.y} overlaps ${right.x},${right.y}`);
          }
        }
      }),
      { numRuns: 120, seed: 0x5eed },
    );
  });

  test("separating leaves the one being dragged exactly where it is", () => {
    const held = [
      { id: "a", width: 300, height: 200, x: 0, y: 0 },
      { id: "b", width: 300, height: 200, x: 20, y: 10 },
    ];
    const moved = apart(held, "a");
    const stayed = moved[0] as { id: string; x: number; y: number };
    const gave = moved[1] as { id: string; x: number; y: number };
    // Held rather than nailed: the solver divides by a block's total weight, so
    // the pinned one keeps its place to within a fraction of a pixel while
    // everything else gives way by a whole box.
    assert.equal(stayed.id, "a");
    assert.ok(Math.abs(stayed.x) < 0.1 && Math.abs(stayed.y) < 0.1, `moved to ${stayed.y}`);
    assert.ok(Math.abs(gave.y - 10) > 200, `b only moved to ${gave.y}`);
  });

  test("one program organises to itself and none to nothing", () => {
    assert.deepEqual(organised([], 800), []);
    const one = organised([{ id: "only", width: 400, height: 200 }], 800);
    assert.deepEqual(one, [{ id: "only", x: GAP + 200, y: GAP + 100 }]);
  });
});
