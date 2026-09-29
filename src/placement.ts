/**
 * Purpose: place things drawn over a run of frames, each once for its whole
 *   life, as near as it can be to where it is wanted, so that no two are ever
 *   drawn closer than a gap at a frame both are drawn at.
 * Assumes: supplied extents remain unchanged. An occupant states its extent
 *   at every frame it is drawn at,
 *   relative to its own anchor, as left, top, right, bottom; its target names
 *   either a point of the plane or a point relative to the anchor of an
 *   occupant placed before it [source 2026-09-29T13:32:39+10:00:
 *   src/stage.ts:placeSpace builds each extent map before supplying it to place].
 * Guarantees: `place` answers one anchor per occupant, in the order given, and
 *   no two occupants come within `gap` of each other at any frame both are
 *   drawn at: each pair is checked, at every frame the two share, when the
 *   later one is placed, and nothing placed moves afterwards [tested
 *   2026-09-29T11:15:10+10:00: test/placement.test.ts "no
 *   two occupants ever come within the gap", with a room and without].
 *   Without a room each anchor is the free point nearest its target in the
 *   metric given, ties to the smaller y and then the smaller x [tested
 *   2026-09-29T11:15:10+10:00: test/placement.test.ts "the anchor is the nearest free
 *   point", against every whole-number point round the obstacles]. With one,
 *   no free anchor lets the union of everything placed so far fit the room at
 *   a larger scale than the one chosen [tested 2026-09-29T11:15:10+10:00:
 *   test/placement.test.ts "with a room, no free anchor needs the union drawn
 *   smaller than the one chosen"]; among the anchors that keep that scale, an
 *   occupant wanted beside another takes the one nearest its target, and one
 *   wanted nowhere in particular the one where the frames it is drawn at stay
 *   most compact (`compactest`).
 *   The grid search retains every candidate and both global tie thresholds.
 * [tested 2026-09-29T11:15:10+10:00: test/placement-compact.test.ts compares
 *   600 generated grids and the captured recorded-run grid with exhaustive scoring]
 * Fails when: a target names an occupant not placed before it, an occupant
 *   comes twice, is drawn at no frame or has an extent that is not finite, or
 *   `anchors` arrives holding anything; each is refused rather than placed
 *   somewhere [tested 2026-09-29T11:15:10+10:00: test/placement.test.ts "a target beside
 *   an occupant not yet placed ... are refused"].
 * Decides: an occupant is clear of another when their extents are at least
 *   `gap` apart on one axis, touching at exactly the gap included; two points
 *   are equally near a target when their distances differ by less than
 *   EPSILON of drawing (`tieIn`).
 * [source: Diehl and Goerg, "Graphs, They Are Changing", GD 2002: a node
 *  drawn once never moves, and nodes whose lives are disjoint share room;
 *  https://doi.org/10.1007/3-540-36151-0_3]
 * [source: Freivalds, Dogrusoz and Kikusts, "Disconnected Graph Layout and
 *  the Polyomino Packing Approach", GD 2001: one at a time, each at the free
 *  position nearest where it is wanted; https://doi.org/10.1007/3-540-45848-4_30]
 * [source: Lozano-Perez, "Spatial Planning: A Configuration Space Approach",
 *  IEEE Trans. Computers 32(2), 1983: the anchors a rectangle may not take are
 *  the Minkowski sums of the obstacles with it; https://doi.org/10.1109/tc.1983.1676196]
 */

/** A rectangle as left, top, right, bottom. */
export type Edges = readonly [number, number, number, number];

/** A point as x, y. */
export type Point = readonly [number, number];

/** Where an occupant wants its anchor: `at`, or `at` from the anchor of `of`. */
export interface Target {
  readonly of: string | null;
  readonly at: Point;
}

/** One thing to place, with its extent at every frame it is drawn at. */
export interface Occupant {
  readonly key: string;
  readonly extents: ReadonlyMap<number, Edges>;
  readonly target: Target;
}

