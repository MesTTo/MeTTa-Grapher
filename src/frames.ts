/**
 * Purpose: turn two settled frames into every frame between them, and draw one.
 * Assumes: a frame states its nodes with keys that outlive a rewrite, its
 *   edges, its camera, and which of its nodes each arriving node was produced
 *   from [source 2026-09-27T17:29:20+10:00: src/graph-frames.ts `rekey` and
 *   `carryOver`, which give a node the run kept its key, and `emerges`].
 * Guarantees: a node that survives a rewrite morphs into itself rather than
 *   being drawn twice; a redex root the rewrite consumes turns into the root
 *   of what it made anew, outline, colour, label and place at full strength,
 *   the redex's other nodes travelling into that node at their own size and
 *   the answer's other nodes coming out of it, unless a binding landed that
 *   answer on the root, which then hands it over from the value's token; where
 *   no root turns, a node the rewrite consumed travels into the point where it
 *   stopped being and a node it produced grows out of that same point [tested
 *   2026-09-30T21:45:55+10:00: test/computed-rewrites.test.ts, every catalog
 *   program in both lanes, 3066 redexes, and both generated suites, the
 *   turning outline and kept sizes; each fails on 18f207c].
 *   Nothing crosses the picture to a node it has no relation to.
 *   Computed replacements anchor discarded nodes at the settled redex,
 *   independent of the result's later reflow [source
 *   2026-09-30T01:36:11+10:00: src/frames.ts interpolate anchor], and a node
 *   absorbed into another paints just beneath it within its paint layer
 *   [tested 2026-09-30T10:40:43+10:00: test/computed-rewrites.test.ts,
 *   factorial passes and fails at step 4 with the previous order restored].
 *   A recorded promotion keeps its value's outline and scale while that value
 *   rises above its obsolete redex; the call's root morphs into the settled
 *   result under its own key and the call's other nodes go into that root as
 *   it is drawn [source 2026-09-30T14:20:19+10:00: src/frames.ts interpolate,
 *   `retiring`; ai-tmp/ai-probe-fact/after3-27g-graph.png in wt-perf].
 *   Positive ink reaches the renderer at its actual strength, including
 *   shadows and silhouettes. Captions, rewrite glows and belt furniture meet
 *   their step boundaries continuously [source 2026-09-29T23:01:15+10:00:
 *   `interpolate`, `activationStrength`, `nodeSvg`, `interpolateTray`].
 *   Alternatives begin at their parent's corresponding nodes at full
 *   strength; every born sibling lifts together, then settles while its copy
 *   lands. A firing rule copy rises off its stored equation before travelling;
 *   the source holds halfway to active above other stored atoms until arrival,
 *   then releases without changing geometry [source
 *   2026-09-29T23:44:00+10:00: src/frames.ts `lightStored`, `firingLights`, `paintLayer`].
 *   Verdicts and failure witnesses share one clock in both lanes
 *   [source 2026-09-29T00:12:20+10:00: `interpolate` and `bag-drawing.ts`].
 *   A node both frames draw under one key is one node whatever its text now
 *   says; different keys are never paired by their spelling. A node a
 *   step gives a new parent keeps one line into it, whose parent end moves on
 *   the node's own clock; the glow of the form a step rewrites is drawn where
 *   its nodes are and only while they are drawn; and a box keeps its extent
 *   during ordinary removals [source 2026-09-29T23:28:18+10:00:
 *   test/rearranging.test.ts "a rewrite that rearranges its form"].
 *   A line into an argument its form takes as written is drawn dotted, and a
 *   step that changes whether it is eases it between dotted and solid on its
 *   child's clock, never back [tested 2026-09-27T18:38:33+10:00:
 *   test/held-edges.test.ts "is drawn dotted" and "that a step makes held
 *   eases from solid to dotted, never back"].
 *   A retained connection blends its endpoint colours on the child's clock.
 *   A recorded root replacement inherits one incoming stroke, clipped to its
 *   exposed outline while the node identities change [tested
 *   2026-09-29T17:47:44+10:00: test/connectors.test.ts, 2,500 generated
 *   retained-edge and border cases, plus the copy and exit regression].
 *   A value that has landed is drawn whole while it hands over to the nodes
 *   it lands as: they rise under its travelling copy while the copy stays
 *   whole, and the copy fades from over them once they are (`handover`)
 *   [tested 2026-09-28T15:37:54+10:00: test/landing-handover.test.ts, every
 *   drawing of the 8 catalog examples, the 6 that land a value failing on
 *   b44aba8's crossfade; test/no-flicker.test.ts holds the rise to no cut].
 *   A landing opens a hole only where what lands differs from what stands
 *   there (`openedBy`), so a copy a `match` lays over its pattern leaves the
 *   parts it agrees with drawn and opens each variable, and a value lands in
 *   the cell its record names (`RouteRecord.landingCell`) [tested
 *   2026-09-28T16:28:29+10:00: test/match-walk.test.ts "a copy laid over a pattern leaves
 *   the parts it agrees with standing and opens the variables" and "several
 *   atoms taken at once each land in the alternative their answer is, in
 *   both lanes"].
 *   An outline drawn whole stays inside its box and every box holding that
 *   one; an outline fading in or out holds its box in proportion to how much
 *   of it is drawn, so a box is a continuous function of what it holds, and a
 *   node changing boxes pulls on neither while it travels.
 *   [tested 2026-09-26T23:16:32+10:00: test/rewrite-containment.test.ts]
 *   [tested 2026-09-27T04:04:47+10:00: test/space-boxes.test.ts, whose
 *   properties fail with a cut-off at 0.02 and with the moving node counted
 *   as its new box's]
 *   A line ends on the border of the node it leads into, and on its parent's
 *   wherever the frame is settled; a binding's routes are drawn under the
 *   nodes, what it carries over them, and the yellow it lights over what it
 *   carries [tested 2026-09-28T00:31:35+10:00: test/borders.test.ts "every
 *   drawing of the catalog"; measured 2026-09-28T00:23:21+10:00: every line
 *   02ee12c drew ended off its node's border, 31,896 of them, by
 *   ai-tmp/ai-borders/ai-probe-edge-ends.mjs].
 *   The glow of the form a step rewrites lights the forms the step names
 *   (`Frame.lit`) where it names any, so a lambda taking its argument lights
 *   with it; and a lambda a value is carried into from outside it glows as
 *   strongly as the crossing (`DrawnFrame.captures`) [tested
 *   2026-09-28T01:23:42+10:00: test/swallow.test.ts].
 *   A hole a value travels into stands as it rests until the value covers it,
 *   and hides with everything under it, a rest pattern's gap with its marker
 *   and variable, as far as the value covers it and no faster than a third a
 *   drawing of the run's (src/substitution.ts `opened`, `DrawingGrid`), until
 *   the value has become what lands there, a run of siblings landing as all
 *   of them [tested 2026-10-01T05:22:01+10:00:
 *   test/hole-covered.test.ts; tested 2026-09-28T10:27:37+10:00: test/borders.test.ts "every drawing
 *   of the catalog"; tested 2026-09-28T10:30:11+10:00: test/no-flicker.test.ts,
 *   the let-star and fold examples].
 *   Given a camera, a drawing is framed by it and the belt's arrivals are put
 *   through it; otherwise by each turn's own.
 *   A node's label is set in its role's face and every caption in the plain
 *   face, an answer on the belt in its own role's [tested
 *   2026-09-28T02:10:00+10:00: test/typefaces.test.ts "every text a drawing of
 *   either lane sets names a bundled face"].
 * Decides: `DEPARTURE` gives ordinary removals their early exit; a recorded
 *   promotion uses the whole step for its value and retiring redex [source
 *   2026-09-29T23:05:28+10:00: src/frames.ts interpolate].
 */

import { byCodePoint } from "tsmetta";
import { DEFAULT_ACTIVATION_GLOW, type ActivationGlow } from "./activation.js";
import {
  ANSWER_COLOR,
  CANVAS_BG,
  PLAIN_FACE,
  REGION_STYLES,
  TRAY_BORDER,
  faceOf,
  lerpColor,
  semanticGlyphColor,
} from "./color.js";
import { DEFAULT_PROGRESS_CURVE } from "./motion.js";
import { boxRound, type Bounds } from "./field.js";
import { SHAPE_POINTS, clipCoveredLine, labelX, sampleShape, type Point } from "./shapes.js";
import { HELD_DOT, HELD_PERIOD, NODE_FONT, NODE_H, textUnits } from "./layout.js";
import { escapeText, inkKey } from "./svg.js";
import { keyed, serialize, type MarkupBranch } from "./markup.js";
import { faceAttributes } from "./typefaces.js";
import { beneath, beneathSpan, spanPaths } from "./binding-drawing.js";
import type { Tray, TrayItem } from "./tray.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  handover,
  interpolateSubstitutions,
  opened,
  outgoingSubstitutionTargets,
  routeKey,
  substitutionLayers,
  tokenOpacityOf,
  type DrawingGrid,
  type RouteRecord,
  type SubstitutionMotion,
  type SubstitutionPlacement,
} from "./substitution.js";

import { bagCopies, bagDefs, bagLayers, bagMotion, bagWrap, firingLights, firingTravel, type BagDrawing, type BagFrame } from "./bag-drawing.js";
import { appearing, arrived, DEPARTURE, departed, growing, leaving, shrinking } from "./rewrite-motion.js";
export { DEPARTURE, leaving } from "./rewrite-motion.js";

const lerp = (first: number, second: number, amount: number): number =>
  first + (second - first) * amount;

/** How far through a step the drawing is, under the default law. */
export function ease(amount: number): number {
  return DEFAULT_PROGRESS_CURVE.at(amount);
}

/** One node as a frame states it. */
export interface FrameNode {
  readonly key: string;
  readonly text: string;
  readonly role: string;
  readonly width: number;
  readonly x: number;
  readonly y: number;
  readonly fill: string;
  readonly border: string;
  readonly borderOpacity: number;
  readonly textColor: string;
  readonly hollow: boolean;
  /** Full palette retained when staging recedes this node into its space. */
  readonly unfaded?: Pick<FrameNode, "fill" | "border" | "textColor" | "borderOpacity">;
  readonly active: boolean;
  readonly control: boolean;
  readonly label: string;
  readonly leaf: boolean;
  /**
   * This node's own path inside its term, in the ATOM's numbering.
   *
   * Carried from the import, which sets it as it walks the term. It is what a
   * recorded redex is stated in, and what says how deep a node sits.
   */
  readonly at?: readonly number[];
  /**
   * Whether the rewrite into the next frame CONSUMED this node, or PRODUCED it.
   *
   * Read off the run's own record of where each step rewrote, so a drawing does
   * not have to align two trees to work out which nodes went and which arrived.
   * A node that was consumed is not the same thing as a node that arrived,
   * however alike they look, and pairing them made a discarded child slide into
   * the place of the value its own parent reduced to.
   */
  readonly consumed?: boolean;
  readonly produced?: boolean;
  readonly scale?: number;
  readonly parent?: string | null;
  readonly slot?: string;
  readonly cell?: string;
  readonly name?: string;
}

/** One node, with its outline sampled and its reach measured. */
interface Slot extends FrameNode {
  readonly points: readonly Point[];
  readonly radius: number;
}

/** One edge as a frame states it. */
export interface FrameEdge {
  readonly key: string;
  readonly a: string;
  readonly b: string;
  readonly colorA: string;
  readonly colorB: string;
  readonly unfaded?: Pick<FrameEdge, "colorA" | "colorB">;
  /** Whether `b` is an argument its form takes as written (`ReductionFrame.held`). */
  readonly held?: boolean;
}

/** The camera the frame is seen through. */
export interface Viewport {
  readonly panX: number;
  readonly panY: number;
  readonly scale: number;
}

/** One box drawn behind the forms that belong to it. */
export interface Region {
  readonly key: string;
  readonly style: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label?: string;
  readonly opacity?: number;
}

/** One answer on the belt. */
/** One settled frame, before its outlines are sampled. */
export interface Frame {
  readonly nodes: readonly FrameNode[];
  readonly edges: readonly FrameEdge[];
  readonly viewport: Viewport;
  /**
   * The camera that frames every turn of the run at once, the same on each of
   * its frames as `stage` is. A drawing the reader frames with a camera of
   * their own is drawn through this in place of `viewport`.
   */
  readonly still?: Viewport;
  readonly stage?: { width: number; height: number };
  readonly regions?: readonly Region[];
  readonly tray?: Tray | null;
  readonly substitutions?: readonly RouteRecord[];
  readonly substitutionSources?: readonly RouteRecord[];
  /**
   * The values the step into this frame tries against a pattern that refuses
   * them, each carried out to that pattern and back (`probing`).
   */
  readonly probes?: readonly RouteRecord[];
  /** Rewrite origins, including the replacement root when it retains identity. */
  readonly emerges?: Readonly<Record<string, string>>;
  readonly containment?: Containment;
  /**
   * The nodes of the frame before this one whose forms the step into this
   * one lights of its own accord, by key: the lambda application whose
   * argument a swallow takes in, the `case` row and key a miss tries. Absent
   * where the step lights whatever it changes.
   */
  readonly lit?: readonly string[];
  /** Candidate judgments and alternative births recorded by the reduction. */
  readonly bag?: BagFrame;
  /** Recorded surviving subtree and its obsolete redex, for the step into this frame. */
  readonly promotions?: readonly { readonly redex: string; readonly value: string }[];
}

