/**
 * Purpose: turn a match's bindings into the motion that carries each value out
 *   of the call and into the equation's holes.
 * Assumes: every binding carries the POSITION its value occupied in the call,
 *   every drawn node states its own cell and the position of its atom, and the
 *   caller names the cell holding the call and the cell holding the equation
 *   instance, both drawn in the same frame [tested 2026-09-27T12:32:41+10:00:
 *   test/substitution.test.ts "a value binds its variable first, then fills
 *   every other hole of it at once", whose binding hops leave the call's node
 *   at that position in both lanes of four real runs].
 * Guarantees: a value travels FROM the node at the position the match bound it
 *   from, INTO the first hole of its variable in that same equation instance or
 *   binder, where it binds, and from there into every other hole of the
 *   variable on one beat, keeping one visual identity the whole way. Both ends
 *   belong to the frame being drawn, so nothing is read out of an earlier
 *   camera or arrangement. A fill waits for its binding to land and starts as it
 *   does. [tested 2026-09-27T12:01:45+10:00: test/substitution.test.ts "a
 *   value binds its variable first, then fills every other hole of it at
 *   once", in both lanes, and test/animation-continuity.test.ts]
 *   A lane hides a hole a value travels into only as far as the value's drawn
 *   copy covers it, the share of its landed cover the copy has reached, 0
 *   until the copy is drawn over the hole and 1 as it lands, and no faster
 *   than a third a drawing, so what a copy covers within a drawing is given
 *   way under it after it lands (`opened`, `giveWay`) [tested
 *   2026-10-01T05:22:01+10:00: test/hole-covered.test.ts, both lanes; assumed
 *   2026-10-06T14:23:09+11:00, not run on this commit:
 *   test/substitution.test.ts, the shaper's property]. Staggering belongs to
 *   one destination cell. Independent alternatives start together; a dependency
 *   still waits until its parent hop lands [source 2026-09-29T00:12:20+10:00:
 *   src/substitution.ts:routeSchedule]. `scheduleLength` is how many
 *   hop-lengths that schedule takes, which the pacing gives the step in morphs
 *   [tested 2026-09-27T12:01:45+10:00: test/gif.test.ts]. Positive paint is
 *   retained until its fade reaches zero. A short route's strength follows its
 *   exposed length instead of a visibility switch [source
 *   2026-09-29T23:01:15+10:00: `substitutionLayers`]. A travelling value reads
 *   as the node it leaves reads, each name in its notation, and is set in its
 *   role's face [tested 2026-09-28T02:10:00+10:00: test/glyphs.test.ts "a
 *   travelling value is drawn as the node it leaves"]. A `SubstitutionMotion`
 *   that `substitutionMotion` accepts has every field in its range, each
 *   minimum within its maximum and the fan-out opening before it closes.
 *   [tested 2026-09-26T23:10:46+10:00: test/settings.test.ts, "a substitution
 *   motion out of its range is refused by name"] A route runs from the border
 *   of what is drawn where its value stands to the border of what is drawn
 *   where it lands, its arrowhead's point on that border, and
 *   `substitutionLayers` draws the routes, what travels and the yellow round
 *   each end as three layers, bottom to top [tested 2026-09-28T00:31:35+10:00:
 *   test/borders.test.ts "a route"]. A probe (`probing`) goes out to a pattern
 *   that refuses its value and back on one hop-length, and lands nowhere:
 *   nothing is shaped, lit or hidden where it turns [tested
 *   2026-09-28T01:23:42+10:00: test/swallow.test.ts, in both lanes]. A rest
 *   pattern's run of siblings leaves the call as all of them, from the box
 *   round them, lands in the gap its variable is written in and stands where
 *   the bound instance holds the run (`RouteRecord.landingPath`, `landingRun`);
 *   a run of none carries nothing, and the bind step fills its holes [tested
 *   2026-09-28T10:35:03+10:00: test/rules.test.ts "a run travels as its
 *   siblings together, in both lanes, and lands as all of them"; tested
 *   2026-09-28T10:20:31+10:00: test/substitution.test.ts "a value binds its
 *   variable first, then fills every other hole of it at once", over a map-atom
 *   whose rule takes a run of two]. A group may land its value in a cell of the
 *   frame after other than the one its hole is in (`MatchGroup.landsIn`), which
 *   its routes carry as `RouteRecord.landingCell`: a copy a `match` takes lands
 *   in the alternative its answer is [tested 2026-09-28T16:28:29+10:00:
 *   test/match-walk.test.ts "several atoms taken at once each land in the
 *   alternative their answer is, in both lanes"].
 * Fails when: a binding's argument is not drawn. Then there is no record at
 *   all, because an arrow from an invented point claims a propagation the run
 *   never performed. Cyclic propagation routes raise RangeError [tested
 *   2026-09-27T12:01:45+10:00: test/substitution.test.ts "a binding whose
 *   argument is not drawn produces no record at all";
 *   test/animation-continuity.test.ts "generated propagation trees respect
 *   dependencies despite route order"].
 *
 * There is one copy of `interpolate` and `fanout`, and both the browser and the
 * GIF call it.
 */

import { Expression, type Atom } from "tsmetta";
import { canonicalAtom } from "./canonical.js";
import {
  atomRole,
  faceOf,
  semanticGlyphColor,
  semanticTokenTextColor,
  type NodeRole,
  type TokenSurface,
} from "./color.js";
import { CHAR_W, ROW, displayText, drawnText, layout, nodeWidth, textUnits } from "./layout.js";
import { quoted } from "./engine.js";
import { atomToGraph, drawnAt } from "./model.js";
import {
  SHAPE_POINTS,
  clipLine,
  clipQuadratic,
  labelX,
  pointsAttr,
  sampleShape,
  silhouettePoints,
  type Outlined,
  type Point,
  type Quadratic,
  type Silhouette,
} from "./shapes.js";
import { escapeAttr, escapeText, inkKey } from "./svg.js";
import { interpolate as blendInk, primitiveBounds, primitiveSvg, SITE_SETTINGS, type Primitive } from "./blocks.js";
import { spanPaths, type BindingDrawing } from "./binding-drawing.js";
import type { Bounds } from "./field.js";
import { ADVANCE, faceAttributes } from "./typefaces.js";

/**
 * One matched variable: its readable name, the value it took, and WHERE that
 * value sat in the call, as the chain of child indices from the call's root.
 *
 * The position is what makes a binding's origin a fact rather than a search:
 * unification is positional, so the variable at path `p` in an equation's head
 * took the value at path `p` in the call, whatever that value is spelled.
 *
 * A rest pattern, `(:seg $t)`, takes a RUN of siblings rather than one
 * subterm: `run` is how many, from the one at `path`, and `value` the list of
 * them, which is what TSMeTTa binds the variable to. `($h (:seg $t))` against
 * `(1 2 3)` puts `$t`'s `(2 3)` at [1] with a run of 2, and absent `run` the
 * value is the one subterm at `path`.
 *
 * `path` is where the value stands. A hole is also a place the variable is
 * WRITTEN in the equation drawn beside the call, and after a gap written in the
 * middle of an expression the two differ: `at` is where it is written, absent
 * wherever it is `path`.
 */
export interface Binding {
  readonly name: string;
  readonly value: Atom;
  readonly path: readonly number[];
  readonly run?: number;
  readonly at?: readonly number[];
}

/** The geometry and timing every renderer of this motion shares. */
export interface SubstitutionMotion {
  readonly curveDistanceRatio: number;
  readonly curveMinBend: number;
  readonly curveMaxBend: number;
  readonly fanSpacing: number;
  /**
   * The least of a route that has to lie outside the two outlines it joins for
   * it to be drawn at all, so two nodes almost touching are not joined by a
   * stub shorter than its own arrowhead.
   */
  readonly overlapPadding: number;
  readonly strokeWidth: number;
  readonly targetStrokeWidth: number;
  readonly targetGlowStart: number;
  readonly targetGlowExitFraction: number;
  readonly routeOpacity: number;
  readonly sourceOpacity: number;
  readonly materializeScaleStart: number;
  readonly materializeMoveStart: number;
  readonly fanoutSplitStartRatio: number;
  readonly fanoutSplitEndRatio: number;
  readonly arrowLengthRatio: number;
  readonly arrowMinLength: number;
  readonly arrowMaxLength: number;
  readonly arrowWidthRatio: number;
  readonly arrowRevealStart: number;
  readonly enterFraction: number;
  readonly exitFraction: number;
  /**
   * How long each value setting out waits behind the one before it, as a
   * fraction of the span one hop takes. Only a hop that waits on nothing is
   * spaced: a variable's other holes fill the moment its binding lands, all
   * of them on that one beat. Drawn on one beat, the values of `(f3 + 1)` went
   * into an equation body on a single frame and read as one flash rather than
   * as anything happening in turn [reported 2026-09-04]. 0 restores the one
   * beat.
   */
  readonly arrivalStagger: number;
  readonly pathSamples: number;
}

/**
 * Where one motion field has to lie: between `least` and `most`, each end
 * included unless it is open, and a whole number where `whole` says so.
 */
export interface MotionRange {
  readonly least: number;
  readonly most: number;
  readonly openLeast: boolean;
  readonly openMost: boolean;
  readonly whole?: true;
}

