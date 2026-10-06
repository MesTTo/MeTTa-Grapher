/**
 * Purpose: hold every line drawn between two outlines to the borders of those
 *   outlines, in the geometry and in every drawing of the catalog, and the
 *   yellow a binding lights to lie over the value it carries; and every
 *   sampled outline, and every blend of two a morph draws, to the order of
 *   angle `rim` searches its samples in.
 * Assumes: nothing of src/shapes.ts's own geometry: whether a point is inside
 *   an outline and how far it is from its border are measured here, by the
 *   even-odd rule and the nearest side, so a fault the clipping shares with
 *   its ray test cannot pass for correct [source 2026-09-28T13:23:14+10:00:
 *   `inside` and `toBorder` here import nothing from src/shapes.ts].
 * Owns resources: `settledSource` disposes each program's engine; the catalog
 *   checks retain only the lesson currently being checked.
 * [source 2026-09-29T12:09:09+10:00: test/programs.ts settledSource finally
 *   and the per-lesson context.test below]
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Element } from "@xmldom/xmldom";
import fc from "fast-check";
import { makePrimitive } from "../src/blocks.js";
import { ROLE_STYLES } from "../src/color.js";
import type { DrawnFrame, Frame, FrameNode } from "../src/frames.js";
import { graphFrameSvg, interpolate, prepareFrame } from "../src/frames.js";
import { CHAR_W, MAX_TEXT, MIN_W, PAD_X } from "../src/layout.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import {
  SHAPE_POINTS,
  boxSilhouette,
  clipLine,
  clipQuadratic,
  sampleShape,
  silhouettePoints,
  silhouettePolygon,
  type Outlined,
  type Point,
} from "../src/shapes.js";
import { substitutionLayers, type SubstitutionPlacement } from "../src/substitution.js";
import { CATALOG, README_GIFS } from "../src/workspace/catalog.js";
import type { Run } from "../src/workspace/model.js";
import { animationOf, frameAt, runOf } from "../src/workspace/run.js";
import { real, unit } from "./arbitraries.js";
import { settledSource } from "./programs.js";
import { painted } from "./svg-ink.js";

/** The distance from a point to the nearest side of a polygon. Time: O(n) in its points. */
function toBorder(polygon: readonly Point[], [x, y]: Point): number {
  let nearest = Infinity;
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, y1] = polygon[index] as Point;
    const [x2, y2] = polygon[(index + 1) % polygon.length] as Point;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = dx * dx + dy * dy;
    const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));
    nearest = Math.min(nearest, Math.hypot(x - (x1 + along * dx), y - (y1 + along * dy)));
  }
  return nearest;
}

/**
 * Whether an element is yellow a binding lights: a hole's `:lit` copy, drawn
 * round the hole a value lands in (src/animation.ts), or a ring its drawing
 * outlines at either end. A firing equation's `:firing` coat is the space's
 * own light, under whatever travels over it, and is not one.
 */
function bindingLight(element: Element): boolean {
  const ink = element.getAttribute("data-ink");
  if (ink !== null && String((JSON.parse(ink) as unknown[])[2]).endsWith(":lit")) return true;
  for (let up = element.parentNode; up !== null && up.nodeType === 1; up = up.parentNode) {
    const name = (up as Element).getAttribute("class");
    if (name === "mg-sub-source-outline" || name === "mg-sub-target-outline") return true;
  }
  return false;
}

/**
 * Whether a point is inside a polygon, counting crossings of a ray to its
 * right, as the even-odd rule fills it. Time: O(n) in its points.
 */
function inside(polygon: readonly Point[], [x, y]: Point): boolean {
  let crossings = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, y1] = polygon[index] as Point;
    const [x2, y2] = polygon[(index + 1) % polygon.length] as Point;
    if (y1 > y === y2 > y) continue;
    if (x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) crossings += 1;
  }
  return crossings % 2 === 1;
}

const bounds = new WeakMap<readonly Point[], readonly [number, number, number, number]>();

/**
 * A necessary condition for being within `slack` of a polygon. Each segment
 * lies in its vertices' coordinate bounds. The exact independent polygon test
 * still decides candidates. Time: O(P) once per polygon, O(1) per later query;
 * P = polygon vertices. The weak cache does not retain a finished lesson.
 */
