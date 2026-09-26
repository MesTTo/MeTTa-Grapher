/**
 * Purpose: solve every field fixture in `fixtures/field.json` and write the
 *   answers in the shape of `fixtures/field-solved.json`; and rebuild the packing
 *   objective, its lower bound and the metrics independently of `src/field.ts`,
 *   so a test can grade the search without asking the search to grade itself.
 * Assumes: `fixtures/field.json` follows `FieldFixture` below.
 * Guarantees: importing this module solves nothing; a recorded answer holds maps
 *   as objects and numbers as the doubles they are, so an exact comparison is
 *   bit for bit; `packingBound` is at most the `worst` of every placement
 *   `packingObjective` accepts [tested 2026-09-26T20:59:39+10:00: test/field.test.ts "no placement
 *   the rounded model accepts goes below the lower bound"].
 * Fails when: a required fixture field is absent or has the wrong shape.
 */

import {
  Arrangement,
  centreWeight,
  DRIFT_DAMPING,
  DRIFT_PULL,
  FORM_GAP,
  Form,
  MAX_ZOOM,
  PACK_SPREAD,
  REGION_LABEL,
  REGION_PAD,
  Region,
  Step,
  arrange,
  beyond,
  beside,
  box,
  drifted,
  hugged,
  magnified,
  negligible,
  optimalPack,
  pack,
  packedCells,
  reach,
  released,
  settle,
  settleOvershoot,
  worthMoving,
  type ArrangeOptions,
  type Bounds,
  type Point,
  type RegionBox,
  type Size,
} from "../src/field.js";
import { roundHalfEven } from "../src/rounding.js";
import { readFixture, type Recorded } from "./fixture.js";

export type FormSpec = [string, string, number, number, number?];

export interface RegionSpec {
  key: string;
  label: string;
  style?: string;
  split?: boolean;
  children?: RegionSpec[];
}

export interface StepSpec {
  forms: FormSpec[];
  active?: string[];
}

export interface ArrangementSpec {
  centres: [string, Point][];
  zooms: [string, number][];
  stage: Size;
  boxes: RegionBox[];
}

export type FixtureMode = "exact" | "packing";

/** Broad structural schema shared by the small operation-specific fixtures. */
export interface FieldFixture {
  name: string;
  kind: string;
  mode: FixtureMode;
  room?: Bounds;
  held?: Bounds[];
  pad?: number;
  label?: number;
  fits?: number[];
  release?: number;
  form?: FormSpec;
  floor?: number;
  forms?: FormSpec[];
  rect?: Bounds;
  previous?: [string, Point][];
  before?: [string, Point][];
  after?: Point[];
  speeds?: [string, Point][];
  centre?: Point;
  heat?: number;
  pull?: number;
  damping?: number;
  active?: string[];
  bounds?: Bounds;
  regions?: RegionSpec[] | [string, string][];
  /** For a `beside` case: each inner box and the box it is drawn inside. */
  parents?: [string, string][];
  steps?: StepSpec[];
  options?: ArrangeOptions;
  arrangement?: ArrangementSpec;
  sizes?: [string, Size][];
  effort?: number;
  depth?: number;
  spot?: Point;
  size?: Size;
  laid?: [string, [string, Point][]][];
  region?: string;
  cells?: string[];
  items?: [string, number, number][];
  zooms?: [string, number][];
  minScale?: number;
  maxGrowth?: number;
  key?: string;
  boxLabel?: string;
  style?: string;
}

function need<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new TypeError(`fixture is missing ${label}`);
  return value;
}

export function makeForm(spec: FormSpec): Form {
  return new Form(spec[0], spec[1], spec[2], spec[3], spec[4] ?? 0.2);
}

export function makeRegion(spec: RegionSpec): Region {
  return new Region(
    spec.key,
    spec.label,
    spec.style ?? "space",
    spec.split ?? false,
    (spec.children ?? []).map(makeRegion),
  );
}

