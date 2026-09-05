/**
 * Purpose: solve the shared field fixtures with TypeScript and print results
 *   in the same exact-double representation as the Python oracle.
 * Assumes: `test/fixtures/field.json` follows the fixture schema below.
 * Guarantees: imported use is side-effect free; direct execution writes one
 *   deterministic JSON object to standard output.
 * Fails when: a required fixture field is absent or has the wrong shape.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  Arrangement,
  CENTRE_WEIGHT,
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

export type FixtureMode = "exact" | "packing" | "python-defect";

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

function roundHalfEven(value: number): number {
  const below = Math.floor(value);
  const fraction = value - below;
  if (fraction < 0.5) return below;
  if (fraction > 0.5) return below + 1;
  return below % 2 === 0 ? below : below + 1;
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

/**
 * Reconstruct the CP objective for a returned placement.
 * `hint` selects Python's raw-greedy normalization; searched placements already
 * contain centres of the rounded padded intervals.
 */
export function packingObjective(
  forms: readonly Form[],
  placed: ReadonlyMap<string, Point>,
  rect: Bounds,
  activeCells: Iterable<string>,
  hint: boolean,
): PackingObjective {
  const roomX = Math.max(1, roundHalfEven(rect[2] - rect[0]));
  const roomY = Math.max(1, roundHalfEven(rect[3] - rect[1]));
  const widths = forms.map((form) => roundHalfEven(form.width + FORM_GAP));
  const heights = forms.map((form) => roundHalfEven(form.height + FORM_GAP));
  const limitX = Math.max(roomX * PACK_SPREAD, Math.max(...widths) + 1);
  const limitY = Math.max(roomY * PACK_SPREAD, Math.max(...heights) + 1);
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
    score: activeX.length === 0 ? worst : worst * CENTRE_WEIGHT + penalty,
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
    const packed = optimalPack(
      forms,
      rect,
      need(each.active, `${each.name}.active`),
      need(each.effort, `${each.name}.effort`),
    );
    const greedy = pack(forms, rect);
    return {
      positions: packed,
      metrics: packingMetrics(forms, packed, rect),
      greedyMetrics: packingMetrics(forms, greedy, rect),
    };
  }
  throw new RangeError(`unknown fixture kind ${each.kind}`);
}

/** Python-compatible hexadecimal representation of every IEEE-754 double. */
export function hex(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (value === Infinity) return "inf";
  if (value === -Infinity) return "-inf";
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const negative = (bits >> 63n) !== 0n;
  const sign = negative ? "-" : "";
  const exponentBits = Number((bits >> 52n) & 0x7ffn);
  const mantissa = (bits & 0xfffffffffffffn).toString(16).padStart(13, "0");
  if (exponentBits === 0) {
    if (mantissa === "0000000000000") return `${sign}0x0.0p+0`;
    return `${sign}0x0.${mantissa}p-1022`;
  }
  const exponent = exponentBits - 1023;
  return `${sign}0x1.${mantissa}p${exponent >= 0 ? "+" : ""}${exponent}`;
}

/** Recursively make maps JSON-shaped and numbers exact. */
export function exact(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return hex(value);
  if (Array.isArray(value)) return value.map(exact);
  if (value instanceof Map) {
    const answer: Record<string, unknown> = {};
    for (const [key, item] of value) answer[String(key)] = exact(item);
    return answer;
  }
  if (typeof value === "object") {
    const answer: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) answer[key] = exact(item);
    return answer;
  }
  throw new TypeError(`cannot encode ${typeof value}`);
}

export function readFixtures(): FieldFixture[] {
  return JSON.parse(
    readFileSync(new URL("../test/fixtures/field.json", import.meta.url), "utf8"),
  ) as FieldFixture[];
}

export function solveFixtures(fixtures: readonly FieldFixture[]): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const each of fixtures) {
    try {
      answers[each.name] = exact(solveFixture(each));
    } catch (error) {
      const problem = error instanceof Error ? error : new Error(String(error));
      answers[each.name] = { error: `${problem.name}: ${problem.message}` };
    }
  }
  return answers;
}

const invoked = process.argv[1];
if (invoked !== undefined && import.meta.url === pathToFileURL(resolve(invoked)).href) {
  console.log(JSON.stringify(solveFixtures(readFixtures()), null, 2));
}
