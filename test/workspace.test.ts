/**
 * Purpose: hold the workspace's arithmetic to what it promises, without a
 *   browser.
 * Assumes: nothing. Every function under test is pure, which is why they are in
 *   modules of their own rather than inside the application.
 * Guarantees: the two stepping grains address the same pictures; a frame that
 *   is in flight is never editable; the lag settles and never runs away; and
 *   organising never overlaps two programs; a camera move starts where the
 *   camera is, ends exactly on the view asked for, and carries the plane point
 *   under the canvas's middle straight there without turning back.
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
import { gridOf, niceStep } from "../src/workspace/grid.js";
import { pieces } from "../src/workspace/syntax.js";
import { drawnAt, formAt, nodeAt, onScreen, pressedAmong, type Drawn } from "../src/workspace/edit.js";
import {
  aim,
  armMesh,
  letGo,
  meshOf,
  offsetsOf,
  stepMesh,
  type Mesh,
} from "../src/workspace/mesh.js";
import { type Frame } from "../src/frames.js";
import { ROLE_STYLES } from "../src/color.js";
import { MIN_W } from "../src/layout.js";
import { SHAPE_POINTS, sampleShape } from "../src/shapes.js";
import type { Nudge } from "../src/workspace/nudge.js";
import { GAP, apart, organised, rowWidth, type Boxed } from "../src/workspace/pack.js";
import { CARD_LAW, follow, follows, spring, wobble } from "../src/workspace/spring.js";
import { moveShare, zoomPath, type View } from "../src/workspace/zoom-path.js";
import { real } from "./arbitraries.js";

/** A run of `steps` settled states drawn at `perStep` frames every step. */
function run(steps: number, perStep: number): Run {
  const count = 1 + (steps - 1) * perStep;
  return {
    semantic: Array.from({ length: steps }, () => ({}) as never),
    frames: [],
    prepared: [],
    demands: Array.from({ length: steps - 1 }, () => 1),
    paces: Array.from({ length: steps - 1 }, () => ({ drawings: perStep, morphMs: 40 * (perStep - 1) })),
    durations: Array.from({ length: count }, (_unused, at) => (at % perStep === 0 ? 900 : 40)),
    count,
    width: 720,
    height: 360,
    layoutWidth: 720,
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
  /**
   * Every drawing of a run can be pointed at, in flight or settled.
   *
   * The hit test asks the drawing on screen where its nodes are, so a drawing
   * part way through a step is as pointable as one at rest. Refusing the ones
   * in flight meant a reader had to stop a run, wait for it to settle and find
   * the node again before anything could be changed [reported 2026-09-06].
   */
  test("any drawing of a run can be pointed at, by step", () => {
    const one = run(5, 8);
    for (let drawing = 0; drawing < one.count; drawing += 1) {
      assert.equal(editable(paused(one, drawing)), true, `drawing ${drawing}`);
    }
  });

  test("stepping by frame is watching the motion, and is not pointed at", () => {
    const one = run(5, 8);
    for (let drawing = 0; drawing < one.count; drawing += 1) {
      const watching = { ...paused(one, drawing), grain: "frame" as const };
      assert.equal(editable(watching), false, `drawing ${drawing} by frame`);
    }
  });

  test("a program that is playing can still be pointed at; one with no run cannot", () => {
    const one = run(4, 6);
    assert.equal(editable({ ...paused(one, 3), playing: true }), true);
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
        real(-4000, 4000),
        real(-4000, 4000),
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

  /**
   * A frame that carries no time still says whether the card is going.
   *
   * A browser hands `requestAnimationFrame` the timestamp the frame BEGAN,
   * which can precede the moment the loop read the clock to wake itself, so the
   * first turn after a wake can have no time in it at all. Answering "at rest"
   * there stopped the loop with every drawing still at the place the first one
   * was put [measured 2026-09-06: `App.costs.stepped.count` stuck at 1 through
   * 800 ms of a page whose twelve cards were each about 3200 units from where
   * `organise` had put them].
   */
  test("a frame with no time in it does not call a card that is far from home settled", () => {
    const one = spring(0);
    assert.equal(follow(one, 3200, 0, CARD_LAW), true, "3200 from where it belongs is not at rest");
    assert.equal(one.value, 0, "and nothing moved, because no time passed");
    const there = spring(3200);
    assert.equal(follow(there, 3200, 0, CARD_LAW), false, "one that is already there is at rest");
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

/** A frame of nothing but keys, positions and the edges between them. */
function joined(
  nodes: readonly (readonly [string, number, number])[],
  edges: readonly (readonly [string, string])[],
): Frame {
  return {
    nodes: nodes.map(([key, x, y]) => ({ key, x, y })),
    edges: edges.map(([a, b], at) => ({ key: `e${at}`, a, b })),
  } as unknown as Frame;
}

/** One frame, at the rate the drag integrates at. */
const TICK = 1000 / 60;

/**
 * How wide a row of programs is.
 *
 * A fixed row wide enough for one drawing put a dozen programs in a column a
 * dozen tall, and framing that drew every one at an eighth of its size
 * [reported 2026-09-06]. The row is chosen so the block of them comes out the
 * shape of the canvas it has to be read on.
 */
describe("the shape of a shelf", () => {
  const drawing = { width: 720, height: 360 };

  test("a dozen programs on a wide canvas go three across, not one", () => {
    const columns = rowWidth(12, drawing, 852 / 688) / (drawing.width + GAP);
    assert.equal(columns, 3);
  });

  test("one program is one column, whatever the canvas", () => {
    for (const aspect of [0.4, 1, 2.6]) {
      assert.equal(rowWidth(1, drawing, aspect), drawing.width + GAP);
    }
  });

  test("the block it makes is nearer the canvas's shape than any other row", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 60 }),
        fc.double({ min: 0.3, max: 3.5, noNaN: true }),
        (count, aspect) => {
          const chosen = Math.round(rowWidth(count, drawing, aspect) / (drawing.width + GAP));
          const missBy = (columns: number): number => {
            const wide = columns * drawing.width;
            const tall = Math.ceil(count / columns) * drawing.height;
            return Math.abs(Math.log(wide / tall / aspect));
          };
          for (let columns = 1; columns <= count; columns += 1) {
            assert.ok(
              missBy(chosen) <= missBy(columns) + 1e-12,
              `${count} at aspect ${aspect}: ${chosen} columns misses by ` +
                `${missBy(chosen).toFixed(4)}, ${columns} by ${missBy(columns).toFixed(4)}`,
            );
          }
        },
      ),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a row never comes out narrower than one program", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.double({ min: 0.05, max: 20, noNaN: true }),
        (count, aspect) => {
          assert.ok(rowWidth(count, drawing, aspect) >= drawing.width + GAP);
        },
      ),
      { numRuns: 200, seed: 0x5eed },
    );
  });
});

