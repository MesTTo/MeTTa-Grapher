/**
 * Purpose: arrange measured forms inside a stable tree of stage regions, then
 *   settle each animation turn while preserving spatial continuity.
 * Assumes: every form names a declared region and has finite measured
 *   dimensions; region objects form a tree; `removeOverlaps` implements the
 *   deterministic VPSC projection.
 * Guarantees: every traversal and search has a stated order, packing uses a
 *   deterministic step budget, and no path depends on wall-clock time or
 *   ambient randomness. The local-search packer retains the greedy placement
 *   and therefore never returns an arrangement that draws smaller than it.
 *   `beside` measures every box it keeps clear as `refit` draws it,
 *   `boxRound` round what it holds, so a rule's box, label included, stands
 *   FORM_GAP from the forms around it wherever the stage has room [measured
 *   2026-09-27T01:49:48+10:00: ai-tmp/ai-probe-disjoint2.mjs with anchoring and
 *   separated() switched off, over the 8 catalog examples and 16 recorded
 *   programs: a node lies in a box that does not hold it 3 times, all in
 *   a-program-that-has-to-be-magnified, whose stage is full; measuring the rule
 *   by its contents alone, it did 15 times in a-value-carried-through-two-
 *   rewrites and 93 in that one].
 * Fails when: the stage is non-positive, packing effort is not a finite
 *   non-negative step budget, a form names an undeclared region, or region
 *   objects do not form a tree.
 * Decides: regions ask for the room their contents pack into; split regions
 *   divide that room into equal panes; the active form has first claim on the
 *   middle; later turns stay within the opening packing when feasible.
 * [source: Murata, Fujiyoshi, Nakatake and Kajitani, "VLSI Module Placement
 *  Based on Rectangle-Packing by the Sequence-Pair", IEEE TCAD 15(12), 1996,
 *  https://doi.org/10.1109/43.552084]
 * [source: Dwyer, Koren and Marriott, "IPSep-CoLa", IEEE TVCG 12(5), 2006]
 */

import { byCodePoint } from "tsmetta";
import { DEFAULT_SETTLE_CURVE } from "./motion.js";
import { quoted } from "./engine.js";
import { separateNested, type Piece } from "./nested.js";
import { roundHalfEven } from "./rounding.js";
import { removeOverlaps, type Rect } from "./vpsc.js";

export type Point = [number, number];
export type Size = [number, number];
export type Bounds = [number, number, number, number];
type Extent = [number, number, number, number];
type Origin = [number, number, number, number, number];
type Placement = Map<string, Point>;
type LaidFrame = Map<string, Placement>;
type PaneMap = Map<string, Bounds>;
type PaneFrame = Map<string, PaneMap>;

/** Clearance between forms. */
export const FORM_GAP = 26;
export const REGION_PAD = 18;
/** Room at the top of a region for its label. */
export const REGION_LABEL = 22;

/**
 * The box drawn round these edges: REGION_PAD clear of them on every side,
 * and the label's height more above.
 */
export function boxRound(edges: readonly [number, number, number, number]): Bounds {
  return [
    edges[0] - REGION_PAD,
    edges[1] - REGION_PAD - REGION_LABEL,
    edges[2] + REGION_PAD,
    edges[3] + REGION_PAD,
  ];
}

/** A smaller drawn region is a smudge rather than a readable box. */
export const REGION_MIN = 90;

/** A deterministic angular tie break for contact-point placement. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Text is never deliberately drawn below its designed size. */
export const MIN_SCALE = 1;
/** A drawing may grow to four nominal stages before growth is capped. */
export const MAX_STAGE_GROWTH = 4;
export const STAGE_WIDTH = 800;
export const STAGE_HEIGHT = 440;
/** One small remaining atom must not expand to fill the canvas. */
export const MAX_ZOOM = 2;

/** Instant zoom-out with a six percent per-turn zoom-in release. */
export const CAMERA_RELEASE = 1.06;

/**
 * Below this area share a non-active form is a mark during settling. Opening
 * packing does not apply the rule and reserves every form.
 */
export const OVERLAP_FLOOR = 0.09;

/** Default deterministic search effort. */
export const PACK_EFFORT = 2;
/** Packing may use this multiple of the target room on either axis. */
export const PACK_SPREAD = 3;
/**
 * The weight the packed extent carries over the active forms' centring penalty:
 * one more than the largest penalty a placement can have, so the weighted sum
 * orders placements by extent first and by centring only between equal
 * extents. Both terms are whole numbers, `worst` an area of whole units and
 * the penalty a sum over the active forms of distances, in the doubled
 * coordinates `centredAxis` measures in, of at most twice each axis's limit.
 * A fixed weight is lexicographic only while every penalty stays below it.
 */
export function centreWeight(active: number, limitX: number, limitY: number): number {
  return 2 * active * (limitX + limitY) + 1;
}

/** The active form's weight in the overlap-removal quadratic program. */
export const ACTIVE_WEIGHT = 1e6;
export const DRIFT_PULL = 0.14;
export const DRIFT_DAMPING = 0.55;
export const DRIFT_COOLING = 0.6;
export const FOCUS_BACKOFF: readonly number[] = [0.75, 0.5, 0.25, 0];
export const STILL_FRACTION = 0.35;
export const INSET_SHARE = 0.12;
export const LABEL_SHARE = 0.16;

/** Fixed work per unit of `PACK_EFFORT`, independent of processor speed. */
const PACK_STEPS_PER_EFFORT = 4096;


function required<K, V>(values: ReadonlyMap<K, V>, key: K, description: string): V {
  const value = values.get(key);
  if (value === undefined) throw new Error(`missing ${description}`);
  return value;
}

function merged<K, V>(left: ReadonlyMap<K, V>, right: ReadonlyMap<K, V>): Map<K, V> {
  return new Map<K, V>([...left, ...right]);
}

function sortedForms(forms: readonly Form[]): Form[] {
  return [...forms].sort((left, right) => {
    const pull = right.pull - left.pull;
    if (pull !== 0) return pull;
    const area = right.width * right.height - left.width * left.height;
    return area !== 0 ? area : byCodePoint(left.cell, right.cell);
  });
}

/** Ordered tree walk shared by public iteration and whole-forest consumers. */
function *walkRegionTree(roots: readonly Region[]): IterableIterator<Region> {
  const stack = [...roots].reverse();
  const seen = new Set<Region>();
  while (stack.length > 0) {
    const region = stack.pop() as Region;
    if (seen.has(region)) {
      throw new TypeError(`region ${region.key} is repeated; regions must form a tree`);
    }
    seen.add(region);
    yield region;
    for (let index = region.children.length - 1; index >= 0; index -= 1) {
      stack.push(region.children[index] as Region);
    }
  }
}

/** One box drawn tightly around the things it holds. */
export function hugged(
  room: Bounds,
  held: readonly Bounds[],
  pad: number,
  label: number,
): Bounds {
  if (held.length === 0) return [...room];
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const edges of held) {
    left = Math.min(left, edges[0]);
    top = Math.min(top, edges[1]);
    right = Math.max(right, edges[2]);
    bottom = Math.max(bottom, edges[3]);
  }
  return [
    Math.max(room[0], left - pad),
    Math.max(room[1], top - pad - label),
    Math.min(room[2], right + pad),
    Math.min(room[3], bottom + pad),
  ];
}

/** Instant zoom-out and eased zoom-in, run in both directions. */
export function released(fits: readonly number[], release: number): number[] {
  const eased = [...fits];
  for (let index = 1; index < eased.length; index += 1) {
    eased[index] = Math.min(eased[index] as number, (eased[index - 1] as number) * release);
  }
  for (let index = eased.length - 2; index >= 0; index -= 1) {
    eased[index] = Math.min(eased[index] as number, (eased[index + 1] as number) * release);
  }
  return eased;
}

/** One drawable object and its preferred claim on the middle. */
export class Form {
  readonly cell: string;
  readonly region: string;
  readonly width: number;
  readonly height: number;
  readonly pull: number;

  constructor(cell: string, region: string, width: number, height: number, pull = 0.2) {
    this.cell = cell;
    this.region = region;
    this.width = width;
    this.height = height;
    this.pull = pull;
  }
}

/** One region box and the boxes nested inside it. */
export class Region {
  readonly key: string;
  readonly label: string;
  readonly style: string;
  readonly split: boolean;
  readonly children: readonly Region[];

  constructor(
    key: string,
    label: string,
    style = "space",
    split = false,
    children: readonly Region[] = [],
  ) {
    this.key = key;
    this.label = label;
    this.style = style;
    this.split = split;
    this.children = children;
  }

  /** This region and its descendants, outermost first, without recursion. */
  *walk(): IterableIterator<Region> {
    yield* walkRegionTree([this]);
  }
}

/** A renderer-ready region rectangle. */
export interface RegionBox {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  style: string;
}

/** Where every form and region ended up for one animation turn. */
export class Arrangement {
  readonly centres: Placement;
  readonly zooms: Map<string, number>;
  readonly stage: Size;
  readonly boxes: RegionBox[];

  constructor(
    centres: Placement,
    zooms: Map<string, number>,
    stage: Size,
    boxes: RegionBox[],
  ) {
    this.centres = centres;
    this.zooms = zooms;
    this.stage = stage;
    this.boxes = boxes;
  }
}

/** One turn of the animation. */
export class Step {
  readonly forms: readonly Form[];
  readonly active: ReadonlySet<string>;

  constructor(forms: readonly Form[], active: Iterable<string> = []) {
    this.forms = forms;
    this.active = new Set(active);
  }
}

