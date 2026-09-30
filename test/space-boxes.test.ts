/**
 * Purpose: hold both lanes' boxes to what they hold, and a run drawn through
 *   its own camera still. A box is drawn round its own forms and the
 *   boxes inside it, each weighted by how much of it is drawn, as a continuous
 *   function of those weights that does not depend on their order; a settled
 *   box is exactly that padded extent; a step that leaves everything a box
 *   holds where it was leaves the box where it was at every drawing; and the
 *   run's camera frames every drawing of both lanes with one view that shows
 *   every settled frame whole. In the block lane a block drawn whole is inside
 *   its box at every drawing and a settled drawing's boxes are the staged ones.
 * Assumes: `runOf` lays a run out as the workspace does, under the shipped
 *   settings, and each settled frame's `containment` names every node's box
 *   and every box's container [source 2026-09-29T01:04:43+10:00:
 *   src/workspace/run.ts runOf and src/frames.ts Frame.containment].
 * Owns resources: one engine per run, through `settledSource`.
 * [source 2026-09-29T01:04:43+10:00: test/programs.ts settledSource disposes in finally]
 * Guarantees: a step's eligible still boxes share each interpolated drawing;
 *   newborn cells remain moving even when their flat positions agree
 *   [source 2026-09-29T00:52:39+10:00: 044b96d test/space-boxes.test.ts,
 *   the lifting premise; frameAt in src/workspace/run.ts depends on drawing].
 *   A new copy starts in its recorded origin's box and shares only common
 *   ancestors with its destination during travel [source
 *   2026-09-29T19:09:21+10:00: src/bag-drawing.ts BagFrame].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { blockDrawingAt, blockSceneAt } from "../src/animation.js";
import { pathBounds, structuralPath, type Primitive } from "../src/blocks.js";
import { boxRound } from "../src/field.js";
import { fitRegions, holderOf, interpolate, prepareFrame, type Frame, type Region } from "../src/frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { extentOf } from "../src/stage.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blockSceneOf, blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { sampleAt, settled, stepDrawings } from "../src/workspace/model.js";
import { PROGRAMS, settledSource } from "./programs.js";
import { real } from "./arbitraries.js";

type Edges = [number, number, number, number];

const edgesOf = (region: Region): Edges => [region.x, region.y, region.x + region.width, region.y + region.height];
const hull = (a: Edges | null, b: Edges): Edges =>
  a === null ? [...b] : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const within = (inner: Edges, outer: Edges, slack = 1e-6): boolean =>
  inner[0] >= outer[0] - slack && inner[1] >= outer[1] - slack && inner[2] <= outer[2] + slack && inner[3] <= outer[3] + slack;

// ------------------------------------------------------------ fitRegions alone

/** A forest of up to four boxes, each naming an earlier one as its container or none. */
const forest = fc.array(
  fc.record({
    x: fc.integer({ min: -300, max: 300 }),
    y: fc.integer({ min: -300, max: 300 }),
    width: fc.integer({ min: 0, max: 200 }),
    height: fc.integer({ min: 0, max: 200 }),
    parent: fc.nat(),
    opacity: fc.oneof(fc.constant(1), real(0, 1)),
  }),
  { minLength: 1, maxLength: 4 },
).map((rows) => {
  const regions: Region[] = rows.map((row, index) => ({
    key: `r${index}`, style: "space", x: row.x, y: row.y, width: row.width, height: row.height, opacity: row.opacity,
  }));
  const parents: Record<string, string> = {};
  rows.forEach((row, index) => {
    if (index > 0 && row.parent % 2 === 0) parents[`r${index}`] = `r${row.parent % index}`;
  });
  return { regions, parents };
});

/** What the boxes hold: ink rectangles, each owned by a box or by none, at a weight. */
const held = (count: number) => fc.array(
  fc.tuple(
    fc.option(fc.nat({ max: count - 1 }), { nil: undefined }),
    fc.integer({ min: -400, max: 400 }),
    fc.integer({ min: -400, max: 400 }),
    fc.integer({ min: 0, max: 120 }),
    fc.integer({ min: 0, max: 60 }),
    real(0, 1),
  ).map(([owner, x, y, w, h, weight]) =>
    [owner === undefined ? undefined : `r${owner}`, [x, y, x + w, y + h] as Edges, weight] as const),
  { maxLength: 8 },
);

const scene = forest.chain((boxes) => fc.record({
  boxes: fc.constant(boxes),
  contents: held(boxes.regions.length),
  hug: fc.boolean(),
}));

