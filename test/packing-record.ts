/**
 * Purpose: grade the placement of every catalog example and recorded program
 *   against a lower bound on the stage any placement of the same units needs,
 *   and write both in the shape of `fixtures/packing-bound.json`, so a change
 *   in how compact the placement is shows as a reviewed fixture diff.
 * Assumes: `stagedPacking` stages a run exactly as the workspace does, and at
 *   every turn its units are pairwise at least `gap` apart and each inside its
 *   space's box, which keeps `pad` round what the space holds [source:
 *   src/stage.ts `stage`, which places each space's units with `place` and the
 *   spaces' boxes with `place` again, both at FORM_GAP; tested
 *   2026-09-27T20:34:00+10:00: test/disjoint-frames.test.ts].
 * Guarantees: `packingBound` reads the units' sizes, their pads, the gap and
 *   the room, never where the units stand, so it bounds every placement of
 *   them, this one included; no placement the model accepts has a
 *   `packingWorst` below it by more than a relative 1e-9 of rounding [tested
 *   2026-09-27T21:20:20+10:00: test/packing.test.ts "no placement the model
 *   accepts goes below the bound"].
 * Owns resources: packingAnswer temporarily mocks Date.now and restores the
 *   previous method in finally, including when reduction fails.
 * [tested 2026-09-29T02:59:01+10:00: test/packing.test.ts wall-clock inputs repeat and the prior clock survives success and failure]
 * Guarded by: packingAnswers and test/packing.test.ts call packingAnswer
 *   sequentially; record modules and test files run in separate processes.
 * [source 2026-09-29T02:55:04+10:00: packingAnswers loop, test/packing.test.ts describe and tools/record-fixtures.mjs recordAll]
 * Decides: packing fixtures use 2026-01-01T00:00:00Z as their wall-clock input.
 * [source 2026-09-29T02:55:04+10:00: packingAnswer below; tools/record-fixtures.mjs recordAll]
 * [source: https://github.com/MesTTo/AgenticMind/blob/8bbbd9bd6a7f96fdba727b4cd6411ae31c7c99d3/web/src/bin.ts#L84-L88,
 *  packBin's bisection starts from the same area and largest-box bound for a
 *  container of a given aspect]
 */

import { mock } from "node:test";
import type { Edges, Point } from "../src/placement.js";
import type { Packing, PackedUnit } from "../src/stage.js";
import { stagedPacking } from "../src/graph-frames.js";
import { CATALOG } from "../src/workspace/catalog.js";
import type { Recorded } from "./fixture.js";
import { PROGRAMS, settledSource } from "./programs.js";

/** Which of a turn's three lower bounds is the largest. */
export type Term = "area" | "width" | "height";

/**
 * The three quantities no stage holding a turn's units can go below, each as a
 * `worst` (below): the units' area, gap-padded, spread over a room of the
 * stage's shape; the widest unit with its space's pad; and the tallest.
 */
export interface Terms {
  readonly area: (area: number, room: Point) => number;
  readonly width: (widest: number, room: Point) => number;
  readonly height: (tallest: number, room: Point) => number;
}

/**
 * The terms as they are. A stage `X` by `Y` with `X * Y` at least `area` has
 * `max(X * roomY, Y * roomX)` at least `sqrt(area * roomX * roomY)`, since the
 * larger of two numbers is at least their geometric mean; `X` at least the
 * widest gives `X * roomY` at least `widest * roomY`, and `Y` at least the
 * tallest gives `Y * roomX` at least `tallest * roomX`.
 */
export const TERMS: Terms = {
  area: (area, room) => Math.sqrt(area * room[0] * room[1]),
  width: (widest, room) => widest * room[1],
  height: (tallest, room) => tallest * room[0],
};

/**
 * How much of a room of the stage's shape an extent needs, as the old packer
 * measured it: `max((width + gap) * roomY, (height + gap) * roomX)`, so two
 * extents compare by the scale each can be drawn at in that room, and a ratio
 * of two is the ratio of those scales.
 *
 * The gap is the half gap every unit keeps on each side: units padded by it
 * no longer overlap, and they lie inside the extent grown by it.
 */
export function packingWorst(edges: Edges, room: Point, gap: number): number {
  return Math.max((edges[2] - edges[0] + gap) * room[1], (edges[3] - edges[1] + gap) * room[0]);
}

/**
 * The least `packingWorst` any stage holding one turn's units can have, and
 * which term sets it, or null for a turn that draws nothing.
 *
 * The units are pairwise at least `gap` apart, so padded by half the gap on
 * every side they do not overlap, and they lie inside the stage grown by the
 * same half gap: the stage, grown, is at least their padded area, `sum of
 * (width + gap) * (height + gap)`. Each unit sits inside its space's box, so
 * the stage is at least as wide as a unit and its pad across, and as tall as
 * a unit and its pad down. Where the units stand is never read.
 * Time: O(U) for the turn's U units.
 */