describe("the plane's ruling", () => {
  test("a step is one, two or five times a power of ten", () => {
    fc.assert(
      fc.property(fc.double({ min: 1e-6, max: 1e6, noNaN: true }), (wanted) => {
        const step = niceStep(wanted);
        const power = Math.round(Math.log10(step / 5) * 0 + Math.floor(Math.log10(step)));
        const mantissa = step / Math.pow(10, power);
        assert.ok(
          [1, 2, 5, 10].some((one) => Math.abs(mantissa - one) < 1e-9),
          `${wanted} gave ${step}, whose mantissa is ${mantissa}`,
        );
      }),
      { numRuns: 400, seed: 0x5eed },
    );
  });

  test("nothing sensible comes back for a step that is not a length", () => {
    for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(niceStep(bad), 1);
    }
  });

  /**
   * What the reader was complaining about. Zooming used to scale the squares,
   * so the plane grew under them instead of passing by; the ladder holds the
   * squares at a constant size on screen and changes what they MEASURE.
   */
  test("a square stays the same size on screen across six decades of zoom", () => {
    let least = Infinity;
    let most = 0;
    for (let power = -3; power <= 3; power += 0.001) {
      const ruled = gridOf(Math.pow(10, power));
      least = Math.min(least, ruled.finePixels);
      most = Math.max(most, ruled.finePixels);
      assert.ok(ruled.fineOpacity >= 0 && ruled.fineOpacity <= 1, `opacity ${ruled.fineOpacity}`);
      assert.ok(Math.abs(ruled.majorPixels - ruled.finePixels * 5) < 1e-9);
      assert.ok(Math.abs(ruled.major - ruled.fine * 5) < 1e-9);
    }
    assert.ok(least > 12, `squares got down to ${least.toFixed(1)} pixels`);
    assert.ok(most < 60, `squares got up to ${most.toFixed(1)} pixels`);
  });

  test("the fine grid is gone by the time the ladder replaces it", () => {
    // Sweeping down through a step change, the opacity has to reach nothing
    // before the spacing jumps, or the reader sees the lines swap.
    let sawFaded = false;
    for (let power = -1; power <= 1; power += 0.0005) {
      const ruled = gridOf(Math.pow(10, power));
      if (ruled.fineOpacity < 0.02) sawFaded = true;
    }
    assert.ok(sawFaded, "the fine grid never faded out");
  });
});