function nearBounds(polygon: readonly Point[], [x, y]: Point, slack = 0): boolean {
  let box = bounds.get(polygon);
  if (box === undefined) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [px, py] of polygon) {
      left = Math.min(left, px); top = Math.min(top, py);
      right = Math.max(right, px); bottom = Math.max(bottom, py);
    }
    box = [left, top, right, bottom];
    bounds.set(polygon, box);
  }
  return Math.max(box[0] - x, x - box[2], box[1] - y, y - box[3]) <= slack;
}

/** Whether a point lies inside an outline by more than `slack`, rather than on its border or outside it. */
function deepInside(outlined: Outlined, [x, y]: Point, slack: number): boolean {
  const relative: Point = [x - outlined.x, y - outlined.y];
  return nearBounds(outlined.points, relative) && inside(outlined.points, relative) && toBorder(outlined.points, relative) > slack;
}

/**
 * How near a route's cut end comes to the border: `clipQuadratic` halves until
 * its two points are 0.05 apart, and a route is written to three places.
 */
const CUT = 0.06;

/**
 * A block's rounded box about a glyph inside it: anywhere the rounded corners
 * leave inside, which is all a glyph can be, since a block pads what it holds.
 */
const boxes = fc.record({ w: real(10, 300), h: real(10, 120), r: real(0, 30), across: unit, down: unit })
  .map(({ w, h, r, across, down }) => {
    const corner = Math.min(r, w / 2, h / 2);
    return boxSilhouette(w, h, r, -(across - 0.5) * (w - 2 * corner), -(down - 0.5) * (h - 2 * corner));
  });

/** A role's node outline or a block's box, sampled as a drawing samples them. */
const sampled: fc.Arbitrary<readonly Point[]> = fc.oneof(
  fc.record({
    role: fc.constantFrom(...Object.keys(ROLE_STYLES)),
    cells: fc.integer({ min: 1, max: MAX_TEXT }),
    scale: real(0.3, 2),
  }).map(({ role, cells, scale }) =>
    sampleShape(role, scale * Math.max(MIN_W, cells * CHAR_W + PAD_X), SHAPE_POINTS, scale)),
  boxes.map(silhouettePoints),
);

/**
 * A sampled outline, or a blend of two point for point, as a node or a token
 * morphing from one outline to another is drawn and clipped.
 */
const outlines: fc.Arbitrary<readonly Point[]> = fc.oneof(
  sampled,
  fc.tuple(sampled, sampled, unit).map(([first, second, amount]) => first.map(([x, y], index): Point => {
    const [toX, toY] = second[index] as Point;
    return [x + (toX - x) * amount, y + (toY - y) * amount];
  })),
);

/** Two outlines placed apart, a line's or a curve's worth of room between their centres. */
const pairs = fc.record({
  from: outlines,
  to: outlines,
  x: real(-400, 400),
  y: real(-300, 300),
});