export function turnBound(
  units: readonly PackedUnit[],
  room: Point,
  gap: number,
  terms: Terms = TERMS,
): { readonly value: number; readonly term: Term } | null {
  if (units.length === 0) return null;
  let area = 0;
  let widest = 0;
  let tallest = 0;
  for (const { edges, pad } of units) {
    const width = edges[2] - edges[0];
    const height = edges[3] - edges[1];
    area += (width + gap) * (height + gap);
    widest = Math.max(widest, width + pad[0] + gap);
    tallest = Math.max(tallest, height + pad[1] + gap);
  }
  const values: [Term, number][] = [
    ["area", terms.area(area, room)],
    ["width", terms.width(widest, room)],
    ["height", terms.height(tallest, room)],
  ];
  let best = values[0] as [Term, number];
  for (const each of values) if (each[1] > best[1]) best = each;
  return { value: best[1], term: best[0] };
}

/** The bound on a run's stage: the largest over its turns, and the turn and term that set it. */
export function packingBound(
  packing: Packing,
  terms: Terms = TERMS,
): { readonly value: number; readonly turn: number; readonly term: Term } | null {
  let best: { value: number; turn: number; term: Term } | null = null;
  packing.turns.forEach((one, turn) => {
    const found = turnBound(one.units, packing.room, packing.gap, terms);
    if (found !== null && (best === null || found.value > best.value)) best = { ...found, turn };
  });
  return best;
}

/** How a run's placement stands against its bound. */
export interface Certificate {
  readonly turns: number;
  /** The union's width and height, in the units forms are placed in. */
  readonly union: readonly [number, number];
  readonly worst: number;
  readonly bound: number;
  /** `worst / bound`: the placement is at most this far from the most compact stage the run allows. */
  readonly ratio: number;
  /** The turn whose units set the bound, and the term that did. */
  readonly binding: { readonly turn: number; readonly term: Term };
  /** How compact that turn is on its own: its spaces' boxes together against its bound. */
  readonly turnRatio: number;
  /** How much more the run's union needs than that turn does on its own. */
  readonly overRun: number;
}

/** A run's certificate from its packing. */
export function certificate(packing: Packing): Certificate {
  const bound = packingBound(packing);
  const union = packing.union;
  if (bound === null || union === null) throw new RangeError("a run that draws nothing has no stage to grade");
  const worst = packingWorst(union, packing.room, packing.gap);
  const own = packing.turns[bound.turn]?.extent ?? null;
  if (own === null) throw new RangeError(`turn ${bound.turn} sets the bound and draws no box`);
  const alone = packingWorst(own, packing.room, packing.gap);
  return {
    turns: packing.turns.length,
    union: [union[2] - union[0], union[3] - union[1]],
    worst,
    bound: bound.value,
    ratio: worst / bound.value,
    binding: { turn: bound.turn, term: bound.term },
    turnRatio: alone / bound.value,
    overRun: worst / alone,
  };
}

/** Every catalog example and recorded program, named apart since a program may share an example's name. */
export function runs(): [string, string][] {
  return [
    ...CATALOG.map((example): [string, string] => [`catalog/${example.id}`, example.source]),
    ...Object.entries(PROGRAMS).map(([name, source]): [string, string] => [`program/${name}`, source]),
  ];
}

/**
 * A certificate with a repeatable wall-clock input. The engine's current-time
 * reads Date.now through Emscripten's _emscripten_date_now; different timestamp
 * glyphs legitimately produce different placements. Only this fixture boundary
 * pins the clock; browser runs and the live drawing audits keep their real input.
 * [source 2026-09-29T02:55:04+10:00: tsmetta@0.0.1-alpha.2 _host/swipl-web.cjs,
 * sha256 97711abbfc0682f760a33a2fa63a10298faea1317f0f122141342a4752bf3a2e]
 */
export async function packingAnswer(source: string): Promise<Certificate> {
  const clock = mock.method(Date, "now", () => Date.UTC(2026, 0, 1));
  try { return certificate(stagedPacking(await settledSource(source))); }
  finally { clock.mock.restore(); }
}

/** Every run's certificate, by name, at the same fixture clock. */
export async function packingAnswers(): Promise<Record<string, Certificate>> {
  const answers: Record<string, Certificate> = {};
  for (const [name, source] of runs()) answers[name] = await packingAnswer(source);
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "packing-bound.json": () => packingAnswers(),
};