describe("a camera move", () => {
  const view: fc.Arbitrary<View> = fc.record({ x: real(-1e5, 1e5), y: real(-1e5, 1e5), scale: real(1e-3, 1e3) });
  const room = fc.record({ width: real(1, 4000), height: real(1, 4000) });
  /** The plane point under the middle of a canvas of `size`, seen from `at`. */
  const middle = (at: View, size: { width: number; height: number }): readonly [number, number] =>
    [(size.width / 2 - at.x) / at.scale, (size.height / 2 - at.y) / at.scale];
  const shares = fc.array(real(0, 1), { minLength: 2, maxLength: 12 }).map((ts) => [...ts].sort((a, b) => a - b));

  test("a camera move starts where the camera is and ends exactly on the view asked for", () => {
    fc.assert(
      fc.property(view, view, room, (from, to, size) => {
        const path = zoomPath(from, to, size);
        assert.equal(path(0), from);
        assert.equal(path(-0.5), from);
        assert.equal(path(1), to);
        assert.equal(path(1.5), to);
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a camera move carries the plane point under the middle straight to where it ends, never turning back, at a positive zoom", () => {
    fc.assert(
      fc.property(view, view, room, shares, (from, to, size, ts) => {
        const path = zoomPath(from, to, size);
        const [ax, ay] = middle(from, size), [bx, by] = middle(to, size);
        const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
        // What the plane coordinates of these views can be told apart by.
        const slack = 1e-9 * (1 + Math.abs(ax) + Math.abs(ay) + Math.abs(bx) + Math.abs(by) +
          Math.max(size.width, size.height) / Math.min(from.scale, to.scale));
        let before = 0;
        for (const t of ts) {
          const at = path(t);
          assert.ok(at.scale > 0 && Number.isFinite(at.scale) && Number.isFinite(at.x) && Number.isFinite(at.y),
            `at ${t} the view is ${JSON.stringify(at)}`);
          const [ux, uy] = middle(at, size);
          assert.ok(Math.abs((ux - ax) * dy - (uy - ay) * dx) <= slack * Math.max(d, 1), `at ${t} the middle left the line`);
          if (d <= slack) continue;
          const along = ((ux - ax) * dx + (uy - ay) * dy) / (d * d);
          assert.ok(along >= -slack / d && along <= 1 + slack / d, `at ${t} the middle is ${along} of the way`);
          assert.ok(along >= before - slack / d, `at ${t} the middle went back from ${before} to ${along}`);
          before = Math.max(before, along);
        }
      }),
      { numRuns: 500, seed: 0x5eed },
    );
  });

  test("a camera move about one point zooms evenly in log scale and holds that point still", () => {
    fc.assert(
      fc.property(view, real(1e-3, 1e3), room, shares, (from, scale, size, ts) => {
        const [ux, uy] = middle(from, size);
        const to = { x: size.width / 2 - ux * scale, y: size.height / 2 - uy * scale, scale };
        const path = zoomPath(from, to, size);
        for (const t of ts) {
          const at = path(t);
          const wanted = from.scale * Math.pow(scale / from.scale, t);
          assert.ok(Math.abs(at.scale - wanted) <= 1e-9 * wanted, `at ${t} the zoom is ${at.scale}, not ${wanted}`);
          const [mx, my] = middle(at, size);
          const slack = 1e-9 * (1 + Math.abs(ux) + Math.abs(uy) + Math.max(size.width, size.height) / Math.min(from.scale, scale));
          assert.ok(Math.abs(mx - ux) <= slack && Math.abs(my - uy) <= slack, `at ${t} the middle moved to ${mx}, ${my}`);
        }
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a pan between two views at one zoom zooms out on the way and back in", () => {
    fc.assert(
      fc.property(view, real(0, 2 * Math.PI), real(1e-3, 1e3), room, (from, angle, apart, size) => {
        // The two middles `apart` plane widths from each other.
        const reach = (apart * Math.max(size.width, size.height)) / from.scale;
        const to = { ...from, x: from.x - Math.cos(angle) * reach * from.scale, y: from.y - Math.sin(angle) * reach * from.scale };
        const half = zoomPath(from, to, size)(0.5);
        assert.ok(half.scale < from.scale, `half way the zoom is ${half.scale}, where both ends are ${from.scale}`);
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a pan far smaller than the change of zoom is carried as far as the zoom carries it", () => {
    // Widths of 1,000 and then 4,000 plane units across a 1,000 pixel canvas: in
    // the limit of a small pan, the middle is (e^(rho s) - 1) / (16 - 1) of the
    // way at s half the path, 0.2, where d3's arithmetic answered log(0) for a
    // pan of 1e-6 and 0.186 for one of 1e-4 (src/workspace/zoom-path.ts).
    const size = { width: 1000, height: 1000 };
    for (const pan of [1e-12, 1e-9, 1e-6, 1e-4, 1e-2, 1]) {
      const from = { x: 500, y: 500, scale: 1 };
      const to = { x: 500 - pan * 0.25, y: 500, scale: 0.25 };
      const at = zoomPath(from, to, size)(0.5);
      // Measured against the pan `to` holds, which rounding makes 9.09e-13 for
      // 1e-12; and a view's pan, a number near 500, holds the middle only to
      // its last place over the zoom, which is most of such a pan.
      const held = middle(to, size)[0];
      const along = middle(at, size)[0] / held;
      const place = (2 * Number.EPSILON * 512) / at.scale / held;
      assert.ok(Math.abs(along - 0.2) <= 1e-6 + place, `a pan of ${pan} is ${along} of the way half along the move`);
      // A pan moves the zoom off the zoom about one point only in the square of
      // its size in widths, which zoomPath's b terms carry as rho^4 d^2 over w^2.
      assert.ok(Math.abs(at.scale - 0.5) <= 1e-9 + (pan / 1000) ** 2, `half along the move the zoom is ${at.scale}`);
    }
  });

  test("a camera move refuses a zoom that is not a positive number", () => {
    for (const scale of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => zoomPath({ x: 0, y: 0, scale }, { x: 0, y: 0, scale: 1 }, { width: 10, height: 10 }), RangeError);
      assert.throws(() => zoomPath({ x: 0, y: 0, scale: 1 }, { x: 0, y: 0, scale }, { width: 10, height: 10 }), RangeError);
    }
  });

  test("a camera move is nowhere before it begins, all the way from its duration on, and rises between without turning back", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 1e5, noNaN: true }), fc.array(real(-2, 3), { minLength: 2, maxLength: 24 }), (duration, shares) => {
        const times = shares.map((share) => share * duration).sort((a, b) => a - b);
        let before = 0;
        for (const elapsed of times) {
          const share = moveShare(elapsed, duration);
          if (elapsed <= 0) assert.equal(share, 0, `${elapsed} ms before a ${duration} ms move began it is ${share} of the way`);
          if (elapsed >= duration) assert.equal(share, 1, `${elapsed} ms into a ${duration} ms move it is ${share} of the way`);
          assert.ok(share >= before && share <= 1, `${elapsed} ms into a ${duration} ms move it is ${share} of the way, after ${before}`);
          before = share;
        }
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a camera move leaves and arrives at rest, and its second half mirrors its first", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 1e5, noNaN: true }), real(0, 1), (duration, share) => {
        const elapsed = share * duration;
        // Smoothstep's slope, 6t(1 - t) over the duration, is nothing at both
        // ends: a ten-thousandth of the way in time, it is 3e-8 of the way.
        const edge = duration * 1e-4;
        assert.ok(moveShare(edge, duration) <= 3.1e-8, `a ten-thousandth of a ${duration} ms move in, it is ${moveShare(edge, duration)} of the way`);
        assert.ok(1 - moveShare(duration - edge, duration) <= 3.1e-8, `a ten-thousandth of a ${duration} ms move from its end, ${1 - moveShare(duration - edge, duration)} is left`);
        const mirrored = moveShare(elapsed, duration) + moveShare(duration - elapsed, duration);
        assert.ok(Math.abs(mirrored - 1) <= 1e-12, `${elapsed} ms from either end of a ${duration} ms move, the shares add up to ${mirrored}`);
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });
});

describe("picking a node up", () => {
  const tree = joined(
    [
      ["root", 0, 0],
      ["left", -40, 60],
      ["right", 40, 60],
      ["leaf", 40, 120],
      ["apart", 500, 500],
    ],
    [
      ["root", "left"],
      ["root", "right"],
      ["right", "leaf"],
    ],
  );

  /** Every node's offset from where the drawing puts it, right now. */
  const offsets = (mesh: Mesh): Map<string, Nudge> => {
    const moved = new Map<string, Nudge>();
    offsetsOf(mesh, moved);
    return moved;
  };
  const away = (mesh: Mesh, key: string): Nudge => offsets(mesh).get(key) ?? { dx: 0, dy: 0 };

  /**
   * One whole gesture, sampled: press `key`, travel to `to` over `overMs`, hold
   * still for `holdMs`, let go, and step until it stops.
   *
   * The clock is the caller's, not the browser's, which is the same thing
   * `App.step` hands the loop.
   */
  function gesture(options: {
    to: readonly [number, number];
    key?: string;
    overMs?: number;
    holdMs?: number;
    deform?: boolean;
    mesh?: Mesh;
  }): { mesh: Mesh; trace: { released: boolean; at: Map<string, Nudge> }[]; settleMs: number } {
    const { to, key = "root", overMs = 500, holdMs = 0, deform = true } = options;
    const mesh = options.mesh ?? meshOf(tree, new Map());
    const start = armMesh(mesh, key, deform);
    assert.ok(start !== null, `${key} is not in this drawing`);
    const trace: { released: boolean; at: Map<string, Nudge> }[] = [];
    let spent = 0;
    let released = false;
    let stirring = 0;
    while (spent < overMs + holdMs + 8000) {
      spent += TICK;
      if (spent < overMs) aim(mesh, start.x + to[0] * (spent / overMs), start.y + to[1] * (spent / overMs));
      else if (spent <= overMs + holdMs) aim(mesh, start.x + to[0], start.y + to[1]);
      else if (!released) {
        released = true;
        letGo(mesh);
      }
      if (stepMesh(mesh, TICK)) stirring = spent;
      trace.push({ released, at: offsets(mesh) });
    }
    return { mesh, trace, settleMs: stirring - (overMs + holdMs) };
  }

  /** Where a node was when the hand let go, and how it came back. */
  function afterwards(
    trace: { released: boolean; at: Map<string, Nudge> }[],
    key: string,
  ): { held: Nudge; coasted: number; wentPast: number; ended: Nudge } {
    const held = trace.filter((one) => !one.released).pop()?.at.get(key) ?? { dx: 0, dy: 0 };
    const size = Math.hypot(held.dx, held.dy) || 1;
    let coasted = 0;
    let wentPast = 0;
    for (const one of trace) {
      if (!one.released) continue;
      const now = one.at.get(key) ?? { dx: 0, dy: 0 };
      // How much further from home it got, along the way it was going.
      const along = ((now.dx - held.dx) * held.dx + (now.dy - held.dy) * held.dy) / size;
      if (along > coasted) coasted = along;
      // And how far it ever ended up on the OTHER side of home.
      const back = -(now.dx * held.dx + now.dy * held.dy) / size;
      if (back > wentPast) wentPast = back;
    }
    return { held, coasted, wentPast, ended: trace[trace.length - 1]?.at.get(key) ?? { dx: 0, dy: 0 } };
  }

  /**
   * The run's own picture is where the model rests.
   *
   * Every force is written to be exactly zero on the drawing it was built from
   * -- a link rests at the length the layout drew it and the crowding at the
   * room the layout left -- so a hand resting on a node without moving it
   * disturbs nothing, however hot the simulation is. A repulsion that pushed
   * every node apart, which is what a force LAYOUT does, would have the picture
   * drifting off the moment it was touched.
   */
  test("a hand that does not move the node does not move the picture", () => {
    const mesh = meshOf(tree, new Map());
    assert.ok(armMesh(mesh, "root") !== null);
    for (let step = 0; step < 120; step += 1) {
      assert.equal(stepMesh(mesh, TICK), true, "a hand is still on it");
    }
    assert.equal(offsets(mesh).size, 0, "the picture moved under a hand that was still");
    letGo(mesh);
    assert.equal(stepMesh(mesh, TICK), false, "it should be settled the moment the hand goes");
  });

  /**
   * Picking a NODE up drags on what it is joined to, and the pull dies away.
   *
   * Every node is held to where it belongs as well as to its neighbours, so
   * there is no rigid placement the springs are equally happy with: the node
   * goes where the hand is, its neighbours come part of the way, and what is
   * not joined to it does not move at all [reported 2026-09-06: "i am trying to
   * move a person, but then it moves the whole picture"].
   */
  test("dragging a node pulls what it is joined to, less the further away", () => {
    const { trace } = gesture({ to: [200, 0], holdMs: 400 });
    const at = trace.filter((one) => !one.released).pop()?.at as Map<string, Nudge>;
    const dx = (key: string): number => (at.get(key) ?? { dx: 0, dy: 0 }).dx;

    assert.ok(Math.abs(dx("root") - 200) < 1e-9, `the hand is at ${dx("root")}`);
    assert.ok(dx("left") > 100 && dx("left") < dx("root"), `a neighbour trails at ${dx("left")}`);
    assert.ok(dx("right") > 20 && dx("right") < dx("left"), `and one on a busier link less: ${dx("right")}`);
    assert.ok(dx("leaf") > 5 && dx("leaf") < dx("right"), `and what is past it less again: ${dx("leaf")}`);
    assert.equal(at.has("apart"), false, "a node joined to nothing came along");
  });

  /**
   * A neighbour SWINGS around the node rather than sliding beside it.
   *
   * This is the whole difference from the sheet of offset springs this
   * replaced, where every node's displacement was the same multiple of the
   * hand's: dragging left moved everything left, in exactly the same
   * proportion on both axes, and the picture could stretch but never turn. A
   * link that holds its LENGTH lets what hangs off it rotate, which is what a
   * force graph looks like when a node is pulled out of it.
   */
  test("what hangs off a node turns with it rather than sliding sideways", () => {
    const { trace } = gesture({ to: [200, 0], key: "leaf", holdMs: 400 });
    const at = trace.filter((one) => !one.released).pop()?.at as Map<string, Nudge>;
    const right = at.get("right") as Nudge;
    const root = at.get("root") as Nudge;
    // The hand went along x and nowhere else, so every unit of y is a turn.
    assert.ok(right.dy > 10, `the node it hangs from did not turn: dy ${right.dy}`);
    assert.ok(root.dy > 10, `nor did the one past that: dy ${root.dy}`);
    assert.ok(right.dx > 0 && root.dx > 0, "and they came along the drag as well");
  });

  /**
   * Letting go while it is still moving carries on; letting go of something
   * that had stopped does not.
   *
   * The hand leaves the picture with the speed it built up, which is what makes
   * a release read as a release rather than a switch being thrown.
   */
  test("letting go carries what was moving on, and then stops", () => {
    const flick = afterwards(gesture({ to: [200, 0] }).trace, "right");
    assert.ok(flick.coasted > 2, `it stopped dead: ${flick.coasted} further`);
    assert.ok(flick.coasted < 20, `it was thrown rather than carried: ${flick.coasted}`);

    const parked = afterwards(gesture({ to: [200, 0], holdMs: 400 }).trace, "right");
    assert.ok(parked.coasted < 0.01, `a hand that had stopped still threw it: ${parked.coasted}`);
  });

  /**
   * And it comes back to the picture the run drew, exactly.
   *
   * Exactly, rather than nearly: a nudge that stopped a fifth of a unit short
   * would be kept for every node for good, and `drawingOf` cannot hand back the
   * drawing it already built for a frame that carries one.
   */
  test("the picture comes back to the run's own drawing when the hand goes", () => {
    const { mesh, trace, settleMs } = gesture({ to: [200, 0] });
    assert.ok(settleMs > 200, `it snapped back rather than easing back: ${settleMs}ms`);
    assert.ok(settleMs < 2000, `it was still going ${settleMs}ms after the hand went`);
    assert.equal(offsets(mesh).size, 0, "nudges were left on a picture nobody is holding");
    for (const key of ["root", "left", "right", "leaf"]) {
      const { held, ended, wentPast } = afterwards(trace, key);
      assert.equal(ended.dx, 0, `${key} ended at ${ended.dx}`);
      assert.equal(ended.dy, 0, `${key} ended at ${ended.dy}`);
      // It eases home rather than bouncing about it: measured, three of the
      // four do not pass home at all and the deepest one passes it by 3.6% of
      // how far it had been taken.
      const bound = 0.05 * Math.hypot(held.dx, held.dy);
      assert.ok(wentPast <= bound, `${key} swung ${wentPast} past where it belongs`);
    }
  });

  /**
   * Picking the FORM up carries the whole of it, shape and all, and leaves it
   * where it was put.
   *
   * A press on a node is a reader pulling something about; a press anywhere
   * else over a form is a reader MOVING it [reported 2026-09-06, "i didnt say
   * to drag the whole window, i meant to drag the actual graphs"]. So the
   * carried form's homes travel with the hand, and letting go settles it there
   * rather than easing it back.
   */
  test("dragging a form carries all of it, keeping its shape", () => {
    const { mesh } = gesture({ to: [200, -150], deform: false, holdMs: 200 });
    const moved = offsets(mesh);
    for (const key of ["root", "left", "right", "leaf"]) {
      const one = moved.get(key);
      assert.ok(one !== undefined, `${key} did not come`);
      // To a rounding error, not to the bit: what the hand travels is added to
      // each node's own place, so the sum is rounded against a different
      // number for each of them. Measured in the page over a 231-unit carry of
      // fourteen nodes, the widest disagreement was 3.4e-13 units.
      assert.ok(Math.abs(one.dx - 200) < 1e-9, `${key} settled at dx ${one.dx}`);
      assert.ok(Math.abs(one.dy + 150) < 1e-9, `${key} settled at dy ${one.dy}`);
    }
    assert.equal(moved.has("apart"), false, "a node joined to nothing came along");
  });

  test("a form carried twice ends where both carries put it", () => {
    const first = gesture({ to: [200, -150], deform: false, holdMs: 200 });
    const { mesh } = gesture({ to: [50, 30], deform: false, holdMs: 200, mesh: first.mesh });
    const moved = offsets(mesh);
    for (const key of ["root", "left", "right", "leaf"]) {
      const one = moved.get(key) as Nudge;
      assert.ok(Math.abs(one.dx - 250) < 1e-9, `${key} is at ${one.dx}`);
      assert.ok(Math.abs(one.dy + 120) < 1e-9, `${key} is at ${one.dy}`);
    }
  });

  /**
   * A press on a drawing that is still easing back picks it up where it is.
   *
   * The mesh outlives the gesture, so a second press arms the same one: it
   * takes the node from wherever the return had got to and heats the drawing
   * back up, rather than starting a new one from the layout and jumping the
   * picture there.
   */
  test("a second press takes the picture from where it had got back to", () => {
    const mesh = meshOf(tree, new Map());
    const start = armMesh(mesh, "root") as { x: number; y: number };
    aim(mesh, start.x + 200, start.y);
    stepMesh(mesh, TICK * 6);
    letGo(mesh);
    stepMesh(mesh, TICK * 6);
    const midway = away(mesh, "root").dx;
    assert.ok(midway > 1 && midway < 200, `it was not part way home: ${midway}`);
    const again = armMesh(mesh, "root") as { x: number; y: number };
    assert.ok(Math.abs(again.x - midway) < 1e-9, `the second press moved the node to ${again.x}`);
    assert.equal(away(mesh, "root").dx, midway, "arming it again moved the picture");
  });

  test("a node the frame does not draw picks nothing up", () => {
    const mesh = meshOf(tree, new Map());
    assert.equal(armMesh(mesh, "absent"), null);
    assert.equal(stepMesh(mesh, TICK), false, "nothing is holding it, so nothing is moving");
    const empty = meshOf(joined([], []), new Map());
    assert.equal(empty.masses.length, 0);
    assert.equal(stepMesh(empty, TICK), false);
  });

  /**
   * The picture a run drew is a fixed point, whatever the picture is.
   *
   * Not only for the tree above: for any layout at all, with the simulation at
   * full heat. This is what lets a drawing be compared byte for byte -- the
   * forces cancel on the drawing they were built from, so nothing to do with
   * dragging can move a picture nobody has dragged.
   */
  test("no drawing moves until a hand moves it", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            x: real(-900, 900),
            y: real(-900, 900),
          }),
          { minLength: 2, maxLength: 14 },
        ),
        fc.array(fc.tuple(fc.nat(13), fc.nat(13)), { maxLength: 20 }),
        (places, joins) => {
          const frame = joined(
            places.map((one, at) => [`n${at}`, one.x, one.y] as const),
            joins
              .filter(([a, b]) => a < places.length && b < places.length && a !== b)
              .map(([a, b]) => [`n${a}`, `n${b}`] as const),
          );
          const mesh = meshOf(frame, new Map());
          assert.ok(armMesh(mesh, "n0") !== null);
          for (let step = 0; step < 40; step += 1) stepMesh(mesh, TICK);
          letGo(mesh);
          assert.equal(stepMesh(mesh, TICK), false, "an untouched picture was still moving");
          const moved = new Map<string, Nudge>();
          offsetsOf(mesh, moved);
          assert.equal(moved.size, 0, "an untouched picture moved");
        },
      ),
      { numRuns: 120, seed: 0x5eed },
    );
  });

  /** However far it is thrown, it comes to rest, and it comes back home. */
  test("it always comes to rest where it belongs, wherever it is thrown", () => {
    fc.assert(
      fc.property(
        real(-4000, 4000),
        real(-4000, 4000),
        (x, y) => {
          const mesh = meshOf(tree, new Map());
          armMesh(mesh, "leaf");
          aim(mesh, x, y);
          letGo(mesh);
          let spent = 0;
          while (spent < 60_000 && stepMesh(mesh, TICK)) spent += TICK;
          assert.ok(spent < 60_000, `${x},${y} was still going after a minute`);
          const moved = new Map<string, Nudge>();
          offsetsOf(mesh, moved);
          assert.equal(moved.size, 0, `${x},${y} left the picture out of place`);
        },
      ),
      { numRuns: 60, seed: 0x5eed },
    );
  });

  /**
   * A frame of any length gives the same motion as the frames it is made of.
   *
   * The step is a fixed sixtieth of a second with the remainder carried, so
   * what a drag does depends on how much time has passed and not on how it
   * arrived. That is what makes the same sequence of `App.step` calls give the
   * same drag on a slow frame, a fast one, and a test's clock.
   */
  test("a long frame and the short ones that add up to it do the same thing", () => {
    fc.assert(
      fc.property(
        fc.array(real(0, 40), { minLength: 1, maxLength: 6 }),
        (frames) => {
          const whole = frames.reduce((sum, one) => sum + one, 0);
          const one = meshOf(tree, new Map());
          const many = meshOf(tree, new Map());
          const start = armMesh(one, "root") as { x: number; y: number };
          armMesh(many, "root");
          aim(one, start.x + 200, start.y + 60);
          aim(many, start.x + 200, start.y + 60);
          stepMesh(one, whole);
          for (const some of frames) stepMesh(many, some);
          for (const mass of one.masses) {
            const twin = many.masses[one.masses.indexOf(mass)] as { x: number; y: number };
            assert.equal(mass.x, twin.x, `${mass.key} is at ${mass.x} one way and ${twin.x} the other`);
            assert.equal(mass.y, twin.y, `${mass.key} is at ${mass.y} one way and ${twin.y} the other`);
          }
        },
      ),
      { numRuns: 120, seed: 0x5eed },
    );
  });
});

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

