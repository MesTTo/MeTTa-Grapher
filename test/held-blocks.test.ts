/**
 * Purpose: hold the block lane to outlining, dotted, exactly the parts a
 *   turn's forms take as written, in the rhythm the graph lane dots the line
 *   into each, the two lanes to marking the same parts, and each outline to
 *   ringing what a drawing draws for its part, never kept among the turn's
 *   primitives where a reader would take it for the part's own drawing.
 * Assumes: a frame's `held` names every argument a form in its calls takes as
 *   written, by the head counted from its focus and the path in that head's
 *   term, which test/held-arguments.test.ts holds against the engine's own
 *   answers [source 2026-09-28T16:43:23+10:00: src/reduce-model.ts
 *   `ReductionFrame.held`; src/animation.ts `BlockPlan.laidAs`, the frame a
 *   turn draws the terms of].
 * Owns resources: one engine per run, through `settledSource`.
 * [source 2026-09-29T01:04:43+10:00: test/programs.ts settledSource disposes in finally]
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { blockDrawing, type BlockPlan } from "../src/animation.js";
import { BOUND, heldMarks, heldOutlines, makePrimitive, pathKey, structuralPath, type Primitive } from "../src/blocks.js";
import { HELD_DOT, HELD_PERIOD } from "../src/layout.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** Each part a frame's forms take as written, by its structural path, cell first. */
function heldParts(frame: ReductionFrame): Set<string> {
  const cells = cellsOf(frame);
  const offset = frame.focus?.[0] ?? 0;
  return new Set(frame.held.flatMap(([head, path]) => {
    const cell = cells[offset + head];
    return cell === undefined ? [] : [pathKey([cell, ...path])];
  }));
}

/** The structural path, cell first, of each part a turn draws a room for: a block, a pill or a bare atom's room. */
function rooms(primitives: readonly Primitive[]): Set<string> {
  return new Set(primitives.flatMap((primitive) =>
    (primitive.key.startsWith("b:") || primitive.key.startsWith("r:")) && primitive.dataPath !== null ? [primitive.dataPath] : []));
}

/** The part an outline rings, by its structural path: an outline is keyed as that part is, under `h:`. */
function ringed(outline: Primitive): string {
  return pathKey(structuralPath(`b${outline.key.slice(1)}`) ?? []);
}

/** What drawing `index` of a plan draws. */
function drawnAt(plan: BlockPlan, index: number): readonly Primitive[] {
  let drawn: readonly Primitive[] = [];
  blockDrawing(plan, index, undefined, (primitives) => {
    drawn = primitives;
  });
  return drawn;
}

/**
 * Whether an outline rings a block or glyph drawn beside it: a path's outline
 * is the drawn path it follows, and a glyph's the pill round it, centred on it.
 * A part a value has landed in is drawn by its hole's surface until the
 * value's ink materializes (`BOUND`), and its outline follows that surface.
 */
function follows(outline: Primitive, drawn: readonly Primitive[]): boolean {
  const part = outline.identity.slice(2);
  return drawn.some((primitive) => (primitive.identity === part || primitive.identity === `${part}${BOUND}`) && (primitive.kind === "path"
    ? primitive.path === outline.path && primitive.tx === outline.tx && primitive.ty === outline.ty
    : primitive.kind === "text" && Math.abs(outline.ty + outline.h / 2 - primitive.y) < 1e-6 &&
      outline.tx < primitive.x && primitive.x < outline.tx + outline.w));
}

/** How many outlines the runs' tests found, so the property is known to have been exercised. */
let found = 0;

const RUNS: [string, string][] = [
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
  ["reflected builtins", "!(import! &self (library lib_reflect))\n!(is-member let (collapse (builtins)))\n"],
];

