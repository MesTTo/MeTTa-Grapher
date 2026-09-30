/**
 * Purpose: keep bag marks inside both block cameras, with continuous step
 *   boundaries and the staged region boxes at settled endpoints.
 * Owns resources: `settledSource` disposes its engine after reducing the source
 *   [source 2026-09-29T02:35:50+10:00: test/programs.ts `settledSource`, its `finally`].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Resvg } from "@resvg/resvg-js";
import { blockDrawingAt, blockSceneAt } from "../src/animation.js";
import { bagDefs, bagLayers, type BagDrawing, type BagKind } from "../src/bag-drawing.js";
import { PLAIN_FACE } from "../src/color.js";
import { faceFile } from "../src/fonts-node.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { FORK_CONTINUITY_REGRESSIONS } from "./drawing-regressions.js";
import { BAG_PROGRAMS } from "./bag-programs.js";
import { settledSource } from "./programs.js";

test("bag envelopes contain the exported pixels across mark kinds, scales and concurrent judgments", () => {
  fc.assert(fc.property(fc.integer({ min: 7, max: 56 }), fc.integer({ min: 1, max: 180 }),
    fc.integer({ min: 1, max: 100 }), fc.integer({ min: 1, max: 100 }), fc.boolean(),
    (unit, width, height, percent, concurrent) => {
      const kinds: BagKind[] = ["taken", "near", "refused", "born", "query"];
      for (const kind of kinds) {
        const one: BagDrawing = {
          cell: "atom", kind, unit, strength: percent / 100, lift: kind === "born" ? .32 : 0,
          shake: kind === "near" || kind === "refused" ? .14 * Math.sin(percent) : 0,
          witnesses: kind === "near" || kind === "refused" ? [[], [1]] : [],
          ...(kind === "query" || concurrent ? { query: percent } : {}),
          ...(concurrent ? { ordinal: 4, siblings: 5 } : {}),
          shapes: [{ key: "atom", at: [], surface: true, x: 200, y: 150,
            path: `M0 0H${width}V${height}H0Z`, bounds: [200, 150, 200 + width, 150 + height] },
          { key: "child", at: [1], surface: !concurrent, x: 205, y: 155,
            path: "M0 0H10V10H0Z", bounds: [205, 155, 215, 165] }],
        };
        const { under, over, bounds } = bagLayers([one]);
        assert.ok(bounds !== null);
        const raster = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">` +
          `<defs>${bagDefs()}</defs>${under}${over}</svg>`, {
            font: { loadSystemFonts: false, fontFiles: [faceFile(PLAIN_FACE)], defaultFontFamily: PLAIN_FACE.family },
          });
        const vector = raster.getBBox();
        assert.ok(vector !== undefined);
        assert.ok(vector.x >= bounds[0] - .01 && vector.y >= bounds[1] - .01 &&
          vector.x + vector.width <= bounds[2] + .01 && vector.y + vector.height <= bounds[3] + .01,
        `${kind}: SVG bounds ${[vector.x, vector.y, vector.width, vector.height]} leave ${bounds}`);
        const { pixels } = raster.render();
        let ink = 0;
        for (let at = 3; at < pixels.length; at += 4) {
          if (pixels[at] === 0) continue;
          const pixel = (at - 3) / 4, x = pixel % 600, y = Math.floor(pixel / 600);
          // Raster antialiasing reaches the adjacent pixel; vector bounds above
          // retain the geometric check. resvg draws alpha 1 at x=225 for a
          // circle whose right edge is 224.773 [measured 2026-09-29T02:33:57+10:00:
          // ai-tmp/ai-envelope-probe.mjs, unit=8, query=9, ordinal=4].
          assert.ok(x + 2 >= bounds[0] && y + 2 >= bounds[1] && x - 1 <= bounds[2] && y - 1 <= bounds[3],
            `${kind}: pixel ${x},${y} lies outside ${bounds}`);
          ink++;
        }
        assert.ok(ink > 0);
      }
    }), { seed: 29092, numRuns: 40 });
});

for (const [name, source] of Object.entries({ ...BAG_PROGRAMS, streamops: FORK_CONTINUITY_REGRESSIONS["stdlib-streamops"]! }))
test(`${name}: both cameras contain bag marks and step boundaries stay continuous`, async () => {
  const semantic = await settledSource(source);
  const plan = blocksOf(runOf(semantic, settings), settings);
  const box = (one: { x: number; y: number; width: number; height: number }) => [one.x, one.y, one.width, one.height];
  let checked = 0;
  for (let index = 1; index < semantic.length; index++) {
    const endpoint = blockSceneAt(plan, { index, amount: 1, duration: 0 });
    const staged = new Map(plan.regions[index]!.map(one => [one.key, box(one)]));
    for (const region of endpoint.regions) {
      if ((region.opacity ?? 1) === 0) continue;
      const expected = staged.get(region.key);
      assert.ok(expected !== undefined, `turn ${index}: ${region.key} is drawn but not staged`);
      assert.ok(box(region).every((value, at) => Math.abs(value - expected[at]!) < 1e-9),
        `turn ${index}: ${region.key} moved at a settled endpoint`);
    }
    const previous = blockSceneAt(plan, index === 1 ? null : { index: index - 1, amount: 1, duration: 0 }).view;
    const entering = blockSceneAt(plan, { index, amount: 0, duration: 0 }).view;
    assert.ok(entering.every((value, at) => Math.abs(value - previous[at]!) < 1e-3),
      `turn ${index}: camera changes between steps from ${previous} to ${entering}`);
    for (const amount of [0, 1]) {
      const edge = blockSceneAt(plan, { index, amount, duration: 0 }).view;
      const near = blockSceneAt(plan, { index, amount: amount === 0 ? 1e-8 : 1 - 1e-8, duration: 0 }).view;
      assert.ok(near.every((value, at) => Math.abs(value - edge[at]!) < 1e-3),
        `turn ${index} at ${amount}: camera jumps from ${edge} to ${near}`);
    }
    if (![semantic[index]!, semantic[index - 1]!].some(frame => frame.born.length || frame.verdicts.length)) continue;
    for (const camera of ["turn", "run"] as const) for (const amount of [0, .1, .3, .5, .7, .9, 1]) {
      const sample = { index, amount, duration: 0 };
      const svg = blockDrawingAt(plan, sample, "none", undefined, camera);
      const { view: [left, top, width, height] } = blockSceneAt(plan, sample, camera);
      // The emitted transform and circle are read together: the assertion uses
      // the actual SVG radius and stroke, not the camera's bounds calculation.
      for (const badge of svg.matchAll(/class="mg-verdict-mark"[^>]* transform="translate\(([-.\d]+) ([-.\d]+)\) scale\(([-.\d]+)\)"[^>]*><circle r="([-.\d]+)"[^>]*stroke-width="([-.\d]+)"/g)) {
        const [, x, y, scale, radius, stroke] = badge.map(Number);
        const reach = (radius! + stroke! / 2) * scale!;
        assert.ok(x! - reach >= left - .01 && y! - reach >= top - .01 &&
          x! + reach <= left + width + .01 && y! + reach <= top + height + .01,
        `${camera} turn ${index} at ${amount}: badge ${[x, y, reach]} leaves ${[left, top, width, height]}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 0);
});
