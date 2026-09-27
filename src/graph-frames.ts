/**
 * Purpose: build a whole run's graph frames from what its reduction meant --
 *   the nodes, the boxes, the belt, the camera, the identities two frames are
 *   paired under, and where each bound value travels.
 * Assumes: `semanticFrames` are the frames `reduction` inferred, in order, and
 *   each states the slots of its own heads [tested 2026-09-27T12:01:45+10:00:
 *   test/program.test.ts "each frame names one slot per head and focuses
 *   inside its own calls"].
 *   A substitution record carries the key of the node its value left, which is
 *   the key the frames were reconciled under [source 2026-09-27T12:13:31+10:00:
 *   src/graph-frames.ts `routeFrames`, which makes each frame's records from
 *   its nodes once they are rekeyed].
 * Guarantees: `reductionGraphFrames` answers frames it built itself and writes
 *   into nothing it was given, so the same run may be drawn twice. Every pass
 *   below it takes frames from that build and writes into them.
 *   `propagationTrails` links a value the last rewrite carried on to the
 *   binding that takes it only when both claims it names hold, so a hop is
 *   never drawn between two values that merely spell the same, and it writes
 *   into nothing it is given [tested 2026-09-27T12:26:52+10:00: test/payload.test.ts
 *   "nothing it was given is written into", "adding trails leaves every other
 *   field of every record alone", and the propagation trails of
 *   test/fixtures/payload-expected.json, a value carried through two rewrites
 *   among them].
 *   Matched rule bodies retain identity at the recorded redex [tested
 *   2026-09-26T23:16:32+10:00: test/rewrite-containment.test.ts].
 *   Every subterm a step carries between cells keeps its identity, and one
 *   that arrives whole moves as one block, in this lane and the block lane
 *   [tested 2026-09-27T06:16:06+10:00: test/rigid-subtrees.test.ts]. A settled
 *   box is exactly its forms' final extent and the boxes inside it, padded by
 *   `boxRound`, never the room the packer allocated; every frame carries
 *   `wholeCamera`, one camera that frames every frame of the run whole, above
 *   the belt's band as the grown stage measures it [tested
 *   2026-09-27T04:04:47+10:00: test/space-boxes.test.ts, every settled frame
 *   of the 8 catalog examples and the 16 recorded programs].
 *   No form or box of a laid-out frame lands on another it does not hold: a
 *   form held still by `anchored` gives way, by the least distance, to keep
 *   FORM_GAP clear of every other at its level of the containment tree, and
 *   nothing is pushed further out of the room holding it than it already was.
 *   [tested 2026-09-27T01:51:21+10:00: test/disjoint-frames.test.ts, every
 *   settled frame of the 8 catalog examples and the 16 recorded programs]
 * Fails when: an edge names a node its own frame does not draw, which is
 *   refused rather than left dangling. A key holding a `>` is read correctly,
 *   because an edge's two ends are read off the edge rather than out of its
 *   key; see `treeOf` [tested 2026-09-27T12:01:45+10:00:
 *   test/graph-frames.test.ts "an edge naming a node its frame does not draw
 *   stops the rekeying" and "a form whose slot names a term with a > is still
 *   one tree"].
 * Decides: `FOCUS_BELOW`, the size at which framing the whole drawing stops
 *   being worth doing, and `ROW_HALF`, the half-height a form is measured by.
 * [tested 2026-09-26T23:16:32+10:00: test/graph-frames.test.ts]
 */

import { Expression, type Atom } from "tsmetta";
import { numbering, pair, transplant, type Tree } from "./align.js";
import { canonicalAtom } from "./canonical.js";
import { text } from "./engine.js";
import { ACTIVE_WEIGHT, CAMERA_RELEASE, FORM_GAP, MAX_ZOOM, STAGE_WIDTH, boxRound, released } from "./field.js";
import { fitRegions, type Containment, type Frame, type FrameEdge, type FrameNode, type Region, type Viewport } from "./frames.js";
import { traceFrame, type TraceFrame, type TraceNode } from "./graph.js";
import type { AtomPath, ReductionFrame } from "./reduce-model.js";
import { bindingGroups, cellsOf, firings, instancesOf, programRegions, stepCarries } from "./regions.js";
import { cellOf, extentOf, firingSlots, frameScales, stage } from "./stage.js";
import {
  geometryRecords,
  type RouteRecord,
  type SubstitutionMotion,
  type TrailHop,
} from "./substitution.js";
import { TRAY_MARGIN, magnifiedTray, trayView, type Tray, type TrayItem } from "./tray.js";
import { spacePlacement, type SpacePositions } from "./space-placement.js";
import { separateNested, type Edges, type Move, type Piece } from "./nested.js";
import { graphBindingDrawing } from "./binding-drawing.js";

/** Every readonly modifier dropped, one level deep. */
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** One node while the passes below are still writing into it. */
type WorkNode = Mutable<TraceNode>;

/** One belt item while the passes below are still writing into it. */
type WorkTrayItem = Mutable<TrayItem>;

/** One belt while the passes below are still writing into it. */
type WorkTray = Mutable<Omit<Tray, "items">> & { items: WorkTrayItem[] };

/**
 * One frame while the passes below are still writing into it.
 *
 * Every one of these is built here, by `traceFrame`, so a pass that writes into
 * one is writing into this module's own workings and never into a caller's
 * data. `reductionGraphFrames` is what promises that; the passes themselves
 * mutate, because half of them exist to correct a position another pass
 * decided.
 */
interface WorkFrame {
  nodes: WorkNode[];
  edges: Mutable<FrameEdge>[];
  viewport: Viewport;
  still?: Viewport;
  stage?: { width: number; height: number };
  regions?: readonly Region[];
  tray?: WorkTray;
  substitutions?: RouteRecord[];
  substitutionSources?: RouteRecord[];
  emerges?: Record<string, string>;
  containment?: Containment;
}

/**
 * One width per key for each run of frames that share a shape.
 *
 * A frame that differs from its neighbour only in a leaf's TEXT must not move
 * anything: the slot a value lands in is the size of that value before it
 * arrives, so the binding materializes in place instead of the graph settling
 * around it. Widths come from a fixed-width formula with a 24 pixel floor, so
 * `(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))` packs each `$a` two
 * pixels wider than the 3 that replaces it [source 2026-09-26T23:08:52+10:00:
 * src/layout.ts `nodeWidth`, 26 against 24], and without a reserved width the
 * equation's nodes would shift as the binding landed.
 *
 * A run is consecutive frames carrying the same keys, which is exactly when one
 * frame's nodes are the next frame's nodes; a frame whose shape differs from
 * both neighbours reserves nothing and is laid out as it measures.
 *
 * The width reserved is the width BEFORE the form's own scale, because
 * `traceFrame` multiplies a reserved width by that scale again. Reserving the
 * drawn width would apply the scale twice, while the label is drawn at the
 * scale once, so the text would hang past both ends of its own box
 * [tested 2026-09-26T23:16:32+10:00: test/graph-frames.test.ts "a reserved width
 *   is spent before the form's own scale, not after"].
 */
export function reservedWidths(
  frames: readonly Frame[],
): (ReadonlyMap<string, number> | null)[] {
  const runs: [Set<string>, number[]][] = [];
  frames.forEach((frame, index) => {
    const keys = new Set(frame.nodes.map((node) => node.key));
    const last = runs[runs.length - 1];
    if (last !== undefined && sameKeys(last[0], keys)) last[1].push(index);
    else runs.push([keys, [index]]);
  });
  const reservations: (ReadonlyMap<string, number> | null)[] = frames.map(() => null);
  for (const [, indexes] of runs) {
    if (indexes.length < 2) continue;
    const reserved = new Map<string, number>();
    for (const index of indexes) {
      for (const node of (frames[index] as Frame).nodes) {
        const unscaled = node.width / Math.max(1e-9, node.scale ?? 1);
        reserved.set(node.key, Math.max(reserved.get(node.key) ?? 0, unscaled));
      }
    }
    for (const index of indexes) reservations[index] = reserved;
  }
  return reservations;
}

function sameKeys(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  if (left.size !== right.size) return false;
  for (const key of left) if (!right.has(key)) return false;
  return true;
}

/**
 * One frame read as a tree of keys.
 *
 * Child ORDER is the edge order, which is the order the graph connected them, so
 * a subtree compares against another one argument by argument.
 *
 * Each edge's two ENDS are read off the edge rather than by splitting
 * `edge.key` at its first `>`, because a key can hold one: a stored form's slot
 * is named for the form, so `(= (fact $a) (if (> $a 0) ...))` puts a `>` inside
 * every key of that form and neither half of a split would name a node. The
 * frame states both ends, and a composed key is an identity rather than a pair
 * [tested 2026-09-26T23:16:32+10:00: test/graph-frames.test.ts
 *   "a form whose slot names a term with a > is still one tree"].
 */