/**
 * Which box holds each cell's forms, by cell, a node being in its cell's box
 * (`holderOf`), and which box holds each box. Semantic ownership survives
 * motion; a cell the reader has moved out of every box has no entry. Kept by
 * node, each frame named every node's box again, 1045 entries a frame in
 * demo0, and a frame with one new node repeated none of its predecessor's
 * record: 93.2 of the run's 149.3 MiB once the frames shared what they repeat
 * [assumed 2026-10-06T14:23:09+11:00, not measured on this commit:
 * ai-tmp/ai-probe-frame-fields.mjs].
 */
export interface Containment {
  readonly cells: Readonly<Record<string, string>>;
  readonly parents: Readonly<Record<string, string>>;
}

/** The box holding a node, its cell's, or undefined for a node in no box. */
export function holderOf(containment: Containment | undefined, node: Pick<FrameNode, "cell" | "slot">): string | undefined {
  const cell = node.cell ?? node.slot;
  return containment === undefined || cell === undefined || !Object.hasOwn(containment.cells, cell) ? undefined : containment.cells[cell];
}

/** Each node of a frame's box, by node key, leaving out a node in no box. Time: O(N), N nodes. */
function holders(frame: PreparedFrame): Record<string, string | undefined> {
  const found: Record<string, string | undefined> = {};
  for (const slot of frame.slots) {
    const box = holderOf(frame.containment, slot);
    if (box !== undefined) found[slot.key] = box;
  }
  return found;
}

/**
 * Which camera frames a drawing: each turn's own, which centres and zooms on
 * what that turn holds, or the run's, which frames every turn at once and
 * never moves.
 *
 * The run's is for a view whose reader owns the camera, as the workspace's
 * reader pans, zooms and locks a program to follow it. There a camera that
 * moved at every turn moved everything, what the step left alone included:
 * collapse's drawing panned from 248 to -102 to 162 and zoomed from 1.51 to 2
 * between steps 29 and 35 while its space's left, top and bottom edges stood
 * still [measured 2026-09-27T03:24:33+10:00: ai-tmp/ai-probe-window.mjs
 * collapse 281 341 on e98226b]. A GIF or an export has no reader camera, so
 * the turn's own frames what is happening.
 */
export type Camera = "turn" | "run";

/** Keep an automatic overview around its moving boxes. A deliberately cropped
 * view, one whose own camera leaves a box out, retains its camera; so does a run
 * the reader has placed, which `between` in `src/workspace/run.ts` draws with its
 * unplaced run's camera. Time: O(R), R regions. Space: O(1).
 */
export function fitViewport(first: Frame, second: Frame, viewport: Viewport,
  regions: readonly Region[], stage: { width: number; height: number }, tray: Tray | null): Viewport {
  if (!first.containment && !second.containment) return viewport;
  const contains = (frame: Frame): boolean => (frame.regions ?? []).every((r) => (r.opacity ?? 1) <= .02 ||
    (frame.viewport.panX + r.x * frame.viewport.scale >= -1e-6 &&
     frame.viewport.panY + r.y * frame.viewport.scale >= -1e-6 &&
     frame.viewport.panX + (r.x + r.width) * frame.viewport.scale <= stage.width + 1e-6 &&
     frame.viewport.panY + (r.y + r.height) * frame.viewport.scale <= (frame.tray?.y ?? stage.height) + 1e-6));
  if (!contains(first) || !contains(second)) return viewport;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const region of regions) {
    if ((region.opacity ?? 1) <= .02) continue;
    left = Math.min(left, region.x); top = Math.min(top, region.y);
    right = Math.max(right, region.x + region.width); bottom = Math.max(bottom, region.y + region.height);
  }
  if (left === Infinity) return viewport;
  const height = tray?.y ?? stage.height;
  const scale = Math.min(viewport.scale, stage.width / (right - left), height / (bottom - top));
  return { scale, panX: Math.max(-left * scale, Math.min(stage.width - right * scale, viewport.panX)),
    panY: Math.max(-top * scale, Math.min(height - bottom * scale, viewport.panY)) };
}

/**
 * Each box drawn round what it holds, innermost first: the ink of every node
 * it holds, directly or through the boxes inside it, and the outlines of those
 * boxes, each padded as `pad` pads what the box holding it holds (`boxRound`
 * in this lane, for every box) and each weighted by how much of it is drawn,
 * from 0 for nothing to 1 for all of it.
 *
 * `hug` says what a box grows from. A settled frame hugs: a box is exactly
 * what it holds at full weight, and keeps the box it was given only when it
 * holds nothing, so the room a box was given is never drawn as empty space
 * round the forms (pattern-equation's space was 593 units wide round
 * 163 units of forms, fold's 48 times its forms' area [measured
 * 2026-09-27T03:22:31+10:00: ai-tmp/ai-probe-spaces.mjs on e98226b]). A drawing
 * between two frames grows each box from the one `interpolateRegions` blended.
 *
 * A box reaches toward an item by the item's weight times how far the item
 * overhangs the box's core, the box before any partly drawn item counts, so
 * the box is a continuous function of every weight and position and does not
 * depend on the order items arrive in. A fading node pulls its box in as it
 * fades; a threshold made the box jump as the node crossed it, 183 units in
 * one drawing of pattern-equation, and the camera with it [measured
 * 2026-09-27T03:23:40+10:00: ai-tmp/ai-probe-window.mjs pattern-equation 120 131
 * on e98226b]. This is the continuous alternative to hysteresis for a
 * visibility cut-off. A node drawn whole is always wholly inside its box and
 * every box holding that one, however the boxes between are fading.
 * Time: O(P + R), P owned items, R regions. Space: O(P + R).
 */
export function fitRegions(
  regions: readonly Region[],
  parents: Readonly<Record<string, string>>,
  contents: Iterable<readonly [string | undefined, readonly [number, number, number, number], number]>,
  hug: boolean,
  pad: BoxPadding = (_holder, edges) => boxRound(edges),
): Region[] {
  type Edges = [number, number, number, number];
  const given = new Map(regions.map((region) => [region.key, region]));
  // A node's padded ink counts in its own box and in every box holding that
  // one, each time at the node's own weight, and a box counts in the box
  // holding it at the box's weight. Counted only through the boxes between,
  // a node drawn whole inside a rule box that was fading out stood outside
  // its space [tested 2026-09-27T04:38:23+10:00: test/rewrite-containment.test.ts,
  // drawing 77 of !(quad 3)].
  const ink = new Map<string, [Edges, number][]>();
  const outlines = new Map<string, [Edges, number][]>();
  const hold = (table: Map<string, [Edges, number][]>, key: string, edges: Edges, weight: number): void => {
    if (weight <= 0) return;
    const held = table.get(key);
    if (held === undefined) table.set(key, [[edges, Math.min(1, weight)]]);
    else held.push([edges, Math.min(1, weight)]);
  };
  for (const [key, edges, weight] of contents) {
    if (key !== undefined && given.has(key)) hold(ink, key, pad(key, edges), weight);
  }
  const remaining = new Map([...given.keys()].map((key) => [key, 0]));
  for (const key of given.keys()) {
    const parent = parents[key];
    if (parent !== undefined && given.has(parent)) remaining.set(parent, remaining.get(parent)! + 1);
  }
  const fitted = new Map<string, Region>();
  const ready = [...remaining].filter(([, count]) => count === 0).map(([key]) => key);
  for (let at = 0; at < ready.length; at++) {
    const key = ready[at]!;
    const region = given.get(key)!;
    const held = [...(ink.get(key) ?? []), ...(outlines.get(key) ?? [])];
    let core: Edges = [region.x, region.y, region.x + region.width, region.y + region.height];
    if (hug) {
      let whole: Edges | null = null;
      for (const [edges, weight] of held) {
        if (weight < 1) continue;
        whole = whole === null ? [...edges] :
          [Math.min(whole[0], edges[0]), Math.min(whole[1], edges[1]), Math.max(whole[2], edges[2]), Math.max(whole[3], edges[3])];
      }
      if (whole !== null) core = whole;
    }
    const box: Edges = [...core];
    for (const [edges, weight] of held) {
      box[0] = Math.min(box[0], core[0] + weight * Math.min(0, edges[0] - core[0]));
      box[1] = Math.min(box[1], core[1] + weight * Math.min(0, edges[1] - core[1]));
      box[2] = Math.max(box[2], core[2] + weight * Math.max(0, edges[2] - core[2]));
      box[3] = Math.max(box[3], core[3] + weight * Math.max(0, edges[3] - core[3]));
    }
    const drawn = { ...region, x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1] };
    fitted.set(key, drawn);
    const parent = parents[key];
    if (parent === undefined || !given.has(parent)) continue;
    for (const [edges, weight] of ink.get(key) ?? []) hold(ink, parent, edges, weight);
    hold(outlines, parent, pad(parent, box), drawn.opacity ?? 1);
    const count = remaining.get(parent)! - 1;
    remaining.set(parent, count);
    if (count === 0) ready.push(parent);
  }
  if (ready.length !== given.size) throw new RangeError("cyclic region containment");
  return regions.map((region) => fitted.get(region.key)!);
}

/** How a lane pads what the box `holder` holds, a drawn item or a box inside it. */
export type BoxPadding = (holder: string, edges: readonly [number, number, number, number]) => Bounds;

/** One settled frame with its outlines sampled and its substitutions phased. */
export interface PreparedFrame extends Omit<Frame, "substitutions"> {
  readonly slots: readonly Slot[];
  readonly substitutions: readonly RouteRecord[];
}

/** One node as it is drawn part way through a step. */
export interface Placement {
  key: string;
  x: number;
  y: number;
  opacity: number;
  points: readonly Point[];
  scale: number;
  fill: string;
  fillOpacity: number;
  border: string;
  borderOpacity: number;
  role: string;
  texts: { text: string; color: string; opacity: number }[];
  active: boolean;
  /** While a source is held: stored ink, the source, then foreground cells. */
  paintLayer?: 0 | 1 | 2;
  control: boolean;
  label: string;
  labelOpacity: number;
  /** Both spellings while an answer caption is entering or leaving. */
  captions?: readonly { readonly text: string; readonly opacity: number }[];
  name?: string;
}

/** Stored ink, a held firing source, then the active expression. */
function paintLayer(node: Placement): number {
  return node.paintLayer ?? Number(node.active);
}

