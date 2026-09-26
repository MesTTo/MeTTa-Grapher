/**
 * Purpose: hold every drawing the canvas plays to changing gradually: no node
 *   or block appears, disappears, or changes its opacity by more than half
 *   between two consecutive drawings, in either lane, the drawings where one
 *   step ends and the next begins included, so nothing is drawn in fewer than
 *   two frames.
 * Assumes: `runOf` paces a run as the workspace does, by time alone, and the
 *   workspace draws it through the run's camera [source
 *   2026-09-27T09:16:12+10:00: src/workspace/run.ts `runOf`, `frameAt` and
 *   `blockAt`, and src/workspace/app.ts, which draws a card with the "run"
 *   camera].
 * Owns resources: one engine per run, through `settledSource`, which disposes
 *   it however the run ends [source 2026-09-27T09:16:12+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Primitive } from "../src/blocks.js";
import type { Placement } from "../src/frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blockAt, frameAt, runOf } from "../src/workspace/run.js";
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

/**
 * Every cut between two consecutive block drawings. A block is keyed by its
 * kind and the identity a transition pairs it by. One key drawn twice, a value
 * travelling while the copy it becomes waits hidden where it lands, is matched
 * nearest first and, between two as near, the one drawn as strongly first, so
 * a hidden copy is never taken for the block that is seen.
 */
function blockCuts(was: readonly Primitive[], now: readonly Primitive[], drawing: number): string[] {
  const byKey = (blocks: readonly Primitive[]): Map<string, Primitive[]> => {
    const found = new Map<string, Primitive[]>();
    for (const block of blocks) {
      const key = `${block.kind}:${block.identity === "" ? block.key : block.identity}`;
      found.set(key, [...(found.get(key) ?? []), block]);
    }
    return found;
  };
  const before = byKey(was), after = byKey(now);
  const found: string[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key) ?? [], b = after.get(key) ?? [];
    const pairs = a
      .flatMap((x) => b.map((y) => [Math.hypot(x.x - y.x, x.y - y.y), Math.abs(x.opacity - y.opacity), x, y] as const))
      .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const usedA = new Set<Primitive>(), usedB = new Set<Primitive>();
    for (const [, change, x, y] of pairs) {
      if (usedA.has(x) || usedB.has(y)) continue;
      usedA.add(x); usedB.add(y);
      if (change > CUT) found.push(`drawing ${drawing}: ${key} from ${x.opacity.toFixed(2)} to ${y.opacity.toFixed(2)}`);
    }
    for (const x of a) if (!usedA.has(x) && x.opacity > CUT) found.push(`drawing ${drawing}: ${key} went from ${x.opacity.toFixed(2)}`);
    for (const y of b) if (!usedB.has(y) && y.opacity > CUT) found.push(`drawing ${drawing}: ${key} came at ${y.opacity.toFixed(2)}`);
  }
  return found;
}

test("a block that vanishes or jumps in opacity is a cut, and a hidden copy where it stands is not", () => {
  const block = (identity: string, opacity: number, x = 0): Primitive =>
    ({ kind: "text", key: `t:[${identity}]`, identity, opacity, x, y: 0, text: identity } as unknown as Primitive);
  assert.deepEqual(blockCuts([block("a", 1)], [], 7), ["drawing 7: text:a went from 1.00"]);
  assert.deepEqual(blockCuts([block("a", 0.9)], [block("a", 0.2)], 7), ["drawing 7: text:a from 0.90 to 0.20"]);
  assert.deepEqual(blockCuts([block("a", 0), block("a", 1)], [block("a", 1)], 7), []);
  assert.deepEqual(blockCuts([block("a", 1)], [block("a", 0.6, 40)], 7), []);
});

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
];

for (const [name, source] of RUNS) {
  test(`${name}: no node or block is cut in or out between two drawings`, async () => {
    const run = runOf(await settledSource(source), settings);
    // What the block lane draws, less the editor's hit targets, which are laid
    // over a settled drawing alone and never seen.
    const blocks = (drawing: number): readonly Primitive[] => {
      let drawn: readonly Primitive[] = [];
      blockAt(run, drawing, settings, "none", (primitives) => { drawn = primitives; }, "run");
      return drawn.filter((primitive) => primitive.kind !== "hit");
    };
    const found: string[] = [];
    let was = frameAt(run, 0, settings, "run").nodes;
    let wasBlocks = blocks(0);
    for (let drawing = 1; drawing < run.count; drawing++) {
      const now = frameAt(run, drawing, settings, "run").nodes;
      const nowBlocks = blocks(drawing);
      found.push(...cuts(was, now, drawing));
      found.push(...blockCuts(wasBlocks, nowBlocks, drawing));
      was = now;
      wasBlocks = nowBlocks;
    }
    assert.deepEqual(found.slice(0, 8), []);
  });
}
