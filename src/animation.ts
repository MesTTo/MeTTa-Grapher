/**
 * Purpose: draw a run's blocks as an animation -- lay every form out once, fit a
 *   camera to what each turn holds and one to every turn at once, and answer
 *   the SVG of every frame between the settled ones together with how long
 *   each is shown. `blockPlan` does the
 *   per-run work, `blockDrawing` answers one frame of it, and `blockAnimation`
 *   is the two together for a lane that wants every frame at once.
 * Assumes: the frames are a whole run in order, each naming its heads through
 *   `slots` (or being numbered `h<n>` when it names none), and each frame's
 *   `slots` is exactly as long as its `frontier` [tested
 *   2026-09-27T11:19:08+10:00: test/program.test.ts "each frame names one slot
 *   per head and focuses inside its own calls", over every frame the program
 *   walk makes; src/regions.ts numbers the `h<n>`].
 * Guarantees: the placement is the one `blockStage` decides, which is the same
 *   one the hosted player is given, so the two renderers cannot draw the same
 *   space or the same hyperpose differently. Nothing here writes into what it
 *   was given: every belt, primitive and placement it changes is rebuilt, and
 *   that covers the plan too, so `blockDrawing` is a pure function of the plan
 *   and the index. A caller may ask for drawings in any order and as often as it
 *   likes and get the same string every time, and the drawing at index `n` is
 *   the frame `blockAnimation` puts at `n`. The render callbacks expose the
 *   final visible primitives used to attach root controls to their glyphs.
 *   [tested: test/animation.test.ts, tools/workspace-transitions.mjs; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
 *   Between two turns every box is fitted to the blocks drawn in it, as the
 *   graph lane's are, so a block drawn whole is inside its box and every box
 *   holding that one at every drawing, and a settled drawing's boxes are the
 *   staged ones [tested 2026-09-27T07:09:33+10:00: test/space-boxes.test.ts
 *   "in the block lane", every drawing of the 8 catalog examples, the 16
 *   recorded programs and a compound value bound twice].
 * Fails when: a frame names a different number of heads from the terms it holds,
 *   or a match names a head the frame does not have. Both mean the frames and
 *   what they mean have come apart, and drawing them anyway puts a form in
 *   another form's box. An empty run is refused too: an animation opens on a
 *   settled frame, so there has to be one. So is a drawing the plan has not got,
 *   rather than the nearest one it has [tested 2026-09-27T11:19:08+10:00:
 *   test/animation.test.ts "a frame naming a different number of heads from
 *   its terms is refused", "a match naming a head the frame has not got is
 *   refused", "a run with no frames at all is refused" and "a drawing the plan
 *   has not got is refused"].
 * Decides: the image is `width` scaled by how far the stage had to be magnified,
 *   and both axes come down by the square root of any overshoot of the hundred
 *   million pixel budget over every frame the plan draws, rather than the
 *   render being refused, so what `blockAnimation` answers is a file within the
 *   budget whatever pacing it is given. A plan keeps no
 *   drawing that has been made from it: holding every drawing is the cost the
 *   split exists to avoid, and which few to keep is the caller's to decide.
 * [tested 2026-09-27T05:32:24+10:00: test/animation.test.ts "every drawing of a
 *   plan is the frame the whole animation drew", through both doors for every
 *   drawing of every program the record draws, and "a drawing is the same
 *   asked for out of order, and asked for twice", which draws `!(fact 3)`
 *   backwards, twice over, and in 200 orders `fast-check` picks]
 * [measured 2026-09-27T07:04:38+10:00: the record draws 1,960 drawings of twelve
 *   programs; `blockPlan` takes 40.1 ms and one `blockDrawing` 0.63 ms for
 *   `!(fact 3)`, which is 32 turns drawn as 360 drawings of 661x419, where the
 *   whole animation takes 283 ms, each the fastest of five rounds' medians at a
 *   load average between 13.3 and 14, against 38.9, 0.56 and 266 ms with every
 *   box blended rather than fitted, on b1093c1 just before; the plan retains
 *   1.1 to 1.3 MB over three runs (2.4 MB on b1093c1, a drop not yet
 *   explained) where the
 *   animation retains 14 MB, and the plan grows by 47.7 characters of JSON per
 *   drawing where a drawing is 20,133 characters of SVG; 1,224 of the 1,960
 *   drawings are framed differently at a camera release of 1.5 than at the
 *   shipped 1.06, and none changes at packing effort 0, because this lane has
 *   no packer to search; command=`node --expose-gc
 *   ai-tmp/comments-proof/ai-comments-animation.mjs <checkout>`;
 *   program=test/fixtures/programs/a-recursive-call.metta]
 * `tokenWidth` measures a travelling value in the cells its block counts, and
 *   `an-astral-symbol-bound-into-an-equation` in `test/fixtures/programs/`
 *   draws one whose glyphs are astral [tested 2026-09-27T11:19:08+10:00: test/animation.test.ts
 *   "a travelling value is measured in the cells its block is"].
 */

import type { Atom } from "tsmetta";
import type { ActivationGlow } from "./activation.js";
import {
  FONT,
  SITE_SETTINGS,
  boxMarks,
  boxesToPrimitives,
  interpolate as interpolateBlocks,
  frameSvg as blockFrameSvg,
  pathBounds,
  stageProgram,
  structuralPath,
  union,
  type BlockBox,
  type Carried,
  type Primitive,
  type Rewrite,
  type Rewrites,
  type Staging,
  type Turn,
  type ViewBox,
} from "./blocks.js";
import { canonicalAtom } from "./canonical.js";
import { lerpColor } from "./color.js";
import {
  CAMERA_RELEASE,
  MAX_ZOOM,
  REGION_LABEL,
  REGION_PAD,
  STAGE_WIDTH,
  released,
  type Bounds,
  type RegionBox,
} from "./field.js";
import { roundHalfEven } from "./rounding.js";
import { transitionSamples, type Pace, type TransitionSample } from "./gif.js";
import {
  fitRegions,
  interpolateRegions,
  interpolateTray,
  regionsSvg,
  traySvg,
  type BoxPadding,
  type Camera,
  type Region,
} from "./frames.js";
import { textUnits } from "./layout.js";
import { quoted } from "./engine.js";
import type { ProgressCurve, SettleCurve } from "./motion.js";
import type { ReductionFrame } from "./reduce-model.js";
import { bindingGroups, firings, programRegions, stepCarries } from "./regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "./settings.js";
import {
  geometryRecords,
  interpolateSubstitutions,
  outgoingSubstitutionTargets,
  substitutionOverlaySvg,
  type DrawnNode,
  type RouteRecord,
  type SubstitutionMotion,
  type SubstitutionPlacement,
} from "./substitution.js";
import { TRAY_MARGIN, TRAY_PADDING, trayView, type Tray } from "./tray.js";
import { beneath, blockBindingDrawing } from "./binding-drawing.js";