test("a held outline keeps the graph lane's dot-to-gap ratio at every drawing scale", () => {
  const block = makePrimitive({ kind: "path", key: "b:[part]", identity: "[part]", dataPath: "[part]",
    path: "M0 0H40V20H0Z", fill: "none", stroke: "#ffffff" });
  const marks = heldMarks([block], new Set(["[part]"]));
  fc.assert(fc.property(fc.double({ min: 1e-9, max: 1e6, noNaN: true }), scale => {
    const outline = heldOutlines([block], null, marks, 1, scale).find(one => one.key.startsWith("h:"))!;
    const [dot, gap] = outline.dash.split(" ").map(Number) as [number, number];
    assert.ok(dot > 0 && gap > 0, `${scale}: ${outline.dash}`);
    assert.ok(Math.abs(dot / (dot + gap) - HELD_DOT / HELD_PERIOD) < 1e-12, `${scale}: ${outline.dash}`);
  }), { seed: 2835, numRuns: 300 });
});

test("a part a value has landed in keeps one outline as strong as the part is drawn, from its hole's surface to its value's glyph", () => {
  // The turn's own ink for the part, a bare atom's room and its glyph centred
  // on the room's row, and the hole's surface turned the value's (`BOUND`),
  // which draws the part until the glyph materializes over it.
  const room = makePrimitive({ kind: "hit", key: "r:[part]", identity: "[part]", dataPath: "[part]", x: 10, y: 4, w: 12, h: 16 });
  const glyph = makePrimitive({ kind: "text", key: "t:[part]", identity: "[part]", text: "2", x: 16, y: 12, size: 12 });
  const surface = makePrimitive({ kind: "path", key: "b:[part]", identity: `[part]${BOUND}`, path: "M0 0H20V16H0Z", tx: 6, ty: 4,
    fill: "#21262d", stroke: "none" });
  const marks = heldMarks([room, glyph], new Set(["[part]"]));
  fc.assert(fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (materialized) => {
    const drawn = [{ ...surface, opacity: 1 - materialized }, { ...glyph, opacity: materialized }].filter((one) => one.opacity > 0);
    const outlines = heldOutlines(drawn, null, marks, 1, 1).filter((one) => one.key.startsWith("h:"));
    assert.equal(outlines.length, 1, `${materialized}: ${outlines.map((one) => one.identity).join(" ")}`);
    const [outline] = outlines as [Primitive];
    assert.equal(outline.identity, "h:[part]", `${materialized}`);
    assert.ok(Math.abs(outline.opacity - 1) < 1e-12, `${materialized}: drawn at ${outline.opacity}`);
    assert.ok(follows(outline, drawn), `${materialized}: rings nothing drawn`);
  }), { seed: 3011, numRuns: 300, examples: [[0], [1], [0.5]] });
});

test("a held glyph crossing over to a new spelling keeps one outline as strong as the part is drawn", () => {
  // The departing copy and the arriving one of one part, in its place, as a
  // transition draws a pair that cannot morph.
  const room = makePrimitive({ kind: "hit", key: "r:[part]", identity: "[part]", dataPath: "[part]", x: 10, y: 4, w: 12, h: 16 });
  const old = makePrimitive({ kind: "text", key: "t:[part]:x", identity: "[part]", text: "10", x: 16, y: 12, size: 12 });
  const fresh = makePrimitive({ kind: "text", key: "t:[part]", identity: "[part]", text: "7", x: 16, y: 12, size: 12 });
  const marks = heldMarks([room, fresh], new Set(["[part]"]));
  fc.assert(fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (crossed) => {
    const drawn = [{ ...old, opacity: 1 - crossed }, { ...fresh, opacity: crossed }].filter((one) => one.opacity > 0);
    const outlines = heldOutlines(drawn, null, marks, 1, 1).filter((one) => one.key.startsWith("h:"));
    assert.equal(outlines.length, 1, `${crossed}: ${outlines.map((one) => one.key).join(" ")}`);
    const [outline] = outlines as [Primitive];
    assert.ok(Math.abs(outline.opacity - 1) < 1e-12, `${crossed}: drawn at ${outline.opacity}`);
    assert.ok(follows(outline, drawn), `${crossed}: rings nothing drawn`);
  }), { seed: 3012, numRuns: 300, examples: [[0], [1], [0.5]] });
});

