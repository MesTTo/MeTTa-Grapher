/**
 * Purpose: hold every settled turn of the block lane disjoint, over the catalog
 *   examples and the recorded programs: no form's blocks cover another form's,
 *   no form sits inside a drawn box that does not hold it, and no two drawn
 *   boxes overlap unless one holds the other, as test/disjoint-frames.test.ts
 *   holds the graph lane.
 * Assumes: `blocksOf` lays a run's blocks out as the workspace does, under the
 *   shipped settings; each turn's `places` names the box every cell is in and
 *   `parents` every box's container [source 2026-09-28T15:00:00+10:00:
 *   src/animation.ts `BlockPlan`].
 * Owns resources: one engine per run, through `settledSource`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { BlockPlan } from "../src/animation.js";
import { pathBounds, structuralPath, type Primitive } from "../src/blocks.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

type Edges = readonly [number, number, number, number];

/** Whether two rectangles, as left, top, right, bottom, share more than a unit on both axes. */
function cut(a: Edges, b: Edges): boolean {
  return Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
}

/** The rectangle a block's backing or a bare atom's room is drawn in; a glyph lies inside one. */
function extent(primitive: Primitive): Edges | null {
  if (primitive.kind === "path") return pathBounds(primitive);
  if (primitive.kind === "hit") return [primitive.x, primitive.y, primitive.x + primitive.w, primitive.y + primitive.h];
  return null;
}

/** Every way one settled turn breaks disjointness, spelt for the assertion message. */
function collisions(plan: BlockPlan, turn: number): string[] {
  const places = plan.places[turn] as ReadonlyMap<string, string>;
  /** A box and every box it sits in, out to the top. */
  const holding = (key: string | undefined): Set<string> => {
    const chain = new Set<string>();
    for (let at = key; at !== undefined && !chain.has(at); at = plan.parents[at]) chain.add(at);
    return chain;
  };
  // Each form's extent, the union of everything it draws.
  const forms = new Map<string, [number, number, number, number]>();
  for (const primitive of plan.primitives[turn] as readonly Primitive[]) {
    const cell = structuralPath(primitive.key)?.[0];
    const edges = extent(primitive);
    if (cell === undefined || edges === null) continue;
    const was = forms.get(cell);
    forms.set(cell, was === undefined ? [...edges] : [
      Math.min(was[0], edges[0]), Math.min(was[1], edges[1]), Math.max(was[2], edges[2]), Math.max(was[3], edges[3]),
    ]);
  }
  const found: string[] = [];
  const drawn = [...forms];
  drawn.forEach(([cell, edges], index) => {
    for (const [other, around] of drawn.slice(index + 1)) {
      if (cut(edges, around)) found.push(`${cell} covers ${other}`);
    }
  });
  const boxes = plan.regions[turn] ?? [];
  for (const box of boxes) {
    const edges: Edges = [box.x, box.y, box.x + box.width, box.y + box.height];
    for (const [cell, around] of drawn) {
      if (!holding(places.get(cell)).has(box.key) && cut(around, edges)) found.push(`${cell} is inside ${box.key}, which does not hold it`);
    }
    for (const other of boxes) {
      if (other.key <= box.key || holding(other.key).has(box.key) || holding(box.key).has(other.key)) continue;
      if (cut(edges, [other.x, other.y, other.x + other.width, other.y + other.height])) found.push(`${box.key} overlaps ${other.key}`);
    }
  }
  return found;
}

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS).map(([name, source]): [string, string] => [name, source]),
];

for (const [name, source] of RUNS) {
  test(`${name}: no settled block turn draws one thing over another it does not hold`, async () => {
    const plan = blocksOf(runOf(await settledSource(source)), DEFAULT_GRAPHER_SETTINGS);
    const broken = plan.primitives.flatMap((_turn, index) => collisions(plan, index).map((what) => `turn ${index}: ${what}`));
    assert.deepEqual(broken, []);
  });
}