/** The colour a block, a hole and a travelling value are all lit up in. */
const HIGHLIGHT = "#f2cc60";

/**
 * The most pixels one animation may decode to.
 *
 * It is about MEMORY rather than about file size: every frame is decoded to
 * RGB before the GIF is assembled, so it is the total across the whole
 * animation that has to come down.
 */
export const MAX_TOTAL_PIXELS = 100_000_000;

/** One match, what it bound, and the two cells the values move between. */

/** The room one turn asks the camera for. */
export interface BlockView {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where one form was put, named by its cell. */
export interface BlockSpot {
  readonly cell: string;
  readonly x: number;
  readonly y: number;
}

/** One turn, in the shape a renderer can draw without laying anything out. */
export interface BlockRecord {
  readonly stage: { readonly width: number; readonly height: number };
  readonly view: BlockView;
  readonly scale: number;
  /** In FRONTIER order, so a renderer holding the frame's terms can pair them
   *  off by position without knowing the staging order. */
  readonly spots: readonly BlockSpot[];
  readonly regions: readonly RegionBox[];
  /** Which block is which across a rewrite: only the ones that MOVED. */
  readonly identities: Record<string, string>;
  /** The slots keeping the container the term in them had. */
  readonly contained: readonly string[];
}

/** A whole run's blocks, and what each turn asks a renderer to draw. */
export interface BlockStaging {
  readonly staged: Staging;
  readonly records: readonly BlockRecord[];
  /** The one view that frames every turn at once, which `Camera` "run" draws through. */
  readonly whole: BlockView;
  /** Which box each turn's cells are drawn in. */
  readonly places: readonly ReadonlyMap<string, string>[];
  /** The box holding each box. */
  readonly parents: Readonly<Record<string, string>>;
}

/** How a run's blocks are laid out. */
export interface BlockStageOptions {
  readonly minScale?: number | null;
  readonly maxGrowth?: number | null;
  readonly cameraRelease?: number;
}

/**
 * Lay a run's blocks out, and say it in the shape a renderer can draw.
 *
 * The browser used to decide this itself, and deciding it twice is what let the
 * two renderers disagree: one named a block by the program slot it came from
 * while the other named it by its POSITION in the frontier, so a stored atom
 * joining the program renumbered every block below it and the browser
 * cross-faded forms that nothing had touched. The browser also had no idea a
 * space or a hyperpose was a box at all.
 *
 * So the placement is computed once, here, and travels with the trace. What is
 * left in the browser is drawing one block from one atom, which is a pure
 * function of that atom.
 */
export function blockStage(
  frames: readonly ReductionFrame[],
  options: BlockStageOptions = {},
): BlockStaging {
  const { regions: tree, places, cells: named } = programRegions(frames);
  const parents: Record<string, string> = {};
  for (const root of tree) {
    for (const region of root.walk()) for (const child of region.children) parents[child.key] = region.key;
  }
  const turns: Turn[] = frames.map((frame, index) => {
    const cells = named[index] as readonly string[];
    if (cells.length !== frame.frontier.length) {
      throw new RangeError(
        `frame ${index} names ${cells.length} heads and holds ` +
          `${frame.frontier.length} terms`,
      );
    }
    // Each form with the engine's own variable numbering taken off, as the
    // graph lane draws it: a program's frame reads `(let $_ ...)` as `$_14`
    // where the call's own frames read `$_0`, and the step between them
    // relabelled a hole nothing had touched [reported 2026-09-27, the runtime
    // example].
    return cells.map((cell, at) => [cell, canonicalAtom(frame.frontier[at] as Atom)] as const) as Turn;
  });
  // What each turn DID to the one before it, as block positions: the block at
  // the rewritten place now, and the block whose place it took. Read off the
  // run's own `redexes` rather than left to the alignment, which cannot pair a
  // three-child expression with the leaf that replaced it.
  const rewrites: Rewrites[] = frames.map((frame, index) => {
    const cells = named[index] as readonly string[];
    const offset = frame.focus === null ? 0 : frame.focus[0];
    const pairs: Rewrite[] = [];
    for (const [head, at, promoted] of frame.redexes) {
      const cell = cells[offset + head];
      if (cell === undefined) continue;
      pairs.push({ at: [cell, ...at], from: [cell, ...(promoted ?? at)] });
    }
    return pairs;
  });
  // What each turn CARRIED from the one before it: a body promoted out of the
  // form it stood in, every subterm a rewrite moved (`moves`), and a rule
  // body replacing the call it matched, which crosses from the rule's cell
  // into the call's. Each is the block where the subterm stands now and the
  // block where it stood.
  const carries: Carried[][] = frames.map((frame, index) =>
    stepCarries(frames[index - 1], frame).map(([fromCell, from, toCell, to, whole]): Carried => ({ at: [toCell, ...to], from: [fromCell, ...from], whole })));
  const minScale = options.minScale ?? null;
  const maxGrowth = options.maxGrowth ?? null;
  const staged = stageProgram(
    turns,
    places,
    tree,
    {
      ...(minScale === null ? {} : { minScale }),
      ...(maxGrowth === null ? {} : { maxGrowth }),
    },
    rewrites,
    carries,
  );

  // What each turn HOLDS, which is what the camera frames. The staging lays the
  // whole run out once so a form keeps its place, and most turns use only part
  // of it; framing the stage instead drew every turn at the size the busiest one
  // needed. A turn holding nothing at all keeps the whole stage, because there
  // is nothing to frame more tightly than that.
  const held: ViewBox[] = staged.frames.map((placed) => {
    let span: ViewBox = staged.stage;
    let first = true;
    for (const record of placed.regions) {
      const edges: ViewBox = [
        record.x - 1,
        record.y - 1,
        record.width + 2,
        record.height + 2,
      ];
      span = first ? edges : union(span, edges);
      first = false;
    }
    for (const box of placed.boxes) {
      const edges: ViewBox = [box.x, box.y, box.w, box.h];
      span = first ? edges : union(span, edges);
      first = false;
    }
    return span;
  });
  // One aspect for the whole run, because the picture is one canvas; only how
  // much of the stage it shows may change.
  const aspect = staged.stage[2] / Math.max(1e-6, staged.stage[3]);
  const fitting = (span: ViewBox): number =>
    Math.min(MAX_ZOOM, staged.stage[2] / Math.max(1e-6, Math.max(span[2], span[3] * aspect)));
  const framing = (span: ViewBox, fit: number): BlockView => {
    const width = staged.stage[2] / Math.max(1e-6, fit);
    const height = width / Math.max(1e-6, aspect);
    return { x: span[0] + span[2] / 2 - width / 2, y: span[1] + span[3] / 2 - height / 2, width, height };
  };
  const fits = held.map(fitting);
  const eased = released(fits, options.cameraRelease ?? CAMERA_RELEASE);
  const views: BlockView[] = held.map((span, index) => framing(span, eased[index] as number));
  // Every turn's span at once, framed as one turn's is: the view a reader who
  // owns the camera sees the whole run through, which never has to move.
  const all = held.reduce((whole, span) => union(whole, span), held[0] ?? staged.stage);
  const whole = framing(all, fitting(all));

  const records: BlockRecord[] = staged.frames.map((placed, index) => {
    const cells = named[index] as readonly string[];
    if (placed.cells.length !== placed.boxes.length) {
      throw new RangeError(
        `turn ${index} laid out ${placed.cells.length} cells as ` +
          `${placed.boxes.length} blocks`,
      );
    }
    const byCell = new Map<string, BlockBox>();
    placed.cells.forEach((cell, at) => byCell.set(cell, placed.boxes[at] as BlockBox));
    const [identities, contained] = boxMarks(placed.boxes);
    return {
      stage: { width: staged.stage[2], height: staged.stage[3] },
      view: views[index] as BlockView,
      scale: staged.scale,
      spots: cells.map((cell) => {
        const box = byCell.get(cell);
        if (box === undefined) {
          throw new RangeError(`turn ${index} shows '${cell}', which was not laid out`);
        }
        return { cell, x: box.x, y: box.y };
      }),
      regions: placed.regions.map((record) => ({ ...record })),
      // What the browser cannot work out from one turn's terms: which block is
      // which across a rewrite, and which slots keep the container the term in
      // them had.
      identities: Object.fromEntries(identities),
      contained,
    };
  });
  return { staged, records, whole, places, parents };
}

/** The fields a pacing may be given; the rest take the shipped policy. */
export interface PacingFields {
  /** The NOMINAL stage width in pixels. A drawing magnified to keep its blocks
   *  readable is rendered larger than this. */
  readonly width: number;
  /** How each step is drawn, one pace per transition, from `stepPaces`. */
  readonly paces: readonly Pace[];
  readonly holdMs: number;
  readonly motion: SubstitutionMotion;
  readonly activation: ActivationGlow;
  /** How the transition is timed, and how a form TRAVELS inside it, which is
   *  allowed to overshoot where `progressCurve` is not. */
  readonly progressCurve: ProgressCurve;
  readonly settleCurve: SettleCurve;
  /** How much the camera may zoom back IN from one turn to the next. */
  readonly cameraRelease?: number;
  readonly minScale?: number | null;
  readonly maxGrowth?: number | null;
  /** How much a form that is not the call being reduced drifts once a
   *  neighbour arrives or leaves. */
  readonly drift?: number;
  /** How long the packer may search, in deterministic time. */
  readonly packEffort?: number;
}

/**
 * Everything a GIF lane needs beyond the frames themselves.
 *
 * One record rather than eleven parameters written out at three definitions and
 * three call sites: adding a policy field meant editing six places, and the
 * three signatures were identical enough that a clone detector read them as one.
 * A lane that does not use a field ignores it, which is cheaper than three
 * signatures that drift.
 */
export interface Pacing {
  readonly width: number;
  readonly paces: readonly Pace[];
  readonly holdMs: number;
  readonly motion: SubstitutionMotion;
  readonly activation: ActivationGlow;
  readonly progressCurve: ProgressCurve;
  readonly settleCurve: SettleCurve;
  readonly cameraRelease: number;
  readonly minScale: number | null;
  readonly maxGrowth: number | null;
  readonly drift: number;
  readonly packEffort: number;
}

/** A pacing with everything unsaid at the shipped policy. */
export function pacing(fields: PacingFields): Pacing {
  return {
    width: fields.width,
    paces: fields.paces,
    holdMs: fields.holdMs,
    motion: fields.motion,
    activation: fields.activation,
    progressCurve: fields.progressCurve,
    settleCurve: fields.settleCurve,
    cameraRelease: fields.cameraRelease ?? CAMERA_RELEASE,
    minScale: fields.minScale ?? null,
    maxGrowth: fields.maxGrowth ?? null,
    drift: fields.drift ?? DEFAULT_GRAPHER_SETTINGS.drift,
    packEffort: fields.packEffort ?? DEFAULT_GRAPHER_SETTINGS.packEffort,
  };
}

/** A whole number from 1 to `maximum`, or a refusal naming it. */
export function positiveInteger(name: string, value: unknown, maximum: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(
      `${name} must be an integer from 1 to ${maximum}, got ${quoted(value)}`,
    );
  }
  return value;
}