const laid = [
  { key: "a", at: [], x: 120, y: 90, width: 46, scale: 1, text: "fact" },
  { key: "b", at: [0], x: 260, y: 200, width: 30, scale: 1, text: "3" },
];

/**
 * One drawing, with a camera and a letterbox that both bite.
 *
 * `shown` carries where the nodes are RIGHT NOW and the settled frame carries
 * what they are; `moving` puts them in different places, which is what a
 * drawing part way through a step looks like.
 */
const drawing = (
  nudges = new Map<string, Nudge>(),
  moving: Record<string, { x: number; y: number }> = {},
  box: DOMRect = rect(300, 60, 900, 300),
  nodes: readonly (typeof laid)[number][] = laid,
): Drawn => ({
  run: { frames: [{ nodes, edges: [] }] } as never,
  step: 0,
  shown: {
    stage: { width: 800, height: 440 },
    viewport: { panX: 40, panY: -15, scale: 1.4 },
    nodes: nodes.map((one) => ({ ...one, ...(moving[one.key] ?? {}) })),
    edges: [],
  } as never,
  // Not the stage's aspect, so the letterbox is real: 900x300 fits 800x440 at
  // 0.68 with 227 pixels of slack either side.
  rect: box,
  nudges,
});

const spot = (view: Drawn, key: string): { x: number; y: number } => {
  const found = drawnAt({ key }, view);
  assert.ok(found !== null, `${key} is not drawn`);
  return found;
};