/** The box a node's outline is drawn in, its points being about its centre. */
function nodeBounds(node: Pick<Placement, "x" | "y" | "points">): Bounds {
  const xs = node.points.map(([x]) => x + node.x), ys = node.points.map(([, y]) => y + node.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** One edge as it is drawn part way through a step. */
export interface DrawnEdge {
  /** The node the edge leads into, its child. */
  readonly into: string;
  readonly colorA: string;
  readonly colorB: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly opacity: number;
  /** Retained when a bound hole is hidden under its travelling value. */
  readonly paintLayer?: 0 | 1 | 2;
  /** How far the line is drawn as a held argument's, dotted, from 0 to 1; absent is 0. */
  readonly held?: number;
}

/** A frame part way between two settled ones. */
export interface DrawnFrame {
  readonly nodes: readonly Placement[];
  readonly edges: readonly DrawnEdge[];
  readonly viewport: Viewport;
  readonly stage: { width: number; height: number };
  readonly substitutions: readonly SubstitutionPlacement[];
  readonly redex: {
    opacity: number;
    /** Each node's silhouette, as strong as its node is drawn. */
    shapes: readonly { key: string; x: number; y: number; points: readonly Point[]; color: string; strength: number }[];
  } | null;
  /**
   * Each lambda a fill is crossing into from outside it, as its nodes'
   * silhouettes, lit as the activation glow is and as strong as the crossing:
   * rising while the value travels toward the hole and falling as it lands.
   */
  readonly captures: readonly { key: string; x: number; y: number; points: readonly Point[]; color: string; strength: number }[];
  readonly tray: Tray | null;
  readonly regions: readonly Region[];
  readonly bag?: readonly BagDrawing[];
}

/** Cache ordinary outlines within an owned run and derive read endpoints.
 * A node the run's frames share (`shareFrom` in src/graph-frames.ts) is made
 * one slot, so the frames a page has prepared hold a repeated node once.
 * Time: O(N + (U + H)*S), N nodes, U ordinary shapes, H source handoffs,
 * S shape-sampling cost. The O(U*S) outline cache dies with the run, and a
 * node's slot with its node.
 */
export function framePreparer(): (frame: Frame) => PreparedFrame {
  const shapes = new Map<string, Pick<Slot, "points" | "radius">>();
  const made = new WeakMap<FrameNode, Slot>();
  return (frame) => prepare(frame, (node) => {
    const key = JSON.stringify([node.role, node.width, node.scale ?? 1]);
    let shape = shapes.get(key);
    if (shape === undefined) {
      const points = sampleShape(node.role, node.width, SHAPE_POINTS, node.scale ?? 1);
      shape = { points, radius: Math.max(...points.map(([x, y]) => Math.sqrt(x * x + y * y))) };
      shapes.set(key, shape);
    }
    return shape;
  }, made);
}

/** Sample outlines and phase substitutions. Safe as an Array.map callback. */
export function prepareFrame(frame: Frame): PreparedFrame {
  return framePreparer()(frame);
}

/** Translation preserves node order and outlines; only positions and routes change. */
export function preparePositionedFrame(frame: Frame, original: PreparedFrame): PreparedFrame {
  return prepare(frame, (_node, index) => original.slots[index]!);
}

function prepare(
  frame: Frame,
  outline: (node: FrameNode, index: number) => Pick<Slot, "points" | "radius">,
  made?: WeakMap<FrameNode, Slot>,
): PreparedFrame {
  const substitutions = phasedRoutes(frame);
  const reads = new Map(substitutions.filter(one => one.phase === "source" && one.drawing === undefined)
    .map(one => [one.sourceKey, one]));
  const slots: Slot[] = frame.nodes.map((node, index) => {
    let slot = made?.get(node);
    if (slot === undefined) {
      const { points, radius } = outline(node, index);
      slot = { ...node, points, radius };
      made?.set(node, slot);
    }
    const record = reads.get(node.key);
    if (record?.value !== node.text) return slot;
    // A read's settled endpoint includes the source-to-token handoff. Keeping
    // only the raw palette here made the next transition reset its border
    // from 1 to .3 before the copy flew (minimal-MeTTa, step 23).
    const shown = sourceHandoff(slot, record, 1);
    return { ...slot, points: shown.points, radius: Math.max(...shown.points.map(([x, y]) => Math.hypot(x, y))),
      fill: shown.fill, hollow: false, border: shown.border, borderOpacity: shown.borderOpacity,
      textColor: shown.texts[0]!.color, role: shown.role, active: shown.active, label: shown.label };
  });
  return {
    ...frame,
    substitutions,
    slots,
  };
}

/** A frame's routes with their beats named: the values it reads, the values it carries, and the values it tries. */
export function phasedRoutes(frame: Frame): RouteRecord[] {
  return [
    ...(frame.substitutionSources ?? []).map((record) => ({ ...record, phase: "source" })),
    ...(frame.substitutions ?? []).map((record) => ({ ...record, phase: "transfer" })),
    ...(frame.probes ?? []).map((record) => ({ ...record, phase: "probe" })),
  ];
}

function single(slot: Slot, opacity: number): Placement {
  return {
    key: slot.key,
    x: slot.x,
    y: slot.y,
    opacity,
    points: slot.points,
    scale: slot.scale ?? 1,
    fill: slot.fill,
    fillOpacity: slot.hollow ? 0 : 1,
    border: slot.border,
    borderOpacity: slot.borderOpacity,
    role: slot.role,
    texts: [{ text: slot.text, color: slot.textColor, opacity: 1 }],
    active: slot.active,
    control: slot.control,
    label: slot.label,
    labelOpacity: 1,
    // What a reader cannot see by looking: a label is shortened to fit, so the
    // whole of it travels with the node for the hover to say.
    name: slot.name ?? slot.text,
  };
}

/**
 * Morph one keyed source node into the value it is handing over.
 *
 * The token wears the VALUE'S OWN shape. Every token used to be one rounded
 * pill, so a `+` left its operator's outline, crossed the picture as a pill and
 * landed back in that outline: the frame after the transfer then had nothing to
 * say but the shape coming back, which reads as the same binding being
 * substituted twice [reported 2026-09-03]. With the value's own shape at both
 * ends and in between, the handoff and the arrival are shape no-ops and only
 * the colour and the position travel.
 */
function sourceHandoff(slot: Slot, record: RouteRecord, amount: number): Placement {
  const scale = slot.scale ?? 1;
  const width = scale * Math.max(28, textUnits(record.value) * 7.44 + 14);
  const tokenPoints = sampleShape(record.role ?? "symbol", width, SHAPE_POINTS, scale);
  return {
    key: slot.key,
    x: slot.x,
    y: slot.y,
    opacity: 1,
    // The size the token's label is drawn at, which is the size the node it
    // came out of was drawn at.
    scale: slot.scale ?? 1,
    // Over the TOKEN's points, taking the source's where it has one. Zipping
    // the two instead silently truncates to whichever is shorter: a node
    // sampled at fewer points than the token morphed into a fragment of it.
    points: tokenPoints.map((target, index) => {
      const from = slot.points[index] ?? target;
      return [lerp(from[0], target[0], amount), lerp(from[1], target[1], amount)] as const;
    }),
    fill: lerpColor(slot.fill, record.fill, amount),
    fillOpacity: lerp(slot.hollow ? 0 : 1, 1, amount),
    border: lerpColor(slot.border, "#d29922", amount),
    borderOpacity: lerp(slot.borderOpacity, 1, amount),
    // The value's own role the whole way, so the border and the text keep the
    // treatment the value has at both ends of the journey.
    role: record.role ?? slot.role,
    texts: [
      {
        text: slot.text,
        color: lerpColor(
          slot.textColor,
          record.textColor ?? semanticGlyphColor("symbol"),
          amount,
        ),
        opacity: 1,
      },
    ],
    active: false,
    control: slot.control,
    label: "",
    labelOpacity: 0,
  };
}

/** A node's path between two frames, bowed so two nodes never slide through each other. */
function arc(first: Slot, second: Slot, amount: number): [number, number] {
  const x = lerp(first.x, second.x, amount);
  const y = lerp(first.y, second.y, amount);
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < 1) return [x, y];
  const offset = Math.sin(Math.PI * amount) * Math.min(distance * 0.16, 36);
  return [x + (-dy / distance) * offset, y + (dx / distance) * offset];
}

/** One node becoming another: its outline, its colour, its text and its place. */
function morph(first: Slot, second: Slot, amount: number, travel: number): Placement {
  const [x, y] = arc(first, second, travel);
  const points = first.points.map((source, index) => {
    const target = second.points[index] ?? source;
    return [lerp(source[0], target[0], amount), lerp(source[1], target[1], amount)] as const;
  });
  const texts =
    first.text === second.text
      ? [
          {
            text: second.text,
            color: lerpColor(first.textColor, second.textColor, amount),
            opacity: 1,
          },
        ]
      : [
          { text: first.text, color: first.textColor, opacity: 1 - amount },
          { text: second.text, color: second.textColor, opacity: amount },
        ];
  return {
    key: second.key,
    x,
    y,
    opacity: 1,
    points,
    scale: lerp(first.scale ?? 1, second.scale ?? 1, amount),
    fill: lerpColor(first.fill, second.fill, amount),
    fillOpacity: lerp(first.hollow ? 0 : 1, second.hollow ? 0 : 1, amount),
    border: lerpColor(first.border, second.border, amount),
    borderOpacity: lerp(first.borderOpacity, second.borderOpacity, amount),
    role: amount < 0.5 ? first.role : second.role,
    texts,
    active: amount < 0.5 ? first.active : second.active,
    control: amount < 0.5 ? first.control : second.control,
    label: second.label,
    labelOpacity: first.label === second.label ? 1 : amount,
    ...(first.label === second.label ? {} : { captions: [
      ...(first.label === "" ? [] : [{ text: first.label, opacity: 1 - amount }]),
      ...(second.label === "" ? [] : [{ text: second.label, opacity: amount }]),
    ] }),
    name: second.name ?? second.text,
  };
}

/**
 * How deep a slot sits, counted along its parents.
 *
 * Not the number of dots in its key. A key is an identity that outlives a
 * rewrite, so once a lifted subtree keeps the key it had, the key says who the
 * node is and the parent link says where it sits.
 */
function slotDepth(slot: Slot, byKey: ReadonlyMap<string, Slot>): number {
  let depth = 0;
  let current = slot.parent ?? null;
  while (current !== null && depth <= byKey.size) {
    depth += 1;
    current = byKey.get(current)?.parent ?? null;
  }
  return depth;
}

/** Whether a slot is the root or sits somewhere beneath it. */
function under(slot: Slot, rootKey: string, byKey: ReadonlyMap<string, Slot>): boolean {
  let current: string | null = slot.key;
  let steps = 0;
  while (current !== null && current !== rootKey && steps <= byKey.size) {
    steps += 1;
    current = byKey.get(current)?.parent ?? null;
  }
  return current === rootKey;
}

/**
 * A node with nowhere to go, fading where it stands.
 *
 * Only for a node whose whole form is leaving. When anything above a node
 * survives the rewrite there is a point the node belongs to and `absorb` takes
 * it there; this is what is left when the walk up finds nothing, which is the
 * case of a form being cut off entirely.
 */
function departing(slot: Slot, amount: number): Placement {
  return {
    ...single(slot, leaving(amount)),
    active: false,
    control: slot.control,
  };
}

/**
 * A node its redex takes into the node that redex turns into (`morph`): it
 * travels to where that node stood and fades on the way, at its own size.
 * `(* 1 1)` -> `1` draws both 1s going into the x while the x turns into the
 * answer, where closing everything to a point for the answer to open out of
 * read as the redex squashed away and the answer blown up [reported
 * 2026-09-30 13:52: "it squishes in just to squish back out, rather than
 * morphing to the new result"].
 *
 * It arrives exactly as it goes. Travelling on the whole step while fading on
 * part of it left a node sliding on after it could no longer be seen, which is
 * the same beat spent twice. The caller supplies the settled rewrite origin.
 */
function merge(slot: Slot, anchor: Placement, amount: number, travel: number): Placement {
  const placement = single(slot, leaving(amount));
  placement.x = lerp(slot.x, anchor.x, departed(travel));
  placement.y = lerp(slot.y, anchor.y, departed(travel));
  placement.active = false;
  placement.control = slot.control;
  return placement;
}

/**
 * A node being taken back into a node that stays: `merge`, shrinking on the
 * way, because a node that only slides under its parent at full size reads as
 * passing behind it rather than as being absorbed by it. The caller supplies a
 * surviving parent's placement, or a rewrite origin nothing turns into.
 */
function absorb(slot: Slot, anchor: Placement, amount: number, travel: number): Placement {
  const placement = merge(slot, anchor, amount, travel);
  const scale = shrinking(amount);
  placement.points = slot.points.map(([x, y]) => [x * scale, y * scale] as const);
  return placement;
}

/** Light the stored palette without changing its geometry or the copy clock. */
function lightStored(placement: Placement, slot: Slot, beat: number): void {
  const palette = slot.unfaded;
  if (beat === 0 || palette === undefined) return;
  placement.fill = lerpColor(placement.fill, palette.fill, beat);
  placement.border = lerpColor(placement.border, palette.border, beat);
  placement.borderOpacity = lerp(placement.borderOpacity, palette.borderOpacity, beat);
  placement.texts = placement.texts.map(ink => ({ ...ink, color: lerpColor(ink.color, palette.textColor, beat) }));
}

/**
 * New ink coming out of the node its redex turns into, at its own size,
 * fading in on its way from where that node stood to its own place: the
 * children of an answer the root of which is the redex turning (`morph`).
 */
function unfold(slot: Slot, origin: Slot, amount: number, travel: number): Placement {
  const placement = single(slot, appearing(amount));
  placement.x = lerp(origin.x, slot.x, arrived(travel));
  placement.y = lerp(origin.y, slot.y, arrived(travel));
  return placement;
}

/**
 * New rewrite ink growing out of an origin that stays; copies use bag births.
 * It GROWS, always, and not only when it has somewhere to travel: a version
 * that moved but did not grow was a cross-fade between two pictures, and
 * opening from a point at the origin is what makes it read as produced there.
 */
function emerge(slot: Slot, origin: Slot, amount: number, travel: number): Placement {
  const placement = unfold(slot, origin, amount, travel);
  const scale = growing(amount);
  placement.points = slot.points.map(([x, y]) => [x * scale, y * scale] as const);
  return placement;
}

/** The rewrite glow starts and ends at zero within its existing departure span. */
export function activationStrength(amount: number): number {
  const phase = amount * 1.7;
  return phase <= 0 || phase >= 1 ? 0 : Math.sin(Math.PI * phase);
}

/**
 * The changing expression, as its actual node silhouettes, each drawn where its
 * node is drawn at this point of the step and as strong as it. Drawn where the
 * nodes stood before the step, a form rewritten in place and rearranged, as a
 * `let*` becoming the `let` around a smaller `let*` is, left its whole
 * silhouette behind while its nodes moved away from it, and a node already gone
 * kept its silhouette at the glow's own strength [reported 2026-09-27, the
 * catalog's let* example].
 *
 * The forms are the ones the step says it lights, where it says (`lit`), else
 * the subtree of the shallowest node the step changes. A swallow changes
 * nothing but the parameter the argument lands in, and lighting that alone
 * said nothing of the lambda taking its argument, which is the pair the step
 * is about.
 */
function activationRedex(
  first: PreparedFrame,
  used: ReadonlySet<string>,
  targets: ReadonlyMap<string, Slot>,
  amount: number,
  drawn: ReadonlyMap<string, Placement>,
  lit: readonly string[] = [],
): DrawnFrame["redex"] {
  const opacity = activationStrength(amount);
  if (opacity <= 0) return null;
  const byKey = new Map(first.slots.map((slot) => [slot.key, slot]));
  const roots = lit.filter((key) => byKey.has(key));
  if (roots.length === 0) {
    let root: Slot | null = null;
    let depth = Infinity;
    for (const slot of first.slots) {
      const target = targets.get(slot.key);
      const changed = !used.has(slot.key) || (target !== undefined && target.text !== slot.text);
      const candidate = slotDepth(slot, byKey);
      if (changed && candidate < depth) {
        depth = candidate;
        root = slot;
      }
    }
    if (root === null) return null;
    roots.push(root.key);
  }
  return {
    opacity,
    shapes: first.slots
      // A silhouette inherits its node’s complete fade.
      .filter((slot) => roots.some((root) => under(slot, root, byKey)) && (drawn.get(slot.key)?.opacity ?? 1) > 0)
      .map((slot) => {
        const at = drawn.get(slot.key);
        return at === undefined
          ? { key: slot.key, x: slot.x, y: slot.y, points: slot.points, color: slot.fill, strength: 1 }
          : { key: slot.key, x: at.x, y: at.y, points: at.points, color: slot.fill, strength: at.opacity };
      }),
  };
}

/**
 * The lambdas the bindings on this drawing are carrying a value into from
 * outside them (`SubstitutionPlacement.captures`), each as the silhouettes of
 * its nodes where they are drawn now, as strong as the crossing: nothing before
 * the value sets out or after it lands, most while it is halfway there.
 */
function captureGlows(
  first: PreparedFrame,
  placements: readonly SubstitutionPlacement[],
  drawn: ReadonlyMap<string, Placement>,
): DrawnFrame["captures"] {
  const shapes: DrawnFrame["captures"][number][] = [];
  for (const placement of placements) {
    if (placement.captures === undefined) continue;
    const strength = Math.sin(Math.PI * placement.progress) * placement.opacity;
    if (strength <= 0) continue;
    const [cell, scope] = placement.captures;
    for (const slot of first.slots) {
      const at = slot.at ?? [];
      if (slot.cell !== cell || at.length < scope.length || !scope.every((step, depth) => at[depth] === step)) continue;
      const node = drawn.get(slot.key);
      if (node === undefined || node.opacity <= 0) continue;
      shapes.push({ key: JSON.stringify([placement.sourceKey, placement.targetKey, slot.key]), x: node.x, y: node.y, points: node.points, color: slot.fill, strength: strength * node.opacity });
    }
  }
  return shapes;
}

/**
 * Every frame between two settled ones.
 *
 * `travel` is how far a form has MOVED, which is a separate law. It may
 * overshoot and come back, so a form arrives with give in it rather than
 * stopping dead. Everything else here -- opacity, colour, how far one outline
 * has become another -- keeps `amount`, because overshooting any of those means
 * nothing. Defaulting to `amount` keeps a caller that has only one clock
 * working exactly as before.
 *
 * `grid` is where the run's drawings of this step fall about `amount`, which a
 * hole is held to giving way behind (src/substitution.ts `opened`); without
 * one a hole gives way as far as it is covered, as between drawings no one
 * paces.
 */
export function interpolate(
  first: PreparedFrame,
  second: PreparedFrame,
  amount: number,
  motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
  travel: number = amount,
  camera?: Viewport,
  grid?: DrawingGrid,
): DrawnFrame {
  const bindingAmount = amount;
  const transfer = second.substitutions.some(record => record.phase === "transfer" && record.drawing);
  if (transfer) { amount = Math.min(1, amount * 3); travel = amount; }
  const viewport: Viewport = {
    panX: lerp(first.viewport.panX, second.viewport.panX, amount),
    panY: lerp(first.viewport.panY, second.viewport.panY, amount),
    scale: lerp(first.viewport.scale, second.viewport.scale, amount),
  };
  const firstByKey = new Map(first.slots.map((slot) => [slot.key, slot]));
  const secondByKey = new Map(second.slots.map((slot) => [slot.key, slot]));
  const used = new Set<string>();
  const matches = new Map<string, Slot>();
  const sourceHandoffs = new Map<string, RouteRecord>();
  for (const record of second.substitutions) {
    if (record.phase === "source" && record.sourceKey !== "" && record.drawing === undefined) {
      sourceHandoffs.set(record.sourceKey, record);
    }
  }
  // Births copy geometry by recorded parent and atom path. Sharing a parent
  // does not consume it for the next child: every child is born on this clock.
  // Time/space: O(N + B), nodes in the two frames and recorded births.
  const byCell = new Map<string, Map<string, Slot>>();
  for (const slot of first.slots) {
    const cells = byCell.get(slot.cell ?? "") ?? new Map<string, Slot>();
    cells.set((slot.at ?? []).join(), slot); byCell.set(slot.cell ?? "", cells);
  }
  const roots = new Map(second.slots.filter(slot => (slot.at ?? []).length === 0).map(slot => [slot.cell, slot]));
  const births = new Map(bagCopies(second.bag).map(one => [one.cell, one]));
  const fired = new Set(second.bag?.fired?.map(one => one.cell));
  const copies = new Map<string, { source: Slot; root: Slot; into: Slot }>();
  const copiedSources = new Set<string>();
  for (const slot of second.slots) {
    // A carried subtree already has its origin. Birth marks do not replace
    // the identity which, for example, carries each superpose operand out.
    if (firstByKey.has(slot.key)) continue;
    const birth = births.get(slot.cell ?? "");
    if (birth === undefined) continue;
    const source = byCell.get(birth.from), root = source?.get("");
    const into = roots.get(slot.cell);
    if (source === undefined || root === undefined || into === undefined) continue;
    const stood = source.get((slot.at ?? []).join());
    if (stood === undefined) continue;
    copies.set(slot.key, { source: stood, root, into });
    if (!secondByKey.has(stood.key)) { used.add(stood.key); copiedSources.add(stood.key); }
  }
  /**
   * Whether this node may be paired, or is busy being a token.
   *
   * Only for the transition it hands off IN. A node that handed off in the
   * PREVIOUS transition has done so: the token is away travelling and the node
   * is a node again. Excluding it here as well made a call's own argument enter
   * from nothing on the transfer beat, and the edges holding it fade with it
   * [reported 2026-09-02].
   */
  const available = (previous: Slot): boolean =>
    !used.has(previous.key) && sourceHandoffs.get(previous.key)?.value !== previous.text;
  const retain = (slot: Slot, previous: Slot): void => {
    matches.set(slot.key, previous);
    used.add(previous.key);
  };

  // A node both frames draw under one key is one node, whatever its text now
  // says: the run decided that, where each node went and which form a rewrite
  // turned into (src/graph-frames.ts `carryOver` and `rekey`). A leaf gathered
  // into a list's first position becomes its folded head, keeping its key.
  // Refusing that pairing also drew lib_random's promoted leaf twice, with
  // one edge naming two outlines [tested 2026-09-29T00:31:22+10:00:
  // ai-tmp/ai-bag-evidence/ai-border-counterexample.json, drawing 5538].
  // Kept only where the text was unchanged, and paired by look
  // before the rest, the `let*` a step rewrote into a `let` was claimed by the
  // new inner `let*` for its old text, which then stood where the form had been
  // while the `let` grew out of nothing above it [reported 2026-09-27, the
  // catalog's let* example].
  for (const slot of second.slots) {
    if (copies.has(slot.key)) continue;
    const previous = firstByKey.get(slot.key);
    if (previous !== undefined && available(previous)) {
      retain(slot, previous);
    }
  }

  // Other reparented subtrees wait for their obsolete parent to collapse. Chaining
  // phases follows d3-transition v3.0.1 src/transition/transition.js; here the
  // clock is sampled, so seeking in either direction gives the same drawing.
  // Time and space: O(N + E), one traversal of the destination forest.
  const children = new Map<string | null, Slot[]>();
  for (const slot of second.slots) {
    const parent = slot.parent ?? null;
    const siblings = children.get(parent) ?? [];
    siblings.push(slot); children.set(parent, siblings);
  }
  const groups = new Map<string, string>();
  const promotedRoots = new Set((second.promotions ?? []).map(one => one.value));
  const rising = new Map<string, string>();
  const queue = [...(children.get(null) ?? [])];
  for (let index = 0; index < queue.length; index++) {
    const slot = queue[index]!;
    const old = matches.get(slot.key);
    const rise = promotedRoots.has(slot.key) ? slot.key : rising.get(slot.parent ?? "");
    if (rise !== undefined && old !== undefined) rising.set(slot.key, rise);
    const inherited = groups.get(slot.parent ?? "");
    if (inherited !== undefined) groups.set(slot.key, inherited);
    else if (old?.parent != null && !used.has(old.parent) && firstByKey.has(old.parent)) groups.set(slot.key, slot.key);
    for (const child of children.get(slot.key) ?? []) queue.push(child);
  }
  const afterDeparture = (value: number): number => Math.max(0, (value - DEPARTURE) / (1 - DEPARTURE));
  const phase = (key: string): number => groups.has(key) && !rising.has(key) ? afterDeparture(amount) : amount;
  // Rebase both sampled clocks continuously. Gating travel at DEPARTURE
  // would jump when the spring clock was already ahead of the progress clock.
  const promotedTravel = amount <= DEPARTURE ? 0 : afterDeparture(amount) * travel / amount;
  // Which node's arc each surviving node rides. A node that kept its parent
  // moves in that parent's frame, and so on up to the first node that did not,
  // so a form bows along one arc as one block rather than each node along an
  // arc of its own. Bowed separately, a form whose settled layout changes by a
  // shift or a scale of its parts came apart mid-step: two-spaces' stored
  // `(item away)` by 4.7 units [reported 2026-09-27]. Linear blending is the
  // same in either frame, so only the bow moves. This is what nested layout
  // animation does to keep a child undistorted inside a moving parent: the
  // child is projected through its parent's box rather than animated on its
  // own [source: https://motion.dev/docs/react-layout-animations, "Fixing child
  // distortion during layout animations"]. A promoted subtree already rides its
  // own root, on its own clock, above.
  const bows = new Map<string, string>();
  for (const slot of queue) {
    const old = matches.get(slot.key);
    if (old === undefined || groups.has(slot.key)) continue;
    const parent = slot.parent ?? null;
    const parentWas = parent === null ? undefined : matches.get(parent);
    const kept = parent !== null && parentWas !== undefined && old.parent === parentWas.key && !groups.has(parent);
    bows.set(slot.key, kept ? (bows.get(parent) ?? parent) : slot.key);
  }

  const bySecond = new Map<string, Placement>();
  const byFirst = new Map<string, Placement>();
  const handoffs = outgoingSubstitutionTargets(first.substitutions, second.substitutions);
  const nodes: Placement[] = [];
  const emerges = first.emerges ?? {};
  // Which node stands where a departing one used to. `emerges` is keyed by the
  // arriving node and valued by the node it was produced from, so reversing it
  // says, for a node that is going, what took its place.
  // A whole subtree can name the same origin, and only one of them can stand
  // where it stood. The ROOT of what replaced it does -- a rewrite glues its
  // replacement in at one place -- so the shallowest arrival wins, by its own
  // path inside its term. Keeping whichever came last instead made the answer
  // depend on the order the map happened to be in, and that order is not
  // preserved: the same map read back from a recorded run is sorted, so the two
  // renderers absorbed a departing node into different nodes and drew it in
  // different places [reported 2026-09-06, frames 297 to 304].
  const depth = (key: string): number => secondByKey.get(key)?.at?.length ?? Infinity;
  const shallowest = new Map<string, string>();
  for (const [arriving, origin] of Object.entries(emerges)) {
    if (!secondByKey.has(arriving)) continue;
    const standing = shallowest.get(origin);
    if (
      standing === undefined ||
      depth(arriving) < depth(standing) ||
      (depth(arriving) === depth(standing) && byCodePoint(arriving, standing) < 0)
    ) {
      shallowest.set(origin, arriving);
    }
  }
  // The root of what a rewrite made anew takes the place of the redex root the
  // step consumes as that one node turning into it (`morph`): its outline,
  // colour, label and place change at full strength, the redex's other nodes
  // go into it (`merge`) and the answer's other nodes come out of it
  // (`unfold`), so the redex does not close to a point for the answer to open
  // out of [reported 2026-09-30 13:52: "it squishes in just to squish back
  // out, rather than morphing to the new result"]. A root the next frame
  // keeps, a root inside a promoted call, and an answer drawn before are each
  // drawn as what they are.
  const promotedRedexes = (second.promotions ?? []).map(one => one.redex);
  const turningFrom = new Map<string, Slot>();
  const turnsInto = new Map<string, string>();
  for (const [origin, arriving] of shallowest) {
    const root = firstByKey.get(origin);
    if (root === undefined || secondByKey.has(origin) || used.has(origin) || sourceHandoffs.has(origin) ||
      matches.has(arriving) || copies.has(arriving) || promotedRedexes.some(redex => under(root, redex, firstByKey))) continue;
    turningFrom.set(arriving, root);
    turnsInto.set(origin, arriving);
  }
  for (const slot of second.slots) {
    const copy = copies.get(slot.key);
    if (copy !== undefined) {
      const firing = fired.has(slot.cell ?? ""), moved = firing ? firingTravel(amount) : travel;
      const source = firing ? { ...copy.source, ...copy.source.unfaded } : copy.source;
      const placement = morph(source, slot, firing ? moved : amount, moved);
      if (firing) placement.opacity = Math.min(1, amount * 2);
      const [x, y] = arc(copy.root, copy.into, moved);
      placement.x = x + lerp(copy.source.x - copy.root.x, slot.x - copy.into.x, moved);
      placement.y = y + lerp(copy.source.y - copy.root.y, slot.y - copy.into.y, moved);
      bySecond.set(slot.key, placement);
      if (!secondByKey.has(copy.source.key) && !byFirst.has(copy.source.key)) byFirst.set(copy.source.key, placement);
      nodes.push(placement);
      continue;
    }
    const previous = matches.get(slot.key);
    // A node handing its value off is the SAME node either side of the beat,
    // and is drawn once: as itself turning into the token. Without this it is
    // drawn twice -- the handoff at full strength and this arriving copy fading
    // in from nothing -- and the edges, which are looked up by the arriving
    // key, fade in with the copy. The line joining a call to its own argument
    // then vanishes for a frame and creeps back over the next several
    // [reported 2026-09-06, `!(fact 3)`, drawing 1 of 342: 13 edges where the
    // settled frame either side has 14].
    const standing = previous === undefined ? firstByKey.get(slot.key) : undefined;
    const handing = standing === undefined ? undefined : sourceHandoffs.get(standing.key);
    if (standing !== undefined && handing !== undefined && handing.value === standing.text) {
      const placement = sourceHandoff(standing, handing, amount);
      used.add(standing.key);
      bySecond.set(slot.key, placement);
      byFirst.set(standing.key, placement);
      nodes.push(placement);
      continue;
    }
    const origin =
      previous !== undefined ? undefined : firstByKey.get(emerges[slot.key] ?? "\u0000");
    const turning = previous === undefined ? turningFrom.get(slot.key) : undefined;
    const placement =
      previous !== undefined
        ? morph(previous, slot, phase(slot.key), groups.has(slot.key) && !rising.has(slot.key) ? promotedTravel : travel)
        : turning !== undefined
          ? morph(turning, slot, amount, travel)
          : origin !== undefined
            ? (turnsInto.has(origin.key) ? unfold : emerge)(slot, origin, amount, travel)
            : single(slot, amount);
    if (turning !== undefined) {
      used.add(turning.key);
      byFirst.set(turning.key, placement);
    }
    const group = rising.get(slot.key) ?? groups.get(slot.key);
    if (previous !== undefined && group !== undefined) {
      const root = secondByKey.get(group)!;
      const was = matches.get(group)!;
      const distance = rising.has(slot.key) ? travel : promotedTravel;
      const [x, y] = arc(was, root, distance);
      placement.x = x + lerp(previous.x - was.x, slot.x - root.x, distance);
      placement.y = y + lerp(previous.y - was.y, slot.y - root.y, distance);
      if (rising.has(slot.key)) {
        // Width reservations cross the promotion before layout. Keeping this
        // end fixed also protects its own glyph and outline from interpolation
        // scale; the obsolete call is the side that changes shape.
        placement.points = previous.points;
        placement.scale = previous.scale ?? 1;
      }
    } else if (previous !== undefined) {
      const bow = bows.get(slot.key);
      if (bow !== undefined && bow !== slot.key) {
        const root = secondByKey.get(bow)!;
        const was = matches.get(bow)!;
        const [x, y] = arc(was, root, travel);
        placement.x = x + lerp(previous.x - was.x, slot.x - root.x, travel);
        placement.y = y + lerp(previous.y - was.y, slot.y - root.y, travel);
      }
    }
    const obsolete = handoffs.get(slot.key);
    if (previous !== undefined && previous.text === obsolete) {
      placement.texts = placement.texts.filter((text) => text.text !== obsolete);
    }
    bySecond.set(slot.key, placement);
    if (previous !== undefined) byFirst.set(previous.key, placement);
    nodes.push(placement);
  }
  const replacements = new Map<string, Placement>();
  for (const [origin, arriving] of shallowest) {
    replacements.set(origin, bySecond.get(arriving) as Placement);
  }

  /**
   * The point a departing node belongs to, or null if it has none.
   *
   * A rewrite glues its replacement in at ONE place, and everything the rewrite
   * consumed belongs to that place. So a node that is leaving looks up its own
   * parent chain for the first node that is still on screen -- one that
   * survived into this frame, or one that a new node was produced from -- and
   * that supplies its destination. A rewrite origin supplies its settled
   * position, not its replacement's moving placement, unless the origin is
   * itself turning into its replacement (`turnsInto`), where what goes into it
   * follows it as it is drawn: a node converging on where the root stood
   * would gather where nothing is once the layout moves. The walk starts at
   * the node itself, so the root is consumed where it stood.
   *
   * Nothing above it surviving means the whole form is being cut off, and then
   * there is no point to travel to and `departing` fades it.
   */
  const anchor = (slot: Slot): Placement | null => {
    let current: Slot | undefined = slot;
    let steps = 0;
    while (current !== undefined && steps <= firstByKey.size) {
      if (turnsInto.has(current.key)) return byFirst.get(current.key) ?? null;
      const replacement = replacements.get(current.key);
      if (replacement !== undefined) {
        const promoted = firstByKey.get(replacement.key);
        if (promoted === undefined || promoted.key === current.key || !under(promoted, current.key, firstByKey)) return single(current, 1);
        if (current.parent == null) return single(current, 1);
      }
      if (used.has(current.key)) return byFirst.get(current.key) ?? null;
      const parentKey: string | null = current.parent ?? null;
      current = parentKey === null ? undefined : firstByKey.get(parentKey);
      steps += 1;
    }
    return null;
  };

  // A recorded promotion has one fixed destination. The obsolete call's root
  // morphs into the value's settled geometry under its own key while the
  // value rises over it, and the call's other nodes go into that root as
  // consumed nodes go into a redex turning into its answer (`merge`), so the
  // call does not close into a pile of copies of the value's outline
  // [reported 2026-09-30 13:52: "it squishes in just to squish back out"]; no
  // correspondence between the discarded children and the value's children is
  // inferred.
  // Time: O(N P h), N old nodes, P promotions, h ancestor depth. Space: O(N).
  const retiring = new Map<string, { readonly call: Slot; readonly placement: Placement }>();
  for (const promotion of second.promotions ?? []) {
    const target = secondByKey.get(promotion.value);
    const call = firstByKey.get(promotion.redex);
    if (target === undefined || call === undefined || !matches.has(target.key)) continue;
    const placement = { ...morph(call, target, amount, travel), key: call.key, opacity: 1 - amount };
    for (const slot of first.slots) {
      if (!used.has(slot.key) && under(slot, promotion.redex, firstByKey)) retiring.set(slot.key, { call, placement });
    }
  }
  // Each node absorbed into another node's place, by the key of that node.
  const absorbedInto = new Map<string, string>();
  for (const slot of first.slots) {
    if (used.has(slot.key)) continue;
    const handoff = sourceHandoffs.get(slot.key);
    if (handoff !== undefined && handoff.value === slot.text) {
      const placement = sourceHandoff(slot, handoff, amount);
      byFirst.set(slot.key, placement);
      nodes.push(placement);
      continue;
    }
    const settled = retiring.get(slot.key);
    const target = settled === undefined ? anchor(slot) : null;
    const placement = settled !== undefined
      ? settled.call.key === slot.key ? settled.placement : merge(slot, settled.placement, amount, travel)
      : target === null ? departing(slot, amount)
        : (turningFrom.has(target.key) ? merge : absorb)(slot, target, amount, travel);
    // What goes into a node paints beneath it, a redex turning into its answer included.
    const into = settled !== undefined ? settled.call.key : target?.key;
    if (into !== undefined && into !== slot.key) absorbedInto.set(slot.key, into);
    byFirst.set(slot.key, placement);
    nodes.push(placement);
  }

  // A value travelling as its own drawing hides the hole it comes over, as
  // far as it covers it, and, as it lands, the nodes it lands as, until it
  // has become them. Done
  // before the edges are, because an edge is drawn as present as its fainter
  // end: masked after, the edges inside a compound value arriving were drawn
  // at full strength while the nodes they join were still hidden behind the
  // travelling copy, twice over.
  // An edge with only one end hidden joins the value to what holds it, the
  // call's line to its own argument, and keeps that end's strength from before
  // it was hidden: dropped with the hole, the line blinked out while the value
  // was prepared over it [tested 2026-09-27T03:05:04+10:00: test/frames.test.ts "a line joining two nodes
  // that stay never blinks out", a-recursive-call step 2].
  const unmasked = new Map<string, number>();
  const hide = (node: Placement, share: number): void => {
    if (!unmasked.has(node.key)) unmasked.set(node.key, node.opacity);
    node.opacity *= share;
  };
  const substitutions = interpolateSubstitutions(first.substitutions, second.substitutions, bindingAmount, motion, true);
  // The same bindings at the run's drawings before this one, which a hole
  // gives way behind (`opened`).
  const earlier = (grid?.earlier ?? []).map((at) => new Map(
    interpolateSubstitutions(first.substitutions, second.substitutions, at, motion, true).map((one) => [routeKey(one), one] as const)));
  const motions = bagMotion(first.bag, second.bag, bindingAmount);
  const moving = new Map(motions.map(one => [one.cell, one]));
  const slots = new Map([...first.slots, ...second.slots].map(slot => [slot.key, slot]));
  const units = new Map<string, number>();
  for (const slot of [...first.slots, ...second.slots]) {
    if ((slot.at ?? []).length === 0 && slot.cell !== undefined) units.set(slot.cell, NODE_H * (slot.scale ?? 1));
  }
  // Tokens and their holes use the same raised coordinates throughout landing.
  for (const node of nodes) {
    const cell = slots.get(node.key)?.cell;
    if (cell !== undefined) node.y -= (moving.get(cell)?.lift ?? 0) * (units.get(cell) ?? NODE_H);
  }
  const here = new Map(nodes.map(node => [node.key, node]));
  // A hole is its node and everything under it: a rest pattern's gap holds
  // the marker and the variable a landing run covers, and hiding the gap's own
  // node alone left the line into its variable hanging from nothing.
  const holeOf = (key: string): Placement[] => {
    const hole = first.slots.find(slot => slot.key === key);
    if (hole === undefined) return here.has(key) ? [here.get(key) as Placement] : [];
    return first.slots
      .filter(slot => slot.key === key || (slot.cell === hole.cell && beneath(slot.at ?? [], hole.at ?? [])))
      .flatMap(slot => here.get(slot.key) ?? []);
  };
  // A landing opens only where what lands differs from what stands there, by
  // the text its drawing puts at the same place under it: a copy a `match`
  // lays over its pattern leaves the constants it agrees with standing and
  // opens each variable, and a variable's hole, which differs whole, opens
  // whole, as it always has [reported 2026-09-28: the copy "should mvoe to the
  // part of the match, where it would do liek structural matching and like go
  // on top of it", "with the variable ... reizing itself"].
  const openedBy = (placement: (typeof substitutions)[number]): Placement[] => {
    const hole = first.slots.find(slot => slot.key === placement.targetKey);
    if (hole === undefined || placement.drawing === undefined) return holeOf(placement.targetKey);
    const lands = new Map(placement.drawing.target.ink.flatMap((ink) => ink.kind === "text" ? [[ink.key, ink.text] as const] : []));
    const depth = (hole.at ?? []).length;
    return first.slots
      .filter(slot => slot.key === hole.key || (slot.cell === hole.cell && beneath(slot.at ?? [], hole.at ?? [])))
      .filter(slot => lands.get(`t:${(slot.at ?? []).slice(depth).join(".")}`) !== slot.text)
      .flatMap(slot => here.get(slot.key) ?? []);
  };
  // Where a value that landed on the step before stands now it has landed: the
  // hole's place, or its record's (`RouteRecord.landingCell`, `landingPath`), a
  // run on the middle of its siblings; undefined while any of them is undrawn.
  const landedAt = (record: RouteRecord): { readonly x: number; readonly y: number } | undefined => {
    if (record.targetPath === undefined) return undefined;
    const landingCell = record.landingCell ?? record.into;
    const roots = spanPaths(record.landingPath ?? record.targetPath, record.landingRun).map((one) => one.join());
    const landed = second.slots
      .filter(slot => slot.cell === landingCell && roots.includes((slot.at ?? []).join()))
      .flatMap(slot => here.get(slot.key) ?? []);
    if (landed.length === 0 || landed.length !== roots.length) return undefined;
    const xs = landed.map(node => node.x);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: landed.reduce((sum, node) => sum + node.y, 0) / landed.length };
  };
  // A fill leaving a hole a run landed in leaves from the run: the bound term
  // replaces the gap with the run's siblings, so the gap's own node is going,
  // drawn into its parent, and the fill's yellow followed it there as a pair
  // of empty rings beside the list [measured 2026-10-01T01:17:44+10:00: the
  // tour's graph drawing 912]. A hole a single value fills keeps its key into
  // the bound term, so its fill already leaves from the value.
  const runsLanded = new Map(second.substitutions.length > 0 ? [] : first.substitutions.flatMap((record) => {
    if (record.landingRun === undefined) return [];
    const at = landedAt(record);
    return at === undefined ? [] : [[record.targetKey, at] as const];
  }));
  for (const placement of substitutions) {
    if (!placement.drawing) continue;
    const source = runsLanded.get(placement.sourceKey) ?? here.get(placement.sourceKey), target = here.get(placement.targetKey);
    if (source) Object.assign(placement, { originX: source.x, originY: source.y });
    if (target) Object.assign(placement, { targetX: target.x, targetY: target.y });
    // A hole stands as it rests until the value arriving in it covers it, and
    // gives way only as far as it is covered, so it is gone under the value as
    // it lands (`covered`); hidden as the destination was shaped, it stood as
    // an empty yellow ring while the value was still on its way [reported
    // 2026-09-30: "why is it gone yellow? and just empty"].
    if (transfer && target) {
      const back = earlier.map((routes) => {
        const then = routes.get(routeKey(placement));
        return then === undefined || tokenOpacityOf(then) <= 0 ? null : then.progress;
      });
      for (const node of openedBy(placement)) hide(node, 1 - opened({ ...placement, earlier: back }, nodeBounds(node), undefined, grid?.left));
    }
    if (second.substitutions.length === 0) {
      // The hole a value was carried into ended the step before hidden under
      // the value, and a hole the rewrite then replaces stays hidden while it
      // leaves: shown again, runtime's $result came back at full strength on
      // the first drawing after the value had landed on it [measured
      // 2026-09-27T04:07:01+10:00: ai-tmp/ai-probe-keys.mjs runtime 283 289].
      // So with the parts under it whether or not its own node is still
      // drawn: a rest pattern's gap a run replaces is drawn into its parent,
      // and its variable, asked for only through the gap, came back at full
      // strength with the line into it [measured 2026-10-01T15:37:04+10:00:
      // ai-tmp/ai-probe-edge.mjs on 873b619, fitted carry siblings step 3,
      // $rest].
      for (const node of openedBy(placement)) if (!secondByKey.has(node.key)) hide(node, 0);
      const record = first.substitutions.find(record =>
        record.targetKey === placement.targetKey && record.sourceKey === placement.sourceKey);
      if (record?.targetPath === undefined) continue;
      const landingCell = record.landingCell ?? record.into;
      const landingPath = record.landingPath ?? record.targetPath;
      const landed = landedAt(record);
      if (landed !== undefined) Object.assign(placement, { targetX: landed.x, targetY: landed.y });
      // The value hands over to the nodes it landed as (`handover`): they rise
      // under the copy, drawn as the step settles on them, and the copy then
      // fades from over them. Morphed from its hole instead, a node showed its
      // hole's outline through the copy, and let-star's `$x` and `3` fell to a
      // quarter strength in the middle of the step after they landed [measured
      // 2026-09-28T15:07:22+10:00: ai-tmp/ai-space-shape/ai-faint.mjs,
      // drawings 110 to 130]. Each node rises through `hide`, so a line
      // joining the value to what holds it keeps its strength meanwhile; a
      // node the landing leaves as it stood, a constant of a pattern the copy
      // agreed with, was never opened and stays as it is.
      const { landed: risen, copy } = handover(bindingAmount);
      Object.assign(placement, { tokenOpacity: copy });
      for (const slot of second.slots) {
        if (slot.cell !== landingCell || !beneathSpan(slot.at ?? [], [], landingPath, record.landingRun)) continue;
        const node = here.get(slot.key);
        if (node === undefined) continue;
        if (firstByKey.get(slot.key)?.text === slot.text) continue;
        Object.assign(node, single(slot, 1), { x: node.x, y: node.y });
        hide(node, risen);
      }
    }
  }
  // The source releases over the whole step. A substitution can finish its
  // layout in the first third, but that clock must not end the held light or
  // lower its paint layer early [tested 2026-09-30T02:09:30+10:00:
  // test/rule-firing.test.ts, every recorded firing's release samples].
  const lights = firingLights(first.bag, second.bag, bindingAmount);
  if (lights.size > 0) {
    // `active` marks a head, not its descendants. The whole active expression
    // and the recorded travelling copies stay in front of the held source.
    const foreground = new Set([
      ...[...first.slots, ...second.slots].filter(slot => slot.active).map(slot => slot.cell),
      ...[...(first.bag?.fired ?? []), ...(second.bag?.fired ?? [])].map(copy => copy.cell),
    ]);
    for (const node of nodes) {
      const slot = slots.get(node.key);
      if (slot !== undefined) lightStored(node, slot, lights.get(slot.cell ?? "") ?? 0);
      node.paintLayer = foreground.has(slot?.cell) ? 2 : lights.has(slot?.cell ?? "") ? 1 : 0;
    }
  }
  const shapes = new Map<string, BagDrawing["shapes"][number][]>();
  for (const node of nodes) {
    const slot = slots.get(node.key), cell = slot?.cell;
    if (cell === undefined || !moving.has(cell)) continue;
    const held = shapes.get(cell) ?? [];
    held.push({ key: node.key, at: slot?.at ?? [], surface: true, opacity: node.opacity,
      path: `M${node.points.map(([x, y]) => `${number(x)} ${number(y)}`).join("L")}Z`,
      x: node.x, y: node.y, bounds: nodeBounds(node) });
    shapes.set(cell, held);
  }
  const bag = motions.flatMap(one => {
    const ink = shapes.get(one.cell);
    return ink === undefined ? [] : [{ ...one, shapes: ink, unit: units.get(one.cell) ?? NODE_H }];
  });
  const edges: DrawnEdge[] = [];
  const firstEdges = new Map(first.edges.map((edge) => [edge.key, edge] as const));
  const retained = new Set<string>();
  const heldOf = (edge: FrameEdge | null | undefined): number => (edge?.held === true ? 1 : 0);
  /**
   * Draw one line from `a` to `b`, as strong as its fainter end and its own
   * presence, and as held as `held` says, from `a`'s border to `b`'s: two
   * outlines overlapping along it leave nothing of it to draw.
   */
  const line = (
    a: { readonly x: number; readonly y: number; readonly strength: number; readonly points: readonly Point[] },
    b: Placement,
    colorA: string,
    colorB: string,
    presence: number,
    held: number,
    covers: readonly Placement[] = [],
  ): void => {
    const opacity = Math.min(a.strength, b.opacity, presence);
    if (opacity <= 0) return;
    const clipped = clipCoveredLine(a, b, covers);
    if (clipped === null) return;
    const [x1, y1, x2, y2] = clipped.ends;
    edges.push({
      into: clipped.cover === undefined ? b.key : covers[clipped.cover]!.key,
      colorA, colorB, x1, y1, x2, y2, opacity,
      ...(b.paintLayer === undefined ? {} : { paintLayer: b.paintLayer }),
      ...(held > 0 ? { held } : {}),
    });
  };
  // One end of a line's colour, blended from the line the frame before drew
  // into this child to this frame's by `moved`, and lit as its parent's cell
  // fires (`firingLights`), toward the palette it has unfaded. A line both
  // frames draw is lit as a new one is: drawn at its resting palette alone, a
  // stored equation's lines stayed receded while its nodes lit halfway, since
  // 8bdf76a kept every line the two frames share [assumed
  // 2026-10-06T14:23:09+11:00, not run on this commit: test/rule-firing.test.ts
  // "each stored equation holds below active while its unchanged lifted copy
  // leaves", ordinary, recursive and alternatives].
  const edgeColor = (before: FrameEdge, edge: FrameEdge, moved: number, end: "colorA" | "colorB"): string => {
    const blend = (from: string, to: string): string => before === edge ? to : lerpColor(from, to, moved);
    const resting = blend(before[end], edge[end]);
    const light = lights.get(slots.get(edge.a)?.cell ?? "") ?? 0;
    if (light === 0 || edge.unfaded === undefined) return resting;
    return lerpColor(resting, blend(before.unfaded?.[end] ?? before[end], edge.unfaded[end]), light);
  };
  const push = (
    edge: FrameEdge,
    a: Placement | undefined,
    b: Placement | undefined,
    presence: number,
    held: number,
  ): void => {
    if (a === undefined || b === undefined) return;
    const joining = unmasked.has(a.key) !== unmasked.has(b.key);
    const strength = (node: Placement): number => (joining ? unmasked.get(node.key) ?? node.opacity : node.opacity);
    line({ x: a.x, y: a.y, strength: strength(a), points: a.points }, { ...b, opacity: strength(b) },
      edgeColor(edge, edge, 1, "colorA"), edgeColor(edge, edge, 1, "colorB"), presence, held);
  };
  // A line is the line INTO the node it leads to, and in a tree a node has one
  // parent, so a node a step gives a new parent keeps its one line, whose parent
  // end travels from where the old parent is drawn to where the new one is.
  // Keyed by both ends instead, the old line faded out and the new one faded in
  // while every node moved, and the middle of a `let*` expanding drew `$x`
  // hanging from the list it was leaving and from the `let` it was going to at
  // once [reported 2026-09-27, drawing 11 of the catalog's let* example]. This
  // is how a tree's links are animated when its nodes change parents: each link
  // is keyed by its child, and its source moves [source:
  // https://observablehq.com/@d3/tree-transitions, the `link` join keyed by
  // `d.target.id`]. The end moves on the child's own clock, `phase`, so a child
  // reparented without a recorded value promotion stays joined to its old
  // parent until that parent has gone. Recorded promotions rise throughout
  // the step, with their retiring redex underneath them.
  const into = (frame: Frame): Map<string, FrameEdge | null> => {
    const found = new Map<string, FrameEdge | null>();
    for (const edge of frame.edges) found.set(edge.b, found.has(edge.b) ? null : edge);
    return found;
  };
  const intoFirst = into(first);
  const intoSecond = into(second);
  for (const edge of second.edges) {
    const origin = emerges[edge.b];
    // Only the root replacing a consumed node inherits its argument port.
    // A surviving origin is a copy, and the replacement's descendants are
    // new connections. Identity is recorded, never inferred from spelling.
    const replacement = origin !== undefined && !secondByKey.has(origin) &&
      !firstByKey.has(edge.b) && shallowest.get(origin) === edge.b ? origin : undefined;
    const same = firstEdges.get(edge.key);
    const before = same ?? intoFirst.get(replacement ?? edge.b);
    const child = bySecond.get(edge.b);
    const was = before == null ? undefined : byFirst.get(before.a);
    const now = bySecond.get(edge.a);
    if (
      before != null && (same !== undefined || intoSecond.get(edge.b) === edge) &&
      child !== undefined && (replacement !== undefined || byFirst.get(before.b) === child) &&
      was !== undefined && now !== undefined && !retained.has(before.key)
    ) {
      retained.add(before.key);
      const moved = phase(edge.b);
      // Retention fixes the stroke's presence at one; node entrance/departure
      // alpha cannot fade a connection both frames draw. A carried drawing
      // still owns the internal ink it masks, while its outside joining edge
      // remains visible. The same attribute tween principle as D3 v3.0.1:
      // https://github.com/d3/d3-transition/blob/v3.0.1/src/transition/attr.js
      const joining = unmasked.has(now.key) !== unmasked.has(child.key);
      const strength = (node: Placement): number => {
        const original = unmasked.get(node.key);
        return joining || original === undefined ? 1 : original === 0 ? 0 : node.opacity / original;
      };
      const oldChild = replacement === undefined ? undefined : byFirst.get(replacement);
      line(
        {
          x: lerp(was.x, now.x, moved),
          y: lerp(was.y, now.y, moved),
          strength: lerp(strength(was), strength(now), moved),
          // Both outlines are sampled at the same angles, so the end the line
          // leaves morphs point for point from the old parent's to the new's.
          points: was === now ? now.points : was.points.map(([x, y], index): Point => {
            const [toX, toY] = now.points[index] ?? [x, y];
            return [lerp(x, toX, moved), lerp(y, toY, moved)];
          }),
        },
        { ...child, opacity: strength(child) },
        edgeColor(before, edge, moved, "colorA"),
        edgeColor(before, edge, moved, "colorB"),
        1,
        lerp(heldOf(before), heldOf(edge), moved),
        oldChild === undefined || oldChild.opacity <= 0.02 ? [] : [oldChild],
      );
      continue;
    }
    // An actually new line keeps its entrance fade. Copies start whole with
    // the drawings whose internal lines they are.
    push(
      edge,
      bySecond.get(edge.a),
      child,
      copies.has(edge.a) && copies.has(edge.b) ? 1 : Math.min(phase(edge.a), phase(edge.b)),
      heldOf(edge),
    );
  }
  for (const edge of first.edges) {
    if (copiedSources.has(edge.a) && copiedSources.has(edge.b)) continue;
    if (!retained.has(edge.key)) {
      push(edge, byFirst.get(edge.a), byFirst.get(edge.b), 1 - amount, heldOf(edge));
    }
  }
  // A node pulls on every box that holds it on both sides of the step, or on
  // the one side it exists on. A node changing boxes pulls on the boxes holding
  // both of them and on neither of its own: it is inside the first box's
  // settled extent as the step starts and the second's as it ends, and the
  // blend of the two carries it between. Counted as the second box's from the
  // first drawing, a stored atom still standing in &self stretched two-spaces'
  // &store 306 units in one drawing [measured 2026-09-27T03:37:03+10:00:
  // ai-tmp/ai-probe-window.mjs two-spaces 202 207], and counted as nobody's, a
  // rule body promoted into its caller's space stood outside that space
  // [tested 2026-09-27T04:40:11+10:00: test/rewrite-containment.test.ts].
  const parents = { ...first.containment?.parents, ...second.containment?.parents };
  const holding = (key: string | undefined): string[] => {
    const chain: string[] = [];
    for (let at = key; at !== undefined && !chain.includes(at); at = parents[at]) chain.push(at);
    return chain;
  };
  const was = holders(first), now = holders(second);
  // A new copy starts inside its recorded source's box. Treating it as born
  // in the destination stretched the rule box back over the stored equation.
  for (const [key, copy] of copies) was[key] ??= was[copy.source.key];
  const ownership: Record<string, string | undefined> = { ...was, ...now };
  for (const key of Object.keys(was)) {
    if (now[key] === undefined || now[key] === was[key]) continue;
    const before = new Set(holding(was[key]));
    ownership[key] = holding(now[key]).find((box) => before.has(box));
  }
  // A box waits for ordinary removals in the first part of the step
  // (`leaving`, `DEPARTURE`), and only then does a box they
  // left take its new extent, on the clock a promoted body moves on, which is
  // the order a layout transition runs in: what is removed goes, then bounds
  // change, then what is added comes [source: Android's AutoTransition,
  // https://developer.android.com/reference/android/transition/AutoTransition,
  // "fades out targets that are removed, moves and resizes existing targets,
  // and fades in targets that are added", in sequence]. Refitted from the
  // step's first drawing, the box around a `let` handing over its body shrank
  // away from the `let`, its pattern and its value while they were still
  // fading, and drew them outside it [reported 2026-09-27, the catalog's let*
  // example].
  // Recorded promotions instead move their value and retiring redex together.
  // Their box follows that clock; fitRegions contains the whole value and
  // weights the departing ink continuously by its opacity [source
  // 2026-09-29T23:28:18+10:00: docs/journal/2026-09-29-values-rise.md].
  const waiting = new Map<string, number>();
  for (const slot of first.slots) {
    if (used.has(slot.key)) continue;
    const handoff = sourceHandoffs.get(slot.key);
    if (handoff !== undefined && handoff.value === slot.text) continue;
    for (const box of holding(was[slot.key])) waiting.set(box, retiring.has(slot.key) ? travel : promotedTravel);
  }
  const regions = interpolateRegions(first.regions, second.regions, amount, travel, waiting);
  const bounds = nodes.map((node) => {
    let left = node.x, top = node.y, right = node.x, bottom = node.y;
    for (const [x, y] of node.points) {
      left = Math.min(left, node.x + x); right = Math.max(right, node.x + x);
      top = Math.min(top, node.y + y); bottom = Math.max(bottom, node.y + y);
    }
    return [ownership[node.key], [left, top, right, bottom], node.opacity] as const;
  });
  const fitted = fitRegions(regions, parents, bounds, false);
  const stage = first.stage ?? second.stage ?? DEFAULT_STAGE;
  // The belt is drawn outside the camera, and an arriving answer's origin was
  // put into the stage's terms through its settled frame's own camera, so a
  // drawing framed by another camera puts it through that one instead.
  const belt = camera === undefined ? second.tray ?? null : reframed(second.tray ?? null, second.viewport, camera);
  const tray = interpolateTray(first.tray ?? null, belt, amount, travel);
  const drawn = nodes.filter((node) => node.opacity > 0);
  const built = new Map(drawn.map((node, index) => [node.key, index]));
  // A node being absorbed goes INTO the node it converges on, so it paints just
  // beneath that node: factorial's (* 1 1) keeps its x in view while both 1s
  // enter it, where painting them above hid the x under a 1 that shrank away
  // beside the growing answer [measured 2026-09-30T10:28:33+10:00:
  // ai-tmp/ai-user-fix/labels-connectors/after-computed-geometry.json, drawings
  // 870 to 877]. Time: O(N log N), N drawn nodes.
  const placeOf = (node: Placement, index: number): number => {
    const into = absorbedInto.get(node.key);
    const anchorAt = into === undefined ? undefined : built.get(into);
    return anchorAt === undefined ? index : anchorAt - 0.5;
  };
  // A promoted value takes its call's place, so it paints on its call's layer
  // at least: the call being reduced is `active`, a layer above the ink its
  // value rises out of, and ranking layers before the rise left factorial's
  // step-6 `if` over the value handed out of it [tested 2026-09-30T15:03:16+10:00:
  // test/promotions.test.ts, 6 of 6, factorial and 60 generated promotions].
  // A frame that raises layers by cell puts a call and its value on one.
  const callOf = new Map((second.promotions ?? []).map(one => [one.value, one.redex] as const));
  const layerOf = (node: Placement): number => {
    const root = rising.get(node.key);
    const call = root === undefined ? undefined : byFirst.get(callOf.get(root) ?? "");
    return call === undefined ? paintLayer(node) : Math.max(paintLayer(node), paintLayer(call));
  };
  return {
    // Paint layers put stored ink, then a held firing source, then the active
    // expression; within a layer a promoted value paints above its retiring
    // call, an absorbed node paints beneath the node it enters, and otherwise
    // nodes keep their construction order.
    nodes: drawn
      .map((node, index) => [node, index, placeOf(node, index)] as const)
      .sort((left, right) => layerOf(left[0]) - layerOf(right[0]) ||
        Number(rising.has(left[0].key)) - Number(rising.has(right[0].key)) || left[2] - right[2] || left[1] - right[1])
      .map(([node]) => node),
    edges,
    viewport: camera ?? fitViewport(first, second, viewport, fitted, stage, tray),
    // One size for the whole run, so it is carried rather than blended.
    stage,
    substitutions,
    redex: activationRedex(first, used, secondByKey, amount, byFirst, second.lit),
    captures: captureGlows(first, substitutions, byFirst),
    tray,
    regions: fitted,
    ...(bag.length === 0 ? {} : { bag }),
  };
}