/** A duration a renderer can hold a frame for, in milliseconds. */
export function milliseconds(
  name: string,
  value: unknown,
  options: { readonly positive?: boolean } = {},
): number {
  const lower = options.positive === true ? 1 : 0;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < lower ||
    value > 60_000
  ) {
    throw new RangeError(
      `${name} must be a finite number from ${lower} to 60000, got ${quoted(value)}`,
    );
  }
  return value;
}

/** How much larger than its nominal width an image is asked to be. */
export function renderScale(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(
      `scale must be a finite number greater than 0, got ${quoted(value)}`,
    );
  }
  return value;
}

/**
 * The largest image of `count` frames that fits the pixel budget.
 *
 * A drawing too large for the budget is drawn smaller rather than refused,
 * which is what a rasteriser does with one; losing the picture entirely is not
 * an improvement on losing some of its pixels.
 *
 * Both axes shrink by the square root of the overshoot, so the aspect holds.
 */
export function withinPixelBudget(
  width: number,
  height: number,
  count: number,
): readonly [number, number] {
  const total = Math.max(1, width) * Math.max(1, height) * Math.max(1, count);
  if (total <= MAX_TOTAL_PIXELS) return [width, height];
  const shrink = Math.sqrt(MAX_TOTAL_PIXELS / total);
  return [
    Math.max(1, Math.trunc(width * shrink)),
    Math.max(1, Math.trunc(height * shrink)),
  ];
}

/** The frames a lane drew, how long each is shown, and the size of each. */
export interface BlockAnimation {
  readonly frames: string[];
  /** Milliseconds, one per frame. */
  readonly durations: number[];
  readonly width: number;
  readonly height: number;
}

/**
 * How wide the pill a value travels in is drawn.
 *
 * Measured at the design size and scaled as a whole, the way a token's own pill
 * is, so a binding travelling into a block drawn at a third of its design size
 * arrives the size of the hole it lands in.
 *
 * Counted in the cells a block's own width formula counts, so a value takes as
 * much room in its pill as in the block it leaves or lands in.
 */
export function tokenWidth(text: string, scale: number): number {
  return scale * Math.max(26, textUnits(text) * SITE_SETTINGS.unitWidth + 10);
}

/**
 * Every component of a block key that names a position in a term.
 *
 * ASCII digits only: a block path is built by the layout out of list indices
 * and one cell name, so only ASCII digits ever appear past the root.
 */