function makeArrangement(spec: ArrangementSpec): Arrangement {
  return new Arrangement(
    new Map(spec.centres),
    new Map(spec.zooms),
    [...spec.stage],
    spec.boxes.map((box) => ({ ...box })),
  );
}

function arrangementValue(value: Arrangement): Record<string, unknown> {
  return {
    centres: value.centres,
    zooms: value.zooms,
    stage: value.stage,
    boxes: value.boxes,
  };
}

export interface PackingMetrics {
  width: number;
  height: number;
  area: number;
  scale: number;
}

export interface PackingObjective {
  worst: number;
  penalty: number;
  score: number;
}

/**
 * The integer model the search places forms in: the room rounded half to even,
 * each form's size with its gap rounded the same way, and how far a form may be
 * placed from the origin.
 */
interface PackingModel {
  roomX: number;
  roomY: number;
  widths: number[];
  heights: number[];
  limitX: number;
  limitY: number;
}

function packingModel(forms: readonly Form[], rect: Bounds): PackingModel {
  const roomX = Math.max(1, roundHalfEven(rect[2] - rect[0]));
  const roomY = Math.max(1, roundHalfEven(rect[3] - rect[1]));
  const widths = forms.map((form) => roundHalfEven(form.width + FORM_GAP));
  const heights = forms.map((form) => roundHalfEven(form.height + FORM_GAP));
  return {
    roomX,
    roomY,
    widths,
    heights,
    limitX: Math.max(roomX * PACK_SPREAD, Math.max(...widths) + 1),
    limitY: Math.max(roomY * PACK_SPREAD, Math.max(...heights) + 1),
  };
}

/**
 * A value `worst` cannot go below, whatever the placement of these forms.
 *
 * `worst` is `max(extentX * roomY, extentY * roomX)`. The extents hold every
 * form without overlap, so `extentX * extentY` is at least the forms' total
 * area and each extent is at least the widest or tallest form; hence `worst` is
 * at least `sqrt(area * roomX * roomY)`, `widest * roomY` and `tallest * roomX`.
 * A placement whose `worst` is `r` times the bound is within a factor `r` of
 * the least `worst` any placement has.
 * [source 2026-09-26T20:48:56+10:00: https://github.com/MesTTo/AgenticMind/blob/8bbbd9bd6a7f96fdba727b4cd6411ae31c7c99d3/web/src/bin.ts#L84-L88,
 *   packBin's bisection starts from this area and largest-box bound for a
 *   container of a given aspect]
 */
export function packingBound(forms: readonly Form[], rect: Bounds): number {
  const { roomX, roomY, widths, heights } = packingModel(forms, rect);
  const area = widths.reduce((sum, width, index) => sum + width * (heights[index] as number), 0);
  return Math.max(
    Math.sqrt(area * roomX * roomY),
    Math.max(...widths) * roomY,
    Math.max(...heights) * roomX,
  );
}

function centredPenalty(centres: readonly number[], extent: number, maximum: number): number {
  if (centres.length === 0) return 0;
  const sorted = [...centres].sort((left, right) => left - right);
  const median = sorted[Math.floor((sorted.length - 1) / 2)] as number;
  const target = Math.max(2 * extent - maximum, Math.min(maximum, median));
  const offset = Math.max(0, extent - target);
  const used = target + 2 * offset;
  return centres.reduce((total, centre) => total + Math.abs(centre + 2 * offset - used), 0);
}

/** Whether two placements put every form at the same point. */
export function samePlacement(
  forms: readonly Form[],
  left: ReadonlyMap<string, Point>,
  right: ReadonlyMap<string, Point>,
): boolean {
  return forms.every((form) => {
    const a = left.get(form.cell);
    const b = right.get(form.cell);
    return a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1];
  });
}

/**
 * The packing objective of a returned placement, rebuilt here rather than read
 * from `src/field.ts`, so the search is not graded by its own scorer.
 *
 * `hint` scores a raw greedy placement the way `evaluateGreedyHint` in
 * `src/field.ts` does: each form's left and top edge, shifted so the least is
 * zero, is rounded half to even and clamped inside the limit. A searched
 * placement already holds the centres of the rounded, gap-padded intervals.
 */