/** Whether a non-active form is too small to spend settling movement on. */
export function negligible(form: Form, rect: Bounds, floor = OVERLAP_FLOOR): boolean {
  const width = Math.max(1, rect[2] - rect[0]);
  const height = Math.max(1, rect[3] - rect[1]);
  return form.width * form.height < floor ** 2 * width * height;
}

export function settleOvershoot(): number {
  let highest = 0;
  for (const sample of DEFAULT_SETTLE_CURVE.samples) highest = Math.max(highest, sample);
  return Math.max(0, highest - 1);
}

/**
 * Move equation cells beside the calls they match, then keep every form and
 * box clear of every other.
 *
 * A rule's cells are drawn inside the box `refit` hugs round them, so the box
 * is what has to stand clear: separated on the cells alone, a rule box's label
 * sat 14 units over the form above it, and one seated below its call sat 4
 * units from it. So the separation runs box by box through `parents`, the
 * stage's own region tree, each box measured as `refit` draws it, and the call
 * and its rule weigh ACTIVE_WEIGHT.
 */
export function beside(
  placed: Arrangement,
  sizes: ReadonlyMap<string, Size>,
  regions: ReadonlyMap<string, string>,
  parents: ReadonlyMap<string, string>,
): void {
  const pairs = new Map<string, string>();
  for (const [cell, region] of regions) {
    if (region.startsWith("rule:")) pairs.set(cell, cell.split("~", 1)[0] as string);
  }
  const drawn = new Map<string, Size>();
  for (const [cell, region] of regions) {
    const size = sizes.get(cell);
    if (size === undefined || !placed.centres.has(cell)) continue;
    const zoom = placed.zooms.get(region) ?? 1;
    drawn.set(cell, [size[0] * zoom, size[1] * zoom]);
  }
  const rooms = new Map(placed.boxes.map((box) => [box.key, box]));
  const moving = new Map<string, Point>();
  for (const [match, call] of pairs) {
    const matchSize = drawn.get(match);
    const callSize = drawn.get(call);
    const callSpot = placed.centres.get(call);
    if (matchSize === undefined || callSize === undefined || callSpot === undefined) continue;
    const region = regions.get(call);
    const wanted = roomiestSide(callSpot, callSize, matchSize, room(rooms, region, placed.stage))
      ?? roomiestSide(callSpot, callSize, matchSize, [0, 0, placed.stage[0], placed.stage[1]]);
    if (wanted !== null) moving.set(match, wanted);
  }
  if (moving.size === 0) return;
  for (const [cell, spot] of moving) placed.centres.set(cell, spot);
  const held = new Set<string>(moving.keys());
  for (const match of moving.keys()) held.add(required(pairs, match, `pair for ${match}`));
  const order = [...drawn.keys()].sort(byCodePoint);
  const pieces: Piece[] = order.map((cell) => {
    const spot = required(placed.centres, cell, `centre for ${cell}`);
    const size = required(drawn, cell, `drawn size for ${cell}`);
    return {
      edges: [spot[0] - size[0] / 2, spot[1] - size[1] / 2, spot[0] + size[0] / 2, spot[1] + size[1] / 2],
      box: regions.get(cell),
      weight: held.has(cell) ? ACTIVE_WEIGHT : 1,
    };
  });
  const stage: Bounds = [0, 0, placed.stage[0], placed.stage[1]];
  const boxes = [...new Set([...regions.values(), ...parents.keys(), ...parents.values()])].sort(byCodePoint);
  const moved = separateNested(pieces, boxes, {
    parent: (box) => parents.get(box),
    drawn: (_box, inside) => (inside === null ? null : boxRound(inside)),
    room: () => stage,
  }, FORM_GAP);
  order.forEach((cell, index) => {
    const [dx, dy] = moved.pieces[index] as readonly [number, number];
    const spot = required(placed.centres, cell, `centre for ${cell}`);
    if (dx !== 0 || dy !== 0) placed.centres.set(cell, [spot[0] + dx, spot[1] + dy]);
  });
  refit(placed, drawn, regions, parents);
}

function room(
  rooms: ReadonlyMap<string, RegionBox>,
  region: string | undefined,
  stage: Size,
): Bounds {
  const box = region === undefined ? undefined : rooms.get(region);
  if (box === undefined) return [0, 0, stage[0], stage[1]];
  return [box.x, box.y, box.x + box.width, box.y + box.height];
}

/**
 * Where a rule's cell is seated beside its call: on the side with the most room
 * between its box and `bounds`, the box FORM_GAP clear of the call.
 *
 * Measured to the box `refit` draws round the cell, whose label makes it taller
 * above than below, so seated under the call the cell sits the label's height
 * further down than seated over it.
 */
function roomiestSide(call: Point, callSize: Size, size: Size, bounds: Bounds): Point | null {
  // The box's edges from the cell's centre.
  const [left, top, right, bottom] = boxRound([-size[0] / 2, -size[1] / 2, size[0] / 2, size[1] / 2]);
  const east = call[0] + callSize[0] / 2 + FORM_GAP - left;
  const west = call[0] - callSize[0] / 2 - FORM_GAP - right;
  const south = call[1] + callSize[1] / 2 + FORM_GAP - top;
  const north = call[1] - callSize[1] / 2 - FORM_GAP - bottom;
  const candidates: [Point, number][] = [
    [[east, call[1]], bounds[2] - (east + right)],
    [[west, call[1]], west + left - bounds[0]],
    [[call[0], south], bounds[3] - (south + bottom)],
    [[call[0], north], north + top - bounds[1]],
  ];
  let best: [Point, number] | null = null;
  for (const candidate of candidates) {
    if (candidate[1] >= 0 && (best === null || candidate[1] > best[1])) best = candidate;
  }
  return best?.[0] ?? null;
}

/**
 * Every box hugged round what it holds: its own cells, and each box inside it
 * as drawn, innermost first through `parents`, the stage's region tree, and
 * clipped to the stage.
 */
function refit(
  placed: Arrangement,
  drawn: ReadonlyMap<string, Size>,
  regions: ReadonlyMap<string, string>,
  parents: ReadonlyMap<string, string>,
): void {
  const spans = new Map<string, Bounds>();
  const hold = (region: string, edges: Bounds): void => {
    const prior = spans.get(region);
    spans.set(region, prior === undefined ? edges : [
      Math.min(prior[0], edges[0]),
      Math.min(prior[1], edges[1]),
      Math.max(prior[2], edges[2]),
      Math.max(prior[3], edges[3]),
    ]);
  };
  for (const [cell, region] of regions) {
    const size = drawn.get(cell);
    const centre = placed.centres.get(cell);
    if (size === undefined || centre === undefined) continue;
    hold(region, [
      centre[0] - size[0] / 2,
      centre[1] - size[1] / 2,
      centre[0] + size[0] / 2,
      centre[1] + size[1] / 2,
    ]);
  }
  const depth = (region: string): number => {
    let count = 0;
    for (let at = parents.get(region); at !== undefined; at = parents.get(at)) count += 1;
    return count;
  };
  // Every region the cells or the tree name, deepest first, so a box that holds
  // only other boxes has its span by the time it hands it up.
  const nested = [...new Set([...spans.keys(), ...parents.keys()])];
  for (const region of nested.sort((left, right) => depth(right) - depth(left))) {
    const span = spans.get(region);
    const parent = parents.get(region);
    if (span !== undefined && parent !== undefined) hold(parent, boxRound(span));
  }
  for (const box of placed.boxes) {
    const span = spans.get(box.key);
    if (span === undefined) continue;
    const hugged = boxRound(span);
    const left = Math.max(0, hugged[0]);
    const top = Math.max(0, hugged[1]);
    const right = Math.min(placed.stage[0], hugged[2]);
    const bottom = Math.min(placed.stage[1], hugged[3]);
    box.x = left;
    box.y = top;
    box.width = Math.max(0, right - left);
    box.height = Math.max(0, bottom - top);
  }
}

/** Place forms from the strongest pull outward at free contact points. */
export function pack(forms: readonly Form[], rect: Bounds): Placement {
  return greedy(sortedForms(forms), rect);
}

function insert(
  forms: readonly Form[],
  around: ReadonlyMap<string, Point>,
  sizes: ReadonlyMap<string, Form>,
  rect: Bounds,
  floor = 0,
): Placement {
  const occupied: [number, number, number, number][] = [];
  for (const [cell, spot] of around) {
    const form = sizes.get(cell);
    if (form !== undefined) occupied.push([spot[0], spot[1], form.width, form.height]);
  }
  return greedy(forms, rect, occupied, floor);
}

function uniqueNumber(values: number[], value: number): void {
  if (!values.includes(value)) values.push(value);
}

function contacts(
  width: number,
  height: number,
  down: readonly [number, number, number, number][],
  wobble: number,
  centre: Point,
  span: Size,
): Point[] {
  const rows: number[] = [];
  const columns: number[] = [];
  for (const [atX, atY, atW, atH] of down) {
    uniqueNumber(columns, atX);
    uniqueNumber(columns, atX - (atW - width) / 2);
    uniqueNumber(columns, atX + (atW - width) / 2);
    uniqueNumber(rows, atY);
    uniqueNumber(rows, atY - (atH - height) / 2);
    uniqueNumber(rows, atY + (atH - height) / 2);
  }
  const candidates: Point[] = [];
  const seen = new Map<number, Set<number>>();
  const add = (x: number, y: number): void => {
    let ys = seen.get(x);
    if (ys === undefined) {
      ys = new Set<number>();
      seen.set(x, ys);
    }
    if (!ys.has(y)) {
      ys.add(y);
      candidates.push([x, y]);
    }
  };
  for (const [atX, atY, atW, atH] of down) {
    const reachX = (width + atW) / 2 + FORM_GAP;
    const reachY = (height + atH) / 2 + FORM_GAP;
    for (const side of [atX - reachX, atX + reachX]) {
      for (const row of rows) add(side, row);
    }
    for (const side of [atY - reachY, atY + reachY]) {
      for (const column of columns) add(column, side);
    }
  }
  const cosine = Math.cos(wobble);
  const sine = Math.sin(wobble);
  const rank = (spot: Point): [number, number] => [
    ((spot[0] - centre[0]) / span[0]) ** 2 + ((spot[1] - centre[1]) / span[1]) ** 2,
    cosine * spot[0] + sine * spot[1],
  ];
  return candidates.sort((left, right) => {
    const a = rank(left);
    const b = rank(right);
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    if (left[0] !== right[0]) return left[0] - right[0];
    return left[1] - right[1];
  });
}

