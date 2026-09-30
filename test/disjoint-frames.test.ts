/**
 * Purpose: hold every settled graph frame of the catalog examples and the
 *   recorded programs disjoint: no node of one form covers a node of another, no
 *   node sits inside a drawn box that does not hold it, and no two drawn boxes
 *   overlap unless one holds the other.
 * Assumes: `runOf` lays a run out as the workspace does, under the shipped
 *   settings, and each frame's `containment` names every cell's box, a node
 *   being in its cell's (`holderOf`), and every box's container.
 * Owns resources: one engine per run, through `settledSource`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { holderOf, type Frame, type FrameNode } from "../src/frames.js";
import { NODE_H } from "../src/layout.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

type Edges = readonly [number, number, number, number];

/** Whether two rectangles, as left, top, right, bottom, share more than a unit on both axes. */
function cut(a: Edges, b: Edges): boolean {
  return Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
}

/** The rectangle a node is drawn in. */
function inked(node: FrameNode): Edges {
  const half = (NODE_H * (node.scale ?? 1)) / 2;
  return [node.x - node.width / 2, node.y - half, node.x + node.width / 2, node.y + half];
}

/** Every way one frame breaks disjointness, spelt for the assertion message. */
function collisions(frame: Frame): string[] {
  const parents = frame.containment?.parents ?? {};
  // The renderers draw no box at this opacity or below (src/frames.ts).
  const boxes = (frame.regions ?? []).filter((region) => (region.opacity ?? 1) > 0.02);
  /** A box and every box it sits in, out to the top, drawn or not. */
  const holding = (key: string | undefined): Set<string> => {
    const chain = new Set<string>();
    for (let at = key; at !== undefined && !chain.has(at); at = parents[at]) chain.add(at);
    return chain;
  };
  const found: string[] = [];
  frame.nodes.forEach((node, index) => {
    for (const other of frame.nodes.slice(index + 1)) {
      if (other.cell !== node.cell && cut(inked(node), inked(other))) {
        found.push(`${node.text} in ${node.cell} covers ${other.text} in ${other.cell}`);
      }
    }
  });
  for (const box of boxes) {
    const edges: Edges = [box.x, box.y, box.x + box.width, box.y + box.height];
    for (const node of frame.nodes) {
      if (!holding(holderOf(frame.containment, node)).has(box.key) && cut(inked(node), edges)) {
        found.push(`${node.text} in ${node.cell} is inside ${box.key}, which does not hold it`);
      }
    }
    for (const other of boxes) {
      if (other.key <= box.key || holding(other.key).has(box.key) || holding(box.key).has(other.key)) continue;
      if (cut(edges, [other.x, other.y, other.x + other.width, other.y + other.height])) {
        found.push(`${box.key} overlaps ${other.key}`);
      }
    }
  }
  return found;
}

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS).map(([name, source]): [string, string] => [name, source]),
];

for (const [name, source] of RUNS) {
  test(`${name}: no settled graph frame draws one thing over another it does not hold`, async () => {
    const run = runOf(await settledSource(source));
    const broken = run.frames.flatMap((frame, index) => collisions(frame).map((what) => `frame ${index}: ${what}`));
    assert.deepEqual(broken, []);
  });
}