/**
 * The boxes the forms live in, between two frames.
 *
 * A box is keyed by what it IS, one atomspace or one hyperpose call, so a space
 * that survives a recomposition glides to its new size rather than being torn
 * down and drawn again somewhere else. A box only one side has fades, because a
 * space a program has just bound did not exist a frame ago.
 *
 * `waiting` gives a box its own clock in place of `travel`: a box something is
 * leaving keeps its extent until what leaves it has gone.
 */
export function interpolateRegions(
  first: readonly Region[] | undefined,
  second: readonly Region[] | undefined,
  amount: number,
  travel: number = amount,
  waiting: ReadonlyMap<string, number> = new Map(),
): Region[] {
  const previous = new Map((first ?? []).map((region) => [region.key, region]));
  const following = new Set((second ?? []).map((region) => region.key));
  const output: Region[] = [];
  for (const region of second ?? []) {
    const was = previous.get(region.key);
    if (was === undefined) {
      output.push({ ...region, opacity: amount });
      continue;
    }
    const clock = waiting.get(region.key) ?? travel;
    output.push({
      ...region,
      x: lerp(was.x, region.x, clock),
      y: lerp(was.y, region.y, clock),
      width: lerp(was.width, region.width, clock),
      height: lerp(was.height, region.height, clock),
      opacity: 1,
    });
  }
  for (const region of first ?? []) {
    if (!following.has(region.key)) output.push({ ...region, opacity: 1 - amount });
  }
  return output;
}

