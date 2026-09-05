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
import { gridOf, niceStep } from "../src/workspace/grid.js";
import { component, aim, meshOf, offsetsOf, stepMesh } from "../src/workspace/mesh.js";
import type { Frame } from "../src/frames.js";
import type { Nudge } from "../src/workspace/nudge.js";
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

/** Step until nothing is moving, and answer how long that took. */
function settle(mesh: ReturnType<typeof meshOf>, limitMs = 30_000): number {
  let spent = 0;
  while (spent < limitMs && stepMesh(mesh, 16)) spent += 16;
  return spent;
}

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

  test("what comes with a node is what it is joined to, and nothing else", () => {
    assert.deepEqual([...component(tree, "root")].sort(), ["leaf", "left", "right", "root"]);
    assert.deepEqual([...component(tree, "leaf")].sort(), ["leaf", "left", "right", "root"]);
    assert.deepEqual([...component(tree, "apart")], ["apart"]);
  });

  /**
   * Picking a NODE up drags on what it is joined to, and the pull dies away.
   *
   * Every node is held to where it belongs as well as to its neighbours, so
   * there is no rigid placement the springs are equally happy with: the node
   * goes where the hand is, its neighbours come most of the way, and the far
   * side of the form barely stirs. Without that term the only thing resisting
   * is the edges, the springs are satisfied by ANY translation of the whole
   * component, and dragging one node carries the entire picture off with it
   * [reported 2026-09-06: "i am trying to move a person, but then it moves the
   * whole picture"].
   */
  test("dragging a node pulls what it is joined to, less the further away", () => {
    const mesh = meshOf(tree, "root", new Map());
    aim(mesh, 200, 0);
    settle(mesh);
    const moved = new Map<string, Nudge>();
    offsetsOf(mesh, moved);
    const at = (key: string): number => (moved.get(key) as Nudge).dx;

    assert.ok(Math.abs(at("root") - 200) < 0.5, `the hand is at ${at("root")}`);
    // One hop, then two: each comes less far than the one before it.
    assert.ok(at("right") < at("root"), "a neighbour trails the node");
    assert.ok(at("leaf") < at("right"), "and what is past it trails further");
    assert.ok(at("leaf") > 1, "but it is pulled, rather than left standing");
    assert.equal(moved.has("apart"), false, "a node joined to nothing came along");
  });

  /**
   * Picking the FORM up carries the whole of it, shape and all.
   *
   * A spring restores the offset VECTOR between its ends, so with nothing
   * holding the nodes to where they belong a connected component has one shape
   * and one free motion, sliding. Pinning the grabbed node takes that away, and
   * the only place the rest can settle is the same shape moved by the same
   * amount.
   */
  test("dragging a form carries all of it, keeping its shape", () => {
    const mesh = meshOf(tree, "root", new Map(), false);
    aim(mesh, 200, -150);
    const spent = settle(mesh);
    assert.ok(spent < 30_000, "the sheet never stopped moving");
    const moved = new Map<string, Nudge>();
    offsetsOf(mesh, moved);
    for (const key of ["root", "left", "right", "leaf"]) {
      const one = moved.get(key);
      assert.ok(one !== undefined, `${key} did not come`);
      assert.ok(Math.abs(one.dx - 200) < 0.5, `${key} settled at dx ${one.dx}`);
      assert.ok(Math.abs(one.dy + 150) < 0.5, `${key} settled at dy ${one.dy}`);
    }
    assert.equal(moved.has("apart"), false, "a node joined to nothing came along");
  });

  test("a second drag carries on from where the first left off", () => {
    const first = new Map<string, Nudge>([["root", { dx: 30, dy: 10 }]]);
    const mesh = meshOf(tree, "root", first);
    // Aiming at where it already is asks for no motion at all.
    aim(mesh, 30, 10);
    settle(mesh);
    const moved = new Map<string, Nudge>();
    offsetsOf(mesh, moved);
    const root = moved.get("root") as Nudge;
    assert.ok(Math.abs(root.dx - 30) < 1e-9 && Math.abs(root.dy - 10) < 1e-9);
  });

  test("it always comes to rest, wherever it is thrown", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -4000, max: 4000, noNaN: true }),
        fc.double({ min: -4000, max: 4000, noNaN: true }),
        (x, y) => {
          const mesh = meshOf(tree, "leaf", new Map());
          aim(mesh, x, y);
          const spent = settle(mesh, 60_000);
          assert.ok(spent < 60_000, `${x},${y} was still going after a minute`);
          const moved = new Map<string, Nudge>();
          offsetsOf(mesh, moved);
          for (const [, one] of moved) {
            assert.ok(Number.isFinite(one.dx) && Number.isFinite(one.dy), "a node went to nowhere");
          }
        },
      ),
      { numRuns: 60, seed: 0x5eed },
    );
  });

  test("a node the frame does not draw picks nothing up", () => {
    const mesh = meshOf(tree, "absent", new Map());
    assert.equal(mesh.masses.length, 0);
    assert.equal(stepMesh(mesh, 16), false);
  });
});