export function packingObjective(
  forms: readonly Form[],
  placed: ReadonlyMap<string, Point>,
  rect: Bounds,
  activeCells: Iterable<string>,
  hint: boolean,
): PackingObjective {
  const { roomX, roomY, widths, heights, limitX, limitY } = packingModel(forms, rect);
  let lefts: number[];
  let tops: number[];
  if (hint) {
    const rawLefts = forms.map((form) => (placed.get(form.cell) as Point)[0] - form.width / 2);
    const rawTops = forms.map((form) => (placed.get(form.cell) as Point)[1] - form.height / 2);
    const leastX = Math.min(...rawLefts);
    const leastY = Math.min(...rawTops);
    lefts = rawLefts.map((left, index) => (
      Math.max(0, Math.min(limitX - (widths[index] as number), roundHalfEven(left - leastX)))
    ));
    tops = rawTops.map((top, index) => (
      Math.max(0, Math.min(limitY - (heights[index] as number), roundHalfEven(top - leastY)))
    ));
  } else {
    const rawLefts = forms.map((form, index) => (
      (placed.get(form.cell) as Point)[0] - rect[0] - (widths[index] as number) / 2
    ));
    const rawTops = forms.map((form, index) => (
      (placed.get(form.cell) as Point)[1] - rect[1] - (heights[index] as number) / 2
    ));
    const leastX = Math.min(...rawLefts);
    const leastY = Math.min(...rawTops);
    lefts = rawLefts.map((left) => roundHalfEven(left - leastX));
    tops = rawTops.map((top) => roundHalfEven(top - leastY));
  }
  for (let index = 0; index < forms.length; index += 1) {
    assertModelCoordinate(lefts[index] as number, widths[index] as number, limitX, "horizontal");
    assertModelCoordinate(tops[index] as number, heights[index] as number, limitY, "vertical");
    for (let other = 0; other < index; other += 1) {
      const apartX = (lefts[index] as number) + (widths[index] as number) <= (lefts[other] as number)
        || (lefts[other] as number) + (widths[other] as number) <= (lefts[index] as number);
      const apartY = (tops[index] as number) + (heights[index] as number) <= (tops[other] as number)
        || (tops[other] as number) + (heights[other] as number) <= (tops[index] as number);
      if (!apartX && !apartY) throw new RangeError("placement is not feasible in the rounded packing model");
    }
  }
  let extentX = 1;
  let extentY = 1;
  for (let index = 0; index < forms.length; index += 1) {
    extentX = Math.max(extentX, (lefts[index] as number) + (widths[index] as number));
    extentY = Math.max(extentY, (tops[index] as number) + (heights[index] as number));
  }
  const worst = Math.max(extentX * roomY, extentY * roomX);
  const maximumX = Math.min(limitX, Math.floor(worst / roomY));
  const maximumY = Math.min(limitY, Math.floor(worst / roomX));
  const active = new Set(activeCells);
  const activeX: number[] = [];
  const activeY: number[] = [];
  forms.forEach((form, index) => {
    if (!active.has(form.cell)) return;
    activeX.push(2 * (lefts[index] as number) + (widths[index] as number));
    activeY.push(2 * (tops[index] as number) + (heights[index] as number));
  });
  const penalty = centredPenalty(activeX, extentX, maximumX)
    + centredPenalty(activeY, extentY, maximumY);
  return {
    worst,
    penalty,
    score: activeX.length === 0 ? worst : worst * centreWeight(activeX.length, limitX, limitY) + penalty,
  };
}

function assertModelCoordinate(start: number, size: number, limit: number, axis: string): void {
  if (!Number.isInteger(start) || start < 0 || start + size > limit) {
    throw new RangeError(`${axis} interval ${start}+${size} is outside 0..${limit}`);
  }
}