/** A belt whose arrivals' origins went through one camera, put through another. */
function reframed(tray: Tray | null, from: Viewport, to: Viewport): Tray | null {
  if (tray === null) return null;
  const scale = to.scale / Math.max(1e-9, from.scale);
  return {
    ...tray,
    items: tray.items.map((item) => item.originX === undefined ? item : {
      ...item,
      originX: to.panX + (item.originX - from.panX) * scale,
      originY: to.panY + ((item.originY as number) - from.panY) * scale,
    }),
  };
}

/**
 * The answer belt between two frames.
 *
 * An item that is new in this frame ARRIVES: it travels from where its call
 * last stood on screen down into its slot, which is what makes the belt read as
 * a conveyor rather than a list that grew. Everything already on the belt
 * slides to its new slot, because the belt scrolls as one belt.
 */
export function interpolateTray(
  first: Tray | null,
  second: Tray | null,
  amount: number,
  travel: number = amount,
): Tray | null {
  if (second === null) return first === null ? null : { ...first, opacity: (first.opacity ?? 1) * (1 - amount) };
  const settled = amount >= 0.999;
  const previous = new Map((first?.items ?? []).map((item) => [item.key, item]));
  const items: TrayItem[] = [];
  for (const item of second.items) {
    const was = previous.get(item.key);
    if (was !== undefined) {
      items.push({
        ...item,
        x: lerp(was.x, item.x, travel),
        y: lerp(was.y, item.y, travel),
        opacity: 1,
      });
      continue;
    }
    if (settled || item.originX === undefined) {
      items.push({ ...item, opacity: settled ? 1 : amount });
      continue;
    }
    items.push({
      ...item,
      x: lerp(item.originX, item.x, travel),
      y: lerp(item.originY as number, item.y, travel),
      opacity: Math.min(1, amount * 1.6),
    });
  }
  return { ...second, items, opacity: lerp(first === null ? 0 : first.opacity ?? 1, second.opacity ?? 1, amount) };
}