const fitted = (s: { boxes: { regions: Region[]; parents: Record<string, string> }; contents: readonly (readonly [string | undefined, Edges, number])[]; hug: boolean }) =>
  new Map(fitRegions(s.boxes.regions, s.boxes.parents, s.contents, s.hug).map((region) => [region.key, edgesOf(region)]));

test("a box does not depend on the order what it holds is listed in", () => {
  fc.assert(fc.property(scene, (s) => {
    assert.deepEqual(fitted({ ...s, contents: [...s.contents].reverse() }), fitted(s));
  }), { seed: 927, numRuns: 400 });
});

test("an item drawn whole is inside its box and every box holding that one, however those fade", () => {
  fc.assert(fc.property(scene, (s) => {
    const boxes = fitted(s);
    for (const [owner, edges, weight] of s.contents) {
      if (owner === undefined || weight < 1) continue;
      const inner: Edges = boxRound(edges) as Edges;
      for (let at: string | undefined = owner; at !== undefined; at = s.boxes.parents[at]) {
        assert.ok(within(inner, boxes.get(at)!), `${at} holds ${inner.join(",")}`);
      }
    }
  }), { seed: 927, numRuns: 400 });
});

test("an item that is not drawn at all changes no box", () => {
  fc.assert(fc.property(scene, fc.array(fc.tuple(fc.nat(), fc.integer({ min: -900, max: 900 })), { maxLength: 4 }), (s, extra) => {
    const ghosts = extra.map(([owner, at]) =>
      [`r${owner % s.boxes.regions.length}`, [at, at, at + 50, at + 20] as Edges, 0] as const);
    assert.deepEqual(fitted({ ...s, contents: [...s.contents, ...ghosts] }), fitted(s));
  }), { seed: 927, numRuns: 400 });
});

test("a box moves continuously with how much of an item is drawn", () => {
  // Changing one weight by delta moves no edge by more than delta times the
  // widest reach in the scene: a box that let go of an item at a threshold
  // moved by the item's whole overhang for a tiny change of weight.
  // The weights are drawn near zero and moved a little, which is where an item
  // appears and disappears and where a cut-off would sit.
  const near = fc.tuple(real(0, 0.1), real(-0.03, 0.03));
  fc.assert(fc.property(scene, fc.nat(), near, (s, pick, [start, step]) => {
    fc.pre(s.contents.length > 0 && !s.hug);
    const index = pick % s.contents.length;
    const [owner, edges] = s.contents[index]!;
    const before = start, weight = Math.min(1, Math.max(0, start + step));
    const base = s.contents.map((item, at) => (at === index ? [owner, edges, before] as const : item));
    const changed = s.contents.map((item, at) => (at === index ? [owner, edges, weight] as const : item));
    const all = [...s.boxes.regions.map(edgesOf), ...s.contents.map(([, e]) => boxRound(e) as Edges)];
    const reach = Math.max(...all.flat()) - Math.min(...all.flat());
    const a = fitted({ ...s, contents: base }), b = fitted({ ...s, contents: changed });
    for (const [key, edges0] of a) {
      const edges1 = b.get(key)!;
      for (let side = 0; side < 4; side++) {
        assert.ok(Math.abs(edges1[side]! - edges0[side]!) <= Math.abs(weight - before) * reach + 1e-6,
          `${key} side ${side} moved ${Math.abs(edges1[side]! - edges0[side]!)} for a weight change of ${Math.abs(weight - before)}`);
      }
    }
  }), { seed: 927, numRuns: 600 });
});

test("a hugging box is exactly what it holds, and keeps its given box only when it holds nothing", () => {
  fc.assert(fc.property(scene, (s) => {
    const whole = { ...s, hug: true, contents: s.contents.map(([owner, edges]) => [owner, edges, 1] as const),
      boxes: { ...s.boxes, regions: s.boxes.regions.map((region) => ({ ...region, opacity: 1 })) } };
    const boxes = fitted(whole);
    for (const region of whole.boxes.regions) {
      let expected: Edges | null = null;
      for (const [owner, edges] of whole.contents) if (owner === region.key) expected = hull(expected, boxRound(edges) as Edges);
      for (const [child, parent] of Object.entries(whole.boxes.parents)) {
        if (parent === region.key) expected = hull(expected, boxRound(boxes.get(child)!) as Edges);
      }
      assert.deepEqual(boxes.get(region.key), expected ?? edgesOf(region), region.key);
    }
  }), { seed: 927, numRuns: 400 });
});

