/**
 * Purpose: hold that a hole a value is carried into stands as it rests until
 *   the value covers it, in both lanes, over the opening catalog examples and
 *   the recorded programs: wherever a destination's name is drawn fainter than
 *   it rests, a travelling copy is drawn over it. And hold that in the block
 *   lane no block's filled surface paints over that block's own glyph.
 * Assumes: runs are laid out and drawn as the workspace draws them, through
 *   src/workspace/run.ts `runOf`, `drawingMarkupOf` and `blockMarkupAt` with the
 *   run's own camera and the shipped settings; a step's route records name each
 *   destination by its key (`RouteRecord.targetKey`), the node's key in the
 *   graph lane and the glyph's key in the block lane [source
 *   2026-09-30T23:21:28+10:00: src/frames.ts `interpolate`, src/animation.ts
 *   `openings`]. A copy is measured as it is drawn: a path by the numbers of
 *   its `d` moved by its translate, a glyph by its advance at its size about
 *   its centre, the whole moved by its group's translate and scale.
 * Owns resources: one engine per program, through `settledSource`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { blockDrawingMarkupAt, type BlockPlan } from "../src/animation.js";
import { primitiveBounds, type Primitive } from "../src/blocks.js";
import { CANVAS_BG } from "../src/color.js";
import type { Bounds } from "../src/field.js";
import { textUnits } from "../src/layout.js";
import { serialize } from "../src/markup.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import type { RouteRecord } from "../src/substitution.js";
import { ADVANCE } from "../src/typefaces.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt, stepDrawing } from "../src/workspace/model.js";
import { blocksOf, drawingMarkupOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** How much fainter than it rests a name may be drawn before it counts as faded: the opacity written to three decimals, twice. */
const FAINTER = 0.002;

const RUNS: readonly (readonly [string, string])[] = [
  ...CATALOG.filter((example) => example.opening).map((example) => [`the ${example.id} example`, example.source] as const),
  ...Object.entries(PROGRAMS),
];

/** Whether two boxes share any area. */
function meet(first: Bounds, second: Bounds): boolean {
  return Math.min(first[2], second[2]) > Math.max(first[0], second[0]) && Math.min(first[3], second[3]) > Math.max(first[1], second[1]);
}

/** The destinations a step carries a value into: its transfer records that travel as a drawing. */
function destinations(records: readonly RouteRecord[] | undefined): Set<string> {
  return new Set((records ?? []).filter((record) => (record.phase ?? "transfer") === "transfer" && record.drawing).map((record) => record.targetKey));
}

/** The numbers of a transform's `translate(x y)` and `scale(s)`, absent ones as the identity. */
function transformOf(element: Element): { readonly x: number; readonly y: number; readonly scale: number } {
  const written = element.getAttribute("transform") ?? "";
  const moved = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(written);
  const scaled = /scale\(([-\d.e]+)\)/.exec(written);
  return { x: Number(moved?.[1] ?? 0), y: Number(moved?.[2] ?? 0), scale: Number(scaled?.[1] ?? 1) };
}

/** How strongly an element is drawn: every opacity from it out to the root, multiplied. */
function strength(element: Element): number {
  let product = 1;
  for (let at: Element | null = element; at !== null && at.nodeType === 1; at = at.parentNode as Element | null) {
    const opacity = at.getAttribute("opacity");
    if (opacity !== null && opacity !== "") product *= Number(opacity);
  }
  return product;
}

/** The box a copy's group is drawn in, from the primitives written inside it; null for an empty group. */
function copyBox(group: Element): Bounds | null {
  const { x, y, scale } = transformOf(group);
  let box: Bounds | null = null;
  const take = (edges: Bounds): void => {
    const placed: Bounds = [x + edges[0] * scale, y + edges[1] * scale, x + edges[2] * scale, y + edges[3] * scale];
    box = box === null ? placed : [Math.min(box[0], placed[0]), Math.min(box[1], placed[1]), Math.max(box[2], placed[2]), Math.max(box[3], placed[3])];
  };
  for (const path of Array.from(group.getElementsByTagName("path"))) {
    const numbers = (path.getAttribute("d") ?? "").match(/-?\d*\.?\d+(?:e-?\d+)?/g)?.map(Number) ?? [];
    const moved = transformOf(path);
    const xs = numbers.filter((_, index) => index % 2 === 0), ys = numbers.filter((_, index) => index % 2 === 1);
    if (xs.length > 0) take([Math.min(...xs) + moved.x, Math.min(...ys) + moved.y, Math.max(...xs) + moved.x, Math.max(...ys) + moved.y]);
  }
  for (const text of Array.from(group.getElementsByTagName("text"))) {
    const size = Number(text.getAttribute("font-size") ?? 0);
    const stretched = /scale\(([-\d.e]+) 1\)/.exec(text.getAttribute("transform") ?? "");
    const half = (textUnits(text.textContent ?? "") * ADVANCE * size * Number(stretched?.[1] ?? 1)) / 2;
    const cx = Number(text.getAttribute("x") ?? 0), cy = Number(text.getAttribute("y") ?? 0);
    take([cx - half, cy - size / 2, cx + half, cy + size / 2]);
  }
  return box;
}

/** Every drawing of a step's transition, its settled ends left out, since a settled drawing is the frame itself. */
function inside(run: ReturnType<typeof runOf>, step: number): number[] {
  const from = stepDrawing(run, step - 1), to = stepDrawing(run, step);
  return Array.from({ length: Math.max(0, to - from - 1) }, (_, index) => from + 1 + index);
}

