/**
 * Purpose: hold every drawn block primitive to the path its key spells, so the
 *   path a primitive carries from `makePrimitive` never goes stale through a
 *   copy that is given another key.
 * Assumes: the recorded programs exercise the block lane's births, carries,
 *   landings, firings and rewrites [source 2026-09-30T10:49:36+10:00:
 *   test/programs.ts PROGRAMS, the .metta files under test/fixtures/programs].
 * Owns resources: one engine per program, through `settledSource`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { blockDrawingAt } from "../src/animation.js";
import { blockBindingDrawing } from "../src/binding-drawing.js";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { sampleAt } from "../src/workspace/model.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

for (const [name, source] of Object.entries(PROGRAMS)) {
  test(`${name}: every block primitive drawn at every drawing carries the path its key spells`, async () => {
    const run = runOf(await settledSource(source), settings);
    const plan = blocksOf(run, settings);
    const wrong: string[] = [];
    const check = (primitives: readonly Primitive[], where: string): void => {
      for (const one of primitives) {
        if (JSON.stringify(one.at) !== JSON.stringify(structuralPath(one.key))) {
          wrong.push(`${where}: ${one.key} carries ${JSON.stringify(one.at)}`);
        }
      }
    };
    plan.primitives.forEach((turn, index) => {
      check(turn, `turn ${index}`);
      // The ink a binding carries is each subtree's primitives given keys
      // relative to it, so it is checked for every subtree the turn draws.
      for (const one of turn) {
        if (one.kind !== "text" || one.at === null || one.at.length < 1) continue;
        const drawing = blockBindingDrawing(turn, one.at[0]!, one.at.slice(1).map(Number));
        if (drawing !== null) check(drawing.ink, `turn ${index} binding ${one.key}`);
      }
    });
    for (let drawing = 0; drawing < run.count; drawing++) {
      blockDrawingAt(plan, sampleAt(run, drawing), undefined, (ink) => check(ink, `drawing ${drawing}`));
    }
    assert.deepEqual(wrong.slice(0, 8), []);
  });
}
