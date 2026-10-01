/**
 * Purpose: put every form of a run where it stays for as long as it is drawn,
 *   beside what it came out of, with each box drawn round what it holds, and
 *   say how big a stage that needed.
 * Assumes: a frame's nodes each name the cell they belong to, through `cell`
 *   or `slot`; a node with no parent
 *   is its form's root; a node that survives from one frame to the next keeps
 *   its key, which `rekey` in src/graph-frames.ts gives before this runs; the
 *   boxes are drawn round what they hold once the run is scaled, padded by
 *   `boxRound` in stage units [source: src/graph-frames.ts
 *   `reductionGraphFrames`, which rekeys before `stage` and hands its frames to
 *   `fitRegions` in src/frames.ts after].
 *   Binding reservations lay out the union of both shapes, including nodes
 *   removed by an empty segment [source 2026-09-29T05:22:31+10:00:
 *   src/stage.ts:reserveBindings uses layout on both child-path domains].
 *   Receding a node or edge retains its original palette for a firing flash;
 *   staging changes its resting colour, not its geometry
 *   [source 2026-09-29T18:41:54+10:00: `faded` and `receded`].
 * Guarantees: a form is placed once, for its whole life, and never moves
 *   afterwards: what moves between two frames is what its own drawing does,
 *   and each form's drawing holds the nodes the step did not rewrite where
 *   they were (`stillDrawings`), so a form whose term a step leaves as it was,
 *   and that no binding lands in, is drawn where it was [tested 2026-09-27T20:34:00+10:00:
 *   test/untouched-forms.test.ts over the 8 catalog examples and the 16
 *   recorded programs]. No two forms, and no form and a box it is not in,
 *   come within FORM_GAP of each other at any frame, since each is placed
 *   clear of everything placed before it at every frame both are drawn at
 *   (`place` in src/placement.ts) [tested 2026-09-27T20:34:00+10:00:
 *   test/disjoint-frames.test.ts, every settled frame of the same runs]. A new
 *   form is placed nearest where its content stood the frame before (the
 *   subterm it was carried from, by `stepCarries`), a rule box nearest the
 *   call it fires for, a head a trace or a join makes nearest the form of its
 *   slot. The whole run is drawn at one scale, the largest at which the union
 *   of every frame fits the stage above the belt, magnified as `magnified`
 *   says when that falls below minScale, and every box keeps at least the pad
 *   it is drawn with round what it holds at that scale. Every frame comes back
 *   new; nothing here writes into what it was given. `packing` reports what
 *   the placement held: at every turn each form, rule box and hyperpose it
 *   drew, never a box holding others, with the pad its space's box keeps round
 *   it, the boxes of that turn's spaces together, and the union the stage is
 *   fitted to, all in the units forms are placed in. For every catalog example
 *   and recorded program the union is at least the lower bound those units
 *   set on any stage that holds them [tested 2026-09-27T21:20:20+10:00:
 *   test/packing.test.ts against test/fixtures/packing-bound.json].
 * Fails when: a node has neither cell nor slot (`cellOf` throws TypeError),
 *   a frame draws a cell no region of the run holds, or the boxes'
 *   pads alone leave no room on the stage at any scale; both are refused
 *   [source: src/stage.ts `stage`, its two RangeErrors].
 * Decides: a form is anchored at its root as it stood on the frame it first
 *   appears, because a term grows out of its root; the forms of a space's first
 *   frame are placed round its middle, the call being reduced first, and a
 *   form with no origin where the frames it is drawn at stay most compact; a
 *   rule box is placed once per set of calls it fires for, so a recursion that
 *   fires one call again keeps one box and different calls get their own; the
 *   scale the pads are counted at is settled once another pass could gain less
 *   than a stage unit across a space and the rule box in it.
 * [source: Diehl and Goerg, "Graphs, They Are Changing", GD 2002, foresighted
 *  layout: what is drawn never moves, and what never coexists shares room;
 *  https://doi.org/10.1007/3-540-36151-0_3]
 * [source: van Deursen, Klint and Tip, "Origin Tracking", JSC 15, 1993: a
 *  contractum's subterms relate to the redex subterms they come from, which
 *  `stepCarries` answers; https://doi.org/10.1016/s0747-7171(06)80004-0]
 */

import { byCodePoint } from "tsmetta";
import { slotOf } from "./cells.js";
import { CANVAS_BG, lerpColor } from "./color.js";
import {
  FORM_GAP,
  MAX_ZOOM,
  REGION_LABEL,
  REGION_PAD,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  Region,
  isStore,
  magnified,
} from "./field.js";
import type { Frame, FrameEdge, FrameNode, Region as DrawnRegion } from "./frames.js";
import { NODE_H, layout, nodeWidth } from "./layout.js";
import { Graph, drawnAt } from "./model.js";
import { place, type Edges, type Occupant, type Point, type Room, type Target } from "./placement.js";
import type { ReductionFrame } from "./reduce-model.js";
import { activeSlots, bindingGroups, boundPath, cellsOf, compareCells, fanFrames, gapsIn, programRegions, rewrittenRedexes, stepCarries } from "./regions.js";

/**
 * How far a static atom is faded. The banner this borrows from calls the same
 * thing `dim`: the field covers the canvas evenly and recedes, rather than being
 * cut away, so what matters is not buried under the graph.
 */
export const STATIC_DIM = 0.26;
/**
 * And how far a call still waiting its turn is faded. It brightens as its turn
 * approaches, so a program reads as something about to happen rather than a row
 * of equal things.
 */
export const PENDING_DIM = 0.72;
export const PENDING_STEP = 0.12;
/**
 * A call is a call, whether it is reducing now or waiting its turn: they are all
 * drawn the same size, and which one is live is said by its brightness. Drawing
 * a waiting call at 0.78 and growing it to 1.0 when its turn came resized it by
 * 28%, which is big enough to notice and small enough to read as a wobble
 * rather than as an event.
 *
 * The atomspace IS smaller, because it is not a call. Only somewhat: scaling a
 * form scales the gaps between its nodes too, so shrinking it hard turns
 * readable structure into a smear, and at 0.45 two labels sat six pixels apart
 * and read as one word. It is the FADE that says it is context.
 */
export const CALL_SCALE = 1;
export const STATIC_SCALE = 0.62;

/**
 * Which form of a space's first frame is placed first, and so nearest its
 * middle: the call being reduced, then a call whose turn is coming, the sooner
 * the more, then a stored atom. Only forms that appear on the same frame are
 * ordered by this; a form appearing later is placed after everything before it.
 */
export const ACTIVE_PULL = 1;
export const PENDING_PULL = 0.45;
export const PENDING_PULL_STEP = 0.08;
export const STATIC_PULL = 0.12;

/** Every slot that is a CALL somewhere in the run. */
export function firingSlots(frames: readonly ReductionFrame[]): Set<string> {
  const fires = new Set<string>();
  for (const semantic of frames) {
    for (const [slot] of semantic.turns) fires.add(slot);
    for (const slot of activeSlots(semantic)) fires.add(slot);
  }
  return fires;
}