export function treeOf(frame: Frame): Tree {
  const marks = new Map<string, readonly [string, string]>();
  for (const node of frame.nodes) marks.set(node.key, [node.text, node.role]);
  const children = new Map<string, string[]>();
  for (const key of marks.keys()) children.set(key, []);
  for (const edge of frame.edges) {
    const held = children.get(edge.a);
    if (held !== undefined && marks.has(edge.b)) held.push(edge.b);
  }
  const claimed = new Set<string>();
  for (const group of children.values()) for (const child of group) claimed.add(child);
  const roots = frame.nodes
    .filter((node) => !claimed.has(node.key))
    .map((node) => node.key);
  return { marks, children, roots };
}

/** The key of the node standing at one position of one cell, or null. */
export function atPosition(
  frame: TraceFrame,
  cell: string,
  path: readonly number[],
): string | null {
  const wanted = path.join(",");
  for (const node of frame.nodes) {
    if (cellOf(node) === cell && node.at.join(",") === wanted) return node.key;
  }
  return null;
}

/**
 * Pair what the RUN says a step carried, and what it left where it stood.
 *
 * Read off the run rather than off the two pictures, in three passes.
 *
 * What the step carried: a body promoted out of the form it stood in, every
 * subterm a rewrite moved (`moves`: a value an equation writes into its body,
 * the value and body a `let*` hands to the `let` it expands into), and a rule
 * body replacing the call it matched, which crosses from the rule's cell into
 * the call's. Imposed over whatever `pair` guessed for the same nodes, and
 * innermost first so that where two carries claim one node the enclosing one
 * decides: a rule body entering its call brings its values with it, and they
 * are then not carried from the call's arguments. A subtree that arrives as
 * it stood keeps every key under it; one that changed on the way keeps its
 * own, and its contents follow their own carries. An expression's head has no
 * node of its own, because the frame draws it as its expression's label, so a
 * carried head is carried by that node: `($y V)` is a node labelled `$y`
 * holding `V`, and when a `let*` hands `$y` to its `let` that node becomes the
 * `$y` standing alone while `V` leaves it.
 *
 * The form a step rewrote in place, when nothing claimed it, is the form that
 * replaced it if both are expressions: a `let*` becomes the `let` it expands
 * into. A form that became a leaf is a value the engine computed, and it grows
 * out of the form rather than being it [reported 2026-09-06, `(* 1 1)`].
 *
 * Outside what the step rewrote a position is the same position, so a node no
 * pass claimed is the node that stood there, when both are leaves or both are
 * not: binding `$a` in `($a (upto ...))` turns a node with the head folded in
 * into a tuple of another arity, and `pair` then called the unchanged `upto`
 * beneath it new, which faded out and in again [reported 2026-09-27, collapse's
 * rule instance].
 *
 * Time: O(N + C log C + R*D), N nodes, C carries, R redexes, D path length.
 */
function carryOver(
  beforeFrame: WorkFrame,
  afterFrame: WorkFrame,
  before: Tree,
  after: Tree,
  was: ReductionFrame,
  now: ReductionFrame,
  found: Map<string, string>,
  emerged: Map<string, string>,
  numbers: readonly Map<string, number>[],
): void {
  const byPlace = (frame: WorkFrame): Map<string, Map<string, WorkNode>> => {
    const places = new Map<string, Map<string, WorkNode>>();
    for (const node of frame.nodes) {
      const cell = cellOf(node);
      const held = places.get(cell) ?? new Map<string, WorkNode>();
      held.set((node.at ?? []).join(","), node);
      places.set(cell, held);
    }
    return places;
  };
  const stoodAt = byPlace(beforeFrame);
  const standsAt = byPlace(afterFrame);
  /** The node drawing the atom at a path: its own, or its expression's when it is a head folded into that node's label. */
  const drawnAt = (places: Map<string, Map<string, WorkNode>>, cell: string, path: AtomPath): WorkNode | undefined => {
    const own = places.get(cell)?.get(path.join(","));
    if (own !== undefined || path.length === 0 || path[path.length - 1] !== 0) return own;
    return places.get(cell)?.get(path.slice(0, -1).join(","));
  };
  const cells = cellsOf(now);
  // A redex and a move name a head of the CALLS, and the calls are the focus of
  // the frame rather than the whole of it: a program frame holds its stored
  // equations first, so counting from zero landed on an atomspace form.
  const offset = now.focus === null ? 0 : now.focus[0];
  const carries = [...stepCarries(was, now)].sort((left, right) => right[3].length - left[3].length);
  const moved = new Map<string, string>();
  for (const [fromCell, from, toCell, to, whole] of carries) {
    const origin = drawnAt(stoodAt, fromCell, from)?.key;
    const target = drawnAt(standsAt, toCell, to)?.key;
    if (origin === undefined || target === undefined) continue;
    // Whole, everything inside comes along, unless an end is a head drawn in
    // its expression's label, where the node carried holds more than the head.
    const drawnWhole = whole && stoodAt.get(fromCell)?.get(from.join(",")) !== undefined && standsAt.get(toCell)?.get(to.join(",")) !== undefined;
    const claims = new Map<string, string>();
    if (drawnWhole || numbers[0]!.get(origin) === numbers[1]!.get(target)) transplant(before, after, origin, target, claims);
    else claims.set(target, origin);
    for (const [arriving, source] of claims) moved.set(arriving, source);
  }
  const movedFrom = new Set(moved.values());
  for (const [arriving, source] of [...found]) {
    if (movedFrom.has(source) && !moved.has(arriving)) found.delete(arriving);
  }
  for (const [arriving, source] of moved) {
    found.set(arriving, source);
    emerged.delete(arriving);
  }

  const claimed = new Set(found.values());
  const rewritten = new Map<string, AtomPath[]>();
  for (const [head, at] of now.redexes) {
    const cell = cells[offset + head];
    if (cell === undefined) continue;
    rewritten.set(cell, [...(rewritten.get(cell) ?? []), at]);
    const origin = stoodAt.get(cell)?.get(at.join(","));
    const target = standsAt.get(cell)?.get(at.join(","));
    if (origin === undefined || target === undefined || found.has(target.key) || claimed.has(origin.key)) continue;
    if (origin.leaf || target.leaf) continue;
    found.set(target.key, origin.key);
    claimed.add(origin.key);
    emerged.delete(target.key);
  }

  for (const node of afterFrame.nodes) {
    if (found.has(node.key)) continue;
    const cell = cellOf(node);
    const at = node.at ?? [];
    const inside = (rewritten.get(cell) ?? []).some(
      (path) => path.length <= at.length && path.every((step, depth) => at[depth] === step),
    );
    if (inside) continue;
    const origin = stoodAt.get(cell)?.get(at.join(","));
    if (origin === undefined || claimed.has(origin.key) || origin.leaf !== node.leaf) continue;
    found.set(node.key, origin.key);
    claimed.add(origin.key);
    emerged.delete(node.key);
  }
}

/**
 * Give every frame the keys of the frame before it, where a node survives.
 *
 * A key started as a node's PATH, so a step that lifts a subtree renamed every
 * node inside it: `(if True (* 3 ...) 1)` -> `(* 3 ...)` moved the branch from
 * h0.1 to h0, and the player, which pairs frames by key, then morphed `if` into
 * `*`, `True` into `3` and `*` into `fact`. The middle of that transition drew
 * `True` hanging off `*` and the 3 adrift, because the pairs were between nodes
 * with nothing to do with each other.
 *
 * Each frame is therefore aligned to the one before it and keeps ITS keys for
 * the nodes that survived, so a lifted subtree stays one subtree and the
 * discarded `if`, `True` and `1` leave together. A node with no predecessor
 * takes a key that is free, and every node states its parent, so nothing
 * downstream has to read a hierarchy out of the spelling.
 */