function tuck(
  marks: readonly Form[],
  down: readonly [number, number, number, number][],
  rect: Bounds,
  start = 0,
): Placement {
  if (marks.length === 0) return new Map();
  const settled = [...down];
  let inside: Bounds;
  if (settled.length > 0) {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const [x, y, width, height] of settled) {
      left = Math.min(left, x - width / 2);
      top = Math.min(top, y - height / 2);
      right = Math.max(right, x + width / 2);
      bottom = Math.max(bottom, y + height / 2);
    }
    inside = [left, top, right, bottom];
  } else {
    inside = [...rect];
  }
  const centre: Point = [(inside[0] + inside[2]) / 2, (inside[1] + inside[3]) / 2];
  const span: Size = [Math.max(1, inside[2] - inside[0]), Math.max(1, inside[3] - inside[1])];
  const covered = (x: number, y: number, width: number, height: number): number => {
    let total = 0;
    for (const [atX, atY, atW, atH] of settled) {
      total += Math.max(0, (width + atW) / 2 - Math.abs(x - atX))
        * Math.max(0, (height + atH) / 2 - Math.abs(y - atY));
    }
    return total;
  };
  const placed = new Map<string, Point>();
  marks.forEach((form, offset) => {
    const width = Math.max(1, form.width);
    const height = Math.max(1, form.height);
    const available = contacts(
      width,
      height,
      settled,
      (start + offset) * GOLDEN_ANGLE,
      centre,
      span,
    ).filter((spot) => (
      inside[0] <= spot[0] - width / 2
      && spot[0] + width / 2 <= inside[2]
      && inside[1] <= spot[1] - height / 2
      && spot[1] + height / 2 <= inside[3]
    ));
    let spot: Point = centre;
    let best: [number, number] | null = null;
    for (const candidate of available) {
      const score: [number, number] = [
        covered(candidate[0], candidate[1], width, height),
        -(((candidate[0] - centre[0]) / span[0]) ** 2
          + ((candidate[1] - centre[1]) / span[1]) ** 2),
      ];
      if (best === null || score[0] < best[0] || (score[0] === best[0] && score[1] < best[1])) {
        best = score;
        spot = candidate;
      }
    }
    placed.set(form.cell, spot);
    settled.push([spot[0], spot[1], width, height]);
  });
  return placed;
}

function greedy(
  order: readonly Form[],
  rect: Bounds,
  occupied: readonly [number, number, number, number][] = [],
  floor = 0,
): Placement {
  const centre: Point = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
  const span: Size = [Math.max(1, rect[2] - rect[0]), Math.max(1, rect[3] - rect[1])];
  const placed = new Map<string, Point>();
  const down = [...occupied];
  const free = (x: number, y: number, width: number, height: number): boolean => {
    for (const [atX, atY, atW, atH] of down) {
      if (
        Math.abs(x - atX) < (width + atW) / 2 + FORM_GAP - 1e-6
        && Math.abs(y - atY) < (height + atH) / 2 + FORM_GAP - 1e-6
      ) return false;
    }
    return true;
  };
  const readable = order.filter((form) => !negligible(form, rect, floor));
  readable.forEach((form, index) => {
    const width = Math.max(1, form.width);
    const height = Math.max(1, form.height);
    if (down.length === 0) {
      placed.set(form.cell, centre);
      down.push([centre[0], centre[1], width, height]);
      return;
    }
    let spot = centre;
    for (const candidate of contacts(width, height, down, index * GOLDEN_ANGLE, centre, span)) {
      if (free(candidate[0], candidate[1], width, height)) {
        spot = candidate;
        break;
      }
    }
    placed.set(form.cell, spot);
    down.push([spot[0], spot[1], width, height]);
  });
  const marks = order.filter((form) => negligible(form, rect, floor));
  for (const [cell, spot] of tuck(marks, down, rect, readable.length)) placed.set(cell, spot);
  return placed;
}

/** A small deterministic xorshift generator local to packing. */
class SeededRandom {
  #state: number;

  constructor(seed: number) {
    this.#state = seed >>> 0 || 0x6d2b79f5;
  }

  nextUint(): number {
    let value = this.#state;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    this.#state = value >>> 0;
    return this.#state;
  }

  next(): number {
    return this.nextUint() / 0x1_0000_0000;
  }

  integer(limit: number): number {
    return Math.floor(this.next() * limit);
  }
}

interface SequencePair {
  positive: number[];
  negative: number[];
}

interface PackingEvaluation {
  readonly score: number;
  readonly placement: Placement;
}

function feasibleCoordinates(
  lefts: readonly number[],
  tops: readonly number[],
  widths: readonly number[],
  heights: readonly number[],
  limitX: number,
  limitY: number,
): boolean {
  for (let index = 0; index < lefts.length; index += 1) {
    const left = lefts[index] as number;
    const top = tops[index] as number;
    if (
      left < 0
      || top < 0
      || left + (widths[index] as number) > limitX
      || top + (heights[index] as number) > limitY
    ) return false;
    for (let other = 0; other < index; other += 1) {
      const apartX = left + (widths[index] as number) <= (lefts[other] as number)
        || (lefts[other] as number) + (widths[other] as number) <= left;
      const apartY = top + (heights[index] as number) <= (tops[other] as number)
        || (tops[other] as number) + (heights[other] as number) <= top;
      if (!apartX && !apartY) return false;
    }
  }
  return true;
}

