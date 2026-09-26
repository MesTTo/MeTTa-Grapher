/**
 * Purpose: hold every drawing the canvas plays to changing gradually: no node
 *   appears, disappears, or changes its opacity by more than half between two
 *   consecutive drawings, the drawings where one step ends and the next begins
 *   included, so nothing is drawn in fewer than two frames.
 * Assumes: `runOf` paces a run as the workspace does, by time alone, and the
 *   workspace draws it through the run's camera.
 * Owns resources: one engine per run, through `settledSource`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Placement } from "../src/frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { frameAt, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** A cut: more than this share of a node's opacity between two drawings. */
const CUT = 0.5;

/** Every cut between two consecutive drawings, spelt for the assertion message. */
function cuts(was: readonly Placement[], now: readonly Placement[], drawing: number): string[] {
  const byKey = (nodes: readonly Placement[]): Map<string, Placement[]> => {
    const found = new Map<string, Placement[]>();
    for (const node of nodes) found.set(node.key, [...(found.get(node.key) ?? []), node]);
    return found;
  };
  const before = byKey(was), after = byKey(now);
  const went: Placement[] = [], came: Placement[] = [];
  const found: string[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    // A key drawn twice is a node leaving and one arriving under it: pair the
    // nearest first, and what is left over went or came.
    const a = before.get(key) ?? [], b = after.get(key) ?? [];
    const pairs = a.flatMap((x) => b.map((y) => [Math.hypot(x.x - y.x, x.y - y.y), x, y] as const)).sort((p, q) => p[0] - q[0]);
    const usedA = new Set<Placement>(), usedB = new Set<Placement>();
    for (const [, x, y] of pairs) {
      if (usedA.has(x) || usedB.has(y)) continue;
      usedA.add(x); usedB.add(y);
      if (Math.abs(y.opacity - x.opacity) > CUT) found.push(`drawing ${drawing}: ${key} from ${x.opacity.toFixed(2)} to ${y.opacity.toFixed(2)}`);
    }
    went.push(...a.filter((x) => !usedA.has(x) && x.opacity > CUT));
    came.push(...b.filter((y) => !usedB.has(y) && y.opacity > CUT));
  }
  // A node renamed where a step ends is one node: the same text in the same place.
  const same = (x: Placement, y: Placement): boolean =>
    Math.hypot(x.x - y.x, x.y - y.y) < 1 && x.label === y.label && JSON.stringify(x.texts.map((t) => t.text)) === JSON.stringify(y.texts.map((t) => t.text));
  for (const x of went) {
    const at = came.findIndex((y) => same(x, y));
    if (at >= 0) { came.splice(at, 1); continue; }
    found.push(`drawing ${drawing}: ${x.key} went from ${x.opacity.toFixed(2)}`);
  }
  for (const y of came) found.push(`drawing ${drawing}: ${y.key} came at ${y.opacity.toFixed(2)}`);
  return found;
}

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
];

for (const [name, source] of RUNS) {
  test(`${name}: no node is cut in or out between two drawings`, async () => {
    const run = runOf(await settledSource(source), settings);
    const found: string[] = [];
    let was = frameAt(run, 0, settings, "run").nodes;
    for (let drawing = 1; drawing < run.count; drawing++) {
      const now = frameAt(run, drawing, settings, "run").nodes;
      found.push(...cuts(was, now, drawing));
      was = now;
    }
    assert.deepEqual(found.slice(0, 8), []);
  });
}