function number(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function pointsAttr(points: readonly Point[]): string {
  return points.map(([x, y]) => `${number(x)},${number(y)}`).join(" ");
}

/**
 * The stage a frame is drawn on when it does not say otherwise. The same
 * 800x440 the layout uses, named so the renderers and the layout cannot
 * disagree about it.
 */
export const DEFAULT_STAGE = { width: 800, height: 440 };

/**
 * What hovering this node says, or nothing when it says nothing new.
 *
 * A label is shortened to fit its box, so a long atom is only readable here.
 */
function telling(node: Placement): string {
  const full = node.name ?? "";
  const drawn = node.texts[0]?.text ?? "";
  return full !== "" && full !== drawn ? full : "";
}

/**
 * One line as drawn: eight segments blending the colour of the node it leaves
 * into the colour of the node it reaches, dotted as far as it is held
 * (`HELD_PERIOD`), each segment offset by how far along the line it starts so
 * the dots run on across them.
 * Time: O(1), eight elements.
 */
export function edgeSvg(edge: DrawnEdge): string {
  const held = edge.held ?? 0;
  const length = Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1);
  const dash = lerp(HELD_PERIOD, HELD_DOT, held);
  const output: string[] = [];
  for (let index = 0; index < 8; index += 1) {
    const start = index / 8;
    const end = (index + 1) / 8;
    output.push(
      `<line ${inkKey("edge", edge.into, index)} x1="${number(lerp(edge.x1, edge.x2, start))}" ` +
        `y1="${number(lerp(edge.y1, edge.y2, start))}" ` +
        `x2="${number(lerp(edge.x1, edge.x2, end))}" ` +
        `y2="${number(lerp(edge.y1, edge.y2, end))}" ` +
        `stroke="${lerpColor(edge.colorA, edge.colorB, (index + 0.5) / 8)}" ` +
        `stroke-width="1.6" opacity="${number(edge.opacity)}"` +
        (held > 0
          ? ` stroke-dasharray="${number(dash)} ${number(HELD_PERIOD - dash)}" ` +
            `stroke-dashoffset="${number(start * length)}"`
          : "") +
        "/>",
    );
  }
  return output.join("");
}

