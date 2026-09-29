/**
 * Purpose: pin the block carry's departure, slot-sized landing and natural
 *   settled size to independently measured primitive and SVG geometry.
 * Owns resources: settledSource disposes an engine for each complete program.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { blockDrawingAt, type BlockPlan } from "../src/animation.js";
import { beneathSpan, blockBindingDrawing } from "../src/binding-drawing.js";
import { makePrimitive, pathBounds, structuralPath, type Primitive } from "../src/blocks.js";
import type { Bounds } from "../src/field.js";
import { open } from "../src/engine.js";
import { frame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { interpolateSubstitutions, type RouteRecord } from "../src/substitution.js";
import { escapeAttr } from "../src/svg.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { positionBlockSpaces } from "../src/workspace/spaces.js";
import { settledSource } from "./programs.js";
import { BLOCK_CARRY_PROGRAMS } from "./block-carry-programs.js";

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
  const clock = .5 + progress / 4;
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    const hop = interpolateSubstitutions(plan.routed[turn - 1]!, plan.routed[turn]!, middle, plan.motion)
      .find(p => p.sourceKey === route.sourceKey && p.targetKey === route.targetKey);
    const own = hop === undefined ? 0 : (hop.reveal + hop.prepare + hop.progress) / 3;
    if (own < clock) low = middle; else high = middle;
  }
  const svg = sample(plan, turn, (low + high) / 2).svg;
  const tag = `<g class="mg-sub-value" data-source="${escapeAttr(route.sourceKey)}" data-target="${escapeAttr(route.targetKey)}"`;
  const start = svg.indexOf(tag);
  assert.ok(start >= 0, `the value is absent at flight ${progress}: ${route.sourceKey} -> ${route.targetKey}`);
  return svg.slice(start, svg.indexOf("</g>", start));
}

/** The outer path and glyph metrics in the actual SVG carried over the blocks. */
function token(svg: string): { bounds: Bounds; glyphs: readonly (readonly number[])[] } {
  const path = /<path [^>]* d="([^"]+)"[^>]* transform="translate\(([-\d.]+) ([-\d.]+)\)"/.exec(svg);
  assert.ok(path, "the value has no root outline");
  const bounds = pathBounds(makePrimitive({ kind: "path", key: "token", path: path[1]!, tx: Number(path[2]), ty: Number(path[3]) }));
  const glyphs = [...svg.matchAll(/<text ([^>]+)>/g)].map(([, attr]) => {
    const size = Number(/font-size="([^"]+)"/.exec(attr!)![1]);
    const sx = Number(/scale\(([^ ]+) 1\)/.exec(attr!)?.[1] ?? 1);
    return [size * sx, size] as const;
  });
  return { bounds, glyphs };
}