/**
 * The graph lane: each destination node's label, its strength and box, and
 * every copy drawn in flight, read from one drawing's markup.
 */
function graphDrawing(run: ReturnType<typeof runOf>, drawing: number, wanted: ReadonlySet<string>) {
  const svg = serialize(drawingMarkupOf(run, drawing, settings, "c-", undefined, CANVAS_BG, new Map(), "run"));
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const holes = new Map<string, { readonly strength: number; readonly box: Bounds }>();
  for (const group of Array.from(document.getElementsByTagName("g"))) {
    if (!(group.getAttribute("class") ?? "").split(" ").includes("mg-node")) continue;
    const key = JSON.parse(group.getAttribute("data-ink") ?? "[]")[1] as string | undefined;
    if (key === undefined || !wanted.has(key)) continue;
    const label = Array.from(group.getElementsByTagName("text"))[0];
    const polygon = Array.from(group.getElementsByTagName("polygon"))[0];
    if (label === undefined || polygon === undefined) continue;
    const { x, y } = transformOf(group);
    const points = (polygon.getAttribute("points") ?? "").trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
    const xs = points.map(([px]) => px! + x), ys = points.map(([, py]) => py! + y);
    holes.set(key, { strength: strength(label), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  }
  const copies = Array.from(document.getElementsByTagName("g"))
    .filter((group) => group.getAttribute("class") === "mg-sub-value" && strength(group) > 0)
    .map(copyBox)
    .filter((box): box is Bounds => box !== null);
  return { holes, copies };
}

/** The block lane: each destination glyph's strength and box, and every copy's ink, read through the drawing's own primitives. */
function blockDrawing(run: ReturnType<typeof runOf>, plan: BlockPlan, drawing: number, wanted: ReadonlySet<string>) {
  let frame: readonly Primitive[] = [], values: readonly Primitive[] = [];
  blockDrawingMarkupAt(plan, sampleAt(run, drawing), CANVAS_BG, (primitives, travelling) => {
    frame = primitives;
    values = travelling;
  }, "run", "c-");
  const holes = new Map<string, { readonly strength: number; readonly box: Bounds }>();
  for (const primitive of frame) {
    if (primitive.kind === "text" && wanted.has(primitive.key)) holes.set(primitive.key, { strength: primitive.opacity, box: primitiveBounds(primitive) });
  }
  const copies = values.filter((primitive) => primitive.kind !== "hit" && primitive.opacity > 0).map(primitiveBounds);
  return { holes, copies, frame };
}

for (const [name, source] of RUNS) {
  test(`${name}: a hole a value is carried into is drawn as it rests until the value covers it, in both lanes`, async (t) => {
    const run = runOf(await settledSource(source));
    const plan = blocksOf(run, settings);
    const faded: string[] = [];
    let checked = 0;
    for (let step = 1; step < run.semantic.length; step++) {
      const lanes = [
        ["graph", destinations(run.prepared[step]!.substitutions), graphDrawing] as const,
        ["blocks", destinations(plan.routed[step]), (drawn: typeof run, at: number, wanted: ReadonlySet<string>) => blockDrawing(drawn, plan, at, wanted)] as const,
      ];
      for (const [lane, wanted, read] of lanes) {
        if (wanted.size === 0) continue;
        const resting = read(run, stepDrawing(run, step - 1), wanted).holes;
        for (const drawing of inside(run, step)) {
          const { holes, copies } = read(run, drawing, wanted);
          for (const [key, hole] of holes) {
            const rests = resting.get(key)?.strength;
            if (rests === undefined) continue;
            checked += 1;
            if (hole.strength < rests - FAINTER && !copies.some((copy) => meet(copy, hole.box))) {
              faded.push(`${lane} step ${step} drawing ${drawing}: ${key} drawn at ${hole.strength.toFixed(3)} of ${rests.toFixed(3)} with no copy over it`);
            }
          }
        }
      }
    }
    assert.deepEqual(faded.slice(0, 12), []);
    t.diagnostic(`${checked} destination names read`);
  });

  test(`${name}: no block's filled surface paints over that block's own glyph`, async () => {
    const run = runOf(await settledSource(source));
    const plan = blocksOf(run, settings);
    const buried: string[] = [];
    for (let drawing = 0; drawing < run.count; drawing++) {
      const { frame } = blockDrawing(run, plan, drawing, new Set());
      // A block's glyph and its surfaces share its identity, a surface's
      // possibly with a paint part after a colon (`:bound`); a block arriving
      // where another leaves has an identity of its own and may cover it.
      const glyphs = new Set<string>();
      for (const primitive of frame) {
        if (primitive.opacity <= FAINTER || primitive.identity === "") continue;
        if (primitive.kind === "text") glyphs.add(primitive.identity);
        // A glyph's matte (`paintedInk`) is its own paint layer, painted just
        // under it, so only the block's surfaces are held beneath its glyph.
        else if (primitive.kind === "path" && primitive.fill !== "none" && !primitive.identity.endsWith(":surface")) {
          const identity = primitive.identity;
          const owners = [identity, ...Array.from(identity.matchAll(/:/g), (colon) => identity.slice(0, colon.index))];
          if (owners.some((owner) => glyphs.has(owner))) buried.push(`drawing ${drawing}: ${identity} painted over its glyph`);
        }
      }
    }
    assert.deepEqual(buried.slice(0, 12), []);
  });
}
