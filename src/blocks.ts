/**
 * Purpose: lay a MeTTa program out as nested blocks, stage a whole reduction on
 *   them so every turn draws the same placement, and say what one turn looks
 *   like on its way to the next.
 * Assumes: each program atom becomes one top-level block named by the program
 *   slot it came from; `stageProgram` is given every turn of a run at once, and
 *   a region key for every form it shows. Cells have the stable names supplied
 *   by the run, including stored atoms and forked heads [source
 *   2026-09-29T11:12:51+10:00: src/animation.ts `blockStage`, which hands
 *   `stageProgram` every turn with its places, and src/regions.ts `cellsOf`].
 * Guarantees: the transition between two frames morphs what is in both, carries
 *   a glyph spelled anew with its block while the spelling crossfades, fades
 *   what is in one and crosses over what cannot flow, pairing by identity alone.
 *   `primitiveSvg` keys each paint part's element by what it is (`inkOf`), one
 *   key through a morph and two for a pair that crosses over, and serializes
 *   opacity to three decimals [source 2026-09-29T23:01:15+10:00:
 *   `primitiveSvg`; assumed 2026-10-06T14:23:09+11:00, not run on this commit,
 *   passed on 67ddd5c: test/blocks.test.ts "an element keeps one key through a
 *   morph"]. Recorded rewrite and carry endpoints protect unchanged surrounding
 *   nodes from heuristic identity reassignment [source
 *   2026-09-29T11:12:51+10:00: `identities`; test/block-carry-fit.test.ts tests
 *   nested repeated heads]. Computed replacements receive fresh operand
 *   identities through the same recorded-rewrite reconciliation as graph frames
 *   [source 2026-09-30T01:36:11+10:00: src/align.ts rewritten]. Every primitive
 *   carries the structural path its key spells, read once when it is made, so
 *   no drawing parses a key [tested 2026-09-30T10:57:13+10:00:
 *   test/primitive-paths.test.ts, every drawing of the 16 recorded programs and
 *   their binding ink, failing on a copy that keeps a stale path]. A cell keeps
 *   one anchor and one drawing scale for the whole run, every form is inside
 *   the region it names, a block key with no empty component survives a round
 *   trip through `structuralPath`, and no walk here recurses, so a term is as
 *   deep as the program makes it [tested 2026-09-27T08:13:57+10:00:
 *   test/blocks.test.ts, which compares every blend between two turns with its
 *   record and holds the rest in "what the module promises whatever it is
 *   given"; tested 2026-09-28T15:03:54+10:00: test/blocks.test.ts, the round
 *   trip of a component holding `]`]. No settled turn draws a form over
 *   another, or inside a box that does not hold it, a rule's box standing
 *   beside the call it fires for [tested 2026-09-28T15:03:54+10:00:
 *   test/block-disjoint.test.ts, the 8 catalog examples and the 16 recorded
 *   programs]. Each part a turn's forms take as written is outlined dotted
 *   round its room, in the rhythm the graph lane dots the line into it
 *   (`heldOutlines`) [assumed 2026-10-06T14:23:09+11:00, not run on this
 *   commit: test/held-blocks.test.ts, every settled turn of the catalog and
 *   recorded programs outlining exactly the parts its frame holds]. A slot a
 *   turn rewrote keeps the outline of the term that stood in it while a leaf
 *   arrives there, whether the leaf was computed, handed over by that term or
 *   carried in from another cell [tested 2026-09-27T08:00:08+10:00:
 *   test/animation-continuity.test.ts "a value replacing its call keeps the
 *   call's outline while it travels in from the rule", "a leaf a form hands
 *   over keeps the form's outline while it rises into the form's place"]. Every
 *   text a block draws is set in the face of its role, a name the run writes
 *   equations for being a function as the graph lane has it, each name in the
 *   notation `displayGlyph` gives it; the cell every length is built from,
 *   `unitWidth`, is what a glyph of the bundled faces advances at the size a
 *   block's text is drawn [tested 2026-09-28T02:10:00+10:00:
 *   test/glyphs.test.ts "|-> is drawn as λ in both lanes and measured by the
 *   text it draws", test/typefaces.test.ts "a node's cell and a block's are the
 *   faces' advance at the size each is drawn"]. A space's name is drawn in the
 *   bowed outline its node has in the graph lane, round its glyph at the height
 *   of a hole's pill, the glyph in the middle of the room the outline leaves it
 *   [tested 2026-09-28T14:06:59+10:00: test/blocks.test.ts "a space's name is
 *   drawn in its node's outline, round its glyph"]. `fitBlockInk` maps every
 *   carried primitive by one scale, the smaller room ratio, and centres the
 *   result. `interpolateCarry` changes that scale geometrically through the
 *   flight [tested 2026-09-29T18:17:00+10:00: test/block-fit.test.ts checks
 *   generated glyph boxes, including their SVG; test/block-carry-fit.test.ts
 *   checks every carry beat and keyed alignment]. Glyphs carry their inherited
 *   background through motion and role changes (`paintedInk`), and a glyph
 *   paints over its own block's surfaces in every transition, whichever of them
 *   is leaving [tested 2026-10-01T05:22:01+10:00: test/hole-covered.test.ts "no
 *   block's filled surface paints over that block's own glyph"]. The contrast
 *   contract uses WCAG 2.2 SC 1.4.3's 4.5:1 threshold for resting colour pairs,
 *   and for composited colours at settled endpoints. Transient fades are exempt
 *   from composited contrast because a fade passes through every contrast
 *   level; this is not full WCAG conformance [source 2026-09-29T18:26:47+10:00:
 *   test/block-contrast.test.ts;
 *   https://www.w3.org/TR/WCAG22/#contrast-minimum].
 * Fails when: a turn shows a form no placement names, or a placement names a
 *   region no region tree declares. Both are refused rather than guessed at,
 *   because inventing either puts a form in a box it is not in [tested
 *   2026-09-27T08:00:08+10:00: test/blocks.test.ts "what is refused, and what
 *   the refusal says"].
 * Decides: a container is what it holds plus its padding. Its contents use
 *   the graph lane's lifetime placement, with concurrent branches in ordered columns
 *   [source 2026-09-29T17:36:15+10:00: stageProgram and src/placement.ts place].
 * [source 2026-09-26T23:08:52+10:00: /home/user/Dev/MeTTaLingo (origin MesTTo/MeTTaScript) at unpublished
 *   commit a9a5e7f0c0db3da26af244ba8dcc4762bae8560a, blob 83cb659175ae of
 *   packages/grapher/src/block/layout.ts. Unpublished, so no URL serves it: no
 *   remote branch contains that commit. The published
 *   67534fdf714ce2c481c76ae78b721c8123a49a47 carries the same file with `\\` in
 *   LAMBDA_LIKE where this file has `|->`]
 * [source 2026-09-26T23:08:52+10:00: https://github.com/MesTTo/MeTTaScript/blob/264b84125941f467b41b8d202703d2279b1dc182/packages/grapher/src/block/geometry.ts]
 * [source 2026-09-26T23:08:52+10:00: https://github.com/MesTTo/MeTTaScript/blob/93aa0404aa558c34e07c9e29e2c4871c068312a9/packages/grapher/src/block/animate.ts `interpolate`]
 * [source: https://github.com/disconcision/fructure/blob/master/src/layout/draw-fruct.rkt `render-menu`,
 *   which sizes a popout from the width and height of its laid-out contents; commit=adcaff1ed4915122b17ec6c2e219a72bfab64d80]
 * `roundedRectPath` differs from the upstream point list in one field, the
 *   first point's incoming pull, 0.39 here and 0 there. It moves only the last
 *   control point of the closing left edge, whose four control points lie on
 *   that edge either way, so the edge and every drawing are the same
 *   [source 2026-09-26T23:08:52+10:00: `pathOf` below, and
 *   https://github.com/MesTTo/MeTTaScript/blob/264b84125941f467b41b8d202703d2279b1dc182/packages/grapher/src/block/geometry.ts#L81].
 * [tested 2026-09-26T23:16:32+10:00: test/blocks.test.ts,
 *   test/animation-continuity.test.ts nested rule promotion]
 */

import { Expression, Var, byCodePoint, type Atom } from "tsmetta";
import { numbering, pair, rewritten, transplant, type Tree } from "./align.js";
import { leaving } from "./rewrite-motion.js";
export { DEPARTURE, leaving } from "./rewrite-motion.js";
import { callCell, compareMarks } from "./cells.js";
import { atomRole, faceOf, lerpColor, ROLE_STYLES, type NodeRole } from "./color.js";
import { quoted, text as atomText } from "./engine.js";
import {
  FORM_GAP,
  MAX_ZOOM,
  MIN_SCALE,
  REGION_LABEL,
  REGION_MIN,
  REGION_PAD,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  box as regionBox,
  boxRound,
  magnified,
  type Bounds,
  type Region,
  type RegionBox,
} from "./field.js";
import { place as placeOccupants, type Edges, type Point as Anchor, type Occupant } from "./placement.js";
import { fixedHalfEven, roundHalfEven } from "./rounding.js";
import { HELD_DOT, HELD_PERIOD, NODE_H, drawnText, textUnits } from "./layout.js";
import { heads } from "./model.js";
import { morphPath } from "./morph-path.js";
import { labelX, nodeSilhouette, silhouettePoints, silhouettePolygon, type Silhouette } from "./shapes.js";
import { keyed, serialize, serializeChildren, type MarkupBranch, type MarkupChild } from "./markup.js";
import { escapeAttr, inkKey } from "./svg.js";
import { ADVANCE, faceAttributes } from "./typefaces.js";

/** Branching forms: head and first argument on line one, the rest indented. */
const IF_LIKE: ReadonlySet<string> = new Set(["if", "and", "or"]);
/** Binding and abstraction forms: head and first argument on line one. */
const LAMBDA_LIKE: ReadonlySet<string> = new Set([
  "=",
  "let",
  "let*",
  "match",
  "function",
  "lambda",
  "|->",
  "sealed",
  "chain",
]);
/** Collecting forms: head alone on line one, everything indented under it. */
const COND_LIKE: ReadonlySet<string> = new Set([
  "case",
  "cond",
  "superpose",
  "hyperpose",
  "collapse",
  "unify",
  "par-map",
  "par-filter",
  "par-forall",
  "par-any",
  "race",
]);

/**
 * Every number in an SVG path string, for blending two paths that share their
 * command structure.
 *
 * Only ever handed to `match` and `replace`, both of which reset a global
 * pattern's cursor, so one shared pattern is safe.
 */
const PATH_NUMBER = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;

/** How far a corner's control points are pulled along their edge. */
const PULL = 0.39;

/** One palette, and every length the block layout is built from. */
export interface BlockSettings {
  readonly fontSize: number;
  /**
   * The cell: what one glyph of the bundled faces advances at `fontSize`, and
   * the unit every width and gap of the layout is counted in.
   */
  readonly unitWidth: number;
  readonly unitHeight: number;
  readonly radius: number;
  readonly radiusAdj: number;
  readonly cutoff: number;
  readonly canvas: string;
  readonly bkgColor: string;
  readonly backgroundBlockColor: string;
  readonly outlineBlockColor: string;
  readonly formColor: string;
  readonly identifierColor: string;
  readonly literalColor: string;
  readonly stringColor: string;
  readonly operatorColor: string;
  readonly spacerefColor: string;
  readonly atColor: string;
  readonly holeFill: string;
  readonly holeText: string;
  readonly selectedColor: string;
  readonly selectedAtomColor: string;
}

/** The size a block's text is drawn at. */
const BLOCK_FONT = 17;

export const SITE_SETTINGS: BlockSettings = {
  fontSize: BLOCK_FONT,
  // 10.54, where it was 10 while the face was whichever monospace the reader
  // had, about 10.2 wide at this size, so a long glyph ran up to its block's
  // edge.
  unitWidth: BLOCK_FONT * ADVANCE,
  unitHeight: 26,
  radius: 12,
  radiusAdj: 9,
  cutoff: 14,
  canvas: "#1b1d23",
  bkgColor: "#21262d",
  backgroundBlockColor: "#2b313b",
  outlineBlockColor: "#3d444d",
  formColor: "#e6edf3",
  identifierColor: "#e6edf3",
  literalColor: "#79c0ff",
  stringColor: "#a5d6ff",
  operatorColor: "#ff7b72",
  spacerefColor: "#ffa657",
  atColor: "#d2a8ff",
  holeFill: "#ffa657",
  holeText: "#1b1d23",
  selectedColor: "#f2cc60",
  selectedAtomColor: "#1b1d23",
};

export const TEAL_SETTINGS: BlockSettings = {
  ...SITE_SETTINGS,
  canvas: "#002F36",
  bkgColor: "#002F36",
  backgroundBlockColor: "#003A42",
  outlineBlockColor: "#005A65",
  formColor: "#0082D6",
  identifierColor: "#30A1B6",
  literalColor: "#FFC732",
  stringColor: "#79E7B0",
  operatorColor: "#0082D6",
  spacerefColor: "#30A1B6",
  atColor: "#30A1B6",
  holeFill: "#FCE13E",
  holeText: "#002F36",
  selectedColor: "#E60000",
  selectedAtomColor: "#FFFFFF",
};

/** One row of a backing profile: its edge, and how tall the row is. */
export interface ProfileRow {
  readonly x: number;
  readonly h: number;
}

/** One block: what it is, where it sits, and what it holds. */
export interface BlockBox {
  kind: "atom" | "hole" | "expr";
  path: readonly (number | string)[];
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  text: string;
  color: string;
  orient: "h" | "v";
  fill: string;
  outline: string;
  headerException: boolean;
  children: BlockBox[];
  rightProfile: ProfileRow[];
  leftProfile: ProfileRow[];
  role: string;
  /**
   * How far this block's geometry was scaled from the settings it is drawn
   * with. The box tree is exactly similar under scaling, because every length
   * in `build` comes from `unitWidth`, `unitHeight` or a profile made of them,
   * so the corner radius and the type size are the only two things a scaled
   * tree still has to be told.
   */
  scale: number;
  /**
   * Who this block IS, as opposed to where it sits. A path is a position and a
   * position is not an identity: removing a wrapper renumbers everything under
   * it, and a transition keyed on the path then cross-fades a subtree nothing
   * touched. Empty outside a staged run, where there is no turn before this one
   * for anything to have survived from.
   */
  identity: string;
  /**
   * The container this block keeps though it is not itself an expression for
   * one, named for the block it is drawn as, or null where it keeps none. A
   * slot that held a term keeps the container that term had once it reduces to
   * a value, so `(if (== 2 0) ...)` becomes `(if (False) ...)` rather than
   * losing the outline that said where the condition was. The container is the
   * slot's, so it is the term's block reshaping even where the value came from
   * somewhere else: a rule body replacing its call comes in from the rule while
   * the call's outline narrows around it.
   */
  container: string | null;
}

interface NewBox {
  readonly kind: BlockBox["kind"];
  readonly path: readonly (number | string)[];
  readonly w: number;
  readonly h: number;
  readonly depth: number;
  readonly text?: string;
  readonly color?: string;
  readonly orient?: BlockBox["orient"];
  readonly fill?: string;
  readonly outline?: string;
  readonly headerException?: boolean;
  readonly children?: BlockBox[];
  readonly rightProfile?: ProfileRow[];
  readonly leftProfile?: ProfileRow[];
  readonly role?: string;
  readonly container?: string | null;
}