export function rekey(
  frames: readonly TraceFrame[],
  semanticFrames: readonly ReductionFrame[] = [],
): void {
  const working = frames as unknown as WorkFrame[];
  if (working.length === 0) return;
  // Which CELL each node belongs to, carried by key so it survives the renaming
  // this function does. The cell rather than the program slot: a call and the
  // equation drawn beside it share a slot and are two separate things in two
  // separate boxes, so pairing across them let the equation's body claim the
  // instance's keys and fly 21 nodes two thousand units out of the rule box into
  // the call's, dragging every edge between them across the picture
  // [reported 2026-09-03, ch05/06-specializecyclic.metta].
  let previousSlots = cellsByKey(working[0] as WorkFrame);
  let previous = treeOf(working[0] as WorkFrame);
  const emergences: Map<string, string>[] = [];
  let minted = 0;
  for (let index = 1; index < working.length; index += 1) {
    const frame = working[index] as WorkFrame;
    const current = treeOf(frame);
    // Numbered once for this pair of frames. Every root is tried against every
    // root, so building it inside that search paid for the whole tree once per
    // pair of roots.
    const numbers = numbering(previous, current);
    const currentSlots = cellsByKey(frame);
    const found = new Map<string, string>();
    const emerged = new Map<string, string>();
    // A root is spent once something has claimed it, by a match or by the
    // replacement fallback below. Without this, a frontier of several heads with
    // nothing in common let every new head claim the FIRST old one, so one tree
    // was collapsed into repeatedly and the rest were left with nowhere to go.
    const consumed = new Set<string>();
    for (const root of current.roots) {
      // Each candidate root is tried on its OWN maps and only a match is kept.
      // Sharing them let a candidate that did not align still record its whole
      // tree as merging into this root, and a later candidate that did align
      // then left those claims standing over nodes that had in fact survived.
      let replacement: [string, Map<string, string>, Map<string, string>] | null = null;
      for (const beforeRoot of previous.roots) {
        if (consumed.has(beforeRoot)) continue;
        // Two cells are independent. Pairing across them made a call's answer
        // `42` claim the key of the unrelated atom `(the-answer 42)`, so the
        // answer flew out of that atom and the atom faded in beside it as
        // something new.
        if (previousSlots.get(beforeRoot) !== currentSlots.get(root)) continue;
        const attemptFound = new Map<string, string>();
        const attemptEmerged = new Map<string, string>();
        pair(previous, current, beforeRoot, root, attemptFound, attemptEmerged, numbers);
        if (attemptFound.has(root)) {
          absorb(found, attemptFound);
          absorb(emerged, attemptEmerged);
          consumed.add(beforeRoot);
          replacement = null;
          break;
        }
        if (replacement === null) replacement = [beforeRoot, attemptFound, attemptEmerged];
      }
      if (replacement !== null) {
        // Nothing aligned, so this is one tree replaced by another. The first
        // candidate's reading is kept.
        consumed.add(replacement[0]);
        absorb(found, replacement[1]);
        absorb(emerged, replacement[2]);
      }
    }
    // What the run says the step CONSUMED cannot be what something arriving is,
    // and what it PRODUCED cannot be something that was already here. `pair`
    // cannot tell: `(* 1 1)` -> `1` looks like a contraction onto a surviving
    // child, so the result took one child's identity and the drawing slid that
    // child up into the answer's place instead of both children merging into it
    // [reported 2026-09-06, frames 297 to 304]. The redex says the whole form
    // was rewritten, so neither half of that pairing stands.
    const goneBefore = new Set(
      (working[index - 1] as WorkFrame).nodes
        .filter((node) => (node as { consumed?: boolean }).consumed === true)
        .map((node) => node.key),
    );
    const madeHere = new Set(
      frame.nodes
        .filter((node) => (node as { produced?: boolean }).produced === true)
        .map((node) => node.key),
    );
    if (goneBefore.size > 0 || madeHere.size > 0) {
      for (const [arriving, origin] of [...found]) {
        if (madeHere.has(arriving) && goneBefore.has(origin)) found.delete(arriving);
      }
    }
    const semantic = semanticFrames[index];
    const was = semanticFrames[index - 1];
    if (semantic !== undefined && was !== undefined) {
      carryOver(working[index - 1] as WorkFrame, frame, previous, current, was, semantic, found, emerged, numbers);
    }
    // Every key the frame before used is spoken for, not just the ones a node was
    // matched through. A key that meant `fact` a moment ago must not be handed to
    // a `*` that has just entered, or the player pairs the two and morphs one
    // into the other.
    const taken = new Set<string>(previous.marks.keys());
    for (const value of found.values()) taken.add(value);
    const assigned = new Map<string, string>();
    for (const node of frame.nodes) {
      const already = found.get(node.key);
      if (already !== undefined) {
        assigned.set(node.key, already);
        continue;
      }
      let fresh = node.key;
      while (taken.has(fresh)) {
        minted += 1;
        fresh = `new${minted}`;
      }
      taken.add(fresh);
      assigned.set(node.key, fresh);
    }
    for (const node of frame.nodes) {
      node.parent = node.parent == null ? null : (assigned.get(node.parent) ?? null);
      node.key = assigned.get(node.key) as string;
    }
    for (const edge of frame.edges) {
      // BOTH endpoints, not just the composed key. The renderer looks a placement
      // up by `a` and `b` and drops the edge when either misses, so rewriting the
      // key alone unhooked every edge whose endpoint had been renamed and left
      // the nodes floating unattached.
      const a = assigned.get(edge.a);
      const b = assigned.get(edge.b);
      if (a === undefined || b === undefined) {
        throw new Error(`edge ${edge.key} names a node its own frame does not draw`);
      }
      edge.a = a;
      edge.b = b;
      edge.key = `${a}>${b}`;
    }
    const emerging = new Map<string, string>();
    for (const [key, value] of emerged) {
      const renamed = assigned.get(key);
      if (renamed === undefined) {
        throw new Error(`${key} emerged from ${value} but is not a node of its frame`);
      }
      emerging.set(renamed, value);
    }
    emergences.push(emerging);
    previous = treeOf(frame);
    previousSlots = cellsByKey(frame);
  }
  // One map per TRANSITION, held by the frame it leaves: aligning frame i+1
  // against frame i is what discovers which of frame i's nodes are going. Keyed
  // by the ARRIVING node and valued by the node it is produced from, both read
  // while standing on the frame being left, which is the only frame that still
  // holds the departing node's position.
  emergences.forEach((emerging, index) => {
    (working[index] as WorkFrame).emerges = Object.fromEntries(emerging);
  });
  (working[working.length - 1] as WorkFrame).emerges = {};
}

/**
 * Grow each arriving equation instance out of the atom it is an instance OF,
 * and pulse that atom to say it fired.
 *
 * The equation is already on screen -- it is an atom of the program, drawn in
 * the box of the space it lives in -- and the instance beside the call is that
 * same atom being applied. Drawn as two independent things, the reader sees one
 * equation twice and a second copy fading in beside the first, with nothing
 * saying they are the same [reported 2026-09-06, `fact` at rule 4]. Named as a
 * birth rather than as one identity, because both are on screen at once and a
 * frame cannot hold one node twice: `emerges` opens the instance from a point
 * at the equation and carries it to its own place, which is what a shared
 * element transition does when the element it comes from stays where it is.
 *
 * The pulse is a beat on the equation's own nodes, peaking in the middle of the
 * step and gone by the end of it, so a settled drawing is untouched and the
 * only thing the firing does is happen.
 *
 * Runs after `rekey`, on final keys, because `emerges` is read by them. Nodes
 * are paired between the two by their path inside the term: the instance and
 * the equation are the same term, so the paths correspond exactly.
 */
function grownFromEquations(
  frames: readonly WorkFrame[],
  semanticFrames: readonly ReductionFrame[],
): void {
  const pathOf = (node: FrameNode): string => (node.at ?? []).join(".");
  for (let index = 1; index < frames.length; index += 1) {
    const semantic = semanticFrames[index];
    if (semantic === undefined) continue;
    const pairs = instancesOf(semantic);
    if (pairs.length === 0) continue;
    const frame = frames[index] as WorkFrame;
    const before = frames[index - 1] as WorkFrame;
    const standing = new Set(before.nodes.map((node) => node.key));
    const emerges = { ...(before.emerges ?? {}) };
    let grew = false;
    for (const [instance, stored] of pairs) {
      const arriving = frame.nodes.filter((node) => node.cell === instance);
      // Only an instance that is ARRIVING has anywhere to come from. One already
      // on screen is the same instance a step later, and it stays where it is.
      if (arriving.length === 0 || arriving.some((node) => standing.has(node.key))) continue;
      const equation = before.nodes.filter((node) => node.cell === stored);
      if (equation.length === 0) continue;
      const from = new Map(equation.map((node) => [pathOf(node), node.key] as const));
      for (const node of arriving) {
        const origin = from.get(pathOf(node));
        if (origin === undefined) continue;
        emerges[node.key] = origin;
        grew = true;
      }
      for (const node of frame.nodes) {
        if (node.cell === stored) node.firing = true;
      }
    }
    if (grew) before.emerges = emerges;
  }
}

function cellsByKey(frame: WorkFrame): Map<string, string> {
  const cells = new Map<string, string>();
  for (const node of frame.nodes) cells.set(node.key, cellOf(node));
  return cells;
}

function absorb(into: Map<string, string>, from: ReadonlyMap<string, string>): void {
  for (const [key, value] of from) into.set(key, value);
}