for (const [name, source] of RUNS) {
  test(`${name}: every settled block turn outlines dotted exactly what its forms take as written, as the graph lane dots it, and every outline rings what is drawn`, async () => {
    const semantic = await settledSource(source);
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
    const wrong: string[] = [];
    let outlined = 0;
    // A turn's primitives are what a drawing's readers take a part's own
    // drawing from, so none of them is an outline.
    plan.primitives.forEach((primitives, turn) => {
      const kept = primitives.find((primitive) => primitive.key.startsWith("h:"));
      if (kept !== undefined) wrong.push(`turn ${turn}: ${kept.key} is kept among the turn's primitives`);
    });
    // Each settled drawing, the opening one and the last of each transition,
    // by the turn it settles on.
    const settled = [[0, 0] as const, ...plan.samples.flatMap((sample, at) =>
      sample.amount === 1 ? [[at + 1, sample.index] as const] : [])];
    for (const [index, turn] of settled) {
      const drawnAs = plan.laidAs[turn] as number;
      const drawn = rooms(plan.primitives[turn]!);
      const wanted = [...heldParts(semantic[drawnAs] as ReductionFrame)].filter((part) => drawn.has(part)).sort();
      const outlines = drawnAt(plan, index).filter((primitive) => primitive.key.startsWith("h:"));
      const got = outlines.map(ringed).sort();
      outlined += got.length;
      if (JSON.stringify(got) !== JSON.stringify(wanted)) wrong.push(`turn ${turn}: outlines ${got.join(" ")} where held ${wanted.join(" ")}`);
      // Dotted in the graph lane's rhythm, at the drawing's scale.
      for (const outline of outlines) {
        const [dot, gap] = outline.dash.split(" ").map(Number) as [number, number];
        if (Math.abs(dot / (dot + gap) - HELD_DOT / HELD_PERIOD) > 1e-3) wrong.push(`turn ${turn}: ${outline.key} is dashed ${outline.dash}`);
      }
      // The graph lane dots the line into each of the same parts, where it draws them.
      if (drawnAs !== turn) continue;
      const frame = run.frames[turn]!;
      const byKey = new Map(frame.nodes.map((node) => [node.key, node]));
      const dotted = new Set(frame.edges.filter((edge) => edge.held === true).flatMap((edge) => {
        const node = byKey.get(edge.b);
        return node?.cell === undefined ? [] : [pathKey([node.cell, ...(node.at ?? [])])];
      }));
      for (const part of got) {
        const node = frame.nodes.find((one) => one.cell !== undefined && pathKey([one.cell, ...(one.at ?? [])]) === part);
        if (node !== undefined && !dotted.has(part)) wrong.push(`turn ${turn}: ${part} is outlined in the block lane and drawn plain in the graph lane`);
      }
    }
    // Part way through each transition, where a block is carried, held still
    // for a value to land in or risen in, every outline is where its block or
    // glyph is drawn: the drawing nearest each transition's middle.
    const middles = new Map<number, number>();
    plan.samples.forEach((sample, at) => {
      const best = middles.get(sample.index);
      if (best === undefined || Math.abs(sample.amount - 0.5) < Math.abs(plan.samples[best - 1]!.amount - 0.5)) middles.set(sample.index, at + 1);
    });
    for (const index of middles.values()) {
      const drawn = drawnAt(plan, index);
      for (const outline of drawn.filter((primitive) => primitive.key.startsWith("h:"))) {
        if (!follows(outline, drawn)) wrong.push(`drawing ${index}: ${outline.key} rings nothing drawn`);
      }
    }
    found += outlined;
    assert.deepEqual(wrong.slice(0, 8), []);
  });
}

test("some turn of the runs outlines what a form takes as written", () => {
  assert.ok(found > 0, "no turn outlined anything");
});