/** One block with everything the layout has not decided left at its default. */
function makeBox(fields: NewBox): BlockBox {
  return {
    kind: fields.kind,
    path: fields.path,
    x: 0,
    y: 0,
    w: fields.w,
    h: fields.h,
    depth: fields.depth,
    text: fields.text ?? "",
    color: fields.color ?? "",
    orient: fields.orient ?? "h",
    fill: fields.fill ?? "",
    outline: fields.outline ?? "",
    headerException: fields.headerException ?? false,
    children: fields.children ?? [],
    rightProfile: fields.rightProfile ?? [],
    leftProfile: fields.leftProfile ?? [],
    role: fields.role ?? "",
    scale: 1,
    identity: "",
    container: fields.container ?? null,
  };
}

/** One thing a renderer draws. */
export interface Primitive {
  readonly kind: "path" | "text" | "hit";
  readonly key: string;
  readonly opacity: number;
  readonly path: string;
  readonly tx: number;
  readonly ty: number;
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly size: number;
  /** Horizontal glyph scale relative to its font size; absent means natural proportions. */
  readonly textScaleX?: number;
  /** The inherited surface travelling with a glyph; absent for graph ink. */
  readonly backing?: string;
  /**
   * What a text's atom is, which picks the face it is set in, and marks a
   * variable's text as a hole's; empty for a backing or a hit area.
   */
  readonly role: string;
  /**
   * A hit's box, and a path's: the rectangle it draws from `(tx, ty)`, its
   * corners rounded by `radius`, which for a backing of several rows is the
   * rectangle round its rows. What a line reaching the block ends on.
   */
  readonly w: number;
  readonly h: number;
  readonly radius: number;
  readonly dataPath: string | null;
  /** How a path's stroke is dashed, as SVG's `stroke-dasharray` spells it, or empty for a solid one. */
  readonly dash: string;
  /**
   * The identity of the block this came from, which is what a transition pairs
   * on. `key` stays the structural path, because hit-testing, selection and the
   * substitution lane all read a position back out of it.
   */
  readonly identity: string;
  /**
   * The structural path `structuralPath(key)` reads out of `key`, taken once
   * when the primitive is made, so no drawing parses a key back into a path. A
   * suffix after the path (`:glow`, `:lit`) leaves it unchanged, and a copy
   * given another primitive's key takes that primitive's path with it.
   */
  readonly at: readonly string[] | null;
}

type NewPrimitive = Partial<Omit<Primitive, "at">> &
  Pick<Primitive, "kind" | "key">;

/** A primitive with every field it leaves out at its default, its path read from its key. */
export function makePrimitive(fields: NewPrimitive): Primitive {
  return {
    opacity: 1,
    path: "",
    tx: 0,
    ty: 0,
    fill: "",
    stroke: "",
    strokeWidth: 1,
    x: 0,
    y: 0,
    text: "",
    size: 0,
    role: "",
    w: 0,
    h: 0,
    radius: 0,
    dataPath: null,
    dash: "",
    identity: "",
    ...fields,
    at: structuralPath(fields.key),
  };
}

/** One of the two palettes, by name. */
export function settings(palette = "site"): BlockSettings {
  if (palette === "site") return SITE_SETTINGS;
  if (palette === "teal") return TEAL_SETTINGS;
  throw new RangeError(`palette must be "site" or "teal", got ${quoted(palette)}`);
}

function glyphColor(atom: Atom, isHead: boolean, s: BlockSettings): string {
  const role = atomRole(atom);
  if (role === "number") return s.literalColor;
  if (role === "string") return s.stringColor;
  if (role === "operator" || role === "control" || role === "binder") return s.operatorColor;
  if (role === "parallel") return "#39c5cf";
  if (role === "join") return "#39c5cf";
  if (role === "async") return s.atColor;
  if (role === "spaceref") return s.spacerefColor;
  if (role === "at") return s.atColor;
  return isHead ? s.formColor : s.identifierColor;
}

function blockColors(depth: number, s: BlockSettings): readonly [string, string] {
  return [depth % 2 === 0 ? s.backgroundBlockColor : s.bkgColor, s.outlineBlockColor];
}

/** How many items stay on the head line, how far the body indents, and whether
 *  the first row's outer corner stays convex. Null when the form never stacks. */
function classify(
  head: string,
  unit: number,
): readonly [number, number, boolean] | null {
  if (IF_LIKE.has(head)) return [2, unit, false];
  if (LAMBDA_LIKE.has(head)) return [2, unit, true];
  if (COND_LIKE.has(head)) return [1, unit, false];
  return null;
}

/** Lay boxes out in a row, one unit apart; the right extent and the row height. */
function layoutRow(
  boxes: readonly BlockBox[],
  start: number,
  unit: number,
): readonly [number, number] {
  let x = start;
  let height = 0;
  let right = start;
  for (const box of boxes) {
    box.x = x;
    box.y = 0;
    right = x + box.w;
    height = Math.max(height, box.h);
    x = right + unit;
  }
  return [right, height];
}

/**
 * One atom that needs no child built first, or null if it has children.
 *
 * Split out of `build` so the walk over a term can carry its own stack: a term
 * is as deep as a program makes it.
 */
function alone(
  atom: Atom,
  depth: number,
  path: readonly (number | string)[],
  isHead: boolean,
  s: BlockSettings,
  container: string | null = null,
  functions: ReadonlySet<string> = NO_FUNCTIONS,
): BlockBox | null {
  const unit = s.unitWidth;
  if (atom instanceof Var) {
    // Cut to the same limit as a graph node, so a block is never wider than its
    // text can be read at and the two views agree on what they show.
    const text = drawnText(atom);
    return makeBox({
      kind: "hole",
      path,
      w: (textUnits(text) + 1) * unit,
      h: s.unitHeight,
      depth,
      text,
      role: "variable",
    });
  }
  if (!(atom instanceof Expression)) {
    const text = drawnText(atom);
    const role = atomRole(atom);
    // A value standing where a term stood keeps that term's container, so it is
    // drawn with the room a container needs rather than flush, and a space's
    // name is drawn in its outline, which needs the room a hole's pill does.
    const [fill, outline] = container !== null ? blockColors(depth, s) : ["", ""];
    return makeBox({
      kind: "atom",
      path,
      w: (textUnits(text) + (container !== null ? 1 : 0) + (role === "spaceref" ? 1 : 0)) * unit,
      h: s.unitHeight,
      depth,
      text,
      color: glyphColor(atom, isHead, s),
      // A name the run writes equations for is a function, as the graph lane
      // has it, and only a plain symbol becomes one.
      role: role === "symbol" && functions.has(atomText(atom)) ? "function" : role,
      fill,
      outline,
      container,
    });
  }
  if (atom.items.length > 0) return null;
  const [fill, outline] = blockColors(depth, s);
  const width = 3 * unit;
  return makeBox({
    kind: "expr",
    path,
    w: width,
    h: s.unitHeight,
    depth,
    fill,
    outline,
    role: "paren",
    rightProfile: [{ x: width, h: s.unitHeight }],
    leftProfile: [{ x: 0, h: s.unitHeight }],
  });
}

/** No names a run writes equations for, which is what a drawing of bare atoms knows. */
const NO_FUNCTIONS: ReadonlySet<string> = new Set<string>();

/** One expression, laid out once every child under it is built. */
function assembled(
  atom: Expression,
  depth: number,
  path: readonly (number | string)[],
  children: BlockBox[],
  s: BlockSettings,
): BlockBox {
  const unit = s.unitWidth;
  const items = atom.items;
  const [fill, outline] = blockColors(depth, s);
  const headed = items.length >= 2 && heads(items[0] as Atom);
  let totalWidth = 0;
  for (const child of children) totalWidth += child.w;
  // Every block is a whole number of cells wide, so the count is the integer
  // the sum's rounding hides: fourteen cells of 10.54 add up to
  // 13.999999999999996 cells, which would leave flat a form the rule stacks,
  // at one scale and not another [measured 2026-09-28T01:14:05+10:00:
  // ai-tmp/ai-probe-cutoff.mjs; tested 2026-09-28T02:10:00+10:00:
  // test/blocks.test.ts "a form stacks exactly when its children fill the
  // cutoff, at any scale"].
  const totalChars = Math.round(totalWidth / unit);
  const classification =
    headed && children.length >= 2 ? classify(atomText(items[0] as Atom), unit) : null;
  const stacks =
    classification !== null &&
    totalChars >= s.cutoff &&
    children.length > classification[0];
  if (!stacks) {
    const [right, height] = layoutRow(children, unit, unit);
    const last = children[children.length - 1] as BlockBox;
    const width = right + (last.kind !== "expr" ? unit : 0);
    return makeBox({
      kind: "expr",
      path,
      w: width,
      h: height,
      depth,
      fill,
      outline,
      children,
      rightProfile: [{ x: width, h: height }],
      leftProfile: [{ x: 0, h: height }],
    });
  }
  const [headerItems, indent, headerException] = classification as readonly [
    number,
    number,
    boolean,
  ];
  const header = children.slice(0, headerItems);
  const body = children.slice(headerItems);
  const [right, height] = layoutRow(header, unit, unit);
  const lastHeader = header[header.length - 1] as BlockBox;
  const rightProfile: ProfileRow[] = [
    { x: right + (lastHeader.kind !== "expr" ? unit : 0), h: height },
  ];
  const leftProfile: ProfileRow[] = [{ x: 0, h: height }];
  let cursor = height;
  for (const child of body) {
    child.x = indent;
    child.y = cursor;
    cursor += child.h;
    rightProfile.push({
      x: indent + child.w + (child.kind !== "expr" ? unit : 0),
      h: child.h,
    });
    leftProfile.push({ x: 0, h: child.h });
  }
  let width = -Infinity;
  for (const row of rightProfile) width = Math.max(width, row.x);
  return makeBox({
    kind: "expr",
    path,
    w: width,
    h: cursor,
    depth,
    orient: "v",
    fill,
    outline,
    headerException,
    children,
    rightProfile,
    leftProfile,
  });
}

/**
 * What a node IS, for two turns to be compared by.
 *
 * The same pair the graph lane aligns on: what it says and what kind of thing
 * it is, so the symbol `"42"` and the number 42 are not read as one node
 * surviving into the other.
 */
function markOf(atom: Atom): readonly [string, string] {
  if (atom instanceof Var) return [atomText(atom), "hole"];
  if (atom instanceof Expression) return ["", "expr"];
  return [atomText(atom), "atom"];
}

/** One turn as (cell, atom) pairs, which is what a turn is on screen. */
export type Turn = readonly (readonly [string, Atom])[];

/**
 * One turn's forms as the tree `pair` compares two of, and where each of its
 * nodes sits.
 *
 * Keyed by structural path, which is what names a node WITHIN one turn. The
 * identity that survives BETWEEN turns is what `identities` builds by aligning
 * consecutive trees; this is only the input to that. The paths come back with
 * it because a key is not parsed to recover one: reading a position back out of
 * a name is what `structuralPath` does for the renderer, and it does not answer
 * for this spelling.
 *
 * Depth as DATA, because a term is as deep as a program makes it.
 */
export function termTree(
  turn: Turn,
): readonly [Tree, Map<string, readonly (number | string)[]>] {
  const marks = new Map<string, readonly [string, string]>();
  const children = new Map<string, readonly string[]>();
  const roots: string[] = [];
  const paths = new Map<string, readonly (number | string)[]>();
  for (const [cell, atom] of turn) {
    roots.push(pathKey([cell]));
    const stack: [readonly (number | string)[], Atom][] = [[[cell], atom]];
    while (stack.length > 0) {
      const [path, node] = stack.pop() as [readonly (number | string)[], Atom];
      const key = pathKey(path);
      const items = node instanceof Expression ? node.items : [];
      marks.set(key, markOf(node));
      paths.set(key, path);
      children.set(
        key,
        items.map((_item, index) => pathKey([...path, index])),
      );
      for (let index = 0; index < items.length; index += 1) {
        stack.push([[...path, index], items[index] as Atom]);
      }
    }
  }
  return [{ marks, children, roots }, paths];
}

/** Name the position a block sits in: whose child it is, and which one. */
export function slotKey(parent: string, index: number | string): string {
  return `${parent} ${index}`;
}

/**
 * What the RUN says one turn did to the turn before it, as block POSITIONS.
 *
 * One pair per rewrite: where the block that stands at the rewritten place is
 * now, and where the block whose place it took stood. Positions rather than
 * keys, because the slot a container belongs to is the position's PARENT and
 * its last step, and a key cannot be taken apart again: a cell may hold a comma.
 * `blockStage` reads them off `redexes`, which the walk recorded while it looked
 * for the successor.
 */
export interface Rewrite {
  readonly at: readonly (number | string)[];
  readonly from: readonly (number | string)[];
}

export type Rewrites = readonly Rewrite[];

/**
 * A subtree the run carried, and whether the run vouches that it arrives whole,
 * the same term up to the spelling of its variables, so everything inside it
 * comes with it; where it does not, the two ends are compared as drawn.
 */
export interface Carried extends Rewrite {
  readonly whole: boolean;
}

/**
 * Name every block by something that survives a rewrite, and say which of those
 * names ever stood for a term.
 *
 * A block was named by its POSITION. Removing a wrapper renumbers everything
 * under it, so `(if False A (if (== 2 0) B finish))` selecting its else arm made
 * every block of the surviving arm a different block, and the transition
 * cross-faded a subtree that nothing had touched. Two turns are aligned by the
 * same reader the graph lane uses, so the two lanes cannot disagree about what
 * survived a step.
 *
 * The second answer is, per turn, which SLOTS keep a container and the block
 * each container is drawn as, which is what holds a silhouette across a change.
 * A slot is where a term sits rather than what sits there, because the
 * container belongs to the position: `(if (== 2 0) ...)` becoming
 * `(if (False) ...)` keeps the outline that said where the condition was, and
 * it is the same slot although `False` is a different node from `(== 2 0)`, so
 * the container is the block of the term that stood there, reshaping, while the
 * value is named for wherever it came from. Per TURN, and only on the turn that
 * rewrote the slot's term: once the value has settled a bare value needs no
 * box, and leaving one there drew a ring behind every number a program had
 * ever computed.
 */
