/**
 * Purpose: hold every role's outline to holding its whole label, however long
 *   the label and at any scale, and to the box `outlineHalves` gives it; and
 *   every role's drawing, its outline as `sampleShape` samples it, to being
 *   nearer that outline than any other role's at every label length and scale,
 *   and to standing its label in the middle of the room the outline leaves it.
 * Assumes: a label is drawn centred in its node, `PAD_X / 2` in from each end
 *   and no more than 6 above or below the middle at scale 1, the half height of
 *   a 12-unit monospace line [source 2026-09-27T18:22:00+10:00: src/layout.ts
 *   `nodeWidth`, which pads a label's cells by PAD_X, and src/frames.ts
 *   `graphFrameSvg`, which draws it at font-size 12 times the node's scale].
 *   No end reaches further in from its side than the node is tall, so every
 *   outline of a width runs along the same top and bottom nearer the middle
 *   than that [source 2026-09-28T13:48:20+10:00: src/shapes.ts `End`, "An end
 *   is as tall as the node and no wider than the node's height makes it", the
 *   furthest `OUTLINES` reaches being the oval's 16 against a height of 22].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { ROLE_STYLES } from "../src/color.js";
import { CHAR_W, MAX_TEXT, MIN_W, NODE_H, PAD_X } from "../src/layout.js";
import { SHAPE_POINTS, labelX, outline, outlineHalves, sampleShape, type Point } from "../src/shapes.js";

/**
 * Whether a point is inside a polygon, counting crossings of a ray to its
 * right, as the even-odd rule fills it.
 * Time: O(n) in the polygon's points.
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

/** How far a point is from a closed polygon's border. Time: O(n) in its points. */
function toBorder(polygon: readonly Point[], [x, y]: Point): number {
  let nearest = Infinity;
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, y1] = polygon[index] as Point;
    const [x2, y2] = polygon[(index + 1) % polygon.length] as Point;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = dx * dx + dy * dy;
    const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));
    nearest = Math.min(nearest, Math.hypot(x - x1 - along * dx, y - y1 - along * dy));
  }
  return nearest;
}

/**
 * How far along a border `apart` walks between the points it measures from.
 * Every corner is walked, and a distance found there is the same walked every
 * 0.02, 0.05 or 0.1 [measured 2026-09-28T13:56:02+10:00:
 * ai-tmp/ai-space-shape/ai-margins.mjs, the least margin 0.1249 at all three].
 */
const STEP = 0.1;

/**
 * How far apart two outlines of one node are: the farthest any point of
 * either border lies from the other's, the Hausdorff distance, walked every
 * `STEP` along each border, which misses the farthest by at most STEP / 2,
 * since a point's distance changes no faster than the point moves. Two
 * outlines of one node share their top and bottom nearer the middle than
 * the node is tall, where both distances are 0, so only the ends are walked.
 * Time: O((E / STEP) * n) for ends E long round polygons of n points.
 */
function apart(first: readonly Point[], second: readonly Point[], halfWidth: number, halfHeight: number): number {
  const farthest = (along: readonly Point[], from: readonly Point[]): number => {
    let most = 0;
    for (let index = 0; index < along.length; index += 1) {
      const [x1, y1] = along[index] as Point;
      const [x2, y2] = along[(index + 1) % along.length] as Point;
      const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / STEP));
      for (let step = 0; step < steps; step += 1) {
        const point: Point = [x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps];
        if (Math.abs(point[0]) < halfWidth - 2 * halfHeight) continue;
        most = Math.max(most, toBorder(from, point));
      }
    }
    return most;
  };
  return Math.max(farthest(first, second), farthest(second, first));
}

/** A node's width for a label of `cells`, as `nodeWidth` pads it. */
const widthOf = (cells: number): number => Math.max(MIN_W, cells * CHAR_W + PAD_X);

/** The fewest cells whose node is at least `halfWidth` wide on each side. */
const cellsFor = (halfWidth: number): number => {
  let cells = 1;
  while (widthOf(cells) / 2 < halfWidth) cells += 1;
  return cells;
};

describe("a node's outline", () => {
  test("holds its whole label, however long and at any scale, inside its box", () => {
    // A diamond reached its label's ends, so from two cells on the label's
    // corners stood outside it, and `get-metatype` spilled out of both sides.
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(ROLE_STYLES)),
        fc.integer({ min: 1, max: MAX_TEXT }),
        fc.noBias(fc.integer({ min: 30, max: 200 })).map((hundredths) => hundredths / 100),
        (role, cells, scale) => {
          const width = scale * Math.max(MIN_W, cells * CHAR_W + PAD_X);
          const points = outline(role, width, scale);
          const across = (scale * cells * CHAR_W) / 2;
          const up = 6 * scale;
          for (const corner of [[-across, -up], [across, -up], [across, up], [-across, up]] as const) {
            assert.ok(inside(points, corner), `${role}, ${cells} cells at ${scale}: (${corner.join(", ")}) is outside`);
          }
          const { halfWidth, halfHeight } = outlineHalves(width, scale);
          for (const [x, y] of points) {
            assert.ok(Math.abs(x) <= halfWidth + 1e-9 && Math.abs(y) <= halfHeight + 1e-9, `${role}: (${x}, ${y}) leaves its box`);
          }
        },
      ),
      { numRuns: 2000 },
    );
  });
});