/** A width, a length or a share of a span that has to be there at all. */
const POSITIVE: MotionRange = { least: 0, most: Infinity, openLeast: true, openMost: true };
/** A distance, a padding or a ratio that may be nothing. */
const NON_NEGATIVE: MotionRange = { least: 0, most: Infinity, openLeast: false, openMost: true };
/** An opacity, or a fraction of a span that may be none or all of it. */
const UNIT: MotionRange = { least: 0, most: 1, openLeast: false, openMost: false };
/** When within a span something starts, which has to leave it time to happen. */
const START: MotionRange = { least: 0, most: 1, openLeast: false, openMost: true };
/** The share of a span something takes, which a renderer divides by. */
const SHARE: MotionRange = { least: 0, most: 1, openLeast: true, openMost: false };

/**
 * Every motion field's range, exported so the settings panel states the same
 * bounds the checks do. Keyed by the fields themselves, so a field added to
 * `SubstitutionMotion` without a range does not compile.
 */
export const SUBSTITUTION_MOTION_RANGES: { readonly [Field in keyof SubstitutionMotion]: MotionRange } = {
  curveDistanceRatio: NON_NEGATIVE,
  curveMinBend: NON_NEGATIVE,
  curveMaxBend: POSITIVE,
  fanSpacing: NON_NEGATIVE,
  overlapPadding: NON_NEGATIVE,
  strokeWidth: POSITIVE,
  targetStrokeWidth: POSITIVE,
  targetGlowStart: START,
  targetGlowExitFraction: SHARE,
  routeOpacity: UNIT,
  sourceOpacity: UNIT,
  materializeScaleStart: UNIT,
  materializeMoveStart: START,
  fanoutSplitStartRatio: NON_NEGATIVE,
  fanoutSplitEndRatio: NON_NEGATIVE,
  arrowLengthRatio: NON_NEGATIVE,
  arrowMinLength: NON_NEGATIVE,
  arrowMaxLength: POSITIVE,
  arrowWidthRatio: POSITIVE,
  arrowRevealStart: START,
  enterFraction: SHARE,
  exitFraction: SHARE,
  arrivalStagger: UNIT,
  pathSamples: { least: 2, most: Infinity, openLeast: false, openMost: true, whole: true },
};

/** What a range asks for, as a refusal says it. */
function asked(range: MotionRange): string {
  const kind = range.whole === true ? "a whole number" : "a number";
  const floor = `${range.openLeast ? "greater than" : "of at least"} ${range.least}`;
  if (range.most === Infinity) return `${kind} ${floor}`;
  if (!range.openLeast && !range.openMost) return `${kind} from ${range.least} through ${range.most}`;
  return `${kind} ${floor} and ${range.openMost ? "less than" : "at most"} ${range.most}`;
}

/**
 * A substitution motion, checked.
 *
 * Every field lies in its range, and three pairs keep their order: a bend's
 * minimum and an arrow's minimum length within their maxima, and a fan-out
 * that opens before it closes. A fraction a renderer divides by is never zero,
 * so no drawing is made of a division by nothing.
 */
export function substitutionMotion(motion: SubstitutionMotion): SubstitutionMotion {
  for (const [field, range] of Object.entries(SUBSTITUTION_MOTION_RANGES) as [keyof SubstitutionMotion, MotionRange][]) {
    const value = motion[field];
    const inside =
      typeof value === "number" &&
      Number.isFinite(value) &&
      (range.whole !== true || Number.isInteger(value)) &&
      (range.openLeast ? value > range.least : value >= range.least) &&
      (range.openMost ? value < range.most : value <= range.most);
    if (!inside) throw new RangeError(`${field} must be ${asked(range)}, got ${quoted(value)}`);
  }
  const ordered: readonly (readonly [keyof SubstitutionMotion, keyof SubstitutionMotion, "at most" | "less than"])[] = [
    ["curveMinBend", "curveMaxBend", "at most"],
    ["arrowMinLength", "arrowMaxLength", "at most"],
    ["fanoutSplitStartRatio", "fanoutSplitEndRatio", "less than"],
  ];
  for (const [first, second, relation] of ordered) {
    const holds = relation === "at most" ? motion[first] <= motion[second] : motion[first] < motion[second];
    if (!holds) {
      throw new RangeError(`${first} must be ${relation} ${second}, got ${motion[first]} and ${motion[second]}`);
    }
  }
  return motion;
}

/** The motion every drawing uses unless a program states its own. */
export const DEFAULT_SUBSTITUTION_MOTION: SubstitutionMotion = substitutionMotion({
  curveDistanceRatio: 0.06,
  curveMinBend: 6,
  curveMaxBend: 18,
  fanSpacing: 1.5,
  overlapPadding: 6,
  strokeWidth: 1.35,
  targetStrokeWidth: 2.2,
  targetGlowStart: 0.72,
  targetGlowExitFraction: 1 / 3,
  routeOpacity: 0.68,
  sourceOpacity: 0.82,
  materializeScaleStart: 0,
  materializeMoveStart: 0.55,
  fanoutSplitStartRatio: 0.12,
  fanoutSplitEndRatio: 0.65,
  arrowLengthRatio: 0.06,
  arrowMinLength: 4,
  arrowMaxLength: 8.5,
  arrowWidthRatio: 0.52,
  arrowRevealStart: 0.72,
  enterFraction: 0.5,
  exitFraction: 1 / 3,
  arrivalStagger: 0.28,
  pathSamples: 12,
});

/** A compound value's own little graph, laid out and scaled into a token. */
export interface Miniature {
  readonly nodes: readonly {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly text: string;
    readonly role: string;
  }[];
  readonly edges: readonly (readonly [number, number])[];
  readonly height: number;
}

/** One value travelling from its observed origin to one variable hole. */
export interface SubstitutionPlacement {
  readonly drawing?: { readonly source: BindingDrawing; readonly target: BindingDrawing };
  /** The current destination outline about targetX/Y, when a lane fits ink inside a fixed slot. */
  readonly targetOutline?: readonly Point[];
  /**
   * How far this hop is through each third of its own time: its arrow drawn,
   * its destination shaped, and (as `progress`) the value carried along it.
   */
  readonly reveal: number;
  readonly prepare: number;
  readonly variable: string;
  readonly value: string;
  readonly originX: number;
  readonly originY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetKey: string;
  readonly originWidth: number;
  readonly targetWidth: number;
  readonly bend: number;
  readonly fill: string;
  readonly progress: number;
  /**
   * Where the value's copy was one, two and more drawings before this one, as
   * `progress` measures it, or null where it was not drawn yet: what the hole
   * it lands in is held to giving way behind (`opened`). Absent where no
   * drawings are known, as between a lane's drawings.
   */
  readonly earlier?: readonly (number | null)[];
  readonly opacity: number;
  readonly tokenOpacity: number | null;
  readonly targetOpacity: number;
  /**
   * How strongly the value's source is lit: its outline where the binding
   * carries its drawing, and its glyph's colour in the block lane where it
   * does not.
   */
  readonly sourceHighlight: number;
  readonly sourceKey: string;
  readonly textColor: string;
  /**
   * The value's own semantic role, which is the shape it wears while it
   * travels. A token drawn as one shape for every value made a `+` cross the
   * picture as a pill and land back in the operator's outline it left.
   */
  readonly role: string;
  /** How large the trees this value is moving between are drawn. */
  readonly scale: number;
  /** A compound value's own little graph, so what travels is what lands. */
  readonly shape: Miniature | null;
  /** The lambda form this fill crosses into from outside it (`RouteRecord.captures`). */
  readonly captures?: readonly [cell: string, at: readonly number[]];
}

/** One rendered token after keyed source copies have visibly separated. */
interface TokenVisual {
  readonly key?: string;
  readonly value: string;
  readonly fill: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly opacity: number;
  readonly textColor: string;
  readonly role: string;
  readonly scale: number;
  readonly shape: Miniature | null;
}

/**
 * How wide a travelling subgraph is drawn, against the pill a single value
 * gets. Small enough to read as one thing moving, large enough that its own
 * shape is legible: `(S Z)` is two nodes and a line, and at the pill's width
 * they would be six units apart.
 */
const MINIATURE_WIDTH = 88;
/** And how deep, per level, in the same units. */
const MINIATURE_ROW = 26;

/**
 * A compound value as the little graph it is, or null if it is one atom.
 *
 * A token carrying `(S Z)` was a pill with the text `(S Z)` written in it, and
 * what landed was two nodes joined by a line, so the thing that travelled was
 * not the thing that arrived [reported 2026-09-04]. It is laid out by the same
 * reader the drawing uses and then scaled into the token's own box, so what is
 * in flight IS the subgraph that lands.
 *
 * Its own scale rather than the drawing's, because a token has to stay one
 * readable thing while it crosses a picture. Only the SHAPE is borrowed:
 * positions are centred on the token and levels are set a fixed step apart.
 */
