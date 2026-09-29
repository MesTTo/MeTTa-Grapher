/**
 * Purpose: pin the block carry's departure, centred uniform landing and natural
 *   settled size to independently measured primitive and SVG geometry,
 *   keeping each glyph's proportions throughout the motion.
 * Owns resources: settledSource disposes an engine for each complete program.
 * [source 2026-09-29T12:35:41+10:00: test/programs.ts:settledSource finally]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { blockDrawingAt, type BlockPlan } from "../src/animation.js";
import { beneathSpan, blockBindingDrawing } from "../src/binding-drawing.js";
import { identities, makePrimitive, pathBounds, structuralPath, termTree, type Primitive, type Turn } from "../src/blocks.js";
import type { Bounds } from "../src/field.js";
import { open } from "../src/engine.js";
import { frame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { interpolateSubstitutions, type RouteRecord } from "../src/substitution.js";
import { escapeAttr } from "../src/svg.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { positionBlockSpaces } from "../src/workspace/spaces.js";
import { sampleAt } from "../src/workspace/model.js";
import { settledSource } from "./programs.js";
import { BLOCK_CARRY_PROGRAMS } from "./block-carry-programs.js";

const COLLECT = "(= (upto $k $n) (if (< $k $n) (superpose ($k (upto (+ $k 1) $n))) (empty)))\n!(upto 1 4)\n!(collapse (upto 1 4))";

function room(ink: readonly Primitive[], cell: string, at: readonly number[], run?: number): Bounds {
  const roots = Array.from({ length: run ?? 1 }, (_, i) => run === undefined ? [cell, ...at] : [cell, ...at.slice(0, -1), at.at(-1)! + i]);
  const bounds = roots.map(path => {
    const own = ink.filter(p => JSON.stringify(structuralPath(p.key)) === JSON.stringify(path.map(String)));
    const box = own.find(p => p.kind === "path" && p.key.startsWith("b:") && p.opacity > .02);
    if (box !== undefined) return pathBounds(box);
    const hit = own.find(p => p.kind === "hit");
    assert.ok(hit, `missing room ${cell}:${at}`);
    return [hit.x, hit.y, hit.x + hit.w, hit.y + hit.h] as Bounds;
  });
  return [Math.min(...bounds.map(p => p[0])), Math.min(...bounds.map(p => p[1])),
    Math.max(...bounds.map(p => p[2])), Math.max(...bounds.map(p => p[3]))];
}
const size = (b: Bounds): readonly number[] => [b[2] - b[0], b[3] - b[1]];
function fittedRoom(natural: Bounds, slot: Bounds): Bounds {
  const scale = Math.min(...size(slot).map((length, axis) => length / size(natural)[axis]!));
  const [w, h] = size(natural).map(length => length * scale);
  const x = (slot[0] + slot[2]) / 2, y = (slot[1] + slot[3]) / 2;
  return [x - w! / 2, y - h! / 2, x + w! / 2, y + h! / 2];
}
function close(actual: readonly number[], expected: readonly number[], why: string): void {
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]!) < .025,
    `${why}: ${actual.join()} != ${expected.join()}`));
}
function sample(plan: BlockPlan, index: number, progress: number): { svg: string; ink: readonly Primitive[] } {
  // Invert the public progress law, so the test names motion beats independently
  // of a particular easing curve or export frame count.
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (plan.progressCurve.at(middle) < progress) low = middle; else high = middle;
  }
  let ink: readonly Primitive[] = [];
  const svg = blockDrawingAt(plan, { index, amount: progress === 1 ? 1 : progress === 0 ? 0 : (low + high) / 2, duration: 0 },
    undefined, drawn => { ink = drawn; });
  return { svg, ink };
}

/** Find the hop's own beat on the dependency schedule, independent of easing. */
function flight(plan: BlockPlan, turn: number, route: RouteRecord, progress: number): string {
  // The route prepares the arrow and hole before its flight third. There is
  // no fourth landing/widening beat: the flight endpoint is the slot endpoint.
  const clock = (2 + progress) / 3;
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    const hop = interpolateSubstitutions(plan.routed[turn - 1]!, plan.routed[turn]!, middle, plan.motion)
      .find(p => p.sourceKey === route.sourceKey && p.targetKey === route.targetKey);
    const own = hop === undefined ? 0 : (hop.reveal + hop.prepare + hop.progress) / 3;
    if (own < clock) low = middle; else high = middle;
  }
  const svg = blockDrawingAt(plan, { index: turn, amount: (low + high) / 2, duration: 0 });
  const value = carriedSvg(svg, route);
  assert.ok(value !== null, `the value is absent at flight ${progress}: ${route.sourceKey} -> ${route.targetKey}`);
  return value;
}

