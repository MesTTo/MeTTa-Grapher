/**
 * Purpose: keep block workspace room dimensions independent of raster sampling.
 * Owns resources: settledSource disposes its runtime after collecting the frames.
 * [source 2026-09-29T17:19:00+10:00: test/programs.ts settledSource]
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import fc from "fast-check";
import { blockAnimation } from "../src/animation.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS as defaults, MAX_DIMENSION } from "../src/settings.js";
import { blockAt, blockPacing, drawingSize, exportDrawing, exportSize, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

let semantic: readonly ReductionFrame[];
before(async () => { semantic = await settledSource("!(+ 1 2)"); });

/** The actual SVG root dimensions, independent of the plan's size calculation. */
function dimensions(svg: string): { width: number; height: number } {
  const root = /^<svg[^>]*\swidth="([^"]+)"[^>]*\sheight="([^"]+)"/.exec(svg);
  assert.ok(root !== null);
  return { width: Number(root[1]), height: Number(root[2]) };
}

test("changing the raster sample count changes neither block workspace room nor drawn size", () => {
  fc.assert(fc.property(fc.integer({ min: 720, max: MAX_DIMENSION }), fc.integer({ min: 30, max: 100 }),
    (width, framesPerStep) => {
      const quick = { ...defaults, framesPerStep: 1, maxFrames: 1000 };
      const smooth = { ...quick, framesPerStep };
      const first = runOf(semantic, quick, width), second = runOf(semantic, smooth, width);
      const one = drawingSize(first, "blocks", quick), two = drawingSize(second, "blocks", smooth);
      assert.deepEqual(two, one, `width ${width}, ${framesPerStep} raster samples per step`);
      assert.deepEqual(dimensions(blockAt(first, 0, quick)), one);
      assert.deepEqual(dimensions(blockAt(second, 0, smooth)), one);
    }), { seed: 929, numRuns: 60 });
});

test("every export is drawn at the size the page draws it, however many frames it has", () => {
  const settings = { ...defaults, framesPerStep: 60, maxFrames: 1000 };
  const run = runOf(semantic, settings, MAX_DIMENSION);
  const natural = drawingSize(run, "blocks", settings);
  for (const view of ["graph", "blocks", "side-by-side"] as const) {
    const size = exportSize(run, view, settings);
    assert.ok(size.width <= MAX_DIMENSION && size.height <= MAX_DIMENSION);
    assert.deepEqual(dimensions(exportDrawing(run, 0, view, settings)), size);
    if (view !== "side-by-side") assert.deepEqual(size, drawingSize(run, view, settings), `${view}: the page's own size`);
  }
  const direct = blockAnimation(semantic, blockPacing(run, settings, MAX_DIMENSION));
  assert.ok(direct.frames.length > 1);
  assert.deepEqual({ width: direct.width, height: direct.height }, natural, "an animation is drawn as large as one picture");
  for (const svg of direct.frames) assert.deepEqual(dimensions(svg), { width: direct.width, height: direct.height });
});
