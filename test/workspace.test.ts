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
import { pieces } from "../src/workspace/syntax.js";
import { drawnAt, formAt, nodeAt, onScreen, pressedAmong, type Drawn } from "../src/workspace/edit.js";
import { component, aim, meshOf, offsetsOf, stepMesh } from "../src/workspace/mesh.js";
import type { Frame } from "../src/frames.js";
import type { Nudge } from "../src/workspace/nudge.js";
import { GAP, apart, organised, rowWidth, type Boxed } from "../src/workspace/pack.js";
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

/** Step until nothing is moving, and answer how long that took. */
function settle(mesh: ReturnType<typeof meshOf>, limitMs = 30_000): number {
  let spent = 0;
  while (spent < limitMs && stepMesh(mesh, 16)) spent += 16;
  return spent;
}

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
): Drawn => ({
  run: { frames: [{ nodes: laid, edges: [] }] } as never,
  step: 0,
  shown: {
    stage: { width: 800, height: 440 },
    viewport: { panX: 40, panY: -15, scale: 1.4 },
    nodes: laid.map((one) => ({ ...one, ...(moving[one.key] ?? {}) })),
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