/**
 * How big each form is drawn.
 *
 * A call is a call. Which one is reducing is said by its brightness, not by its
 * size, so nothing resizes when the turn passes from one call to the next. What
 * is smaller is the atomspace, because it is not a call at all.
 */
export function frameScales(
  semantic: ReductionFrame,
  fires: ReadonlySet<string>,
): Map<string, number> {
  const scales = new Map<string, number>();
  for (const slot of semantic.slots ?? []) {
    const own = slotOf(slot);
    scales.set(own, fires.has(own) ? CALL_SCALE : STATIC_SCALE);
  }
  return scales;
}

/** How hard a slot's form claims the middle on one frame. */
function pullAt(semantic: ReductionFrame, fires: ReadonlySet<string>, cell: string): number {
  const slot = slotOf(cell);
  if (activeSlots(semantic).has(slot)) return ACTIVE_PULL;
  if (!fires.has(slot)) return STATIC_PULL;
  const turn = new Map(semantic.turns).get(slot) ?? 1;
  return Math.max(STATIC_PULL, PENDING_PULL - PENDING_PULL_STEP * Math.max(0, turn - 1));
}

/**
 * The frames grouped by which CALL they are about.
 *
 * A call is the unit the export camera frames: each turn is framed on
 * everything its call draws, so the camera makes room for a call's rule boxes
 * and branches before they open, holds still while the call reduces rather
 * than breathing out and in round each, and takes up the next call afresh.
 *
 * The beat where a call comes off the line into the belt has no active call of
 * its own. It belongs to the call that just finished, not to a group of its
 * own, or every call would end on a frame framed differently from the one
 * before it.
 *
 * A call that FANS OUT is grouped apart from the same call before it fanned,
 * because those are two different pictures: one term, then a branch per way it
 * ran.
 */
export function segments(frames: readonly ReductionFrame[]): number[][] {
  const shows = fanFrames(frames);
  const found: number[][] = [];
  let previous: string | null = null;
  frames.forEach((semantic, index) => {
    const active = [...activeSlots(semantic)].sort();
    const fanned = shows.has(index);
    const last = found[found.length - 1];
    if (active.length === 0 && last !== undefined) {
      last.push(index);
      return;
    }
    const shape = JSON.stringify([active, fanned]);
    if (previous === null || shape !== previous) {
      found.push([index]);
      previous = shape;
    } else {
      (found[found.length - 1] as number[]).push(index);
    }
  });
  return found;
}

/** One node's drawn box, at the size it is drawn. */
export function extentOf(
  node: FrameNode,
): readonly [number, number, number, number] {
  const half = (NODE_H * (node.scale ?? 1)) / 2;
  return [node.x - node.width / 2, node.x + node.width / 2, node.y - half, node.y + half];
}

/** Which form one node belongs to. */
export function cellOf(node: FrameNode): string {
  const cell = node.cell ?? node.slot;
  if (cell === undefined) throw new TypeError(`node ${node.key} has no cell or slot`);
  return cell;
}

/** The median: the middle, or the mean of the two middles. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] as number;
  return ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/** Two rectangles' union, or the second when there is no first. */