export function miniature(value: Atom): Miniature | null {
  if (!(value instanceof Expression) || value.items.length === 0) return null;
  const graph = atomToGraph([value]);
  layout(graph);
  const nodes = [...graph.nodes.values()];
  if (nodes.length < 2) return null;
  const left = Math.min(...nodes.map((node) => node.x - nodeWidth(node) / 2));
  const right = Math.max(...nodes.map((node) => node.x + nodeWidth(node) / 2));
  const across = MINIATURE_WIDTH / Math.max(1, right - left);
  const middle = (left + right) / 2;
  const levels = nodes.map((node) => node.y);
  const top = Math.min(...levels);
  const deepest = (Math.max(...levels) - top) / ROW;
  const index = new Map(nodes.map((node, position) => [node.id, position]));
  const edges: [number, number][] = [];
  for (const node of nodes) {
    for (const child of graph.childrenOf(node.id)) {
      const at = index.get(child);
      if (at !== undefined) edges.push([index.get(node.id) as number, at]);
    }
  }
  return {
    nodes: nodes.map((node) => ({
      x: (node.x - middle) * across,
      y: ((node.y - top) / ROW - deepest / 2) * MINIATURE_ROW,
      w: Math.max(10, nodeWidth(node) * across),
      text: displayText(node),
      role: String(nodeRoleOf(node)),
    })),
    edges,
    height: (deepest + 1) * MINIATURE_ROW,
  };
}

// Imported through a local name because `color.nodeRole` takes a GraphNode and
// this is the only place in this module that asks it.
import { nodeRole as nodeRoleOf } from "./color.js";

/**
 * The distance between two points.
 *
 * `Math.sqrt(dx * dx + dy * dy)` rather than `Math.hypot`, because V8's
 * `Math.hypot` scales its arguments to avoid overflow and loses the last bits
 * doing it: at (90, 30) it answers 94.86832980505139 where the plain square
 * root answers 94.86832980505137, the double nearest the square root of 9000
 * [measured 2026-09-26T23:07:25+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T10].
 * Screen coordinates are bounded by the stage, so there is nothing to overflow.
 */