/**
 * One node as drawn: its outline, its label and its answer caption.
 */
export function nodeSvg(node: Placement): string {
  const output: string[] = [
    `<g class="mg-node mg-${node.role}" ${inkKey("node", node.key)} ` +
      `transform="translate(${number(node.x)} ${number(node.y)})" ` +
      `opacity="${number(node.opacity)}">`,
  ];
  const told = telling(node);
  if (told !== "") output.push(`<title>${escapeText(told)}</title>`);
  output.push(
    `<polygon points="${pointsAttr(node.points)}" fill="${node.fill}" ` +
      `fill-opacity="${number(node.fillOpacity)}" stroke="${node.border}" ` +
      `stroke-opacity="${number(node.borderOpacity)}" stroke-width="1.6"/>`,
  );
  const across = number(labelX(node.points));
  for (const text of node.texts) {
    output.push(
      `<text ${inkKey("glyph", text.text)} x="${across}" y="0" font-size="${number(NODE_FONT * node.scale)}" fill="${text.color}" ` +
        `opacity="${number(text.opacity)}" text-anchor="middle" ` +
        `dominant-baseline="central" ${faceAttributes(faceOf(node.role))}>` +
        `${escapeText(text.text)}</text>`,
    );
  }
  // The answer caption, sized with its node. The hosted player has always
  // drawn this and the GIF never did, so a reduction exported to a GIF was
  // missing the one word that says a term has finished.
  for (const caption of node.captions ?? [{ text: node.label, opacity: node.labelOpacity }]) {
    if (caption.text === "" || caption.opacity <= 0) continue;
    const size = node.scale;
    const bottom = Math.max(...node.points.map(([, y]) => y));
    output.push(
      `<text class="mg-answer-label" ${inkKey("caption", caption.text)} x="0" ` +
        `y="${number(bottom + 14 * size)}" ` +
        `font-size="${number(11 * size)}" fill="#f87171" ` +
        `opacity="${number(caption.opacity)}" text-anchor="middle" ` +
        'dominant-baseline="central" ' +
        `${faceAttributes(PLAIN_FACE)}>` +
        `${escapeText(caption.text)}</text>`,
    );
  }
  output.push("</g>");
  return output.join("");
}