function carriedSvg(svg: string, route: RouteRecord): string | null {
  const tag = `<g class="mg-sub-value" data-source="${escapeAttr(route.sourceKey)}" data-target="${escapeAttr(route.targetKey)}"`;
  const start = svg.indexOf(tag);
  return start < 0 ? null : svg.slice(start, svg.indexOf("</g>", start));
}

/** The outer path and glyph metrics in the actual SVG carried over the blocks. */
function token(svg: string): { bounds: Bounds; placed: Bounds; glyphs: readonly (readonly number[])[]; positions: readonly (readonly number[])[] } {
  const path = /<path [^>]* d="([^"]+)"[^>]* transform="translate\(([-\d.]+) ([-\d.]+)\)"/.exec(svg);
  assert.ok(path, "the value has no root outline");
  const bounds = pathBounds(makePrimitive({ kind: "path", key: "token", path: path[1]!, tx: Number(path[2]), ty: Number(path[3]) }));
  const origin = /^<g[^>]* transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)"/.exec(svg);
  assert.ok(origin, "the carried value has no position");
  const labels = [...svg.matchAll(/<text ([^>]+)>/g)];
  const glyphs = labels.map(([, attr]) => {
    const size = Number(/font-size="([^"]+)"/.exec(attr!)![1]);
    const sx = Number(/scale\(([^ ]+) 1\)/.exec(attr!)?.[1] ?? 1);
    return [size * sx * Number(origin[3]), size * Number(origin[3])] as const;
  });
  const positions = labels.map(([, attr]) => [
    Number(/\bx="([^"]+)"/.exec(attr!)![1]) * Number(origin[3]) + Number(origin[1]),
    Number(/\by="([^"]+)"/.exec(attr!)![1]) * Number(origin[3]) + Number(origin[2]),
  ]);
  const placed = bounds.map((value, axis) => value * Number(origin[3]) + Number(origin[axis % 2 + 1])) as unknown as Bounds;
  return { bounds, placed, glyphs, positions };
}

