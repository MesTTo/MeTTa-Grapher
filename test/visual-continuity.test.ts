/** Purpose: preserve layout ownership, body identity and projected ink through rewrites.
 * Owns resources: live TSMeTTa engines are disposed after each check.
 * [tested 2026-09-27T03:05:04+10:00: node --test build/test/visual-continuity.test.js]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { reductionGraphFrames } from "../src/graph-frames.js";
import { stillDrawings } from "../src/stage.js";
import { blockStage, blockDrawingAt } from "../src/animation.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import type { Frame, FrameNode } from "../src/frames.js";
import { interpolate, graphFrameSvg } from "../src/frames.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { stepDrawings } from "../src/workspace/model.js";
import { settledSource } from "./programs.js";
import { inkOpacities, opacityCuts, svgInk } from "./svg-ink.js";
import { FORK_CONTINUITY_REGRESSIONS } from "./drawing-regressions.js";

test("a handed source, forwarded fitted value and retained outline keep their paint at the following step's opening", async () => {
  const run = runOf(await settledSource(FORK_CONTINUITY_REGRESSIONS["stdlib-minimal-metta"]), settings);
  const plan = blocksOf(run, settings);
  for (const [lane, step] of [["blocks", 12], ["blocks", 15], ["graph", 23]] as const) {
    const draw = (index: number, amount: number) => inkOpacities(lane === "blocks"
      ? blockDrawingAt(plan, { index, amount, duration: 0 })
      : graphFrameSvg(interpolate(run.prepared[index - 1]!, run.prepared[index]!, amount), run.width, run.height));
    const before = draw(step - 1, 1), after = draw(step, 0);
    for (const key of new Set([...before.keys(), ...after.keys()]))
      assert.ok(Math.abs((before.get(key) ?? 0) - (after.get(key) ?? 0)) <= .004,
        `${lane} step ${step} ${key}: ${before.get(key) ?? 0} -> ${after.get(key) ?? 0}`);
  }
});

test("sorting departures fade their shadows, hatches and lettering masks with their source ink", async () => {
  const source = CATALOG.find(one => one.id === "stdlib-sorting-and-deduplication")!.source;
  const run = runOf(await settledSource(source), settings), blocks = blocksOf(run, settings);
  // The user's UI drawings 768/769 straddle these two actual disappearances:
  // the graph's .02 visibility cut, and the block mask's zero-alpha removal.
  for (const [lane, boundary] of [["graph", .441], ["blocks", .45]] as const) {
    const strengths = (progress: number): Map<string, number> => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 52; i++) {
        const mid = (lo + hi) / 2;
        if (settings.progressCurve.at(mid) < progress) lo = mid; else hi = mid;
      }
      const svg = lane === "graph"
        ? graphFrameSvg(interpolate(run.prepared[25]!, run.prepared[26]!, progress), run.width, run.height)
        : blockDrawingAt(blocks, { index: 26, amount: (lo + hi) / 2, duration: 0 });
      const weights = new Map<string, number>();
      for (const ink of svgInk(svg)) {
        let at = ink.element;
        let kind = "";
        while (at !== null && at.nodeType === 1) {
          if (at.tagName === "mask") { kind = "lettering mask"; break; }
          const name = at.getAttribute("class") ?? "";
          if (name.startsWith("mg-bag-")) { kind = name; break; }
          at = at.parentNode as typeof at;
        }
        if (kind !== "") weights.set(kind, (weights.get(kind) ?? 0) + ink.opacity);
      }
      return weights;
    };
    const from = boundary - 1e-6, to = boundary + 1e-6;
    assert.deepEqual(opacityCuts(strengths, from, strengths(from), to, strengths(to)), [],
      `${lane}: projected paint remains continuous at ${boundary}`);
  }
  const widths = (amount: number): number[] => {
    let ink: readonly Primitive[] = [];
    blockDrawingAt(blocks, { index: 26, amount, duration: 0 }, "none", one => { ink = one; });
    return ["h3~r58:c118", "h3~r58:c123", "h3~r58:c128"].map(cell => {
      const pill = ink.find(one => one.kind === "path" && one.key.startsWith("b:") && structuralPath(one.key)?.join() === cell)!;
      assert.ok(pill);
      return pill.w;
    });
  };
  fc.assert(fc.property(fc.double({ min: .46, max: .51, noNaN: true }), amount => {
    const a = widths(amount - 1e-7), b = widths(amount + 1e-7);
    a.forEach((width, index) => assert.ok(Math.abs(width - b[index]!) < .001,
      `the answer pill has a width discontinuity at ${amount}`));
  }), { seed: 2958, numRuns: 80 });
});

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
    const held = stillDrawings([before, after]);
    assert.deepEqual(held.get("call")?.get(1)?.get("caller"), held.get("call")?.get(0)?.get("caller"),
      "only survivors already owned by this cell anchor it");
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

test("a hole a value was carried into stays hidden while the rewrite that follows replaces it", async () => {
  // The step that carries a value ends with its hole hidden under the value.
  // Shown again in the next step, runtime's $result flashed back at full
  // strength and faded out under the value that had already landed on it.
  for (const example of CATALOG) {
    const run = runOf(await settledSource(example.source), settings);
    for (let step = 1; step < run.prepared.length; step++) {
      const first = run.prepared[step - 1]!, second = run.prepared[step]!;
      if (second.substitutions.length > 0) continue;
      const staying = new Set(second.slots.map((slot) => slot.key));
      // Only a transfer carries a value into a hole: a probe goes out to a
      // pattern and comes back, and the pattern is dropped as a row is.
      const holes = first.substitutions
        .filter((record) => record.drawing && record.phase === "transfer" && !staying.has(record.targetKey))
        .map((record) => record.targetKey);
      for (const drawing of holes.length > 0 ? stepDrawings(run, step).slice(1) : []) {
        const shown = new Map(frameAt(run, drawing, settings, "run").nodes.map((node) => [node.key, node]));
        for (const key of holes) {
          assert.equal(shown.get(key)?.opacity, undefined, `${example.id} drawing ${drawing}: ${key} is drawn after a value landed on it`);
        }
      }
    }
  }
});