function distanceBetween(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

/** One binding as a record a renderer can read, without captions. */
export interface BindingRecord {
  readonly variable: string;
  /**
   * Where the value sat in the call, so a renderer can find the node it came
   * from instead of looking for one that happens to carry the same text.
   */
  readonly path: readonly number[];
  /** How many siblings from `path` a rest pattern's value is, absent for one subterm (`Binding.run`). */
  readonly run?: number;
  /** Where a hole's variable is written, where that is not `path` (`Binding.at`). */
  readonly at?: readonly number[];
  readonly value: string;
  readonly role: NodeRole;
  readonly glyphColor: string;
  readonly shape?: Miniature;
}

/** One match's bindings, ready to be drawn. */
export function substitutionRecords(bindings: readonly Binding[]): BindingRecord[] {
  return bindings.map((binding) => {
    const canonical = canonicalAtom(binding.value);
    const role = atomRole(binding.value);
    const record: BindingRecord = {
      variable: `$${binding.name}`,
      path: [...binding.path],
      ...(binding.run === undefined ? {} : { run: binding.run }),
      ...(binding.at === undefined ? {} : { at: [...binding.at] }),
      // Drawn the way the node that carries it is, each name in its notation
      // and shortened as a label is, so the token and the node it leaves read
      // the same.
      value: drawnText(canonical),
      role,
      glyphColor: semanticGlyphColor(role),
    };
    // A compound value travels as the SUBGRAPH it is rather than as a pill with
    // its source text in it, so what is in flight is what lands. Absent rather
    // than null for a single atom, so a record says nothing where there is
    // nothing to say.
    const shape = miniature(canonical);
    return shape === null ? record : { ...record, shape };
  });
}

/** One drawn node, as much of it as this module reads. */
export interface DrawnNode {
  readonly text?: string;
  readonly cell?: string;
  readonly at?: readonly number[];
  readonly key?: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly scale?: number;
  readonly fill?: string;
}

/** One match: the cell the call is in, the cell the equation instance is in. */
export interface MatchGroup {
  readonly from: string;
  readonly into: string;
  readonly bindings: readonly BindingRecord[];
  /**
   * Every hole of the instance this match fills, in the order the equation is
   * written. Absent on a group built by hand, where the holes are then found
   * the old way, by the variable's own name.
   */
  readonly holes?: readonly BindingRecord[];
  /** The cell the frame after draws the value in once landed, where that is not `into`. */
  readonly landsIn?: string;
}

/** One routed value, ready to be interpolated between two frames. */
export interface RouteRecord extends BindingRecord {
  readonly into?: string;
  readonly targetPath?: readonly number[];
  /**
   * Where the value stands once it has landed, where that is not the hole at
   * `targetPath` in `into`: in the cell `landingCell`, the alternative a copy
   * a `match` takes lands in; at `landingPath`, a place after a gap written in
   * the middle of an expression, where the equation is written one way and
   * filled another; and as a rest pattern's run of `landingRun` siblings from
   * there.
   */
  readonly landingCell?: string;
  readonly landingPath?: readonly number[];
  readonly landingRun?: number;
  /**
   * How many siblings from `path` in `cell` the value leaves as, on the hop
   * that takes a rest pattern's run out of the call; absent on every other
   * hop, a fill leaving the one hole it was bound in among them.
   */
  readonly sourceRun?: number;
  readonly drawing?: { readonly source: BindingDrawing; readonly target: BindingDrawing };
  readonly cell: string;
  readonly originX: number;
  readonly originY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetKey: string;
  readonly sourceKey: string;
  readonly scale: number;
  readonly originWidth: number;
  readonly targetWidth: number;
  readonly bend: number;
  readonly fill: string;
  readonly textColor: string;
  readonly phase?: string;
  /**
   * The lambda form a fill crosses into from outside it, by its cell and path:
   * the value it carries is one the closure captures, and the lambda lights
   * while the value crosses its edge.
   */
  readonly captures?: readonly [cell: string, at: readonly number[]];
}

/**
 * Route each value from where it sat in the call into the equation's holes.
 *
 * A group is one match: `from` names the cell holding the call it read, and
 * `into` the cell holding the equation instance it is filling. Both are cells
 * of THIS frame, which is what makes the arrow readable: the call and the
 * equation are drawn side by side, so a viewer can see the value leave a form
 * that is there. Reading the origin out of an earlier frame put every token at
 * a coordinate that by then held nothing.
 *
 * The two ends are named separately because a position means something
 * different in each: at `[1]` the call `(f 1)` has the `1` and the instance
 * `(= (f $a) (* $a $a))` has `(f $a)`. And they are named per group rather than
 * once for the frame, because `(coin)` matches `(= (coin) Heads)` and
 * `(= (coin) Tails)` at the same time and each context belongs to one of them.
 *
 * A hole outside the group's own cell is not a destination however it is
 * spelled. Without that, every node whose text matched the variable was a
 * target, and a program whose equations share variable names fired a token into
 * each of them: on `ch05/06-specializecyclic.metta`, whose five equations all
 * bind `$a` and `$b`, 79 of 100 tokens flew into stored equations that are
 * drawn receded precisely because they are not what is happening.
 */
/**
 * Where one value lands, in the order it lands.
 *
 * The run says it: every occurrence of the variable in the equation drawn
 * beside the call, in document order. A group with no such account -- one built
 * by hand, or a record made before the run carried them -- falls back to the
 * nodes whose text is the variable's name, which is what this did before and is
 * right wherever nothing renamed anything. Each hole is the node where its
 * variable is WRITTEN, paired with the record that says where its value will
 * stand, which is null for a hole the fallback found.
 */
function holesOf(
  group: MatchGroup,
  binding: BindingRecord,
  currentNodes: readonly DrawnNode[],
  places: ReadonlyMap<string, ReadonlyMap<string, DrawnNode>>,
): (readonly [node: DrawnNode, hole: BindingRecord | null])[] {
  const told = group.holes;
  if (told === undefined) {
    return currentNodes
      .filter((node) => node.text === binding.variable && (node.cell ?? "") === group.into)
      .map((node) => [node, null] as const);
  }
  const found: (readonly [DrawnNode, BindingRecord])[] = [];
  for (const hole of told) {
    if (hole.variable !== binding.variable) continue;
    const node = drawnAt(places.get(group.into), hole.at ?? hole.path);
    if (node !== undefined) found.push([node, hole]);
  }
  return found;
}

/**
 * The drawn node a span stands as: the one at `path`, or for a run of siblings
 * the box round all of them, under a key no node has, since no one node is the
 * run and a renderer finding a node by that key would anchor the run to it.
 * Undefined where any of them is not drawn, and for a run of none.
 */
function spanNode(places: ReadonlyMap<string, DrawnNode> | undefined, path: readonly number[], run?: number): DrawnNode | undefined {
  if (run === undefined) return drawnAt(places, path);
  const nodes = spanPaths(path, run).map((one) => drawnAt(places, one));
  if (nodes.length === 0 || nodes.some((node) => node === undefined)) return undefined;
  const drawn = nodes as DrawnNode[];
  const [first] = drawn as [DrawnNode];
  const half = (node: DrawnNode): number => (node.width ?? 0) / 2;
  const left = Math.min(...drawn.map((node) => node.x - half(node)));
  const right = Math.max(...drawn.map((node) => node.x + half(node)));
  return {
    ...first,
    x: (left + right) / 2,
    y: drawn.reduce((sum, node) => sum + node.y, 0) / drawn.length,
    width: right - left,
    at: path,
    ...(first.key === undefined ? {} : { key: `${first.key}+${run}` }),
  };
}

export function geometryRecords(
  groups: readonly MatchGroup[],
  currentNodes: readonly DrawnNode[],
  options: {
    motion?: SubstitutionMotion;
    targetFills?: ReadonlyMap<string, string>;
    tokenSurface?: TokenSurface;
    /** The drawing of a span of a cell, now or on the frame after, a run of `run` siblings where one is given. */
    drawing?: (cell: string, path: readonly number[], future: boolean, run?: number) => BindingDrawing | null;
    /** The path of the innermost lambda form holding a position of a cell, or null where none does. */
    lambdaAround?: (cell: string, at: readonly number[]) => readonly number[] | null;
  } = {},
): RouteRecord[] {
  const motion = options.motion ?? DEFAULT_SUBSTITUTION_MOTION;
  const tokenSurface = options.tokenSurface ?? "graph";
  if (tokenSurface !== "graph" && tokenSurface !== "blocks") {
    throw new RangeError(`unknown token surface ${quoted(tokenSurface)}`);
  }
  const records: RouteRecord[] = [];
  // Each cell's nodes by the path each draws, so a hole or an origin is looked
  // up rather than searched for, a head folded into its expression's node
  // included (`drawnAt`).
  const places = new Map<string, Map<string, DrawnNode>>();
  for (const node of currentNodes) {
    const cell = node.cell ?? "";
    const held = places.get(cell) ?? new Map<string, DrawnNode>();
    held.set((node.at ?? []).join(","), node);
    places.set(cell, held);
  }
  for (const group of groups) {
    for (const binding of group.bindings) {
      // A run of none carries nothing: no sibling stands in the call to leave,
      // and the bind step fills its holes with the empty list it projects to.
      if (binding.run === 0) continue;
      // Where this value LANDS, said by the run: `holes` is every occurrence of
      // the variable in the equation, in the order the equation is written.
      // Looked up by POSITION, the way the origin below is, rather than found
      // by matching a node's text against the variable's name -- which read the
      // picture instead of the run and returned the holes in painting order, so
      // a value filled them in whatever order the boxes happened to be laid out
      // in rather than from the top down [reported 2026-09-06].
      const targets = holesOf(group, binding, currentNodes, places);
      // A value comes from WHERE IT SAT in the call. Unification is positional,
      // so the binding carries that position and the node is looked up rather
      // than searched for: a node that merely carries the same text is a
      // different value spelled the same way, and an invented point is not a
      // place in the program at all. Both drew an arrow claiming a propagation
      // the run never performed.
      const origin = spanNode(places.get(group.from), binding.path, binding.run);
      if (origin === undefined) continue;
      const sourceDrawing = options.drawing?.(group.from, binding.path, false, binding.run);
      // Where a hole's value stands once landed: its record's place and run,
      // or the hole itself for one the fallback found.
      const landed = ([node, hole]: readonly [DrawnNode, BindingRecord | null]): readonly [readonly number[], number | undefined] =>
        hole === null ? [node.at ?? [], undefined] : [hole.path, hole.run];
      // The value BINDS, then SUBSTITUTES. It goes from the call into the first
      // hole, which is where the match binds it: `holes` lists them in the order
      // the term is written, and an equation's head and the pattern of a `let`,
      // `case` or `chain` are written before the scope they bind. From that hole
      // it fills every other occurrence of the variable at once, which is what
      // applying a substitution does. Filling each hole from the hole before it
      // drew factorial's 0 travelling from `(> 0 0)` into the multiplication and
      // on into `(- $a 1)`, a propagation the run never performs [reported
      // 2026-09-27: "Let $y $x, $y <- $x, THEN it substitutes to the rest"];
      // the fan from the call before that said the value appeared everywhere
      // without being bound anywhere [reported 2026-09-06].
      const [bound] = targets[0] ?? [];
      const [boundPath, boundRun] = targets[0] === undefined ? [[], undefined] : landed(targets[0]);
      const boundDrawing =
        bound === undefined || targets.length < 2
          ? undefined
          : options.drawing?.(group.into, boundPath, true, boundRun);
      const fills = targets.length - 1;
      targets.forEach(([target, hole], targetIndex) => {
        const from = targetIndex === 0 ? origin : (bound as DrawnNode);
        // A value already standing where it binds, as one a lambda or a `case`
        // took into its pattern the step before, has no hop to make: its fills
        // leave from where it stands.
        if (targetIndex === 0 && target.key !== undefined && target.key === origin.key) return;
        const targetKey = target.key ?? "";
        const distance = distanceBetween(target.x - from.x, target.y - from.y);
        const direction = target.x < from.x ? -1 : 1;
        // The fills leave one point together, so their arrows are bent apart by
        // `fanSpacing` either side of the middle one. The binding hop is alone.
        const spread =
          targetIndex === 0 ? 0 : (targetIndex - 1 - (fills - 1) / 2) * motion.fanSpacing;
        const fill =
          options.targetFills?.get(targetKey) ?? from.fill ?? origin.fill ?? "#58a6ff";
        const [landingPath, landingRun] = landed([target, hole]);
        const landsElsewhere = landingRun !== undefined || landingPath.join() !== (target.at ?? []).join();
        // A binding's span is the hop's own: a fill leaves the hole it was
        // bound in, whatever the binding took from the call.
        const { run, at: _written, ...shown } = binding;
        const routed: RouteRecord = {
          ...shown,
          ...(targetIndex === 0 && run !== undefined ? { sourceRun: run } : {}),
          // The cell the value came OUT of, which is what says two bindings in
          // different frames are about the same call rather than about two
          // heads that share a name.
          cell: group.from,
          into: group.into,
          targetPath: target.at ?? [],
          ...(group.landsIn === undefined ? {} : { landingCell: group.landsIn }),
          ...(landsElsewhere ? { landingPath, ...(landingRun === undefined ? {} : { landingRun }) } : {}),
          originX: from.x,
          originY: from.y,
          targetX: target.x,
          targetY: target.y,
          targetKey,
          sourceKey: from.key ?? "",
          // The token is drawn at the size of the trees it moves between.
          // Without this it was drawn at full size while the graph around it
          // was scaled to fit its box, so on a program drawn at 0.35 a binding
          // was nearly three times the height of the nodes it was travelling
          // between.
          scale: target.scale ?? from.scale ?? 1,
          originWidth: from.width ?? Math.max(28, textUnits(binding.value) * CHAR_W + 14),
          targetWidth:
            target.width ?? Math.max(26, (textUnits(binding.variable) + 1) * SITE_SETTINGS.unitWidth),
          bend:
            direction *
              Math.min(
                motion.curveMaxBend,
                motion.curveMinBend + distance * motion.curveDistanceRatio,
              ) +
            spread,
          fill,
          textColor: semanticTokenTextColor(binding.role, tokenSurface),
        };
        const targetDrawing = options.drawing?.(group.landsIn ?? group.into, landingPath, true, landingRun);
        const fromDrawing = targetIndex === 0 ? sourceDrawing : boundDrawing;
        // A hole inside a lambda that the value comes into from outside it is
        // one the closure captures: `$offset`'s 10 filling the body of
        // `(|-> ($x) (+ $x $offset))`. A value that stands inside the lambda
        // already, its own argument taken into its parameter, captures nothing.
        const scope = options.lambdaAround?.(group.into, target.at ?? []) ?? null;
        const inside = scope !== null && (from.cell ?? group.from) === group.into &&
          (from.at ?? []).length >= scope.length && scope.every((step, depth) => (from.at ?? [])[depth] === step);
        const captured = scope !== null && !inside ? { captures: [group.into, scope] as const } : {};
        records.push(fromDrawing && targetDrawing ? { ...routed, ...captured,
          drawing: { source: fromDrawing, target: targetDrawing },
        } : { ...routed, ...captured });
      });
    }
  }
  return records;
}

/** What tells two routed values apart, across frames. */
function identity(record: RouteRecord): string {
  return [record.variable, record.value, record.sourceKey, record.targetKey].join("\u0000");
}

/** How a step's bindings are timed: each one's start as a share of the step, and the step's length. */
interface RouteSchedule {
  readonly firstById: ReadonlyMap<string, RouteRecord>;
  readonly secondById: ReadonlyMap<string, RouteRecord>;
  readonly order: readonly string[];
  /** The hop whose target is each hop's source, which it waits for. */
  readonly predecessor: ReadonlyMap<string, string>;
  /** Where in the step each binding setting out begins, from 0 to 1. */
  readonly starts: ReadonlyMap<string, number>;
  /** The share of the step one hop takes. */
  readonly span: number;
  /**
   * How many hop-lengths the step takes: 1 for one hop or none, 2 for a value
   * that binds and then fills, and a stagger more for each value set out behind
   * another.
   */
  readonly length: number;
}

/** A record that is present but says nothing is a transfer; only an absent one has no phase at all. */
function phaseOf(table: ReadonlyMap<string, RouteRecord>, id: string): string {
  const held = table.get(id);
  return held === undefined ? "" : (held.phase ?? "transfer");
}

/**
 * The phases in which a value sets out along its route: a transfer, which
 * lands, and a probe, which goes out to a pattern that refuses the value and
 * comes back.
 */
const SETTING_OUT: ReadonlySet<string> = new Set(["transfer", "probe"]);

/**
 * Records carried out to a pattern that refuses their value and back: a `case`
 * key tried against a row that does not match it. Built as a binding into that
 * pattern is, with the value's own drawing at both ends, since it lands
 * nowhere.
 */
export function probing(records: readonly RouteRecord[]): RouteRecord[] {
  return records.map((record) => ({ ...record, phase: "probe" }));
}

/**
 * When each binding setting out between two frames runs.
 *
 * A hop takes one length and waits for the hop that fills its source, starting
 * the moment that one lands, together with every other hop waiting on it: a
 * variable's binding and then all its other holes at once. Only hops with
 * nothing to wait for start `arrivalStagger` apart within their destination
 * cell, in the order the rule reads them, so different values feeding one
 * equation read as happening in turn
 * rather than as one flash [reported 2026-09-04]. `length` is what the pacing
 * asks for: a step whose values take two hop-lengths is given twice the time
 * and the drawings of one, so every beat of every hop keeps the length one hop
 * has.
 * Time/space: O(routes + edges).
 */
function routeSchedule(first: readonly RouteRecord[], second: readonly RouteRecord[], motion: SubstitutionMotion): RouteSchedule {
  const firstById = new Map(first.map((record) => [identity(record), record]));
  const secondById = new Map(second.map((record) => [identity(record), record]));
  const order = [...new Set([...firstById.keys(), ...secondById.keys()])];
  // The bindings starting their journey on this frame, in the order the rule
  // reads them, so each can run behind the one before it. A binding already in
  // flight is not part of the sequence: it has arrived and holds.
  const settingOut = order.filter(
    (id) => SETTING_OUT.has(phaseOf(secondById, id)) && phaseOf(firstById, id) !== phaseOf(secondById, id),
  );
  // A copy can leave a hole only after the value has reached that hole. This is
  // a precedence schedule: arrivalStagger orders sources inside one destination
  // while dependency edges order a binding before its fills.
  const byTarget = new Map<string, string>();
  const endpoint = (record: RouteRecord, key: string): string => JSON.stringify([record.variable, record.value, key]);
  for (const id of order) {
    const record = secondById.get(id) ?? firstById.get(id)!;
    if (record.targetKey !== "") byTarget.set(endpoint(record, record.targetKey), id);
  }
  const predecessor = new Map<string, string>();
  for (const id of order) {
    const record = secondById.get(id) ?? firstById.get(id)!;
    const parent = byTarget.get(endpoint(record, record.sourceKey));
    if (parent !== undefined && parent !== id) predecessor.set(id, parent);
  }
  const pending = new Set(settingOut);
  const starts = new Map<string, number>();
  const children = new Map<string, string[]>();
  const ready: string[] = [];
  // Hops carrying one value out of one place leave together: a variable's
  // fills from the hole it stands in, which on a step after a binder took the
  // value in wait on no hop of their own.
  const beats = new Map<string, Map<string, number>>();
  // Only a hop waiting on nothing takes a place in the stagger. Giving every hop
  // its place in the rule's order as a floor started the fifth fill of one
  // variable at 4 x 0.28, after the binding had landed and its siblings had
  // left.
  for (const id of settingOut) {
    const parent = predecessor.get(id);
    if (parent === undefined || !pending.has(parent)) {
      const record = (secondById.get(id) ?? firstById.get(id))!;
      const place = endpoint(record, record.sourceKey);
      const lane = record.into ?? record.cell;
      const local = beats.get(lane) ?? new Map<string, number>();
      beats.set(lane, local);
      let beat = local.get(place);
      if (beat === undefined) {
        beat = local.size * motion.arrivalStagger;
        local.set(place, beat);
      }
      starts.set(id, beat);
      ready.push(id);
    } else {
      const followers = children.get(parent) ?? [];
      followers.push(id);
      children.set(parent, followers);
    }
  }
  let duration = 1;
  for (let index = 0; index < ready.length; index += 1) {
    const id = ready[index]!;
    const finish = starts.get(id)! + 1;
    duration = Math.max(duration, finish);
    for (const child of children.get(id) ?? []) {
      starts.set(child, finish);
      ready.push(child);
    }
  }
  if (ready.length !== settingOut.length) throw new RangeError("cyclic substitution routes cannot propagate a value");
  const span = 1 / duration;
  for (const [id, start] of starts) starts.set(id, start * span);
  return { firstById, secondById, order, predecessor, starts, span, length: duration };
}

/** How many hop-lengths the bindings setting out between two frames take, at least 1. */
export function scheduleLength(
  first: readonly RouteRecord[],
  second: readonly RouteRecord[],
  motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
): number {
  return routeSchedule(first, second, motion).length;
}

/** Move values into holes, then hand tokens to materialized keyed atoms. */
export function interpolateSubstitutions(
  first: readonly RouteRecord[],
  second: readonly RouteRecord[],
  amount: number,
  motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
  morphSource = false,
): SubstitutionPlacement[] {
  const { firstById, secondById, order, predecessor, starts, span } = routeSchedule(first, second, motion);
  const placements: SubstitutionPlacement[] = [];
  for (const id of order) {
    const before = firstById.get(id);
    const after = secondById.get(id);
    const record = after ?? (before as RouteRecord);
    const beforePhase = before === undefined ? "" : (before.phase ?? "transfer");
    const afterPhase = after === undefined ? "" : (after.phase ?? "transfer");
    // This binding's own clock. One that waits its turn has not started when
    // the frame does and has finished before the frame ends.
    const began = starts.get(id);
    const local =
      began === undefined ? amount : Math.min(1, Math.max(0, (amount - began) / span));
    let progress: number;
    let routeOpacity: number;
    let tokenOpacity: number;
    let targetOpacity: number;
    let sourceHighlight: number;
    let reveal = 0, prepare = 0;
    // Each quantity ends a beat where the next beat starts it, so a binding
    // drawn as one step settles is drawn the same as the next step leaves. The
    // source's light is one of them: it rises through the step that reads the
    // value, stays on while the arrow is drawn and the value travels, and goes
    // out with the arrow once the value has landed. Its source beat's strength
    // ending at one and its transfer's starting from the route's nothing put
    // the light out for the first drawings of every transfer [measured
    // 2026-09-27T02:18:41+10:00: ai-tmp/ai-binding-probe-svgtext.mjs, (twice
    // 21)'s source outline 1.000 at drawing 28, absent at 29 and 30, 0.093 at
    // 32]. A hop whose source is a hole an earlier hop fills is lit only once
    // its own arrow starts, since the value is not there before.
    if (afterPhase === "source") {
      progress = 0;
      routeOpacity = 0;
      // Nothing travels on the beat that reads a value, in either lane.
      tokenOpacity = 0;
      sourceHighlight = predecessor.has(id) ? 0 : beforePhase === "" ? amount : 1;
      targetOpacity = 0;
    } else if (afterPhase === "transfer") {
      const continuing = beforePhase === "transfer";
      // Read the source while drawing the route; shape the destination; travel.
      // These are ordered phases of each dependency-scheduled hop.
      reveal = continuing ? 1 : Math.min(1, local * 3);
      prepare = continuing ? 1 : Math.max(0, Math.min(1, local * 3 - 1));
      progress = continuing ? 1 : Math.max(0, Math.min(1, local * 3 - 2));
      routeOpacity = continuing ? 1 : Math.min(1, local / motion.enterFraction);
      sourceHighlight = beforePhase === "source" && !predecessor.has(id) ? 1 : routeOpacity;
      // Full brightness only where there is something for the token to be
      // continuous WITH. A token already travelling is one. A token the source
      // phase drew is one too, but only in a lane that drew the source AS a
      // token: the blocks lane brightens the block instead, so a token there
      // starting at full brightness sat on the glyph it came from for the whole
      // first beat of its journey [reported 2026-09-04].
      tokenOpacity = prepare < 1 ? 0 :
        beforePhase === "transfer" || (morphSource && beforePhase === "source" && !predecessor.has(id))
          ? 1
          : routeOpacity *
            (motion.sourceOpacity + (1 - motion.sourceOpacity) * progress);
      targetOpacity = Math.min(
        1,
        Math.max(0, progress - motion.targetGlowStart) / (1 - motion.targetGlowStart),
      );
    } else if (afterPhase === "probe") {
      // Out to the pattern that refuses it and back on its own clock, as one
      // smooth swing: the arrow is drawn on the way out and fades on the way
      // back, nothing is shaped or lit where it turns, since it lands nowhere,
      // and its source is lit while it is out.
      const out = local <= 0 || local >= 1 ? 0 : Math.sin(Math.PI * local);
      progress = out * out;
      reveal = Math.min(1, local * 2);
      routeOpacity = out;
      tokenOpacity = Math.min(1, out * 3);
      targetOpacity = 0;
      sourceHighlight = out;
    } else if (beforePhase === "probe") {
      // It came back on the step before, and nothing of it is left.
      progress = 0;
      routeOpacity = 0;
      tokenOpacity = 0;
      targetOpacity = 0;
      sourceHighlight = 0;
    } else if (beforePhase === "transfer") {
      reveal = prepare = 1;
      progress = 1;
      routeOpacity = Math.max(0, 1 - amount / motion.exitFraction);
      tokenOpacity = Math.max(0, 1 - amount);
      targetOpacity = Math.max(0, 1 - amount / motion.targetGlowExitFraction);
      sourceHighlight = routeOpacity;
    } else {
      // A source beat no transfer followed: its light goes out, and nothing
      // had set out to travel.
      progress = 0;
      routeOpacity = 0;
      tokenOpacity = 0;
      sourceHighlight = predecessor.has(id) ? 0 : Math.max(0, 1 - amount);
      targetOpacity = 0;
    }
    if (Math.max(routeOpacity, tokenOpacity, targetOpacity, sourceHighlight) <= 0) continue;
    placements.push({
      ...(record.drawing ? { drawing: record.drawing } : {}),
      reveal, prepare,
      variable: record.variable,
      value: record.value,
      shape: record.shape ?? null,
      originX: record.originX,
      originY: record.originY,
      targetX: record.targetX,
      targetY: record.targetY,
      scale: record.scale || 1,
      targetKey: record.targetKey,
      originWidth: record.originWidth,
      targetWidth: record.targetWidth,
      bend: record.bend,
      fill: record.fill,
      progress,
      opacity: routeOpacity,
      tokenOpacity,
      targetOpacity,
      sourceHighlight,
      sourceKey: record.sourceKey,
      textColor: record.textColor,
      role: record.role,
      ...(record.captures === undefined ? {} : { captures: record.captures }),
    });
  }
  return placements;
}

/** Target keys mapped to obsolete variable labels during materialization. */
export function outgoingSubstitutionTargets(
  first: readonly RouteRecord[],
  second: readonly RouteRecord[],
): Map<string, string> {
  if (second.length > 0) return new Map();
  return new Map(
    first
      // A probe comes back, and leaves nothing in the pattern it tried.
      .filter((record) => record.targetKey !== "" && record.phase !== "probe")
      .map((record) => [record.targetKey, record.variable]),
  );
}

/** How strongly one travelling value is drawn. */
export function tokenOpacityOf(placement: SubstitutionPlacement): number {
  return placement.tokenOpacity ?? placement.opacity;
}

/**
 * How a value that has landed hands over to what it lands as, over the step
 * after it lands, where what it lands as is not already drawn beneath it: the
 * nodes or blocks it lands as rise under the travelling copy while the copy
 * stays whole, and the copy fades from over them once they are whole. The
 * graph lane hands every landed value over so. In the block lane the keyed
 * ink rises during enclosing reflow, then the copy and block regain their
 * natural size together while the copy fades. No extra landing beat is added.
 *
 * The copy is drawn as what it lands as at the end of its hop, so while
 * either is whole the value is. Crossfaded, the copy going as the nodes came,
 * one drawn over the other is `1 - a + a²` of the value's strength at `a`
 * through the step, three quarters in the middle, which read as the value
 * fading out and back in [reported 2026-09-28: "the atoms look like they fade
 * out for a second before coming back in"]; drawn whole at once under the
 * copy, the nodes were cut in, drawn from nothing to whole between two
 * drawings [measured 2026-09-28T15:33:07+10:00: test/no-flicker.test.ts on
 * the snapshot drawing them so, 11 runs failing]. The rise and the fade are
 * each a cut if drawn in too few drawings, so each takes half the step, the
 * split that gives the shorter of the two the most time.
 */
export function handover(amount: number): { readonly landed: number; readonly copy: number } {
  const landed = Math.min(1, Math.max(0, 2 * amount));
  const copy = amount <= 0.5 ? 1 : Math.max(0, 2 - 2 * amount);
  return { landed, copy };
}

/** Keep one source token until destination paths visibly fan apart. */
export function fanoutTokens(
  placements: readonly TokenVisual[],
  sourceGroups: readonly (readonly [string, number, number, string])[],
  motion: SubstitutionMotion,
): TokenVisual[] {
  const grouped = new Map<string, { key: readonly [string, number, number, string]; items: TokenVisual[] }>();
  placements.forEach((placement, index) => {
    const group = sourceGroups[index] as readonly [string, number, number, string];
    const key = group.join("\u0000");
    const held = grouped.get(key);
    if (held === undefined) grouped.set(key, { key: group, items: [placement] });
    else held.items.push(placement);
  });
  const output: TokenVisual[] = [];
  for (const { key: group, items } of grouped.values()) {
    if (items.length === 1) {
      const only = items[0] as TokenVisual;
      if (only.opacity > 0) output.push(only);
      continue;
    }
    let separation = 0;
    for (let index = 0; index < items.length; index += 1) {
      for (let other = index + 1; other < items.length; other += 1) {
        const left = items[index] as TokenVisual;
        const right = items[other] as TokenVisual;
        separation = Math.max(separation, distanceBetween(left.x - right.x, left.y - right.y));
      }
    }
    const tokenWidth = Math.max(...items.map((item) => item.width));
    const separationRatio = separation / Math.max(1, tokenWidth);
    const linear = Math.min(
      1,
      Math.max(
        0,
        (separationRatio - motion.fanoutSplitStartRatio) /
          (motion.fanoutSplitEndRatio - motion.fanoutSplitStartRatio),
      ),
    );
    const split = linear * linear * (3 - 2 * linear);
    const shared = Math.max(...items.map((item) => item.opacity)) * (1 - split);
    const leader = items[0] as TokenVisual;
    if (shared > 0) {
      output.push({
        key: JSON.stringify(["shared", group[0], group[3]]),
        value: leader.value,
        fill: leader.fill,
        x: group[1],
        y: group[2],
        width: tokenWidth,
        opacity: shared,
        textColor: leader.textColor,
        role: leader.role,
        scale: leader.scale,
        shape: leader.shape,
      });
    }
    for (const item of items) {
      if (item.opacity * split <= 0) continue;
      output.push({
        ...item,
        opacity: item.opacity * split,
        // The value's own shape, and its own little graph where it has one.
        // Dropping the role here drew a fanned-out copy as a generic pill while
        // the shared token before it wore the value's shape, so one value
        // changed shape as it split.
      });
    }
  }
  return output;
}

/**
 * What a travelling value looks like: a pill, or the graph it is.
 *
 * A compound value carried its SOURCE TEXT across the picture in a pill and
 * then landed as several nodes joined by lines, so the thing that travelled was
 * not the thing that arrived [reported 2026-09-04]. One atom is still a pill,
 * because one atom is what a pill is.
 */
function tokenBody(
  token: TokenVisual,
  fontSize: number,
): string {
  if (token.shape === null) {
    const points = sampleShape(token.role, token.width, SHAPE_POINTS, token.scale);
    return (
      `<polygon points="${pointsAttr(points)}" ` +
      `fill="${escapeAttr(token.fill)}" ` +
      'stroke="#d29922" stroke-width="0.8"/>' +
      `<text x="${labelX(points).toFixed(3)}" y="0" font-size="${(fontSize * token.scale).toFixed(3)}" ` +
      `fill="${escapeAttr(token.textColor)}" ` +
      'text-anchor="middle" dominant-baseline="central" ' +
      `${faceAttributes(faceOf(token.role))}>` +
      `${escapeText(token.value)}</text>`
    );
  }
  const parts: string[] = [];
  const places = token.shape.nodes;
  const scale = token.scale;
  const outlines = places.map((place) => sampleShape(place.role, place.w, SHAPE_POINTS, scale));
  // The lines first, each from border to border of the nodes it joins.
  for (const [left, right] of token.shape.edges) {
    const start = places[left] as (typeof places)[number];
    const end = places[right] as (typeof places)[number];
    const ends = clipLine(
      { x: start.x * scale, y: start.y * scale, points: outlines[left] as Point[] },
      { x: end.x * scale, y: end.y * scale, points: outlines[right] as Point[] },
    );
    if (ends === null) continue;
    parts.push(
      `<line x1="${ends[0].toFixed(3)}" y1="${ends[1].toFixed(3)}" ` +
        `x2="${ends[2].toFixed(3)}" y2="${ends[3].toFixed(3)}" ` +
        'stroke="#d29922" stroke-width="1" opacity="0.8"/>',
    );
  }
  places.forEach((place, index) => {
    parts.push(
      `<g transform="translate(${(place.x * scale).toFixed(3)} ${(place.y * scale).toFixed(3)})">` +
        `<polygon points="` +
        `${pointsAttr(outlines[index] as Point[])}" ` +
        `fill="${escapeAttr(token.fill)}" ` +
        'stroke="#d29922" stroke-width="0.8"/>' +
        `<text x="${labelX(outlines[index] as Point[]).toFixed(3)}" y="0" font-size="${(fontSize * scale * 0.72).toFixed(3)}" ` +
        `fill="${escapeAttr(token.textColor)}" ` +
        'text-anchor="middle" dominant-baseline="central" ' +
        `${faceAttributes(faceOf(place.role))}>` +
        `${escapeText(place.text)}</text></g>`,
    );
  });
  return parts.join("");
}

/**
 * What is drawn at one end of a route, by the key of the node or glyph drawn
 * there: its outline, sampled as `sampleSilhouette` samples it about the point
 * it is drawn about.
 * A lane that has no answer for a key leaves the value's own token outline to
 * stand in at the origin, and a hole's at the destination.
 */
export type OutlineAt = (key: string) => readonly Point[] | undefined;

/**
 * How a step's bindings are drawn: the size their text is set at, each text in
 * its role's face, and what each end is drawn as.
 */
export interface SubstitutionDrawingOptions {
  readonly fontSize?: number;
  readonly motion?: SubstitutionMotion;
  readonly outlineAt?: OutlineAt;
  /** A lane's carry geometry; graph drawings use their ordinary morph. */
  readonly interpolateInk?: InkBlend;
  /** Observe the visible value layer in stage coordinates, including its opacity. */
  readonly onValueInk?: (ink: readonly Primitive[]) => void;
}

/** How a lane draws a value part way between the ink it leaves as and the ink it lands as. */
export type InkBlend = (from: readonly Primitive[], to: readonly Primitive[], amount: number) => readonly Primitive[];

/** The control point of the curve a value travels along, `bend` to one side of the straight line between its ends. */
function flightControl(placement: SubstitutionPlacement): Point {
  const dx = placement.targetX - placement.originX;
  const dy = placement.targetY - placement.originY;
  const distance = Math.max(1, distanceBetween(dx, dy));
  return [
    (placement.originX + placement.targetX) / 2 + (-dy / distance) * placement.bend,
    (placement.originY + placement.targetY) / 2 + (dx / distance) * placement.bend,
  ];
}

/** Where a travelling value is drawn: `progress` of the way along its quadratic from where it stood to where it lands. */
function flightPoint(placement: SubstitutionPlacement): Point {
  const [controlX, controlY] = flightControl(placement);
  const along = placement.progress, rest = 1 - along;
  return [
    rest * rest * placement.originX + 2 * rest * along * controlX + along * along * placement.targetX,
    rest * rest * placement.originY + 2 * rest * along * controlY + along * along * placement.targetY,
  ];
}

/** The box round every primitive drawn at a strength above nothing, moved to `(x, y)`; null where none is. Time: O(k). */
function inkBounds(ink: readonly Primitive[], x: number, y: number): Bounds | null {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const primitive of ink) {
    if (primitive.kind === "hit" || primitive.opacity <= 0) continue;
    const [l, t, r, b] = primitiveBounds(primitive);
    left = Math.min(left, l); top = Math.min(top, t); right = Math.max(right, r); bottom = Math.max(bottom, b);
  }
  return left > right ? null : [left + x, top + y, right + x, bottom + y];
}