describe("a line between two outlines", () => {
  test("a retained leaf becoming an expression has one live outline and every edge ends on it", () => {
    // lib_random's with-seed result was promoted from a leaf to an expression
    // at drawing 5538. A leaf/form guard emitted two placements for its key,
    // so an edge could name a different polygon from the one it was cut to.
    fc.assert(fc.property(real(0.1, 2), real(-100, 100), real(0.01, 0.99), (scale, shift, amount) => {
      const node = (key: string, leaf: boolean, x: number, y: number): FrameNode => ({
        key, text: key, role: "symbol", width: 40 * scale, x, y, scale,
        fill: "#454c5a", border: "#454c5a", borderOpacity: 1, textColor: "#ffffff",
        hollow: false, active: false, control: false, label: "", leaf,
      });
      const edge = (a: string, b: string) => ({ key: `${a}>${b}`, a, b, colorA: "#454c5a", colorB: "#454c5a" });
      const before: Frame = { nodes: [node("root", false, 0, -100), node("value", true, 0, 0)],
        edges: [edge("root", "value")], viewport: { panX: 0, panY: 0, scale: 1 } };
      const after: Frame = { ...before, nodes: [node("root", false, 0, -100), node("value", false, shift, 30), node("item", true, shift, 130)],
        edges: [edge("root", "value"), edge("value", "item")] };
      const frame = interpolate(prepareFrame(before), prepareFrame(after), amount);
      assert.equal(new Set(frame.nodes.map(one => one.key)).size, frame.nodes.length);
      const child = frame.nodes.find(one => one.key === "value")!;
      assert.equal(child.opacity, 1);
      for (const line of frame.edges) {
        const into = frame.nodes.find(one => one.key === line.into)!;
        assert.ok(toBorder(into.points, [line.x2 - into.x, line.y2 - into.y]) < 1e-6);
      }
    }), { seed: 2834, numRuns: 200 });
  });

  test("ends on the border of each, with nothing of it inside either", () => {
    fc.assert(
      fc.property(pairs, ({ from, to, x, y }) => {
        const a: Outlined = { x: 0, y: 0, points: from };
        const b: Outlined = { x, y, points: to };
        const ends = clipLine(a, b);
        if (ends === null) {
          // Nothing of the line lies outside both: every point of it is in one.
          for (let step = 0; step <= 200; step += 1) {
            const point: Point = [(x * step) / 200, (y * step) / 200];
            const covered = [a, b].some((one) =>
              inside(one.points, [point[0] - one.x, point[1] - one.y]) ||
              toBorder(one.points, [point[0] - one.x, point[1] - one.y]) < 1e-6);
            assert.ok(covered, `nothing was drawn, yet (${point.join(", ")}) lies outside both`);
          }
          return;
        }
        const [x1, y1, x2, y2] = ends;
        // Each end lies on the line between the two centres, between them, so
        // a border point found on the wrong side of either outline fails.
        for (const [px, py] of [[x1, y1], [x2, y2]] as const) {
          const across = Math.abs(px * y - py * x) / Math.hypot(x, y);
          const along = (px * x + py * y) / (x * x + y * y);
          assert.ok(across < 1e-6 && along >= -1e-9 && along <= 1 + 1e-9, `(${px}, ${py}) is off the line between the centres`);
        }
        assert.ok(toBorder(from, [x1, y1]) < 1e-6, `starts ${toBorder(from, [x1, y1])} off the border`);
        assert.ok(toBorder(to, [x2 - x, y2 - y]) < 1e-6, `ends ${toBorder(to, [x2 - x, y2 - y])} off the border`);
        for (let step = 1; step < 20; step += 1) {
          const point: Point = [x1 + ((x2 - x1) * step) / 20, y1 + ((y2 - y1) * step) / 20];
          assert.ok(!deepInside(a, point, 1e-6) && !deepInside(b, point, 1e-6), `(${point.join(", ")}) is inside`);
        }
      }),
      { numRuns: 3000 },
    );
  });
});

