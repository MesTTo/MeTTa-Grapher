/**
 * Purpose: hold every catalog example and recorded program to moving only what
 *   its steps rewrite, as the workspace draws them: a form whose term a step
 *   leaves exactly as it was, and that no binding lands in at that step, is
 *   drawn where it was drawn the step before, node for node.
 * Assumes: the workspace draws a run through one camera for the whole run
 *   (`Camera` "run"), so a node's place in its settled frame is where it is
 *   seen [source: src/workspace/app.ts, every `frameAt` there passes "run"];
 *   `runOf` lays a run out as the workspace does; a form that a binding or a
 *   copy a `match` takes lands in is laid out for the value on the step the
 *   value sets out (`reserveBindings` in src/stage.ts, `reservedWidths` in
 *   src/graph-frames.ts), which is that step's rewrite.
 * Guarantees: fails where settling pulls forms a step does not touch toward
 *   the call being reduced, as d73c5b0 did [tested 2026-09-27T20:19:37+10:00:
 *   against a build of d73c5b0 it fails 14 of its 24 runs, 6 of the 8 catalog
 *   examples among them, collapse's stored equation moving 236.4 units at step
 *   25]; every run of this tree passes it [tested 2026-09-27T20:34:00+10:00:
 *   node --test build/test/untouched-forms.test.js].
 * Owns resources: one engine per run, through `settledSource` [source:
 *   test/programs.ts `settledSource`, which disposes it however the reduction
 *   ends].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { FrameNode } from "../src/frames.js";
import { text } from "../src/engine.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { bindingGroups, cellsOf, fetchGroups } from "../src/regions.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** Each form's cell and the term it holds on one settled frame. */
function terms(semantic: ReductionFrame): Map<string, string> {
  return new Map(cellsOf(semantic).map((cell, at) => [cell, text(semantic.frontier[at]!)]));
}

/** Which form one node belongs to. */
function cellOf(node: FrameNode): string {
  return node.cell || node.slot || (node.key.split(".")[0] as string);
}

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS).map(([name, source]): [string, string] => [name, source]),
];

/** How many nodes of untouched forms the runs held, so the check is known to have checked something. */
let held = 0;

for (const [name, source] of RUNS) {
  test(`${name}: a form a step does not touch stays where it was drawn`, async () => {
    const semantic = await settledSource(source);
    const frames = runOf(semantic).frames;
    const moved: string[] = [];
    for (let step = 1; step < semantic.length; step += 1) {
      const was = terms(semantic[step - 1]!);
      const now = terms(semantic[step]!);
      const landing = new Set([
        ...bindingGroups(semantic[step]!),
        ...fetchGroups(semantic[step]!, semantic[step + 1]).transfers,
      ].map((group) => group.into));
      const untouched = new Set([...now].filter(([cell, term]) => was.get(cell) === term && !landing.has(cell)).map(([cell]) => cell));
      const before = new Map(frames[step - 1]!.nodes.map((node) => [node.key, node]));
      for (const node of frames[step]!.nodes) {
        const cell = cellOf(node);
        const old = before.get(node.key);
        if (!untouched.has(cell) || old === undefined || cellOf(old) !== cell) continue;
        held += 1;
        const distance = Math.hypot(node.x - old.x, node.y - old.y);
        if (distance > 1e-9) moved.push(`step ${step}: ${node.text} in ${cell} moved ${distance.toFixed(1)}`);
      }
    }
    assert.deepEqual(moved, []);
  });
}

test("the runs hold untouched forms to check at all", () => {
  assert.ok(held > 1000, `only ${held} nodes of untouched forms were checked`);
});