export function packingMetrics(
  forms: readonly Form[],
  placed: ReadonlyMap<string, Point>,
  rect: Bounds,
): PackingMetrics {
  if (forms.length === 0) return { width: 0, height: 0, area: 0, scale: MAX_ZOOM };
  const left = Math.min(...forms.map((form) => (placed.get(form.cell) as Point)[0] - form.width / 2));
  const right = Math.max(...forms.map((form) => (placed.get(form.cell) as Point)[0] + form.width / 2));
  const top = Math.min(...forms.map((form) => (placed.get(form.cell) as Point)[1] - form.height / 2));
  const bottom = Math.max(...forms.map((form) => (placed.get(form.cell) as Point)[1] + form.height / 2));
  const width = right - left;
  const height = bottom - top;
  const roomX = Math.max(1, rect[2] - rect[0] - 2 * REGION_PAD);
  const roomY = Math.max(1, rect[3] - rect[1] - 2 * REGION_PAD - REGION_LABEL);
  return {
    width,
    height,
    area: width * height,
    scale: Math.min(MAX_ZOOM, roomX / Math.max(1e-6, width), roomY / Math.max(1e-6, height)),
  };
}

/** Solve one fixture without normalizing its values. */
export function solveFixture(each: FieldFixture): unknown {
  if (each.kind === "hugged") {
    return hugged(
      need(each.room, `${each.name}.room`),
      need(each.held, `${each.name}.held`),
      need(each.pad, `${each.name}.pad`),
      need(each.label, `${each.name}.label`),
    );
  }
  if (each.kind === "released") {
    return released(
      need(each.fits, `${each.name}.fits`),
      need(each.release, `${each.name}.release`),
    );
  }
  if (each.kind === "negligible") {
    return negligible(
      makeForm(need(each.form, `${each.name}.form`)),
      need(each.rect, `${each.name}.rect`),
      each.floor,
    );
  }
  if (each.kind === "pack") {
    return pack(
      need(each.forms, `${each.name}.forms`).map(makeForm),
      need(each.rect, `${each.name}.rect`),
    );
  }
  if (each.kind === "drifted") {
    return drifted(
      new Map(need(each.previous, `${each.name}.previous`)),
      new Map(need(each.speeds, `${each.name}.speeds`)),
      need(each.forms, `${each.name}.forms`).map(makeForm),
      need(each.centre, `${each.name}.centre`),
      need(each.heat, `${each.name}.heat`),
      each.pull ?? DRIFT_PULL,
      each.damping ?? DRIFT_DAMPING,
    );
  }
  if (each.kind === "settle") {
    return settle(
      new Map(need(each.previous, `${each.name}.previous`)),
      need(each.forms, `${each.name}.forms`).map(makeForm),
      need(each.rect, `${each.name}.rect`),
      need(each.active, `${each.name}.active`),
      each.bounds,
      each.floor,
      new Map(each.speeds ?? []),
      each.heat ?? 0,
    );
  }
  if (each.kind === "arrange") {
    const regionSpecs = need(each.regions, `${each.name}.regions`) as RegionSpec[];
    const steps = need(each.steps, `${each.name}.steps`).map(
      (step) => new Step(step.forms.map(makeForm), step.active ?? []),
    );
    return arrange(
      steps,
      regionSpecs.map(makeRegion),
      need(each.options, `${each.name}.options`),
    ).map(arrangementValue);
  }
  if (each.kind === "beside") {
    const placed = makeArrangement(need(each.arrangement, `${each.name}.arrangement`));
    beside(
      placed,
      new Map(need(each.sizes, `${each.name}.sizes`)),
      new Map(need(each.regions, `${each.name}.regions`) as [string, string][]),
      new Map(need(each.parents, `${each.name}.parents`)),
    );
    return arrangementValue(placed);
  }
  if (each.kind === "regionWalk") {
    const regionSpecs = need(each.regions, `${each.name}.regions`) as RegionSpec[];
    return regionSpecs.flatMap((root) => [...makeRegion(root).walk()].map((item) => item.key));
  }
  if (each.kind === "settleOvershoot") return settleOvershoot();
  if (each.kind === "beyond") {
    return beyond(
      need(each.spot, `${each.name}.spot`),
      need(each.size, `${each.name}.size`),
      need(each.bounds, `${each.name}.bounds`),
    );
  }
  if (each.kind === "reach") {
    const laid = need(each.laid, `${each.name}.laid`).map(
      ([region, entries]) => new Map([[region, new Map(entries)]]),
    );
    return reach(
      laid,
      need(each.region, `${each.name}.region`),
      new Map(need(each.sizes, `${each.name}.sizes`)),
      need(each.cells, `${each.name}.cells`),
    );
  }
  if (each.kind === "packedCells") {
    return packedCells(
      need(each.items, `${each.name}.items`),
      need(each.rect, `${each.name}.rect`),
      need(each.effort, `${each.name}.effort`),
    );
  }
  if (each.kind === "magnified") {
    return magnified(
      new Map(need(each.zooms, `${each.name}.zooms`)),
      need(each.minScale, `${each.name}.minScale`),
      need(each.maxGrowth, `${each.name}.maxGrowth`),
    );
  }
  if (each.kind === "box") {
    return box(
      need(each.key, `${each.name}.key`),
      need(each.rect, `${each.name}.rect`),
      need(each.boxLabel, `${each.name}.boxLabel`),
      need(each.style, `${each.name}.style`),
    );
  }
  if (each.kind === "worthMoving") {
    return worthMoving(
      need(each.forms, `${each.name}.forms`).map(makeForm),
      new Map(need(each.before, `${each.name}.before`)),
      need(each.after, `${each.name}.after`),
      new Set(need(each.active, `${each.name}.active`)),
      each.bounds,
    );
  }
  if (each.kind === "deepWalk") {
    const depth = need(each.depth, `${each.name}.depth`);
    let child = new Region(`r${depth - 1}`, "leaf");
    for (let index = depth - 2; index >= 0; index -= 1) {
      child = new Region(`r${index}`, String(index), "space", false, [child]);
    }
    return [...child.walk()].length;
  }
  if (each.kind === "optimalPack") {
    const forms = need(each.forms, `${each.name}.forms`).map(makeForm);
    const rect = need(each.rect, `${each.name}.rect`);
    const active = need(each.active, `${each.name}.active`);
    const packed = optimalPack(forms, rect, active, need(each.effort, `${each.name}.effort`));
    const greedy = pack(forms, rect);
    return {
      positions: packed,
      metrics: packingMetrics(forms, packed, rect),
      greedyMetrics: packingMetrics(forms, greedy, rect),
      worst: packingObjective(forms, packed, rect, active, samePlacement(forms, packed, greedy)).worst,
      bound: packingBound(forms, rect),
    };
  }
  throw new RangeError(`unknown fixture kind ${each.kind}`);
}

/**
 * An answer as JSON can hold it: maps become objects, and everything else keeps
 * its value, so a number is the double it was.
 */
export function plain(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.map(plain);
  if (value instanceof Map) {
    const answer: Record<string, unknown> = {};
    for (const [key, item] of value) answer[String(key)] = plain(item);
    return answer;
  }
  if (typeof value === "object") {
    const answer: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) answer[key] = plain(item);
    return answer;
  }
  throw new TypeError(`cannot encode ${typeof value}`);
}

export const CASES = readFixture<FieldFixture[]>("field.json");

/** Every fixture solved, or the refusal it was answered with. */
export function solveFixtures(fixtures: readonly FieldFixture[]): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const each of fixtures) {
    try {
      answers[each.name] = plain(solveFixture(each));
    } catch (error) {
      const problem = error instanceof Error ? error : new Error(String(error));
      answers[each.name] = { error: `${problem.name}: ${problem.message}` };
    }
  }
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "field-solved.json": () => solveFixtures(CASES),
};
