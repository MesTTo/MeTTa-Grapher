/** Purpose: check rewrite identity, causal ancestry and visible region containment.
 * Owns resources: the TSMeTTa engine is disposed after each live-program check.
 * [tested: node --test build/test/rewrite-containment.test.js; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { open } from "../src/engine.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { runOf, frameAt } from "../src/workspace/run.js";
import { drawingStep } from "../src/workspace/model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { programRegions } from "../src/regions.js";
import { DEPARTURE, interpolate, prepareFrame, type Frame, type FrameNode } from "../src/frames.js";
import fc from "fast-check";
import { real } from "./arbitraries.js";

test("a removed parent finishes before its promoted subtree moves or reconnects", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 20 }), real(0, DEPARTURE), (depth, amount) => {
    const node = (key: string, parent: string | null, x: number, y: number): FrameNode => ({
      key, parent, x, y, text: key, role: "symbol", width: 26, fill: "#ffffff", border: "#000000", borderOpacity: 1,
      textColor: "#000000", hollow: false, active: true, control: false, label: "", leaf: false,
    });
    const ancestor = node("grandparent", null, 0, 0);
    const parent = node("removed", ancestor.key, 40, 40);
    const children = Array.from({ length: depth }, (_, i) => node(`child${i}`, i === 0 ? parent.key : `child${i - 1}`, 80, 80 + i * 40));
    const make = (nodes: FrameNode[]): Frame => ({ nodes, edges: nodes.filter((n) => n.parent !== null).map((n) => ({
      key: `${n.parent}>${n.key}`, a: n.parent!, b: n.key, colorA: "#ffffff", colorB: "#ffffff",
    })), viewport: { panX: 0, panY: 0, scale: 1 } });
    const before = prepareFrame(make([ancestor, parent, ...children]));
    const after = prepareFrame(make([ancestor, ...children.map((n, i) => ({ ...n, parent: i === 0 ? ancestor.key : n.parent ?? null, x: 40, y: n.y - 40 }))]));
    const frame = interpolate(before, after, amount);
    for (const child of children) {
      const drawn = frame.nodes.find((n) => n.key === child.key)!;
      assert.equal(drawn.x, child.x); assert.equal(drawn.y, child.y);
    }
    assert.ok(!frame.edges.some((edge) => edge.x1 === ancestor.x && edge.y1 === ancestor.y && edge.x2 === children[0]!.x));
    const boundary = interpolate(before, after, DEPARTURE + 1e-7, undefined, 1.1);
    for (const child of children) {
      const drawn = boundary.nodes.find((n) => n.key === child.key)!;
      assert.ok(Math.hypot(drawn.x - child.x, drawn.y - child.y) < .001, "different clocks stay continuous at the handoff");
    }
    const forward = interpolate(before, after, .8);
    interpolate(before, after, 1);
    interpolate(before, after, .1);
    assert.deepEqual(interpolate(before, after, .8), forward, "reverse seeking has no timeline state");
    const final = interpolate(before, after, 1);
    assert.ok(!final.nodes.some((n) => n.key === parent.key));
    for (const n of after.slots) assert.equal(final.nodes.find((p) => p.key === n.key)!.y, n.y);
  }), { seed: 926, numRuns: 100 });
});

test("an instantiated rule body keeps every identity when replacing a nested redex", async () => {
  const engine = await open();
  try {
    for (let depth = 0; depth <= 5; depth++) {
      const call = "(outer 7 ".repeat(depth) + "(f 3)" + ")".repeat(depth);
      const run = runOf(reduceWorkspace(engine, `(= (f $x) (inner $x (pair $x 9)))\n!${call}`, () => {}));
      const index = run.semantic.findIndex((f) => f.redexes.length > 0);
      assert.ok(index > 0);
      const first = run.frames[index - 1]!;
      const second = run.frames[index]!;
      const body = first.nodes.filter((n) => n.cell?.includes("~m") && n.at?.[0] === 2);
      assert.ok(body.length > 0);
      for (const node of body) {
        const next = second.nodes.find((n) => n.key === node.key);
        assert.ok(next, `${node.text} lost identity at nesting depth ${depth}`);
        assert.equal(next.text, node.text);
      }
    }
  } finally { engine.dispose(); }
});

test("nested equation nodes drawn whole stay inside their rule and space in every drawing", async () => {
  // A node fading in or out holds its box by how much of it is drawn, which is
  // what keeps a box from jumping as the node appears or goes; a box that
  // held a 3%-opaque node whole also let go of it at once. The fading case is
  // held by the properties in test/space-boxes.test.ts.
  // A node changing boxes is held by the box holding both of them, and a rule
  // instance a step bears starts in its stored equation's box, as interpolate
  // in src/frames.ts fits them: held to the box it lands in, the lifted copy of
  // (dbl $x) failed at drawing 14 while it still stood on its equation, once
  // rules were born from their equations (6ddab24) [assumed
  // 2026-10-06T14:23:09+11:00, not run on this commit].
  const engine = await open();
  try {
    const run = runOf(reduceWorkspace(engine, "(= (dbl $x) (* 2 $x))\n(= (quad $x) (dbl (dbl $x)))\n!(quad 3)", () => {}));
    const ownership = programRegions(run.semantic);
    const parents = new Map<string, string>();
    for (const root of ownership.regions) for (const region of root.walk()) for (const child of region.children) parents.set(child.key, region.key);
    const holding = (key: string): string[] => {
      const chain: string[] = [];
      for (let at: string | undefined = key; at !== undefined && !chain.includes(at); at = parents.get(at)) chain.push(at);
      return chain;
    };
    let checked = 0;
    for (let drawing = 0; drawing < run.count; drawing++) {
      const turn = drawingStep(run, drawing);
      const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      const slots = new Map([...run.frames[Math.max(0, turn - 1)]!.nodes, ...run.frames[turn]!.nodes].map((n) => [n.key, n]));
      const before = ownership.places[Math.max(0, turn - 1)]!, after = ownership.places[turn]!;
      const bag = run.frames[turn]!.bag;
      const born = new Map([...bag?.fired ?? [], ...bag?.born ?? []].map((one) => [one.cell, one.from] as const));
      const boxOf = (cell: string): string | undefined => {
        const was = before.get(cell) ?? before.get(born.get(cell) ?? ""), now = after.get(cell) ?? was;
        return was === undefined || now === undefined || was === now ? now : holding(now).find((box) => holding(was).includes(box));
      };
      const regions = new Map(frame.regions.map((r) => [r.key, r]));
      for (const node of frame.nodes) {
        const box = boxOf(slots.get(node.key)!.cell!);
        const region = box === undefined ? undefined : regions.get(box);
        if (!region || (region.opacity ?? 1) < .02 || node.opacity < 1) continue;
        for (const [dx, dy] of node.points) {
          assert.ok(node.x + dx >= region.x - 1e-6 && node.x + dx <= region.x + region.width + 1e-6 &&
            node.y + dy >= region.y - 1e-6 && node.y + dy <= region.y + region.height + 1e-6,
          `drawing ${drawing}: ${node.key} escapes ${region.key}`);
        }
        checked++;
      }
      const self = regions.get("space:&self")!;
      for (const region of frame.regions.filter((r) => (r.opacity ?? 1) > .02)) {
        const { panX, panY, scale } = frame.viewport;
        assert.ok(panX + scale * region.x >= -1e-6 && panY + scale * region.y >= -1e-6 &&
          panX + scale * (region.x + region.width) <= frame.stage.width + 1e-6 &&
          panY + scale * (region.y + region.height) <= frame.stage.height + 1e-6,
        `drawing ${drawing}: camera clips ${region.key}`);
      }
      // A rule box drawn whole is inside its space; one fading in or out is held
      // by how much of it is drawn, as a node is.
      for (const rule of frame.regions.filter((r) => r.style === "rule" && (r.opacity ?? 1) >= 1)) {
        assert.ok(rule.x >= self.x - 1e-6 && rule.y >= self.y - 1e-6 &&
          rule.x + rule.width <= self.x + self.width + 1e-6 && rule.y + rule.height <= self.y + self.height + 1e-6,
        `drawing ${drawing}: rule escapes its space`);
      }
    }
    assert.ok(checked > 100);
  } finally { engine.dispose(); }
});