for (const [name, source] of Object.entries(BLOCK_CARRY_PROGRAMS)) test(`${name}: every routed value lands uniformly centred in its slot and restores after reflow`, async () => {
  const plan = blocksOf(runOf(await settledSource(source), settings), settings);
  let landings = 0;
  for (let turn = 1; turn + 1 < plan.routed.length; turn++) {
    for (const route of plan.routed[turn]!.filter(one => one.phase === "transfer" && one.drawing)) {
      assert.equal(route.landingCell, undefined, "these runs fork before their copies travel");
      const hole = room(plan.primitives[turn - 1]!, route.into!, route.targetPath!);
      const path = route.landingPath ?? route.targetPath!;
      const parked = room(plan.primitives[turn]!, route.into!, path, route.landingRun);
      const natural = room(plan.primitives[turn + 1]!, route.into!, path, route.landingRun);
      close(parked, fittedRoom(natural, hole), `${name} turn ${turn}, ${route.targetKey} landing`);
      const predecessor = plan.routed[turn]!.find(p => p.phase === "transfer" && p.targetKey === route.sourceKey);
      const source = predecessor ? blockBindingDrawing(plan.primitives[turn]!, predecessor.landingCell ?? predecessor.into!,
        predecessor.landingPath ?? predecessor.targetPath!, predecessor.landingRun)! : route.drawing!.source;
      const target = blockBindingDrawing(plan.primitives[turn]!, route.into!, path, route.landingRun)!;
      const dimensions = (ink: readonly Primitive[]) => ink.filter(p => p.kind === "text").map(p => [p.size * (p.textScaleX ?? 1), p.size]);
      const from = dimensions(source.ink), into = dimensions(target.ink);
      for (const progress of [.000001, .25, .5, .75, 1]) {
        const drawn = token(flight(plan, turn, route, progress));
        assert.equal(drawn.glyphs.length, into.length, `${name}: the whole value travels`);
        drawn.glyphs.forEach((glyph, i) => close(glyph, into[i]!.map((v, axis) => from[i]![axis]! * (v / from[i]![axis]!) ** plan.progressCurve.at(progress)),
          `${name}: shared glyph fit at ${progress}`));
        drawn.glyphs.forEach((glyph, i) => close([glyph[0]! / glyph[1]!], [from[i]![0]! / from[i]![1]!],
          `${name}: glyph aspect during flight ${progress}`));
        if (progress === 1 && plan.primitives[turn]!.some(p => p.key === `b:[${[route.into, ...path].join(",")}]`)) {
          close(size(drawn.bounds), size(parked), `${name} turn ${turn}, ${route.sourceKey} -> ${route.targetKey}: SVG value fits the slot on arrival`);
          close(drawn.placed, parked, `${name} turn ${turn}, ${route.targetKey}: landing is centred in the slot`);
        }
      }
      const middle = room(sample(plan, turn + 1, .5).ink, route.into!, path, route.landingRun);
      close(size(middle), size(parked).map((v, i) => Math.min(v, size(natural)[i]!)), `${name}: room before expansion`);
      const settled = room(sample(plan, turn + 1, 1).ink, route.into!, path, route.landingRun);
      close(settled, natural, `${name}: settled at natural geometry`);
      for (const progress of [.25, .5, .75]) {
        const reflow = sample(plan, turn + 1, progress);
        const value = carriedSvg(reflow.svg, route);
        assert.ok(value !== null, `${name}: the fitted copy stays through reflow`);
        const strength = Number(/opacity="([^"]+)"/.exec(value)![1]);
        close([strength], [progress <= .5 ? 1 : 2 - 2 * progress], `${name}: no dimming while the keyed value materializes`);
        const targetInk = plan.primitives[turn + 1]!.filter(p => p.kind === "text" &&
          beneathSpan(structuralPath(p.key) ?? [], [route.into!], path, route.landingRun));
        const rendered = token(value);
        assert.equal(rendered.glyphs.length, targetInk.length, `${name}: retired hole ink never enters the carried value`);
        targetInk.forEach((glyph, i) => {
          const now = reflow.ink.findLast(p => p.kind === "text" && p.identity === glyph.identity && p.text === glyph.text);
          assert.ok(now, `${name}: the keyed value rises beneath the copy`);
          close(rendered.glyphs[i]!, [now.size * (now.textScaleX ?? 1), now.size], `${name}: copy and keyed ink restore together`);
          close([now.textScaleX ?? 1], [glyph.textScaleX ?? 1], `${name}: glyph aspect during reflow ${progress}`);
          close(rendered.positions[i]!, [now.x, now.y], `${name}: copy and keyed ink stay aligned during reflow`);
        });
      }
      assert.ok(!sample(plan, turn, 1).svg.includes("mg-sub-cover"), "no post-landing wipe");
      const endpoint = sample(plan, turn, 1).ink;
      assert.ok(endpoint.every(one => !beneathSpan(structuralPath(one.key) ?? [], [route.into!], route.targetPath!) || one.opacity > 0),
        "a completed slot retains no invisible predecessor that could claim the next drawing's identity");
      const held = endpoint.filter(one => one.key.startsWith("h:"));
      assert.equal(new Set(held.map(one => one.key)).size, held.length, "arrival duplicates no held outline");
      landings++;
    }
  }
  assert.ok(landings > 0, `${name}: no routed carry exercised`);
});

test("unchanged positions outside a rewrite keep their identities", async () => {
  const engine = await open();
  try {
    fc.assert(fc.property(fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 99 }), (depth, value) => {
      const nest = (term: string, count: number): string => count === 0 ? term : `(fold + ${nest(term, count - 1)} ())`;
      const turns: Turn[] = [
        [["head", engine.parse(nest("(fold + 6 ())", depth))], ["rule", engine.parse(String(value))]],
        [["head", engine.parse(nest(String(value), depth))]],
      ];
      const at = ["head", ...Array<number>(depth).fill(2)];
      const [names] = identities(turns, [[], [{ at, from: at }]], [[], [{ at, from: ["rule"], whole: true }]]);
      for (const [key, path] of termTree(turns[1]!)[1]) {
        if (at.length <= path.length && at.every((part, i) => part === path[i])) continue;
        assert.equal(names[1]!.get(key), names[0]!.get(key), `${key} changed beside the carried value`);
      }
    }), { seed: 290948, numRuns: 80 });
  } finally { engine.dispose(); }
});

test("a fork reusing its parent's cell births every alternative without becoming a slot arrival", async () => {
  for (const source of ["!(superpose ((value alpha beta) (value gamma delta)))", "!(collapse (superpose ((value alpha beta) (value gamma delta))))"]) {
    const plan = blocksOf(runOf(await settledSource(source), settings), settings);
    const fork = plan.bags.findIndex(bag => bag !== undefined && bag.born.length > 1);
    assert.ok(fork > 0, "the program forks");
    assert.equal(plan.arrivals[fork], null, "births do not enter an existing slot");
    for (const progress of [.000001, .25, .5, 1]) {
      const drawn = sample(plan, fork, progress).ink;
      for (const child of plan.bags[fork]!.born) {
        const ink = plan.primitives[fork]!.filter(one => structuralPath(one.key)?.[0] === child.cell && one.kind === "text");
        assert.ok(ink.length > 0 && ink.every(one => drawn.some(shown => shown.kind === "text" &&
          shown.identity === one.identity && shown.text === one.text && shown.opacity === 1)), `${child.cell} exists whole at birth`);
      }
    }
  }
});