function atomPath(parts: readonly string[]): number[] {
  const at: number[] = [];
  for (const part of parts) {
    if (/^[0-9]+$/.test(part)) at.push(Number(part));
  }
  return at;
}

/**
 * The colour a value LANDS on, which is the fill of the block it is filling a
 * hole in, taken from the turn it lands on rather than the one it leaves.
 *
 * The backing fills are gathered once per turn rather than once per hole: the
 * table depends only on the turn's primitives, and rebuilding it per hole made
 * the pass quadratic in a frame's blocks.
 */
function destinationFill(
  targetKey: string,
  backings: ReadonlyMap<string, string>,
): string {
  if (!targetKey.startsWith("t:[") || !targetKey.endsWith("]")) {
    return SITE_SETTINGS.backgroundBlockColor;
  }
  const body = targetKey.slice(3, -1);
  // Components are kept as written. The root one names a program slot rather
  // than a position, so it is not a number.
  const path = body === "" ? [] : body.split(",");
  for (let length = path.length - 1; length >= 0; length -= 1) {
    const fill = backings.get(`b:[${path.slice(0, length).join(",")}]`);
    if (fill !== undefined) return fill;
  }
  return SITE_SETTINGS.backgroundBlockColor;
}

/**
 * Everything a run's drawings are made from, computed once.
 *
 * A run is hundreds of drawings and a workspace shows one of them at a time:
 * `!(fact 3)` alone is 342 drawings and 6.1 million characters of SVG, which
 * retain 12.2 MB. So the per-run work -- the layout, the camera each turn asks
 * for, the answer belt, the values travelling between blocks, and the size the
 * image comes out at -- is done once here, and `blockDrawing` answers one
 * drawing from it.
 *
 * There is deliberately no store of drawings that have been made, the way the
 * graph lane's `Run` keeps one: holding every drawing is the cost this exists
 * to avoid, and a caller that wants the last few kept can keep them itself.
 */
export interface BlockPlan {
  /** How many drawings there are in all. */
  readonly count: number;
  /** How long each is held, in milliseconds. */
  readonly durations: readonly number[];
  readonly width: number;
  readonly height: number;
  /**
   * Which transition each drawing AFTER the opening one is inside, and how far
   * through it: `samples[n - 1]` belongs to drawing `n`. Held rather than
   * worked out again from the index, so the addressing and `transitionSamples`
   * cannot come apart on a rounding.
   */
  readonly samples: readonly TransitionSample[];
  readonly motion: SubstitutionMotion;
  readonly progressCurve: ProgressCurve;
  readonly settleCurve: SettleCurve;
  /** The root SVG's own box: everything is drawn inside it. */
  readonly canvas: ViewBox;
  /** The stage the camera maps a turn's view onto. */
  readonly stageWidth: number;
  /** One turn's blocks, in the shape a transition interpolates. */
  readonly primitives: readonly (readonly Primitive[])[];
  /** The space and hyperpose outlines each turn draws under its blocks. */
  readonly regions: readonly (readonly RegionBox[])[];
  /** Each turn's answer belt, or null on a run that collects nothing. */
  readonly belts: readonly (Tray | null)[];
  /** The room each turn asks the camera for. */
  readonly views: readonly ViewBox[];
  /** The room every turn asks for at once, which `Camera` "run" frames every drawing with. */
  readonly whole: ViewBox;
  /** Which box each turn's cells are drawn in, as the turn is laid out. */
  readonly places: readonly ReadonlyMap<string, string>[];
  /** The box holding each box. */
  readonly parents: Readonly<Record<string, string>>;
  /**
   * How far each turn's staged box stands from what it holds on each side:
   * left, top, right and bottom.
   */
  readonly margins: readonly ReadonlyMap<string, Bounds>[];
  /**
   * The values travelling on each turn. A value is drawn twice: once on the
   * turn it is READ, where the block it leaves brightens, and once on the turn
   * it ARRIVES, where it travels.
   */
  readonly routed: readonly (readonly RouteRecord[])[];
}

/**
 * The plan a run is drawn from, which is the work `blockAnimation` does once.
 *
 * The stage is one canvas and the belt sits below it and holds still; what
 * changes between turns is how much of the drawing is shown, which is the
 * camera each turn asks for. The belt is drawn OUTSIDE that camera, the way a
 * status bar is, so it neither pans nor scales with the program above it.
 */