function packingSeed(forms: readonly Form[], widths: readonly number[], heights: readonly number[]): number {
  let hash = 0x811c9dc5;
  const feed = (value: number): void => {
    hash ^= value >>> 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  forms.forEach((form, index) => {
    for (const symbol of form.cell) feed(symbol.codePointAt(0) as number);
    feed(widths[index] as number);
    feed(heights[index] as number);
  });
  return hash;
}

function swapTwo(order: readonly number[], random: SeededRandom): number[] {
  const changed = [...order];
  const first = random.integer(changed.length);
  let second = random.integer(changed.length - 1);
  if (second >= first) second += 1;
  const value = changed[first] as number;
  changed[first] = changed[second] as number;
  changed[second] = value;
  return changed;
}

function swapModules(order: readonly number[], left: number, right: number): number[] {
  const changed = [...order];
  const atLeft = changed.indexOf(left);
  const atRight = changed.indexOf(right);
  changed[atLeft] = right;
  changed[atRight] = left;
  return changed;
}

function relocate(order: readonly number[], random: SeededRandom): number[] {
  const changed = [...order];
  const from = random.integer(changed.length);
  let to = random.integer(changed.length - 1);
  if (to >= from) to += 1;
  const [value] = changed.splice(from, 1);
  changed.splice(to, 0, value as number);
  return changed;
}

function mutate(pair: SequencePair, random: SeededRandom): SequencePair {
  const move = random.integer(5);
  if (move === 0) return { positive: swapTwo(pair.positive, random), negative: [...pair.negative] };
  if (move === 1) return { positive: [...pair.positive], negative: swapTwo(pair.negative, random) };
  if (move === 2) {
    const left = random.integer(pair.positive.length);
    let right = random.integer(pair.positive.length - 1);
    if (right >= left) right += 1;
    return {
      positive: swapModules(pair.positive, left, right),
      negative: swapModules(pair.negative, left, right),
    };
  }
  if (move === 3) return { positive: relocate(pair.positive, random), negative: [...pair.negative] };
  return { positive: [...pair.positive], negative: relocate(pair.negative, random) };
}

function centredAxis(
  activeCentres: readonly number[],
  extent: number,
  maximum: number,
): { offset: number; used: number; penalty: number } {
  if (activeCentres.length === 0) return { offset: 0, used: extent, penalty: 0 };
  const sorted = [...activeCentres].sort((left, right) => left - right);
  const median = sorted[Math.floor((sorted.length - 1) / 2)] as number;
  const target = Math.max(2 * extent - maximum, Math.min(maximum, median));
  const offset = Math.max(0, extent - target);
  const used = target + 2 * offset;
  let penalty = 0;
  for (const centre of activeCentres) penalty += Math.abs(centre + 2 * offset - used);
  return { offset, used, penalty };
}

/** Score and centre one feasible set of integer interval starts. */
function evaluateCoordinates(
  lefts: readonly number[],
  tops: readonly number[],
  forms: readonly Form[],
  widths: readonly number[],
  heights: readonly number[],
  roomX: number,
  roomY: number,
  limitX: number,
  limitY: number,
  active: ReadonlySet<string>,
  x0: number,
  y0: number,
): PackingEvaluation | null {
  const count = forms.length;
  let extentX = 1;
  let extentY = 1;
  for (let index = 0; index < count; index += 1) {
    extentX = Math.max(extentX, (lefts[index] as number) + (widths[index] as number));
    extentY = Math.max(extentY, (tops[index] as number) + (heights[index] as number));
  }
  if (extentX > limitX || extentY > limitY) return null;
  const worst = Math.max(extentX * roomY, extentY * roomX);
  const maximumX = Math.min(limitX, Math.floor(worst / roomY));
  const maximumY = Math.min(limitY, Math.floor(worst / roomX));
  const activeX: number[] = [];
  const activeY: number[] = [];
  forms.forEach((form, index) => {
    if (!active.has(form.cell)) return;
    activeX.push(2 * (lefts[index] as number) + (widths[index] as number));
    activeY.push(2 * (tops[index] as number) + (heights[index] as number));
  });
  const horizontal = centredAxis(activeX, extentX, maximumX);
  const vertical = centredAxis(activeY, extentY, maximumY);
  const placement = new Map<string, Point>();
  forms.forEach((form, index) => {
    placement.set(form.cell, [
      x0 + (lefts[index] as number) + horizontal.offset + (widths[index] as number) / 2,
      y0 + (tops[index] as number) + vertical.offset + (heights[index] as number) / 2,
    ]);
  });
  const penalty = horizontal.penalty + vertical.penalty;
  return {
    score: activeX.length === 0 ? worst : worst * centreWeight(activeX.length, limitX, limitY) + penalty,
    placement,
  };
}

/**
 * Decode one sequence pair with the standard horizontal and vertical
 * constraint DAGs. The direct O(n^2) longest-path pass is preferable here to
 * the O(n log n) LCS evaluator: actual drawings contain tens of forms, and the
 * direct pass keeps all topology and tie behavior visible.
 * [source: kotarot/rectangle-packing-solver sequence_pair.py at
 *  494d6b5acb25616ec453e5cc163fa1d1ac97e026]
 */
function evaluatePair(
  pair: SequencePair,
  forms: readonly Form[],
  widths: readonly number[],
  heights: readonly number[],
  roomX: number,
  roomY: number,
  limitX: number,
  limitY: number,
  active: ReadonlySet<string>,
  x0: number,
  y0: number,
): PackingEvaluation | null {
  const count = forms.length;
  const negativeAt = new Array<number>(count);
  pair.negative.forEach((module, index) => { negativeAt[module] = index; });
  const lefts = new Array<number>(count).fill(0);
  const tops = new Array<number>(count).fill(0);
  for (let at = 0; at < count; at += 1) {
    const module = pair.positive[at] as number;
    for (let before = 0; before < at; before += 1) {
      const prior = pair.positive[before] as number;
      if ((negativeAt[prior] as number) < (negativeAt[module] as number)) {
        lefts[module] = Math.max(lefts[module] as number, (lefts[prior] as number) + (widths[prior] as number));
      } else {
        tops[module] = Math.max(tops[module] as number, (tops[prior] as number) + (heights[prior] as number));
      }
    }
  }
  return evaluateCoordinates(
    lefts,
    tops,
    forms,
    widths,
    heights,
    roomX,
    roomY,
    limitX,
    limitY,
    active,
    x0,
    y0,
  );
}

/** Score the integer hint the rounded model derives from greedy placement. */
function evaluateGreedyHint(
  forms: readonly Form[],
  seed: ReadonlyMap<string, Point>,
  widths: readonly number[],
  heights: readonly number[],
  roomX: number,
  roomY: number,
  limitX: number,
  limitY: number,
  active: ReadonlySet<string>,
  x0: number,
  y0: number,
): PackingEvaluation | null {
  const rawLefts = forms.map((form) => required(seed, form.cell, `greedy seed for ${form.cell}`)[0] - form.width / 2);
  const rawTops = forms.map((form) => required(seed, form.cell, `greedy seed for ${form.cell}`)[1] - form.height / 2);
  const leastX = Math.min(...rawLefts);
  const leastY = Math.min(...rawTops);
  const lefts = rawLefts.map((left, index) => (
    Math.max(0, Math.min(limitX - (widths[index] as number), roundHalfEven(left - leastX)))
  ));
  const tops = rawTops.map((top, index) => (
    Math.max(0, Math.min(limitY - (heights[index] as number), roundHalfEven(top - leastY)))
  ));
  if (!feasibleCoordinates(lefts, tops, widths, heights, limitX, limitY)) return null;
  const evaluated = evaluateCoordinates(
    lefts,
    tops,
    forms,
    widths,
    heights,
    roomX,
    roomY,
    limitX,
    limitY,
    active,
    x0,
    y0,
  );
  return evaluated === null ? null : { score: evaluated.score, placement: new Map(seed) };
}

function initialPair(
  forms: readonly Form[],
  seed: ReadonlyMap<string, Point>,
  rect: Bounds,
): SequencePair {
  const spanX = Math.max(1, rect[2] - rect[0]);
  const spanY = Math.max(1, rect[3] - rect[1]);
  const indices = forms.map((_form, index) => index);
  const ranked = (sign: number) => [...indices].sort((left, right) => {
    const aForm = forms[left] as Form;
    const bForm = forms[right] as Form;
    const a = required(seed, aForm.cell, `greedy seed for ${aForm.cell}`);
    const b = required(seed, bForm.cell, `greedy seed for ${bForm.cell}`);
    const aRank = (a[0] - aForm.width / 2) / spanX + sign * (a[1] - aForm.height / 2) / spanY;
    const bRank = (b[0] - bForm.width / 2) / spanX + sign * (b[1] - bForm.height / 2) / spanY;
    if (aRank !== bRank) return aRank - bRank;
    const cell = byCodePoint(aForm.cell, bForm.cell);
    return cell !== 0 ? cell : left - right;
  });
  return { positive: ranked(1), negative: ranked(-1) };
}

/**
 * Pack by deterministic anytime local search over sequence pairs.
 *
 * Sequence pairs were selected over B*-trees and O-trees because all three
 * represent non-slicing floorplans, while two permutations need no contour,
 * parent repair, or conversion from the greedy incumbent. Each mutation is a
 * valid floorplan and two longest-path passes recover its coordinates. The
 * search uses simulated annealing within fixed epochs, restarts each epoch at
 * the best topology, and retains the best placement seen. A larger effort is
 * therefore a strict prefix extension of a smaller effort.
 *
 * The objective is the larger of usedWidth*roomHeight and usedHeight*roomWidth
 * alone when no form is active; otherwise that value is weighted by
 * `centreWeight` and the active forms' distance from the packed centre is
 * added. The raw greedy hint is a scored incumbent whenever its rounded model
 * coordinates are feasible. A separate drawn-fit guard prevents rounding from
 * returning a picture that scales smaller than that incumbent.
 */
export function optimalPack(
  forms: readonly Form[],
  rect: Bounds,
  activeCells: Iterable<string> = [],
  effort = PACK_EFFORT,
): Placement {
  if (!Number.isFinite(effort) || effort < 0) {
    throw new RangeError(`packing effort must be finite and non-negative, got ${effort}`);
  }
  const requestedSteps = effort * PACK_STEPS_PER_EFFORT;
  if (!Number.isFinite(requestedSteps) || requestedSteps > Number.MAX_SAFE_INTEGER) {
    throw new RangeError(`packing effort exceeds the deterministic step range, got ${effort}`);
  }
  const steps = Math.floor(requestedSteps);
  const seed = pack(forms, rect);
  if (forms.length < 2 || steps <= 0) return seed;
  const roomX = Math.max(1, roundHalfEven(rect[2] - rect[0]));
  const roomY = Math.max(1, roundHalfEven(rect[3] - rect[1]));
  const widths = forms.map((form) => roundHalfEven(form.width + FORM_GAP));
  const heights = forms.map((form) => roundHalfEven(form.height + FORM_GAP));
  const limitX = Math.max(roomX * PACK_SPREAD, Math.max(...widths) + 1);
  const limitY = Math.max(roomY * PACK_SPREAD, Math.max(...heights) + 1);
  const active = new Set(activeCells);
  const greedyFit = fitting(forms, forms.map((form) => required(seed, form.cell, `seed for ${form.cell}`)), rect);
  let retained = evaluateGreedyHint(
    forms,
    seed,
    widths,
    heights,
    roomX,
    roomY,
    limitX,
    limitY,
    active,
    rect[0],
    rect[1],
  );
  const retain = (candidate: PackingEvaluation | null): void => {
    if (candidate === null || (retained !== null && candidate.score >= retained.score)) return;
    const fit = fitting(
      forms,
      forms.map((form) => required(candidate.placement, form.cell, `candidate for ${form.cell}`)),
      rect,
    );
    if (fit <= greedyFit + 1e-12) retained = candidate;
  };
  let currentPair = initialPair(forms, seed, rect);
  let current = evaluatePair(
    currentPair,
    forms,
    widths,
    heights,
    roomX,
    roomY,
    limitX,
    limitY,
    active,
    rect[0],
    rect[1],
  );
  let bestPair = current === null ? null : currentPair;
  let best = current;
  retain(current);
  const random = new SeededRandom(packingSeed(forms, widths, heights));
  const epoch = Math.max(256, 16 * forms.length * forms.length);
  for (let step = 0; step < steps; step += 1) {
    if (step > 0 && step % epoch === 0 && bestPair !== null) {
      currentPair = { positive: [...bestPair.positive], negative: [...bestPair.negative] };
      current = best;
    }
    const candidatePair = mutate(currentPair, random);
    const candidate = evaluatePair(
      candidatePair,
      forms,
      widths,
      heights,
      roomX,
      roomY,
      limitX,
      limitY,
      active,
      rect[0],
      rect[1],
    );
    retain(candidate);
    if (candidate === null) {
      if (current === null) currentPair = candidatePair;
      continue;
    }
    if (best === null || candidate.score < best.score) {
      best = candidate;
      bestPair = candidatePair;
    }
    if (current === null || candidate.score <= current.score) {
      currentPair = candidatePair;
      current = candidate;
      continue;
    }
    const phase = (step % epoch) / epoch;
    const temperature = 0.04 * (1 - phase) + 0.0002;
    const relative = (candidate.score - current.score) / Math.max(1, current.score);
    if (random.next() < Math.exp(-relative / temperature)) {
      currentPair = candidatePair;
      current = candidate;
    }
  }
  return retained?.placement ?? seed;
}

function panes(forms: readonly Form[], rect: Bounds): [Placement, PaneMap] {
  const count = Math.max(1, forms.length);
  const spanX = Math.max(1, rect[2] - rect[0]);
  const spanY = Math.max(1, rect[3] - rect[1]);
  let want = 0;
  for (const form of forms) want += Math.max(1e-6, form.width) / Math.max(1e-6, form.height);
  want /= count;
  let columns = 1;
  let best: [number, number] | null = null;
  for (let candidate = 1; candidate <= count; candidate += 1) {
    const rows = Math.ceil(count / candidate);
    const paneAspect = (spanX / candidate) / Math.max(1e-6, spanY / rows);
    const rank: [number, number] = [candidate * rows - count, Math.abs(Math.log(paneAspect / want))];
    if (best === null || rank[0] < best[0] || (rank[0] === best[0] && rank[1] < best[1])) {
      best = rank;
      columns = candidate;
    }
  }
  const rows = Math.ceil(count / columns);
  const width = spanX / columns;
  const height = spanY / rows;
  const placed = new Map<string, Point>();
  const divided = new Map<string, Bounds>();
  forms.forEach((form, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const left = rect[0] + column * width;
    const top = rect[1] + row * height;
    const pane: Bounds = [left, top, left + width, top + height];
    divided.set(form.cell, pane);
    const [, down] = insets(pane);
    placed.set(form.cell, [left + width / 2, top + down / 2 + height / 2]);
  });
  return [placed, divided];
}

/** One damped drift step toward the current arrangement's middle. */
export function drifted(
  previous: ReadonlyMap<string, Point>,
  speeds: ReadonlyMap<string, Point>,
  forms: readonly Form[],
  centre: Point,
  heat: number,
  pull = DRIFT_PULL,
  damping = DRIFT_DAMPING,
): [Placement, Placement] {
  const moved = new Map<string, Point>();
  const going = new Map<string, Point>();
  for (const form of forms) {
    const spot = previous.get(form.cell);
    if (spot === undefined) continue;
    const prior = speeds.get(form.cell) ?? [0, 0];
    const speed: Point = [
      (prior[0] + (centre[0] - spot[0]) * pull * heat) * damping,
      (prior[1] + (centre[1] - spot[1]) * pull * heat) * damping,
    ];
    going.set(form.cell, speed);
    moved.set(form.cell, [spot[0] + speed[0], spot[1] + speed[1]]);
  }
  return [moved, going];
}

function fitting(order: readonly Form[], spots: readonly Point[], rect: Bounds): number {
  if (order.length === 0) return 0;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  order.forEach((form, index) => {
    const spot = spots[index] as Point;
    left = Math.min(left, spot[0] - form.width / 2);
    right = Math.max(right, spot[0] + form.width / 2);
    top = Math.min(top, spot[1] - form.height / 2);
    bottom = Math.max(bottom, spot[1] + form.height / 2);
  });
  const roomX = Math.max(1, rect[2] - rect[0] - 2 * REGION_PAD);
  const roomY = Math.max(1, rect[3] - rect[1] - 2 * REGION_PAD - REGION_LABEL);
  return Math.max((right - left) / roomX, (bottom - top) / roomY);
}

function sticksOut(spot: Point, size: Size, bounds: Bounds): number {
  return Math.max(
    0,
    bounds[0] - (spot[0] - size[0] / 2),
    spot[0] + size[0] / 2 - bounds[2],
    bounds[1] - (spot[1] - size[1] / 2),
    spot[1] + size[1] / 2 - bounds[3],
  );
}

export function beyond(spot: Point, size: Size, bounds: Bounds): boolean {
  return sticksOut(spot, size, bounds) > 1e-6;
}

function worstEscape(order: readonly Form[], spots: readonly Point[], bounds: Bounds): number {
  let worst = 0;
  order.forEach((form, index) => {
    worst = Math.max(worst, sticksOut(spots[index] as Point, [form.width, form.height], bounds));
  });
  return worst;
}

/** The distance between two points, the square root of the summed squares. */
function distance(left: Point, right: Point): number {
  return Math.sqrt((left[0] - right[0]) ** 2 + (left[1] - right[1]) ** 2);
}

export function worthMoving(
  order: readonly Form[],
  before: ReadonlyMap<string, Point>,
  after: readonly Point[],
  activeCells: ReadonlySet<string>,
  bounds?: Bounds,
): Placement {
  const settled = new Map<string, Point>();
  const sizes = new Map<string, Size>();
  order.forEach((form, index) => {
    settled.set(form.cell, after[index] as Point);
    sizes.set(form.cell, [form.width, form.height]);
  });
  const candidates: [number, string][] = [];
  for (const form of order) {
    const prior = before.get(form.cell);
    const next = settled.get(form.cell);
    if (prior !== undefined && next !== undefined && !activeCells.has(form.cell)) {
      candidates.push([distance(prior, next), form.cell]);
    }
  }
  candidates.sort((left, right) => left[0] - right[0] || byCodePoint(left[1], right[1]));
  for (const [distance, cell] of candidates) {
    if (distance === 0) continue;
    const prior = required(before, cell, `prior centre for ${cell}`);
    const size = required(sizes, cell, `size for ${cell}`);
    if (bounds !== undefined && beyond(prior, size, bounds)) continue;
    // The scan goes on past a form outside its dead band: tolerances depend on
    // each form, so a large form later in distance order may still be below
    // its own.
    if (distance >= STILL_FRACTION * Math.min(size[0], size[1])) continue;
    let clear = true;
    for (const [other, spot] of settled) {
      if (other === cell) continue;
      const otherSize = required(sizes, other, `size for ${other}`);
      if (
        Math.abs(prior[0] - spot[0]) < (size[0] + otherSize[0]) / 2 + FORM_GAP - 1e-6
        && Math.abs(prior[1] - spot[1]) < (size[1] + otherSize[1]) / 2 + FORM_GAP - 1e-6
      ) {
        clear = false;
        break;
      }
    }
    if (clear) settled.set(cell, prior);
  }
  return settled;
}

/** Settle one region for one turn with minimum displacement. */
export function settle(
  previousInput: ReadonlyMap<string, Point>,
  forms: readonly Form[],
  rect: Bounds,
  activeCells: Iterable<string>,
  bounds?: Bounds,
  floor = OVERLAP_FLOOR,
  speeds: ReadonlyMap<string, Point> = new Map(),
  heat = 0,
): [Placement, Placement] {
  const order = sortedForms(forms);
  const known = order
    .map((form): [Point, Form] | null => {
      const spot = previousInput.get(form.cell);
      return spot === undefined ? null : [spot, form];
    })
    .filter((value): value is [Point, Form] => value !== null);
  let centre: Point;
  if (known.length > 0) {
    centre = [
      (Math.min(...known.map(([spot, form]) => spot[0] - form.width / 2))
        + Math.max(...known.map(([spot, form]) => spot[0] + form.width / 2))) / 2,
      (Math.min(...known.map(([spot, form]) => spot[1] - form.height / 2))
        + Math.max(...known.map(([spot, form]) => spot[1] + form.height / 2))) / 2,
    ];
  } else {
    centre = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2 + REGION_LABEL / 2];
  }
  const live = new Set(activeCells);
  const [drifting, going] = drifted(previousInput, speeds, order, centre, heat);
  const previous = merged(previousInput, drifting);
  const away = new Map<string, number>();
  for (const form of order) {
    const spot = previous.get(form.cell);
    if (spot !== undefined) away.set(form.cell, distance(spot, centre));
  }
  const least = away.size === 0 ? 0 : Math.min(...away.values());
  let allCentral = live.size > 0;
  let anyKnown = false;
  for (const cell of live) {
    const distance = away.get(cell);
    if (distance !== undefined) {
      anyKnown = true;
      if (distance > least + 1e-6) allCentral = false;
    }
  }
  const alreadySettled = allCentral && anyKnown;
  const placed = new Map<string, Point>();
  for (const form of order) {
    if (live.has(form.cell)) {
      const prior = previous.get(form.cell);
      placed.set(form.cell, alreadySettled && prior !== undefined ? prior : centre);
    } else {
      const prior = previous.get(form.cell);
      if (prior !== undefined) placed.set(form.cell, prior);
    }
  }
  const missing = order.filter((form) => !placed.has(form.cell));
  if (missing.length > 0) {
    const byCell = new Map(forms.map((form) => [form.cell, form]));
    for (const [cell, spot] of insert(missing, placed, byCell, rect, floor)) placed.set(cell, spot);
  }
  // Active marks must still be separated: an active 1x1 form that opted out
  // could settle inside a readable neighbour.
  const separated = order.filter((form) => live.has(form.cell) || !negligible(form, rect, floor));
  const insists = (cell: string, pull: number): boolean => (
    live.has(cell) && (previous.has(cell) || pull >= 1)
  );
  const attempt = (pull: number): [Placement, Point[]] => {
    const spots = new Map(placed);
    for (const cell of live) {
      const prior = previous.get(cell);
      const wanted = placed.get(cell);
      if (prior !== undefined && wanted !== undefined) {
        spots.set(cell, [
          prior[0] + pull * (wanted[0] - prior[0]),
          prior[1] + pull * (wanted[1] - prior[1]),
        ]);
      }
    }
    const moving: Rect[] = separated.map((form) => {
      const spot = required(spots, form.cell, `settling centre for ${form.cell}`);
      return {
        x: spot[0],
        y: spot[1],
        width: form.width,
        height: form.height,
        weight: insists(form.cell, pull) ? ACTIVE_WEIGHT : 1,
      };
    });
    return [spots, removeOverlaps(moving, FORM_GAP, bounds)];
  };
  let chosen = attempt(1);
  if (bounds !== undefined && worstEscape(separated, chosen[1], bounds) > 0) {
    let best = fitting(separated, chosen[1], rect);
    for (const pull of FOCUS_BACKOFF) {
      const candidate = attempt(pull);
      if (worstEscape(separated, candidate[1], bounds) <= 0) {
        chosen = candidate;
        break;
      }
      const score = fitting(separated, candidate[1], rect);
      if (score < best) {
        chosen = candidate;
        best = score;
      }
    }
  }
  const [spots, moved] = chosen;
  const settled = worthMoving(separated, spots, moved, live, bounds);
  return [merged(spots, settled), going];
}