for (const [name, source] of Object.entries({
  ...BLOCK_CARRY_PROGRAMS,
  collect: COLLECT,
})) test(`${name}: keyed values fit variable slots while bodies travel at their own size`, async () => {
  const plan = blocksOf(runOf(await settledSource(source), settings), settings);
  let checked = 0;
  plan.arrivals.forEach((arrival, turn) => {
    if (arrival === null) return;
    for (const [cell, at, landed, run, landsIn] of arrival.slots) {
      const hole = room(plan.primitives[turn - 1]!, cell, at);
      const target = [landsIn ?? cell, landed ?? at, run] as const;
      const natural = room(plan.primitives[turn]!, ...target);
      const glyphs = plan.primitives[turn]!.filter(one => one.kind === "text" &&
        beneathSpan(structuralPath(one.key) ?? [], [target[0]], target[1], target[2]));
      for (const progress of [0, .25, .5]) {
        const ink = sample(plan, turn, progress).ink;
        for (const value of glyphs) {
          const old = plan.primitives[turn - 1]!.find(one => one.kind === "text" && one.identity === value.identity)!;
          assert.ok(old, `${name}: a keyed arrival has a drawn departure`);
          const drawn = ink.find(one => one.kind === "text" && one.identity === value.identity && one.text === value.text)!;
          const from = [old.size * (old.textScaleX ?? 1), old.size];
          const fit = Math.min(...size(hole).map((length, axis) => length / size(natural)[axis]!));
          const fitted = [value.size * (value.textScaleX ?? 1), value.size]
            .map(length => length * fit);
          let low = 0, high = 1;
          for (let i = 0; i < 50; i++) {
            const t = (low + high) / 2;
            if (plan.progressCurve.at(t) < progress) low = t; else high = t;
          }
          const flight = plan.progressCurve.at((low + high));
          close([drawn.size * (drawn.textScaleX ?? 1), drawn.size], fitted.map((length, axis) =>
            from[axis]! * (length / from[axis]!) ** flight), `${name}: keyed departure and fitting flight`);
          close([drawn.textScaleX ?? 1], [value.textScaleX ?? 1], `${name}: keyed glyph aspect`);
        }
      }
      close(size(room(sample(plan, turn, .5).ink, ...target)), size(fittedRoom(natural, hole)), `${name}: keyed landing`);
      close(room(sample(plan, turn, 1).ink, ...target), room(plan.primitives[turn]!, ...target), `${name}: keyed settle`);
      checked++;
    }
    for (const body of arrival.bodies) {
      const [cell, at, landed, run, landsIn] = body;
      const origin = arrival.sources.get(body)!.map(String);
      const target = [landsIn ?? cell, landed ?? at, run] as const;
      const value = plan.primitives[turn]!.filter(one =>
        beneathSpan(structuralPath(one.key) ?? [], [target[0]], target[1], target[2]));
      const previous = new Map(plan.primitives[turn - 1]!.map(one => [`${one.kind}:${one.identity || one.key}`, one]));
      for (const progress of [0, .125, .25, .375, .5, .625, .75, .875, 1]) {
        const ink = sample(plan, turn, progress).ink;
        for (const one of value) {
          const old = previous.get(`${one.kind}:${one.identity || one.key}`);
          if (old === undefined || !origin.every((part, i) => structuralPath(old.key)?.[i] === part) || one.kind === "hit") continue;
          const drawn = ink.find(p => p.kind === one.kind && p.identity === one.identity && p.text === one.text);
          assert.ok(drawn, `${name} turn ${turn}: ${one.key} stays drawn throughout its body move`);
          const dimensions = (p: Primitive): readonly number[] => p.kind === "path" ? size(pathBounds(p))
            : p.kind === "text" ? [p.size * (p.textScaleX ?? 1), p.size] : [p.w, p.h];
          close(dimensions(drawn), dimensions(old), `${name} turn ${turn}, ${one.key}: own size at ${progress}`);
          if (progress === 1) close(dimensions(drawn), dimensions(one), `${name}: landing is already natural size`);
        }
      }
      checked++;
    }
  });
  if (["lambda", "handover", "equation", "case", "collect"].includes(name)) assert.ok(checked > 0, `${name}: no direct landing checked`);
});