export function blockPlan(
  semanticFrames: readonly ReductionFrame[],
  paced: Pacing,
): BlockPlan {
  const { paces, holdMs, motion, progressCurve, settleCurve } = paced;
  if (semanticFrames.length === 0) {
    // An animation opens on a settled frame, so there has to be one, and a run
    // without one is refused here by name rather than failing further in on a
    // frame that is not there.
    throw new RangeError("an animation needs at least one frame to open on");
  }
  if (paces.length !== semanticFrames.length - 1) {
    throw new RangeError(`${semanticFrames.length - 1} transitions were given ${paces.length} paces`);
  }
  // The SAME placement the hosted player is given. `blockStage` reserves every
  // form's room over the whole run, so a form nothing touched neither moves nor
  // is redrawn, and it says which box each form is in so the two lanes cannot
  // draw the same space or the same hyperpose differently.
  const { staged, records, whole, places, parents } = blockStage(semanticFrames, {
    minScale: paced.minScale,
    maxGrowth: paced.maxGrowth,
    cameraRelease: paced.cameraRelease,
  });
  const boxes = staged.frames.map((frame) => frame.boxes);
  const primitives = staged.frames.map((frame) =>
    boxesToPrimitives(frame.boxes, SITE_SETTINGS),
  );
  // Which turns are drawn in the layout of the turn after them: a turn whose
  // values are travelling into holes is laid out as the bound turn is, so the
  // holes already have the room their values need when they land, and its
  // boxes and camera are that turn's too, or the widened holes ran out of
  // their space's box and off the edge of the view.
  const reserved = new Set<number>();
  for (let index = 0; index + 1 < primitives.length; index++) {
    const groups = bindingGroups(semanticFrames[index]!);
    if (groups.length === 0 || semanticFrames[index + 1]!.kind !== "bind") continue;
    reserved.add(index);
    const future = primitives[index + 1]!;
    const byKey = new Map(future.map(p => [p.key, p]));
    const holes = groups.flatMap(group => group.holes.map(hole => [group.into, ...hole.path]));
    const current = primitives[index]!;
    primitives[index] = current.map(p => {
      const path = structuralPath(p.key) ?? [];
      const hole = holes.find(hole => beneath(path, hole));
      if (hole) {
        const cell = String(hole[0]), at = hole.slice(1) as number[];
        const before = blockBindingDrawing(current, cell, at), after = blockBindingDrawing(future, cell, at);
        return before && after ? { ...p, x: p.x + after.x - before.x, y: p.y + after.y - before.y,
          tx: p.tx + after.x - before.x, ty: p.ty + after.y - before.y } : p;
      }
      const next = byKey.get(p.key);
      return next ? { ...next, identity: p.identity } : p;
    });
  }
  // The same count the graph lane says, so a reader switching lanes is told the
  // same fact: which firing of the equation this box is.
  const laid = records.map((record, index) => (reserved.has(index) ? records[index + 1] ?? record : record));
  const owners = places.map((place, index) => (reserved.has(index) ? places[index + 1] ?? place : place));
  const regions = laid.map((record) => record.regions.map((one) => ({ ...one })));
  // How far each staged box stands from what it holds on each side: half a pad
  // round a block and a whole one round a box inside, scaled onto the stage,
  // with the label above [source: src/field.ts `hugged` pads what a box holds
  // by REGION_PAD and REGION_LABEL, and `box` insets the result by half a pad],
  // less wherever the box's room clipped it and give or take the staging's
  // rounding. Measured rather than assumed, so a box fitted between two turns
  // with these margins is the staged box at either end: a fixed half pad
  // widened two-spaces' &store by 3.01 px where its room had clipped it and
  // redrew 31 of a-recursive-call's 32 settled drawings by 0.002 px.
  const margins = regions.map((turn, index) => {
    const held = new Map<string, Bounds>();
    const grow = (key: string | undefined, edges: Bounds): void => {
      if (key === undefined) return;
      const was = held.get(key);
      held.set(key, was === undefined ? [...edges] :
        [Math.min(was[0], edges[0]), Math.min(was[1], edges[1]), Math.max(was[2], edges[2]), Math.max(was[3], edges[3])]);
    };
    for (const primitive of primitives[index]!) {
      if (primitive.kind === "path" && primitive.dataPath !== null) grow(owners[index]!.get(structuralPath(primitive.key)?.[0] ?? ""), pathBounds(primitive));
    }
    for (const region of turn) grow(parents[region.key], [region.x, region.y, region.x + region.width, region.y + region.height]);
    const side = (REGION_PAD / 2) * staged.scale;
    return new Map(turn.map((region): [string, Bounds] => {
      const inner = held.get(region.key);
      return [region.key, inner === undefined ? [side, side + REGION_LABEL * staged.scale, side, side] : [
        Math.max(0, inner[0] - region.x), Math.max(0, inner[1] - region.y),
        Math.max(0, region.x + region.width - inner[2]), Math.max(0, region.y + region.height - inner[3]),
      ]];
    }));
  });
  firings(regions).forEach((turn, index) => {
    for (const region of regions[index] ?? []) {
      const at = turn.get(region.key);
      if (at !== undefined) region.label = `${region.label} ${at}`.trim();
    }
  });
  const views = laid.map(
    (record) =>
      [record.view.x, record.view.y, record.view.width, record.view.height] as const,
  );
  let viewbox: ViewBox = staged.stage;

  // The belt is measured twice: once to learn how tall and how wide it wants to
  // be, and again once the stage has been widened to hold it. A belt item wider
  // than the drawing above it would otherwise hang off the canvas.
  const sampleTrays = semanticFrames.map((frame) => trayView(frame.collected));
  let widestItem = 0;
  let tallestTray = 0;
  let anyBelt = false;
  for (const tray of sampleTrays) {
    if (tray === null) continue;
    anyBelt = true;
    tallestTray = Math.max(tallestTray, tray.height);
    for (const item of tray.items) widestItem = Math.max(widestItem, item.width);
  }
  let trays: (Tray | null)[];
  if (anyBelt) {
    const stageWidth = Math.max(
      viewbox[2],
      widestItem + 2 * TRAY_PADDING + 2 * TRAY_MARGIN,
    );
    const stageX = viewbox[0] - (stageWidth - viewbox[2]) / 2;
    const trayBottom = viewbox[1] + viewbox[3] + TRAY_MARGIN + tallestTray;
    const trayWidth = stageWidth - 2 * TRAY_MARGIN;
    trays = semanticFrames.map((frame) =>
      trayView(frame.collected, {
        x: stageX + TRAY_MARGIN,
        bottom: trayBottom,
        width: trayWidth,
      }),
    );
    viewbox = [stageX, viewbox[1], stageWidth, trayBottom + TRAY_MARGIN - viewbox[1]];
  } else {
    trays = semanticFrames.map(() => null);
  }

  // An answer that is new on this turn comes from where its call last stood, so
  // it travels down into the belt rather than appearing in it. The origin is
  // read from the turn BEFORE, which is the last one that drew the call.
  const belts: (Tray | null)[] = trays.map((tray, index) => {
    if (tray === null || index === 0) return tray;
    const previous = trays[index - 1] as Tray | null;
    const settled = new Set((previous?.items ?? []).map((item) => item.key));
    const laid = staged.frames[index - 1]?.cells ?? [];
    const drawn = boxes[index - 1] ?? [];
    if (laid.length !== drawn.length) {
      throw new RangeError(
        `turn ${index - 1} laid out ${laid.length} cells as ${drawn.length} blocks`,
      );
    }
    const bySlot = new Map<string, BlockBox>();
    laid.forEach((cell, at) => bySlot.set(cell, drawn[at] as BlockBox));
    return {
      ...tray,
      items: tray.items.map((item) => {
        if (settled.has(item.key)) return item;
        const origin = bySlot.get(item.key.split("#")[0] as string);
        if (origin === undefined) return item;
        return {
          ...item,
          originX: origin.x + origin.w / 2,
          originY: origin.y + origin.h / 2,
        };
      }),
    };
  });

  // A settle law may carry the BELT past both endpoint rectangles, and the belt
  // is drawn outside the camera, so its travel is the one thing the root SVG has
  // to reserve room for. The boxes and their containers are framed by the camera
  // instead.
  const travelExtremes = [
    Math.min(...settleCurve.samples),
    Math.max(...settleCurve.samples),
  ];
  for (let index = 1; index < semanticFrames.length; index += 1) {
    for (const travel of travelExtremes) {
      const travelling = interpolateTray(
        belts[index - 1] ?? null,
        belts[index] ?? null,
        0.5,
        travel,
      );
      if (travelling === null) continue;
      const itemHeight = travelling.itemHeight;
      for (const item of travelling.items) {
        viewbox = union(viewbox, [
          item.x - item.width / 2 - 1,
          item.y - itemHeight / 2 - 1,
          item.width + 2,
          itemHeight + 2,
        ]);
      }
    }
  }
  // The root SVG's own box, settled: everything after this is drawn inside it.
  const canvas: ViewBox = viewbox;

  // A drawing magnified to keep its type readable is drawn on a larger stage,
  // and the image grows with it, exactly as the graph lane does: the requested
  // width is the width of the NOMINAL stage. The pixel budget is shared among
  // every frame the plan draws; a view drawing the plan's moments at a pace of
  // its own, as the canvas does, draws them at this size.
  const asked = Math.max(1, roundHalfEven((paced.width * staged.stage[2]) / STAGE_WIDTH));
  const [width, height] = withinPixelBudget(
    asked,
    Math.max(1, roundHalfEven((asked * canvas[3]) / canvas[2])),
    1 + paces.reduce((sum, pace) => sum + pace.drawings, 0),
  );

  const substitutions: RouteRecord[][] = semanticFrames.map((semantic, index) => {
    const framePrimitives = primitives[index] as Primitive[];
    const currentNodes: DrawnNode[] = [];
    for (const primitive of framePrimitives) {
      if (primitive.kind !== "text") continue;
      const parts = structuralPath(primitive.key);
      const named = parts === null || parts.length === 0 ? [""] : parts;
      currentNodes.push({
        text: primitive.text,
        key: primitive.key,
        x: primitive.x,
        y: primitive.y,
        fill: primitive.fill,
        width: tokenWidth(primitive.text, staged.scale),
        scale: staged.scale,
        // The cell this glyph belongs to, which a block key names in its first
        // component, and where its atom sits inside that form, which is the rest
        // of the key. A block draws the head as its own child, so the key path
        // IS the atom path.
        cell: named[0] as string,
        at: atomPath(named.slice(1)),
      });
    }
    // Compound arguments have a backing rather than a glyph at their own
    // path. Its first glyph anchors the whole captured block, never a miniature.
    const positions = new Set(currentNodes.map(n => JSON.stringify([n.cell, n.at])));
    for (const primitive of framePrimitives) {
      if (primitive.kind !== "path") continue;
      const parts = structuralPath(primitive.key);
      if (!parts?.length) continue;
      const cell = parts[0]!, at = atomPath(parts.slice(1));
      if (positions.has(JSON.stringify([cell, at]))) continue;
      const drawing = blockBindingDrawing(framePrimitives, cell, at);
      if (drawing) currentNodes.push({ cell, at, key: primitive.key, x: drawing.x, y: drawing.y,
        fill: primitive.fill, scale: staged.scale });
    }
    const future = primitives[Math.min(index + 1, primitives.length - 1)] as Primitive[];
    const backings = new Map<string, string>();
    for (const primitive of future) {
      if (primitive.kind === "path") backings.set(primitive.key, primitive.fill);
    }
    const targetFills = new Map<string, string>();
    for (const node of currentNodes) {
      const key = node.key as string;
      targetFills.set(key, destinationFill(key, backings));
    }
    return geometryRecords(bindingGroups(semantic), currentNodes, {
      motion,
      targetFills,
      tokenSurface: "blocks",
      drawing: (cell, path, later) => blockBindingDrawing(later ? future : framePrimitives, cell, path),
    });
  });
  // A value is drawn twice: once on the turn it is READ, where the block it
  // leaves brightens, and once on the turn it ARRIVES, where it travels. The
  // source copy is appended to the turn before, so the two beats belong to the
  // frames that show them. A local binder reads its value on the step that
  // binds it, which is the arriving turn, so its bindings have no beat on the
  // turn before: that turn is whatever came before the binder, a `let*`
  // expanding or another binding settling, and lighting the value there said
  // it was read by a step that never touched it. Its source is outlined as its
  // arrow is drawn instead.
  const routed: RouteRecord[][] = substitutions.map((each) =>
    each.map((record) => ({ ...record, phase: "transfer" })),
  );
  substitutions.forEach((each, index) => {
    if (index === 0 || each.length === 0) return;
    (routed[index - 1] as RouteRecord[]).push(
      ...each.filter((record) => record.into !== record.cell).map((record) => ({ ...record, phase: "source" })),
    );
  });

  const samples = [...transitionSamples(paces, holdMs)];
  return {
    count: 1 + samples.length,
    durations: [roundHalfEven(holdMs), ...samples.map((sample) => sample.duration)],
    width,
    height,
    samples,
    motion,
    progressCurve,
    settleCurve,
    canvas,
    stageWidth: staged.stage[2],
    primitives,
    regions,
    belts,
    views,
    whole: [whole.x, whole.y, whole.width, whole.height],
    places: owners,
    parents,
    margins,
    routed,
  };
}