/** A tolerance below every drawn quantity, so a point exactly the gap away counts as clear. */
const EPSILON = 1e-6;

/**
 * How far a point is from a target in the metric that divides x distances by
 * `scale[0]` and y distances by `scale[1]`, the distance as a share of the room.
 */
function metric(x: number, y: number, target: Point, scale: Point): number {
  return Math.hypot((x - target[0]) / scale[0], (y - target[1]) / scale[1]);
}

/**
 * Two distances in that metric closer than this are equally near: what
 * EPSILON of drawing comes to along the axis the metric shrinks most. Compared
 * as squares against EPSILON itself, a point two units to the side and one a
 * unit above tied at 6.3e-6 and 7.2e-6 of a room, and the farther won on its
 * smaller y [tested 2026-09-27T20:20:32+10:00: test/placement.test.ts "a
 * point two units aside is nearer than one a unit above, in the stage's
 * metric", which the squared comparison answered with (0, -1)].
 */
function tieIn(scale: Point): number {
  return EPSILON / Math.max(scale[0], scale[1]);
}

/** Whether `point` comes before `other` when both are equally near: the smaller y, then the smaller x. */
function earlier(point: Point, other: Point): boolean {
  return point[1] < other[1] || (point[1] === other[1] && point[0] < other[0]);
}