test("a node moving from one box to another pulls on neither while it travels", () => {
  // Counted as the second box's from the step's first drawing, a stored atom
  // still standing in &self stretched two-spaces' &store 306 units at once.
  const shape = { role: "number", width: 24, fill: "#000000", border: "#000000", borderOpacity: 1, textColor: "#ffffff",
    hollow: false, active: false, control: false, label: "", leaf: true } as const;
  const node = (key: string, cell: string, x: number) => ({ ...shape, key, text: key, cell, slot: cell, x, y: 0 });
  const box = (key: string, left: number, right: number): Region => ({ key, style: "space", x: left, y: -60, width: right - left, height: 120 });
  const viewport = { panX: 0, panY: 0, scale: 1 };
  const first: Frame = {
    nodes: [node("a", "h1", 0), node("m", "h1", 100), node("b", "h2", 600)],
    edges: [], viewport,
    regions: [box("space:&self", -60, 160), box("space:&store", 540, 660)],
    containment: { cells: { h1: "space:&self", h2: "space:&store" }, parents: {} },
  };
  const second: Frame = {
    nodes: [node("a", "h1", 0), node("m", "h2", 650), node("b", "h2", 600)],
    edges: [], viewport,
    regions: [box("space:&self", -60, 60), box("space:&store", 540, 710)],
    containment: { cells: { h1: "space:&self", h2: "space:&store" }, parents: {} },
  };
  const before = prepareFrame(first), after = prepareFrame(second);
  for (const amount of [0.05, 0.25, 0.5, 0.75]) {
    const drawn = new Map(interpolate(before, after, amount).regions.map((region) => [region.key, edgesOf(region)]));
    const blended = (key: string): Edges => {
      const a = edgesOf(first.regions!.find((region) => region.key === key)!);
      const b = edgesOf(second.regions!.find((region) => region.key === key)!);
      return a.map((edge, side) => edge + (b[side]! - edge) * amount) as Edges;
    };
    for (const key of ["space:&self", "space:&store"]) {
      const want = blended(key);
      assert.ok(drawn.get(key)!.every((edge, side) => Math.abs(edge - want[side]!) < 1e-6),
        `at ${amount}, ${key} is ${drawn.get(key)!.map((v) => v.toFixed(1))} where the blend of its settled boxes is ${want.map((v) => v.toFixed(1))}`);
    }
  }
});

// ------------------------------------------------------------- whole runs

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
];

/** Each box's own forms and inner boxes as a settled frame states them, padded. */
function hugOf(frame: Frame): Map<string, Edges> {
  const parents = frame.containment?.parents ?? {};
  const regions = frame.regions ?? [];
  const found = new Map<string, Edges>();
  for (const node of frame.nodes) {
    const key = holderOf(frame.containment, node);
    if (key === undefined) continue;
    const [left, right, top, bottom] = extentOf(node);
    found.set(key, hull(found.get(key) ?? null, boxRound([left, top, right, bottom]) as Edges));
  }
  for (const region of regions) {
    const parent = parents[region.key];
    if (parent !== undefined) found.set(parent, hull(found.get(parent) ?? null, boxRound(edgesOf(region)) as Edges));
  }
  return found;
}