/**
 * Every name the program writes an EQUATION for.
 *
 * A function is a thing the program can DO, and that is what an equation says. A
 * type declaration is not one: `(: Atom Type)` says what `Atom` is, not that it
 * reduces, so a program that declares its types does not turn every type into a
 * function.
 *
 * Read from what is on screen rather than asked of the engine, and that is a
 * decision rather than an oversight. `is-function` is a TYPE predicate --
 * `(is-function (-> Number Number))` is True and `(is-function fact)` is False --
 * so it does not answer this. `(origin-of fact)` does, but only in a space that
 * has `lib_reflect` in it, and importing a library into the space being drawn
 * puts the library's own atoms on the canvas beside the program's. The equations
 * are drawn, so reading them costs nothing and claims nothing the drawing does
 * not already show.
 */
export function functionNames(semanticFrames: readonly ReductionFrame[]): Set<string> {
  const names = new Set<string>();
  for (const semantic of semanticFrames) {
    for (const atom of semantic.frontier) {
      if (!(atom instanceof Expression)) continue;
      const items = atom.items;
      if (items.length < 2 || text(items[0] as Atom) !== "=") continue;
      let head = items[1] as Atom;
      if (head instanceof Expression && head.items.length > 0) head = head.items[0] as Atom;
      if (!(head instanceof Expression)) names.add(text(head));
    }
  }
  return names;
}

/**
 * What a state cell is made with, named with, and written with. A cell is a
 * VALUE in this engine and `bind!` is what gives one a name, so a drawing that
 * wants to say what a name holds has to read all three.
 */
const MAKES_STATE = "new-state";
const NAMES_STATE = "bind!";
const WRITES_STATE = "change-state!";

/** `(bind! NAME (new-state VALUE))`, as the name and the value. */
function bindsState(atom: Atom): readonly [string, string] | null {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return null;
  const head = atom.items[0] as Atom;
  const name = atom.items[1] as Atom;
  const made = atom.items[2] as Atom;
  if (text(head) !== NAMES_STATE || name instanceof Expression) return null;
  if (
    !(made instanceof Expression) ||
    made.items.length !== 2 ||
    text(made.items[0] as Atom) !== MAKES_STATE
  ) {
    return null;
  }
  return [text(name), text(made.items[1] as Atom)];
}

/** `(change-state! NAME VALUE)`, as the name and the value. */
function writesState(atom: Atom): readonly [string, string] | null {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return null;
  const head = atom.items[0] as Atom;
  const name = atom.items[1] as Atom;
  if (text(head) !== WRITES_STATE || name instanceof Expression) return null;
  return [text(name), text(atom.items[2] as Atom)];
}

/**
 * Per frame, what each named state cell holds.
 *
 * A state cell is the one thing on screen whose value is not written on it:
 * `state` is drawn as the word `state` whatever it holds, and the only way to
 * know is to have watched the writes go by. So they are watched.
 *
 * Read from the RUN and not asked of the engine. Asking would answer what the
 * cell holds now, at the end, and put that on every frame including the ones
 * before it was written; the frames say when each write happened, which is the
 * thing worth showing. A cell whose write is not on screen gets no value rather
 * than a guessed one.
 */
export function stateValues(
  semanticFrames: readonly ReductionFrame[],
): Map<string, string>[] {
  const values = new Map<string, string>();
  const perFrame: Map<string, string>[] = [];
  semanticFrames.forEach((semanticFrame, index) => {
    const forms = semanticFrame.frontier;
    // A name for a cell, which is what makes it findable at all.
    for (const atom of forms) {
      const named = bindsState(atom);
      if (named !== null && !values.has(named[0])) values.set(named[0], named[1]);
    }
    perFrame.push(new Map(values));
    // A write counts once it is GONE, because that is the frame in which the
    // engine answered it and the cell holds what it wrote.
    const following = new Set<string>();
    const next = semanticFrames[index + 1];
    if (next !== undefined) for (const atom of next.frontier) following.add(text(atom));
    for (const atom of forms) {
      const written = writesState(atom);
      if (written !== null && !following.has(text(atom))) values.set(written[0], written[1]);
    }
  });
  return perFrame;
}



/**
 * Link a value the last rewrite CARRIED ON to the binding that takes it.
 *
 * A binding is not always the first thing that happened to its value. An
 * equation's body can leave a value standing inside the next call --
 * `(= (f3 $f $n) (if (== $n 0) finish (f4 $f $n)))` puts `$f`'s value in the
 * `f4` call before that call is matched at all -- and the step after binds it
 * from there. Drawn as two unrelated transfers that reads as the value appearing
 * twice; drawn as a hop and then another hop, it reads as the propagation it is.
 *
 * Two separate claims have to hold, and the link is only drawn when both do. The
 * earlier rewrite must have CARRIED the value on, which is read off the
 * equation's own body rather than searched for. And the node the later binding
 * leaves must be the node the earlier one left, which is the key the frames were
 * reconciled under. Together those say the value reached here by being carried:
 * a node inside a redex survives the rewrite only by being written into the body,
 * and one that did not survive gets a new key and no hop.
 *
 * The node's POSITION is deliberately not the link. Between the two rewrites the
 * term reduces around the value -- the `if` above collapses to its branch -- so
 * `$f` moves from `[3,1]` of the body to `[1]` of the whole term while remaining
 * the same value, put there by the same rewrite, so the link is keyed on the
 * identity the animation already maintains rather than on the path.
 *
 * One hop back, not the whole history. A value threaded through a fold
 * propagates at every step, and a frame carrying thirty ghosts says less than a
 * frame carrying one. Each frame shows the hop it just made, so following the
 * animation still follows the whole chain.
 *
 * Answered as new frames sharing everything but their substitution records, and
 * nothing it is given is written into. This is the one copy: the graph lane
 * takes its records from here, and the browser bundle exports it for a player.
 * The player's own copy lacked the landed copies' origins below and had drifted
 * from this one.
 * Time: O(N + S + C·T) per frame, for N nodes, S substitution records, C carried
 * values and T transfers. Space: O(N) for the keys a frame draws.
 */
export function propagationTrails(
  semanticFrames: readonly ReductionFrame[],
  frames: readonly Frame[],
): Frame[] {
  if (semanticFrames.length !== frames.length) {
    throw new RangeError(
      `propagationTrails was given ${frames.length} frames and ` +
        `${semanticFrames.length} of what they mean`,
    );
  }
  let carriedOn = new Map<string, TrailHop>();
  return frames.map((frame, index) => {
    const semantic = semanticFrames[index] as ReductionFrame;
    const drawn = new Set(frame.nodes.map((node) => node.key));
    // A node the frame stopped drawing ends its chain. Keeping the entry would
    // let a key minted again later inherit a hop from a node that is not the one
    // it names.
    carriedOn = new Map([...carriedOn].filter(([key]) => drawn.has(key)));
    const transfers: RouteRecord[] = [];
    const substitutions = (frame.substitutions ?? []).map((record) => {
      if ((record.phase ?? "transfer") !== "transfer") return record;
      const hop = carriedOn.get(record.sourceKey);
      const made =
        hop !== undefined && hop.value === record.value ? { ...record, trail: [hop] } : record;
      transfers.push(made);
      return made;
    });
    if (transfers.length === 0) return { ...frame, substitutions };
    // What this frame's rewrites carry on, held at the ORIGIN of the same match:
    // the ghost is drawn where the value was picked up, which is the place it
    // will have left by the time the next hop is drawn.
    // Keyed by cell and THEN by variable rather than by the two spelled into one
    // string. A cell is named for the form it holds, so it can hold anything a
    // program can write, and no separator is safe against that.
    const origins = new Map<string, Map<string, RouteRecord>>();
    // The FIRST hop of each value, which is the one whose source names the node
    // in the call it was picked up from. Every hop after it leaves the hole that
    // first hop bound, so its source is a hole rather than the place the value
    // came from, and a ghost left there points at the wrong thing.
    for (const record of transfers) {
      const held = origins.get(record.cell);
      if (held === undefined) origins.set(record.cell, new Map([[record.variable, record]]));
      else if (!held.has(record.variable)) held.set(record.variable, record);
    }
    const next = new Map(carriedOn);
    for (const group of bindingGroups(semantic)) {
      for (const entry of group.carried) {
        const record = origins.get(group.from)?.get(entry.variable);
        if (record === undefined || record.sourceKey === "") continue;
        next.set(record.sourceKey, {
          x: record.originX,
          y: record.originY,
          value: record.value,
          role: record.role,
          width: record.originWidth,
          scale: record.scale,
        });
        // The rule body can retain its own keys when it enters the call.
        // Each landed copy therefore inherits the same observed origin.
        for (const landing of transfers) {
          if (landing.cell === record.cell && landing.variable === record.variable && landing.targetKey !== "") {
            next.set(landing.targetKey, next.get(record.sourceKey)!);
          }
        }
      }
    }
    carriedOn = next;
    return { ...frame, substitutions };
  });
}