/** Whether `inner` lies inside `outer`, edges included. */
function inside(inner: Edges, outer: Edges): boolean {
  return outer[0] <= inner[0] && outer[1] <= inner[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

interface ExtentRun { readonly first: number; last: number; readonly extent: Edges }

/**
 * Encode equal consecutive observations once, as Arrow's run-end layout does.
 * A placement-local index gives arbitrary frame keys stable integer positions;
 * a missing index breaks a run, so disjoint lifetimes never become obstacles.
 * [source 2026-09-29T12:56:16+10:00:
 * https://github.com/apache/arrow/blob/d0f318d1da0a26e9e0c496279f2582895dad7988/docs/source/format/Columnar.rst#run-end-encoded-layout]
 * Time: O(F log F), F extents. Space: O(F), retaining R runs afterwards.
 */
function extentRuns(extents: ReadonlyMap<number, Edges>, indices: Map<number, number>): ExtentRun[] {
  const ordered = [...extents].map(([frame, extent]) => {
    let index = indices.get(frame);
    if (index === undefined) { index = indices.size; indices.set(frame, index); }
    return { index, extent };
  }).sort((left, right) => left.index - right.index);
  const runs: ExtentRun[] = [];
  for (const { index, extent } of ordered) {
    const previous = runs.at(-1);
    if (previous !== undefined && previous.last + 1 === index && extent.every((value, axis) => Object.is(value, previous.extent[axis]))) {
      previous.last = index;
    } else runs.push({ first: index, last: index, extent });
  }
  return runs;
}

/**
 * The obstacles one occupant meets: for every occupant placed before it and
 * every frame both are drawn at, the open box of anchors that would bring the
 * two within `gap`, which is the placed extent grown by the new one's reach
 * on every side. Exact duplicates and boxes inside another are dropped, since
 * a point clear of the larger is clear of both.
 * Intersect runs by advancing whichever ends first. Every shared frame lies
 * in exactly one overlap, and every overlap supplies one unchanged box.
 * Time: O(Σ_j (R + R_j) + N log N + N K), R own runs, R_j prior occupant
 * runs, N distinct boxes and K boxes kept. Space: O(N).
 */
function obstacles(
  runs: readonly ExtentRun[],
  placed: readonly { readonly anchor: Point; readonly runs: readonly ExtentRun[] }[],
  gap: number,
): Edges[] {
  const seen = new Set<string>();
  const found: Edges[] = [];
  for (const other of placed) {
    let ownIndex = 0, otherIndex = 0;
    while (ownIndex < runs.length && otherIndex < other.runs.length) {
      const ownRun = runs[ownIndex]!, otherRun = other.runs[otherIndex]!;
      if (ownRun.first <= otherRun.last && otherRun.first <= ownRun.last) {
        const own = ownRun.extent, theirs = otherRun.extent;
        const box: Edges = [
          other.anchor[0] + theirs[0] - own[2] - gap,
          other.anchor[1] + theirs[1] - own[3] - gap,
          other.anchor[0] + theirs[2] - own[0] + gap,
          other.anchor[1] + theirs[3] - own[1] + gap,
        ];
        const name = box.join(",");
        if (!seen.has(name)) { seen.add(name); found.push(box); }
      }
      if (ownRun.last <= otherRun.last) ownIndex++;
      if (otherRun.last <= ownRun.last) otherIndex++;
    }
  }
  // Largest first, so a box is only ever compared with the ones that could hold it.
  found.sort((left, right) => (right[2] - right[0]) * (right[3] - right[1]) - (left[2] - left[0]) * (left[3] - left[1])
    || left[0] - right[0] || left[1] - right[1] || left[2] - right[2] || left[3] - right[3]);
  const kept: Edges[] = [];
  for (const box of found) if (!kept.some((larger) => inside(box, larger))) kept.push(box);
  return kept;
}

/** Whether a point is strictly inside an open box, beyond the tolerance. */
function blocks(box: Edges, x: number, y: number): boolean {
  return box[0] + EPSILON < x && x < box[2] - EPSILON && box[1] + EPSILON < y && y < box[3] - EPSILON;
}

/**
 * The free value nearest `wanted` on the part of a line between `low` and
 * `high`, the line crossed by open intervals: `wanted` brought between the
 * two ends when no interval holds it, else the nearer end of the merged run of
 * intervals that does, the lower on a tie, and null when that run covers the
 * whole part. Intervals that only touch leave the point between them free,
 * since both are open.
 * Time: O(I log I), I intervals. Space: O(I).
 */
function nearestOnLine(intervals: [number, number][], wanted: number, low: number, high: number): number | null {
  const at = Math.min(Math.max(wanted, low), high);
  if (intervals.length === 0) return at;
  intervals.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  let start = intervals[0]![0];
  let end = intervals[0]![1];
  const runs: [number, number][] = [];
  for (const [from, to] of intervals.slice(1)) {
    if (from < end - EPSILON) {
      end = Math.max(end, to);
    } else {
      runs.push([start, end]);
      start = from;
      end = to;
    }
  }
  runs.push([start, end]);
  for (const [from, to] of runs) {
    if (!(from + EPSILON < at && at < to - EPSILON)) continue;
    const below = from >= low - EPSILON ? from : null;
    const above = to <= high + EPSILON ? to : null;
    if (below === null) return above;
    if (above === null) return below;
    return Math.abs(wanted - below) <= Math.abs(above - wanted) ? below : above;
  }
  return at;
}

/**
 * The free point nearest `target`, free meaning inside none of `boxes`, in the
 * metric that divides x distances by `scale[0]` and y distances by `scale[1]`;
 * within `clip` when one is given, and null only when `clip` is covered.
 *
 * The nearest free point is the target, brought into `clip`, when that is
 * free; otherwise it lies on the boundary of the free part of the plane or of
 * `clip`, so on an edge line of one box or of `clip`, and on that line it is
 * the free point nearest the target's projection. Each edge line is therefore
 * asked for its own nearest free point and the nearest of those is the answer;
 * lines are visited nearest first, and the visit stops once a line cannot beat
 * what has been found [source: the configuration-space argument in the header].
 * Of the points found, the nearest wins, and of those equally near it (`tieIn`)
 * the one with the smaller y and then the smaller x, whatever order the lines
 * were visited in.
 * Time: O(L B log B) for the L lines visited of the 4B there are, B boxes.
 * Space: O(B).
 */
export function nearestFree(target: Point, boxes: readonly Edges[], scale: Point, clip: Edges | null = null): Point | null {
  const [tx, ty] = target;
  const [left, top, right, bottom] = clip ?? [-Infinity, -Infinity, Infinity, Infinity];
  const brought: Point = [Math.min(Math.max(tx, left), right), Math.min(Math.max(ty, top), bottom)];
  if (!boxes.some((box) => blocks(box, brought[0], brought[1]))) return brought;
  const tie = tieIn(scale);
  interface Line { readonly vertical: boolean; readonly at: number; readonly away: number }
  const lines: Line[] = [];
  const seen = new Set<string>();
  const add = (vertical: boolean, at: number): void => {
    if (!Number.isFinite(at) || (vertical ? at < left || at > right : at < top || at > bottom)) return;
    const name = `${vertical ? "x" : "y"}${at}`;
    if (seen.has(name)) return;
    seen.add(name);
    lines.push({ vertical, at, away: vertical ? Math.abs(at - tx) / scale[0] : Math.abs(at - ty) / scale[1] });
  };
  for (const box of boxes) {
    add(true, box[0]);
    add(true, box[2]);
    add(false, box[1]);
    add(false, box[3]);
  }
  add(true, left);
  add(true, right);
  add(false, top);
  add(false, bottom);
  lines.sort((left, right) => left.away - right.away || Number(right.vertical) - Number(left.vertical) || left.at - right.at);
  const found: { readonly point: Point; readonly away: number }[] = [];
  let nearest = Infinity;
  for (const line of lines) {
    // A line no nearer than the nearest point found can at most tie it, and a
    // tie is settled by position, so lines are visited up to the tolerance.
    if (line.away > nearest + tie) break;
    const crossing: [number, number][] = [];
    for (const box of boxes) {
      if (line.vertical ? box[0] + EPSILON < line.at && line.at < box[2] - EPSILON : box[1] + EPSILON < line.at && line.at < box[3] - EPSILON) {
        crossing.push(line.vertical ? [box[1], box[3]] : [box[0], box[2]]);
      }
    }
    const along = line.vertical ? nearestOnLine(crossing, ty, top, bottom) : nearestOnLine(crossing, tx, left, right);
    if (along === null) continue;
    const point: Point = line.vertical ? [line.at, along] : [along, line.at];
    const away = metric(point[0], point[1], target, scale);
    found.push({ point, away });
    nearest = Math.min(nearest, away);
  }
  let best: Point | null = null;
  for (const { point, away } of found) {
    if (away <= nearest + tie && (best === null || earlier(point, best))) best = point;
  }
  return best;
}

/** What a placement is fitted into: the room's width and height, and what the box drawn round it adds to each. */
export interface Room {
  readonly size: Point;
  readonly pad: Point;
}

/** How many times a rectangle, padded, overflows a room: 1 fills it exactly on one axis. */
function overflow(edges: Edges, room: Room): number {
  return Math.max((edges[2] - edges[0] + room.pad[0]) / room.size[0], (edges[3] - edges[1] + room.pad[1]) / room.size[1]);
}

/** Two rectangles' union. */
function joined(left: Edges, right: Edges): Edges {
  return [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
}

/**
 * The free anchor in `within` where the frames an occupant is drawn at stay
 * most compact: the least sum, over those frames, of how much the frame's
 * content, the occupant included, overflows the room; the nearest the target
 * on a tie, then the smaller y, then the smaller x.
 *
 * Taken over the grid of the box's own edges, every obstacle's edges, the
 * target's projection and the places where the occupant starts to widen a
 * frame's content. The projection retains the nearest point of a flat cost
 * region; edges alone displaced equal forms whose lives never overlap
 * [tested 2026-09-29T17:51:00+10:00: test/block-staging.test.ts, count 2,
 * symbol length 1, seed 290930, before adding the target coordinates].
 * The grid holds a vertex of every free piece, so a free point is always found.
 * A sweep counts covering obstacles on those exact coordinates. Each free
 * candidate keeps the original floating-point frame sum and tie thresholds.
 * Time: O((B + X + Y) log(X + Y) + X Y + K F), B boxes, F frames
 * and K free candidates among X Y grid points.
 * Space: O(X Y + B + X + Y + F), one numeric slot per candidate, reused for
 * distance after the cheapest cost is known.
 */
export function compactest(
  target: Point,
  boxes: readonly Edges[],
  scale: Point,
  within: Edges,
  extents: ReadonlyMap<number, Edges>,
  contents: ReadonlyMap<number, Edges>,
  room: Room,
): Point | null {
  const xs = new Set<number>([within[0], within[2], Math.min(Math.max(target[0], within[0]), within[2])]);
  const ys = new Set<number>([within[1], within[3], Math.min(Math.max(target[1], within[1]), within[3])]);
  const add = (set: Set<number>, value: number, low: number, high: number): void => {
    if (value >= low && value <= high) set.add(value);
  };
  for (const box of boxes) {
    add(xs, box[0], within[0], within[2]);
    add(xs, box[2], within[0], within[2]);
    add(ys, box[1], within[1], within[3]);
    add(ys, box[3], within[1], within[3]);
  }
  for (const [frame, own] of extents) {
    const content = contents.get(frame);
    if (content === undefined) continue;
    add(xs, content[0] - own[0], within[0], within[2]);
    add(xs, content[2] - own[2], within[0], within[2]);
    add(ys, content[1] - own[1], within[1], within[3]);
    add(ys, content[3] - own[3], within[1], within[3]);
  }
  const across = [...xs].sort((a, b) => a - b), down = [...ys].sort((a, b) => a - b);
  const events: { from: number; to: number; change: number }[][] = Array.from({ length: across.length + 1 }, () => []);
  // Sorted coordinates and entering/exiting rectangle edges follow
  // RectangleContour e596ae5:contourEdges. This fixed grid needs counts of
  // covered points, so interval differences replace its contour segment tree.
  // https://github.com/mayoff/RectangleContour/blob/e596ae5740b30d2f0194595ec72604ea9cd3ef40/Sources/RectangleContour/Collection.contour.swift
  // EPS-shrunk bounds retain blocks()'s strict inequalities, including narrow
  // boxes with no interior and free points where open rectangles only touch.
  for (const box of boxes) {
    const first = insertionIndex(across, box[0] + EPSILON, true);
    const last = insertionIndex(across, box[2] - EPSILON, false);
    const from = insertionIndex(down, box[1] + EPSILON, true);
    const to = insertionIndex(down, box[3] - EPSILON, false);
    if (first >= last || from >= to) continue;
    events[first]!.push({ from, to, change: 1 });
    events[last]!.push({ from, to, change: -1 });
  }
  const pairs = [...extents].map(([frame, own]) => ({ own, content: contents.get(frame) }));
  const costs = new Float64Array(across.length * down.length).fill(NaN);
  const differences = new Float64Array(down.length + 1);
  let cheapest = Infinity;
  for (let xi = 0; xi < across.length; xi++) {
    for (const { from, to, change } of events[xi]!) {
      differences[from]! += change;
      differences[to]! -= change;
    }
    const x = across[xi]!;
    let covered = 0;
    for (let yi = 0; yi < down.length; yi++) {
      covered += differences[yi]!;
      if (covered > 0) continue;
      const y = down[yi]!;
      let cost = 0;
      for (const { own, content } of pairs) {
        let left = x + own[0], top = y + own[1], right = x + own[2], bottom = y + own[3];
        if (content !== undefined) {
          left = Math.min(content[0], left); top = Math.min(content[1], top);
          right = Math.max(content[2], right); bottom = Math.max(content[3], bottom);
        }
        cost += Math.max((right - left + room.pad[0]) / room.size[0], (bottom - top + room.pad[1]) / room.size[1]);
      }
      costs[xi * down.length + yi] = cost;
      cheapest = Math.min(cheapest, cost);
    }
  }
  // Least cost, then nearest among the equally cheap, then the smaller y and x.
  // Each threshold uses the global minimum; a streaming pairwise tie would
  // forget an earlier candidate when a later minimum narrows the tied set.
  let nearest = Infinity;
  for (let xi = 0; xi < across.length; xi++) for (let yi = 0; yi < down.length; yi++) {
    const index = xi * down.length + yi;
    const away = costs[index]! <= cheapest + EPSILON ? metric(across[xi]!, down[yi]!, target, scale) : NaN;
    costs[index] = away;
    nearest = Number.isNaN(away) ? nearest : Math.min(nearest, away);
  }
  const tie = tieIn(scale);
  for (let yi = 0; yi < down.length; yi++) for (let xi = 0; xi < across.length; xi++) {
    if (costs[xi * down.length + yi]! <= nearest + tie) return [across[xi]!, down[yi]!];
  }
  return null;
}

/** The first coordinate at least value, or strictly greater when afterEqual. */
function insertionIndex(values: readonly number[], value: number, afterEqual: boolean): number {
  let low = 0, high = values.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2), at = values[middle]!;
    if (at < value || (afterEqual && at === value)) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The free anchor nearest `target` among those that grow the union least,
 * measured as the scale the union, padded, needs to fit the room.
 *
 * The anchors that keep the union within a scale `s` are a box, since the
 * union's width is at most `s` times the room's exactly when the occupant's
 * right edge is within that of the union's left and its left edge within that
 * of the union's right, and the same down the page; the box grows with `s`, so
 * the least `s` whose box holds a free anchor is found by halving, and the
 * anchor is then the free one in that box nearest the target; or, for an
 * occupant wanted nowhere in particular (`anywhere`), the one in that box
 * where the frames it is drawn at stay most compact (`compactest`).
 * Time: O(H L B log B + C) for H halvings over B boxes and L edge lines;
 * C is compactest's grid cost when anywhere is supplied, zero otherwise.
 * Space: O(B) plus compactest's grid when anywhere is supplied.
 */
function fitted(
  target: Point,
  boxes: readonly Edges[],
  scale: Point,
  room: Room,
  union: Edges,
  envelope: Edges,
  anywhere: { readonly extents: ReadonlyMap<number, Edges>; readonly contents: ReadonlyMap<number, Edges> } | null,
): Point {
  const within = (grown: number): Edges => {
    const width = grown * room.size[0] - room.pad[0];
    const height = grown * room.size[1] - room.pad[1];
    return [union[2] - envelope[0] - width, union[3] - envelope[1] - height, union[0] - envelope[2] + width, union[1] - envelope[3] + height];
  };
  const chosen = (box: Edges): Point | null =>
    anywhere === null
      ? nearestFree(target, boxes, scale, box)
      : compactest(target, boxes, scale, box, anywhere.extents, anywhere.contents, room);
  let low = Math.max(overflow(union, room), overflow(envelope, room));
  const kept = chosen(within(low));
  if (kept !== null) return kept;
  // Clear of every obstacle: right of them all, level with the target.
  let rightmost = target[0];
  for (const box of boxes) rightmost = Math.max(rightmost, box[2]);
  const clear: Point = [rightmost, target[1]];
  let high = overflow(
    [
      Math.min(union[0], clear[0] + envelope[0]),
      Math.min(union[1], clear[1] + envelope[1]),
      Math.max(union[2], clear[0] + envelope[2]),
      Math.max(union[3], clear[1] + envelope[3]),
    ],
    room,
  );
  while (high - low > EPSILON * Math.max(1, high)) {
    const middle = (low + high) / 2;
    if (nearestFree(target, boxes, scale, within(middle)) === null) low = middle;
    else high = middle;
  }
  return chosen(within(high)) ?? clear;
}

/**
 * Place every occupant in turn at the free anchor nearest its target; with a
 * `room`, nearest among the anchors that grow the scale the union of every
 * placed occupant needs to fit the room least, and for an occupant whose
 * target names no other occupant, where the frames it is drawn at stay most
 * compact among those anchors.
 *
 * An occupant is placed against every occupant placed before it, at every
 * frame the two are drawn at, with the extent each has at that frame: a form
 * that has shrunk leaves room a later one may take, and a form that will grow
 * is kept clear of what is already there at the frames it grows at.
 *
 * The occupants are read one at a time, after every one before them is
 * placed, and `anchors` is filled as they are, so an occupant whose shape
 * depends on where earlier ones went can be made when it is reached.
 * Time: O(Σ_i (F_i log F_i + Σ_{j<i}(R_i + R_j) + N_i^2 + H_i L_i B_i log B_i + C_i)),
 * with F_i frames, R_i runs of unchanged extents, N_i distinct obstacle boxes,
 * B_i kept boxes, L_i edge lines and
 * H_i search passes for occupant i. C_i is compactest's grid cost, or zero
 * without a room or for a named target. Space: O(U + Σ R_i + max_i(F_i + N_i + X_i Y_i)),
 * with U distinct frame keys and X_i Y_i grid points, zero when no grid is searched.
 */
export function place(
  occupants: Iterable<Occupant>,
  gap: number,
  scale: Point,
  anchors: Map<string, Point> = new Map(),
  room: Room | null = null,
): Map<string, Point> {
  if (anchors.size > 0) throw new RangeError("place fills the anchors it is handed, so they have to start empty");
  const placed: { anchor: Point; runs: readonly ExtentRun[] }[] = [];
  const indices = new Map<number, number>();
  let union: Edges | null = null;
  // What the occupants placed so far draw at each frame, together.
  const contents = new Map<number, Edges>();
  for (const occupant of occupants) {
    if (anchors.has(occupant.key)) throw new RangeError(`${occupant.key} is placed twice`);
    let envelope: Edges | null = null;
    for (const extent of occupant.extents.values()) {
      if (!extent.every(Number.isFinite)) throw new RangeError(`${occupant.key} has an extent that is not finite`);
      envelope = envelope === null
        ? extent
        : [Math.min(envelope[0], extent[0]), Math.min(envelope[1], extent[1]), Math.max(envelope[2], extent[2]), Math.max(envelope[3], extent[3])];
    }
    if (envelope === null) throw new RangeError(`${occupant.key} is drawn at no frame`);
    const { of, at } = occupant.target;
    let target = at;
    if (of !== null) {
      const from = anchors.get(of);
      if (from === undefined) throw new RangeError(`${occupant.key} is wanted beside ${of}, which is not placed before it`);
      target = [from[0] + at[0], from[1] + at[1]];
    }
    const runs = extentRuns(occupant.extents, indices);
    const boxes = obstacles(runs, placed, gap);
    const anchor = room === null || union === null
      ? nearestFree(target, boxes, scale) as Point
      : fitted(target, boxes, scale, room, union, envelope, of === null ? { extents: occupant.extents, contents } : null);
    anchors.set(occupant.key, anchor);
    placed.push({ anchor, runs });
    for (const [frame, extent] of occupant.extents) {
      const drawn: Edges = [anchor[0] + extent[0], anchor[1] + extent[1], anchor[0] + extent[2], anchor[1] + extent[3]];
      const content = contents.get(frame);
      contents.set(frame, content === undefined ? drawn : joined(content, drawn));
    }
    const drawn: Edges = [anchor[0] + envelope[0], anchor[1] + envelope[1], anchor[0] + envelope[2], anchor[1] + envelope[3]];
    union = union === null
      ? drawn
      : [Math.min(union[0], drawn[0]), Math.min(union[1], drawn[1]), Math.max(union[2], drawn[2]), Math.max(union[3], drawn[3])];
  }
  return anchors;
}