/** The area two boxes share. */
function sharedArea(first: Bounds | null, second: Bounds): number {
  if (first === null) return 0;
  return Math.max(0, Math.min(first[2], second[2]) - Math.max(first[0], second[0])) *
    Math.max(0, Math.min(first[3], second[3]) - Math.max(first[1], second[1]));
}

/**
 * How much of a hole the value travelling into it covers at `progress`, as a
 * share of what it covers once it has landed: the area the box it is drawn in
 * shares with the hole's box, over the area its landed box shares with it. It
 * is 0 until the value is drawn over the hole and 1 as it lands, a value
 * narrower than its hole included, so the hole gives way as far as it is
 * covered: the incoming value is drawn over the outgoing hole, and the hole is
 * not faded before the value reaches it, as Android's
 * MaterialContainerTransform FADE_MODE_IN "should only fade in the incoming
 * content, without changing the opacity of the outgoing content" [source
 * 2026-09-30T23:08:28+10:00:
 * https://developer.android.com/reference/com/google/android/material/transition/MaterialContainerTransform#FADE_MODE_IN;
 * reported 2026-09-30: "the variable text should STAY, and then when it gets
 * substituted it is like that already does it, covering the text"]. Normalised
 * by the landed cover rather than the hole's area, since a value landed in a
 * wider hole covers only its middle, and a hole kept whole until then read
 * `$2 0` round the landed 2 [measured 2026-09-30T23:13:13+10:00: factorial's
 * block drawings 306 and 310 on branch hole-covered]. A value not drawn yet
 * covers nothing; one whose landing does not reach its hole covers it once it
 * has landed.
 * Time: O(k), k the primitives the value is drawn as.
 */
