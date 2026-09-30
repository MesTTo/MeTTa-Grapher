/**
 * Purpose: hold rule firing in both lanes to one lifted copy and a source
 *   held halfway to active through flight, released after arrival, with fixed
 *   stored geometry and stored < held < active paint order throughout the catalog.
 * Owns resources: settledSource disposes each program's engine.
 * Assumes: the recorded instance relation names the stored equation copied;
 *   tests compare independent atom paths, palettes and primitive geometry.
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fc from "fast-check";
import { lerpColor } from "../src/color.js";
import { Resvg } from "@resvg/resvg-js";
import { blockDrawingAt, blockSceneAt, type BlockPlan } from "../src/animation.js";
import { bagDefs, bagLayers, bagMotion, firingLights, type BagFrame, type BagDrawing } from "../src/bag-drawing.js";
import { paintedInk, pathBounds, structuralPath, type Primitive } from "../src/blocks.js";
import { graphFrameSvg, holderOf, interpolate, type Region } from "../src/frames.js";
import type { Bounds } from "../src/field.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import type { Run } from "../src/workspace/model.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { PROGRAMS as RECORDED_PROGRAMS, settledSource } from "./programs.js";
import { svgInk } from "./svg-ink.js";

// Publish each program's verdict between synchronous catalog render passes.
afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));

const PROGRAMS = {
  ordinary: "(= (inc $n) (+ $n 1))\n!(inc 2)",
  recursive: "(= (fact $n) (if (== $n 0) 1 (* $n (fact (- $n 1)))))\n!(fact 3)",
  alternatives: "(= (choose $n) (+ $n 1))\n(= (choose $n) (* $n 2))\n!(choose 3)",
};

function blockShare(plan: BlockPlan, amount: number): number {
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (plan.progressCurve.at(middle) < amount) low = middle; else high = middle;
  }
  return amount === 0 || amount === 1 ? amount : (low + high) / 2;
}

function blockSample(plan: BlockPlan, index: number, amount: number): { svg: string; ink: readonly Primitive[] } {
  let ink: readonly Primitive[] = [];
  const svg = blockDrawingAt(plan, { index, amount: blockShare(plan, amount), duration: 0 },
    undefined, value => { ink = value; });
  return { svg, ink };
}

const close = (actual: number, expected: number): void => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const geometry = (p: Primitive) => [p.x, p.y, p.tx, p.ty, p.w, p.h, p.path, p.size, p.textScaleX];

test("the shared birth hatch leaves every protected lettering pixel unchanged", () => {
  fc.assert(fc.property(fc.integer({ min: 20, max: 100 }), fc.integer({ min: 20, max: 60 }), (width, height) => {
    const bag: BagDrawing = { cell: "copy", kind: "born", strength: 1, lift: .32, shake: 0, unit: 28, witnesses: [],
      shapes: [{ key: "copy", path: `M0 0H${width}V${height}H0Z`, x: 20, y: 20,
        bounds: [20, 20, 20 + width, 20 + height], at: [], surface: true }],
      lettering: [{ key: "glyph", bounds: [25, 25, width + 15, height + 15], opacity: 1 }] };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="100"><rect width="150" height="100" fill="#0d1117"/>`;
    const layers = bagLayers([bag]);
    const pixels = new Resvg(svg + `<defs>${bagDefs()}</defs>${layers.over}</svg>`).render().pixels;
    let hatching = 0;
    for (let y = 27; y < height + 13; y++) for (let x = 27; x < width + 13; x++) {
      const at = (y * 150 + x) * 4;
      assert.deepEqual([...pixels.subarray(at, at + 4)], [13, 17, 23, 255], "hatch or outline tints the lettering");
    }
    for (let y = 20; y < height + 20; y++) for (let x = 20; x < width + 20; x++) {
      if (pixels[(y * 150 + x) * 4] !== 13) hatching++;
    }
    assert.ok(hatching > 0, "the rest of the born surface remains hatched");
  }), { seed: 2935, numRuns: 40 });
});

test("one rule birth has the same lift as a bag birth, one peak and repeatable seeking", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.double({ min: .001, max: .499, noNaN: true }), (count, amount) => {
    const copies = Array.from({ length: count }, (_, i) => ({ cell: `copy${i}`, from: "stored", at: [] }));
    const rule: BagFrame = { verdicts: [], born: [], fired: copies };
    const peak = bagMotion(undefined, rule, .5);
    const forks = bagMotion(undefined, { verdicts: [], born: copies }, 1);
    assert.equal(peak.length, count);
    assert.ok(peak.every(p => p.strength === 1));
    assert.deepEqual(peak.map(p => p.lift), forks.map(p => p.lift));
    assert.deepEqual(bagMotion(undefined, rule, 0), []);
    assert.deepEqual(bagMotion(undefined, rule, 1), []);
    assert.deepEqual(bagMotion(rule, undefined, amount), [], "a firing leaves no birth mark in the next step");
    const before = bagMotion(undefined, rule, amount), after = bagMotion(undefined, rule, 1 - amount);
    before.forEach((p, i) => { assert.ok(p.strength < 1); close(p.strength, after[i]!.strength); });
    assert.deepEqual(bagMotion(undefined, rule, amount), before);
  }), { seed: 2934, numRuns: 100 });
});

test("a source's held light depends on its firing relation, not copy multiplicity or seeking order", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.double({ min: 0, max: 1, noNaN: true }), (count, amount) => {
    const frame = (n: number): BagFrame => ({ verdicts: [], born: [],
      fired: Array.from({ length: n }, (_, i) => ({ from: "stored", cell: `copy${i}`, at: [] })) });
    const first = frame(count), next = frame(count + 1);
    const rise = firingLights(undefined, first, amount), release = firingLights(first, undefined, amount);
    assert.deepEqual(rise, firingLights(undefined, frame(1), amount));
    assert.deepEqual(release, firingLights(frame(1), undefined, amount));
    assert.equal(firingLights(first, next, amount).get("stored"), .5);
    assert.ok((rise.get("stored") ?? 0) <= .5 && (release.get("stored") ?? 0) <= .5);
    if (amount >= .5) assert.equal(rise.get("stored"), .5);
    assert.deepEqual(firingLights(undefined, first, 0), new Map());
    assert.deepEqual(firingLights(first, undefined, 1), new Map());
    firingLights(first, undefined, 1 - amount);
    assert.deepEqual(firingLights(undefined, first, amount), rise);
  }), { seed: 292208, numRuns: 200 });
});

for (const [name, source] of Object.entries(PROGRAMS)) test(`${name}: each stored equation holds below active while its unchanged lifted copy leaves`, async () => {
  const run = runOf(await settledSource(source), settings), plan = blocksOf(run, settings);
  let checked = 0;
  for (let index = 1; index < run.frames.length; index++) {
    const births = run.frames[index]!.bag?.fired ?? [];
    if (births.length === 0) continue;
    assert.deepEqual(plan.bags[index]?.fired, births);
    const first = run.prepared[index - 1]!, second = run.prepared[index]!;
    for (const birth of births) {
      const sourceNodes = first.slots.filter(p => p.cell === birth.from);
      assert.ok(sourceNodes.length > 0);
      const sourceKeys = new Set(sourceNodes.map(p => p.key));
      const sourceEdges = first.edges.filter(p => sourceKeys.has(p.a) && sourceKeys.has(p.b));
      const restingEdges = new Map(interpolate(first, second, 0).edges.map(p => [p.into, p]));
      const start = blockSample(plan, index, 0), finish = blockSample(plan, index, 1);
      const sourceInk = start.ink.filter(p => structuralPath(p.key)?.[0] === birth.from);
      assert.ok(sourceInk.some(p => p.kind === "text"));
      const graphStrength: number[] = [], blockStrength: number[] = [];
      for (let sample = 0; sample <= 20; sample++) {
        const amount = sample / 20, graph = interpolate(first, second, amount), blocks = blockSample(plan, index, amount);
        for (const slot of sourceNodes) {
          const node = graph.nodes.find(p => p.key === slot.key)!;
          assert.ok(node, "the source remains in its space");
          assert.deepEqual([node.x, node.y, node.points], [slot.x, slot.y, slot.points], `${name} ${index}: source geometry at ${amount}`);
          if (sample === 0) {
            assert.equal(node.fill, slot.fill);
            assert.equal(node.border, slot.border);
            assert.equal(node.borderOpacity, slot.borderOpacity);
            assert.ok(node.texts.every(p => p.color === slot.textColor));
          }
          if (sample >= 10) {
            assert.ok(slot.unfaded);
            assert.equal(node.fill, lerpColor(slot.fill, slot.unfaded.fill, .5));
            assert.equal(node.border, lerpColor(slot.border, slot.unfaded.border, .5));
            close(node.borderOpacity, (slot.borderOpacity + slot.unfaded.borderOpacity) / 2);
            assert.ok(node.texts.every(p => p.color === lerpColor(slot.textColor, slot.unfaded!.textColor, .5)));
          }
        }
        for (const edge of sourceEdges) {
          const ink = graph.edges.find(p => p.into === edge.b)!, resting = restingEdges.get(edge.b)!;
          assert.ok(ink && resting);
          assert.deepEqual([ink.x1, ink.y1, ink.x2, ink.y2], [resting.x1, resting.y1, resting.x2, resting.y2], "stored edges never swell");
          const palette = sample >= 10 && edge.unfaded !== undefined ? {
            colorA: lerpColor(edge.colorA, edge.unfaded.colorA, .5), colorB: lerpColor(edge.colorB, edge.unfaded.colorB, .5),
          } : sample === 0 ? edge : undefined;
          if (palette !== undefined) assert.deepEqual([ink.colorA, ink.colorB], [palette.colorA, palette.colorB]);
        }
        const lit = sourceNodes.find(p => (p.unfaded?.borderOpacity ?? 0) > 0)!;
        assert.ok(lit);
        graphStrength.push(graph.nodes.find(p => p.key === lit.key)!.borderOpacity / lit.unfaded!.borderOpacity);
        const coats = blocks.ink.filter(p => p.key.endsWith(":firing") && structuralPath(p.key)?.[0] === birth.from);
        blockStrength.push(Math.max(0, ...coats.map(p => p.opacity)));
        for (const original of sourceInk) {
          const p = blocks.ink.find(p => p.key === original.key && p.kind === original.kind)!;
          assert.ok(p);
          assert.deepEqual(geometry(p), geometry(original), `${name} ${index}: block source geometry at ${amount}`);
          if (p.kind === "text") assert.deepEqual([p.fill, p.opacity], [original.fill, 1], "stored glyphs stay at full role colour");
        }
        if (sample === 10) {
          const lifted = graph.bag!.find(p => p.cell === birth.cell)!;
          assert.ok(lifted.firing && lifted.lift > 0);
          for (const slot of second.slots.filter(p => p.cell === birth.cell)) {
            const original = sourceNodes.find(p => p.at?.join() === slot.at?.join())!;
            const copy = graph.nodes.find(p => p.key === slot.key)!;
            assert.equal(copy.opacity, 1);
            assert.deepEqual(copy.points, original.points);
            close(copy.x, original.x);
            close(copy.y, original.y - lifted.lift * lifted.unit);
          }
          const copied = blocks.ink.find(p => p.kind === "path" && p.key.startsWith("b:") && structuralPath(p.key)?.join() === birth.cell)!;
          const original = sourceInk.find(p => p.kind === "path" && p.key.startsWith("b:") && structuralPath(p.key)?.join() === birth.from)!;
          assert.ok(copied && original);
          const a = pathBounds(copied), b = pathBounds(original);
          close(a[2] - a[0], b[2] - b[0]); close(a[3] - a[1], b[3] - b[1]);
          close(a[0], b[0]); assert.ok(a[1] < b[1], "the copy is raised off the stored block");
          for (const svg of [blocks.svg, graphFrameSvg(graph, run.width, run.height)]) {
            assert.match(svg, /class="mg-bag-shadow"/);
            assert.match(svg, /fill="url\(#[^"]*mg-bag-hatch\)"/);
            assert.match(svg, /Rule instance born from its stored equation/);
          }
        }
      }
      close(graphStrength[0]!, .26); close(graphStrength.at(-1)!, .63);
      assert.equal(blockStrength[0], 0); assert.equal(blockStrength.at(-1), .5);
      for (const strengths of [graphStrength, blockStrength]) {
        assert.ok(strengths.every(n => n < 1));
        for (let i = 1; i <= 10; i++) assert.ok(strengths[i]! > strengths[i - 1]!);
        for (let i = 11; i <= 20; i++) close(strengths[i]!, strengths[10]!);
      }
      assert.deepEqual(blockSample(plan, index, 1), finish, "seeking reconstructs the held palette");
      assert.ok(finish.ink.some(p => p.key.endsWith(":firing")));
      checked++;
    }
  }
  assert.ok(checked > 0, `${name} has no stored equation firing`);
});

/** The lifted destination may retain an old overlap, but cannot gain one.
 * Rectangle intersection is empty or another rectangle, so its four sides
 * decide subset containment. Time/space: O(1).
 */