function joined(left: Edges | null, right: Edges): Edges {
  if (left === null) return right;
  return [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
}

/** A rectangle moved by a point. */
function moved(edges: Edges, by: Point): Edges {
  return [edges[0] + by[0], edges[1] + by[1], edges[2] + by[0], edges[3] + by[1]];
}

/**
 * How far a box's outline stands off what it holds, in the units forms are
 * placed in: REGION_PAD at each side and REGION_LABEL more above, over the
 * scale the run is drawn at, since the boxes are drawn padded in stage units
 * once the run is scaled (`fitRegions` in src/frames.ts pads with `boxRound`).
 */
interface Padding {
  readonly side: number;
  readonly label: number;
}

/** A box that draws no outline of its own, as a stage wrapping a lone box does. */
const UNPADDED: Padding = { side: 0, label: 0 };

/** The box drawn round these edges at a padding, as `boxRound` draws it once scaled. */
function padded(edges: Edges, padding: Padding): Edges {
  return [edges[0] - padding.side, edges[1] - padding.side - padding.label, edges[2] + padding.side, edges[3] + padding.side];
}

/** Where each node of each form stands, in that form's own coordinates: cell, frame, node key. */
type Drawings = Map<string, Map<number, Map<string, Point>>>;

/**
 * Every form drawn in its own coordinates, holding still what the rewrite did
 * not move.
 *
 * Every frame is laid out on its own, and a tidy layout centres a node over its
 * children, so rewriting one subtree moves its ancestors and everything under
 * them with it; and a frame lays its heads out side by side, so a form moves
 * when one before it grows. Each form is therefore put back where the context
 * of the step's rewrite stood: the nodes that stayed in it and lay outside
 * every redex the step rewrote in it, by the MEDIAN of their moves, so a form
 * where half the context was re-laid follows the half that stayed. A form the
 * step rewrote at its root has no context, and keeps its root where its root
 * was, because the contractum takes the redex's place [source: van Deursen,
 * Klint and Tip, origin tracking]: holding the promoted body still instead
 * walked factorial's call a row down at every level, 502 units tall over its
 * run where the view is 372 [measured 2026-09-27T18:32:04+10:00:
 * ai-tmp/probes/units.mjs].
 * Only a node that was in the same cell the last time the cell was drawn
 * counts as staying: a rule body promoted into its caller keeps its
 * identities, and counted by key alone its old place in the rule box pulled
 * the caller onto it. A form's first frame puts its root at the origin, which
 * is where the form is anchored.
 * Time: O(N log N) over the run's N nodes. Space: O(N).
 */
export function stillDrawings(frames: readonly Frame[], semanticFrames: readonly ReductionFrame[] = []): Drawings {
  const drawings: Drawings = new Map();
  const last = new Map<string, {
    readonly frame: number;
    readonly at: Map<string, Point>;
    readonly paths: Map<string, readonly number[]>;
    readonly root: Point;
  }>();
  frames.forEach((frame, index) => {
    // Where the step into this frame rewrote, by cell.
    const rewritten = new Map<string, (readonly number[])[]>();
    const semantic = semanticFrames[index];
    if (semantic !== undefined) {
      const heads = cellsOf(semantic);
      const offset = semantic.focus === null ? 0 : semantic.focus[0];
      for (const [head, path] of rewrittenRedexes(semanticFrames[index - 1], semantic)) {
        const cell = heads[offset + head];
        if (cell !== undefined) rewritten.set(cell, [...(rewritten.get(cell) ?? []), path]);
      }
    }
    const cells = new Map<string, FrameNode[]>();
    for (const node of frame.nodes) {
      const cell = cellOf(node);
      const held = cells.get(cell);
      if (held === undefined) cells.set(cell, [node]);
      else held.push(node);
    }
    for (const [cell, nodes] of cells) {
      const root = nodes.find((node) => (node.parent ?? null) === null) ?? (nodes[0] as FrameNode);
      const before = last.get(cell);
      let shift: Point = [root.x, root.y];
      if (before !== undefined) {
        const redexes = before.frame === index - 1 ? (rewritten.get(cell) ?? []) : [];
        const inside = (path: readonly number[] | undefined): boolean =>
          path !== undefined &&
          redexes.some((redex) => redex.length <= path.length && redex.every((step, depth) => path[depth] === step));
        const xs: number[] = [];
        const ys: number[] = [];
        for (const node of nodes) {
          const was = before.at.get(node.key);
          if (was === undefined || inside(before.paths.get(node.key))) continue;
          xs.push(node.x - was[0]);
          ys.push(node.y - was[1]);
        }
        shift = xs.length > 0 ? [median(xs), median(ys)] : [root.x - before.root[0], root.y - before.root[1]];
      }
      const at = new Map<string, Point>(nodes.map((node) => [node.key, [node.x - shift[0], node.y - shift[1]]]));
      let track = drawings.get(cell);
      if (track === undefined) {
        track = new Map();
        drawings.set(cell, track);
      }
      track.set(index, at);
      last.set(cell, {
        frame: index,
        at,
        paths: new Map(nodes.map((node) => [node.key, node.at ?? []])),
        root: at.get(root.key) as Point,
      });
    }
  });
  return drawings;
}

/**
 * Reserve the bound layout while values travel: on the frame before a binding
 * lands, both shapes reserve their union of child positions and widths. A
 * vanished (:seg $rest) still needs room while the other holes fill. Copying
 * only the bound positions left that gap in the old layout under its neighbor.
 * The union is layout data; it neither pairs identities nor changes the terms.
 * The two shapes meet in the bound one's paths: the frame before is written
 * with its gaps (`boundPath`), so a sibling written after a gap in the middle
 * of an expression stands where its value will, not where the run's middle
 * sibling will; united by the written path, the second hole of
 * `($_0 (:seg $_1) $_0)` was laid where the `v` of `(l e v e l)` goes, and
 * the run landed over it [measured 2026-10-01T01:09:03+10:00:
 * ai-tmp/ai-probe-frames.mjs on the tour's frames 30 and 31].
 * Space: O(N+P), N nodes in the two shapes, P child-path entries. Building the
 * union costs O(P + N log N), followed by the existing tidy-tree layout.
 */
function reserveBindings(frames: readonly Frame[], semanticFrames: readonly ReductionFrame[], drawings: Drawings): void {
  for (let index = 0; index + 1 < frames.length; index += 1) {
    const groups = bindingGroups(semanticFrames[index] as ReductionFrame);
    const targets = new Set(groups.map(group => group.into));
    if (targets.size === 0) continue;
    if ((semanticFrames[index + 1] as ReductionFrame).kind !== "bind") continue;
    const cells = new Map<string, [FrameNode[], FrameNode[]]>();
    for (const side of [0, 1] as const) for (const node of frames[index + side]!.nodes) {
      const cell = cellOf(node);
      if (!targets.has(cell)) continue;
      const pair = cells.get(cell) ?? [[], []];
      pair[side].push(node);
      cells.set(cell, pair);
    }
    for (const [cell, pair] of cells) {
      const gaps = gapsIn(groups, cell);
      const placeOf = (node: FrameNode, side: 0 | 1): readonly number[] => side === 1 ? node.at ?? [] : boundPath(node.at ?? [], gaps);
      const graph = new Graph();
      const widths = new Map<string, number>();
      for (const side of [0, 1] as const) for (const node of pair[side]) {
        const path = placeOf(node, side);
        const id = JSON.stringify(path);
        if (!graph.nodes.has(id)) graph.add("", { id }).at = path;
        widths.set(id, Math.max(widths.get(id) ?? 0, node.width));
      }
      const children = new Map<string, { id: string; index: number }[]>();
      for (const node of graph.nodes.values()) {
        if (node.at.length === 0) continue;
        const parent = JSON.stringify(node.at.slice(0, -1));
        const list = children.get(parent) ?? [];
        list.push({ id: node.id, index: node.at.at(-1)! });
        children.set(parent, list);
      }
      for (const [parent, nodes] of children) for (const node of nodes.sort((a, b) => a.index - b.index)) {
        if (!graph.connect(parent, node.id)) throw new Error(`binding layout lost parent ${parent} of ${node.id}`);
      }
      layout(graph, { scaleOf: node => widths.get(node.id)! / nodeWidth(node) });
      const root = graph.nodes.get("[]")!;
      const nativeRoot = pair[1].find(node => (node.at?.length ?? 0) === 0)!;
      const anchor = drawings.get(cell)!.get(index + 1)!.get(nativeRoot.key)!;
      // A gap that took a run stands at the middle of the run's reserved room,
      // with what is written under it, since the run lands on the gap's centre:
      // left at the run's first place, the copy of `e v e` landed half a run to
      // the left, its first `e` over the `l` before the gap [measured
      // 2026-10-01T01:12:31+10:00: the tour's graph drawing 902].
      const centring = new Map<string, number>();
      for (const [expression, gap] of gaps) {
        if (gap.run === 0) continue;
        const parent = JSON.parse(expression) as number[];
        const xs = Array.from({ length: gap.run }, (_, sibling) => graph.nodes.get(JSON.stringify([...parent, gap.index - gap.shift + sibling]))?.x);
        const first = xs[0];
        if (first === undefined || xs.some((x) => x === undefined)) continue;
        centring.set(JSON.stringify([...parent, gap.index]), (Math.min(...(xs as number[])) + Math.max(...(xs as number[]))) / 2 - first);
      }
      const shiftOf = (node: FrameNode): number => {
        const at = node.at ?? [];
        for (let depth = at.length; depth > 0; depth--) {
          const shift = centring.get(JSON.stringify(at.slice(0, depth)));
          if (shift !== undefined) return shift;
        }
        return 0;
      };
      for (const side of [0, 1] as const) for (const node of pair[side]) {
        const placed = graph.nodes.get(JSON.stringify(placeOf(node, side)))!;
        const shift = side === 0 ? shiftOf(node) : 0;
        drawings.get(cell)!.get(index + side)!.set(node.key,
          [placed.x + shift - root.x + anchor[0], placed.y - root.y + anchor[1]]);
      }
    }
  }
}

/** Each form's extent at each frame it is drawn at, in its own coordinates: cell, frame. */
function extentsOf(frames: readonly Frame[], drawings: Drawings): Map<string, Map<number, Edges>> {
  const extents = new Map<string, Map<number, Edges>>();
  frames.forEach((frame, index) => {
    for (const node of frame.nodes) {
      const cell = cellOf(node);
      const at = drawings.get(cell)?.get(index)?.get(node.key) as Point;
      const half = (NODE_H * (node.scale ?? 1)) / 2;
      const edges: Edges = [at[0] - node.width / 2, at[1] - half, at[0] + node.width / 2, at[1] + half];
      let track = extents.get(cell);
      if (track === undefined) {
        track = new Map();
        extents.set(cell, track);
      }
      track.set(index, joined(track.get(index) ?? null, edges));
    }
  });
  return extents;
}

/** What one unit placed in a space holds, and how it is drawn. */
interface Unit {
  readonly key: string;
  readonly kind: "form" | "rule" | "panes";
  /** The region the unit's box is drawn as, for a rule or a hyperpose. */
  readonly region: Region | null;
  /** Each cell the unit holds, and the frames it holds it at. */
  readonly holds: Map<string, number[]>;
  readonly birth: number;
  readonly pull: number;
  readonly area: number;
  /** For a rule, the call each cell it holds fires for, at the cell's first frame in it. */
  readonly calls: Map<string, string>;
}

/** A unit's extents once it is laid out, and each held cell's anchor inside it. */
interface Laid {
  readonly extents: Map<number, Edges>;
  readonly inner: Map<string, Point>;
  /** For a hyperpose, each held cell's pane, inside the unit. */
  readonly panes: Map<string, Edges>;
}

/** Everything placed in one space, in the space's coordinates. */
interface Placed {
  readonly units: Unit[];
  readonly anchors: Map<string, Point>;
  readonly laid: Map<string, Laid>;
  /** The space's own box at each frame it holds anything, drawn round all of it. */
  readonly box: Map<number, Edges>;
  /** Which unit holds each cell at each frame: cell, frame, unit key. */
  readonly holder: Map<string, Map<number, string>>;
}

/** How the run's frames and regions are read while placing. */
interface Reading {
  readonly frames: readonly Frame[];
  readonly semanticFrames: readonly ReductionFrame[];
  readonly drawings: Drawings;
  readonly extents: Map<string, Map<number, Edges>>;
  readonly places: readonly Map<string, string>[];
  readonly fires: ReadonlySet<string>;
  readonly scale: Point;
  /** The stage above the belt, which a space's forms are fitted into less the space's own box. */
  readonly size: Point;
  /** How far a box stands off what it holds, at the scale this placement is made for. */
  readonly padding: Padding;
}

/** A cell's root node at a frame, as its position in the cell's own coordinates. */
function rootAt(reading: Reading, cell: string, frame: number): Point | null {
  const nodes = (reading.frames[frame] as Frame).nodes;
  const root = nodes.find((node) => cellOf(node) === cell && (node.parent ?? null) === null);
  if (root === undefined) return null;
  return reading.drawings.get(cell)?.get(frame)?.get(root.key) ?? null;
}

/** The node drawing a path of a cell at a frame, as its position in the cell's own coordinates. */
function pathAt(reading: Reading, cell: string, frame: number, path: readonly number[]): Point | null {
  const places = new Map<string, FrameNode>();
  for (const node of (reading.frames[frame] as Frame).nodes) {
    if (cellOf(node) === cell) places.set((node.at ?? []).join(","), node);
  }
  const node = drawnAt(places, path);
  if (node === undefined) return null;
  return reading.drawings.get(cell)?.get(frame)?.get(node.key) ?? null;
}

/**
 * The units one space holds: each of its own cells, each rule box once per set
 * of calls it fires for, and each hyperpose.
 *
 * A rule region is drawn while an equation is being applied, and the frames it
 * is drawn at fall into firings, runs of consecutive frames. The firings that
 * serve the same calls are one unit, so a recursion that fires one call again
 * keeps one box, which is the side chosen once per call [journal 2026-09-03,
 * ninth thread; 2026-09-06, which firing a rule box is], and a firing that
 * serves other calls is placed beside those.
 */
function unitsOf(space: Region, reading: Reading): Unit[] {
  const { semanticFrames, extents, places, fires } = reading;
  const units: Unit[] = [];
  const presence = (region: string): Map<string, number[]> => {
    const held = new Map<string, number[]>();
    places.forEach((mapping, index) => {
      for (const [cell, key] of mapping) {
        if (key !== region || !(extents.get(cell)?.has(index) ?? false)) continue;
        const frames = held.get(cell);
        if (frames === undefined) held.set(cell, [index]);
        else frames.push(index);
      }
    });
    return held;
  };
  const area = (cell: string, at: readonly number[]): number => {
    let largest = 0;
    for (const index of at) {
      const edges = extents.get(cell)?.get(index) as Edges;
      largest = Math.max(largest, (edges[2] - edges[0]) * (edges[3] - edges[1]));
    }
    return largest;
  };
  for (const [cell, at] of presence(space.key)) {
    const birth = at[0] as number;
    units.push({
      key: `form ${cell}`,
      kind: "form",
      region: null,
      holds: new Map([[cell, at]]),
      birth,
      pull: pullAt(semanticFrames[birth] as ReductionFrame, fires, cell),
      area: area(cell, at),
      calls: new Map(),
    });
  }
  for (const region of space.children) {
    const held = presence(region.key);
    if (held.size === 0) continue;
    if (region.split) {
      const birth = Math.min(...[...held.values()].map((at) => at[0] as number));
      units.push({
        key: `panes ${region.key}`,
        kind: "panes",
        region,
        holds: held,
        birth,
        pull: ACTIVE_PULL,
        area: Math.max(...[...held].map(([cell, at]) => area(cell, at))),
        calls: new Map(),
      });
      continue;
    }
    // The call each instance fires for, frame by frame, from the frame's matches.
    const callAt = new Map<string, Map<number, string>>();
    semanticFrames.forEach((semantic, index) => {
      const cells = cellsOf(semantic);
      const [offset, count] = semantic.focus ?? [0, cells.length];
      const first = offset + count - semantic.matches.length;
      semantic.matches.forEach((match, position) => {
        const instance = cells[first + position];
        const call = cells[offset + match.call];
        if (instance === undefined || call === undefined) return;
        const calls = callAt.get(instance) ?? new Map<number, string>();
        calls.set(index, call);
        callAt.set(instance, calls);
      });
    });
    const drawnAtFrame = new Set<number>();
    for (const at of held.values()) for (const index of at) drawnAtFrame.add(index);
    const runs: number[][] = [];
    for (const index of [...drawnAtFrame].sort((left, right) => left - right)) {
      const run = runs[runs.length - 1];
      if (run !== undefined && run[run.length - 1] === index - 1) run.push(index);
      else runs.push([index]);
    }
    const grouped = new Map<string, { frames: Set<number>; calls: Map<string, string> }>();
    for (const run of runs) {
      const calls = new Map<string, string>();
      for (const [cell, at] of held) {
        let call: string | undefined;
        for (const index of at) {
          if (!run.includes(index)) continue;
          call = callAt.get(cell)?.get(index) ?? call ?? slotOf(cell);
          if (!calls.has(cell)) calls.set(cell, call as string);
        }
      }
      const name = [...new Set(calls.values())].sort(compareCells).join(" ");
      const group = grouped.get(name) ?? { frames: new Set<number>(), calls: new Map<string, string>() };
      for (const index of run) group.frames.add(index);
      for (const [cell, call] of calls) if (!group.calls.has(cell)) group.calls.set(cell, call);
      grouped.set(name, group);
    }
    for (const [name, group] of grouped) {
      const holds = new Map<string, number[]>();
      for (const [cell, at] of held) {
        const mine = at.filter((index) => group.frames.has(index));
        if (mine.length > 0) holds.set(cell, mine);
      }
      units.push({
        key: `rule ${region.key} ${name}`,
        kind: "rule",
        region,
        holds,
        birth: Math.min(...group.frames),
        pull: ACTIVE_PULL,
        area: Math.max(...[...holds].map(([cell, at]) => area(cell, at))),
        calls: group.calls,
      });
    }
  }
  const rank = { form: 0, rule: 1, panes: 2 } as const;
  return units.sort((left, right) =>
    left.birth - right.birth ||
    right.pull - left.pull ||
    right.area - left.area ||
    rank[left.kind] - rank[right.kind] ||
    (left.kind === "form" && right.kind === "form"
      ? compareCells([...left.holds.keys()][0] as string, [...right.holds.keys()][0] as string)
      : byCodePoint(left.key, right.key)),
  );
}

/**
 * Place everything one space holds, each unit in turn, in the space's own
 * coordinates, and draw the space's box round it at every frame.
 *
 * Each unit is wanted somewhere relative to one unit before it (`whence`), and
 * the units are placed family by family: a unit, then everything wanted beside
 * it, depth first, so a call's rule box and the branches it splits into claim
 * the room beside it before a form with nothing to do with it does. Placed in
 * order of appearance instead, collapse's waiting `(collapse (upto 1 4))` took
 * the room beside `(upto 1 4)` and pushed its rule boxes a box's width away,
 * 18.2% of the view from their calls against 2.2% family by family [measured
 * 2026-09-27T18:38:45+10:00: ai-tmp/probes/measure.mjs]. A unit is made when it is
 * reached, once everything before it is placed, so a rule box can lay its
 * instances out as the calls they fire for are laid out.
 */
function placeSpace(space: Region, reading: Reading): Placed {
  const { extents, semanticFrames } = reading;
  const units = unitsOf(space, reading);
  const holder = new Map<string, Map<number, string>>();
  for (const unit of units) {
    for (const [cell, at] of unit.holds) {
      const frames = holder.get(cell) ?? new Map<number, string>();
      for (const index of at) frames.set(index, unit.key);
      holder.set(cell, frames);
    }
  }
  const anchors = new Map<string, Point>();
  const laid = new Map<string, Laid>();
  /** Where a cell's own origin stands, as a unit placed already and a point from its anchor. */
  const locate = (cell: string, frame: number): { unit: string; at: Point } | null => {
    const unit = holder.get(cell)?.get(frame);
    if (unit === undefined || !anchors.has(unit)) return null;
    return { unit, at: laid.get(unit)?.inner.get(cell) ?? [0, 0] };
  };
  /** Where a cell's root stands at a frame, in the space's coordinates, once its unit is placed. */
  const rootInSpace = (cell: string, frame: number): Point | null => {
    const found = locate(cell, frame);
    const root = rootAt(reading, cell, frame);
    if (found === null || root === null) return null;
    const anchor = anchors.get(found.unit) as Point;
    return [anchor[0] + found.at[0] + root[0], anchor[1] + found.at[1] + root[1]];
  };
  const origin: Target = { of: null, at: [0, 0] };

  /**
   * Where a unit is wanted, decided before anything is placed: at a node of a
   * cell of the frame it names, the root when no path is named, less where the
   * unit's own node lands when one is named. A new form is wanted where the
   * subterm it was carried out of stood (`stepCarries`), else at the root of
   * the form of its slot, as the heads a trace or a join makes beside their
   * call are; a rule box at the root of the call it fires for; a hyperpose at
   * the root of the call that fanned. A unit wanted nowhere is a root of the
   * placement, wanted at the space's middle.
   */
  interface Whence {
    readonly cell: string;
    readonly frame: number;
    readonly from: readonly number[] | null;
    readonly lands: { readonly cell: string; readonly frame: number; readonly path: readonly number[] } | null;
  }
  const whence = new Map<string, Whence>();
  const parent = new Map<string, string>();
  const holds = (cell: string, frame: number): string | undefined => holder.get(cell)?.get(frame);
  for (const unit of units) {
    let found: Whence | null = null;
    const [firstCell, firstAt] = [...unit.holds].sort(([leftCell, left], [rightCell, right]) =>
      (left[0] as number) - (right[0] as number) || compareCells(leftCell, rightCell))[0] as [string, number[]];
    const first = firstAt[0] as number;
    if (unit.kind === "rule") {
      const call = unit.calls.get(firstCell);
      if (call !== undefined && holds(call, first) !== undefined && rootAt(reading, call, first) !== null) {
        found = { cell: call, frame: first, from: null, lands: null };
      }
    } else if (unit.birth > 0) {
      const before = unit.birth - 1;
      if (unit.kind === "form") {
        const carries = stepCarries(semanticFrames[before] as ReductionFrame, semanticFrames[unit.birth] as ReductionFrame)
          .filter(([, , to]) => to === firstCell)
          .sort((left, right) => left[3].length - right[3].length || left[1].length - right[1].length);
        for (const [fromCell, from, , to] of carries) {
          if (holds(fromCell, before) === undefined) continue;
          if (pathAt(reading, fromCell, before, from) === null || pathAt(reading, firstCell, unit.birth, to) === null) continue;
          found = { cell: fromCell, frame: before, from, lands: { cell: firstCell, frame: unit.birth, path: to } };
          break;
        }
      }
      if (found === null) {
        const slot = slotOf(firstCell);
        const kin = cellsOf(semanticFrames[before] as ReductionFrame)
          .filter((other) => slotOf(other) === slot && holds(other, before) !== undefined && rootAt(reading, other, before) !== null)
          .sort((left, right) => Number(right === slot) - Number(left === slot) || compareCells(left, right));
        if (kin[0] !== undefined) found = { cell: kin[0], frame: before, from: null, lands: null };
      }
    }
    if (found === null) continue;
    const over = holds(found.cell, found.frame) as string;
    if (over === unit.key) continue;
    whence.set(unit.key, found);
    parent.set(unit.key, over);
  }
  // Family by family, depth first, in the order `unitsOf` sorted them.
  const children = new Map<string, Unit[]>();
  for (const unit of units) {
    const over = parent.get(unit.key);
    if (over === undefined) continue;
    children.set(over, [...(children.get(over) ?? []), unit]);
  }
  const ordered: Unit[] = [];
  const visited = new Set<string>();
  const visit = (unit: Unit): void => {
    if (visited.has(unit.key)) return;
    visited.add(unit.key);
    ordered.push(unit);
    for (const child of children.get(unit.key) ?? []) visit(child);
  };
  for (const unit of units) if (!parent.has(unit.key)) visit(unit);
  for (const unit of units) visit(unit);

  /** Where a unit is wanted, once the unit it is wanted beside is placed. */
  const targetOf = (unit: Unit): Target => {
    const wanted = whence.get(unit.key);
    if (wanted === undefined) return origin;
    const found = locate(wanted.cell, wanted.frame);
    const stood = wanted.from === null ? rootAt(reading, wanted.cell, wanted.frame) : pathAt(reading, wanted.cell, wanted.frame, wanted.from);
    const lands = wanted.lands === null ? [0, 0] : pathAt(reading, wanted.lands.cell, wanted.lands.frame, wanted.lands.path);
    if (found === null || stood === null || lands === null) {
      throw new RangeError(`${unit.key} is wanted beside ${wanted.cell}, which is not placed before it`);
    }
    return { of: found.unit, at: [found.at[0] + stood[0] - lands[0], found.at[1] + stood[1] - lands[1]] };
  };

  /** A rule box: its instances laid out as their calls are, and the box beside the first call. */
  const ruleOccupant = (unit: Unit): Occupant => {
    const members = [...unit.holds].sort(([leftCell, left], [rightCell, right]) =>
      (left[0] as number) - (right[0] as number) || compareCells(leftCell, rightCell));
    const callRoots = new Map<string, Point>();
    for (const [cell, at] of members) {
      const call = unit.calls.get(cell);
      const root = call === undefined ? null : rootInSpace(call, at[0] as number);
      if (root !== null) callRoots.set(cell, root);
    }
    const first = members[0] as [string, number[]];
    const firstRoot = callRoots.get(first[0]) ?? null;
    const inner = place(
      members.map(([cell, at]): Occupant => {
        const own = callRoots.get(cell);
        const at0: Point = own === undefined || firstRoot === null ? [0, 0] : [own[0] - firstRoot[0], own[1] - firstRoot[1]];
        const mine = new Map<number, Edges>();
        for (const index of at) mine.set(index, extents.get(cell)?.get(index) as Edges);
        return { key: cell, extents: mine, target: { of: null, at: at0 } };
      }),
      FORM_GAP,
      reading.scale,
    );
    const boxes = new Map<number, Edges | null>();
    for (const [cell, at] of members) {
      const anchor = inner.get(cell) as Point;
      for (const index of at) {
        boxes.set(index, joined(boxes.get(index) ?? null, moved(extents.get(cell)?.get(index) as Edges, anchor)));
      }
    }
    const drawn = new Map<number, Edges>();
    for (const [index, edges] of boxes) drawn.set(index, padded(edges as Edges, reading.padding));
    laid.set(unit.key, { extents: drawn, inner, panes: new Map() });
    return { key: unit.key, extents: drawn, target: targetOf(unit) };
  };

  /**
   * A hyperpose: its branches in a grid of equal panes, as many columns as
   * fill the grid closest to the stage's shape, each branch centred in its pane.
   */
  const panesOccupant = (unit: Unit): Occupant => {
    const { side, label } = reading.padding;
    const members = [...unit.holds.keys()].sort(compareCells);
    let width = 0;
    let height = 0;
    const envelope = new Map<string, Edges>();
    for (const cell of members) {
      let whole: Edges | null = null;
      for (const index of unit.holds.get(cell) as number[]) whole = joined(whole, extents.get(cell)?.get(index) as Edges);
      envelope.set(cell, whole as Edges);
      width = Math.max(width, (whole as Edges)[2] - (whole as Edges)[0]);
      height = Math.max(height, (whole as Edges)[3] - (whole as Edges)[1]);
    }
    const pane = padded([0, 0, width, height], reading.padding);
    const paneWidth = pane[2] - pane[0];
    const paneHeight = pane[3] - pane[1];
    const want = reading.scale[0] / reading.scale[1];
    let columns = 1;
    let best: [number, number] | null = null;
    for (let candidate = 1; candidate <= members.length; candidate += 1) {
      const rows = Math.ceil(members.length / candidate);
      const rank: [number, number] = [
        candidate * rows - members.length,
        Math.abs(Math.log((candidate * paneWidth + (candidate - 1) * FORM_GAP) / (rows * paneHeight + (rows - 1) * FORM_GAP) / want)),
      ];
      if (best === null || rank[0] < best[0] || (rank[0] === best[0] && rank[1] < best[1])) {
        best = rank;
        columns = candidate;
      }
    }
    const inner = new Map<string, Point>();
    const panes = new Map<string, Edges>();
    members.forEach((cell, index) => {
      const left = (index % columns) * (paneWidth + FORM_GAP);
      const top = Math.floor(index / columns) * (paneHeight + FORM_GAP);
      const own = envelope.get(cell) as Edges;
      panes.set(cell, [left, top, left + paneWidth, top + paneHeight]);
      inner.set(cell, [
        left + paneWidth / 2 - (own[0] + own[2]) / 2,
        top + side + label + (paneHeight - 2 * side - label) / 2 - (own[1] + own[3]) / 2,
      ]);
    });
    const drawn = new Map<number, Edges>();
    for (const cell of members) {
      for (const index of unit.holds.get(cell) as number[]) drawn.set(index, joined(drawn.get(index) ?? null, panes.get(cell) as Edges));
    }
    laid.set(unit.key, { extents: drawn, inner, panes });
    return { key: unit.key, extents: drawn, target: targetOf(unit) };
  };

  const occupants = function* (): Generator<Occupant> {
    for (const unit of ordered) {
      if (unit.kind === "rule") {
        yield ruleOccupant(unit);
        continue;
      }
      if (unit.kind === "panes") {
        yield panesOccupant(unit);
        continue;
      }
      const [cell, at] = [...unit.holds][0] as [string, number[]];
      const mine = new Map<number, Edges>();
      for (const index of at) mine.set(index, extents.get(cell)?.get(index) as Edges);
      laid.set(unit.key, { extents: mine, inner: new Map([[cell, [0, 0]]]), panes: new Map() });
      yield { key: unit.key, extents: mine, target: targetOf(unit) };
    }
  };
  const own = isStore(space.style) ? reading.padding : UNPADDED;
  const room: Room = { size: reading.size, pad: [2 * own.side, 2 * own.side + own.label] };
  place(occupants(), FORM_GAP, reading.scale, anchors, room);

  const held = new Map<number, Edges | null>();
  for (const unit of units) {
    const anchor = anchors.get(unit.key) as Point;
    for (const [index, edges] of (laid.get(unit.key) as Laid).extents) held.set(index, joined(held.get(index) ?? null, moved(edges, anchor)));
  }
  const box = new Map<number, Edges>();
  for (const [index, edges] of held) box.set(index, padded(edges as Edges, own));
  return { units, anchors, laid, box, holder };
}

/**
 * One node sunk toward the canvas, so it recedes rather than vanishing.
 *
 * The fade is folded into the node's OWN colours rather than carried as a
 * separate opacity, because every placement either renderer builds already reads
 * these, and a fade that only one of them applied would put a dim atomspace in
 * the browser and a bright one in the GIF. The border's own opacity is scaled
 * too, or a receded node keeps a full-strength outline.
 */
function faded(node: FrameNode, strength: number): FrameNode {
  return {
    ...node,
    unfaded: { fill: node.fill, border: node.border, textColor: node.textColor, borderOpacity: node.borderOpacity },
    fill: lerpColor(CANVAS_BG, node.fill, strength),
    border: lerpColor(CANVAS_BG, node.border, strength),
    textColor: lerpColor(CANVAS_BG, node.textColor, strength),
    borderOpacity: node.borderOpacity * strength,
  };
}

/** Everything that is not the call being reduced, sunk toward the canvas. */
export function receded(
  frames: readonly Frame[],
  semanticFrames: readonly ReductionFrame[],
  fires: ReadonlySet<string>,
): Frame[] {
  return frames.map((frame, index) => {
    const semantic = semanticFrames[index] as ReductionFrame;
    const turns = new Map(semantic.turns);
    const strengths = new Map<string, number>();
    for (const node of frame.nodes) {
      const slot = node.slot ?? "";
      if (!fires.has(slot)) {
        strengths.set(slot, STATIC_DIM);
      } else if ((turns.get(slot) ?? 0) > 0) {
        strengths.set(
          slot,
          Math.max(STATIC_DIM, PENDING_DIM - PENDING_STEP * ((turns.get(slot) as number) - 1)),
        );
      }
    }
    const nodes = frame.nodes.map((node) => {
      const strength = strengths.get(node.slot ?? "");
      return strength === undefined ? node : faded(node, strength);
    });
    // An edge recedes with the nodes it joins, or a faded atom keeps bright
    // wires and reads as something half drawn rather than something behind.
    const byKey = new Map(nodes.map((node) => [node.key, node]));
    const edges: FrameEdge[] = frame.edges.map((edge) => {
      const parent = byKey.get(edge.a);
      const strength =
        parent === undefined ? undefined : strengths.get(parent.slot ?? "");
      if (strength === undefined) return edge;
      return {
        ...edge,
        unfaded: { colorA: edge.colorA, colorB: edge.colorB },
        colorA: lerpColor(CANVAS_BG, edge.colorA, strength),
        colorB: lerpColor(CANVAS_BG, edge.colorB, strength),
      };
    });
    return { ...frame, nodes, edges };
  });
}

/** How a run is staged. */
export interface StageOptions {
  readonly bottomInset?: number;
  readonly minScale?: number;
  readonly maxGrowth?: number;
}

/** A whole run, arranged. */
export interface StagedRun {
  readonly frames: Frame[];
  /** Per frame, which box each cell is drawn in. */
  readonly holders: Map<string, string>[];
  /** The stage the arrangement needed, which is the nominal one unless it had
   *  to be magnified to keep a node readable. */
  readonly stage: readonly [number, number];
  /** What the placement had to hold at each turn and the union it came to. */
  readonly packing: Packing;
}

/** One unit a turn draws: a form, a rule box or a hyperpose, never a box holding others. */
export interface PackedUnit {
  /** Where it stands, in the placement's units and the union's coordinates. */
  readonly edges: Edges;
  /** What its space's box adds round everything the space holds, across and down. */
  readonly pad: Point;
}

/** What one turn draws, and the boxes of its spaces together, which is what it alone needs. */
export interface PackedTurn {
  readonly units: readonly PackedUnit[];
  readonly extent: Edges | null;
}

/**
 * A run's placement as a packing: every turn's units, pairwise at least `gap`
 * apart and each inside its space's box, and the union over the run the
 * stage is fitted to, all in the units forms are placed in; `room` is the
 * stage above the belt the union is fitted into.
 */
export interface Packing {
  readonly union: Edges | null;
  readonly room: Point;
  readonly gap: number;
  readonly turns: readonly PackedTurn[];
}

/**
 * Put every form where it stays for as long as it is drawn.
 *
 * A program's data and definitions are the space its calls run in. Nothing
 * rewrites them, so they must not move while a call reduces; nor must a call
 * that is waiting, nor an answer that has come in. A form therefore gets one
 * place for its life, chosen when it first appears, clear of everything else
 * for as long as both are drawn, and nearest what it came out of. A space and
 * a rule box are drawn round what they hold at each frame, and the spaces are
 * placed on the stage by the same rule.
 *
 * The whole run is read at once, because where a form may go depends on what
 * every other form will do while it is drawn.
 * Time: O(N log N) for the drawings over the run's N nodes, plus placing U
 * units at O(F_u U + B_u^2 + L_u B_u log B_u) each (src/placement.ts `place`).
 */
export function stage(
  frames: readonly Frame[],
  semanticFrames: readonly ReductionFrame[],
  options: StageOptions = {},
): StagedRun {
  if (frames.length !== semanticFrames.length) {
    throw new RangeError(
      `stage was given ${frames.length} frames and ${semanticFrames.length} of what they mean`,
    );
  }
  const available = Math.max(120, STAGE_HEIGHT - (options.bottomInset ?? 0));
  if (!frames.some((frame) => frame.nodes.length > 0)) {
    return {
      frames: frames.map((frame) => ({ ...frame })),
      holders: frames.map(() => new Map<string, string>()),
      stage: [STAGE_WIDTH, STAGE_HEIGHT],
      packing: { union: null, room: [STAGE_WIDTH, available], gap: FORM_GAP, turns: frames.map(() => ({ units: [], extent: null })) },
    };
  }
  const drawings = stillDrawings(frames, semanticFrames);
  reserveBindings(frames, semanticFrames, drawings);
  const ownership = programRegions(semanticFrames);
  frames.forEach((frame, index) => {
    const mapping = ownership.places[index] as Map<string, string>;
    for (const node of frame.nodes) {
      if (!mapping.has(cellOf(node))) {
        throw new RangeError(`frame ${index} draws ${cellOf(node)}, which no region of the run holds`);
      }
    }
  });
  const extents = extentsOf(frames, drawings);
  const fires = firingSlots(semanticFrames);
  // A box whose space is not known stands on the stage: drawn as a space
  // holding it alone, so it is placed and drawn like any other.
  const tops = ownership.regions.map((region) =>
    isStore(region.style) ? region : new Region(`stage ${region.key}`, "", "stage", false, [region]));
  /** Everything placed with the boxes padded for one scale, and the scale that comes to. */
  const layOut = (padFor: number) => {
    const reading: Reading = {
      frames,
      semanticFrames,
      drawings,
      extents,
      places: ownership.places,
      fires,
      // Distances count as fractions of the room they are drawn in, so a form
      // wanted somewhere is moved no further up or down than the stage's shape
      // makes as far as sideways.
      scale: [STAGE_WIDTH, available],
      size: [STAGE_WIDTH, available],
      padding: { side: REGION_PAD / padFor, label: REGION_LABEL / padFor },
    };
    const spaces = tops.map((space) => ({ space, placed: placeSpace(space, reading) }));
    const topAnchors = place(
      spaces
        .filter(({ placed }) => placed.box.size > 0)
        .sort((left, right) =>
          Math.min(...left.placed.box.keys()) - Math.min(...right.placed.box.keys()) ||
          byCodePoint(left.space.key, right.space.key))
        .map(({ space, placed }): Occupant => ({ key: space.key, extents: placed.box, target: { of: null, at: [0, 0] } })),
      FORM_GAP,
      reading.scale,
      new Map(),
      { size: reading.size, pad: [0, 0] },
    );
    let union: Edges | null = null;
    for (const { space, placed } of spaces) {
      const anchor = topAnchors.get(space.key);
      if (anchor === undefined) continue;
      for (const edges of placed.box.values()) union = joined(union, moved(edges, anchor));
    }
    const whole = union as Edges;
    const zoom = Math.min(
      MAX_ZOOM,
      STAGE_WIDTH / Math.max(1e-6, whole[2] - whole[0]),
      available / Math.max(1e-6, whole[3] - whole[1]),
    );
    const growth = magnified(new Map([["run", zoom]]), options.minScale, options.maxGrowth);
    return { padFor, spaces, topAnchors, whole, growth, scale: zoom * growth };
  };
  // A layout padded for scale t and drawn at scale s keeps every box clear of
  // what stands beside it when s >= t, since each pad it kept, REGION_PAD / t,
  // is then drawn at least REGION_PAD wide. Pads counted at scale 1 drew every
  // run above scale 1 smaller than it fitted: an-equation-firing kept a union
  // 234 units tall at scale 1.59 where its frames draw at most 191 [measured
  // 2026-09-27T19:20:21+10:00: ai-tmp/probes/units-prog.mjs]. So each pass pads
  // for the scale the pass before came to. From 1 the scale grows while a pass
  // reaches at least what it was padded for, and the last such pass is drawn;
  // a pass that falls short of 1 needs larger pads, and the search goes down,
  // twice as far in the exponent each time, until one does not. It stops once
  // another pass could gain less than a stage unit across the deepest pair of
  // boxes, a space and a rule box in it, top and bottom.
  const chain = 2 * (2 * REGION_PAD + REGION_LABEL);
  let padFor = 1;
  let reach = 1;
  let chosen: ReturnType<typeof layOut> | null = null;
  for (;;) {
    const layout = layOut(padFor);
    if (layout.scale >= padFor) {
      chosen = layout;
      if ((layout.scale / padFor - 1) * chain < 1) break;
      padFor = layout.scale;
    } else if (chosen !== null) {
      break;
    } else {
      reach *= 2;
      padFor *= (layout.scale / padFor) ** reach;
      if (!(padFor > 0)) throw new RangeError("the boxes' pads alone do not fit the stage at any scale");
    }
  }
  const { spaces, topAnchors, whole, growth, scale } = chosen;
  const padding: Padding = { side: REGION_PAD / chosen.padFor, label: REGION_LABEL / chosen.padFor };
  const centre: Point = [(whole[0] + whole[2]) / 2, (whole[1] + whole[3]) / 2];
  const toStage = (x: number, y: number): Point => [
    (STAGE_WIDTH * growth) / 2 + scale * (x - centre[0]),
    (available * growth) / 2 + scale * (y - centre[1]),
  ];
  const drawnBox = (key: string, edges: Edges, label: string, style: string): DrawnRegion => {
    const [left, top] = toStage(edges[0], edges[1]);
    const [right, bottom] = toStage(edges[2], edges[3]);
    return { key, x: left, y: top, width: right - left, height: bottom - top, label, style };
  };

  const placedFrames: Frame[] = [];
  const holders: Map<string, string>[] = [];
  const turns: PackedTurn[] = [];
  frames.forEach((frame, index) => {
    const origins = new Map<string, Point>();
    const regions: DrawnRegion[] = [];
    const holding = new Map<string, string>();
    const units: PackedUnit[] = [];
    let extent: Edges | null = null;
    for (const { space, placed } of spaces) {
      const anchor = topAnchors.get(space.key);
      const box = placed.box.get(index);
      if (anchor === undefined || box === undefined) continue;
      const drawsOwn = isStore(space.style);
      const own = drawsOwn ? padding : UNPADDED;
      const pad: Point = [2 * own.side, 2 * own.side + own.label];
      extent = joined(extent, moved(box, anchor));
      if (drawsOwn) regions.push(drawnBox(space.key, moved(box, anchor), space.label, space.style));
      for (const unit of placed.units) {
        const laid = placed.laid.get(unit.key) as Laid;
        const drawn = laid.extents.get(index);
        if (drawn === undefined) continue;
        const at = placed.anchors.get(unit.key) as Point;
        const base: Point = [anchor[0] + at[0], anchor[1] + at[1]];
        units.push({ edges: moved(drawn, base), pad });
        const present = [...unit.holds].filter(([, frames]) => frames.includes(index)).map(([cell]) => cell);
        for (const cell of present) {
          const inner = laid.inner.get(cell) ?? [0, 0];
          origins.set(cell, [base[0] + inner[0], base[1] + inner[1]]);
        }
        const region = unit.region;
        if (unit.kind === "rule" && region !== null) {
          regions.push(drawnBox(region.key, moved(drawn, base), region.label, region.style));
          for (const cell of present) holding.set(cell, region.key);
        } else if (unit.kind === "panes" && region !== null) {
          // A hyperpose is drawn as its panes, and only once it has two.
          if (present.length < 2) continue;
          [...present].sort(byCodePoint).forEach((cell, at) => {
            const key = `${region.key}/${cell}`;
            regions.push(drawnBox(key, moved(laid.panes.get(cell) as Edges, base), `${region.label} ${at + 1}`, region.style));
            holding.set(cell, key);
          });
        } else if (drawsOwn) {
          for (const cell of present) holding.set(cell, space.key);
        }
      }
    }
    const nodes = frame.nodes.map((node) => {
      const cell = cellOf(node);
      const origin = origins.get(cell) as Point;
      const at = drawings.get(cell)?.get(index)?.get(node.key) as Point;
      const [x, y] = toStage(origin[0] + at[0], origin[1] + at[1]);
      return { ...node, x, y, width: node.width * scale, scale: (node.scale ?? 1) * scale };
    });
    placedFrames.push({ ...frame, nodes, regions });
    holders.push(holding);
    turns.push({ units, extent });
  });
  return {
    frames: receded(placedFrames, semanticFrames, fires),
    holders,
    stage: [STAGE_WIDTH * growth, STAGE_HEIGHT * growth],
    packing: { union: whole, room: [STAGE_WIDTH, available], gap: FORM_GAP, turns },
  };
}