function covered(placement: SubstitutionPlacement, hole: Bounds, interpolateInk: InkBlend, progress: number): number {
  const drawing = placement.drawing;
  if (drawing === undefined || tokenOpacityOf(placement) <= 0) return 0;
  const landed = sharedArea(inkBounds(drawing.target.ink, placement.targetX, placement.targetY), hole);
  if (landed <= 0) return progress >= 1 ? 1 : 0;
  const [x, y] = flightPoint({ ...placement, progress });
  return Math.min(1, sharedArea(inkBounds(interpolateInk(drawing.source.ink, drawing.target.ink, progress), x, y), hole) / landed);
}

/**
 * Where a lane's drawings of a step fall about the one being drawn: the
 * amounts it was drawn at one, two and more drawings before it (the step's
 * start where that is before it), one fewer than a hole gives way over, and
 * how many drawings are left before the step settles.
 */
export interface DrawingGrid {
  readonly earlier: readonly number[];
  readonly left: number;
}

/** What a binding's placements share at every amount of a step, its source and target, which matches a placement with itself a drawing before. */
export const routeKey = (placement: { readonly sourceKey: string; readonly targetKey: string }): string =>
  JSON.stringify([placement.sourceKey, placement.targetKey]);

/**
 * The fewest drawings a hole gives way over. test/no-flicker.test.ts takes a
 * change of more than half a node's or block's strength between two drawings
 * for a cut (`CUT`), and a hole given way at exactly that pace sat on the
 * bound, a rounding over it; over three, each drawing changes it by a third.
 */
