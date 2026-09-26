/** Purpose: preserve layout ownership and body identity across executable rewrites.
 * Owns resources: live TSMeTTa engines are disposed after each check.
 * [tested 2026-09-27T03:05:04+10:00: node --test build/test/visual-continuity.test.js]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { anchored, reductionGraphFrames } from "../src/graph-frames.js";
import { blockStage } from "../src/animation.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import type { Frame, FrameNode } from "../src/frames.js";

test("a transferred body cannot pull its new caller back to the rule box", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 100, max: 600 }), (count, distance) => {
    const node = (key: string, cell: string, x: number): FrameNode => ({
      key, cell, x, y: 100, text: key, role: "symbol", width: 26, fill: "#ffffff", border: "#000000",
      borderOpacity: 1, textColor: "#000000", hollow: false, active: true, control: false, label: "", leaf: true,
    });
    const body = Array.from({ length: count }, (_, i) => node(`body${i}`, "rule", 800 + i));
    const frame = (nodes: FrameNode[]): Frame => ({ nodes, edges: [], viewport: { panX: 0, panY: 0, scale: 1 },
      regions: [{ key: "space", style: "space", x: 0, y: 0, width: 2000, height: 1000 }] });
    const before = frame([node("caller", "call", 100), ...body]);
    const after = frame([node("caller", "call", 100), ...body.map(n => ({ ...n, cell: "call", x: n.x - distance }))]);
    anchored([before, after], [new Map(), new Map([["call", "space"]])]);
    assert.equal(after.nodes[0]!.x, 100, "only survivors already owned by this cell anchor it");
  }), { seed: 924, numRuns: 50 });
});

test("duplicate trace evidence does not change a replacement in either view", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, readFileSync("examples/collapse.metta", "utf8"), () => {}).slice(0, 5);
    const unique = semantic.map(f => ({ ...f, redexes: [...new Map(f.redexes.map(r => [JSON.stringify(r), r])).values()] }));
    const graph = (frames: typeof unique) => reductionGraphFrames(frames, settings.substitutionMotion);
    const expectedGraph = graph(unique);
    const expectedBlocks = blockStage(unique);
    fc.assert(fc.property(fc.integer({ min: 1, max: 8 }), repeats => {
      const repeated = unique.map(f => ({ ...f, redexes: f.redexes.flatMap(r => Array.from({ length: repeats }, () => r)) }));
      assert.deepEqual(graph(repeated), expectedGraph, "one destination stays one destination regardless of repeated evidence");
      assert.deepEqual(blockStage(repeated), expectedBlocks, "Blocks uses the same replacement identity rule");
    }), { seed: 924, numRuns: 8 });
  } finally { engine.dispose(); }
});

for (const name of ["factorial", "collapse"]) test(`${name}: instantiated body survives every immediate rule replacement`, async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, readFileSync(`examples/${name}.metta`, "utf8"), () => {});
    const frames = reductionGraphFrames(semantic, settings.substitutionMotion);
    let replacements = 0;
    for (let i = 1; i < semantic.length; i++) {
      if (semantic[i - 1]!.kind !== "bind" || semantic[i]!.kind !== "rule") continue;
      const body = frames[i - 1]!.nodes.filter(n => n.cell?.includes("~m") && n.at?.[0] === 2);
      const next = new Map(frames[i]!.nodes.map(n => [n.key, n]));
      for (const node of body) assert.equal(next.get(node.key)?.text, node.text, `turn ${i}: ${node.text} retains identity`);
      replacements++;
    }
    assert.ok(replacements > 0);
  } finally { engine.dispose(); }
});