for (const [name, source] of RUNS) {
  test(`${name}: every settled box is exactly what it holds, and a box whose contents stand still stands still`, async () => {
    const run = runOf(await settledSource(source), settings);
    const loose: string[] = [];
    run.frames.forEach((frame, index) => {
      const hugs = hugOf(frame);
      for (const region of frame.regions ?? []) {
        const want = hugs.get(region.key);
        if (want === undefined) continue;
        const have = edgesOf(region);
        if (have.some((edge, side) => Math.abs(edge - want[side]!) > 1e-6)) loose.push(`frame ${index} ${region.key} ${have.map((v) => v.toFixed(1))} holds ${want.map((v) => v.toFixed(1))}`);
      }
    });
    assert.deepEqual(loose.slice(0, 8), []);
    const moved: string[] = [];
    for (let step = 1; step < run.frames.length; step++) {
      const a = run.frames[step - 1]!, b = run.frames[step]!;
      const parents = { ...a.containment?.parents, ...b.containment?.parents };
      const inside = (key: string | undefined, box: string): boolean => {
        for (let at = key, seen = 0; at !== undefined && seen < 64; at = parents[at], seen++) if (at === box) return true;
        return false;
      };
      const before = new Map(a.nodes.map((node) => [node.key, node]));
      const after = new Map(b.nodes.map((node) => [node.key, node]));
      // The box each frame puts a node in, read through the node's cell.
      const inA = (key: string): string | undefined => { const node = before.get(key); return node && holderOf(a.containment, node); };
      const inB = (key: string): string | undefined => { const node = after.get(key); return node && holderOf(b.containment, node); };
      const regionsA = new Map((a.regions ?? []).map((region) => [region.key, region]));
      // Everything the box holds stays in the same place, including its
      // sampled depth motion. A newborn settles even when its flat layout
      // is unchanged on the following transfer beat.
      const lifting = new Set([...(a.bag?.born ?? []), ...(b.bag?.born ?? [])].map(one => one.cell));
      const stationary: Region[] = [];
      for (const region of b.regions ?? []) {
        const was = regionsA.get(region.key);
        if (was === undefined || edgesOf(was).some((edge, side) => edge !== edgesOf(region)[side])) continue;
        const keys = new Set([...before.keys(), ...after.keys()].filter((key) =>
          inside(inA(key), region.key) || inside(inB(key), region.key)));
        const still = [...keys].every((key) => {
          const x = before.get(key), y = after.get(key);
          return x !== undefined && y !== undefined && !lifting.has(x.cell ?? "") && !lifting.has(y.cell ?? "") && x.x === y.x && x.y === y.y &&
            inA(key) === inB(key);
        });
        const innerSame = [...regionsA.values()].every((inner) => !inside(parents[inner.key], region.key) ||
          (b.regions ?? []).some((other) => other.key === inner.key && edgesOf(other).every((edge, side) => edge === edgesOf(inner)[side])));
        if (!still || !innerSame) continue;
        stationary.push(region);
      }
      if (stationary.length === 0) continue;
      // D drawings are computed once, instead of S times: O(D*C + D*(R+S)),
      // C = frameAt cost, R = drawn regions, S = stationary regions. Space: O(R+S).
      for (const drawing of stepDrawings(run, step)) {
        const regions = new Map(frameAt(run, drawing, settings, "run").regions.map((one) => [one.key, one]));
        for (const region of stationary) {
          const drawn = regions.get(region.key);
          if (drawn === undefined) { moved.push(`step ${step} drawing ${drawing}: ${region.key} is not drawn`); continue; }
          const off = Math.max(...edgesOf(drawn).map((edge, side) => Math.abs(edge - edgesOf(region)[side]!)));
          if (off > 1e-6) moved.push(`step ${step} drawing ${drawing}: ${region.key} moved ${off.toFixed(2)} with everything it holds still`);
        }
      }
    }
    assert.deepEqual(moved.slice(0, 8), []);
  });
}

for (const example of CATALOG) {
  test(`the ${example.id} example: each frame's own camera keeps its boxes above its belt`, async () => {
    // The belt's band was taken at the stage's size before it grew, so a grown
    // run's camera framed collapse's space 107 units down into its belt.
    const run = runOf(await settledSource(example.source), settings);
    run.frames.forEach((frame, index) => {
      if (!frame.tray) return;
      const { panY, scale } = frame.viewport;
      for (const region of frame.regions ?? []) {
        assert.ok(panY + scale * (region.y + region.height) <= frame.tray.y + 1e-6, `frame ${index}: ${region.key} reaches into the belt`);
      }
    });
  });
}

for (const example of CATALOG) {
  test(`the ${example.id} example: its own camera frames every drawing of both lanes with one view that shows every frame whole`, async () => {
    const run = runOf(await settledSource(example.source), settings);
    const first = frameAt(run, 0, settings, "run").viewport;
    const stage = run.frames[0]!.stage!;
    const bottom = Math.min(stage.height, ...run.frames.map((frame) => frame.tray?.y ?? stage.height));
    for (let drawing = 0; drawing < run.count; drawing++) {
      assert.deepEqual(frameAt(run, drawing, settings, "run").viewport, first, `drawing ${drawing}`);
    }
    const screen = (edges: Edges): Edges => [
      first.panX + edges[0] * first.scale, first.panY + edges[1] * first.scale,
      first.panX + edges[2] * first.scale, first.panY + edges[3] * first.scale,
    ];
    run.frames.forEach((frame, index) => {
      for (const region of frame.regions ?? []) {
        assert.ok(within(screen(edgesOf(region)), [0, 0, stage.width, bottom], 1e-3), `frame ${index}: ${region.key} is cropped`);
      }
      for (const node of frame.nodes) {
        const [left, right, top, bottom_] = extentOf(node);
        assert.ok(within(screen([left, top, right, bottom_]), [0, 0, stage.width, bottom], 1e-3), `frame ${index}: ${node.text} is cropped`);
      }
    });
    const plan = blocksOf(run, settings);
    const opening = blockSceneOf(run, 0, settings, "run");
    for (let drawing = 0; drawing < run.count; drawing++) {
      assert.deepEqual(blockSceneOf(run, drawing, settings, "run").camera, opening.camera, `blocks drawing ${drawing}`);
    }
    const [x, y, width, height] = plan.whole;
    const view: Edges = [x, y, x + width, y + height];
    plan.regions.forEach((turn, index) => {
      for (const region of turn) {
        assert.ok(within([region.x, region.y, region.x + region.width, region.y + region.height], view, 1e-3),
          `blocks turn ${index}: ${region.key} is outside the whole view`);
      }
    });
    plan.primitives.forEach((turn, index) => {
      for (const block of turn) {
        if (block.kind !== "hit") continue;
        assert.ok(within([block.x, block.y, block.x + block.w, block.y + block.h], view, 1e-3),
          `blocks turn ${index}: block ${block.key} is outside the whole view`);
      }
    });
  });
}