function extent(
  placed: ReadonlyMap<string, Point>,
  sizes: ReadonlyMap<string, Size>,
  cells: Iterable<string>,
): Extent | null {
  const live = [...cells].filter((cell) => placed.has(cell) && sizes.has(cell));
  if (live.length === 0) return null;
  return [
    Math.min(...live.map((cell) => required(placed, cell, `centre for ${cell}`)[0]
      - required(sizes, cell, `size for ${cell}`)[0] / 2)),
    Math.max(...live.map((cell) => required(placed, cell, `centre for ${cell}`)[0]
      + required(sizes, cell, `size for ${cell}`)[0] / 2)),
    Math.min(...live.map((cell) => required(placed, cell, `centre for ${cell}`)[1]
      - required(sizes, cell, `size for ${cell}`)[1] / 2)),
    Math.max(...live.map((cell) => required(placed, cell, `centre for ${cell}`)[1]
      + required(sizes, cell, `size for ${cell}`)[1] / 2)),
  ];
}

export function reach(
  laid: readonly LaidFrame[],
  region: string,
  sizes: ReadonlyMap<string, Size>,
  cells: readonly string[],
): Extent | null {
  const over = settleOvershoot();
  const wanted = cells.filter((cell) => sizes.has(cell));
  let box: Extent | null = null;
  const include = (cell: string, spot: Point): void => {
    const size = required(sizes, cell, `size for ${cell}`);
    const edges: Extent = [
      spot[0] - size[0] / 2,
      spot[0] + size[0] / 2,
      spot[1] - size[1] / 2,
      spot[1] + size[1] / 2,
    ];
    box = box === null ? edges : [
      Math.min(box[0], edges[0]),
      Math.max(box[1], edges[1]),
      Math.min(box[2], edges[2]),
      Math.max(box[3], edges[3]),
    ];
  };
  laid.forEach((frame, index) => {
    const spots = frame.get(region);
    if (spots === undefined || spots.size === 0) return;
    const prior = index === 0 ? undefined : (laid[index - 1] as LaidFrame).get(region);
    for (const cell of wanted) {
      const spot = spots.get(cell);
      if (spot === undefined) continue;
      include(cell, spot);
      const start = prior?.get(cell);
      if (start !== undefined && over > 0) {
        include(cell, [
          spot[0] + over * (spot[0] - start[0]),
          spot[1] + over * (spot[1] - start[1]),
        ]);
      }
    }
  });
  return box;
}