export const GIVE_WAY_DRAWINGS = 3;

/**
 * How far a hole has given way at a drawing, from how far its value's copy
 * covers it there and at the drawings before (`covers[j]` is the cover `j`
 * drawings back, 0 where the copy was not drawn yet) and how many drawings
 * are left before the step settles (`left`).
 *
 * A copy can cover its hole within one drawing: a value carried at full
 * speed through the middle of a step of several hops came over its hole
 * between progress 0.90 and 1.0 of its flight, and the hole went from whole
 * to gone in one drawing [measured 2026-10-01T14:17:02+10:00:
 * ai-tmp/ai-probe-cover-rate.mjs on f78f734, fitted carry dependent drawing 56,
 * recursive 56, siblings 61]. So the hole gives way no faster than a third a
 * drawing, behind its cover: the largest share at or under the cover that rises
 * no more than that, which is a greedy shaper's output, the min-plus
 * convolution of its input with the line of its rate [source: J.-Y. Le Boudec
 * and P. Thiran, Network Calculus, LNCS 2050, Springer 2001, Theorem 1.5.1], on
 * the drawings: the least of each earlier cover with a third for each drawing
 * since. What a copy covers in its last drawing is given way under it once it
 * has landed, still covered. And a hole is gone by the step's end at the same
 * pace, since the next step draws it gone: at least one less a third for each
 * drawing left, the only place a hole may give way ahead of its cover.
 * Time: O(n), n the covers given.
 */
export function giveWay(covers: readonly number[], left: number): number {
  let shaped = Infinity;
  covers.forEach((cover, back) => { shaped = Math.min(shaped, cover + back / GIVE_WAY_DRAWINGS); });
  return Math.min(1, Math.max(0, shaped, 1 - left / GIVE_WAY_DRAWINGS));
}

/**
 * How far the hole `placement` carries its value into has given way
 * (`giveWay`), its copy measured where it is now and where it was at each
 * earlier drawing (`SubstitutionPlacement.earlier`), with `left` drawings to
 * go before the step settles; with neither, as far as the copy covers it.
 * Time: O(n k), n the drawings measured and k the primitives the value is drawn as.
 */
export function opened(placement: SubstitutionPlacement, hole: Bounds, interpolateInk: InkBlend = blendInk, left = Infinity): number {
  const covers = [placement.progress, ...(placement.earlier ?? [])]
    .map((progress) => progress === null ? 0 : covered(placement, hole, interpolateInk, progress));
  return giveWay(covers, left);
}

/**
 * A step's bindings as three layers, which a lane stacks bottom to top with
 * its own drawing between them where it needs to.
 */
export interface SubstitutionLayers {
  /** Each route with its arrowhead, and the hops before it, cut to the outlines they join. */
  readonly lines: string;
  /** What travels: a value's drawing or token. */
  readonly values: string;
  /** The yellow a binding lights round the value it reads and round the place it lands. */
  readonly outlines: string;
}

/** A sampled outline, or nothing where it has no points. */
function drawn(points: readonly Point[] | undefined): readonly Point[] | undefined {
  return points !== undefined && points.length > 0 ? points : undefined;
}

/** A drawing's silhouette sampled as every outline is, or nothing where it has none. */
function sampled(silhouette: Silhouette | null | undefined): readonly Point[] | undefined {
  return silhouette === null || silhouette === undefined ? undefined : silhouettePoints(silhouette);
}

/**
 * The two outlines a routed value's route runs between, where each is drawn.
 *
 * At the origin, the silhouette the value is outlined with where it carries
 * its drawing, else whatever is drawn under its key there, else the token it
 * travels as. At the destination, the hole, morphing into the silhouette the
 * value lands as while the destination is shaped (`prepare`), since those are
 * what is drawn there: the hole until the destination is shaped, the value's
 * outline once it is. Both are sampled alike about the destination, so they
 * morph point for point.
 */
function routeEnds(placement: SubstitutionPlacement, outlineAt?: OutlineAt): readonly [Outlined, Outlined] {
  const scale = placement.scale || 1;
  const source =
    sampled(placement.drawing?.source.outline) ??
    drawn(outlineAt?.(placement.sourceKey)) ??
    sampleShape(placement.role, placement.originWidth, SHAPE_POINTS, scale);
  const hole =
    placement.targetOutline ??
    drawn(outlineAt?.(placement.targetKey)) ??
    sampleShape("variable", placement.targetWidth, SHAPE_POINTS, scale);
  const landing = sampled(placement.drawing?.target.outline);
  const target =
    landing === undefined || landing.length !== hole.length
      ? hole
      : hole.map(([x, y], index): Point => {
        const [toX, toY] = landing[index] as Point;
        return [x + (toX - x) * placement.prepare, y + (toY - y) * placement.prepare];
      });
  return [
    { x: placement.originX, y: placement.originY, points: source },
    { x: placement.targetX, y: placement.targetY, points: target },
  ];
}