test("collect gives every sequential flight a single carry's duration and both step-40 bodies the whole morph", async () => {
  const run = runOf(await settledSource(COLLECT), settings), plan = blocksOf(run, settings);
  for (let drawing = 1241; drawing <= 1256; drawing++) assert.equal(sampleAt(run, drawing)?.index, 40);
  assert.equal(plan.arrivals[40]!.bodies.length, 2);
  assert.equal(plan.arrivals[40]!.slots.length, 0, "bodies have no fit or regrowth interval");
  assert.equal(run.paces[39]!.morphMs, settings.morphMs);
  let flights = 0;
  for (let turn = 1; turn < plan.routed.length; turn++) for (const route of plan.routed[turn]!.filter(one => one.phase === "transfer")) {
    const ends = [1e-8, 1 - 1e-8].map(progress => {
      let low = 0, high = 1;
      for (let i = 0; i < 50; i++) {
        const t = (low + high) / 2;
        const hop = interpolateSubstitutions(plan.routed[turn - 1]!, plan.routed[turn]!, t, plan.motion)
          .find(p => p.sourceKey === route.sourceKey && p.targetKey === route.targetKey);
        if ((hop?.progress ?? 0) < progress) low = t; else high = t;
      }
      return (low + high) / 2 * run.paces[turn - 1]!.morphMs;
    });
    assert.ok(ends[1]! - ends[0]! >= settings.morphMs / 3 - .001,
      `turn ${turn}: flight got ${ends[1]! - ends[0]!} ms`);
    flights++;
  }
  assert.ok(flights > 1, "the complete collect source exercises dependent transfers");
});

test("copies landing in later cells keep the fitted size through their handover", async () => {
  const engine = await open();
  try {
    const facts = ["(data alpha beta)", "(data gamma delta epsilon)"];
    const stores = facts.map((atom, i) => `s${i}:${atom}`);
    const call = "(match &self $x $x)";
    const before = { focus: [2, 1] as const, slots: [...stores, "h0"] };
    const after = { focus: [2, 2] as const, slots: [...stores, "h1", "h2"] };
    const terms = [...facts, call].map(atom => engine.parse(atom));
    const landed = [...facts, ...facts.map(atom => `(match &self ${atom} $x)`)].map(atom => engine.parse(atom));
    const semantic = [
      frame(terms, "query", "query", before),
      frame(terms, "substitute", "read", { ...before,
        fetched: facts.map((text, i) => [0, { space: "&self", text, after: 0 }, [2], i] as const) }),
      frame(landed, "bind", "land", after),
    ];
    const plan = blocksOf(runOf(semantic, settings), settings);
    const slot = room(plan.primitives[0]!, "h0", [2]);
    const routes = plan.routed[1]!.filter(route => route.phase === "transfer");
    assert.equal(routes.length, 2);
    for (const route of routes) {
      const fitted = fittedRoom(room(plan.primitives[2]!, route.landingCell!, [2]), slot);
      close(size(token(flight(plan, 1, route, 1)).bounds), size(fitted), "copy reaches the shared pattern slot");
      close(size(room(sample(plan, 2, .5).ink, route.landingCell!, [2])), size(fitted), "handover stays fitted");
      close(room(sample(plan, 2, 1).ink, route.landingCell!, [2]), room(plan.primitives[2]!, route.landingCell!, [2]), "handover restores natural size");
    }
    const atEnd = sample(plan, 1, 1).ink;
    assert.ok(atEnd.filter(one => one.key === "t:[h0,2]").every(one => one.opacity === 0), "the filled variable never flashes back at the transfer boundary");
    const placed = positionBlockSpaces(plan, semantic, new Map(), new Map([
      ["h0", { x: 113, y: -37 }], ["h1", { x: -43, y: 61 }], ["h2", { x: 79, y: 29 }],
    ]));
    for (const route of routes) {
      const fitted = fittedRoom(room(plan.primitives[2]!, route.landingCell!, [2]), slot);
      close(room(sample(placed, 2, .5).ink, route.landingCell!, [2]), fitted.map((v, i) => v + (i % 2 ? -37 : 113)),
        "the parked copy follows its source slot's manual placement");
      close(room(sample(placed, 2, 1).ink, route.landingCell!, [2]), room(placed.primitives[2]!, route.landingCell!, [2]),
        "the settled copy follows its destination's manual placement");
    }
  } finally { engine.dispose(); }
});