describe("a node's drawing", () => {
  // Every length an outline and its samples are built from is the node's
  // height, its width or an end's own size, each times the scale, so a node
  // drawn at any scale is the drawing at scale 1 scaled.
  test("is the same drawing scaled, at any scale", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(ROLE_STYLES)),
        fc.integer({ min: 1, max: MAX_TEXT }),
        fc.noBias(fc.integer({ min: 30, max: 200 })).map((hundredths) => hundredths / 100),
        (role, cells, scale) => {
          const width = Math.max(MIN_W, cells * CHAR_W + PAD_X);
          const one = sampleShape(role, width, SHAPE_POINTS);
          sampleShape(role, scale * width, SHAPE_POINTS, scale).forEach(([x, y], index) => {
            const [x1, y1] = one[index] as Point;
            assert.ok(Math.hypot(x - scale * x1, y - scale * y1) < 1e-9 * width, `${role}, ${cells} cells at ${scale}: sample ${index} is not scaled`);
          });
        },
      ),
      { numRuns: 500 },
    );
  });

  // A label keeps as much room from each end: it stands in the middle of the
  // row through the node's centre, between where that row crosses the
  // outline's sides, found here from the sides themselves.
  test("stands its label in the middle of the room its outline leaves it", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.keys(ROLE_STYLES)),
        fc.integer({ min: 1, max: MAX_TEXT }),
        fc.noBias(fc.integer({ min: 30, max: 200 })).map((hundredths) => hundredths / 100),
        (role, cells, scale) => {
          const width = scale * widthOf(cells);
          const sides = outline(role, width, scale);
          const crossings: number[] = [];
          sides.forEach(([x1, y1], index) => {
            const [x2, y2] = sides[(index + 1) % sides.length] as Point;
            if (y1 <= 0 !== y2 <= 0) crossings.push(x1 - (y1 * (x2 - x1)) / (y2 - y1));
          });
          const middle = (Math.max(...crossings) + Math.min(...crossings)) / 2;
          const drawn = labelX(sampleShape(role, width, SHAPE_POINTS, scale));
          assert.ok(Math.abs(drawn - middle) < 1e-9 * width, `${role}, ${cells} cells at ${scale}: label at ${drawn}, the room's middle at ${middle}`);
        },
      ),
      { numRuns: 500 },
    );
  });

  // Once no end reaches its node's middle, a longer label only lengthens the
  // flat top and bottom: a node a cell longer is the same outline, and the
  // same drawing, with each half moved out by half a cell, as the ends are
  // built. No end reaches in further than the node is tall.
  test("draws each end the same at every width its ends fit in", () => {
    const shift = CHAR_W / 2;
    for (const role of Object.keys(ROLE_STYLES)) {
      for (let cells = cellsFor(NODE_H); cells < MAX_TEXT; cells += 1) {
        const pulled = (points: readonly Point[]): Point[] =>
          points.map(([x, y]): Point => [x + Math.sign(x) * shift, y]);
        const pairs = [
          [pulled(sampleShape(role, widthOf(cells), SHAPE_POINTS)), sampleShape(role, widthOf(cells + 1), SHAPE_POINTS)],
          [pulled(outline(role, widthOf(cells))), outline(role, widthOf(cells + 1))],
        ] as const;
        for (const [narrow, wide] of pairs) {
          assert.equal(narrow.length, wide.length, `${role} at ${cells + 1} cells has another count of points`);
          wide.forEach(([x, y], index) => {
            const [x1, y1] = narrow[index] as Point;
            assert.ok(Math.hypot(x - x1, y - y1) < 1e-9 * widthOf(cells + 1), `${role} at ${cells + 1} cells: point ${index} is not the ${cells}-cell one moved out`);
          });
        }
      }
    }
  });

  // Sampled at even angles about the centre, the ends of a node 24 cells long
  // got two samples each, and every role drew the same pointed hexagon, nearer
  // a control form's outline than its own from 10 cells on. Past the width
  // where its two ends stand twice the node's height apart, a point of one end
  // is further from the other end than from anything near it, so with the
  // drawing and every outline pulled apart alike, as the test above holds, no
  // distance between them changes: the widths up to there are every width.
  test("draws every role as its own outline at every label length", () => {
    const roles = new Map(Object.entries(ROLE_STYLES).map(([role, style]) => [style.shape, role]));
    for (let cells = 1; cells <= cellsFor(2 * NODE_H); cells += 1) {
      const width = widthOf(cells);
      const { halfWidth, halfHeight } = outlineHalves(width);
      const outlines = [...roles].map(([shape, role]) => [shape, outline(role, width)] as const);
      for (const [shape, role] of roles) {
        const drawn = sampleShape(role, width, SHAPE_POINTS);
        const own = apart(drawn, outline(role, width), halfWidth, halfHeight);
        for (const [other, points] of outlines) {
          if (other === shape) continue;
          const theirs = apart(drawn, points, halfWidth, halfHeight);
          // Walking finds each distance up to STEP / 2 short of itself.
          assert.ok(own + STEP / 2 < theirs, `${shape} at ${cells} cells is drawn ${own.toFixed(3)} from its own outline and ${theirs.toFixed(3)} from ${other}'s`);
        }
      }
    }
  });
});