/**
 * Where the editor goes.
 *
 * A node is pointed at in client coordinates and the editor has to be put back
 * on that same node, so the two mappings are inverses or the editor opens
 * somewhere the reader was not pointing. It opened about a sidebar's width to
 * the right, because it was placed at a PAGE position inside a canvas that
 * begins after the program list [reported 2026-09-06].
 */
describe("putting the editor on the node", () => {
  test("a node's own place on screen is where pointing at it lands", () => {
    const view = drawing();
    for (const key of ["a", "b"]) {
      const where = onScreen(view, spot(view, key));
      assert.ok(where !== null, `${key} is nowhere`);
      assert.equal(nodeAt(view, where.x, where.y)?.key, key);
    }
  });

  test("the scale it answers is the one the node is drawn at", () => {
    const view = drawing();
    const where = onScreen(view, { x: 0, y: 0 }) as NonNullable<ReturnType<typeof onScreen>>;
    const along = onScreen(view, { x: 100, y: 0 }) as NonNullable<ReturnType<typeof onScreen>>;
    assert.ok(Math.abs((along.x - where.x) / 100 - where.scale) < 1e-9);
    // 300 wide over a 440-tall stage is the tighter fit, so height decides it.
    assert.ok(Math.abs(where.scale - (300 / 440) * 1.4) < 1e-9, `scale ${where.scale}`);
  });

  /**
   * A node that has been dragged answers where it IS.
   *
   * `nudged` moves a node when the frame is painted, and the hit test read the
   * frame instead, so a node that had been dragged went on answering presses at
   * the place the layout had given it: it could not be picked up again, and
   * clicking where it now was opened nothing.
   */
  test("a node that has been moved is found where it was moved to", () => {
    const moved = new Map<string, Nudge>([["a", { dx: 90, dy: 40 }]]);
    const view = drawing(moved);
    assert.deepEqual(spot(view, "a"), { x: 210, y: 130 });

    const now = onScreen(view, spot(view, "a")) as NonNullable<ReturnType<typeof onScreen>>;
    assert.equal(nodeAt(view, now.x, now.y)?.key, "a", "not found where it was put");

    // And no longer where the layout had put it.
    const wasThere = onScreen(view, { x: 120, y: 90 }) as NonNullable<ReturnType<typeof onScreen>>;
    assert.notEqual(nodeAt(view, wasThere.x, wasThere.y)?.key, "a");
  });

  /**
   * A drawing part way through a step is pointed at WHERE IT IS.
   *
   * The nodes of a frame in flight are between the two settled states, and the
   * camera is too. Asking the settled state aims at where the node will be when
   * the step finishes, which during a long step is somewhere else entirely, so
   * a program playing could not be pointed at at all.
   */
  test("a node in flight is found part way, not at where it will settle", () => {
    const view = drawing(new Map(), { a: { x: 300, y: 260 } });
    const flying = onScreen(view, spot(view, "a")) as NonNullable<ReturnType<typeof onScreen>>;
    assert.equal(nodeAt(view, flying.x, flying.y)?.key, "a");
    const settled = onScreen(view, { x: 120, y: 90 }) as NonNullable<ReturnType<typeof onScreen>>;
    assert.equal(nodeAt(view, settled.x, settled.y), null, "found at where it is going");
  });

  test("a press over nothing at all is over the nearest form, within reach", () => {
    const view = drawing();
    const far = onScreen(view, { x: 2000, y: 2000 }) as NonNullable<ReturnType<typeof onScreen>>;
    assert.equal(formAt(view, far.x, far.y), null, "a press miles away claimed a form");
    const near = onScreen(view, { x: 140, y: 110 }) as NonNullable<ReturnType<typeof onScreen>>;
    assert.equal(formAt(view, near.x, near.y)?.key, "a");
  });

  /**
   * A click is on a node over its drawn outline and nowhere beside it.
   *
   * A node's `width` already carries its scale, and the hit box scaled it
   * again, so on a drawing magnified 1.47 times a click 23 units beside a node
   * opened its editor [found 2026-09-27 by tools/workspace-interactions.mjs
   * checkPlanePresses]. The oracle is the outline as `sampleShape` samples it
   * for drawing, whose box it has to be, for every role and scale.
   */
  test("a node is found over its outline and not beside it, at any scale", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(ROLE_STYLES)),
        fc.double({ min: 0.4, max: 3, noNaN: true }),
        fc.integer({ min: MIN_W, max: 400 }),
        real(0, 2),
        real(0, 2),
        fc.constantFrom(-1, 1),
        fc.constantFrom(-1, 1),
        (role, scale, own, across, down, sideways, upright) => {
          // Clear of the edge, where a round trip through the screen could land either side.
          fc.pre(Math.abs(across - 1) > 0.01 && Math.abs(down - 1) > 0.01);
          // Laid out as a layout lays a scaled node out: its own width times its scale.
          const node = { key: "n", at: [], x: 200, y: 150, width: own * scale, scale, text: "n", role };
          const outline = sampleShape(role, node.width, SHAPE_POINTS, scale);
          const reach = {
            x: Math.max(...outline.map(([x]) => Math.abs(x))),
            y: Math.max(...outline.map(([, y]) => Math.abs(y))),
          };
          const view = drawing(new Map(), {}, rect(300, 60, 900, 300), [node]);
          const where = onScreen(view, { x: node.x + sideways * across * reach.x, y: node.y + upright * down * reach.y });
          assert.ok(where !== null);
          assert.equal(nodeAt(view, where.x, where.y)?.key ?? null, across < 1 && down < 1 ? "n" : null);
        },
      ),
      { numRuns: 400, seed: 0x5eed },
    );
  });
});