function flattenRegions(roots: readonly Region[]): Region[] {
  return [...walkRegionTree(roots)];
}

function area(rect: Bounds): number {
  return Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1]);
}

function packedSize(items: readonly Form[]): Size {
  if (items.length === 0) return [REGION_MIN, REGION_MIN];
  if (items.length === 1) return [items[0]!.width, items[0]!.height];
  const ink = items.reduce((total, form) => total + form.width * form.height, 0);
  const side = Math.sqrt(Math.max(ink, 1) * 2);
  const placed = pack(items, [0, 0, side, side]);
  const lefts = items.map((form) => required(placed, form.cell, `packed centre for ${form.cell}`)[0] - form.width / 2);
  const rights = items.map((form) => required(placed, form.cell, `packed centre for ${form.cell}`)[0] + form.width / 2);
  const tops = items.map((form) => required(placed, form.cell, `packed centre for ${form.cell}`)[1] - form.height / 2);
  const bottoms = items.map((form) => required(placed, form.cell, `packed centre for ${form.cell}`)[1] + form.height / 2);
  return [
    Math.max(1, Math.max(...rights) - Math.min(...lefts)),
    Math.max(1, Math.max(...bottoms) - Math.min(...tops)),
  ];
}

/** Iterative postorder sizing keeps nested region depth out of the JS stack. */
function needed(
  region: Region,
  members: ReadonlyMap<string, readonly string[]>,
  sizes: ReadonlyMap<string, Size>,
  holds: ReadonlyMap<string, boolean>,
  present: ReadonlySet<string> | null,
): Size {
  const answers = new Map<Region, Size>();
  const stack: [Region, boolean][] = [[region, false]];
  while (stack.length > 0) {
    const [current, visited] = stack.pop() as [Region, boolean];
    if (!visited) {
      stack.push([current, true]);
      for (let index = current.children.length - 1; index >= 0; index -= 1) {
        const child = current.children[index] as Region;
        if (holds.get(child.key) ?? false) stack.push([child, false]);
      }
      continue;
    }
    const items: Form[] = [];
    for (const cell of members.get(current.key) ?? []) {
      if (present !== null && !present.has(cell)) continue;
      const size = required(sizes, cell, `reserved size for ${cell}`);
      items.push(new Form(cell, current.key, size[0], size[1], 0));
    }
    for (const child of current.children) {
      if (!(holds.get(child.key) ?? false)) continue;
      const size = required(answers, child, `needed size for ${child.key}`);
      items.push(new Form(`box:${child.key}`, current.key, size[0], size[1], 0));
    }
    const content = packedSize(items);
    answers.set(current, [
      Math.max(REGION_MIN, content[0] + 2 * REGION_PAD),
      Math.max(REGION_MIN, content[1] + 2 * REGION_PAD + REGION_LABEL),
    ]);
  }
  return required(answers, region, `needed size for ${region.key}`);
}

export function packedCells(
  items: readonly [string, number, number][],
  rect: Bounds,
  effort = PACK_EFFORT,
): Map<string, Bounds> {
  if (items.length === 0) return new Map();
  const forms = items.map(([key, width, height]) => new Form(key, "", width, height, 0));
  const spanX = Math.max(1, rect[2] - rect[0]);
  const spanY = Math.max(1, rect[3] - rect[1]);
  const placed = forms.length === 1
    ? new Map<string, Point>([[forms[0]!.cell, [0, 0]]])
    : optimalPack(forms, [0, 0, spanX, spanY], [], effort);
  const lefts = forms.map((form) => required(placed, form.cell, `packed box ${form.cell}`)[0] - form.width / 2);
  const tops = forms.map((form) => required(placed, form.cell, `packed box ${form.cell}`)[1] - form.height / 2);
  const rights = forms.map((form) => required(placed, form.cell, `packed box ${form.cell}`)[0] + form.width / 2);
  const bottoms = forms.map((form) => required(placed, form.cell, `packed box ${form.cell}`)[1] + form.height / 2);
  const usedX = Math.max(1, Math.max(...rights) - Math.min(...lefts));
  const usedY = Math.max(1, Math.max(...bottoms) - Math.min(...tops));
  const scaleX = spanX / usedX;
  const scaleY = spanY / usedY;
  const offsetX = rect[0] - Math.min(...lefts) * scaleX;
  const offsetY = rect[1] - Math.min(...tops) * scaleY;
  const result = new Map<string, Bounds>();
  forms.forEach((form) => {
    const spot = required(placed, form.cell, `packed box ${form.cell}`);
    result.set(form.cell, [
      offsetX + (spot[0] - form.width / 2) * scaleX,
      offsetY + (spot[1] - form.height / 2) * scaleY,
      offsetX + (spot[0] + form.width / 2) * scaleX,
      offsetY + (spot[1] + form.height / 2) * scaleY,
    ]);
  });
  return result;
}

/** Allocate every live region iteratively, partitioning each child's own room. */
function allocate(
  regions: readonly Region[],
  rect: Bounds,
  members: ReadonlyMap<string, readonly string[]>,
  sizes: ReadonlyMap<string, Size>,
  holds: ReadonlyMap<string, boolean>,
  present: ReadonlySet<string> | null = null,
  effort = PACK_EFFORT,
): Map<string, Bounds> {
  const here = regions.filter((region) => holds.get(region.key) ?? false);
  if (here.length === 0) return new Map();
  const roots = packedCells(
    here.map((region) => {
      const size = needed(region, members, sizes, holds, present);
      return [region.key, size[0], size[1]];
    }),
    rect,
    effort,
  );
  const given = new Map(roots);
  const queue: [Region, Bounds][] = here.map((region) => [
    region,
    required(roots, region.key, `allocation for ${region.key}`),
  ]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const [region, allocation] = queue[cursor] as [Region, Bounds];
    const children = region.children.filter((child) => holds.get(child.key) ?? false);
    if (children.length === 0) continue;
    const own: Form[] = [];
    for (const cell of members.get(region.key) ?? []) {
      if (present !== null && !present.has(cell)) continue;
      const size = required(sizes, cell, `reserved size for ${cell}`);
      own.push(new Form(cell, region.key, size[0], size[1], 0));
    }
    const inner: [string, number, number][] = children.map((child) => {
      const size = needed(child, members, sizes, holds, present);
      return [child.key, size[0], size[1]];
    });
    let share: Map<string, Bounds>;
    if (own.length === 0) {
      share = packedCells(inner, allocation, effort);
    } else {
      const ownSize = packedSize(own);
      share = packedCells([[region.key, ownSize[0], ownSize[1]], ...inner], allocation, effort);
      given.set(region.key, required(share, region.key, `own allocation for ${region.key}`));
    }
    for (const child of children) {
      const childRect = required(share, child.key, `child allocation for ${child.key}`);
      given.set(child.key, childRect);
      queue.push([child, childRect]);
    }
  }
  return given;
}