/**
 * A value materializing into a keyed atom is carried to where the atom will be,
 * so it lands on the glyph rather than beside it.
 */
function alignMaterializing(
  motion: SubstitutionMotion,
  framePrimitives: readonly Primitive[],
  previous: readonly RouteRecord[],
  following: readonly RouteRecord[],
  placements: readonly SubstitutionPlacement[],
): SubstitutionPlacement[] {
  const targets = outgoingSubstitutionTargets(previous, following);
  if (targets.size === 0) return [...placements];
  const byKey = new Map<string, Primitive>();
  for (const primitive of framePrimitives) {
    if (primitive.kind === "text") byKey.set(primitive.key, primitive);
  }
  return placements.map((placement) => {
    const primitive = byKey.get(placement.targetKey);
    if (primitive === undefined || !targets.has(placement.targetKey)) return placement;
    const progress = Math.max(0, 1 - (placement.tokenOpacity ?? 0));
    const linear = Math.min(
      1,
      Math.max(
        0,
        (progress - motion.materializeMoveStart) / (1 - motion.materializeMoveStart),
      ),
    );
    const move = linear * linear * (3 - 2 * linear);
    return {
      ...placement,
      targetX: placement.targetX + (primitive.x - placement.targetX) * move,
      targetY: placement.targetY + (primitive.y - placement.targetY) * move,
    };
  });
}

/**
 * The frame with the holes a value has already left taken out of it.
 *
 * A value being read out of a block LIGHTS THE BLOCK UP. The glyph used to fade
 * out while a pill of the same value faded in at the same point, so the middle
 * of every transition drew both and the block read as having two of everything.
 * A block cannot morph into the token the way a graph node does, so it keeps its
 * own glyph and says the value is leaving by brightening, as strongly as the
 * binding lights its source: the same light a binding carrying its drawing
 * outlines the source with, so a glyph lit as the step reading it settles is
 * still lit as the value sets out.
 */