export function identities(
  turns: readonly Turn[],
  rewrites: readonly Rewrites[] = [],
  carries: readonly (readonly Carried[])[] = [],
): readonly [Map<string, string>[], ReadonlyMap<string, string>[]] {
  const walked = turns.map((turn) => termTree(turn));
  const trees = walked.map(([tree]) => tree);
  const assigned: Map<string, string>[] = [];
  /** Per turn, the slots whose term this turn rewrote, which is the turn each
   *  keeps its container on, and the block each container is drawn as. */
  const holding: Map<string, string>[] = [];
  let carried = new Map<string, string>();
  let minted = 0;
  for (let index = 0; index < trees.length; index += 1) {
    const tree = trees[index] as Tree;
    const { marks, roots } = tree;
    let names: Map<string, string>;
    if (index === 0) {
      names = new Map([...marks.keys()].map((key) => [key, key]));
    } else {
      const before = trees[index - 1] as Tree;
      // Numbered once for this pair of turns, not once per form.
      const numbers = numbering(before, tree);
      const found = new Map<string, string>();
      for (const root of roots) {
        const emerged = new Map<string, string>();
        // First pair within one cell. Two forms are independent, and pairing
        // across them lets one form's body claim another's identities.
        if (!before.marks.has(root)) continue;
        pair(before, tree, root, root, found, emerged, numbers);
      }
      // What the RUN says the step CARRIED, imposed over whatever the alignment
      // guessed for the same blocks: a body promoted out of its form, a part a
      // rewrite put elsewhere, a rule body replacing the call it matched. The
      // run records each, so none is guessed from two pictures, and guessing
      // failed exactly here: a rule instance's caller read off the spelling of
      // its cell name was the program slot rather than the branch it replaced,
      // so at collapse's third `upto` firing no body was paired and the whole
      // body cross-faded while its glyphs flew loose [reported 2026-09-27]; and
      // a `let*` expanding into a `let`, which changes the form's arity, was
      // read as nothing surviving it.
      //
      // A subtree that arrives exactly as it stood keeps every identity under
      // it. One that changed on the way -- the list of pairs a `let*` hands on
      // short of its first -- keeps its own, and its contents follow their own
      // carries. `stepCarries` gives a whole subtree one origin, so a rule body
      // entering its call brings its values from the rule, not the arguments.
      const moved = new Map<string, string>();
      // A recorded rewrite only changes its subtree. Matching a nested call
      // against its identical enclosing head must not steal the enclosing
      // head's identity while that call's replacement lands in its slot.
      // [source 2026-09-29T10:48:13+10:00: test/block-carry-fit.test.ts,
      // "unchanged positions outside a rewrite keep their identities"]
      // Time: O(N L), N tree nodes and L total length of changed endpoint paths.
      const changed = [...(rewrites[index] ?? []), ...(carries[index] ?? [])]
        .flatMap(one => [one.at, one.from]);
      if (changed.length > 0) for (const [key, mark] of marks) {
        const path = walked[index]![1].get(key)!;
        const old = before.marks.get(key);
        if (old?.[0] === mark[0] && old[1] === mark[1] &&
          !changed.some(at => at.length <= path.length && at.every((part, i) => part === path[i]))) {
          moved.set(key, key);
        }
      }
      const once = new Set<string>();
      for (const { at, from, whole } of carries[index] ?? []) {
        const target = pathKey(at);
        const origin = pathKey(from);
        const key = `${target}\u0000${origin}`;
        if (once.has(key) || !marks.has(target) || !before.marks.has(origin)) continue;
        once.add(key);
        const claims = new Map<string, string>();
        if (whole || numbers[0]!.get(origin) === numbers[1]!.get(target)) transplant(before, tree, origin, target, claims);
        else claims.set(target, origin);
        for (const [arriving, source] of claims) moved.set(arriving, source);
      }
      // A block the run carried or left untouched is not also what the
      // alignment paired with something else.
      const movedFrom = new Set(moved.values());
      for (const [arriving, source] of [...found]) {
        if (movedFrom.has(source) && !moved.has(arriving)) found.delete(arriving);
      }
      for (const [arriving, source] of moved) found.set(arriving, source);
      // Recorded carries override guesses about equal operands. The enclosing
      // slot retains its container below; a computed leaf gets its own identity.
      for (const rewrite of rewrites[index] ?? []) {
        const after = pathKey(rewrite.at);
        const from = pathKey(rewrite.from);
        if (!marks.has(after) || !before.marks.has(from)) continue;
        rewritten(tree, after, from, marks.get(after)![1] === "expr" && before.marks.get(from)![1] === "expr", found, moved);
      }
      // What the alignment claimed, first and for every node, so what is left
      // cannot take a name one of them is owed.
      names = new Map<string, string>();
      const spokenFor = new Set<string>();
      for (const key of marks.keys()) {
        const cameFrom = found.get(key);
        const inherited = cameFrom === undefined ? undefined : carried.get(cameFrom);
        if (inherited !== undefined && !spokenFor.has(inherited)) {
          spokenFor.add(inherited);
          names.set(key, inherited);
        }
      }
      // A block nothing above claimed is the block that stood in its place a
      // turn before, which is what naming every block by its path meant and is
      // right wherever nothing was renumbered. Minting instead lost pairs that
      // positional naming had: an arity change makes `pair` call a whole
      // subtree new, and its unchanged arguments then cross-faded.
      //
      // Read by POSITION, not by a name spelled like one. Once a promotion has
      // renamed blocks, the name `[h0,2]` belongs to whichever block carried
      // it there, and a block paired by the spelling of its own path took the
      // identity of a block it had nothing to do with. Nor does a leaf take an
      // expression's place, or the other way about: the `let*` expansion drew
      // its list of pairs' box stretching into the `$y` pill that stood where
      // the list had [reported 2026-09-27]. A block with nothing of its kind
      // before it is new, under a name no block of the turn before had.
      const had = new Set(carried.values());
      for (const key of marks.keys()) {
        if (names.has(key)) continue;
        const stood = before.marks.get(key);
        const was = stood === undefined ? undefined : carried.get(key);
        if (
          was !== undefined && !changed.some(at => at.length <= walked[index]![1].get(key)!.length &&
            at.every((part, i) => part === walked[index]![1].get(key)![i])) &&
          !spokenFor.has(was) &&
          ((stood as readonly [string, string])[1] === "expr") === ((marks.get(key) as readonly [string, string])[1] === "expr")
        ) {
          spokenFor.add(was);
          names.set(key, was);
          continue;
        }
        let free = key;
        while (spokenFor.has(free) || had.has(free)) {
          minted += 1;
          free = `b${minted}`;
        }
        spokenFor.add(free);
        names.set(key, free);
      }
    }
    assigned.push(names);
    const previous = carried;
    carried = names;
    // A slot keeps its container on the turn its term was REWRITTEN, so the
    // outline is there through the change and gone once the value has settled.
    //
    // On the turn AFTER it held a term is what this used to say, and a turn
    // later is whatever step happens to come next: on `!(fact 3)` turn 8 is the
    // equation arriving beside the call and it kept the container turn 7's
    // rewrite had left, so an outline blinked on over a step that touched
    // nothing [reported 2026-09-06]. The run says which slot changed and when.
    //
    // Consulted only where a LEAF now stands -- `alone` is the one caller --
    // so a slot that is still an expression draws its own outline and this
    // says nothing about it.
    //
    // Drawn as the block of the term that stood in the slot, reshaping around
    // the value, unless this turn drew that block as something else, when the
    // container is the value's own and comes with it. The term that stood in
    // the slot, and not the part a promotion took the value from: a leaf a
    // form hands over had no outline of its own inside the form, so named by
    // it the form's outline faded out while a new one faded in, as
    // `(if False yes no)` became `no` [measured 2026-09-27T07:23:25+10:00:
    // ai-tmp/ai-answer-blocks-if.mjs on 2eb66de].
    const taken = new Set(names.values());
    const mine = new Map<string, string>();
    for (const rewrite of rewrites[index] ?? []) {
      const at = rewrite.at;
      if (at.length === 0) continue;
      const own = names.get(pathKey(at)) ?? pathKey(at);
      const stood = previous.get(pathKey(at));
      mine.set(
        at.length === 1
          ? String(at[0])
          : slotKey(
              names.get(pathKey(at.slice(0, -1))) ?? pathKey(at.slice(0, -1)),
              at[at.length - 1] as number | string,
            ),
        stood !== undefined && (stood === own || !taken.has(stood)) ? stood : own,
      );
    }
    holding.push(mine);
  }
  return [assigned, holding];
}

/**
 * One atom as a block, and everything under it, depth as DATA.
 *
 * Post-order over an explicit stack: `alone` answers the atoms that need nothing
 * built first, and `assembled` lays an expression out once its children are in
 * hand.
 */
export function build(
  atom: Atom,
  depth: number,
  path: readonly (number | string)[],
  isHead: boolean,
  s: BlockSettings,
  names: ReadonlyMap<string, string> | null = null,
  held: ReadonlyMap<string, string> = new Map<string, string>(),
  functions: ReadonlySet<string> = NO_FUNCTIONS,
): BlockBox {
  const built = new Map<string, BlockBox>();
  const named = (where: readonly (number | string)[]): string => {
    const key = pathKey(where);
    return names === null ? key : (names.get(key) ?? key);
  };
  /** The position this block sits in, which is what a container belongs to. A
   *  form's own position is its cell. */
  const slot = (where: readonly (number | string)[]): string => {
    if (where.length === 0) return "";
    if (where.length === 1) return String(where[0]);
    return slotKey(named(where.slice(0, -1)), where[where.length - 1] as number | string);
  };
  /** atom, depth, path, whether it heads its parent, children already pushed */
  const stack: [Atom, number, readonly (number | string)[], boolean, boolean][] = [
    [atom, depth, path, isHead, false],
  ];
  while (stack.length > 0) {
    const [current, at, where, heading, expanded] = stack.pop() as [
      Atom,
      number,
      readonly (number | string)[],
      boolean,
      boolean,
    ];
    if (!expanded) {
      const leaf = alone(current, at, where, heading, s, held.get(slot(where)) ?? null, functions);
      if (leaf !== null) {
        leaf.identity = named(where);
        built.set(pathKey(where), leaf);
        continue;
      }
      const items = (current as Expression).items;
      const headed = items.length >= 2 && heads(items[0] as Atom);
      stack.push([current, at, where, heading, true]);
      for (let index = items.length - 1; index >= 0; index -= 1) {
        const childHeads = headed && index === 0;
        stack.push([
          items[index] as Atom,
          childHeads ? at : at + 1,
          [...where, index],
          childHeads,
          false,
        ]);
      }
      continue;
    }
    const items = (current as Expression).items;
    const made = assembled(
      current as Expression,
      at,
      where,
      items.map((_item, index) => built.get(pathKey([...where, index])) as BlockBox),
      s,
    );
    made.identity = named(where);
    built.set(pathKey(where), made);
  }
  return built.get(pathKey(path)) as BlockBox;
}

/**
 * Shift a whole box tree into place, depth as DATA.
 *
 * A term is as deep as a program makes it, and recursing per level loses the
 * drawing on one that is deeper than the host's stack.
 */
export function place(box: BlockBox, originX: number, originY: number): void {
  const pending: [BlockBox, number, number][] = [[box, originX, originY]];
  while (pending.length > 0) {
    const [current, atX, atY] = pending.pop() as [BlockBox, number, number];
    current.x += atX;
    current.y += atY;
    if (current.kind === "expr") {
      for (const child of current.children) pending.push([child, current.x, current.y]);
    }
  }
}

/**
 * Lay a program out top to bottom, one block per form.
 *
 * `keys` names each form with something that survives the turn: the program slot
 * the animation already uses. Without it a form is named by its POSITION, and a
 * position is not an identity, so a program whose stored data comes and goes
 * renumbers everything below it and a block that did not change is seen as a
 * different block and crosses over to itself.
 */
export function placeProgram(
  atoms: readonly Atom[],
  s: BlockSettings = SITE_SETTINGS,
  keys: readonly string[] | null = null,
): BlockBox[] {
  const boxes: BlockBox[] = [];
  let cursor = 0;
  if (keys !== null && keys.length !== atoms.length) {
    // Falling back to positions here would put the identity defect back
    // silently, on exactly the frames whose slots went missing.
    throw new RangeError(
      `placeProgram was given ${keys.length} keys for ${atoms.length} forms`,
    );
  }
  for (let index = 0; index < atoms.length; index += 1) {
    const box = build(
      atoms[index] as Atom,
      0,
      [keys === null ? index : (keys[index] as string)],
      false,
      s,
    );
    place(box, 0, cursor);
    boxes.push(box);
    cursor += box.h + s.unitHeight;
  }
  return boxes;
}

/** One turn's blocks, and the boxes drawn round them. */
export interface StagedFrame {
  /** The top-level blocks on screen this turn, positioned and scaled. */
  readonly boxes: BlockBox[];
  /** The cell each of `boxes` is, in the same order. */
  readonly cells: readonly string[];
  /** Space and hyperpose rectangles, in the shape a renderer draws. */
  readonly regions: RegionBox[];
}

/** A whole run's blocks, laid out once. */
export interface Staging {
  readonly frames: StagedFrame[];
  /**
   * The stage every frame is drawn on: x, y, width, height. Held for the whole
   * run, so the picture neither swells nor shrinks as calls come and go, and the
   * SAME stage the graph lane uses, so the furniture drawn on it stays the size
   * it was designed at in both lanes.
   */
  readonly stage: readonly [number, number, number, number];
  /** How far the drawing was scaled to fit that stage. */
  readonly scale: number;
}

/**
 * The order forms are stacked in: the program's own order.
 *
 * A file is read top to bottom, and its stored atoms are the space its calls run
 * in, so they come first and the calls follow in source order. `h<n>` is a call
 * at source position n; everything else is a stored atom, ordered by when the
 * run first showed it, which is the space's own order.
 */
function slotOrder(
  cell: string,
  firstSeen: ReadonlyMap<string, number>,
): readonly [number, number, string] {
  const call = callCell(cell);
  return call === null ? [0, firstSeen.get(cell) ?? 0, cell] : [1, call[0], call[1]];
}

function compareSlots(
  left: readonly [number, number, string],
  right: readonly [number, number, string],
): number {
  if (left[0] !== right[0]) return left[0] - right[0];
  if (left[1] !== right[1]) return left[1] - right[1];
  return left[0] === 1 ? compareMarks(left[2], right[2]) : byCodePoint(left[2], right[2]);
}

/** How a whole run is staged. */
export interface StageOptions {
  readonly width?: number;
  readonly height?: number;
  readonly minScale?: number;
  readonly maxGrowth?: number;
  readonly settings?: BlockSettings;
  /** The names the run writes equations for, drawn as functions. */
  readonly functions?: ReadonlySet<string>;
}

interface Packed {
  readonly slots: readonly (readonly [string | null, Region | null])[];
  readonly offsets: readonly (readonly [number, number])[];
  readonly extents: ReadonlyMap<number, Edges>;
}

/** Everything under `roots`, every descendant before its own parent. */
function deepestFirst(roots: readonly Region[]): Region[] {
  const flat: Region[] = [];
  for (const root of roots) for (const region of root.walk()) flat.push(region);
  flat.reverse();
  return flat;
}

/**
 * Lay a whole run's blocks out ONCE, inside the boxes they belong to.
 *
 * Three things follow from doing it once rather than per turn, and all three are
 * things a per-turn stacker gets wrong.
 *
 * A form keeps one anchor over its lifetime. The graph lane's placement solver
 * uses each turn's extents, so forms that never coexist can occupy the same
 * room. A growing neighbour cannot move an anchor already placed.
 * [source 2026-09-29T17:36:15+10:00: src/placement.ts place]
 *
 * A form keeps its SIZE: one scale is decided from the whole run, so the drawing
 * does not swell and shrink as calls come and go.
 *
 * A space is a box, and a hyperpose is a box inside it. The boxes are
 * content-sized, in Fructure's idiom: a container is what it holds plus its
 * padding, rather than a share of the stage.
 *
 * `turns` is what is on screen each turn. `places` says which box each cell is
 * in, and `regions` is the tree of those boxes; both come from the animation's
 * region pass so that the two lanes cannot disagree about them.
 * Time: two O(A) block builds, A atom occurrences, plus place's documented
 * cost per region, O(E D) extent propagation and O(sum N_f E_f) for ordered
 * families, N_f heads and E_f shown extents in family f. E counts shown cells
 * and D region depth. Space: O(A + E D), including the returned block trees.
 */