function insets(rect: Bounds): Size {
  const across = Math.min(REGION_PAD, (rect[2] - rect[0]) * INSET_SHARE);
  const down = Math.min(REGION_PAD, (rect[3] - rect[1]) * INSET_SHARE);
  const label = Math.min(REGION_LABEL, (rect[3] - rect[1]) * LABEL_SHARE);
  return [across, 2 * down + label];
}

function compacted(
  live: readonly Region[],
  rects: ReadonlyMap<string, Bounds>,
  origins: ReadonlyMap<string, Origin>,
  laid: readonly LaidFrame[],
  sizes: ReadonlyMap<string, Size>,
  members: ReadonlyMap<string, readonly string[]>,
  width: number,
  height: number,
): [Map<string, Bounds>, Map<string, Origin>] {
  const boxes = live.filter((region) => rects.has(region.key));
  const all = flattenRegions(live);
  if (boxes.length < 2 || all.some((region) => region.split)) {
    return [new Map(rects), new Map(origins)];
  }
  const family = new Map<string, string[]>();
  for (const root of boxes) family.set(root.key, [...root.walk()].map((region) => region.key));
  const used = (key: string): Bounds | null => {
    const origin = origins.get(key);
    const rect = rects.get(key);
    if (origin === undefined || rect === undefined) return null;
    const covered = reach(laid, key, sizes, members.get(key) ?? []);
    if (covered === null) return rect;
    const [left, right, top, bottom] = covered;
    const [, , toX, toY, carry] = origin;
    const spanX = (right - left) * carry + 2 * REGION_PAD;
    const spanY = (bottom - top) * carry + 2 * REGION_PAD + REGION_LABEL;
    return [toX - spanX / 2, toY - spanY / 2, toX + spanX / 2, toY + spanY / 2];
  };
  const drawn = new Map<string, Bounds>();
  const whole = new Map<string, Bounds>();
  for (const root of boxes) {
    const keys = required(family, root.key, `region family for ${root.key}`);
    const parts = keys.map(used);
    if (parts.some((part) => part === null)) return [new Map(rects), new Map(origins)];
    const inside = parts as Bounds[];
    keys.forEach((key, index) => drawn.set(key, inside[index] as Bounds));
    whole.set(root.key, [
      Math.min(...inside.map((part) => part[0])),
      Math.min(...inside.map((part) => part[1])),
      Math.max(...inside.map((part) => part[2])),
      Math.max(...inside.map((part) => part[3])),
    ]);
  }
  const placed = pack(
    [...whole].map(([key, bounds]) => new Form(key, "", bounds[2] - bounds[0], bounds[3] - bounds[1], 0)),
    [0, 0, width, height],
  );
  const shifts = new Map<string, Point>();
  for (const [key, bounds] of whole) {
    const spot = required(placed, key, `compacted centre for ${key}`);
    shifts.set(key, [spot[0] - (bounds[0] + bounds[2]) / 2, spot[1] - (bounds[1] + bounds[3]) / 2]);
  }
  const spread: Bounds[] = [...whole].map(([key, bounds]) => {
    const shift = required(shifts, key, `compaction shift for ${key}`);
    return [bounds[0] + shift[0], bounds[1] + shift[1], bounds[2] + shift[0], bounds[3] + shift[1]];
  });
  const span: Bounds = [
    Math.min(...spread.map((bounds) => bounds[0])),
    Math.min(...spread.map((bounds) => bounds[1])),
    Math.max(...spread.map((bounds) => bounds[2])),
    Math.max(...spread.map((bounds) => bounds[3])),
  ];
  if (span[2] - span[0] > width || span[3] - span[1] > height) {
    return [new Map(rects), new Map(origins)];
  }
  const homeX = -span[0] + (width - (span[2] - span[0])) / 2;
  const homeY = -span[1] + (height - (span[3] - span[1])) / 2;
  const movedRects = new Map(rects);
  const movedOrigins = new Map(origins);
  for (const root of boxes) {
    const shift = required(shifts, root.key, `compaction shift for ${root.key}`);
    const shiftX = shift[0] + homeX;
    const shiftY = shift[1] + homeY;
    for (const key of required(family, root.key, `region family for ${root.key}`)) {
      const rect = required(drawn, key, `drawn box for ${key}`);
      movedRects.set(key, [rect[0] + shiftX, rect[1] + shiftY, rect[2] + shiftX, rect[3] + shiftY]);
      const [fromX, fromY, toX, toY, carry] = required(origins, key, `origin for ${key}`);
      movedOrigins.set(key, [fromX, fromY, toX + shiftX, toY + shiftY, carry]);
    }
  }
  return [movedRects, movedOrigins];
}

function fits(
  regions: readonly Region[],
  rects: ReadonlyMap<string, Bounds>,
  paneFrames: readonly PaneFrame[],
  laid: readonly LaidFrame[],
  sizes: ReadonlyMap<string, Size>,
  members: ReadonlyMap<string, readonly string[]>,
): [Map<string, number>, Map<string, Origin>] {
  const zooms = new Map<string, number>();
  const origins = new Map<string, Origin>();
  for (const region of flattenRegions(regions)) {
    const key = region.key;
    const rect = rects.get(key);
    if (rect === undefined) continue;
    if (region.split) {
      const room: number[] = [];
      let found = false;
      for (const frame of paneFrames) {
        const divided = frame.get(key);
        if (divided === undefined) continue;
        found = true;
        for (const [cell, pane] of divided) {
          const size = sizes.get(cell);
          if (size === undefined) continue;
          const [across, down] = insets(pane);
          room.push(Math.max(1, pane[2] - pane[0] - 2 * across) / Math.max(1e-6, size[0]));
          room.push(Math.max(1, pane[3] - pane[1] - down) / Math.max(1e-6, size[1]));
        }
      }
      if (found) {
        zooms.set(key, room.length === 0 ? 1 : Math.min(MAX_ZOOM, ...room));
        origins.set(key, [0, 0, 0, 0, 1]);
      }
      continue;
    }
    const covered = reach(laid, key, sizes, members.get(key) ?? []);
    if (covered === null) continue;
    const [left, right, top, bottom] = covered;
    const roomX = Math.max(1, rect[2] - rect[0] - 2 * REGION_PAD);
    const roomY = Math.max(1, rect[3] - rect[1] - 2 * REGION_PAD - REGION_LABEL);
    const zoom = Math.min(
      MAX_ZOOM,
      roomX / Math.max(1e-6, right - left),
      roomY / Math.max(1e-6, bottom - top),
    );
    zooms.set(key, zoom);
    origins.set(key, [
      (left + right) / 2,
      (top + bottom) / 2,
      (rect[0] + rect[2]) / 2,
      (rect[1] + rect[3]) / 2 + REGION_LABEL / 2,
      zoom,
    ]);
  }
  return [zooms, origins];
}

export function magnified(
  zooms: ReadonlyMap<string, number>,
  minScale = MIN_SCALE,
  maxGrowth = MAX_STAGE_GROWTH,
): number {
  let smallest = minScale;
  if (zooms.size > 0) smallest = Math.min(...zooms.values());
  if (minScale <= 0 || smallest <= 0 || smallest >= minScale) return 1;
  return Math.max(1, Math.min(maxGrowth, minScale / smallest));
}

export function box(key: string, rect: Bounds, label: string, style: string): RegionBox {
  return {
    key,
    x: rect[0] + REGION_PAD / 2,
    y: rect[1] + REGION_PAD / 2,
    width: Math.max(REGION_MIN, rect[2] - rect[0] - REGION_PAD),
    height: Math.max(REGION_MIN, rect[3] - rect[1] - REGION_PAD),
    label,
    style,
  };
}

function drawn(
  regions: readonly Region[],
  rects: ReadonlyMap<string, Bounds>,
  paneFrame: ReadonlyMap<string, PaneMap>,
  present: ReadonlySet<string>,
): RegionBox[] {
  const made: RegionBox[] = [];
  for (const region of flattenRegions(regions)) {
    const rect = rects.get(region.key);
    if (!present.has(region.key) || rect === undefined) continue;
    const divided = paneFrame.get(region.key);
    if (region.split && divided !== undefined) {
      if (divided.size < 2) continue;
      [...divided].sort(([left], [right]) => byCodePoint(left, right)).forEach(([cell, pane], index) => {
        made.push(box(`${region.key}/${cell}`, pane, `${region.label} ${index + 1}`, region.style));
      });
      continue;
    }
    made.push(box(region.key, rect, region.label, region.style));
  }
  return made;
}

export interface ArrangeOptions {
  readonly width: number;
  readonly height: number;
  readonly minScale?: number;
  readonly maxGrowth?: number;
  readonly drift?: number;
  readonly effort?: number;
}

interface RunResult {
  laid: LaidFrame[];
  paneFrames: PaneFrame[];
  burst: Set<string>;
}