/** Half the height a node occupies, for measuring what a form covers. */
const ROW_HALF = 11;

/** The median: the middle, or the mean of the two middles. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] as number;
  return ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/**
 * `wanted` on one axis, kept between the two edges of the box.
 *
 * The offset is subtracted, so it may not exceed `near - low` without pushing the
 * near edge out of the box, nor fall below `far - high` without pushing the far
 * edge out.
 *
 * A form WIDER than its box has those two the wrong way round: no offset keeps
 * both edges in. It is centred on the box instead, which is the midpoint of the
 * impossible interval, so a form that overflows its container overflows it evenly
 * rather than being jammed against one edge.
 */
function kept(wanted: number, near: number, far: number, low: number, high: number): number {
  const lowest = far - high;
  const highest = near - low;
  if (lowest > highest) return (lowest + highest) / 2;
  return Math.min(Math.max(wanted, lowest), highest);
}

/**
 * As much of `wanted` as leaves this form inside the box holding it.
 *
 * A form with no box to be held in is left where the layout put it, which is an
 * offset of NOTHING. Answering `wanted` there is what took a form off the stage:
 * the offset is subtracted from every node in the form, so handing back the full
 * offset is the largest move available, not the absence of one.
 */
function within(
  wanted: readonly [number, number],
  extent: readonly number[] | undefined,
  box: readonly number[] | undefined,
): [number, number] {
  if (extent === undefined || box === undefined) return [0, 0];
  return [
    kept(wanted[0], extent[0] as number, extent[2] as number, box[0] as number, box[2] as number),
    kept(wanted[1], extent[1] as number, extent[3] as number, box[1] as number, box[3] as number),
  ];
}

/**
 * Hold a form still where the rewrite did not move it.
 *
 * Every frame is laid out on its own, and a tidy layout centres a node over its
 * children, so rewriting one subtree moves its ancestors and everything under
 * them with it: the whole form slides although nothing inside it rearranged.
 * Each form is therefore put back where its surviving nodes were, and what
 * still moves is what the rewrite really did move.
 *
 * The MEDIAN offset, not the mean: a form where half the nodes were replaced
 * should follow the half that stayed rather than being dragged halfway toward
 * the ones that arrived.
 *
 * Only a node that was in the same cell a frame ago counts as staying. A rule
 * body promoted into its caller keeps its identities, so counted by key alone
 * its old place in the rule box pulled the caller onto the rule box; the next
 * firing then opened its rule box where the caller stood, and the two drew on
 * top of each other (factorial's second to fourth firings did).
 *
 * Each frame is anchored to the frame before it AFTER that one was anchored, so
 * the whole run holds one thread rather than each step correcting against a
 * position the drawing never showed.
 *
 * Bounded by the box the form is in, because holding still is a preference and
 * staying inside your own space is not: chained unbounded, the offsets carry a
 * form away from where it started and take its nodes outside every region.
 *
 * The box is the one the step SAYS the form is in, which is what `stage` answers
 * as `holders`, not the smallest box the form is seen to sit inside. A box is
 * clipped to the room it was allocated, so a form overflowing its container sits
 * inside no box at all, and reading the bound off geometry would leave such a
 * form unbounded.
 *
 * `settle` runs on each frame once it is anchored and before the next is
 * anchored against it, so a pass that moves nodes after anchoring moves the
 * positions the next frame holds still to.
 */
export function anchored(
  frames: readonly Frame[],
  holders: readonly ReadonlyMap<string, string>[],
  settle: (frame: WorkFrame, index: number) => void = () => {},
): void {
  const working = frames as unknown as WorkFrame[];
  if (working.length > 0) settle(working[0] as WorkFrame, 0);
  if (working.length < 2) return;
  let previous = positionsByKey(working[0] as WorkFrame);
  for (let index = 1; index < working.length; index += 1) {
    const frame = working[index] as WorkFrame;
    const holder = holders[index] ?? new Map<string, string>();
    const staying = new Map<string, [number, number][]>();
    const extents = new Map<string, [number, number, number, number]>();
    for (const node of frame.nodes) {
      const cell = node.cell ?? "";
      const was = previous.get(node.key);
      if (was !== undefined && was[2] === cell) {
        const move: [number, number] = [node.x - was[0], node.y - was[1]];
        const moves = staying.get(cell);
        if (moves === undefined) staying.set(cell, [move]);
        else moves.push(move);
      }
      const half = node.width / 2;
      const edges: [number, number, number, number] = [
        node.x - half,
        node.y - ROW_HALF,
        node.x + half,
        node.y + ROW_HALF,
      ];
      const box = extents.get(cell);
      if (box === undefined) {
        extents.set(cell, edges);
      } else {
        box[0] = Math.min(box[0], edges[0]);
        box[1] = Math.min(box[1], edges[1]);
        box[2] = Math.max(box[2], edges[2]);
        box[3] = Math.max(box[3], edges[3]);
      }
    }
    const rooms = new Map<string, [number, number, number, number]>();
    for (const record of frame.regions ?? []) {
      rooms.set(record.key, [
        record.x,
        record.y,
        record.x + record.width,
        record.y + record.height,
      ]);
    }
    const offsets = new Map<string, [number, number]>();
    for (const [cell, moves] of staying) {
      const wanted: [number, number] = [
        median(moves.map(([dx]) => dx)),
        median(moves.map(([, dy]) => dy)),
      ];
      offsets.set(
        cell,
        within(wanted, extents.get(cell), rooms.get(holder.get(cell) ?? "")),
      );
    }
    for (const node of frame.nodes) {
      const offset = offsets.get(node.cell ?? "");
      if (offset === undefined) continue;
      node.x -= offset[0];
      node.y -= offset[1];
    }
    settle(frame, index);
    previous = positionsByKey(frame);
  }
}

/** Where each node stands in one frame, and the cell it stands in. */
function positionsByKey(frame: WorkFrame): Map<string, [number, number, string]> {
  const positions = new Map<string, [number, number, string]>();
  for (const node of frame.nodes) positions.set(node.key, [node.x, node.y, node.cell ?? ""]);
  return positions;
}

/**
 * Keep the forms and boxes of one frame clear of each other once `anchored` has
 * held them still.
 *
 * `stage` packs every form FORM_GAP clear of every other, and `anchored` then
 * puts each form back where its surviving nodes stood. Holding still is a
 * preference; landing on another form is not, and a form held on the place the
 * packer gave another drew the two on top of each other (the caller over its
 * rule box in collapse, and the stored atoms of two-spaces over each other and
 * over the call). So each container, innermost first, has what it holds -- its
 * own forms, and its boxes carrying everything inside them -- moved the least
 * that leaves them FORM_GAP apart, by `separateNested`, which `beside` packs
 * with too, the call being reduced weighing ACTIVE_WEIGHT as it does there. A
 * box is measured as `fitRegions` draws a settled frame's, round what it holds,
 * so a form clears the padding and label of a box it is not in, not only the
 * nodes inside; a box holding nothing is measured as its room. A box that gives
 * way takes its own room and every box inside it along, because the room is
 * what bounds this solve and `anchored` on the next frame.
 *
 * `owner` names each node's box and `parents` each box's container; a box whose
 * container is not drawn in this frame counts as at the top.
 *
 * The solve is bounded by the container's room, the box `anchored` keeps the
 * same forms inside, and at the top by `area`. Unbounded, it pushed the
 * equation of a-value-carried-through-two-rewrites 50 units above its space to
 * clear a rule box; `anchored` put it back inside on the next frame and this
 * pushed it out again, a few units further each time. The room is widened to
 * wherever the items already are, so a form `anchored` left overhanging is not
 * pulled in either: with nothing overlapping, nothing moves.
 * Time: O(D (N + R)) to measure and one solve per container holding two or more
 * items; N nodes, R boxes, D the depth of their nesting.
 */