function noNewOverlap(source: Bounds, before: Region | undefined, after: Region | undefined, why: string): void {
  assert.ok(after, `${why}: the destination rule box is absent`);
  const overlap = (r: Region | undefined): Bounds | null => {
    if (r === undefined || (r.opacity ?? 1) === 0) return null;
    const b: Bounds = [Math.max(source[0], r.x), Math.max(source[1], r.y),
      Math.min(source[2], r.x + r.width), Math.min(source[3], r.y + r.height)];
    return b[0] <= b[2] && b[1] <= b[3] ? b : null;
  };
  const a = overlap(before), b = overlap(after);
  if (b === null) return;
  assert.ok(a !== null && b[0] >= a[0] - 1e-6 && b[1] >= a[1] - 1e-6 && b[2] <= a[2] + 1e-6 && b[3] <= a[3] + 1e-6,
    `${why}: destination gained overlap ${b} with stored source ${source}; its old overlap was ${a}`);
}

/** Inspect the emitted order, including connectors and nested block backings. */
function paintOrder(svg: string, identities: ReadonlyMap<string, number>, why: string): void {
  const order: { layer: number; key: string }[] = [];
  for (const paint of svgInk(svg)) {
    if (paint.opacity <= .004) continue;
    for (let element: typeof paint.element | null = paint.element; element !== null && element.nodeType === 1;
      element = element.parentNode as typeof paint.element | null) {
      const encoded = element.getAttribute("data-ink");
      if (encoded === null) continue;
      const [kind, first, second] = JSON.parse(encoded) as string[];
      const layer = identities.get(JSON.stringify(kind === "block" ? [kind, first, second] : [kind, first]));
      if (layer !== undefined) { order.push({ layer, key: encoded }); break; }
    }
  }
  assert.ok(order.some(p => p.layer === 1), `${why}: the held source was not painted`);
  for (let i = 1; i < order.length; i++) {
    const a = order[i - 1]!, b = order[i]!;
    assert.ok(b.layer >= a.layer, `${why}: layer ${a.layer} ${a.key} precedes layer ${b.layer} ${b.key}`);
  }
}