/** Place every turn as one stable arrangement that evolves. */
export function arrange(
  steps: readonly Step[],
  regions: readonly Region[],
  options: ArrangeOptions,
): Arrangement[] {
  const {
    width,
    height,
    minScale = MIN_SCALE,
    maxGrowth = MAX_STAGE_GROWTH,
    drift = 1,
    effort = PACK_EFFORT,
  } = options;
  if (width <= 0 || height <= 0) {
    throw new RangeError(`stage must be positive, got ${width}x${height}`);
  }
  const allRegions = flattenRegions(regions);
  const known = new Map(allRegions.map((region) => [region.key, region]));
  const sizes = new Map<string, Size>();
  const members = new Map<string, string[]>([...known.keys()].map((key) => [key, []]));
  for (const step of steps) {
    for (const form of step.forms) {
      if (!known.has(form.region)) {
        throw new RangeError(
          `form ${quoted(form.cell)} names region ${quoted(form.region)}, ` +
            `which is not declared`,
        );
      }
      const prior = sizes.get(form.cell);
      if (prior === undefined) {
        required(members, form.region, `member list for ${form.region}`).push(form.cell);
        sizes.set(form.cell, [form.width, form.height]);
      } else {
        // Width and height are independent obligations: comparing by area
        // would let 300x20 followed by 20x300 reserve only the first
        // orientation.
        sizes.set(form.cell, [Math.max(prior[0], form.width), Math.max(prior[1], form.height)]);
      }
    }
  }
  const holds = new Map<string, boolean>();
  for (let index = allRegions.length - 1; index >= 0; index -= 1) {
    const region = allRegions[index] as Region;
    holds.set(
      region.key,
      (members.get(region.key)?.length ?? 0) > 0
        || region.children.some((child) => holds.get(child.key) ?? false),
    );
  }
  const live = regions.filter((region) => holds.get(region.key) ?? false);
  if (live.length === 0) {
    return steps.map(() => new Arrangement(new Map(), new Map(), [width, height], []));
  }

  const rects = new Map<string, Bounds>();
  for (const step of steps) {
    const shown = new Set(step.forms.map((form) => form.region));
    if (shown.size === 0) continue;
    const visible = new Map<string, boolean>();
    for (let index = allRegions.length - 1; index >= 0; index -= 1) {
      const region = allRegions[index] as Region;
      visible.set(
        region.key,
        shown.has(region.key) || region.children.some((child) => visible.get(child.key) ?? false),
      );
    }
    const turn = allocate(
      live,
      [0, 0, width, height],
      members,
      sizes,
      visible,
      new Set(step.forms.map((form) => form.cell)),
      effort,
    );
    for (const [key, rect] of turn) {
      const prior = rects.get(key);
      if (prior === undefined || area(rect) < area(prior)) rects.set(key, rect);
    }
  }
  if (rects.size === 0) {
    for (const [key, rect] of allocate(live, [0, 0, width, height], members, sizes, holds, null, effort)) {
      rects.set(key, rect);
    }
  }

  const everything = new Map<string, Form[]>([...known.keys()].map((key) => [key, []]));
  const claimed = new Map<string, Set<string>>([...known.keys()].map((key) => [key, new Set()]));
  for (const step of steps) {
    for (const form of step.forms) {
      const seen = required(claimed, form.region, `claims for ${form.region}`);
      if (seen.has(form.cell)) continue;
      seen.add(form.cell);
      const size = required(sizes, form.cell, `reserved size for ${form.cell}`);
      required(everything, form.region, `all forms for ${form.region}`).push(
        new Form(form.cell, form.region, size[0], size[1], form.pull),
      );
    }
  }

  const run = (seatEveryForm: boolean): RunResult => {
    const laid: LaidFrame[] = [];
    const paneFrames: PaneFrame[] = [];
    let previous = new Map<string, Placement>();
    const walls = new Map<string, Bounds>();
    const seats = new Map<string, Placement>();
    const burst = new Set<string>();
    const speeds = new Map<string, Placement>();
    const heats = new Map<string, number>();
    const shown = new Map<string, ReadonlySet<string>>();
    for (const step of steps) {
      const here = new Map<string, Placement>();
      const framePanes = new Map<string, PaneMap>();
      const present = new Map<string, Form[]>([...known.keys()].map((key) => [key, []]));
      for (const form of step.forms) {
        const size = required(sizes, form.cell, `reserved size for ${form.cell}`);
        required(present, form.region, `present forms for ${form.region}`).push(
          new Form(form.cell, form.region, size[0], size[1], form.pull),
        );
      }
      for (const [key, group] of present) {
        const rect = rects.get(key);
        if (group.length === 0 || rect === undefined) continue;
        const region = required(known, key, `region ${key}`);
        if (region.split) {
          const [placed, divided] = panes(group, rect);
          here.set(key, placed);
          framePanes.set(key, divided);
          continue;
        }
        if (!seats.has(key)) {
          const opening = optimalPack(
            seatEveryForm ? required(everything, key, `all forms for ${key}`) : group,
            rect,
            step.active,
            effort,
          );
          seats.set(key, opening);
          const current = new Map<string, Point>();
          for (const form of group) {
            const spot = opening.get(form.cell);
            if (spot !== undefined) current.set(form.cell, spot);
          }
          here.set(key, current);
          shown.set(key, new Set(group.map((form) => form.cell)));
          const span = extent(opening, sizes, members.get(key) ?? []);
          if (span !== null) {
            walls.set(key, [
              span[0] - FORM_GAP,
              span[2] - FORM_GAP,
              span[1] + FORM_GAP,
              span[3] + FORM_GAP,
            ]);
          }
          continue;
        }
        const currentCells = new Set(group.map((form) => form.cell));
        const priorCells = shown.get(key);
        let same = priorCells !== undefined && priorCells.size === currentCells.size;
        if (same && priorCells !== undefined) {
          for (const cell of currentCells) if (!priorCells.has(cell)) same = false;
        }
        heats.set(key, same ? (heats.get(key) ?? 0) * DRIFT_COOLING : 1);
        shown.set(key, currentCells);
        const before = merged(
          required(seats, key, `opening seats for ${key}`),
          previous.get(key) ?? new Map<string, Point>(),
        );
        const [placed, going] = settle(
          before,
          group,
          rect,
          step.active,
          walls.get(key),
          OVERLAP_FLOOR,
          speeds.get(key) ?? new Map(),
          (heats.get(key) as number) * drift,
        );
        here.set(key, placed);
        speeds.set(key, going);
        const wall = walls.get(key);
        if (wall !== undefined && group.some((form) => {
          const spot = placed.get(form.cell);
          return spot !== undefined && beyond(spot, [form.width, form.height], wall);
        })) burst.add(key);
      }
      previous = merged(previous, here);
      laid.push(here);
      paneFrames.push(framePanes);
    }
    return { laid, paneFrames, burst };
  };

  let { laid, paneFrames, burst } = run(false);
  if (burst.size > 0) {
    const wider = run(true);
    const [tightZooms] = fits(live, rects, paneFrames, laid, sizes, members);
    const [wideZooms] = fits(live, rects, wider.paneFrames, wider.laid, sizes, members);
    const chosen = new Set<string>();
    for (const key of burst) {
      if ((wideZooms.get(key) ?? 0) > (tightZooms.get(key) ?? 0)) chosen.add(key);
    }
    if (chosen.size > 0) {
      laid = laid.map((tight, index) => {
        const answer = new Map(tight);
        for (const [key, placement] of wider.laid[index] as LaidFrame) {
          if (chosen.has(key)) answer.set(key, placement);
        }
        return answer;
      });
      paneFrames = paneFrames.map((tight, index) => {
        const answer = new Map(tight);
        for (const [key, divided] of wider.paneFrames[index] as PaneFrame) {
          if (chosen.has(key)) answer.set(key, divided);
        }
        return answer;
      });
    }
  }

  let [zooms, origins] = fits(live, rects, paneFrames, laid, sizes, members);
  let finalRects = new Map(rects);
  [finalRects, origins] = compacted(live, finalRects, origins, laid, sizes, members, width, height);
  const growth = magnified(zooms, minScale, maxGrowth);
  if (growth > 1) {
    zooms = new Map([...zooms].map(([key, zoom]) => [key, zoom * growth]));
    origins = new Map([...origins].map(([key, origin]) => [key, [
      origin[0],
      origin[1],
      origin[2] * growth,
      origin[3] * growth,
      origin[4] * growth,
    ] as Origin]));
    finalRects = new Map([...finalRects].map(([key, rect]) => [key, [
      rect[0] * growth,
      rect[1] * growth,
      rect[2] * growth,
      rect[3] * growth,
    ] as Bounds]));
    paneFrames = paneFrames.map((frame) => new Map([...frame].map(([key, divided]) => [
      key,
      new Map([...divided].map(([cell, pane]) => [cell, [
        pane[0] * growth,
        pane[1] * growth,
        pane[2] * growth,
        pane[3] * growth,
      ] as Bounds])),
    ])));
  }
  const stage: Size = [width * growth, height * growth];
  return laid.map((placed, index) => {
    const centres = new Map<string, Point>();
    for (const [key, spots] of placed) {
      const origin = origins.get(key);
      if (origin === undefined) continue;
      const [fromX, fromY, toX, toY, carry] = origin;
      for (const [cell, spot] of spots) {
        centres.set(cell, [toX + (spot[0] - fromX) * carry, toY + (spot[1] - fromY) * carry]);
      }
    }
    return new Arrangement(
      centres,
      new Map(zooms),
      stage,
      drawn(live, finalRects, paneFrames[index] as PaneFrame, new Set(placed.keys())),
    );
  });
}