function separated(
  frame: WorkFrame,
  owner: Readonly<Record<string, string>>,
  parents: Readonly<Record<string, string>>,
  area: readonly [number, number, number, number],
): void {
  const rooms = new Map((frame.regions ?? []).map((region) => [region.key, region]));
  // One piece per form: the nodes of one cell under one box.
  const grouped = new Map<string | undefined, Map<string, WorkNode[]>>();
  for (const node of frame.nodes) {
    const holder = owner[node.key];
    const box = holder !== undefined && rooms.has(holder) ? holder : undefined;
    const cells = grouped.get(box) ?? new Map<string, WorkNode[]>();
    const cell = cellOf(node);
    cells.set(cell, [...(cells.get(cell) ?? []), node]);
    grouped.set(box, cells);
  }
  const forms: WorkNode[][] = [];
  const pieces: Piece[] = [];
  for (const [box, cells] of grouped) {
    for (const nodes of cells.values()) {
      let edges: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const node of nodes) {
        const [left, right, top, bottom] = extentOf(node);
        edges = [Math.min(edges[0], left), Math.min(edges[1], top), Math.max(edges[2], right), Math.max(edges[3], bottom)];
      }
      forms.push(nodes);
      pieces.push({ edges, box, weight: nodes.some((node) => node.active) ? ACTIVE_WEIGHT : 1 });
    }
  }
  const record = (key: string, moved: Move): Edges => {
    const room = rooms.get(key) as Region;
    return [room.x + moved[0], room.y + moved[1], room.x + room.width + moved[0], room.y + room.height + moved[1]];
  };
  const moved = separateNested(pieces, [...rooms.keys()], {
    parent: (box) => parents[box],
    drawn: (box, inside, shift) => {
      if (((rooms.get(box) as Region).opacity ?? 1) <= 0.02) return null;
      return inside === null ? record(box, shift) : boxRound(inside);
    },
    room: (box, shift) => (box === undefined ? area : record(box, shift)),
  }, FORM_GAP);
  forms.forEach((nodes, index) => {
    const [dx, dy] = moved.pieces[index] as Move;
    if (dx === 0 && dy === 0) return;
    for (const node of nodes) {
      node.x += dx;
      node.y += dy;
    }
  });
  frame.regions = (frame.regions ?? []).map((region) => {
    const [dx, dy] = moved.boxes.get(region.key) ?? [0, 0];
    return dx === 0 && dy === 0 ? region : { ...region, x: region.x + dx, y: region.y + dy };
  });
}

/**
 * Note where each newly arriving answer was standing a frame ago.
 *
 * An answer comes off the line: it travels from the call it came out of down into
 * the belt. The call is the head whose SLOT the item is named for, which is why
 * the search is by slot and not by key: a key is renamed by `rekey` and moved by
 * `anchored`, and a slot is neither, so this reads the same call whenever it
 * runs. It runs last, once positions are final, because an origin read before
 * those passes names a point the drawing never shows.
 */
export function trayOrigins(
  frames: readonly Frame[],
  trays: readonly (Tray | null)[],
): void {
  const working = frames as unknown as WorkFrame[];
  const belts = trays as unknown as (WorkTray | null)[];
  belts.forEach((tray, index) => {
    if (tray === null || index === 0) return;
    const before = belts[index - 1];
    const was = new Set((before ?? { items: [] }).items.map((item) => item.key));
    for (const item of tray.items) {
      if (was.has(item.key)) continue;
      const wanted = item.key.split("#")[0] as string;
      const standing = (working[index - 1] as WorkFrame).nodes.filter(
        (node) => (node.parent ?? null) === null && (node.slot ?? "") === wanted,
      );
      // Exactly one, or none at all. A hyperpose fans one call into several heads
      // that SHARE its slot -- they are told apart by cell, which carries the
      // branch, and an answer's key carries only the slot and its lane. So when
      // more than one head answers to this name the drawing cannot say which of
      // them the value came out of, and an arrow from the wrong branch is a claim
      // the run never made.
      if (standing.length !== 1) continue;
      const origin = standing[0] as WorkNode;
      item.originX = origin.x;
      item.originY = origin.y;
    }
  });
}

/**
 * One span grown to hold another box, or that box when there is no span yet.
 *
 * As `left, right, top, bottom`, which is the order `extentOf` answers in.
 */
function widened(
  span: readonly [number, number, number, number] | null,
  edges: readonly [number, number, number, number],
): [number, number, number, number] {
  if (span === null) return [edges[0], edges[1], edges[2], edges[3]];
  return [
    Math.min(span[0], edges[0]),
    Math.max(span[1], edges[1]),
    Math.min(span[2], edges[2]),
    Math.max(span[3], edges[3]),
  ];
}

/**
 * Below this, framing the whole drawing is not worth doing. A node is 22 units
 * tall and its label 12, so at a quarter size the text is three units high and
 * the picture says nothing. A drawing that still fits above this is framed
 * whole.
 */
export const FOCUS_BELOW = 0.6;

/**
 * What the rewrite is happening TO, or null when nothing is reducing.
 *
 * Semantic focusing: when a drawing is too big to read whole, what matters is
 * where the step is, and an atom off screen is not lost -- it is just not what is
 * being watched. The call that is reducing and the equation it matched are the
 * two halves of a substitution, so they are what the camera holds; the space
 * around them is not, because a space is as wide as everything it ever stored
 * [source: Furnas 1986, "Generalized Fisheye Views", which calls this the degree
 * of interest].
 */
function acting(frame: WorkFrame): [number, number, number, number] | null {
  const live = frame.nodes.filter((node) => node.active);
  if (live.length === 0) return null;
  let span: [number, number, number, number] | null = null;
  for (const node of live) span = widened(span, extentOf(node));
  // And the equation THIS call is being matched against, which is the other half
  // of what is being watched. Its own box, not the space it sits in, and not
  // every rule box on the turn: a program matching two calls at once has two, and
  // framing both is framing the picture again.
  const matching = new Set(live.map((node) => `rule:${node.cell ?? ""}`));
  for (const record of frame.regions ?? []) {
    if (!matching.has(record.key)) continue;
    span = widened(span, [
      record.x,
      record.x + record.width,
      record.y,
      record.y + record.height,
    ]);
  }
  return span;
}

/**
 * Frame each turn on what it holds, pulling out at once and easing in.
 *
 * The arrangement is ONE drawing for the whole run -- the boxes divide the stage
 * once and a form keeps its place -- so this is a camera over it rather than a
 * second layout. Everything it does is a similarity: nothing moves relative to
 * anything else, the picture is simply framed closer or wider.
 *
 * Fitting every frame exactly is what jitters: a run whose frames alternate
 * between showing the matched equation beside the call and not showing it
 * would snap the camera out and in at every crossing. Easing only the way IN
 * turns that into one pull-back as the term grows and one push-in as it
 * collapses, and the pull-out stays instant because a camera that eased
 * outward would crop.
 *
 * The belt owns the bottom of the stage and is drawn outside the camera, so the
 * room to frame in is the stage less its band.
 */
export function fittedCameras(
  frames: readonly Frame[],
  size: readonly [number, number],
  inset: number,
  release?: number | null,
): void {
  const working = frames as unknown as WorkFrame[];
  const eased = release === undefined || release === null ? CAMERA_RELEASE : release;
  const usable: [number, number] = [Math.max(1, size[0]), Math.max(1, size[1] - inset)];
  const spans: ([number, number, number, number] | null)[] = [];
  const fits: number[] = [];
  // The last framing the action asked for, so a frame with nothing active keeps
  // it instead of showing the whole drawing again.
  let held: [number, number, number, number] | null = null;
  for (const frame of working) {
    let span = drawnSpan(frame);
    if (span === null) {
      spans.push(null);
      fits.push(MAX_ZOOM);
      continue;
    }
    let whole = fitting(span, usable);
    // Whole while it can still be read, and only otherwise on the action. A frame
    // with nothing active -- an answer, a pause between calls -- HOLDS the last
    // framing rather than pulling all the way out: pulling out is what the camera
    // does when a drawing outgrows the view, and doing it the moment a call
    // answers threw the picture away at exactly the moment there was something to
    // see [reported 2026-09-05].
    if (whole < FOCUS_BELOW) {
      const wanted: [number, number, number, number] | null = acting(frame) ?? held;
      if (wanted !== null) {
        held = wanted;
        span = [wanted[0], wanted[1], wanted[2], wanted[3]];
        whole = fitting(span, usable);
      }
    }
    spans.push(span);
    fits.push(whole);
  }
  const scales = released(fits, eased);
  working.forEach((frame, index) => {
    const span = spans[index] as [number, number, number, number] | null;
    if (span === null) {
      frame.viewport = { scale: 1, panX: 0, panY: 0 };
      return;
    }
    frame.viewport = centred(span, scales[index] as number, usable);
  });
}

/**
 * The one camera for the whole run: the union of what every frame draws,
 * fitted as `fittedCameras` fits one frame's whole drawing and centred in the
 * same room, so it frames every turn at once and never has to move. `Camera`
 * "run" draws through it.
 * Time: O(F (N + R)) for F frames of N nodes and R boxes. Space: O(1).
 */
export function wholeCamera(frames: readonly Frame[], size: readonly [number, number], inset: number): Viewport {
  const usable: [number, number] = [Math.max(1, size[0]), Math.max(1, size[1] - inset)];
  let span: [number, number, number, number] | null = null;
  for (const frame of frames as unknown as WorkFrame[]) {
    const own = drawnSpan(frame);
    if (own !== null) span = widened(span, own);
  }
  return span === null ? { scale: 1, panX: 0, panY: 0 } : centred(span, fitting(span, usable), usable);
}