function withoutOutgoingHoles(
  motion: SubstitutionMotion,
  framePrimitives: readonly Primitive[],
  previous: readonly RouteRecord[],
  following: readonly RouteRecord[],
  placements: readonly SubstitutionPlacement[],
): Primitive[] {
  const targets = outgoingSubstitutionTargets(previous.filter(record => !record.drawing), following);
  const departed = new Set<string>();
  const backing = new Set<string>();
  for (const target of targets.keys()) {
    departed.add(`${target}:x`);
    backing.add(target.replace("t:", "b:"));
  }
  const glows = new Map<string, number>();
  const materialization = new Map<string, SubstitutionPlacement>();
  const lit = new Map<string, number>();
  for (const placement of placements) {
    if (placement.drawing) continue;
    if (placement.targetKey.startsWith("t:")) {
      glows.set(placement.targetKey.replace("t:", "b:"), placement.targetOpacity);
    }
    if (placement.targetKey !== "") materialization.set(placement.targetKey, placement);
    if (placement.sourceKey !== "") {
      lit.set(placement.sourceKey, Math.max(lit.get(placement.sourceKey) ?? 0, placement.sourceHighlight));
    }
  }
  const output: Primitive[] = [];
  for (const primitive of framePrimitives) {
    if (departed.has(primitive.key)) continue;
    if (backing.has(primitive.key)) {
      const glow = glows.get(primitive.key) ?? 0;
      if (glow > 0.02) {
        output.push({
          ...primitive,
          key: `${primitive.key}:glow`,
          fill: "none",
          stroke: HIGHLIGHT,
          strokeWidth: motion.targetStrokeWidth * glow,
          dataPath: null,
        });
      }
      continue;
    }
    if (primitive.kind === "text" && targets.has(primitive.key)) {
      const placement = materialization.get(primitive.key);
      const progress =
        placement === undefined ? 1 : Math.max(0, 1 - (placement.tokenOpacity ?? 0));
      const scale =
        motion.materializeScaleStart + (1 - motion.materializeScaleStart) * progress;
      output.push({
        ...primitive,
        x: placement === undefined ? primitive.x : placement.targetX,
        y: placement === undefined ? primitive.y : placement.targetY,
        size: primitive.size * scale,
      });
      continue;
    }
    output.push(primitive);
  }
  return output.map((primitive) => {
    const light = primitive.kind === "text" ? lit.get(primitive.key) : undefined;
    return light === undefined ? primitive : { ...primitive, fill: lerpColor(primitive.fill, HIGHLIGHT, light) };
  });
}

/** Map the room a turn asks for onto the stage. */
function cameraFor(
  stageWidth: number,
  view: ViewBox,
): readonly [number, number, number] {
  const scale = stageWidth / Math.max(1e-6, view[2]);
  return [scale, -view[0] * scale, -view[1] * scale];
}

/** One drawing, from everything that goes on it. */
function renderFrame(
  plan: BlockPlan,
  framePrimitives: readonly Primitive[],
  placements: readonly SubstitutionPlacement[],
  frameRegions: readonly Region[],
  tray: Tray | null,
  view: ViewBox,
  // The plate the drawing sits on. `SITE_SETTINGS.canvas` is what a GIF and a
  // page want; a workspace draws on a plane it has already painted and asks for
  // none, so the grid shows through.
  background: string = SITE_SETTINGS.canvas,
  onPrimitives?: (primitives: readonly Primitive[]) => void,
): string {
  const motion = plan.motion;
  const targetPaths = new Map<string, number>();
  for (const placement of placements) {
    if (!placement.targetKey.startsWith("t:")) continue;
    const path = placement.targetKey.replace("t:", "b:");
    targetPaths.set(path, Math.max(targetPaths.get(path) ?? 0, placement.targetOpacity));
  }
  const highlighted = framePrimitives.map((primitive) => {
    const glow = targetPaths.get(primitive.key);
    if (glow === undefined) return primitive;
    const bare = primitive.stroke === "" || primitive.stroke === "none";
    const base = bare ? 0 : primitive.strokeWidth;
    return {
      ...primitive,
      stroke: bare ? HIGHLIGHT : lerpColor(primitive.stroke, HIGHLIGHT, glow),
      strokeWidth: base + (motion.targetStrokeWidth - base) * glow,
    };
  });
  const overlay = substitutionOverlaySvg(
    placements,
    { fontSize: SITE_SETTINGS.fontSize, fontFamily: FONT, fontWeight: 400, motion },
  );
  onPrimitives?.(highlighted);
  return blockFrameSvg(
    highlighted,
    plan.canvas,
    plan.width,
    plan.height,
    background,
    {
      underlay: regionsSvg(frameRegions),
      overlay,
      furniture: traySvg(tray, SITE_SETTINGS.canvas),
      camera: cameraFor(plan.stageWidth, view),
    },
  );
}

/**
 * One drawing of a planned run, by index.
 *
 * Drawing 0 is the opening turn settled against itself, and every transition
 * after it contributes its pace's drawings, `plan.samples` saying which, whose
 * last one is the next settled turn.
 *
 * It reads the plan and the index and nothing else, and writes into neither, so
 * a workspace scrubbing backwards may ask for them in any order and as often as
 * it likes: drawing `n` does not depend on `n - 1` having been drawn.
 */
export function blockDrawing(
  plan: BlockPlan,
  index: number,
  background?: string,
  onPrimitives?: (primitives: readonly Primitive[]) => void,
  camera: Camera = "turn",
): string {
  return blockDrawingAt(plan, sampleOf(plan, index), background, onPrimitives, camera);
}

/** Which transition a drawing of the plan is inside and how far, or null for the opening one. */
function sampleOf(plan: BlockPlan, index: number): TransitionSample | null {
  if (!Number.isInteger(index) || index < 0 || index >= plan.count) {
    throw new RangeError(
      `drawing ${quoted(index)} of a run that has ${plan.count}, ` +
        `numbered 0 to ${plan.count - 1}`,
    );
  }
  return index === 0 ? null : (plan.samples[index - 1] as TransitionSample);
}

/**
 * The drawing a sample of a transition shows, or the opening one for none.
 *
 * The plan's own samples are its file's; a view paced apart from the file, as
 * the canvas is by time alone, asks for its own and gets the same picture of
 * the same moment.
 */
export function blockDrawingAt(
  plan: BlockPlan,
  sample: TransitionSample | null,
  background?: string,
  onPrimitives?: (primitives: readonly Primitive[]) => void,
  camera: Camera = "turn",
): string {
  if (sample === null) {
    const scene = sceneOf(plan, null, camera, null);
    const opening = plan.routed[0] as readonly RouteRecord[];
    const belt = plan.belts[0] ?? null;
    return renderFrame(
      plan,
      plan.primitives[0] as readonly Primitive[],
      interpolateSubstitutions(opening, opening, 1, plan.motion),
      scene.regions,
      interpolateTray(belt, belt, 1),
      scene.view,
      background,
      onPrimitives,
    );
  }
  const { index: turn, amount } = sample;
  const progress = plan.progressCurve.at(amount);
  const travel = plan.settleCurve.at(amount);
  const before = plan.routed[turn - 1] as readonly RouteRecord[];
  const after = plan.routed[turn] as readonly RouteRecord[];
  const interpolated = primitivesAt(plan, sample);
  const scene = sceneOf(plan, sample, camera, interpolated);
  const placements = alignMaterializing(
    plan.motion,
    interpolated,
    before,
    after,
    interpolateSubstitutions(before, after, progress, plan.motion),
  );
  let visible = [...interpolated];
  for (const placement of placements) {
    if (!placement.drawing) continue;
    const record = [...after, ...before].find(record => record.targetKey === placement.targetKey);
    if (!record?.into || !record.targetPath) continue;
    // Both ends are anchored where the value's own drawing is anchored, its
    // first glyph, as that glyph is drawn now: the frame under a binding can
    // still be moving, and a compound value has a backing rather than a glyph
    // at its own path, so looking its key up among the glyphs left its outline
    // where the block had been.
    const from = structuralPath(placement.sourceKey) ?? [];
    const source = from.length === 0 ? null : blockBindingDrawing(interpolated, from[0] as string, atomPath(from.slice(1)));
    if (source) Object.assign(placement, { originX: source.x, originY: source.y });
    const prefix = [record.into, ...record.targetPath];
    const target = blockBindingDrawing(interpolated, record.into, record.targetPath);
    if (target) Object.assign(placement, { targetX: target.x, targetY: target.y });
    const hiding = after.some(record => record.phase === "transfer") ? placement.prepare
      : after.length === 0 ? (placement.tokenOpacity ?? 0) : 0;
    visible = visible.map(p => beneath(structuralPath(p.key) ?? [], prefix) ? { ...p, opacity: p.opacity * (1 - hiding) } : p);
  }
  return renderFrame(
    plan,
    withoutOutgoingHoles(plan.motion, visible, before, after, placements),
    placements,
    scene.regions,
    interpolateTray(
      plan.belts[turn - 1] ?? null,
      plan.belts[turn] ?? null,
      progress,
      travel,
    ),
    scene.view,
    background,
    onPrimitives,
  );
}