/** Every recorded source uses the same rise, flight hold and post-arrival release. */
function sourceHold(run: Run, plan: BlockPlan, index: number, cell: string, why: string): void {
  const start = run.prepared[index - 1]!;
  const root = start.slots.find(p => p.cell === cell && (p.unfaded?.borderOpacity ?? 0) > 0)!;
  assert.ok(root?.unfaded, `${why}: stored source palette`);
  const previous = run.frames[index - 1]!.bag?.fired?.some(p => p.from === cell) ?? false;
  const strengths: number[][] = [[], []];
  let release = index + 1;
  while (run.frames[release]?.bag?.fired?.some(p => p.from === cell)) release++;
  assert.ok(release < run.frames.length, `${why}: a firing must have a post-arrival release`);
  for (const [step, amounts] of [[index, [0, .125, .25, .375, .5, .75, 1]], [release, [0, .25, .5, .75, 1]]] as const) {
    const a = run.prepared[step - 1]!, b = run.prepared[step]!;
    for (const amount of amounts) {
      const graph = interpolate(a, b, amount), block = blockSample(plan, step, amount);
      const node = graph.nodes.find(p => p.key === root.key)!;
      assert.ok(node, `${why}: source survives through release`);
      const coat = block.ink.filter(p => p.key.endsWith(":firing") && structuralPath(p.key)?.[0] === cell);
      const weights = [node.borderOpacity / root.unfaded!.borderOpacity, Math.max(0, ...coat.map(p => p.opacity))];
      const share = step === release ? 1 - amount : previous ? 1 : Math.min(1, amount * 2);
      close(weights[0]!, .26 + .37 * share);
      close(weights[1]!, .5 * share);
      weights.forEach((value, lane) => {
        assert.ok(value < 1, `${why}: source reaches the active level`);
        strengths[lane]!.push(value);
      });
      assert.deepEqual(node.points, root.points, `${why}: stored graph outline changed`);
      for (const original of plan.primitives[step - 1]!.filter(p => structuralPath(p.key)?.[0] === cell)) {
        const drawn = block.ink.find(p => p.key === original.key && p.kind === original.kind);
        if (original.kind === "hit") continue;
        assert.ok(drawn, `${why}: stored block primitive disappeared`);
        assert.deepEqual(geometry(drawn), geometry(original), `${why}: stored block geometry changed`);
      }
      if (weights[1]! === 0) continue;
      const oldSources = new Set(run.frames[step - 1]!.bag?.fired?.map(p => p.from));
      const newSources = new Set(run.frames[step]!.bag?.fired?.map(p => p.from));
      const raised = new Set([
        ...(amount < 1 ? oldSources : []),
        ...[...newSources].filter(source => amount > 0 || oldSources.has(source)),
      ]);
      const stored = new Set(a.slots.filter(p => a.regions?.some(r => r.key === holderOf(a.containment, p) && r.style === "space")).map(p => p.cell));
      const active = new Set([
        ...[...a.slots, ...b.slots].filter(p => p.active).map(p => p.cell),
        ...[...(run.frames[step - 1]!.bag?.fired ?? []), ...(run.frames[step]!.bag?.fired ?? [])].map(p => p.cell),
      ]);
      const graphIds = new Map<string, number>();
      for (const slot of [...a.slots, ...b.slots]) {
        const layer = active.has(slot.cell) ? 2 : raised.has(slot.cell ?? "") ? 1 : stored.has(slot.cell) ? 0 : undefined;
        if (layer !== undefined) for (const kind of ["node", "edge"]) graphIds.set(JSON.stringify([kind, slot.key]), layer);
      }
      paintOrder(graphFrameSvg(graph, run.width, run.height), graphIds, `${why}: graph ${step}:${amount}`);
      const blockIds = new Map<string, number>();
      for (const p of paintedInk(block.ink)) {
        const owner = structuralPath(p.key)?.[0];
        const layer = active.has(owner) ? 2 : raised.has(owner ?? "") ? 1 : stored.has(owner) ? 0 : undefined;
        if (layer !== undefined) blockIds.set(JSON.stringify(["block", p.kind, p.identity || p.key]), layer);
      }
      paintOrder(block.svg, blockIds, `${why}: blocks ${step}:${amount}`);
    }
  }
  for (const [lane, values] of strengths.entries()) {
    const resting = lane === 0 ? .26 : 0, held = lane === 0 ? .63 : .5;
    close(values[0]!, previous ? held : resting);
    for (let i = 1; i <= 4; i++) assert.ok(values[i]! >= values[i - 1]!, `${why}: rising source went backwards`);
    for (let i = 4; i <= 7; i++) close(values[i]!, held);
    for (let i = 8; i < values.length; i++) assert.ok(values[i]! <= values[i - 1]!, `${why}: releasing source went backwards`);
    close(values.at(-1)!, resting);
  }
}

