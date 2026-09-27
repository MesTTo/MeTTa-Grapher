/**
 * Purpose: hold every role's outline to holding its whole label, however long
 *   the label and at any scale, and to the box `outlineHalves` gives it.
 * Assumes: a label is drawn centred in its node, `PAD_X / 2` in from each end
 *   and no more than 6 above or below the middle at scale 1, the half height of
 *   a 12-unit monospace line [source 2026-09-27T18:22:00+10:00: src/layout.ts
 *   `nodeWidth`, which pads a label's cells by PAD_X, and src/frames.ts
 *   `graphFrameSvg`, which draws it at font-size 12 times the node's scale].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { ROLE_STYLES } from "../src/color.js";
import { CHAR_W, MAX_TEXT, MIN_W, PAD_X } from "../src/layout.js";
import { outline, outlineHalves, type Point } from "../src/shapes.js";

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