/**
 * The yellow a binding lights round the node it lands in, as strong as `glow`
 * and widening toward `glowWidth`: drawn over the node, and over whatever is
 * travelling into it, so a value arriving is seen inside the border it lands
 * in [reported 2026-09-27: "the yellow border should be on top, and THEN fade
 * out"; drawn as the node's own border, it went under the value covering the
 * node].
 */
export function litBorderSvg(node: Placement, glow: number, glowWidth: number): string {
  return (
    `<polygon class="mg-lit-border" ${inkKey("binding-border", node.key)} points="${pointsAttr(node.points)}" ` +
    `transform="translate(${number(node.x)} ${number(node.y)})" fill="none" stroke="#f2cc60" ` +
    `stroke-width="${number(lerp(1.6, glowWidth, glow))}" stroke-linejoin="round" ` +
    `opacity="${number(node.opacity * glow)}"/>`
  );
}

/**
 * One drawn frame, as an SVG.
 *
 * Drawn bottom to top: the boxes; the glow of the form a step rewrites; the
 * lines and nodes in stored, held-source, active order; every binding's route
 * is under the nodes; what a binding carries, over the
 * node it replaces; and the yellow each binding lights, over what it carries;
 * then the belt. Every line ends on the borders of the nodes it joins.
 *
 * `idPrefix` names the one element this document defines, the activation glow
 * filter. It is empty by default, which is all a document holding one drawing
 * needs and what the recorded frames are drawn with. A page holding MORE THAN
 * ONE drawing needs them apart: an id is document-wide in HTML, so two drawings
 * sharing one would both resolve to whichever was parsed first, and a program
 * that asked for its own glow would silently get its neighbour's.
 */
export function graphFrameSvg(
  frame: DrawnFrame,
  width: number,
  height: number,
  background: string = CANVAS_BG,
  motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
  activation: ActivationGlow = DEFAULT_ACTIVATION_GLOW,
  idPrefix = "",
): string {
  return serialize(graphFrameMarkup(frame, width, height, background, motion, activation, idPrefix));
}

/** The same frame as keyed markup: each node, edge and glow under its own key, the rest by its part. */
export function graphFrameMarkup(
  frame: DrawnFrame,
  width: number,
  height: number,
  background: string = CANVAS_BG,
  motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
  activation: ActivationGlow = DEFAULT_ACTIVATION_GLOW,
  idPrefix = "",
): MarkupBranch {
  const glow = `${idPrefix}mg-activation-glow`;
  const viewport = frame.viewport;
  const transform =
    `translate(${number(viewport.panX)} ${number(viewport.panY)}) ` +
    `scale(${number(viewport.scale)})`;
  // The stage the frame was laid out on, which is larger than the nominal one
  // when the drawing had to be magnified to keep a node readable.
  const stage = frame.stage ?? DEFAULT_STAGE;
  // What the camera frames, bottom to top, each part under the key a later
  // drawing's same part is found by.
  const output: [string, string][] = [];
  output.push(["regions", regionsSvg(frame.regions)]);
  const bags = frame.bag ?? [];
  const decoration = bagLayers(bags, idPrefix);
  const bagAt = new Map(bags.flatMap(one => one.shapes.map(shape => [shape.key, one] as const)));
  output.push(["bag-under", decoration.under]);
  if (frame.redex !== null) {
    for (const shape of frame.redex.shapes) {
      const strength = frame.redex.opacity * activation.opacity * shape.strength;
      if (strength <= 0) continue;
      output.push([`activation:${shape.key}`,
        `<polygon class="mg-activation-silhouette" ${inkKey("activation", shape.key)} points="${pointsAttr(shape.points)}" ` +
          `transform="translate(${number(shape.x)} ${number(shape.y)})" ` +
          `fill="${shape.color}" opacity="${number(strength)}" ` +
          `filter="url(#${glow})"/>`,
      ]);
    }
  }
  for (const shape of frame.captures) {
    const strength = activation.opacity * shape.strength;
    if (strength <= 0) continue;
    output.push([`capture:${shape.key}`,
      `<polygon class="mg-capture-silhouette" ${inkKey("capture", shape.key)} points="${pointsAttr(shape.points)}" ` +
        `transform="translate(${number(shape.x)} ${number(shape.y)})" ` +
        `fill="${shape.color}" opacity="${number(strength)}" ` +
        `filter="url(#${glow})"/>`,
    ]);
  }
  const drawnAt = new Map(frame.nodes.map((node) => [node.key, node.points] as const));
  const bindings = substitutionLayers(frame.substitutions, { motion, outlineAt: (key) => drawnAt.get(key) });
  const substitutionTargets = new Map<string, number>();
  for (const placement of frame.substitutions) {
    if (placement.targetKey !== "") {
      substitutionTargets.set(
        placement.targetKey,
        Math.max(substitutionTargets.get(placement.targetKey) ?? 0, placement.targetOpacity),
      );
    }
  }
  const raised = frame.nodes.some(node => node.paintLayer !== undefined);
  const layers = new Map(frame.nodes.map(node => [node.key, raised ? paintLayer(node) : 0]));
  // Edges belong to their expression's layer too. Raising only its nodes
  // would leave the held equation's connectors behind other stored atoms.
  for (const layer of [0, 1, 2]) {
    for (const edge of frame.edges) if ((edge.paintLayer ?? layers.get(edge.into) ?? 0) === layer && edge.colorA !== "")
      output.push([`edge:${edge.into}`, bagWrap(edgeSvg(edge), bagAt.get(edge.into))]);
    if (layer === 0 && bindings.lines !== "") output.push(["substitution-lines", `<g class="mg-substitution-lines">${bindings.lines}</g>`]);
    for (const node of frame.nodes) if (layers.get(node.key) === layer)
      output.push([`node:${node.key}`, bagWrap(nodeSvg(node), bagAt.get(node.key))]);
  }
  output.push(["bag-over", decoration.over]);
  if (bindings.values !== "") {
    output.push(["substitutions", `<g class="mg-substitutions" aria-label="substitution motion">${bindings.values}</g>`]);
  }
  const lit: string[] = [];
  for (const node of frame.nodes) {
    const glow = substitutionTargets.get(node.key) ?? 0;
    if (glow > 0) lit.push(litBorderSvg(node, glow, motion.targetStrokeWidth));
  }
  if (lit.length > 0 || bindings.outlines !== "") {
    output.push(["binding-outlines", `<g class="mg-binding-outlines">${lit.join("")}${bindings.outlines}</g>`]);
  }
  // The belt closes the camera group first: it is drawn in stage coordinates so
  // it holds still while the program above it is panned and scaled.
  return {
    open: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="0 0 ${number(stage.width)} ${number(stage.height)}">`,
    children: keyed([
      ["defs", `<defs>${glowFilter(glow, activation)}${frame.bag?.length ? bagDefs(idPrefix) : ""}</defs>`],
      ["background", `<rect width="${number(stage.width)}" height="${number(stage.height)}" fill="${background}"/>`],
      ["camera", { open: `<g transform="${transform}">`, children: keyed(output), close: "</g>" }],
      ["tray", traySvg(frame.tray, background)],
    ]),
    close: "</svg>",
  };
}

/**
 * The filter a glowing form is drawn through: its silhouette dilated by the
 * glow's expansion and blurred, so it reads as light round the form.
 */
export function glowFilter(id: string, activation: ActivationGlow): string {
  return `<filter id="${id}" x="-50%" y="-50%" ` +
    'width="200%" height="200%" color-interpolation-filters="sRGB">' +
    `<feMorphology in="SourceGraphic" operator="dilate" ` +
    `radius="${number(activation.expansion)}" result="expanded"/>` +
    `<feGaussianBlur in="expanded" stdDeviation="${number(activation.blur)}"/>` +
    "</filter>";
}

/** The boxes the forms live in, drawn behind them inside the camera. */
export function regionsSvg(regions: readonly Region[] | undefined): string {
  const output: string[] = [];
  for (const region of regions ?? []) {
    const opacity = region.opacity ?? 1;
    if (opacity <= 0) continue;
    const style = REGION_STYLES[region.style] ?? REGION_STYLES["space"];
    if (style === undefined) continue;
    output.push(
      `<rect ${inkKey("region", region.key, "border")} x="${number(region.x)}" y="${number(region.y)}" ` +
        `width="${number(region.width)}" height="${number(region.height)}" ` +
        `rx="${number(style.radius)}" fill="none" stroke="${style.stroke}" ` +
        `stroke-width="1.25" stroke-dasharray="${style.dash}" ` +
        `stroke-opacity="${number(style.opacity * opacity)}"/>`,
    );
    if (region.label === undefined || region.label === "") continue;
    output.push(
      `<text ${inkKey("region", region.key, "label")} x="${number(region.x + 12)}" y="${number(region.y + 12)}" ` +
        `font-size="${region.style === "rule" ? 14 : 11}" fill="${style.label}" text-anchor="start" ` +
        `dominant-baseline="central" ${faceAttributes(PLAIN_FACE)} ` +
        `opacity="${number(style.labelOpacity * opacity)}">` +
        `${escapeText(region.label)}</text>`,
    );
  }
  return output.join("");
}

/** The answer belt, in stage coordinates, outside the camera.
 * Its red pills keep dark lettering even on a transparent canvas.
 */
export function traySvg(tray: Tray | null, background: string): string {
  if (tray === null) return "";
  const output: string[] = [
    `<g ${inkKey("belt")} opacity="${number(tray.opacity ?? 1)}">`,
    `<rect x="${number(tray.x)}" y="${number(tray.y)}" ` +
      `width="${number(tray.width)}" height="${number(tray.height)}" ` +
      `rx="9" fill="${background}" fill-opacity="0.86" ` +
      `stroke="${TRAY_BORDER}" stroke-width="1"/>`,
  ];
  for (let lane = 1; lane < Math.trunc(tray.lanes); lane += 1) {
    const y = tray.y + 7 + lane * tray.laneHeight;
    output.push(
      `<line x1="${number(tray.x + 7)}" x2="${number(tray.x + tray.width - 7)}" ` +
        `y1="${number(y)}" y2="${number(y)}" stroke="${TRAY_BORDER}" ` +
        'stroke-width="1" stroke-opacity="0.45" stroke-dasharray="3 4"/>',
    );
  }
  const note = tray.note ?? (tray.hidden > 0 ? `+${tray.hidden} earlier` : "");
  if (note !== "") {
    output.push(
      `<text x="${number(tray.x + 5)}" y="${number(tray.y - 4)}" ` +
        `font-size="9" fill="${TRAY_BORDER}" text-anchor="start" ` +
        `${faceAttributes(PLAIN_FACE)}>${escapeText(note)}</text>`,
    );
  }
  const height = tray.itemHeight;
  for (const item of tray.items) {
    const opacity = item.opacity ?? 1;
    if (opacity <= 0) continue;
    output.push(
      `<g ${inkKey("answer", item.key)} opacity="${number(opacity)}">` +
        `<rect x="${number(item.x - item.width / 2)}" ` +
        `y="${number(item.y - height / 2)}" width="${number(item.width)}" ` +
        `height="${number(height)}" rx="${number(height / 2)}" ` +
        `fill="${ANSWER_COLOR}" stroke="${ANSWER_COLOR}"/>` +
        `<text class="mg-belt-answer" x="${number(item.x)}" y="${number(item.y)}" ` +
        `font-size="${number(tray.fontSize ?? 12)}" ` +
        `fill="${CANVAS_BG}" text-anchor="middle" dominant-baseline="central" ` +
        `${faceAttributes(faceOf(item.role))}>${escapeText(item.text)}</text>` +
        "</g>",
    );
  }
  return output.join("") + "</g>";
}