export function stageProgram(
  turns: readonly Turn[],
  places: readonly ReadonlyMap<string, string>[],
  regions: readonly Region[],
  options: StageOptions = {},
  rewrites: readonly Rewrites[] = [],
  carries: readonly (readonly Carried[])[] = [],
): Staging {
  const width = options.width ?? STAGE_WIDTH;
  const height = options.height ?? STAGE_HEIGHT;
  const s = options.settings ?? SITE_SETTINGS;
  const functions = options.functions ?? NO_FUNCTIONS;
  if (turns.length !== places.length) {
    throw new RangeError(
      `stageProgram was given ${turns.length} turns and ${places.length} placements`,
    );
  }
  for (let index = 0; index < turns.length; index += 1) {
    const mapping = places[index] as ReadonlyMap<string, string>;
    // Every form on screen has to be in a box. A form whose placement went
    // missing would otherwise be found by `spots` further down, and a bare
    // lookup failure names the cell without saying what is wrong with it.
    const homeless = (turns[index] as Turn)
      .filter(([cell]) => !mapping.has(cell))
      .map(([cell]) => `'${cell}'`);
    if (homeless.length > 0) {
      throw new RangeError(
        `turn ${index} shows [${homeless.join(", ")}] with no region to draw them in`,
      );
    }
  }

  // What survives each step, decided once for the whole run and used by both
  // passes below, so the size a cell reserves is the size the cell is drawn at:
  // a slot that keeps a container is wider than the bare value in it, and
  // measuring without that reserved a row the drawing then overran.
  const [names, held] = identities(turns, rewrites, carries);

  // A cell occupies room only on turns that draw it. The placement solver checks
  // common turns, so disjoint lifetimes can share one fixed anchor.
  const extents = new Map<string, Map<number, Edges>>();
  const firstSeen = new Map<string, number>();
  for (let index = 0; index < turns.length; index += 1) {
    for (const [cell, atom] of turns[index] as Turn) {
      if (!firstSeen.has(cell)) firstSeen.set(cell, firstSeen.size);
      const box = build(
        atom,
        0,
        [cell],
        false,
        s,
        names[index] as Map<string, string>,
        held[index] as ReadonlyMap<string, string>,
        functions,
      );
      const own = extents.get(cell) ?? new Map<number, Edges>();
      own.set(index, [0, 0, box.w, box.h]);
      extents.set(cell, own);
    }
  }

  const known = new Map<string, Region>();
  for (const root of regions) for (const region of root.walk()) known.set(region.key, region);
  const members = new Map<string, string[]>();
  for (const key of known.keys()) members.set(key, []);
  // Driven by what is SHOWN rather than by the placement table, so a placement
  // naming a cell no turn ever draws reserves no room and is not looked for
  // among the measured forms.
  for (let index = 0; index < turns.length; index += 1) {
    const mapping = places[index] as ReadonlyMap<string, string>;
    for (const [cell] of turns[index] as Turn) {
      const region = mapping.get(cell) as string;
      const cells = members.get(region);
      if (cells === undefined) {
        throw new RangeError(
          `cell '${cell}' names region '${region}', which is not declared`,
        );
      }
      if (!cells.includes(cell)) cells.push(cell);
    }
  }
  for (const cells of members.values()) {
    const keyed = new Map(cells.map((cell) => [cell, slotOrder(cell, firstSeen)]));
    cells.sort((left, right) =>
      compareSlots(
        keyed.get(left) as readonly [number, number, string],
        keyed.get(right) as readonly [number, number, string],
      ),
    );
  }

  const packed = new Map<string, Packed>();
  const joined = (left: Edges | undefined, right: Edges): Edges => left === undefined ? right :
    [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
  const shifted = (edges: Edges, [x, y]: Anchor): Edges =>
    [edges[0] + x, edges[1] + y, edges[2] + x, edges[3] + y];
  const spansOf = (occupants: readonly Occupant[], anchors: ReadonlyMap<string, Anchor>): Map<number, Edges> => {
    const spans = new Map<number, Edges>();
    for (const occupant of occupants) for (const [turn, edges] of occupant.extents) {
      spans.set(turn, joined(spans.get(turn), shifted(edges, anchors.get(occupant.key)!)));
    }
    return spans;
  };

  // Keep a call's heads in reading order, including ordinary superpose heads
  // which have no split Region [source 2026-09-29T20:01:25+10:00:
  // src/regions.ts and test/cells.test.ts, contract from db1f7e3].
  // Each turn's frontier imposes at >= far + gap - near only on heads
  // shown together. The smallest fixed coordinate satisfying those inequalities lets
  // disjoint lives share room. Time and space: O(E), E shown occupant extents.
  const line = (occupants: readonly Occupant[], axis: 0 | 1): Map<string, Anchor> => {
    const anchors = new Map<string, Anchor>();
    const far = new Map<number, number>();
    for (const occupant of occupants) {
      let near = Infinity;
      for (const edges of occupant.extents.values()) near = Math.min(near, edges[axis]);
      let at = -near;
      for (const [turn, edges] of occupant.extents) {
        const before = far.get(turn);
        if (before !== undefined) at = Math.max(at, before + FORM_GAP - edges[axis]);
      }
      const anchor: [number, number] = [0, 0];
      anchor[axis] = at;
      anchors.set(occupant.key, anchor);
      for (const [turn, edges] of occupant.extents) far.set(turn, at + edges[axis + 2]!);
    }
    return anchors;
  };

  // Read down each column, then across, as flow at 87f1064 did, while allowing
  // disjoint lives to share coordinates. Try every number of heads per column,
  // choosing the largest uniform fit, then the smaller envelope, so many short
  // answers need not become a wide strip.
  // Time: O(N E), N occupants and E shown extents. Space: O(E + N).
  const ordered = (occupants: readonly Occupant[]): Map<string, Anchor> => {
    let best = new Map<string, Anchor>();
    let need = Infinity, area = Infinity;
    for (let perColumn = 1; perColumn <= occupants.length; perColumn++) {
      const columns: Occupant[] = [];
      const inner = new Map<string, Map<string, Anchor>>();
      for (let start = 0; start < occupants.length; start += perColumn) {
        const members = occupants.slice(start, start + perColumn);
        const offsets = line(members, 1), key = String(start);
        columns.push({ key, extents: spansOf(members, offsets), target: { of: null, at: [0, 0] } });
        inner.set(key, offsets);
      }
      const across = line(columns, 0);
      let envelope: Edges | undefined;
      for (const edges of spansOf(columns, across).values()) envelope = joined(envelope, edges);
      const w = envelope![2] - envelope![0], h = envelope![3] - envelope![1];
      const candidate = Math.max(w / width, h / height);
      if (candidate > need || (candidate === need && w * h >= area)) continue;
      need = candidate;
      area = w * h;
      best = new Map();
      for (const column of columns) {
        const [x, y] = across.get(column.key)!;
        for (const [key, [dx, dy]] of inner.get(column.key)!) best.set(key, [x + dx, y + dy]);
      }
    }
    return best;
  };

  // The graph lane's lifetime allocator supplies one anchor per occupant and
  // excludes collisions only on common turns (src/placement.ts place).
  // Both levels use it: a region's contents and the regions on the stage.
  const pack = (slots: Packed["slots"], split: boolean, outlined: boolean): Packed => {
    const occupants = slots.map(([cell, child], index): Occupant => {
      const own = new Map<number, Edges>(cell === null ? [] : extents.get(cell));
      if (child !== null) for (const [turn, edges] of packed.get(child.key)!.extents) {
        own.set(turn, joined(own.get(turn), edges));
      }
      // A rule opens beside its call. A call and its fan instead share an
      // occupant, as they never stand side by side in a settled turn.
      const before = slots[index - 1];
      const of = child !== null && !child.split && before?.[0] === child.key.slice(child.key.indexOf(":") + 1)
        ? String(index - 1) : null;
      return { key: String(index), extents: own, target: { of, at: [0, 0] } };
    }).filter(occupant => occupant.extents.size > 0);
    const anchors = split ? ordered(occupants) : new Map<string, Anchor>();
    if (!split) {
      // A family is placed as one occupant, so unrelated atoms cannot scatter
      // its ordered heads. A rule beside a head travels with that family.
      const family = new Map<string, number>();
      const groups = new Map<number, Occupant[]>();
      for (const occupant of occupants) {
        const cell = slots[Number(occupant.key)]![0];
        const call = (cell === null ? undefined : callCell(cell)?.[0]) ??
          (occupant.target.of === null ? undefined : family.get(occupant.target.of));
        if (call === undefined) continue;
        family.set(occupant.key, call);
        const group = groups.get(call) ?? [];
        group.push(occupant);
        groups.set(call, group);
      }
      for (const [call, group] of groups) {
        if (group.filter(occupant => slots[Number(occupant.key)]![0] !== null).length < 2) groups.delete(call);
      }
      const outer: Occupant[] = [];
      const inner = new Map<string, Map<string, Anchor>>();
      for (const occupant of occupants) {
        const call = family.get(occupant.key);
        const group = call === undefined ? undefined : groups.get(call);
        if (group === undefined) { outer.push(occupant); continue; }
        if (group[0] !== occupant) continue;
        const offsets = ordered(group);
        outer.push({ ...occupant, extents: spansOf(group, offsets) });
        inner.set(occupant.key, offsets);
      }
      placeOccupants(outer, FORM_GAP, [width, height], anchors,
        { size: [width, height], pad: outlined ? [2 * REGION_PAD, 2 * REGION_PAD + REGION_LABEL] : [0, 0] });
      for (const [key, offsets] of inner) {
        const [x, y] = anchors.get(key)!;
        for (const [member, [dx, dy]] of offsets) anchors.set(member, [x + dx, y + dy]);
      }
    }
    const occupied = spansOf(occupants, anchors);
    if (outlined) for (const [turn, edges] of occupied) {
      const room = boxRound(edges);
      // regionBox insets by half a pad and draws at least REGION_MIN. Reserve
      // that actual minimum border, including its inset, before placing peers.
      room[2] = Math.max(room[2], room[0] + REGION_MIN + REGION_PAD);
      room[3] = Math.max(room[3], room[1] + REGION_MIN + REGION_PAD);
      occupied.set(turn, room);
    }
    return { slots, offsets: slots.map((_slot, index) => anchors.get(String(index)) ?? [0, 0]), extents: occupied };
  };

  // What each box holds, where each of them goes, and how big it is. A call and
  // the branches it becomes SHARE one slot: they are the same thing at two
  // moments, so giving the call a row and its fan another reserves the same
  // content twice and the fan then opens somewhere the call never was. One pass
  // answers both "how big" and "where", because a sizing rule and a placing rule
  // written apart drift and the last item hangs out.
  // A rule's box is not the call at another moment: it is drawn beside the call
  // it fires for while both are on screen, so it takes the slot after its
  // call's. Sharing the call's slot drew every rule box over its call, the call
  // inside the box in 11 of the 24 block runs [measured 2026-09-28T15:00:57+10:00:
  // test/block-disjoint.test.ts on d78c71b].
  for (const region of deepestFirst(regions)) {
    const byCall = new Map<string, Region>();
    for (const child of region.children) {
      const at = child.key.indexOf(":");
      byCall.set(at < 0 ? "" : child.key.slice(at + 1), child);
    }
    const mine = members.get(region.key) as string[];
    const taken = new Set<string>();
    const slots: (readonly [string | null, Region | null])[] = [];
    for (const cell of mine) {
      const child = byCall.get(cell);
      if (child !== undefined) taken.add(child.key);
      slots.push([cell, child?.split === true ? child : null]);
      if (child !== undefined && !child.split) slots.push([null, child]);
    }
    for (const child of region.children) {
      if (!taken.has(child.key)) slots.push([null, child]);
    }
    packed.set(region.key, pack(slots, region.split, true));
  }

  const live = regions.filter((root) =>
    [...root.walk()].some((region) => (members.get(region.key) as string[]).length > 0),
  );
  if (live.length === 0) {
    return {
      frames: turns.map(() => ({ boxes: [], cells: [], regions: [] })),
      stage: [0, 0, width, height],
      scale: 1,
    };
  }

  const spots = new Map<string, Anchor>();
  const rects = new Map<string, { anchor: Anchor; extents: ReadonlyMap<number, Edges> }>();
  const roots = pack(live.map(root => [null, root] as const), false, false);
  let envelope: Edges | undefined;
  for (const edges of roots.extents.values()) envelope = joined(envelope, edges);
  const [stageLeft, stageTop, stageRight, stageBottom] = envelope!;
  const stageWidth = stageRight - stageLeft, stageHeight = stageBottom - stageTop;
  const pending: [Region, number, number][] = live.map((root, index) =>
    [root, roots.offsets[index]![0], roots.offsets[index]![1]]);
  while (pending.length > 0) {
    const [region, x, y] = pending.pop()!;
    const only = packed.get(region.key)!;
    rects.set(region.key, { anchor: [x, y], extents: only.extents });
    only.slots.forEach(([cell, child], index) => {
      const [dx, dy] = only.offsets[index]!;
      if (cell !== null) spots.set(cell, [x + dx, y + dy]);
      if (child !== null) pending.push([child, x + dx, y + dy]);
    });
  }

  // The drawing is fitted to the stage, and if that would draw it under the
  // floor the STAGE grows instead, which is what every graph editor does at its
  // minimum zoom: the view is a window onto a drawing that may be larger than
  // it. One scale for the whole run and the whole picture, so nothing resizes
  // between turns and the two lanes' type stays in step.
  const floor = options.minScale ?? MIN_SCALE;
  const fit = Math.min(width / stageWidth, height / stageHeight);
  const growth = magnified(new Map([["blocks", fit]]), options.minScale, options.maxGrowth);
  // Never blown up past `MAX_ZOOM`, so a program of two short forms does not
  // fill the canvas with them; the graph lane caps a form the same way. The cap
  // can never sit under the floor, or asking for large type would ask for a
  // larger stage and then refuse to use it.
  const scale = Math.min(fit * growth, Math.max(MAX_ZOOM, floor));
  const stage: [number, number, number, number] = [0, 0, width * growth, height * growth];
  const originX = (stage[2] - stageWidth * scale) / 2 - stageLeft * scale;
  const originY = (stage[3] - stageHeight * scale) / 2 - stageTop * scale;
  const drawn = resized(s, scale);

  const staged: StagedFrame[] = [];
  for (let index = 0; index < turns.length; index += 1) {
    const turn = turns[index] as Turn;
    const keyed = new Map(turn.map(([cell]) => [cell, slotOrder(cell, firstSeen)]));
    const shown = [...turn].sort((left, right) =>
      compareSlots(
        keyed.get(left[0]) as readonly [number, number, string],
        keyed.get(right[0]) as readonly [number, number, string],
      ),
    );
    const boxes: BlockBox[] = [];
    for (const [cell, atom] of shown) {
      const box = build(
        atom,
        0,
        [cell],
        false,
        drawn,
        names[index] as Map<string, string>,
        held[index] as ReadonlyMap<string, string>,
        functions,
      );
      atScale(box, scale);
      const [spotX, spotY] = spots.get(cell) as [number, number];
      place(box, originX + spotX * scale, originY + spotY * scale);
      boxes.push(box);
    }
    // A region's measured turn extent is also its drawing: no second sizing
    // pass can overrun the room the lifetime allocator excluded for it.
    const shows = [...rects.keys()].filter(key => rects.get(key)!.extents.has(index)).sort(byCodePoint);
    staged.push({
      boxes,
      cells: shown.map(([cell]) => cell),
      regions: shows.map((key) => {
        const region = known.get(key) as Region;
        return scaledBox(
          regionBox(key, shifted(rects.get(key)!.extents.get(index)!, rects.get(key)!.anchor) as Bounds, region.label, region.style),
          scale,
          originX,
          originY,
        );
      }),
    });
  }
  return { frames: staged, stage, scale };
}

/**
 * One region record, moved onto the stage the drawing is scaled to.
 *
 * The whole layout is solved in design units and scaled at the end, so a
 * region's border has to be scaled with it. Handing `regionBox` a rect that was
 * already scaled insets the border by a FIXED half padding while the contents
 * are inset by the padding times the scale, so below scale 0.5 the border passes
 * inside its own contents.
 */
function scaledBox(
  record: RegionBox,
  scale: number,
  originX: number,
  originY: number,
): RegionBox {
  return {
    ...record,
    x: originX + record.x * scale,
    y: originY + record.y * scale,
    width: record.width * scale,
    height: record.height * scale,
  };
}

/**
 * The same settings at another size.
 *
 * Every length `build` uses comes from `unitWidth`, `unitHeight` or a profile
 * made of them, and `cutoff` counts characters rather than units, so scaling
 * these five fields scales the whole box tree exactly and decides every stacking
 * question the same way.
 */
export function resized(s: BlockSettings, scale: number): BlockSettings {
  return {
    ...s,
    unitWidth: s.unitWidth * scale,
    unitHeight: s.unitHeight * scale,
    fontSize: s.fontSize * scale,
    radius: s.radius * scale,
    radiusAdj: s.radiusAdj * scale,
  };
}

/** Record the scale a whole box tree was built at, depth as DATA. */
function atScale(box: BlockBox, scale: number): void {
  const pending: BlockBox[] = [box];
  while (pending.length > 0) {
    const current = pending.pop() as BlockBox;
    current.scale = scale;
    for (const child of current.children) pending.push(child);
  }
}

/**
 * A block coordinate: two decimals of its exact value, a tie going to the even
 * hundredth, by `fixedHalfEven`, the rule the graph lane writes its six by. A
 * block layout is all dyadic rationals and a blend halfway through a step lands
 * on a midpoint, so ties are constant rather than rare.
 */
function fmt(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`a block coordinate must be finite, got ${value}`);
  }
  return fixedHalfEven(value, 2);
}

