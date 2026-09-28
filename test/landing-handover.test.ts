/**
 * Purpose: hold the graph view's hand-over from a value's travelling copy to
 *   the nodes it lands as, over every drawing of the catalog examples: in the
 *   step after a value lands, the copy drawn over each node it lands as keeps
 *   the value whole, so a landed value never fades out and back in.
 * Assumes: a drawing's transition is `sampleAt`'s, into the frame its index
 *   names; a value's copy lands as the nodes under its record's landing span
 *   in the frame after, and is drawn over them at its placement's
 *   `tokenOpacity` [source 2026-09-28T15:36:16+10:00: src/workspace/model.ts
 *   `sampleAt`, src/frames.ts `interpolate`, the step after a transfer].
 * Owns resources: one engine per run, through `settledSource`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { beneathSpan } from "../src/binding-drawing.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt } from "../src/workspace/model.js";
import { frameAt, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

/** How strong one layer drawn over another leaves what both draw: alpha compositing's "over". */
const over = (top: number, below: number): number => top + below * (1 - top);

/** How many landings the examples' tests checked, so the property is known to have been exercised. */
let checked = 0;

for (const example of CATALOG) {
  test(`the ${example.id} example: a landed value is drawn whole while it hands over to its nodes`, async () => {
    const run = runOf(await settledSource(example.source));
    const faint: string[] = [];
    let landings = 0;
    for (let drawing = 1; drawing < run.count; drawing += 1) {
      const sample = sampleAt(run, drawing);
      if (sample === null) continue;
      const before = run.frames[sample.index - 1];
      const after = run.frames[sample.index];
      if (before === undefined || after === undefined || (after.substitutions ?? []).length > 0) continue;
      const drawn = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS, "run");
      for (const record of before.substitutions ?? []) {
        if (record.drawing === undefined || record.targetPath === undefined || record.into === undefined) continue;
        const landing = record.landingPath ?? record.targetPath;
        const landed = new Set(after.nodes
          .filter((node) => node.cell === record.into && beneathSpan(node.at ?? [], [], landing, record.landingRun))
          .map((node) => node.key));
        if (landed.size === 0) continue;
        landings += 1;
        const copy = drawn.substitutions.find((placement) =>
          placement.targetKey === record.targetKey && placement.sourceKey === record.sourceKey)?.tokenOpacity ?? 0;
        for (const node of drawn.nodes) {
          if (!landed.has(node.key)) continue;
          const strength = over(copy, node.opacity);
          if (strength < 0.98) faint.push(`drawing ${drawing}: ${node.key} at ${strength.toFixed(2)}, copy ${copy.toFixed(2)} over ${node.opacity.toFixed(2)}`);
        }
      }
    }
    checked += landings;
    assert.deepEqual(faint, []);
  });
}

test("the hand-over is checked on some landing", () => {
  assert.ok(checked > 0, "no example landed a value");
});