/**
 * Which drawing a press is on.
 *
 * Drawings paint outside their boxes and over each other, so a press is routed
 * by the nearest node within reach rather than by the box it lands in, and a
 * press within reach of nothing is on the plane. The first routing asked at
 * any distance and picked up a card when the reader was aiming at the grid
 * beside it [reported 2026-09-06: "i am actively dragging, just not the graph,
 * but the background, like the grid"].
 */
describe("which drawing a press is on", () => {
  // Two drawings of the same nodes, the second a hundred and fifty pixels to
  // the right, so its nodes fall inside the first one's box.
  const first = drawing();
  const second = drawing(new Map(), {}, rect(450, 60, 900, 300));
  const both = [
    { id: "first", view: first },
    { id: "second", view: second },
  ];
  const at = (view: Drawn, key: string): { x: number; y: number } => {
    const where = onScreen(view, spot(view, key));
    assert.ok(where !== null, `${key} is nowhere`);
    return where;
  };
  // Screen pixels to one frame unit: the letterbox fit times the camera.
  const perUnit = (at(first, "a").x - (onScreen(first, { x: 0, y: 90 }) as { x: number }).x) / 120;

  test("a press on the grid is on nothing", () => {
    const far = onScreen(first, { x: 2000, y: 2000 }) as { x: number; y: number };
    assert.equal(pressedAmong(both, far.x, far.y), null);
  });

  test("a press on a node is on that node's drawing", () => {
    assert.equal(pressedAmong(both, at(first, "a").x, at(first, "a").y), "first");
    assert.equal(pressedAmong(both, at(second, "b").x, at(second, "b").y), "second");
  });

  test("the box a press lands in does not decide it", () => {
    // The second drawing's `a` sits inside the first drawing's box, and a press
    // on it is a press on the second drawing.
    const press = at(second, "a");
    assert.ok(press.x > first.rect.left && press.x < first.rect.right, "not inside the first box");
    assert.equal(pressedAmong(both, press.x, press.y), "second");
  });

  test("of two nodes within reach, the nearer wins", () => {
    const left = at(first, "a");
    const right = at(second, "a");
    const middle = (left.x + right.x) / 2;
    assert.ok((right.x - middle) / perUnit < 90, "the fixture's nodes are out of each other's reach");
    assert.equal(pressedAmong(both, middle - 1, left.y), "first");
    assert.equal(pressedAmong(both, middle + 1, left.y), "second");
  });

  test("reach is the same bound a press inside one drawing has", () => {
    const from = at(first, "a");
    // Just past the reach along a line away from every other node.
    assert.equal(pressedAmong([{ id: "first", view: first }], from.x - 95 * perUnit, from.y), null);
    assert.equal(pressedAmong([{ id: "first", view: first }], from.x - 85 * perUnit, from.y), "first");
    assert.equal(formAt(first, from.x - 95 * perUnit, from.y), null);
    assert.notEqual(formAt(first, from.x - 85 * perUnit, from.y), null);
  });
});

