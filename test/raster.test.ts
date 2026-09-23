/**
 * Purpose: verify that raster output preserves the caller's background and SVG paint.
 * [tested: npm test; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { nodeSvgRasterizer } from "../src/raster.js";

test("unpainted pixels and viewBox letterboxing keep the requested background", async () => {
  const rasterize = await nodeSvgRasterizer();
  await fc.assert(fc.asyncProperty(
    fc.tuple(...Array.from({ length: 3 }, () => fc.integer({ min: 0, max: 255 }))),
    async (rgb) => {
      const background = `rgb(${rgb.join(",")})`;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="2" viewBox="0 0 2 2"><rect width="1" height="2" fill="red"/></svg>';
      const pixels = await rasterize(svg, 4, 2, background);
      const pixel = (x: number) => [...pixels.slice(x * 4, x * 4 + 4)];
      assert.deepEqual(pixel(0), [...rgb, 255], "letterbox");
      assert.deepEqual(pixel(1), [255, 0, 0, 255], "SVG paint");
      assert.deepEqual(pixel(2), [...rgb, 255], "unpainted SVG area");
      assert.deepEqual(pixel(3), [...rgb, 255], "letterbox");
    },
  ), { numRuns: 32 });
});