/** What a frame draws inside the camera, its boxes and its nodes, as [left, right, top, bottom]. */
function drawnSpan(frame: WorkFrame): [number, number, number, number] | null {
  let span: [number, number, number, number] | null = null;
  for (const record of frame.regions ?? []) {
    span = widened(span, [record.x, record.x + record.width, record.y, record.y + record.height]);
  }
  for (const node of frame.nodes) span = widened(span, extentOf(node));
  return span;
}

/** The largest scale, up to MAX_ZOOM, at which a span fits the room. */
function fitting(span: readonly [number, number, number, number], usable: readonly [number, number]): number {
  return Math.min(
    MAX_ZOOM,
    usable[0] / Math.max(1e-6, span[1] - span[0]),
    usable[1] / Math.max(1e-6, span[3] - span[2]),
  );
}

/** The camera that shows a span at a scale, centred in the room. */
function centred(span: readonly [number, number, number, number], scale: number, usable: readonly [number, number]): Viewport {
  const [left, right, top, bottom] = span;
  return {
    scale,
    panX: (usable[0] - (right - left) * scale) / 2 - left * scale,
    panY: (usable[1] - (bottom - top) * scale) / 2 - top * scale,
  };
}

/**
 * Per frame and key, the colour that key's node is on its way to.
 *
 * The next frame in which the key is drawn with DIFFERENT text, which is where a
 * value that is moving lands. Read in ONE backward pass rather than by searching
 * every later frame for every node: the search was frames squared times nodes
 * squared.
 *
 * Going backwards, a key's answer is the nearest later frame's fill when the text
 * there differs, and otherwise the answer that later frame already got, because a
 * run of frames holding the same text all land in the same place.
 */
export function targetFills(frames: readonly Frame[]): Map<string, string>[] {
  const answers = frames.map(() => new Map<string, string>());
  const pending = new Map<string, string | undefined>();
  const seen = new Map<string, string>();
  const later = new Map<string, string>();
  for (let index = frames.length - 1; index >= 0; index -= 1) {
    const drawn = new Map<string, { text: string; fill: string }>();
    for (const node of (frames[index] as Frame).nodes) {
      if (!drawn.has(node.key)) drawn.set(node.key, { text: node.text, fill: node.fill });
    }
    const target = answers[index] as Map<string, string>;
    for (const [key, node] of drawn) {
      const was = seen.get(key);
      const landing = was !== undefined && was !== node.text ? later.get(key) : pending.get(key);
      if (landing !== undefined) target.set(key, landing);
    }
    for (const [key, node] of drawn) {
      pending.set(key, target.get(key));
      seen.set(key, node.text);
      later.set(key, node.fill);
    }
  }
  return answers;
}

/** What the pipeline asks of the arrangement and the camera. */
export interface GraphFramesOptions {
  readonly minScale?: number;
  readonly maxGrowth?: number;
  readonly cameraRelease?: number;
  readonly drift?: number;
  readonly effort?: number;
}


/**
 * Say which nodes a step consumed and which it produced.
 *
 * The run records where each rewrite happened -- `redexes`, a path per
 * advancing call, read with the same `focus[0]` offset a move's head is. What
 * stood at that path went; what stands there now arrived. Marking them is what
 * lets the drawing stop treating a discarded node as a candidate for the value
 * its own parent reduced to: they look alike, they are in the same cell, and
 * the nearest-twin rule then slid the left `1` of `(* 1 1)` into the place of
 * the `1` the whole form became, instead of both children merging upward into
 * it [reported 2026-09-06, `!(fact 3)`, frames 297 to 304].
 *
 * Called while a key is still a path, which is the only time a recorded path
 * can be matched against one.
 */
function markRewrites(
  frames: readonly WorkFrame[],
  semanticFrames: readonly ReductionFrame[],
): void {
  const under = (node: WorkNode, path: readonly number[]): boolean => {
    const at = node.at;
    if (at === undefined || at.length < path.length) return false;
    return path.every((step, depth) => at[depth] === step);
  };
  for (let index = 1; index < frames.length; index += 1) {
    const semantic = semanticFrames[index];
    if (semantic === undefined || semantic.redexes.length === 0) continue;
    const cells = cellsOf(semantic);
    const offset = semantic.focus === null ? 0 : semantic.focus[0];
    for (const [head, path, promoted] of semantic.redexes) {
      const cell = cells[offset + head];
      if (cell === undefined) continue;
      // `node.at` is the node's own path inside its term, in the ATOM's
      // numbering -- the same numbering the run records a redex in. Matching on
      // it rather than on the key avoids reconstructing how the graph numbers
      // children, which folds a head into its parent and so does not agree with
      // the atom's indices.
      // STRICTLY inside what was rewritten, on the way out: a node at the
      // redex's own position is the form being rewritten, and the thing that
      // replaces it may keep its identity, which is what a rewrite in place is.
      // What it may not do is take the identity of one of the form's children.
      //
      // Except the one the rewrite PROMOTED. `(if True X 1)` becomes the `X`
      // that was already inside it, and that `X` keeps its identity and moves
      // to where the form stood; only `if`, the condition and the arm not taken
      // are consumed. Marking the promoted subtree too made the branch fade in
      // as something new [reported 2026-09-06].
      for (const node of (frames[index - 1] as WorkFrame).nodes) {
        if (
          cellOf(node) === cell &&
          under(node, path) &&
          (node.at?.length ?? 0) > path.length &&
          !(promoted !== null && under(node, promoted))
        ) {
          (node as { consumed?: boolean }).consumed = true;
        }
      }
      // And only the ROOT of what arrived, for the same reason.
      for (const node of (frames[index] as WorkFrame).nodes) {
        if (
          cellOf(node) === cell &&
          under(node, path) &&
          (node.at?.length ?? 0) === path.length
        ) {
          (node as { produced?: boolean }).produced = true;
        }
      }
    }
  }
}

/**
 * Build a run's graph frames with value origins and variable-hole destinations.
 *
 * Takes the FRAMES rather than the reduction, because the direct GIF path
 * animates a list of frames and used to carry its own copy of this whole body.
 * The copy drifted the moment either side changed: widths were reserved, keys
 * became identities and a rewrite grew its added half in one renderer while the
 * other still morphed by path.
 */