/** Rotate and scale a vector, which is a complex multiply by e^(i deg). */
function rotate(x: number, y: number, degrees: number): readonly [number, number] {
  const angle = (degrees * Math.PI) / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [x * cosine - y * sine, x * sine + y * cosine];
}

/**
 * One vertex of a pulled-point polygon: the point, plus the incoming and
 * outgoing pulls and angles in degrees.
 */
type PulledPoint = readonly [number, number, number, number, number, number];

/**
 * A closed loop of pulled points as one SVG path.
 *
 * Every corner is a cubic Bezier whose control points are found by rotating and
 * scaling the edge vector, so a run of rows becomes one smooth outline that
 * curves outward where a row juts out and inward where it tucks in.
 */
function pathOf(points: readonly PulledPoint[]): string {
  if (points.length === 0) return "";
  const first = points[0] as PulledPoint;
  let result = `M ${fmt(first[2])} ${fmt(first[3])}`;
  for (let index = 0; index < points.length; index += 1) {
    const previous = points[index] as PulledPoint;
    const current = points[(index + 1) % points.length] as PulledPoint;
    const vectorX = current[2] - previous[2];
    const vectorY = current[3] - previous[3];
    const [firstX, firstY] = rotate(vectorX, vectorY, previous[5]);
    const [secondX, secondY] = rotate(-vectorX, -vectorY, current[1]);
    result +=
      ` C ${fmt(previous[2] + previous[4] * firstX)}` +
      ` ${fmt(previous[3] + previous[4] * firstY)}` +
      ` ${fmt(current[2] + current[0] * secondX)}` +
      ` ${fmt(current[3] + current[0] * secondY)}` +
      ` ${fmt(current[2])} ${fmt(current[3])}`;
  }
  return `${result} Z`;
}

/** A rounded rectangle, its radius clamped so a narrow box stays a stadium. */
export function roundedRectPath(
  width: number,
  height: number,
  initialRadius: number,
): string {
  const radius =
    width < 2 * initialRadius ? Math.floor(width / 2) : roundHalfEven(initialRadius);
  const straightX = Math.max(0, width - 2 * radius);
  const straightY = Math.max(0, height - 2 * radius);
  return pathOf([
    [PULL, 0, 0, radius, PULL, -45],
    [PULL, 45, radius, 0, 0, 0],
    [0, 0, radius + straightX, 0, PULL, -45],
    [PULL, 45, 2 * radius + straightX, radius, 0, 0],
    [0, 0, 2 * radius + straightX, radius + straightY, PULL, -45],
    [PULL, 45, radius + straightX, 2 * radius + straightY, 0, 0],
    [0, 0, radius, 2 * radius + straightY, PULL, -45],
    [PULL, 45, 0, radius + straightY, PULL, 0],
  ]);
}

/**
 * `polarity` if the first is larger, 0 if they are equal, else its negation.
 *
 * Equal up to the rounding of the sums the two were added up from: rows that
 * end at one edge are reached by different sums, a header's widths against a
 * body row's indent and width, and at a cell of 10.54 those land 2e-14 apart,
 * which read as a step and drew a notch a corner's radius deep at the join
 * [measured 2026-09-28T01:22:40+10:00: ai-tmp/ai-probe-reserve-width.mjs, the
 * rows 198.75428571428571 and 198.75428571428569; tested
 * 2026-09-28T02:10:00+10:00: test/blocks.test.ts "a block's backing is
 * drawn from its rows' whole cells, at any scale"]. A real step is a whole
 * cell, many orders above `ROUNDING` of a row's length. The tolerance is
 * taken of the shorter length, so the `Infinity` the left profile is seeded
 * with is never equal to a row, as it never was.
 */
function sign3(first: number, second: number, polarity: number): number {
  if (first === second) return 0;
  if (Math.abs(first - second) <= ROUNDING * Math.min(Math.abs(first), Math.abs(second))) return 0;
  return first > second ? polarity : -polarity;
}

/**
 * How far apart, relative to their length, two lengths added up in different
 * orders can land: a double carries 16 digits and a row is a sum of a few
 * hundred terms at most, so a billionth is far above that rounding, and far
 * below a cell, which a row would have to be a billion cells long to fall under.
 */
const ROUNDING = 1e-9;

/**
 * Tag each row with whether it is longer than the row before and after it, so a
 * corner knows to curve out or in. `initial` seeds the comparison at both ends.
 */
function augment(
  polarity: number,
  initial: number,
  rows: readonly ProfileRow[],
): [number, number, number, number][] {
  const result: [number, number, number, number][] = [];
  let previous = initial;
  for (const row of rows) {
    result.push([row.x, row.h, sign3(row.x, previous, polarity), 0]);
    previous = row.x;
  }
  let following = initial;
  for (let index = result.length - 1; index >= 0; index -= 1) {
    const row = result[index] as [number, number, number, number];
    row[3] = sign3(row[0], following, polarity);
    following = row[0];
  }
  return result;
}

/** The four pulled points of one profile row: its two corners, each split. */
function fourPoints(
  polarity: number,
  rowNumber: number,
  offset: number,
  longerPrevious: number,
  longerNext: number,
  initialHeight: number,
  finalHeight: number,
  radius: number,
): PulledPoint[] {
  const y1 = 2 * rowNumber * radius + initialHeight;
  const y2 = y1 + polarity * radius;
  const y3 = 2 * rowNumber * radius + polarity * radius + finalHeight;
  const y4 = 2 * rowNumber * radius + polarity * 2 * radius + finalHeight;
  const x1 = offset - polarity * longerPrevious * radius;
  const x4 = offset - polarity * longerNext * radius;
  return [
    [PULL, 0, x1, y1, PULL, longerPrevious * -45],
    [PULL, longerPrevious * 45, offset, y2, PULL, 0],
    [PULL, 0, offset, y3, PULL, longerNext * -45],
    [PULL, longerNext * 45, x4, y4, PULL, 0],
  ];
}

/**
 * A backing that follows a stack of rows: the right profile top down, then the
 * left profile bottom up, closing into one outline.
 *
 * Each row's height is reduced by two radii first, because the corners add them
 * back, so a row is exactly as tall as its content plus its rounding.
 */
export function roundedBackingPath(box: BlockBox, radius: number): string {
  const rightRows = box.rightProfile.map((row) => ({ x: row.x, h: row.h - 2 * radius }));
  const leftRows = box.leftProfile.map((row) => ({ x: row.x, h: row.h - 2 * radius }));
  const points: PulledPoint[] = [];
  let rowNumber = 0;
  let totalHeight = 0;
  const augmented = augment(1, 0, rightRows);
  const firstRow = augmented[0];
  if (box.headerException && firstRow !== undefined) firstRow[3] = Math.abs(firstRow[3]);
  for (const [width, rowHeight, previous, following] of augmented) {
    points.push(
      ...fourPoints(
        1,
        rowNumber,
        width,
        previous,
        following,
        totalHeight,
        totalHeight + rowHeight,
        radius,
      ),
    );
    rowNumber += 1;
    totalHeight += rowHeight;
  }
  for (const [width, rowHeight, previous, following] of augment(
    -1,
    Infinity,
    [...leftRows].reverse(),
  )) {
    points.push(
      ...fourPoints(
        -1,
        rowNumber,
        width,
        previous,
        following,
        totalHeight,
        totalHeight - rowHeight,
        radius,
      ),
    );
    rowNumber -= 1;
    totalHeight -= rowHeight;
  }
  return pathOf(points);
}

/** A whole path as one key: its components, joined and escaped. */
export function pathKey(path: readonly (number | string)[]): string {
  return `[${path.map((item) => escapedPart(item)).join(",")}]`;
}

/**
 * One path component, safe to join with commas.
 *
 * The root component names a program slot, and a slot names a stored atom by its
 * own text, so `s1:(f a, b)` holds the separator the path is joined with.
 * Replacing the comma with a semicolon is not injective, because `(f a, b)` and
 * `(f a; b)` would become one key and therefore one block. Percent-encoding is,
 * and it is the encoding every reader of these keys already knows.
 */
function escapedPart(part: number | string): string {
  // A `]` closes the path, so a component holding one, as the name the
  // engine's specializer gives an equation, `f4_Spec_[+ ...]`, does, was read
  // back cut at it [measured 2026-09-28T15:02:30+10:00:
  // ai-tmp/ai-space-shape/ai-spec-places.mjs, the cell placed nowhere].
  return String(part).replaceAll("%", "%25").replaceAll(",", "%2C").replaceAll("]", "%5D");
}

/** The inverse of `escapedPart`. */
function unescapedPart(part: string): string {
  return part.replaceAll("%2C", ",").replaceAll("%5D", "]").replaceAll("%25", "%");
}

/**
 * What this turn decided that a renderer building its own boxes cannot.
 *
 * Which block is which across a rewrite, and which slots keep a container, are
 * both read from the whole run; a renderer holding one turn's terms can see
 * neither. Only the DIFFERENCES travel: a block whose identity is its own path
 * says nothing, which is every block of every turn that did not change shape.
 */
export function boxMarks(
  boxes: readonly BlockBox[],
): readonly [Map<string, string>, string[]] {
  const names = new Map<string, string>();
  const contained: string[] = [];
  const stack: BlockBox[] = [...boxes];
  while (stack.length > 0) {
    const box = stack.pop() as BlockBox;
    const key = pathKey(box.path);
    if (box.identity !== "" && box.identity !== key) names.set(key, box.identity);
    if (box.container !== null) contained.push(key);
    for (const child of box.children) stack.push(child);
  }
  contained.sort(byCodePoint);
  return [names, contained];
}

/**
 * Every block flattened into what a renderer draws, depth as DATA.
 *
 * Pre-order over an explicit stack, which is what every other walk in this file
 * does and for the same reason: a term is as deep as a program makes it.
 */
export function boxesToPrimitives(
  boxes: readonly BlockBox[],
  s: BlockSettings = SITE_SETTINGS,
): Primitive[] {
  const primitives: Primitive[] = [];
  const pending: [BlockBox, string][] = [];
  for (let index = boxes.length - 1; index >= 0; index -= 1) {
    pending.push([boxes[index] as BlockBox, s.canvas]);
  }
  while (pending.length > 0) {
    const [box, background] = pending.pop() as [BlockBox, string];
    // WHERE it sits names the primitive, because hit-testing, selection and the
    // substitution lane all read a structural path back out of that name. WHO it
    // is rides alongside on `identity`, for the transition, which has to find the
    // same block in the turn before even when a rewrite renumbered its path.
    const where = pathKey(box.path);
    const key = where;
    const identity = box.identity === "" ? where : box.identity;
    const radius = s.radius * box.scale;
    const font = s.fontSize * box.scale;
    if (box.kind === "expr") {
      primitives.push(
        makePrimitive({
          kind: "path",
          key: `b:${key}`,
          path:
            box.orient === "h"
              ? roundedRectPath(box.w, box.h, radius)
              : roundedBackingPath(box, radius),
          tx: box.x,
          ty: box.y,
          w: box.w,
          h: box.h,
          radius,
          fill: box.fill,
          stroke: box.outline,
          dataPath: where,
          identity,
        }),
      );
      if (box.children.length === 0) {
        primitives.push(
          makePrimitive({
            kind: "text",
            key: `t:${key}`,
            x: box.x + box.w / 2,
            y: box.y + box.h / 2,
            text: "()",
            fill: s.identifierColor,
            size: font,
            role: box.role,
            identity,
            backing: box.fill,
          }),
        );
      }
      for (let index = box.children.length - 1; index >= 0; index -= 1) {
        pending.push([box.children[index] as BlockBox, box.fill]);
      }
      continue;
    }
    if (box.kind === "hole") {
      const { path, ty, height } = pill(box.y, box.w, box.h, box.scale, s);
      primitives.push(
        makePrimitive({
          kind: "path",
          key: `b:${key}`,
          path,
          tx: box.x,
          ty,
          w: box.w,
          h: height,
          radius: height / 2,
          fill: s.holeFill,
          stroke: "none",
          dataPath: where,
          identity,
        }),
        makePrimitive({
          kind: "text",
          key: `t:${key}`,
          x: box.x + box.w / 2,
          y: box.y + box.h / 2,
          text: box.text,
          fill: s.holeText,
          size: font,
          role: box.role,
          identity,
          backing: s.holeFill,
        }),
      );
      continue;
    }
    if (box.container !== null) {
      // The container the term that stood here had, kept so the slot does not
      // lose its outline the moment it holds a value. Drawn before the hit rect
      // and the glyph, so it backs them, and drawn as the block it is rather
      // than as the value it holds.
      primitives.push(
        makePrimitive({
          kind: "path",
          key: `b:${key}`,
          path: roundedRectPath(box.w, box.h, radius),
          tx: box.x,
          ty: box.y,
          w: box.w,
          h: box.h,
          radius,
          fill: box.fill,
          stroke: box.outline,
          dataPath: where,
          identity: box.container,
        }),
      );
    }
    // Where the glyph stands across its block: its middle, or the middle of the
    // room a space's outline leaves it.
    let across = 0;
    if (box.role === "spaceref") {
      // Round the glyph and not filled, where a hole's pill is filled, so a
      // space's name reads as the space its node is in the graph lane and not
      // as a hole a binding fills.
      const width = (textUnits(box.text) + 1) * s.unitWidth * box.scale;
      const { ty, height } = pill(box.y, width, box.h, box.scale, s);
      const outline = nodeSilhouette("spaceref", width, height / NODE_H);
      across = labelX(silhouettePoints(outline));
      primitives.push(
        makePrimitive({
          kind: "path",
          key: `o:${key}`,
          path: spacePath(outline),
          tx: box.x + (box.w - width) / 2,
          ty,
          w: width,
          h: height,
          radius: height / 2,
          fill: "none",
          stroke: s.spacerefColor,
          strokeWidth: 1.5 * box.scale,
          dataPath: where,
          identity: `o:${identity}`,
        }),
      );
    }
    primitives.push(
      makePrimitive({
        kind: "hit",
        key: `r:${key}`,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        dataPath: where,
        identity,
      }),
      makePrimitive({
        kind: "text",
        key: `t:${key}`,
        x: box.x + box.w / 2 + across,
        y: box.y + box.h / 2,
        text: box.text,
        fill: box.color,
        size: font,
        role: box.role,
        identity,
        backing: box.container === null ? background : box.fill,
      }),
    );
  }
  return primitives;
}