describe("a curve between two outlines", () => {
  test("ends on the border of each, with nothing of it inside either", () => {
    // Bent no more than a fifth of the way between the centres, as a route is:
    // its bend is at most `curveMaxBend` and its fan spread either side.
    fc.assert(
      fc.property(pairs, real(-0.2, 0.2), ({ from, to, x, y }, bent) => {
        const distance = Math.hypot(x, y);
        fc.pre(distance > 1);
        const a: Outlined = { x: 0, y: 0, points: from };
        const b: Outlined = { x, y, points: to };
        const control: Point = [x / 2 - (y / distance) * bent * distance, y / 2 + (x / distance) * bent * distance];
        const curve = clipQuadratic(a, control, b);
        if (curve === null) return;
        const { start, control: middle, end } = curve;
        assert.ok(toBorder(from, start) < 0.2, `starts ${toBorder(from, start)} off the border`);
        assert.ok(toBorder(to, [end[0] - x, end[1] - y]) < 0.2, `ends ${toBorder(to, [end[0] - x, end[1] - y])} off the border`);
        for (let step = 1; step < 20; step += 1) {
          const t = step / 20;
          const rest = 1 - t;
          const point: Point = [
            rest * rest * start[0] + 2 * rest * t * middle[0] + t * t * end[0],
            rest * rest * start[1] + 2 * rest * t * middle[1] + t * t * end[1],
          ];
          assert.ok(!deepInside(a, point, 0.2) && !deepInside(b, point, 0.2), `(${point.join(", ")}) is inside`);
        }
      }),
      { numRuns: 3000 },
    );
  });

  test("keeps the curve it was cut from", () => {
    // The part kept is the same curve, not one drawn through its ends: each of
    // its points lies on the curve from centre to centre.
    fc.assert(
      fc.property(pairs, real(-0.2, 0.2), ({ from, to, x, y }, bent) => {
        const distance = Math.hypot(x, y);
        fc.pre(distance > 1);
        const control: Point = [x / 2 - (y / distance) * bent * distance, y / 2 + (x / distance) * bent * distance];
        const curve = clipQuadratic({ x: 0, y: 0, points: from }, control, { x, y, points: to });
        if (curve === null) return;
        const whole = (t: number): Point => [2 * (1 - t) * t * control[0] + t * t * x, 2 * (1 - t) * t * control[1] + t * t * y];
        const kept = (s: number): Point => {
          const rest = 1 - s;
          return [
            rest * rest * curve.start[0] + 2 * rest * s * curve.control[0] + s * s * curve.end[0],
            rest * rest * curve.start[1] + 2 * rest * s * curve.control[1] + s * s * curve.end[1],
          ];
        };
        for (const s of [0.2, 0.5, 0.8]) {
          const [px, py] = kept(s);
          let nearest = Infinity;
          for (let step = 0; step <= 4000; step += 1) {
            const [wx, wy] = whole(step / 4000);
            nearest = Math.min(nearest, Math.hypot(px - wx, py - wy));
          }
          assert.ok(nearest < 0.5 + distance / 4000, `the kept curve leaves the whole one by ${nearest}`);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe("a silhouette", () => {
  test("bounding a polygon keeps every exact border and interior result", () => {
    fc.assert(fc.property(outlines, real(-500, 500), real(-500, 500), real(0, 2), (polygon, x, y, slack) => {
      // Include the vertices and both sides of the tolerance boundary, as
      // well as arbitrary points; a broad filter must never erase a match.
      const points: Point[] = [[x, y], ...polygon.flatMap(([px, py]): Point[] =>
        [[px, py], [px - slack, py], [px + slack, py], [px, py - slack], [px, py + slack]])];
      for (const point of points) {
        const exactInside = inside(polygon, point), exactBorder = toBorder(polygon, point) < slack;
        assert.equal(nearBounds(polygon, point) && exactInside, exactInside);
        assert.equal(nearBounds(polygon, point, slack) && exactBorder, exactBorder);
      }
    }), { seed: 2909136, numRuns: 600 });
  });

  test("samples the outline it builds, every sampled point on that outline", () => {
    // What a drawing carries is the few numbers an outline is built from, and
    // the points a route ends on are sampled from it.
    fc.assert(
      fc.property(boxes, (silhouette) => {
        const polygon = silhouettePolygon(silhouette);
        for (const point of silhouettePoints(silhouette)) {
          assert.ok(toBorder(polygon, point) < 1e-6, `(${point.join(", ")}) is off the outline`);
        }
      }),
      { numRuns: 500 },
    );
  });

  // `rim` finds the side a heading crosses by halving the samples by angle,
  // which holds only while they run in order of angle from the first.
  test("keeps its samples in order of angle from the first at angle 0, blended or not", () => {
    fc.assert(
      fc.property(outlines, (points) => {
        const [firstX, firstY] = points[0] as Point;
        assert.ok(firstY === 0 && firstX > 0, `the first sample is at (${firstX}, ${firstY}), not at angle 0`);
        let before = 0;
        for (let index = 1; index < points.length; index += 1) {
          const [x, y] = points[index] as Point;
          const turn = Math.atan2(y, x) < 0 ? Math.atan2(y, x) + 2 * Math.PI : Math.atan2(y, x);
          assert.ok(turn > before, `sample ${index} at ${turn} does not follow sample ${index - 1} at ${before}`);
          before = turn;
        }
      }),
      { numRuns: 3000 },
    );
  });
});

/** Every third drawing of a run, as the page and the GIFs draw it. */
function* drawings(run: Run): Generator<[number, DrawnFrame]> {
  for (let index = 0; index < run.count; index += 3) {
    yield [index, frameAt(run, index, DEFAULT_GRAPHER_SETTINGS)];
  }
}

describe("every drawing of the catalog", () => {
  test("ends each line on its nodes and draws every binding in layer order", async (context) => {
    // A line ran from centre to centre and showed through every node drawn
    // without a fill, reaching `$x`'s middle [reported 2026-09-27].
    // In every drawing the end a line leads into is on its node's border. Its
    // other end is on its parent's, except while a step moves it from one
    // parent to the next, when it is between the two; so that end is held in
    // the frames the run settles on, each drawn settled against itself, and
    // there neither end lies inside a node drawn without a fill, which a line
    // would show through. (Mid-step, a subtree growing out of one point draws
    // its nodes over each other, and the lines into them with them.)
    let checked = 0, carried = 0, lit = 0;
    for (const lesson of CATALOG) await context.test(lesson.id, async () => {
      const id = lesson.id;
      const run = runOf(await settledSource(lesson.source), DEFAULT_GRAPHER_SETTINGS);
      for (const [index, frame] of drawings(run)) {
        const byKey = new Map(frame.nodes.map((node) => [node.key, node]));
        for (const edge of frame.edges) {
          const child = byKey.get(edge.into);
          // A line into a hole a value is prepared over keeps its strength
          // while the hole is hidden, so its node is not drawn.
          if (child === undefined) continue;
          const off = toBorder(child.points, [edge.x2 - child.x, edge.y2 - child.y]);
          assert.ok(off < 1e-6, `${id} ${index}: the line into ${edge.into} ends ${off} off its border`);
          checked += 1;
        }
        const svg = graphFrameSvg(frame, 400, 220);
        const firstNode = svg.indexOf('class="mg-node');
        const lines = svg.indexOf('class="mg-substitution-lines"');
        const values = svg.indexOf('class="mg-substitutions"');
        const highlight = svg.indexOf('class="mg-binding-outlines"');
        if (lines >= 0) assert.ok(lines < firstNode, `${id} ${index}: a route is drawn over the nodes`);
        if (values >= 0 && highlight >= 0) {
          assert.ok(values < highlight, `${id} ${index}: the yellow is drawn under what the binding carries`);
          carried += 1;
        }
      }
      run.frames.forEach((settled, index) => {
        const prepared = prepareFrame(settled);
        const frame = interpolate(prepared, prepared, 1);
        const hollow = frame.nodes
          .filter((node) => node.fillOpacity === 0)
          .map((node): Outlined => ({ x: node.x, y: node.y, points: node.points }));
        for (const edge of frame.edges) {
          const parent = frame.nodes.some((node) => {
            const point: Point = [edge.x1 - node.x, edge.y1 - node.y];
            return nearBounds(node.points, point, 1e-6) && toBorder(node.points, point) < 1e-6;
          });
          assert.ok(parent, `${id} frame ${index}: the line into ${edge.into} starts on no node's border`);
          for (const end of [[edge.x1, edge.y1], [edge.x2, edge.y2]] as const) {
            const within = hollow.find((face) => deepInside(face, end, 1e-6));
            assert.ok(within === undefined, `${id} frame ${index}: the line into ${edge.into} ends inside a hollow node`);
          }
        }
      });
      if (!README_GIFS.some(({ id, view }) => id === lesson.id && view === "blocks")) return;
      const settings = { ...DEFAULT_GRAPHER_SETTINGS, maxFrames: Math.max(DEFAULT_GRAPHER_SETTINGS.maxFrames, run.semantic.length) };
      animationOf(run, "blocks", settings).frames.forEach(({ svg }, index) => {
        // Only a drawing with a value in flight has an order to hold, and
        // reading one is a parse of the whole drawing, megabytes for a library.
        if (!svg.includes('class="mg-sub-value"')) return;
        const elements = painted(svg);
        const yellow = elements.flatMap((element, at) => element.tagName === "path" && bindingLight(element) ? [at] : []);
        const carried = elements.findLastIndex((element) => element.getAttribute("class") === "mg-sub-value");
        if (yellow.length === 0 || carried < 0) return;
        assert.ok(Math.min(...yellow) > carried, `${lesson.id} ${index}: a lit block is drawn under the value landing in it`);
        lit += 1;
      });
    });
    assert.ok(checked > 1000, `only ${checked} lines were checked`);
    assert.ok(carried > 10, `only ${carried} drawings carried a value under a lit outline`);
    assert.ok(lit > 10, `only ${lit} block drawings lit a hole a value was landing in`);
  });
});

describe("a route", () => {
  /** A square silhouette 18 by 12 about its drawing's origin, as its ink draws it. */
  const square = boxSilhouette(18, 12, 0);
  const squarePoints = silhouettePoints(square);
  const ink = [makePrimitive({ kind: "path", key: "path:", identity: "path:", path: "M -9 -6 L 9 -6 L 9 6 L -9 6 Z",
    fill: "none", stroke: "#000000", strokeWidth: 1 })];
  const placement = (fields: Partial<SubstitutionPlacement>): SubstitutionPlacement => ({
    reveal: 1, prepare: 1, variable: "$a", value: "5", originX: 0, originY: 0, targetX: 120, targetY: 40,
    targetKey: "hole", originWidth: 28, targetWidth: 28, bend: 12, fill: "#79c0ff", progress: 0.5, opacity: 1,
    tokenOpacity: 1, targetOpacity: 0, sourceHighlight: 1, sourceKey: "value", textColor: "#000000",
    role: "number", scale: 1, shape: null, ...fields,
  });
  /** The route one placement draws, as its path's two ends and its arrowhead's point. */
  const drawnRoute = (one: SubstitutionPlacement, outlineAt?: (key: string) => readonly Point[] | undefined) => {
    const { lines } = substitutionLayers([one], outlineAt === undefined ? {} : { outlineAt });
    const elements = painted(lines);
    const path = elements.find((element) => element.getAttribute("class") === "mg-sub-arrow")?.getAttribute("d");
    const head = elements.find((element) => element.getAttribute("class") === "mg-sub-arrowhead")?.getAttribute("points");
    assert.ok(path && head, `no route was drawn: ${lines}`);
    const curve = /^M (\S+) (\S+) Q \S+ \S+ (\S+) (\S+)$/.exec(path);
    assert.ok(curve !== null, `the route is not one quadratic curve: ${path}`);
    const [tipX, tipY] = head.split(/[\s,]+/).map(Number);
    return {
      start: [Number(curve[1]), Number(curve[2])] as Point,
      end: [Number(curve[3]), Number(curve[4])] as Point,
      tip: [tipX, tipY] as Point,
    };
  };

  test("leaves the border of the value it carries and points at the border it lands in", () => {
    const { start, end, tip } = drawnRoute(placement({ drawing: {
      source: { x: 0, y: 0, ink, outline: square },
      target: { x: 120, y: 40, ink, outline: square },
    } }));
    assert.ok(toBorder(squarePoints, start) < CUT, `starts ${toBorder(squarePoints, start)} off the value's border`);
    const landing = toBorder(squarePoints, [end[0] - 120, end[1] - 40]);
    assert.ok(landing < CUT, `ends ${landing} off the landing's border`);
    assert.deepEqual(tip, end);
  });

  test("ends on the node drawn where it lands, and on the hole until the landing is shaped", () => {
    const node = sampleShape("variable", 40, SHAPE_POINTS);
    const at = (key: string): readonly Point[] | undefined => (key === "hole" ? node : undefined);
    const { end } = drawnRoute(placement({ prepare: 0, drawing: {
      source: { x: 0, y: 0, ink, outline: square },
      target: { x: 120, y: 40, ink, outline: square },
    } }), at);
    const hole = toBorder(node, [end[0] - 120, end[1] - 40]);
    assert.ok(hole < CUT, `ends ${hole} off the hole's border before the landing is shaped`);
    const token = drawnRoute(placement({}), at);
    const reached = toBorder(node, [token.end[0] - 120, token.end[1] - 40]);
    assert.ok(reached < CUT, `a token's route ends ${reached} off the hole's border`);
    const own = sampleShape("number", 28, SHAPE_POINTS);
    assert.ok(toBorder(own, token.start) < CUT, `a token's route starts ${toBorder(own, token.start)} off the token's own border`);
  });
});