for (const [name, source] of [...Object.entries(PROGRAMS), ...Object.entries(RECORDED_PROGRAMS), ...CATALOG.map(p => [p.id, p.source])]) {
  test(`${name}: every firing holds below active, releases after arrival and leaves the source clear`, async () => {
    const run = runOf(await settledSource(source!), settings);
    if (!run.frames.some(frame => frame.bag?.fired?.length)) return;
    const plan = blocksOf(run, settings);
    for (let index = 1; index < run.frames.length; index++) {
      const fires = run.frames[index]!.bag?.fired ?? [];
      if (fires.length === 0) continue;
      const before = run.prepared[index - 1]!, after = run.prepared[index]!;
      const graph = interpolate(before, after, .5);
      const blocks = blockSceneAt(plan, { index, amount: blockShare(plan, .5), duration: 0 });
      for (const cell of new Set(fires.map(p => p.from))) sourceHold(run, plan, index, cell, `${name} step ${index}`);
      for (const fire of fires) {
        const points = before.slots.filter(p => p.cell === fire.from).flatMap(p => p.points.map(([x, y]) => [p.x + x, p.y + y]));
        assert.ok(points.length > 0);
        const box: Bounds = [Math.min(...points.map(p => p[0]!)), Math.min(...points.map(p => p[1]!)),
          Math.max(...points.map(p => p[0]!)), Math.max(...points.map(p => p[1]!))];
        const root = after.slots.find(p => p.cell === fire.cell && p.at?.length === 0)!;
        const holder = holderOf(after.containment, root)!;
        noNewOverlap(box, before.regions?.find(p => p.key === holder), graph.regions.find(p => p.key === holder), `${name} step ${index}, graph`);
        const source = plan.primitives[index - 1]!.find(p => p.kind === "path" && p.key.startsWith("b:") && structuralPath(p.key)?.join() === fire.from)!;
        assert.ok(source);
        const destination = plan.places[index]!.get(fire.cell);
        noNewOverlap(pathBounds(source), plan.regions[index - 1]!.find(p => p.key === destination),
          blocks.regions.find(p => p.key === destination), `${name} step ${index}, blocks`);
      }
    }
  });
}