/**
 * The pill a dotted outline rings a bare atom's glyph with, placed from the
 * glyph: the pill the atom would have as a hole, one unit wider than the room
 * the layout gave it (`pill`).
 */
export interface HeldRoom {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly glyphWidth: number;
  readonly glyphHeight: number;
}

/**
 * What a settled turn outlines dotted and what it draws at all, each by the
 * name a transition pairs a primitive on (`named`). Each part its forms take
 * as written is marked on what is drawn for it: its backing, a form's block, a
 * hole's pill or a kept container, which the outline copies as drawn, or a
 * bare atom's glyph, which the outline rings (`HeldRoom`).
 */
export interface HeldMarks {
  readonly held: ReadonlyMap<string, HeldRoom | null>;
  readonly drawn: ReadonlySet<string>;
}

/** What each primitive array draws, made once per array (`drawnNames`). */
const drawnByArray = new WeakMap<readonly Primitive[], ReadonlySet<string>>();

/**
 * The names a drawing draws, every primitive but its hit areas, by the name a
 * transition pairs a primitive on (`named`): a function of the primitives, so
 * a plan keeps a turn's marks and works this out from its primitives where it
 * is read, once per array. Kept in the plan, demo0's 821 turns of it were
 * 253.8 MiB of the plan the worker posts [measured
 * 2026-10-01T14:31:08+10:00: ai-tmp/ai-probe-plan-size.mjs].
 * Time: O(P) the first time an array is asked about, O(1) after.
 */
export function drawnNames(primitives: readonly Primitive[]): ReadonlySet<string> {
  let names = drawnByArray.get(primitives);
  if (names === undefined) {
    names = new Set(primitives.flatMap((primitive) => (primitive.kind === "hit" ? [] : [named(primitive)])));
    drawnByArray.set(primitives, names);
  }
  return names;
}

/**
 * What a hole's surface is named once it has become the surface of the value
 * landing in it (`holdingHoles` in src/animation.ts): the hole's identity with
 * this after it. Until the value's own ink materializes in the slot, which is
 * the reflow after it lands, this surface is what the drawing draws for the
 * part, so the part's dotted outline rings it (`heldOutlines`).
 */
export const BOUND = ":bound";

/**
 * A settled turn's marks (`HeldMarks`), `held` naming each part its forms take
 * as written by its structural path, cell first.
 * Time: O(P) over the turn's P primitives.
 */
export function heldMarks(
  primitives: readonly Primitive[],
  held: ReadonlySet<string>,
  s: BlockSettings = SITE_SETTINGS,
): HeldMarks {
  const drawn = drawnNames(primitives);
  const marks = new Map<string, HeldRoom | null>();
  if (held.size === 0) return { held: marks, drawn };
  const backed = new Set(primitives.flatMap((primitive) =>
    primitive.kind === "path" && primitive.key.startsWith("b:") && primitive.dataPath !== null ? [primitive.dataPath] : []));
  const glyphs = new Map(primitives.flatMap((primitive) => (primitive.kind === "text" ? [[primitive.key, primitive] as const] : [])));
  for (const primitive of primitives) {
    const where = primitive.dataPath;
    if (where === null || !held.has(where)) continue;
    if (primitive.kind === "path" && primitive.key.startsWith("b:")) {
      marks.set(named(primitive), null);
      continue;
    }
    const glyph = primitive.kind === "hit" && !backed.has(where) ? glyphs.get(`t:${where}`) : undefined;
    if (glyph === undefined) continue;
    // The glyph's own scale, which its hole's pill would be drawn at.
    const scale = glyph.size / s.fontSize;
    const unit = s.unitWidth * scale * (glyph.textScaleX ?? 1);
    const { ty, height } = pill(primitive.y, primitive.w + unit, primitive.h, scale, s);
    marks.set(named(glyph), { left: primitive.x - unit / 2 - glyph.x, top: ty - glyph.y, width: primitive.w + unit, height,
      glyphWidth: glyph.size * (glyph.textScaleX ?? 1), glyphHeight: glyph.size });
  }
  return { held: marks, drawn };
}

/**
 * A drawing's primitives with a dotted outline on each part a form takes as
 * written, where the drawing draws it: after a backing, and under a bare
 * atom's glyph, round the pill it would have as a hole. What the graph lane
 * draws as a dotted line into the part (`edgeSvg` in src/frames.ts), in the
 * same rhythm (`HELD_PERIOD`) at the drawing's `scale`, so in either lane a
 * part the engine evaluates before its form acts is drawn plain and one it
 * hands over as written is drawn dotted.
 *
 * Drawn from what the drawing draws, as the lit outlines are, and never kept
 * among a turn's primitives: an outline there was read as part of the atom it
 * rings, `slotBounds` in src/animation.ts taking a bare `10`'s outline, half a
 * unit wider each side, for its room, so the hole it lands in slid left. Here
 * it follows its block through every move a transition makes of it.
 *
 * Between two turns, `was` and `now`, `amount` of the way: a part drawn in
 * both is outlined as strongly as it is held that far between them, and one
 * drawn in one of them as that one holds it, so an outline fades where a part
 * stops or starts being held and otherwise comes and goes with its block.
 * `was` is null for a settled turn.
 *
 * A part is drawn by more than one primitive while a transition hands it from
 * one to another: a glyph crossing over to a new spelling, or a slot a value
 * has landed in, drawn by its hole's surface (`BOUND`) until the value's own
 * ink materializes over the reflow after the landing. The part has one
 * outline all the same, under one key: as strong as the part is held and as
 * its primitives draw it together, one fading as another rises, and shaped on
 * the part's own ink where any is drawn, its glyphs' pills blended by how
 * strongly each is drawn, and on its hole's surface before. Ringing only a
 * glyph its mark named, the outline was missing from the end of the step a
 * value landed in and faded in over the next, though the part was held
 * throughout: join's [h2,3] at turn 10's settled drawing 278 [measured
 * 2026-10-01T17:30:51+10:00: ai-tmp/ai-probe-held-missing.mjs on 51c80d3,
 * join 10 'h2,3'].
 * Time: O(P) over the P primitives drawn.
 */
export function heldOutlines(
  drawn: readonly Primitive[],
  was: HeldMarks | null,
  now: HeldMarks,
  amount: number,
  scale: number,
  s: BlockSettings = SITE_SETTINGS,
): Primitive[] {
  if (now.held.size === 0 && (was === null || was.held.size === 0)) return [...drawn];
  // Preserve the ratio at the drawing's scale. Rounding each component to
  // two decimals changed the reflected-builtins scene to 0.16 / 0.52
  // [tested 2026-09-29T00:31:22+10:00: ai-tmp/ai-bag-evidence/ai-held-before.log].
  const dash = `${HELD_DOT * scale} ${(HELD_PERIOD - HELD_DOT) * scale}`;
  const marked = (name: string): boolean => now.held.has(name) || (was?.held.has(name) ?? false);
  // The held part each drawn primitive stands for, by the name its mark is
  // under: its own, or, for a hole's surface turned its value's, the part the
  // hole is, whose mark names the value's glyph or backing.
  const partOf = (primitive: Primitive): string | undefined => {
    if (primitive.kind === "hit" || primitive.opacity <= 0) return undefined;
    const name = named(primitive);
    if (marked(name)) return name;
    if (primitive.kind !== "path" || !primitive.identity.endsWith(BOUND)) return undefined;
    const identity = primitive.identity.slice(0, -BOUND.length);
    return [`text:${identity}`, `path:${identity}`].find(marked);
  };
  const parts = new Map<string, Primitive[]>();
  for (const primitive of drawn) {
    const part = partOf(primitive);
    if (part !== undefined) parts.set(part, [...(parts.get(part) ?? []), primitive]);
  }
  const strongest = (stands: readonly Primitive[]): Primitive =>
    stands.reduce((best, one) => (one.opacity > best.opacity ? one : best));
  // Each part's outline by the primitive it is drawn beside: after the
  // backing or surface it copies, and under the strongest glyph it rings.
  const outlines = new Map<Primitive, Primitive>();
  for (const [part, stands] of parts) {
    const from = was?.held.get(part);
    const to = now.held.get(part);
    const inWas = was?.drawn.has(part) ?? false;
    const both = inWas && now.drawn.has(part);
    const strength = both
      ? Number(from !== undefined) + (Number(to !== undefined) - Number(from !== undefined)) * amount
      : Number((inWas ? from : to) !== undefined);
    const opacity = Math.min(1, stands.reduce((sum, one) => sum + one.opacity, 0)) * strength;
    if (opacity <= 0) continue;
    const own = stands.filter((one) => named(one) === part);
    const anchor = strongest(own.length > 0 ? own : stands);
    const identity = anchor.identity.endsWith(BOUND) ? anchor.identity.slice(0, -BOUND.length) : anchor.identity;
    const outline = { kind: "path" as const, key: `h:${anchor.key.slice(2)}`, identity: `h:${identity}`,
      fill: "none", stroke: s.identifierColor, strokeWidth: 1.2 * scale, dash, dataPath: null, opacity };
    if (anchor.kind === "path") {
      outlines.set(anchor, makePrimitive({ ...outline, path: anchor.path, tx: anchor.tx, ty: anchor.ty,
        w: anchor.w, h: anchor.h, radius: anchor.radius }));
      continue;
    }
    // Each glyph's pill, its room blended in glyph units between the turns and
    // following the drawn glyph's axis scales, since the value may still be
    // fitted while its enclosing layout has settled; then the glyphs' pills
    // blended by how strongly each is drawn.
    const first = from ?? to, last = to ?? from;
    if (first == null || last == null) continue;
    const at = both ? amount : 1;
    const total = own.reduce((sum, glyph) => sum + glyph.opacity, 0);
    const [tx, ty, width, height] = own.reduce((pill, glyph) => {
      const [left, top, w, h] = (["left", "top", "width", "height"] as const).map((side) => {
        const horizontal = side === "left" || side === "width";
        const dimension = horizontal ? "glyphWidth" : "glyphHeight";
        const unit = first[side] / first[dimension] * (1 - at) + last[side] / last[dimension] * at;
        return unit * glyph.size * (horizontal ? glyph.textScaleX ?? 1 : 1);
      }) as [number, number, number, number];
      const share = glyph.opacity / total;
      return [pill[0] + (glyph.x + left) * share, pill[1] + (glyph.y + top) * share, pill[2] + w * share, pill[3] + h * share];
    }, [0, 0, 0, 0]);
    outlines.set(anchor, makePrimitive({ ...outline, path: roundedRectPath(width, height, height / 2),
      tx, ty, w: width, h: height, radius: height / 2 }));
  }
  const output: Primitive[] = [];
  for (const primitive of drawn) {
    const outline = outlines.get(primitive);
    if (outline === undefined) output.push(primitive);
    else if (primitive.kind === "text") output.push(outline, primitive);
    else output.push(primitive, outline);
  }
  return output;
}

/** x, y, width and height: where a drawing is, and how big. */
export type ViewBox = readonly [number, number, number, number];

/**
 * The pill a hole is drawn in, for a block `w` wide and `h` high whose top is
 * at `y`, drawn at `scale`: its outline, and the top it is drawn from.
 *
 * As tall as the type and three units of it either side, centred on the
 * block's row, so it reads as a lozenge round the name rather than as a box
 * the height of the row.
 */
export function pill(
  y: number,
  w: number,
  h: number,
  scale: number,
  s: BlockSettings = SITE_SETTINGS,
): { readonly path: string; readonly ty: number; readonly height: number } {
  const height = s.fontSize * scale + 6 * scale;
  return { path: roundedRectPath(w, height, height / 2), ty: y + (h - height) / 2, height };
}

/**
 * The outline a space's name is drawn in, from its box's top left: its node's
 * bowed outline in the graph lane, its ends sized by the height it is given
 * as a node's are by its own, so the two lanes draw one shape.
 * Time: O(1), the outline's fixed count of points.
 */
function spacePath(outline: Silhouette): string {
  const { halfWidth, halfHeight } = outline;
  const points = silhouettePolygon(outline);
  return `M ${points.map(([x, y]) => `${fmt(x + halfWidth)} ${fmt(y + halfHeight)}`).join(" L ")} Z`;
}

/** Everything these boxes cover, with one line of padding round it. */
export function bounds(
  boxes: readonly BlockBox[],
  s: BlockSettings = SITE_SETTINGS,
): ViewBox {
  if (boxes.length === 0) return [0, 0, 1, 1];
  let minimumX = Infinity;
  let minimumY = Infinity;
  let maximumX = -Infinity;
  let maximumY = -Infinity;
  for (const box of boxes) {
    minimumX = Math.min(minimumX, box.x);
    minimumY = Math.min(minimumY, box.y);
    maximumX = Math.max(maximumX, box.x + box.w);
    maximumY = Math.max(maximumY, box.y + box.h);
  }
  const padding = s.unitHeight;
  return [
    minimumX - padding,
    minimumY - padding,
    maximumX - minimumX + 2 * padding,
    maximumY - minimumY + 2 * padding,
  ];
}

/** The smallest box holding both of these. */
export function union(first: ViewBox, second: ViewBox): ViewBox {
  const x = Math.min(first[0], second[0]);
  const y = Math.min(first[1], second[1]);
  return [
    x,
    y,
    Math.max(first[0] + first[2], second[0] + second[2]) - x,
    Math.max(first[1] + first[3], second[1] + second[3]) - y,
  ];
}

/**
 * Primitives as SVG, every text set in the face of its role, and a variable's
 * text classed as a hole's, which is what hit-testing reads.
 */
