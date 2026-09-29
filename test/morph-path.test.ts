/**
 * Purpose: check that native contours with different segment counts reach
 *   their actual rendered endpoints continuously.
 * Owns resources: each Resvg render is local to one generated comparison
 *   [source 2026-09-29T22:40:27+10:00: test/morph-path.test.ts coverage].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Resvg } from "@resvg/resvg-js";
import fc from "fast-check";
import { roundedRectPath } from "../src/blocks.js";
import { morphPath } from "../src/morph-path.js";

function coverage(path: string): Buffer {
  return new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><path d="${path}" fill="white"/></svg>`).render().pixels;
}

test("different line and cubic contours keep both endpoint shapes without a jump", () => {
  fc.assert(fc.property(fc.integer({ min: 12, max: 110 }), fc.integer({ min: 12, max: 110 }),
    fc.integer({ min: 12, max: 110 }), fc.integer({ min: 12, max: 110 }), (w, h, width, height) => {
      const before = `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`;
      const after = roundedRectPath(width, height, Math.min(width, height) / 2);
      assert.equal(morphPath(before, after, 0), before);
      assert.equal(morphPath(before, after, 1), after);
      for (const [amount, target] of [[1e-8, before], [1 - 1e-8, after]] as const) {
        const actual = coverage(morphPath(before, after, amount)), expected = coverage(target);
        let changedArea = 0;
        for (let i = 3; i < actual.length; i += 4) changedArea += Math.abs(actual[i]! - expected[i]!) / 255;
        // The rasterizer approximates split cubics independently. Allow its
        // subpixel edge coverage, but no macroscopic shape replacement.
        assert.ok(changedArea < (w + h + width + height) * .15, `endpoint ${amount}: ${changedArea} pixels changed`);
      }
      const middle = morphPath(before, after, .5);
      assert.notEqual(middle, before); assert.notEqual(middle, after);
      morphPath(before, after, .9); morphPath(before, after, .1);
      assert.equal(morphPath(before, after, .5), middle);
    }), { seed: 290954, numRuns: 100 });
});

test("a contour outside the native grammar fails instead of changing shape abruptly", () => {
  for (const path of ["", "M 0 0 Z", "M 0 0 Q 1 1 2 2 Z", "M 0 0 L 1 Z", "M 0 0 L 2 2 M 1 1 L 3 3 Z"]) {
    assert.throws(() => morphPath(path, roundedRectPath(20, 20, 3), .5), RangeError);
  }
});