/** Interpolated block geometry before the renderer applies visibility masks. */
function primitivesAt(plan: BlockPlan, sample: TransitionSample | null): readonly Primitive[] {
  if (sample === null) return plan.primitives[0]!;
  const progress = plan.progressCurve.at(sample.amount);
  const transfer = plan.routed[sample.index]!.some(record => record.phase === "transfer" && record.drawing);
  return interpolateBlocks(plan.primitives[sample.index - 1]!, plan.primitives[sample.index]!, transfer ? Math.min(1, progress * 3) : progress);
}

/**
 * The visible region boxes and camera at a sample of a transition, or at the
 * opening for none, shared by workspace hit testing.
 */
export function blockSceneAt(
  plan: BlockPlan,
  sample: TransitionSample | null,
  camera: Camera = "turn",
): { regions: Region[]; camera: readonly [number, number, number]; view: ViewBox } {
  return sceneOf(plan, sample, camera, sample === null ? null : primitivesAt(plan, sample));
}

/** The scene at a sample, its boxes fitted to the blocks `drawn` there, or the settled ones for none. */
function sceneOf(
  plan: BlockPlan,
  sample: TransitionSample | null,
  camera: Camera,
  drawn: readonly Primitive[] | null,
): { regions: Region[]; camera: readonly [number, number, number]; view: ViewBox } {
  const turn = sample?.index ?? 0;
  const before = Math.max(0, turn - 1);
  const progress = sample == null ? 1 : plan.progressCurve.at(sample.amount);
  const travel = sample == null ? 1 : plan.settleCurve.at(sample.amount);
  const was = plan.views[before]!;
  const now = plan.views[turn]!;
  const view = camera === "run" ? plan.whole : was.map((value, i) => value + (now[i]! - value) * travel) as unknown as ViewBox;
  const blended = interpolateRegions(plan.regions[before], plan.regions[turn], progress, travel);
  // A settled drawing is the staged one.
  const settled = sample === null || sample.amount === 1;
  return { regions: drawn === null || settled ? blended : fittedRegions(plan, turn, progress, blended, drawn),
    camera: cameraFor(plan.stageWidth, view), view };
}

/**
 * A step's boxes fitted to the blocks drawn part way through it, as the graph
 * lane fits its own (`fitRegions`): each box grows from the one
 * `interpolateRegions` blended toward every block it holds, by the block's
 * opacity times how far it overhangs, so a block drawn whole is inside its box
 * and every box holding that one, and a box moves only as its blocks do. A box
 * blended alone moved on the settle curve while its blocks moved on the
 * progress curve, and a block drawn whole left it mid-step in 22 of the 24
 * runs, runtime's h4 by 535.7 px as its space shrank ahead of it [measured
 * 2026-09-27T06:47:17+10:00: ai-tmp/ai-probe-block-containment.mjs and
 * ai-probe-block-escape.mjs on b1093c1]. A block changing boxes pulls on the
 * boxes holding both, as a node does in the graph lane. What a box holds is
 * padded by the box's own staged margins, blended between the two turns as the
 * blocks are, so the fitted box meets the staged one at either end.
 * Time: O(P + R), P primitives drawn, R boxes.
 */
function fittedRegions(plan: BlockPlan, turn: number, progress: number, blended: readonly Region[], drawn: readonly Primitive[]): Region[] {
  const was = plan.places[turn - 1]!, now = plan.places[turn]!;
  const holding = (key: string | undefined): string[] => {
    const chain: string[] = [];
    for (let at = key; at !== undefined && !chain.includes(at); at = plan.parents[at]) chain.push(at);
    return chain;
  };
  const owner = (cell: string | undefined): string | undefined => {
    if (cell === undefined) return undefined;
    const from = was.get(cell), to = now.get(cell);
    if (from === undefined || to === undefined || from === to) return to ?? from;
    const before = new Set(holding(from));
    return holding(to).find((box) => before.has(box));
  };
  const contents = drawn
    .filter((primitive) => primitive.kind === "path" && primitive.dataPath !== null)
    .map((primitive) => [owner(structuralPath(primitive.key)?.[0]), pathBounds(primitive), primitive.opacity] as const);
  const from = plan.margins[turn - 1]!, to = plan.margins[turn]!;
  const pad: BoxPadding = (holder, edges) => {
    const a = from.get(holder) ?? to.get(holder)!, b = to.get(holder) ?? a;
    const margin = a.map((value, side) => value + (b[side]! - value) * progress);
    return [edges[0] - margin[0]!, edges[1] - margin[1]!, edges[2] + margin[2]!, edges[3] + margin[3]!];
  };
  return fitRegions(blended, plan.parents, contents, false, pad);
}

/**
 * The block lane's whole animation: the frames between two settled ones, the
 * camera, the answer belt, and the SVG each frame draws.
 *
 * This is the GIF lane's shape, where every frame is wanted at once and is
 * about to be handed to an encoder. A caller that shows one drawing at a time
 * takes `blockPlan` and asks `blockDrawing` for the one it needs, or
 * `blockDrawingAt` for a moment of a pace of its own.
 */
export function blockAnimation(
  semanticFrames: readonly ReductionFrame[],
  paced: Pacing,
): BlockAnimation {
  const plan = blockPlan(semanticFrames, paced);
  return {
    frames: Array.from({ length: plan.count }, (_, index) => blockDrawing(plan, index)),
    durations: [...plan.durations],
    width: plan.width,
    height: plan.height,
  };
}