export function primitiveSvg(primitives: readonly Primitive[], wrap?: (primitive: Primitive, svg: string) => string): string {
  return serializeChildren(primitiveMarkup(primitives, wrap));
}

/**
 * The mark a cross-fade's departing copy carries on its key (`departed`), so
 * it stands beside the arriving primitive of its identity, wherever the mark
 * falls once a layer named after the copy (`:surface`) follows it.
 */
const DEPARTED = ":x";
const DEPARTED_MARK = new RegExp(`${DEPARTED}(?=:|$)`);

/** The old primitive of a pair that crosses over, as it leaves beside the new one. */
function departed(primitive: Primitive): Primitive {
  return { ...primitive, key: `${primitive.key}${DEPARTED}` };
}

/**
 * The key a primitive's element is known by, `data-ink`'s parts: what the
 * element is, never what it holds, since a keyed list's key names an item and
 * an element whose key changes is made anew [source:
 * https://react.dev/learn/rendering-lists#rules-of-keys, "Keys must not
 * change"]. What it is, in order:
 * - its identity, or its key where it has none;
 * - its role in its block, the key with the block's path taken out: `b:` its
 *   surface, `h:` a hole, `o:` and `r:` its outlines, `t:` its glyph, and the
 *   layers named after them, `:surface`, `:glow`, `:lit`, `:source`,
 *   `:firing`;
 * - what no transition blends, its dash and its spelling, a glyph's matte
 *   taking its glyph's (`paintedInk`), which is all `morphable` reads.
 * So a pair that has to cross over is two elements under two keys, and every
 * other pair is one element changing shape, as a view transition's group
 * animates what it can while its old and new images cross-fade inside it
 * [source: https://www.w3.org/TR/css-view-transitions-1/ 1.6, "these groups
 * will transition size and position ... while their visual states
 * cross-fade"], and as react-transition-group's SwitchTransition keys a child
 * by its text [source: https://reactcommunity.org/react-transition-group/switch-transition,
 * `key={state ? "Goodbye, world!" : "Hello, world!"}`]. A departing copy is
 * the element it continues, so its mark is read out of its key.
 * Keyed by its command letters, a block's path became a new element at every
 * settle of a morph, whose outline is drawn in more curves while it runs than
 * once it settles, cutting in at full strength where the old one cut out
 * [measured 2026-10-01T04:13:25+10:00: ai-tmp/ai-probe-block-ink.mjs on
 * 685c1ae, join's [h2,3] and streamops' [h0~r7:c108] at both ends of a step];
 * keyed by its role alone, a departing copy took the mark into its role and cut
 * in where every cross-fade began [measured 2026-10-01T07:37:10+10:00:
 * test/no-flicker.test.ts on 233b5a3, 42 of the fitted carries' 72 cuts].
 */
function inkOf(primitive: Primitive): readonly string[] {
  const key = primitive.key.replace(DEPARTED_MARK, "");
  return ["block", primitive.kind, primitive.identity || key, key.replace(/\[[^\]]*\]/, ""), primitive.dash, primitive.text];
}

/**
 * The same primitives one element each, under the key its ink is known by,
 * `data-ink`'s parts, so a page can keep the elements a drawing did not change.
 */
export function primitiveMarkup(primitives: readonly Primitive[], wrap?: (primitive: Primitive, svg: string) => string): MarkupChild[] {
  const output: (readonly [string, string])[] = [];
  for (const primitive of paintedInk(primitives)) {
    if (primitive.kind === "hit") continue;
    const ink = inkOf(primitive);
    let written: string;
    if (primitive.kind === "path") {
      const data =
        primitive.dataPath !== null && primitive.dataPath !== ""
          ? ` data-path="${escapeAttr(primitive.dataPath)}"`
          : "";
      written =
        `<path class="blk-block" d="${primitive.path}" ` +
          `transform="translate(${fmt(primitive.tx)} ${fmt(primitive.ty)})" ` +
          `fill="${primitive.fill}" stroke="${primitive.stroke}" ` +
          `stroke-width="${primitive.strokeWidth.toFixed(3)}" ` +
          (primitive.dash === "" ? "" : `stroke-dasharray="${primitive.dash}" `) +
          `opacity="${primitive.opacity.toFixed(3)}"${data}${primitive.dataPath === null ? ' pointer-events="none"' : ""} ${inkKey(...ink)}/>`;
    } else {
      written =
        `<text class="${primitive.role === "variable" ? "blk-hole-text" : "blk-glyph"}" ${inkKey(...ink)} ` +
          `x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" ` +
          (primitive.textScaleX === undefined || primitive.textScaleX === 1 ? "" :
            `transform="translate(${fmt(primitive.x)} ${fmt(primitive.y)}) scale(${primitive.textScaleX.toFixed(8)} 1) translate(${fmt(-primitive.x)} ${fmt(-primitive.y)})" `) +
          // Fitted long text can be smaller than .01. Rounding the size can
          // erase it or widen it past its backing; preserve the measured size
          // [tested 2026-09-29T13:06:32+10:00: test/block-fit.test.ts].
          `font-size="${primitive.size}" fill="${primitive.fill}" ` +
          `opacity="${primitive.opacity.toFixed(3)}" text-anchor="middle" ` +
          `dominant-baseline="central" ${faceAttributes(faceOf(primitive.role))}>` +
          `${escapeAttr(primitive.text)}</text>`;
    }
    output.push([JSON.stringify(ink), wrap === undefined ? written : wrap(primitive, written)]);
  }
  return keyed(output);
}

/**
 * A glyph and its inherited surface form one paint layer. Keeping a bare
 * glyph transparent lets an unrelated orange hole colour it during a move.
 * The matte has its glyph's measured room and opacity, so it is invisible against its
 * parent at rest and follows the same similarity transform during a carry.
 * This is source-over compositing with the background included in the source
 * [source 2026-09-29T17:58:00+10:00: https://www.w3.org/TR/2024/CRD-compositing-1-20240321/#simplealphacompositing].
 * A matte is known by its glyph's spelling as its glyph is (`inkOf`), so a
 * glyph spelled anew and the one it replaces keep a matte each, and one
 * without an identity by its own key.
 * Time and space: O(P), P primitives. Layout never measures these paint layers.
 */
export function paintedInk(primitives: readonly Primitive[]): Primitive[] {
  return primitives.flatMap(primitive => {
    if (primitive.kind !== "text" || primitive.backing === undefined) return [primitive];
    const [w, h] = glyphRoom(primitive);
    return [makePrimitive({ kind: "path", key: `${primitive.key}:surface`,
      identity: primitive.identity === "" ? "" : `${primitive.identity}:surface`, text: primitive.text,
      path: roundedRectPath(w, h, 0), tx: primitive.x - w / 2, ty: primitive.y - h / 2,
      w, h, fill: primitive.backing, stroke: "none", opacity: primitive.opacity }), primitive];
  });
}

/** What is drawn round a frame, and the camera it is seen through. */
export interface FrameOptions {
  readonly wrap?: (primitive: Primitive, svg: string) => string;
  readonly underlay?: string;
  readonly overlay?: string;
  readonly furniture?: string;
  readonly camera?: readonly [number, number, number] | null;
}

/**
 * One frame, optionally seen through a camera.
 *
 * `camera` is (scale, panX, panY) and frames the boxes, their containers and the
 * transfer tokens together, because those are the drawing. Anything passed as
 * `furniture` is drawn OUTSIDE it and holds still, the way a status bar does;
 * the answer belt is the only thing that is.
 */
export function frameSvg(
  primitives: readonly Primitive[],
  viewbox: ViewBox,
  width: number,
  height: number,
  background: string,
  options: FrameOptions = {},
): string {
  return serialize(frameMarkup(primitives, viewbox, width, height, background, options));
}

/**
 * The same frame as keyed markup: the svg element holding its background,
 * the camera's group of underlay, primitives and overlay, and its furniture.
 */
export function frameMarkup(
  primitives: readonly Primitive[],
  viewbox: ViewBox,
  width: number,
  height: number,
  background: string,
  options: FrameOptions = {},
): MarkupBranch {
  const [x, y, viewWidth, viewHeight] = viewbox;
  const camera = options.camera ?? null;
  const scene = keyed([["underlay", options.underlay ?? ""], ...primitiveMarkup(primitives, options.wrap), ["overlay", options.overlay ?? ""]]);
  const framed: MarkupChild[] = camera === null ? scene : [["camera", {
    open: `<g transform="translate(${fmt(camera[1])} ${fmt(camera[2])}) scale(${fmt(camera[0])})">`,
    children: scene,
    close: "</g>",
  }]];
  return {
    open: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="${fmt(x)} ${fmt(y)} ${fmt(viewWidth)} ${fmt(viewHeight)}">`,
    children: keyed([
      ["background", `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(viewWidth)}" height="${fmt(viewHeight)}" fill="${background}"/>`],
      ...framed,
      ["furniture", options.furniture ?? ""],
    ]),
    close: "</svg>",
  };
}

/** A whole program drawn as blocks, at its own size. */
export function blockSvg(atoms: readonly Atom[], options: { palette?: string } = {}): string {
  const chosen = settings(options.palette ?? "site");
  const boxes = placeProgram(atoms, chosen);
  const viewbox = bounds(boxes, chosen);
  return frameSvg(
    boxesToPrimitives(boxes, chosen),
    viewbox,
    Math.max(1, roundHalfEven(viewbox[2])),
    Math.max(1, roundHalfEven(viewbox[3])),
    chosen.canvas,
  );
}

function lerp(first: number, second: number, amount: number): number {
  return first + (second - first) * amount;
}

/**
 * The path a block key names, component by component.
 *
 * Components are kept as WRITTEN. The root one names a program slot rather than
 * a position in a list, so it is not a number, and the path is only ever
 * compared and re-joined rather than counted.
 *
 * Known issue: an EMPTY component is dropped, so `[]` reads back as no path at
 * all rather than as one empty component. The two spell the same key and there
 * is nothing to tell them apart. No cell is spelled that way -- a slot is `h<n>`
 * or `s<n>:<its own text>` -- so this is left as it stands rather than made a
 * second spelling the editor's reader would also have to learn.
 */
export function structuralPath(key: string): string[] | null {
  if (key.length < 4 || !"btroh".includes(key[0] as string) || !key.startsWith(":[", 1)) {
    return null;
  }
  const end = key.indexOf("]", 3);
  if (end < 0) return null;
  return key
    .slice(3, end)
    .split(",")
    .filter((part) => part !== "")
    .map((part) => unescapedPart(part));
}

/** Every number in a path string, in the order it is written. */
function numbersIn(path: string): string[] {
  return path.match(PATH_NUMBER) ?? [];
}

/**
 * The box a drawn backing lies within, its control points included, which for
 * a block is its rectangle. Assumes the absolute `M`, `L` and `C` commands
 * `roundedRectPath` and `roundedBackingPath` write, whose numbers pair into
 * points.
 */
export function pathBounds(primitive: Primitive): Bounds {
  const numbers = numbersIn(primitive.path).map(Number);
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let at = 0; at + 1 < numbers.length; at += 2) {
    left = Math.min(left, numbers[at]!); right = Math.max(right, numbers[at]!);
    top = Math.min(top, numbers[at + 1]!); bottom = Math.max(bottom, numbers[at + 1]!);
  }
  return [left + primitive.tx, top + primitive.ty, right + primitive.tx, bottom + primitive.ty];
}

/** The room a glyph is set in, which its matte fills: its measured advance at its size and horizontal scale, one size high. */
function glyphRoom(primitive: Primitive): readonly [number, number] {
  return [textUnits(primitive.text) * ADVANCE * primitive.size * (primitive.textScaleX ?? 1), primitive.size];
}

/** The box a primitive is drawn in: a path's by its points, a glyph's by its room about its centre, a hit area's by its rectangle. */
export function primitiveBounds(primitive: Primitive): Bounds {
  if (primitive.kind === "path") return pathBounds(primitive);
  if (primitive.kind === "hit") return [primitive.x, primitive.y, primitive.x + primitive.w, primitive.y + primitive.h];
  const [w, h] = glyphRoom(primitive);
  return [primitive.x - w / 2, primitive.y - h / 2, primitive.x + w / 2, primitive.y + h / 2];
}

/**
 * Fit all of a carried block uniformly, centred in its destination room.
 * The smaller room ratio gives the largest contained copy, as SVG's
 * xMidYMid meet does [source 2026-09-29T16:42:00+10:00:
 * https://www.w3.org/TR/SVG2/coords.html#PreserveAspectRatioAttribute].
 * The caller supplies positive rooms and absolute M/L/C paths, as `pathBounds`
 * does. The 16:30 uniform-shape ruling replaces independently fitted backings
 * and uniformly fitted glyphs; the slot may remain visible round its value.
 * Time: O(P + C), P primitives and C path coordinates. Space: O(P + C).
 */
export function fitBlockInk(ink: readonly Primitive[], from: Bounds, to: Bounds): Primitive[] {
  const sx = (to[2] - to[0]) / (from[2] - from[0]);
  const sy = (to[3] - to[1]) / (from[3] - from[1]);
  const scale = Math.min(sx, sy);
  const dx = (to[0] + to[2] - (from[0] + from[2]) * scale) / 2;
  const dy = (to[1] + to[3] - (from[1] + from[3]) * scale) / 2;
  return ink.map(primitive => scaledInk(primitive, scale, dx, dy));
}

/**
 * The surface a glyph is read against: the colour it sits on, which a value
 * carried out of its block takes with it and lands on in its slot, so a filled
 * hole opens onto the colour its value keeps rather than onto a black it
 * loses again when the slot settles [reported 2026-09-30 13:54: "why does it
 * turn black in subsitution"]; for a glyph given nothing to sit on, the other
 * colour of its role's pair. Either passes 4.5 to 1, since the colour it sits
 * on is the pair the contrast property holds at rest (test/block-contrast.test.ts).
 */
export function glyphBacking(glyph: Primitive): string {
  if (glyph.backing !== undefined && glyph.backing !== "none") return glyph.backing;
  const style = ROLE_STYLES[glyph.role as NodeRole] ?? ROLE_STYLES.symbol;
  return glyph.fill === style.text ? style.fill : style.text;
}

/** One similarity transform for paths, outlines, glyphs and hit areas. */
export function scaledInk(primitive: Primitive, scale: number, dx: number, dy: number): Primitive {
  return {
      ...primitive,
      x: primitive.x * scale + dx, y: primitive.y * scale + dy,
      tx: primitive.tx * scale + dx, ty: primitive.ty * scale + dy,
      w: primitive.w * scale, h: primitive.h * scale, radius: primitive.radius * scale,
      size: primitive.size * scale,
      strokeWidth: primitive.strokeWidth * scale,
      dash: primitive.dash.replace(PATH_NUMBER, value => String(Number(value) * scale)),
      path: primitive.path.replace(PATH_NUMBER, value => String(Number(value) * scale)),
  };
}

/**
 * Carry one subtree with one scale, changing size geometrically over its flight.
 * The first surviving glyph anchors the similarity transform. Identity pairs
 * still determine opacity and spelling, as in ordinary interpolation.
 * s^t is the fixed-centre zoom in d3-interpolate's zoom.js at 2eeffc0
 * [source 2026-09-29T16:42:00+10:00:
 * https://github.com/d3/d3-interpolate/blob/2eeffc0/src/zoom.js].
 * Time: O(P + C), P primitives, C path coordinates. Space: O(P + C).
 */