for (const [name, source] of Object.entries(BLOCK_CARRY_PROGRAMS)) test(`${name}: every routed value lands at the slot size and restores after reflow`, async () => {
  const plan = blocksOf(runOf(await settledSource(source), settings), settings);
  let landings = 0;
  for (let turn = 1; turn + 1 < plan.routed.length; turn++) {
    for (const route of plan.routed[turn]!.filter(one => one.phase === "transfer" && one.drawing)) {
      assert.equal(route.landingCell, undefined, "these runs fork before their copies travel");
      const hole = room(plan.primitives[turn - 1]!, route.into!, route.targetPath!);
      const path = route.landingPath ?? route.targetPath!;
      const parked = room(plan.primitives[turn]!, route.into!, path, route.landingRun);
      close(size(parked), size(hole), `${name} turn ${turn}, ${route.targetKey} landing`);
      const predecessor = plan.routed[turn]!.find(p => p.phase === "transfer" && p.targetKey === route.sourceKey);
      const source = predecessor ? blockBindingDrawing(plan.primitives[turn]!, predecessor.landingCell ?? predecessor.into!,
        predecessor.landingPath ?? predecessor.targetPath!, predecessor.landingRun)! : route.drawing!.source;
      const target = blockBindingDrawing(plan.primitives[turn]!, route.into!, path, route.landingRun)!;
      const dimensions = (ink: readonly Primitive[]) => ink.filter(p => p.kind === "text").map(p => [p.size * (p.textScaleX ?? 1), p.size]);
      const from = dimensions(source.ink), into = dimensions(target.ink);
      for (const progress of [.000001, .25, .5, .75, 1]) {
        const drawn = token(flight(plan, turn, route, progress));
        assert.equal(drawn.glyphs.length, into.length, `${name}: the whole value travels`);
        drawn.glyphs.forEach((glyph, i) => close(glyph, into[i]!.map((v, axis) => from[i]![axis]! * (1 - progress) + v * progress),
          `${name}: shared glyph fit at ${progress}`));
        if (progress === 1 && plan.primitives[turn]!.some(p => p.key === `b:[${[route.into, ...path].join(",")}]`)) {
          close(size(drawn.bounds), size(hole), `${name}: SVG value fills the slot on arrival`);
        }
      }
      const natural = room(plan.primitives[turn + 1]!, route.into!, path, route.landingRun);
      const middle = room(sample(plan, turn + 1, .5).ink, route.into!, path, route.landingRun);
      close(size(middle), size(hole).map((v, i) => Math.min(v, size(natural)[i]!)), `${name}: room before expansion`);
      const settled = room(sample(plan, turn + 1, 1).ink, route.into!, path, route.landingRun);
      close(settled, natural, `${name}: settled at natural geometry`);
      assert.ok(!sample(plan, turn, 1).svg.includes("mg-sub-cover"), "no post-landing wipe");
      landings++;
    }
  }
  assert.ok(landings > 0, `${name}: no routed carry exercised`);
});

for (const name of ["lambda", "handover", "equation", "case"] as const) test(`${name}: keyed arrivals fit their old slots before the enclosing layout restores them`, async () => {
  const plan = blocksOf(runOf(await settledSource(BLOCK_CARRY_PROGRAMS[name]), settings), settings);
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
          const fitted = [value.size * (value.textScaleX ?? 1), value.size]
            .map((length, axis) => length * size(hole)[axis]! / size(natural)[axis]!);
          close([drawn.size * (drawn.textScaleX ?? 1), drawn.size], fitted.map((length, axis) =>
            from[axis]! * (1 - progress * 2) + length * progress * 2), `${name}: keyed departure and fitting flight`);
        }
      }
      close(size(room(sample(plan, turn, .5).ink, ...target)), size(hole), `${name}: keyed landing`);
      close(room(sample(plan, turn, 1).ink, ...target), room(plan.primitives[turn]!, ...target), `${name}: keyed settle`);
      checked++;
    }
  });
  assert.ok(checked > 0, `${name}: no direct landing checked`);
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
      close(size(token(flight(plan, 1, route, 1)).bounds), size(slot), "copy reaches the shared pattern slot");
      close(size(room(sample(plan, 2, .5).ink, route.landingCell!, [2])), size(slot), "handover stays fitted");
      close(room(sample(plan, 2, 1).ink, route.landingCell!, [2]), room(plan.primitives[2]!, route.landingCell!, [2]), "handover restores natural size");
    }
    const atEnd = sample(plan, 1, 1).ink;
    assert.ok(atEnd.filter(one => one.key === "t:[h0,2]").every(one => one.opacity === 0), "the filled variable never flashes back at the transfer boundary");
    const placed = positionBlockSpaces(plan, semantic, new Map(), new Map([
      ["h0", { x: 113, y: -37 }], ["h1", { x: -43, y: 61 }], ["h2", { x: 79, y: 29 }],
    ]));
    for (const route of routes) {
      close(room(sample(placed, 2, .5).ink, route.landingCell!, [2]), slot.map((v, i) => v + (i % 2 ? -37 : 113)),
        "the parked copy follows its source slot's manual placement");
      close(room(sample(placed, 2, 1).ink, route.landingCell!, [2]), room(placed.primitives[2]!, route.landingCell!, [2]),
        "the settled copy follows its destination's manual placement");
    }
  } finally { engine.dispose(); }
});