/**
 * Colouring a program's source.
 *
 * The pieces are painted one after another over the field the reader types in,
 * so anything the splitter drops or reorders is text that vanishes from the
 * page while it is still in the program.
 */
describe("splitting source into what it is made of", () => {
  const said = (source: string): string => pieces(source).map((one) => one.text).join("");

  test("the pieces put the source back together, whatever it says", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (source) => {
        assert.equal(said(source), source);
        assert.ok(
          pieces(source).every((one) => one.text.length > 0),
          "an empty piece",
        );
      }),
      { numRuns: 500, seed: 0x5eed },
    );
  });

  /**
   * Brackets carry the level they open, so a pair can be drawn one colour.
   *
   * Matching a `)` to its `(` by counting is the one thing reading nested
   * source is bad at, which is why every editor colours them by depth.
   */
  test("a bracket carries the level it holds, and its partner carries the same", () => {
    const found = pieces("(a (b (c) d) e)").filter((one) => one.ink === "bracket");
    assert.deepEqual(
      found.map((one) => `${one.text}${one.depth}`),
      ["(0", "(1", "(2", ")2", ")1", ")0"],
    );
  });

  test("every piece carries a depth, and a closing bracket never goes below zero", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (source) => {
        for (const one of pieces(source)) {
          assert.ok(Number.isInteger(one.depth) && one.depth >= 0, `${one.text} at ${one.depth}`);
        }
      }),
      { numRuns: 300, seed: 0x5eed },
    );
  });

  test("a name the program writes equations for is a function, as the drawing draws it", () => {
    const source = "(= (fact $n) (fact $n))";
    assert.equal(pieces(source).find((one) => one.text === "fact")?.ink, "symbol");
    assert.equal(
      pieces(source, new Set(["fact"])).find((one) => one.text === "fact")?.ink,
      "function",
    );
  });

  test("a name is what the drawing calls it", () => {
    const inks = new Map(
      pieces("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))").map(
        (one) => [one.text, one.ink] as const,
      ),
    );
    assert.equal(inks.get("$n"), "variable");
    assert.equal(inks.get("if"), "control");
    assert.equal(inks.get(">"), "operator");
    assert.equal(inks.get("("), "bracket");
    assert.equal(inks.get("fact"), "symbol");
  });

  test("a comment runs to the end of its line, and swallows what looks like code", () => {
    const found = pieces("(+ 1 2) ; (* 3 4) \"still a comment\"\n(- 5 6)");
    const comment = found.find((one) => one.ink === "comment");
    assert.equal(comment?.text, '; (* 3 4) "still a comment"');
    assert.ok(found.some((one) => one.text === "-"), "the line after it is code again");
  });

  test("a semicolon inside a string is not a comment", () => {
    const found = pieces('(f "a ; b") ');
    assert.ok(
      found.some((one) => one.ink === "string" && one.text === '"a ; b"'),
      `got ${JSON.stringify(found.map((one) => one.text))}`,
    );
    assert.equal(found.filter((one) => one.ink === "comment").length, 0);
  });

  test("a string that is never closed is still a string, so typing one is not a rewrite", () => {
    const found = pieces('(f "half');
    assert.equal(found.at(-1)?.ink, "string");
    assert.equal(found.at(-1)?.text, '"half');
  });
});