export function interpolateCarry(previous: readonly Primitive[], following: readonly Primitive[], amount: number): Primitive[] {
  const old = new Map(previous.map(one => [named(one), one]));
  const next = new Map(following.map(one => [named(one), one]));
  const root = following.find(one => one.kind === "text" && old.has(named(one)));
  if (root === undefined) return interpolate(previous, following, amount);
  const from = old.get(named(root))!;
  const fit = root.size / from.size;
  const scale = fit ** amount;
  const dx = lerp(from.x, root.x, amount) - from.x * scale;
  const dy = lerp(from.y, root.y, amount) - from.y * scale;
  return [...interpolate(previous, following, amount), ...following.filter(one => one.kind === "hit")].map(one => {
    const was = old.get(named(one));
    if (was === undefined) return one;
    // A rest span has only a clipping outline until projection gives its list
    // a backing. That new surface is born with the carried children; its
    // geometry comes from the list, not from the span's invisible outline.
    const added = was.kind === "path" && was.fill === "none" && one.fill !== "none";
    const fresh = added ? next.get(named(one))! : undefined;
    const source = fresh === undefined ? was : scaledInk(fresh, 1 / fit, from.x - root.x / fit, from.y - root.y / fit);
    const fitted = scaledInk(source, scale, dx, dy);
    return { ...one, ...(added ? { opacity: one.opacity * amount } : {}), x: fitted.x, y: fitted.y, tx: fitted.tx, ty: fitted.ty,
      w: fitted.w, h: fitted.h, radius: fitted.radius, size: fitted.size,
      strokeWidth: fitted.strokeWidth, dash: fitted.dash, path: fitted.path,
      ...(was.textScaleX === undefined ? {} : { textScaleX: was.textScaleX }) };
  });
}

/**
 * Blend two outlines.
 *
 * Number by number, in written order, where the two are written with the same
 * commands: two block backings with the same commands describe the same
 * sequence of curves at different sizes, so the numbers correspond one to one.
 * Outlines written with other commands, a backing gaining a row, are split to
 * a common count of curves first (`morphPath`), so every pair a transition
 * pairs changes shape as one element (`inkOf`).
 */
function lerpPath(first: string, second: string, amount: number): string {
  if (commandsOf(first) !== commandsOf(second)) return morphPath(first, second, amount);
  const before = numbersIn(first);
  const after = numbersIn(second);
  let at = 0;
  return second.replace(PATH_NUMBER, () => {
    const blended = fmt(
      lerp(Number(before[at] as string), Number(after[at] as string), amount),
    );
    at += 1;
    return blended;
  });
}

/** A path's commands in the order they are written, its numbers taken out whole first. */
function commandsOf(path: string): string {
  return path.replace(PATH_NUMBER, "").replace(/[^a-z]/gi, "");
}

/**
 * Whether two primitives of one identity flow into each other, or have to
 * cross over: they flow unless one has what no transition blends into the
 * other, its dash or its spelling, which `inkOf` keys an element by.
 */
export function morphable(old: Primitive, fresh: Primitive): boolean {
  return old.kind === fresh.kind && old.dash === fresh.dash && old.text === fresh.text;
}

/**
 * What a transition pairs a primitive ON: who it is, not where it sits.
 *
 * A path is a position, and removing a wrapper renumbers everything under it, so
 * pairing on the key cross-faded a subtree that a rewrite had not touched.
 */
export function named(primitive: Primitive): string {
  return `${primitive.kind}:${primitive.identity === "" ? primitive.key : primitive.identity}`;
}

function faded(primitive: Primitive, opacity: number): Primitive {
  return primitive.kind === "hit" ? primitive : { ...primitive, opacity };
}

/** One primitive on its way to another, including its stroke coverage.
 * The minimal-MeTTa import's next fitted outline has width .092, not 1;
 * taking that width immediately cuts visible paint before its shape moves
 * [measured 2026-09-30T00:18:35+10:00: ai-tmp/ai-pop-boundaries.json].
 */
/** Whether a fill or stroke paints at all. */
const painted = (paint: string): boolean => paint !== "" && paint !== "none";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * A paint a morph passes through, `amount` of the way from `from` to `to`:
 * blended in OKLab where both are colours (`lerpColor`), the one it is going
 * to otherwise, and each end exactly at its end.
 */
function blendPaint(from: string, to: string, amount: number): string {
  if (amount <= 0 && painted(from)) return from;
  if (amount >= 1 || from === to || !HEX_COLOR.test(from) || !HEX_COLOR.test(to)) return to;
  return lerpColor(from, to, amount);
}

function morphed(old: Primitive, fresh: Primitive, amount: number): Primitive {
  if (fresh.kind === "path") {
    // Its paint as well as its shape: taken from where it was going, a
    // variable's orange pill turning into the dark block of the call bound
    // to it changed colour and gained its outline at full in the first
    // instant of the step [measured 2026-10-01T15:41:55+10:00:
    // ai-tmp/ai-probe-step-start.mjs on bfeda17, fitted carry dependent step 6,
    // [h1~m0,2,3,1]]. A stroke only one side has comes or goes by its width, in
    // that side's colour.
    const strokes = painted(old.stroke) === painted(fresh.stroke);
    return {
      ...fresh,
      path: lerpPath(old.path, fresh.path, amount),
      tx: lerp(old.tx, fresh.tx, amount),
      ty: lerp(old.ty, fresh.ty, amount),
      w: lerp(old.w, fresh.w, amount),
      h: lerp(old.h, fresh.h, amount),
      radius: lerp(old.radius, fresh.radius, amount),
      fill: blendPaint(old.fill, fresh.fill, amount),
      stroke: painted(fresh.stroke) ? blendPaint(old.stroke, fresh.stroke, amount) : painted(old.stroke) && amount < 1 ? old.stroke : fresh.stroke,
      strokeWidth: strokes ? lerp(old.strokeWidth, fresh.strokeWidth, amount)
        : lerp(painted(old.stroke) ? old.strokeWidth : 0, painted(fresh.stroke) ? fresh.strokeWidth : 0, amount),
      opacity: lerp(old.opacity, fresh.opacity, amount),
    };
  }
  if (fresh.kind === "text") {
    // Straight into place. A glyph in a nested box reads best moving directly to
    // its slot; an arc bows a short horizontal move sideways and looks like a hop
    // rather than settling in.
    return {
      ...fresh,
      x: lerp(old.x, fresh.x, amount),
      y: lerp(old.y, fresh.y, amount),
      size: lerp(old.size, fresh.size, amount),
      fill: blendPaint(old.fill, fresh.fill, amount),
      ...(old.backing !== undefined && fresh.backing !== undefined && old.fill === fresh.fill
        ? { backing: lerpColor(old.backing, fresh.backing, amount) } : {}),
      ...(old.textScaleX === undefined && fresh.textScaleX === undefined ? {} : {
        textScaleX: lerp(old.size * (old.textScaleX ?? 1), fresh.size * (fresh.textScaleX ?? 1), amount) /
          lerp(old.size, fresh.size, amount),
      }),
      opacity: lerp(old.opacity, fresh.opacity, amount),
    };
  }
  return fresh;
}

/**
 * The frame between two block drawings, at an already-eased `amount`.
 *
 * Four rules, and no more, ported from the renderer this view comes from.
 * Primitives are paired by identity alone.
 *
 * A primitive in both frames MORPHS: its backing blends coordinate by
 * coordinate, split to a common count of curves where its outline gains or
 * loses some, and its glyph slides straight to its new slot. A glyph in both
 * frames spelled anew, as a renamed variable is, TRAVELS with its block while
 * its spelling cross-fades. A primitive in only one frame fades, in over
 * `amount` or out over what is left of it. A pair that cannot flow into each
 * other, a path dashed anew, CROSSES OVER: the new one fades in while the old
 * one fades out over the same span, under a key of its own (`departed`).
 * `departure` supplies the remaining strength of removed ink. A shorter
 * reflow can use complementary strength while ordinary transitions retain
 * the early departure clock. Fade weights multiply the endpoint strength;
 * already hidden hole ink stays hidden [tested 2026-09-29T12:12:22+10:00:
 * test/block-fit.test.ts, endpoint opacity property].
 *
 * The renderer also glided a glyph whose key changed to wherever the one glyph
 * spelled like it arrived. Matching by spelling paired a call's `if`, `0` and
 * `f4` with equations the engine specialised beside it, and a nested call's
 * answer `1` with the argument of the next call, and flew a head as bare text
 * while its block cross-faded. What the run carries keeps its identity,
 * `stepCarries`, and what it does not is not paired by a guess [measured
 * 2026-09-27T06:36:58+10:00: ai-tmp/ai-probe-glides.mjs, the seven such glides
 * left in the 24 runs once cross-cell carries were recorded: three onto the
 * engine's specialised equations, three from a nested call's answer into the
 * next call's argument, and collapse's `4` across a nested evaluation the walk
 * draws as one jump].
 */
export function interpolate(
  previous: readonly Primitive[],
  following: readonly Primitive[],
  amount: number,
  departure = leaving(amount),
): Primitive[] {
  const previousByKey = new Map<string, Primitive>();
  for (const primitive of previous) previousByKey.set(named(primitive), primitive);
  const followingKeys = new Set(following.map((primitive) => named(primitive)));

  const output: Primitive[] = [];
  /** Which of them are on their way out, which decides what covers what. */
  const going = new Set<Primitive>();
  const leave = (primitive: Primitive): void => {
    going.add(primitive);
    output.push(primitive);
  };
  // A path's components are its cell and then its path inside that cell, so the
  // number of them is the nesting depth and one, and comparing counts compares
  // nesting.
  const nesting = (primitive: Primitive): number => (primitive.at ?? []).length;
  /** How deep a block moving between two places is painted: the deeper of the two. */
  const travelling = new Map<Primitive, number>();
  for (const fresh of following) {
    if (fresh.kind === "hit") continue;
    const old = previousByKey.get(named(fresh));
    if (old === undefined) {
      output.push(faded(fresh, fresh.opacity * amount));
    } else if (morphable(old, fresh)) {
      const drawn = morphed(old, fresh, amount);
      travelling.set(drawn, Math.max(nesting(old), nesting(fresh)));
      output.push(drawn);
    } else if (old.kind === "text" && fresh.kind === "text") {
      // The same glyph spelled anew, as a variable renamed on its way into a
      // space is: it goes where its block goes, the old spelling fading out
      // and the new one in, where it stood it went on without its block.
      // Complementary weights keep the carried text present throughout:
      // lib_random renames $_0 to $_2 here; the ordinary departure clock
      // erased the old spelling by .45 while the new one was only .45 strong
      // [source 2026-09-29T00:57:27+10:00:
      // ai-tmp/ai-bag-evidence/ai-random-continuity.json].
      const at = morphed(old, fresh, amount);
      const depth = Math.max(nesting(old), nesting(fresh));
      const arriving = faded(at, fresh.opacity * amount);
      const departing = faded({ ...departed(old), x: at.x, y: at.y, size: at.size,
        ...(at.textScaleX === undefined ? {} : { textScaleX: at.textScaleX }) }, old.opacity * (1 - amount));
      travelling.set(arriving, depth);
      travelling.set(departing, depth);
      output.push(arriving);
      leave(departing);
    } else {
      output.push(faded(fresh, fresh.opacity * amount));
      leave(faded(departed(old), old.opacity * departure));
    }
  }
  for (const old of previous) {
    if (old.kind === "hit") continue;
    if (!followingKeys.has(named(old))) leave(faded(old, old.opacity * departure));
  }
  // A drawing is a stack of NESTED boxes, and the deeper a box is the later it
  // is painted, because a container's fill covers everything inside it. A block
  // that is leaving was appended after all of them, so a container being
  // removed was painted over the body that had arrived inside it: on the first
  // drawing of the step it is still at 0.99 and hides it completely [reported
  // 2026-09-06, `!(fact 3)` drawing 34, the 251x131 equation block over the
  // body at 221,296].
  //
  // By DEPTH rather than by whether a block is going. Putting every departing
  // block first instead would bury a leaving CHILD under its own parent's fill,
  // and it would vanish rather than fade.
  //
  // A block moving between two places is painted as deep as the deeper of
  // them, so it passes over the containers it is leaving and the ones it is
  // entering alike. Painted at its new depth alone, the `$x` and `3` a `let*`
  // hands up to its `let` ran UNDER the list of pairs they were leaving and
  // vanished for most of the step [reported 2026-09-27]. A settled drawing is
  // unchanged by this: there, nothing overlaps but a box and what it holds, and
  // what it holds is deeper on both sides.
  const cells = new Map<string | undefined, number>();
  for (const primitive of [...following, ...previous]) {
    const cell = primitive.at?.[0];
    if (!cells.has(cell)) cells.set(cell, cells.size);
  }
  // At the same depth, what is LEAVING goes underneath what is staying, so a
  // container being removed does not paint over the body that replaced it.
  // Deeper still wins over both, because a box's fill covers whatever is
  // inside it and a leaving child must not be buried by its own parent.
  //
  // A block, the primitives sharing an identity, leaves or stays whole, and
  // paints its surfaces under its glyphs: a glyph is read against its own
  // block. A hole's name, which the landed state does not draw, is leaving
  // while its pill stays, and sorted under its own pill it vanished at full
  // strength on the first drawing of its step [measured
  // 2026-09-30T23:02:25+10:00: ai-tmp/ai-probe-pill.mjs, factorial's block
  // drawings 262 to 285]. Written as an exception between two primitives the
  // order was intransitive, and the sort put let-star's departing `$rest`
  // under its own block's new backing [measured 2026-09-30T23:41:49+10:00:
  // ai-tmp/ai-probe-interp.mjs, drawing 304]; ranked by each primitive alone
  // it left a pill that leaves after its name over it [measured
  // 2026-09-30T23:47:24+10:00: factorial drawing 29]. So each primitive
  // gets one key, which is a total order by construction: its cell, its
  // depth, whether its block stays, where its block first stands, its
  // surfaces before its glyphs, then its place in the output.
  // Time: O(P log P) comparisons of six-number keys, P primitives.
  const blocks = new Map<string, { readonly first: number; stays: boolean }>();
  output.forEach((primitive, index) => {
    if (primitive.identity === "") return;
    const block = blocks.get(primitive.identity);
    if (block === undefined) blocks.set(primitive.identity, { first: index, stays: !going.has(primitive) });
    else if (!going.has(primitive)) block.stays = true;
  });
  const keyed = output.map((primitive, index) => {
    const block = blocks.get(primitive.identity);
    return [primitive, [
      // Separate cells are independent surfaces. Interleaving their depths
      // paints one fork's holes between another fork's backing and glyphs.
      cells.get(primitive.at?.[0])!,
      travelling.get(primitive) ?? nesting(primitive),
      Number(block === undefined ? !going.has(primitive) : block.stays),
      block?.first ?? index,
      Number(primitive.kind === "text"),
      index,
    ]] as const;
  });
  return keyed
    .sort(([, left], [, right]) => {
      for (let at = 0; at < left.length; at++) if (left[at] !== right[at]) return left[at]! - right[at]!;
      return 0;
    })
    .map(([primitive]) => primitive);
}