/** A quadratic curve's length, summed over `samples` chords. Time: O(samples). */
function curveLength({ start, control, end }: Quadratic, samples: number): number {
  let length = 0;
  let [previousX, previousY] = start;
  for (let sample = 1; sample <= samples; sample += 1) {
    const at = sample / samples;
    const rest = 1 - at;
    const x = rest * rest * start[0] + 2 * rest * at * control[0] + at * at * end[0];
    const y = rest * rest * start[1] + 2 * rest * at * control[1] + at * at * end[1];
    length += distanceBetween(x - previousX, y - previousY);
    previousX = x;
    previousY = y;
  }
  return length;
}

/** A quadratic curve as an SVG path. */
function curvePath({ start, control, end }: Quadratic): string {
  return `M ${start[0].toFixed(3)} ${start[1].toFixed(3)} Q ` +
    `${control[0].toFixed(3)} ${control[1].toFixed(3)} ${end[0].toFixed(3)} ${end[1].toFixed(3)}`;
}

/**
 * A step's bindings, drawn: each route cut to the borders of what it joins,
 * what travels along it, and the yellow round each end, as the three layers a
 * lane stacks.
 *
 * A route runs from the border of what is drawn at its origin to the border of
 * what is drawn at its destination, its arrowhead's point on that border, and
 * no part of it is drawn inside either [reported 2026-09-27: "the yellow arrow
 * should not be on the actual node, it should be outside of the node, and when
 * pointing to a node, it points to the border of the node"]. Started at the
 * origin's centre, a route was drawn across the face of the value it left; a
 * route fades as its exposed length contracts below `overlapPadding`. The
 * value itself still travels from the centre of where it stands to the centre
 * of where it lands, along the whole curve.
 * Time: O(p (k log L + s)) for p placements, outlines of k points, routes L
 * long and `pathSamples` s, and O(t^2) for t tokens leaving one place.
 */
export function substitutionLayers(
  placements: readonly SubstitutionPlacement[],
  options: SubstitutionDrawingOptions = {},
): SubstitutionLayers {
  const fontSize = options.fontSize ?? 12;
  const motion = options.motion ?? DEFAULT_SUBSTITUTION_MOTION;
  const lines: string[] = [];
  const values: string[] = [];
  const outlines: string[] = [];
  const tokens: TokenVisual[] = [];
  const groups: (readonly [string, number, number, string])[] = [];
  for (const placement of placements) {
    const [origin, target] = routeEnds(placement, options.outlineAt);
    const [controlX, controlY] = flightControl(placement);
    const [x, y] = flightPoint(placement);
    const progress = placement.progress;
    const reveal = placement.reveal;
    // Measured unscaled and then scaled as a whole, so the pill, its text and
    // its padding stay in the proportions they were designed in.
    const width = placement.scale * Math.max(28, textUnits(placement.value) * fontSize * ADVANCE + 14);
    const route = placement.opacity > 0 ? clipQuadratic(origin, [controlX, controlY], target) : null;
    const routeLength = route === null ? 0 : curveLength(route, motion.pathSamples);
    const coverage = Math.min(1, routeLength / motion.overlapPadding);
    const routeOpacity = placement.opacity * motion.routeOpacity * coverage;
    const arrowheadOpacity =
      routeOpacity *
      Math.min(
        1,
        Math.max(0, (reveal - motion.arrowRevealStart) / Math.max(1e-9, 1 - motion.arrowRevealStart)),
      );
    if (route !== null && routeOpacity > 0) {
      const headSize = Math.min(
        routeLength,
        motion.arrowMaxLength,
        Math.max(motion.arrowMinLength, routeLength * motion.arrowLengthRatio),
      );
      const [endX, endY] = route.end;
      // The arrowhead points along the curve where it arrives.
      const arriving = Math.max(1e-9, distanceBetween(endX - route.control[0], endY - route.control[1]));
      const endUnitX = (endX - route.control[0]) / arriving;
      const endUnitY = (endY - route.control[1]) / arriving;
      const headHalfWidth = headSize * motion.arrowWidthRatio;
      const headBaseX = endX - endUnitX * headSize;
      const headBaseY = endY - endUnitY * headSize;
      const headPerpendicularX = -endUnitY * headHalfWidth;
      const headPerpendicularY = endUnitX * headHalfWidth;
      lines.push(
        `<path class="mg-sub-arrow" ${inkKey("route", placement.sourceKey, placement.targetKey, "line")} d="${curvePath(route)}" ` +
          `fill="none" stroke="#f2cc60" stroke-width="${motion.strokeWidth.toFixed(3)}" ` +
          `stroke-linecap="round" opacity="${routeOpacity.toFixed(3)}" pathLength="1" ` +
          `stroke-dasharray="1" stroke-dashoffset="${(1 - reveal).toFixed(3)}"/>` +
          `<polygon class="mg-sub-arrowhead" ${inkKey("route", placement.sourceKey, placement.targetKey, "head")} points="${endX.toFixed(3)},${endY.toFixed(3)} ` +
          `${(headBaseX + headPerpendicularX).toFixed(3)},` +
          `${(headBaseY + headPerpendicularY).toFixed(3)} ` +
          `${(headBaseX - headPerpendicularX).toFixed(3)},` +
          `${(headBaseY - headPerpendicularY).toFixed(3)}" fill="#f2cc60" ` +
          `opacity="${arrowheadOpacity.toFixed(3)}"/>`,
      );
    }
    const drawing = placement.drawing;
    if (drawing) {
      // An end's ring is one outline whatever lends it its shape, the hole a
      // value was carried into or the value's own block, so each of its paths
      // is keyed by its place in the ring: keyed by what it was copied from, a
      // fill's source outline went from the hole's backing to the value's
      // silhouette as the hole gave way, one outline cut out and another in
      // within an instant [measured 2026-10-01T15:17:52+10:00:
      // test/no-flicker.test.ts on 4f0d854, fitted carry siblings, block
      // drawing 73].
      const outlined = (end: BindingDrawing) => (end.ring === undefined ? end.ink.filter(p => p.kind === "path")
        : end.ring.filter(p => p.kind === "path").map((p, place) => ({ ...p, key: `ring:${place}`, identity: `ring:${place}` })))
        .map(p => ({ ...p, fill: "none", stroke: "#f2cc60", strokeWidth: motion.targetStrokeWidth, opacity: 1 }));
      const draw = (layer: string[], name: string, ink: readonly Primitive[], px: number, py: number, opacity: number, scale = 1) => {
        if (opacity <= 0) return;
        if (name === "mg-sub-value") options.onValueInk?.(ink.map(p => ({ ...p,
          x: p.x + px, y: p.y + py, tx: p.tx + px, ty: p.ty + py, opacity: p.opacity * opacity })));
        layer.push(`<g class="${name}" data-source="${escapeAttr(placement.sourceKey)}" data-target="${escapeAttr(placement.targetKey)}" ${inkKey(name, placement.sourceKey, placement.targetKey)} ` +
          `transform="translate(${px.toFixed(3)} ${py.toFixed(3)}) scale(${scale.toFixed(5)})" opacity="${opacity.toFixed(3)}">${primitiveSvg(ink)}</g>`);
      };
      draw(values, "mg-sub-value", (options.interpolateInk ?? blendInk)(drawing.source.ink, drawing.target.ink, progress), x, y,
        tokenOpacityOf(placement));
      // Over what travels, so a value arriving is drawn inside the yellow it
      // lands in rather than over it [reported 2026-09-27: "the yellow border
      // should be on top, and THEN fade out"].
      draw(outlines, "mg-sub-source-outline", outlined(drawing.source), placement.originX, placement.originY,
        placement.sourceHighlight);
      const prepare = placement.prepare;
      draw(outlines, "mg-sub-target-outline", outlined(drawing.target), placement.targetX, placement.targetY,
        placement.opacity * prepare, prepare);
      continue;
    }
    tokens.push({
      key: JSON.stringify([placement.sourceKey, placement.targetKey]),
      value: placement.value,
      fill: placement.fill,
      x,
      y,
      width,
      opacity: tokenOpacityOf(placement),
      textColor: placement.textColor,
      role: placement.role,
      scale: placement.scale,
      shape: placement.shape,
    });
    groups.push([placement.sourceKey, placement.originX, placement.originY, placement.value]);
  }
  for (const token of fanoutTokens(tokens, groups, motion)) {
    values.push(
      `<g class="mg-sub-token" ${inkKey("token", token.key ?? "")} transform="translate(${token.x.toFixed(3)} ${token.y.toFixed(3)})" ` +
        `opacity="${token.opacity.toFixed(3)}">` +
        tokenBody(token, fontSize) +
        "</g>",
    );
  }
  return { lines: lines.join(""), values: values.join(""), outlines: outlines.join("") };
}

/**
 * A step's bindings as one drawing laid over everything else: its routes,
 * then what travels, then the yellow round each end. The graph lane draws the
 * three layers apart instead, its routes under its nodes.
 */
export function substitutionOverlaySvg(
  placements: readonly SubstitutionPlacement[],
  options: SubstitutionDrawingOptions = {},
): string {
  if (placements.length === 0) return "";
  const { lines, values, outlines } = substitutionLayers(placements, options);
  return `<g class="mg-substitutions" aria-label="substitution motion">${lines}${values}${outlines}</g>`;
}