export function reductionGraphFrames(
  semanticFrames: readonly ReductionFrame[],
  motion: SubstitutionMotion,
  options: GraphFramesOptions = {},
): Frame[] {
  // Which forms ever fire, so the ones that never do can be laid out as the space
  // the calls run in rather than as calls waiting their turn.
  const fires = firingSlots(semanticFrames);
  const functions = functionNames(semanticFrames);

  const built = (
    reservations: readonly (ReadonlyMap<string, number> | null)[],
  ): WorkFrame[] =>
    semanticFrames.map(
      (semantic, index) =>
        traceFrame(semantic.frontier.map(canonicalAtom), {
          answer: semantic.kind === "answer",
          active: semantic.kind !== "query" && semantic.kind !== "answer",
          reserved: reservations[index] ?? null,
          focus: semantic.focus,
          slots: semantic.slots,
          scales: frameScales(semantic, fires),
          functions,
        }) as unknown as WorkFrame,
    );

  // Measured first, then laid out again against the widths that measurement
  // found, because a slot's width is only knowable once every frame sharing its
  // shape has been measured.
  let frames = built(semanticFrames.map(() => null));
  const reservations = reservedWidths(frames);
  if (reservations.some((reservation) => reservation !== null)) frames = built(reservations);

  // What a state cell holds, on the node that names it. A cell is drawn as its
  // name whatever it holds, so this is the one thing on screen a reader cannot
  // see by looking at it.
  stateValues(semanticFrames).forEach((values, index) => {
    if (values.size === 0) return;
    for (const node of (frames[index] as WorkFrame).nodes) {
      const held = values.get(node.name ?? "");
      if (held !== undefined) node.state = held;
    }
  });

  // The belt is drawn outside the camera and owns the bottom of the stage, so the
  // program above it is packed and then fitted into what is left rather than
  // behind it.
  let trays = semanticFrames.map((semantic) => trayView(semantic.collected));
  let band = 0;
  for (const tray of trays) if (tray !== null) band = Math.max(band, tray.height);
  const inset = band === 0 ? 0 : band + 2 * TRAY_MARGIN;

  // While keys are still paths, because a path is what says which head a node
  // belongs to, and a head's slot has to be reserved before the camera is fitted
  // to what the frames will actually show.
  const staged = stage(frames, semanticFrames, {
    bottomInset: inset,
    ...(options.minScale === undefined ? {} : { minScale: options.minScale }),
    ...(options.maxGrowth === undefined ? {} : { maxGrowth: options.maxGrowth }),
    ...(options.drift === undefined ? {} : { drift: options.drift }),
    ...(options.effort === undefined ? {} : { effort: options.effort }),
  });
  frames = staged.frames as unknown as WorkFrame[];
  const drawn = staged.stage;
  const growth = drawn[0] / STAGE_WIDTH;
  if (growth > 1) {
    trays = trays.map((tray) => (tray === null ? null : magnifiedTray(tray, growth)));
  }
  // The band the belt keeps, in the grown stage's own units: `stage` packs into
  // the stage less `inset` and then magnifies all of it, the belt included, by
  // the growth. Taken unmagnified, the room and both cameras reached down into
  // the belt of a grown run: collapse's space was drawn to 1,308 on a stage
  // whose belt starts at 1,201 [measured 2026-09-27T03:50:45+10:00:
  // ai-tmp/ai-probe-crop.mjs, growth 1.95].
  const below = growth > 1 ? inset * growth : inset;
  for (const frame of frames) frame.stage = { width: drawn[0], height: drawn[1] };
  // Which firing each rule box is. A recursion matches its equation again at
  // every level, and the box lands in the same place each time, so without the
  // count the four firings of `!(fact 3)` are one event drawn four times.
  firings(frames.map((frame) => frame.regions ?? [])).forEach((turn, index) => {
    if (turn.size === 0) return;
    const frame = frames[index] as WorkFrame;
    frame.regions = (frame.regions ?? []).map((region) => {
      const at = turn.get(region.key);
      return at === undefined ? region : { ...region, label: `${region.label ?? ""} ${at}`.trim() };
    });
  });
  frames.forEach((frame, index) => {
    const tray = trays[index];
    if (tray !== undefined && tray !== null) frame.tray = tray as unknown as WorkTray;
  });

  // While a key is still a PATH, which is the only window where the run's record
  // of where it rewrote can be matched against one: `stage` hands back frames of
  // its own, and `rekey` below turns every key into a minted identity.
  markRewrites(frames, semanticFrames);
  // Before anything below reads a key: the passes that follow pair frames by key,
  // and a path is only a key while the shape holds still.
  rekey(frames as unknown as TraceFrame[], semanticFrames);
  // After it, because this adds to what `rekey` wrote and has to speak in the
  // identities `rekey` minted.
  grownFromEquations(frames, semanticFrames);
  // Which box holds each node and which box holds each box, known before
  // anchoring so each frame can be kept clear of itself as it is anchored.
  const ownership = programRegions(semanticFrames);
  const parents: Record<string, string> = {};
  for (const root of ownership.regions) for (const region of root.walk()) {
    for (const child of region.children) parents[child.key] = region.key;
  }
  const owners = frames.map((frame, index) => {
    const nodes: Record<string, string> = {};
    for (const node of frame.nodes) {
      const region = staged.holders[index]?.get(cellOf(node));
      if (region !== undefined) {
        nodes[node.key] = region;
        const semanticRegion = ownership.places[index]?.get(cellOf(node));
        if (semanticRegion !== undefined && region === `${semanticRegion}/${cellOf(node)}`) parents[region] = parents[semanticRegion] ?? semanticRegion;
      }
    }
    return nodes;
  });
  // The room at the top is what the camera frames, the stage less the belt.
  const area = [0, 0, drawn[0], drawn[1] - below] as const;
  anchored(frames, staged.holders, (frame, index) => separated(frame, owners[index] ?? {}, parents, area));
  // Reserve the bound layout while values travel. Variables keep their identity
  // and text, but occupy the root of the subtree they are about to receive.
  for (let index = 0; index + 1 < frames.length; index++) {
    if (bindingGroups(semanticFrames[index]!).length === 0 || semanticFrames[index + 1]!.kind !== "bind") continue;
    const following = new Map(frames[index + 1]!.nodes.map(node => [JSON.stringify([node.cell, node.at]), node]));
    for (const node of frames[index]!.nodes) {
      const next = following.get(JSON.stringify([node.cell, node.at]));
      if (next) { node.x = next.x; node.y = next.y; }
    }
    const regions = frames[index + 1]!.regions;
    if (regions) frames[index]!.regions = regions;
  }
  frames.forEach((frame, index) => {
    const nodes = owners[index] ?? {};
    frame.containment = { nodes, parents };
    frame.regions = fitRegions(frame.regions ?? [], parents, frame.nodes.map((node) => {
      const [left, right, top, bottom] = extentOf(node);
      return [nodes[node.key], [left, top, right, bottom], 1] as const;
    }), true);
  });
  // Where each arriving answer comes FROM, read once every pass that moves a node
  // has run, so the belt points at the call as the frame draws it.
  trayOrigins(frames, trays);
  fittedCameras(frames, drawn, below, options.cameraRelease);
  const still = wholeCamera(frames, drawn, below);
  for (const frame of frames) frame.still = still;
  // The belt lives in stage coordinates, so an arrival's origin is converted once
  // the camera that will actually be shown is known.
  for (const frame of frames) {
    const tray = frame.tray;
    if (tray === undefined) continue;
    const viewport = frame.viewport;
    for (const item of tray.items) {
      if (item.originX === undefined) continue;
      item.originX = viewport.panX + viewport.scale * item.originX;
      item.originY = viewport.panY + viewport.scale * (item.originY as number);
    }
  }

  routeFrames(semanticFrames, frames, motion);
  return frames as unknown as Frame[];
}

/** Rebuild routes after geometry changes, including their historical origins. */
function routeFrames(semanticFrames: readonly ReductionFrame[], frames: WorkFrame[], motion: SubstitutionMotion): void {
  const fills = targetFills(frames);
  frames.forEach((frame, index) => {
    frame.substitutions = geometryRecords(
      bindingGroups(semanticFrames[index] as ReductionFrame),
      frame.nodes,
      { motion, targetFills: fills[index] as Map<string, string>,
        drawing: (cell, path, future) => graphBindingDrawing(frames[future ? Math.min(index + 1, frames.length - 1) : index]! as Frame, cell, path) },
    );
  });
  propagationTrails(semanticFrames, frames).forEach((trailed, index) => {
    (frames[index] as WorkFrame).substitutions = [...(trailed.substitutions ?? [])];
  });
  frames.forEach((frame, index) => {
    const records = frame.substitutions;
    if (index === 0 || records === undefined || records.length === 0) return;
    const before = frames[index - 1] as WorkFrame;
    if (before.substitutionSources === undefined) before.substitutionSources = [];
    // A local binder reads its value on the step that binds it, so it has no
    // beat on the turn before; see the same rule in `blockPlan`.
    before.substitutionSources.push(...records.filter((record) => record.into !== record.cell));
  });
}

/**
 * Translate spaces without refitting the camera or changing layout ownership.
 * Time and space: linear in nodes, regions and binding routes across the run.
 * [tested 2026-09-26T23:16:32+10:00: test/space-placement.test.ts]
 */
export function positionGraphSpaces(
  base: readonly Frame[], semantic: readonly ReductionFrame[],
  motion: SubstitutionMotion, positions: SpacePositions, cells: SpacePositions = new Map(),
): Frame[] {
  const placement = spacePlacement(semantic, positions, cells);
  const frames = base.map((frame, index): WorkFrame => {
    const nodes = frame.nodes.map((node) => {
      const offset = placement.cell(index, cellOf(node));
      return { ...node, x: node.x + offset.x, y: node.y + offset.y } as WorkNode;
    });
    const regions = (frame.regions ?? []).map((region) => {
      const offset = placement.region(region.key);
      return { ...region, x: region.x + offset.x, y: region.y + offset.y };
    });
    const moved: WorkFrame = { nodes, regions, edges: frame.edges.map((edge) => ({ ...edge })), viewport: frame.viewport,
      ...(frame.still === undefined ? {} : { still: frame.still }),
      ...(frame.stage === undefined ? {} : { stage: frame.stage }),
      ...(frame.emerges === undefined ? {} : { emerges: { ...frame.emerges } }) };
    if (frame.containment !== undefined) {
      const owned = { ...frame.containment.nodes };
      for (const node of frame.nodes) if (cells.has(cellOf(node))) delete owned[node.key];
      moved.containment = { nodes: owned, parents: frame.containment.parents };
    }
    if (frame.tray != null) {
      moved.tray = { ...frame.tray, items: frame.tray.items.map((item) => {
        if (item.originX === undefined) return { ...item };
        const offset = placement.cell(Math.max(0, index - 1), item.key.split("#")[0]!);
        return { ...item, originX: item.originX + offset.x * frame.viewport.scale,
          originY: item.originY! + offset.y * frame.viewport.scale };
      }) };
    }
    return moved;
  });
  routeFrames(semantic, frames, motion);
  return frames as unknown as Frame[];
}