// ------------------------------------------------------------ the block lane

/**
 * Every catalog example and recorded program, and the compound binding whose
 * second hole the block lane drew outside its space's box, drawings 64 to 84
 * [recorded as reserved-layout-unframed].
 */
const BLOCK_RUNS: [string, string][] = [...RUNS, ["a compound value bound twice", "!(let $y (pair (+ 1 2) (* 2 3)) (pair $y $y))"]];

for (const [name, source] of BLOCK_RUNS) {
  test(`${name}: in the block lane every block drawn whole is inside its box and every box holding that one at every drawing, and a settled drawing's boxes are the staged ones`, async () => {
    const run = runOf(await settledSource(source), settings);
    const plan = blocksOf(run, settings);
    const holding = (key: string | undefined): string[] => {
      const chain: string[] = [];
      for (let at = key; at !== undefined && !chain.includes(at); at = plan.parents[at]) chain.push(at);
      return chain;
    };
    const wrong: string[] = [];
    for (let drawing = 0; drawing < run.count; drawing++) {
      const sample = sampleAt(run, drawing);
      const turn = sample?.index ?? 0;
      const regions = blockSceneAt(plan, sample, "run").regions;
      if (settled(run, drawing)) {
        // Blended at the end of a step, so the same up to rounding, and a box
        // the step left behind is drawn not at all.
        const staged = new Map(plan.regions[turn]!.map((region) => [region.key, edgesOf(region)]));
        for (const region of regions) {
          const edges = staged.get(region.key);
          if (edges === undefined) {
            if ((region.opacity ?? 1) > 0) wrong.push(`drawing ${drawing}: ${region.key} is drawn but not staged`);
          } else if (edgesOf(region).some((value, side) => Math.abs(value - edges[side]!) > 1e-9)) {
            wrong.push(`drawing ${drawing}: ${region.key} is not its staged box`);
          }
        }
        const shown = new Set(regions.filter((region) => (region.opacity ?? 1) > 0).map((region) => region.key));
        for (const key of staged.keys()) if (!shown.has(key)) wrong.push(`drawing ${drawing}: staged ${key} is not drawn`);
      }
      const boxes = new Map(regions.map((region) => [region.key, region]));
      const was = plan.places[Math.max(0, turn - 1)]!, now = plan.places[turn]!;
      const bag = plan.bags[turn];
      const origins = new Map([...(bag?.born ?? []), ...(bag?.fired ?? [])].map(one => [one.cell, one.from]));
      // A block changing boxes is held by the boxes holding both, as the graph
      // lane's nodes are.
      const owner = (cell: string | undefined): string | undefined => {
        if (cell === undefined) return undefined;
        const from = was.get(cell) ?? was.get(origins.get(cell) ?? ""), to = now.get(cell);
        if (from === undefined || to === undefined || from === to) return to ?? from;
        const before = new Set(holding(from));
        return holding(to).find((box) => before.has(box));
      };
      let drawn: readonly Primitive[] = [];
      blockDrawingAt(plan, sample, "none", (primitives) => { drawn = primitives; }, "run");
      for (const block of drawn) {
        if (block.kind !== "path" || block.dataPath === null || block.opacity < 1) continue;
        for (const key of holding(owner(structuralPath(block.key)?.[0]))) {
          const box = boxes.get(key);
          if (box === undefined || (box.opacity ?? 1) < 1) continue;
          if (!within(pathBounds(block) as Edges, edgesOf(box))) wrong.push(`drawing ${drawing}: ${block.key} outside ${key}`);
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 8), []);
  });
}
