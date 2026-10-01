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
 *   likes and get the same string every time. At the same raster dimensions,
 *   drawing `n` is the frame `blockAnimation` puts at `n`. The render callbacks expose the
 *   final visible primitives used to attach root controls to their glyphs.
 *   [tested 2026-09-30T00:32:19+10:00: test/animation.test.ts "every drawing
 *   of a plan at its raster size is the frame the whole animation drew" and "a drawing is the
 *   same asked for out of order, and asked for twice"]
 *   A firing instance lifts through the bag birth before travelling; its
 *   source holds its backing and outline halfway lit until arrival, above
 *   stored atoms and below the active expression, then releases while keeping
 *   full glyph colours and fixed geometry [source 2026-09-29T23:44:00+10:00:
 *   src/animation.ts `blockInkAt`, `firingLights` and `BlockPlan.active`].
 *   Recorded promotions keep their values above the obsolete redex ink,
 *   whose contour converges on the settled value's room [source
 *   2026-09-29T23:05:28+10:00: src/animation.ts blockInkAt and
 *   src/block-rewrites.ts retireIntoValues].
 *   Computed replacements grow from their redex's settled head, where the
 *   consumed ink converges [source 2026-09-30T01:36:11+10:00:
 *   src/block-rewrites.ts growRewrites].
 *   A hole a value is carried into stands as it rests, its outline lit, until
 *   the value's copy comes over it, and opens as far as the copy covers it
 *   and no faster than a third a drawing (`openings`, src/substitution.ts
 *   `opened`), so its name stays until the value reaches it and is gone under
 *   the value by a drawing or two after it lands [tested
 *   2026-10-01T05:22:01+10:00: test/hole-covered.test.ts, the opening examples and the
 *   recorded programs]. The complete carried ink fits to the hole during flight and
 *   lands as its largest centred uniform fit. The enclosing layout makes room
 *   before the value regains its natural size; contracting rooms constrain
 *   it throughout. Bodies replacing calls travel at their own size while the
 *   call's retained backing reflows; only variable slots receive fitted ink
 *   [source 2026-09-29T17:08:52+10:00: record ruling-body-own-size;
 *   test/block-carry-fit.test.ts checks recorded source spans].
 *   Later-cell handovers keep the fitted copy aligned with its keyed ink
 *   [tested 2026-09-29T18:17:00+10:00:
 *   test/block-carry-fit.test.ts, including absolute glyph alignment].
 *   A rest pattern's run lands in its gap as all its siblings, measured and
 *   drawn where the bound turn holds the run (`Slot` with its landed span)
 *   [tested 2026-09-28T10:30:11+10:00: test/no-flicker.test.ts, the let-star
 *   and fold examples; tested 2026-09-28T10:23:15+10:00:
 *   test/rigid-subtrees.test.ts, both examples and generated let* forms].
 *   The yellow a binding lights round a hole is drawn over the value landing
 *   in it, and a route to or from a glyph ends on the block drawn round it
 *   [tested 2026-09-28T00:31:35+10:00: test/borders.test.ts "draws the
 *   yellow lit round a hole in the block lane over the value landing in it";
 *   measured 2026-09-28T00:24:46+10:00: 02ee12c drew it under the value in all
 *   206 such drawings of the catalog, by
 *   ai-tmp/ai-borders/ai-probe-block-layers.mjs].
 *   What a step lights of its own accord (`BlockPlan.lit`), a lambda a value
 *   crosses into from outside it, and each value a `case` tries against a row
 *   that refuses it, carried out and back, are drawn in this lane as in the
 *   graph lane [tested 2026-09-28T01:23:42+10:00: test/swallow.test.ts], and
 *   a match judges its stored candidates together in place and carries only
 *   taken copies onto its patterns, a glyph the copy agrees with staying as
 *   the hole opens [tested 2026-09-29T00:23:22+10:00: test/bag-drawing.test.ts].
 *   Births duplicate their parent's ink, keep existing carried identities,
 *   and wear the shared hatch, lift and shadow on one sampled clock
 *   [source 2026-09-29T12:22:36+10:00: src/animation.ts `birthCopies`, `blockInkAt`, `renderFrame`].
 *   Camera framing includes the marks' envelope. An export camera encloses
 *   the sampled marks and regions while the whole-run camera keeps a fixed
 *   envelope; the export view meets both step boundaries continuously
 *   [tested 2026-09-29T03:13:42+10:00: test/bag-camera.test.ts, six programs
 *   checking badges, one-sided camera limits and adjacent step endpoints].
 *   Between two turns every box is fitted to the blocks drawn in it, as the
 *   graph lane's are, so a block drawn whole is inside its box and every box
 *   holding that one at every drawing, and a settled drawing's boxes are the
 *   staged ones [tested 2026-09-29T03:13:42+10:00: test/space-boxes.test.ts
 *   "in the block lane", every drawing of the catalog examples, the
 *   recorded programs and a compound value bound twice].
 *   A block of a name the run writes equations for is set in a function's face,
 *   as the graph lane draws the name a function [tested
 *   2026-09-28T02:10:00+10:00: test/typefaces.test.ts "a name the run writes
 *   equations for is set in a function's face in both lanes"].
 *   A hole's bound surface crossfades with its variable surface, and the
 *   retiring route reads the same border through reflow. Every bag projection
 *   inherits its source opacity [source 2026-09-29T23:01:15+10:00:
 *   `holdingHoles`, `blockDrawingAt`, `blockBags`].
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
 * Decides: a plan's image is `width` scaled by how far the stage grew, independent
 *   of how many samples will be exported. `blockAnimation` applies the hundred
 *   million pixel budget to its complete raster output; a workspace drawing one
 *   moment retains the natural size [source 2026-09-29T17:21:00+10:00:
 *   blockPlan, blockAnimation and src/workspace/run.ts exportSize]. A plan keeps no
 *   drawing that has been made from it: holding every drawing is the cost the
 *   split exists to avoid, and which few to keep is the caller's to decide.
 * [tested 2026-09-30T00:32:19+10:00: test/animation.test.ts "every drawing of a
 *   plan at its raster size is the frame the whole animation drew", through both doors for every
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
 *   shipped 1.06; command=`node --expose-gc
 *   ai-tmp/comments-proof/ai-comments-animation.mjs <checkout>`;
 *   program=test/fixtures/programs/a-recursive-call.metta]
 * `tokenWidth` measures a travelling value in the cells its block counts, and
 *   `an-astral-symbol-bound-into-an-equation` in `test/fixtures/programs/`
 *   draws one whose glyphs are astral [tested 2026-09-27T11:19:08+10:00: test/animation.test.ts
 *   "a travelling value is measured in the cells its block is"].
 */

import type { Atom } from "tsmetta";
import type { ActivationGlow } from "./activation.js";
import { growRewrites, retireIntoValues } from "./block-rewrites.js";
import { promotionsOf, type Promotion } from "./promotions.js";
import {
  BOUND,
  SITE_SETTINGS,
  boxMarks,
  boxesToPrimitives,
  fitBlockInk,
  glyphBacking,
  heldMarks,
  heldOutlines,
  interpolate as interpolateBlocks,
  interpolateCarry,
  leaving,
  morphable,
  named,
  frameMarkup as blockFrameMarkup,
  pathBounds,
  pathKey,
  paintedInk,
  primitiveSvg,
  stageProgram,
  structuralPath,
  type HeldMarks,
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
import { fittedViews, wholeView, widened, type CameraSpan } from "./camera.js";
import { ROLE_STYLES } from "./color.js";
import {
  CAMERA_RELEASE,
  REGION_LABEL,
  REGION_PAD,
  STAGE_WIDTH,
  type Bounds,
  type RegionBox,
} from "./field.js";
import { roundHalfEven } from "./rounding.js";
import { transitionSamples, type Pace, type TransitionSample } from "./gif.js";
import { serialize, type MarkupBranch } from "./markup.js";
import {
  activationStrength,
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
import { functionNames } from "./graph-frames.js";
import { segments } from "./stage.js";
import type { ProgressCurve, SettleCurve } from "./motion.js";
import type { ReductionFrame } from "./reduce-model.js";
import { bindMoves, bindingGroups, boundPath, cellsOf, fetchGroups, firings, focusSlots, lambdaAround, litPlaces, probeGroups, programRegions, rewrittenRedexes, stateLabels, stepCarries, type Gap } from "./regions.js";
import { ruleLabel } from "./rule-label.js";
import {
  GIVE_WAY_DRAWINGS,
  geometryRecords,
  giveWay,
  handover,
  probing,
  interpolateSubstitutions,
  opened,
  outgoingSubstitutionTargets,
  routeKey,
  substitutionOverlaySvg,
  type DrawnNode,
  type RouteRecord,
  type SubstitutionMotion,
  type SubstitutionPlacement,
} from "./substitution.js";
import { TRAY_MARGIN, TRAY_PADDING, trayView, type Tray } from "./tray.js";
import { beneath, beneathSpan, blockBindingDrawing, blockSilhouette, spanPaths } from "./binding-drawing.js";
import { primitivesAt, primitivesUnder, primitivesUnderSpan } from "./primitive-index.js";
import { silhouettePoints, type Point } from "./shapes.js";
import { bagCopies, bagDefs, bagFrame, bagLayers, bagMotion, bagWrap, firingLights, firingTravel, type BagDrawing, type BagFrame, type BagMotion, type BagShape } from "./bag-drawing.js";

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
  readonly rewrites: readonly Rewrites[];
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
    for (const [head, at, promoted] of rewrittenRedexes(frames[index - 1], frame)) {
      const cell = cells[offset + head];
      if (cell === undefined) continue;
      pairs.push({ at: [cell, ...at], from: [cell, ...(promoted ?? at)] });
    }
    return pairs;
  });
  // What each turn CARRIED from the one before it: a body promoted out of the
  // form it stood in, every subterm a rewrite moved (`moves`), a rule body
  // replacing the call it matched, which crosses from the rule's cell into the
  // call's, and on a bind step each subterm of a bound pattern from the place
  // written where it stands (`bindMoves`). Each is the block where the subterm
  // stands now and the block where it stood.
  const carries: Carried[][] = frames.map((frame, index) =>
    [...stepCarries(frames[index - 1], frame), ...bindMoves(frames[index - 1], frame)]
      .map(([fromCell, from, toCell, to, whole]): Carried => ({ at: [toCell, ...to], from: [fromCell, ...from], whole })));
  const minScale = options.minScale ?? null;
  const maxGrowth = options.maxGrowth ?? null;
  const staged = stageProgram(
    turns,
    places,
    tree,
    {
      ...(minScale === null ? {} : { minScale }),
      ...(maxGrowth === null ? {} : { maxGrowth }),
      // The names the run writes equations for, which the graph lane draws as
      // functions, so a block sets them in a function's face as a node does.
      functions: functionNames(frames),
    },
    rewrites,
    carries,
  );

  // What each turn HOLDS, which is what the camera frames. The staging lays the
  // whole run out once so a form keeps its place, and most turns use only part
  // of it; framing the stage instead drew every turn at the size the busiest one
  // needed. Empty turns supply no span, as in the graph lane: they must neither
  // enlarge the run's room nor pull the export camera away from a fading form.
  const bags = frames.map((frame, index) => bagFrame(frames[index - 1], frame));
  const held: (ViewBox | null)[] = staged.frames.map((placed, index) => {
    let span: ViewBox | null = null;
    for (const record of placed.regions) {
      const edges: ViewBox = [
        record.x - 1,
        record.y - 1,
        record.width + 2,
        record.height + 2,
      ];
      span = span === null ? edges : union(span, edges);
    }
    for (const box of placed.boxes) {
      const edges: ViewBox = [box.x, box.y, box.w, box.h];
      span = span === null ? edges : union(span, edges);
    }
    // A badge sits beside its atom, and a newborn leaf has no backing for the
    // ordinary block bounds to include. Reserve the marks at both ends of
    // their fade, including the next event at its current origins: otherwise
    // even an infinitesimal arriving glow makes the camera jump to fit it.
    // Siblings start on one parent, so its anticipated lift is counted once.
    const next = bags[index + 1];
    const anticipated = next === undefined ? undefined : { ...next,
      born: [...new Map(bagCopies(next).map(one => [one.from, { ...one, cell: one.from }])).values()], fired: [] };
    // Time: O(P + S + W*S) per marked turn, P primitives, S silhouettes and W witnesses.
    if (bags[index - 1] !== undefined || bags[index] !== undefined || anticipated !== undefined) {
      const unit = SITE_SETTINGS.fontSize * staged.scale * 2;
      const primitives = boxesToPrimitives(placed.boxes, SITE_SETTINGS);
      for (const bag of [bags[index - 1], bags[index], anticipated]) {
        if (bag === undefined) continue;
        const motions = bagMotion(undefined, { ...bag, born: bagCopies(bag), fired: [] }, 1);
        const marks = bagLayers(blockBags(motions, liftedPrimitives(primitives, motions, unit), unit)).bounds;
        if (marks !== null) {
          const edges: ViewBox = [marks[0], marks[1], marks[2] - marks[0], marks[3] - marks[1]];
          span = span === null ? edges : union(span, edges);
        }
      }
    }
    return span;
  });
  const spans = held.map((span): CameraSpan | null => span === null ? null :
    [span[0], span[0] + span[2], span[1], span[1] + span[3]]);
  // The graph camera focuses the active frontier and the rule matching it when
  // their call cannot be read whole. Blocks supply their complete nested form.
  const actions = staged.frames.map((placed, index): CameraSpan | null => {
    const frame = frames[index]!;
    if (frame.kind === "query" || frame.kind === "answer") return null;
    const cells = named[index]!;
    const [offset, count] = frame.focus ?? [0, cells.length];
    const active = new Set(cells.slice(offset, offset + count));
    let span: CameraSpan | null = null;
    placed.boxes.forEach((box, at) => {
      if (active.has(placed.cells[at]!)) span = widened(span, [box.x, box.x + box.w, box.y, box.y + box.h]);
    });
    for (const region of placed.regions) {
      if (active.has(region.key.slice("rule:".length)) && region.key.startsWith("rule:")) {
        span = widened(span, [region.x, region.x + region.width, region.y, region.y + region.height]);
      }
    }
    return span;
  });
  const size: [number, number] = [staged.stage[2], staged.stage[3]];
  const asView = ({ scale, panX, panY }: { scale: number; panX: number; panY: number }): BlockView =>
    ({ x: -panX / scale, y: -panY / scale, width: size[0] / scale, height: size[1] / scale });
  const views = fittedViews(spans, actions, size, 0, options.cameraRelease, segments(frames)).map(asView);
  const whole = asView(wholeView(spans, size, 0));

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
  return { staged, rewrites, records, whole, places, parents };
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
  readonly bags: readonly (BagFrame | undefined)[];
  readonly rewrites: readonly Rewrites[];
  /** Recorded retained values whose obsolete redex morphs beneath them. */
  readonly promotions: readonly (readonly Promotion[])[];
  /** The active expression paints above a held stored equation. */
  readonly active: readonly ReadonlySet<string>[];
  /** How many drawings there are in all. */
  readonly count: number;
  /**
   * How many drawings each transition is drawn over, `drawings[t - 1]` for
   * transition `t`: the pace a hole gives way at (`openings`).
   */
  readonly drawings: readonly number[];
  /** How long each is held, in milliseconds. */
  readonly durations: readonly number[];
  /** Natural drawing dimensions. Raster exports apply their own pixel budget. */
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
  /** The semantic frame each turn draws, including its held-argument marks. */
  readonly laidAs: readonly number[];
  /**
   * What each turn outlines dotted, the parts the forms of the frame it draws
   * the terms of take as written (`heldMarks`), ringed in each drawing where
   * the drawing draws them (`heldOutlines`).
   */
  readonly held: readonly HeldMarks[];
  /** The scale the stage draws at, which a dotted outline's rhythm and weight are drawn at. */
  readonly scale: number;
  /**
   * The cell and path of each form the step into each turn lights of its own
   * accord (`litPlaces`): the lambda application taking its arguments in, the
   * `case` row and key being tried.
   */
  readonly lit: readonly (readonly (readonly [string, readonly number[]])[])[];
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
  /** Keyed moves that enter an existing slot, with the value parked before reflow. */
  readonly arrivals: readonly (BlockArrival | null)[];
}

interface BlockArrival {
  readonly parked: readonly Primitive[];
  /** Values entering variable slots fit there before reflow. */
  readonly slots: readonly Slot[];
  /** Bodies replacing calls travel whole while their enclosing layout opens. */
  readonly bodies: readonly Slot[];
  /** Recorded origins distinguish carried bodies from retained call backings. */
  readonly sources: ReadonlyMap<Slot, readonly (string | number)[]>;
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
  const { staged, rewrites, records, whole, places, parents } = blockStage(semanticFrames, {
    minScale: paced.minScale,
    maxGrowth: paced.maxGrowth,
    cameraRelease: paced.cameraRelease,
  });
  const boxes = staged.frames.map((frame) => frame.boxes);
  const primitives = staged.frames.map((frame) =>
    boxesToPrimitives(frame.boxes, SITE_SETTINGS),
  );
  const written: (Primitive[] | undefined)[] = [];
  // A transfer parks each value in the room its hole already has. The next
  // semantic frame supplies its natural size, including a state read whose
  // next frame is an answer. No enclosing expression expands before landing.
  for (let index = 0; index + 1 < primitives.length; index++) {
    const groups = [
      ...bindingGroups(semanticFrames[index]!),
      ...fetchGroups(semanticFrames[index]!, semanticFrames[index + 1]),
    ];
    if (groups.length === 0) continue;
    const current = primitives[index]!;
    const future = primitives[index + 1]!;
    // A value that lands in its hole's own cell stands in the hole at rest; a
    // copy a `match` lands in another alternative stands there, in the turn
    // after (`handover`).
    const holes = groups.flatMap((group) => group.landsIn !== undefined ? [] :
      group.holes.map((hole): Slot => [group.into, hole.at ?? hole.path, hole.path, hole.run]));
    if (holes.length === 0) continue;
    // Kept as written too, which its bindings are routed over (`substitutions`).
    written[index] = current;
    primitives[index] = landedPrimitives(current, future, holes);
  }
  // The same count the graph lane says, so a reader switching lanes is told the
  // same fact: which firing of the equation this box is.
  const laid = records;
  // Each part a turn's forms take as written, outlined dotted as the graph
  // lane dots the line into it (`heldMarks`, drawn by `heldOutlines`), by the
  // frame whose terms the turn draws.
  const laidAs = primitives.map((_drawn, index) => index);
  const marks = primitives.map((drawn, index) => {
    const semantic = semanticFrames[laidAs[index]!]!;
    const cells = cellsOf(semantic);
    const offset = semantic.focus?.[0] ?? 0;
    return heldMarks(drawn, new Set(semantic.held.flatMap(([head, path]) => {
      const cell = cells[offset + head];
      return cell === undefined ? [] : [pathKey([cell, ...path])];
    })));
  });
  const owners = places;
  const regions = laid.map((record) => record.regions.map((one) => ({ ...one })));
  const bags = semanticFrames.map((frame, index) => bagFrame(semanticFrames[index - 1], frame));
  const promotions = semanticFrames.map((frame, index) => promotionsOf(semanticFrames[index - 1], frame));
  // How far each staged box stands from what it holds on each side, including
  // padding, label room and the minimum border [source 2026-09-29T18:00:06+10:00:
  // src/blocks.ts stageProgram reserves boxRound and the minimum drawn by box].
  // Measure the margins so a box fitted between two turns
  // with these margins is the staged box at either end: a fixed half pad
  // widened two-spaces' &store by 3.01 px where its room had clipped it and
  // redrew 31 of a-recursive-call's 32 settled drawings by 0.002 px.
  // The endpoint ink includes the birth's lift. Padding raised ink by its
  // unraised margin enlarged collapse's box by the lift, 10.88 px [measured
  // 2026-09-29T03:09:04+10:00: ai-tmp/ai-bag-raised-margins.mjs, drawing 231].
  const margins = regions.map((turn, index) => {
    const held = new Map<string, Bounds>();
    const grow = (key: string | undefined, edges: Bounds): void => {
      if (key === undefined) return;
      const was = held.get(key);
      held.set(key, was === undefined ? [...edges] :
        [Math.min(was[0], edges[0]), Math.min(was[1], edges[1]), Math.max(was[2], edges[2]), Math.max(was[3], edges[3])]);
    };
    const ink = liftedPrimitives(primitives[index]!, bagMotion(undefined, bags[index], 1), SITE_SETTINGS.fontSize * staged.scale * 2);
    for (const primitive of ink) {
      if (primitive.kind === "path" && primitive.dataPath !== null) grow(owners[index]!.get(primitive.at?.[0] ?? ""), pathBounds(primitive));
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
      if (region.style === "rule") region.label = ruleLabel(turn.get(region.key));
    }
  });
  // What each state's box is named on each turn, by the frame the turn draws
  // the terms of (`stateLabels`).
  const named = stateLabels(semanticFrames);
  regions.forEach((turn, index) => {
    const names = named[laidAs[index]!]!;
    for (const region of turn) region.label = names.get(region.key) ?? region.label;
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
  // width is the width of the NOMINAL stage. Sampling belongs to an export:
  // charging its pixel budget here made a workspace program smaller whenever
  // its file gained frames, without changing anything the program draws.
  // [measured 2026-09-29T16:56:50+10:00: ai-tmp/ai-block-room-helper-before.json,
  // collapse's 1740.3-unit stage rendered at 682 pixels instead of 1566]
  const width = Math.max(1, roundHalfEven((paced.width * staged.stage[2]) / STAGE_WIDTH));
  const height = Math.max(1, roundHalfEven((width * canvas[3]) / canvas[2]));

  // Each turn's bindings and the copies it carries out of a space, and the
  // values and stored atoms it tries against a pattern that refuses them, each
  // carried out to that pattern and back as its own glyph.
  const probes: RouteRecord[][] = [];
  // Routed over each turn as written, as the graph lane routes over its
  // frames: a parked turn holds its values where the bound turn draws them, so
  // a hole is found where it is written only before they are parked, and
  // recursive's `$_1`, written at the bound place of the run its tail takes,
  // was routed into the run's block and the tail into nothing [measured
  // 2026-10-01T16:26:30+10:00: ai-tmp/ai-probe-routes2.mjs on 9469e18, fitted
  // carry recursive turn 2].
  const substitutions: RouteRecord[][] = semanticFrames.map((semantic, index) => {
    const framePrimitives = (written[index] ?? primitives[index]) as Primitive[];
    const currentNodes: DrawnNode[] = [];
    for (const primitive of framePrimitives) {
      if (primitive.kind !== "text") continue;
      const parts = primitive.at;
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
      const parts = primitive.at;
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
    const fetched = fetchGroups(semantic, semanticFrames[index + 1]);
    probes.push(probeGroups(semantic).flatMap((group) => probing(geometryRecords([group], currentNodes, {
      motion,
      tokenSurface: "blocks",
      drawing: () => blockBindingDrawing(framePrimitives, group.from, (group.bindings[0] as { path: readonly number[] }).path),
    }))));
    return geometryRecords([...bindingGroups(semantic), ...fetched], currentNodes, {
      motion,
      targetFills,
      tokenSurface: "blocks",
      drawing: (cell, path, later, run) => blockBindingDrawing(later ? future : framePrimitives, cell, path, run),
      lambdaAround: lambdaAround(semantic),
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
  const routed: RouteRecord[][] = substitutions.map((each, index) => [
    ...each.map((record) => ({ ...record, phase: "transfer" })),
    ...(probes[index] ?? []),
  ]);
  substitutions.forEach((each, index) => {
    if (index === 0 || each.length === 0) return;
    (routed[index - 1] as RouteRecord[]).push(
      ...each.filter((record) => record.into !== record.cell).map((record) => ({ ...record, phase: "source" })),
    );
  });

  const arrivals = semanticFrames.map((semantic, index): BlockArrival | null => {
    if (index === 0) return null;
    const before = primitives[index - 1]!, after = primitives[index]!;
    const cells = cellsOf(semantic), offset = semantic.focus?.[0] ?? 0;
    const born = new Set(bags[index]?.born.map(one => one.cell));
    const carries = stepCarries(semanticFrames[index - 1], semantic).filter(([fromCell, from, cell, at, whole]) =>
      whole && !born.has(cell) && (fromCell !== cell || from.join() !== at.join()) &&
      (semantic.lit.length > 0 || semantic.redexes.some(([head, path]) => cells[offset + head] === cell && path.join() === at.join())));
    const sources = new Map<Slot, readonly (string | number)[]>();
    const slots = carries.flatMap(([fromCell, from, cell, at]): Slot[] => {
      if (slotBounds(before, cell, at) !== null) {
        const slot: Slot = [cell, at];
        sources.set(slot, [fromCell, ...from]);
        return [slot];
      }
      // A case's row shifts when the consumed key leaves. The enclosing
      // block's identity locates the slot before that structural renumbering.
      for (let depth = at.length - 1; depth >= 0; depth--) {
        const parent = after.find(one => one.key === `b:${pathKey([cell, ...at.slice(0, depth)])}`);
        const previous = parent === undefined ? undefined : before.find(one => one.kind === "path" && one.identity === parent.identity);
        const path = previous === undefined ? null : previous.at;
        if (path === null) continue;
        const old = [...path.slice(1).map(Number), ...at.slice(depth)];
        if (slotBounds(before, path[0]!, old) !== null) {
          const slot: Slot = [path[0]!, old, at, undefined, cell];
          sources.set(slot, [fromCell, ...from]);
          return [slot];
        }
      }
      return [];
    });
    slots.push(...routed[index - 1]!.filter(record => record.phase === "transfer" && record.drawing && record.landingCell !== undefined).map(recordSlot));
    if (slots.length === 0) return null;
    const fits = slots.filter(slot => before.some(one => one.kind === "text" && one.role === "variable" &&
      JSON.stringify(one.at) === JSON.stringify(slotPrefix(slot).map(String))) || slot[4] !== undefined &&
      routed[index - 1]!.some(record => record.phase === "transfer" && slotKey(recordSlot(record)) === slotKey(slot)));
    const bodies = slots.filter(slot => !fits.includes(slot));
    const retained = new Set(after.map(one => JSON.stringify([one.kind, one.key, one.identity])));
    const emptied = before.filter(one => slots.some(slot => beneath(one.at ?? [], slotPrefix(slot))) ||
      !carries.some(([cell, at]) => beneath(one.at ?? [], [cell, ...at])) ||
      retained.has(JSON.stringify([one.kind, one.key, one.identity])));
    return { parked: landedPrimitives(emptied, after, fits), slots: fits, bodies, sources };
  });

  const samples = [...transitionSamples(paces, holdMs)];
  return {
    count: 1 + samples.length,
    drawings: paces.map((pace) => pace.drawings),
    bags,
    rewrites,
    promotions,
    active: semanticFrames.map(frame => frame.kind === "query" || frame.kind === "answer" ? new Set<string>() : focusSlots(frame)),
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
    laidAs,
    held: marks,
    scale: staged.scale,
    lit: semanticFrames.map(litPlaces),
    regions,
    belts,
    views,
    whole: [whole.x, whole.y, whole.width, whole.height],
    places: owners,
    parents,
    margins,
    routed,
    arrivals,
  };
}

/**
 * A hole a value lands in: the cell it is drawn in, its path there, and where
 * the value stands once landed, at `landed` for `run` siblings where a rest
 * pattern's run fills it, in the cell `landsIn` where a copy a `match` takes
 * lands in an alternative of its own, and the hole itself where none is given.
 */
type Slot = readonly [
  cell: string,
  at: readonly number[],
  landed?: readonly number[] | undefined,
  run?: number | undefined,
  landsIn?: string | undefined,
];

/** The one key a slot is known by in a map. */
const slotKey = ([cell, at]: Slot): string => JSON.stringify([cell, at]);

/** A slot's path among the structural paths primitives are keyed by. */
const slotPrefix = ([cell, at]: Slot): readonly (string | number)[] => [cell, ...at];

/** Where a slot's value stands once landed: its cell, place and run. */
const landedSpan = ([cell, at, landed, run, landsIn]: Slot): readonly [string, readonly number[], number | undefined] =>
  [landsIn ?? cell, landed ?? at, run];

/** The primitives at or under where a slot's value stands once landed, in drawing order. */
const landedIn = (primitives: readonly Primitive[], slot: Slot): readonly Primitive[] => {
  const [cell, at, run] = landedSpan(slot);
  return primitivesUnderSpan(primitives, [cell], at, run);
};

/**
 * The room the subtree at a slot is laid out in, as [left, top, right,
 * bottom]: its backing where it has one, a hole's pill or a form's block, and
 * a bare leaf's hit box, which is the room the layout gave it. Both start at
 * the slot's left edge. Measured by the pill a binding drawing gives a bare
 * leaf, half a unit wider each side, a value landed half a unit right of where
 * the bound turn draws it and slid back at the bind step.
 * Time: O(d + k) after the array's path index, d the path's depth and k the
 * primitives standing at it.
 */
function slotBounds(primitives: readonly Primitive[], cell: string, at: readonly number[]): Bounds | null {
  let hit: Bounds | null = null;
  for (const primitive of primitivesAt(primitives, [cell, ...at])) {
    if (primitive.kind === "path") return pathBounds(primitive);
    if (primitive.kind === "hit") hit = [primitive.x, primitive.y, primitive.x + primitive.w, primitive.y + primitive.h];
  }
  return hit;
}

/**
 * The room a span is laid out in: the one subterm's, or the box round every
 * sibling of a run; null where any is not drawn, and for a run of none.
 * Time: O(P·r) in the primitives drawn and the run's r siblings.
 */
function spanBounds(primitives: readonly Primitive[], [cell, at, run]: readonly [string, readonly number[], number | undefined]): Bounds | null {
  const rooms = spanPaths(at, run).map((one) => slotBounds(primitives, cell, one));
  if (rooms.length === 0 || rooms.some((room) => room === null)) return null;
  const held = rooms as Bounds[];
  return [
    Math.min(...held.map(([left]) => left)),
    Math.min(...held.map(([, top]) => top)),
    Math.max(...held.map(([, , right]) => right)),
    Math.max(...held.map(([, , , bottom]) => bottom)),
  ];
}

/**
 * A turn's primitives with each hole's replaced by the value that fills it, as
 * the bound turn draws that value, uniformly contained in the hole's rectangle:
 * what a transfer shows at rest. A hole the bound turn cannot draw a
 * value for keeps its own primitives. The values stand at their places in the
 * bound turn, so every other part of an expression a gap is written in stands
 * at its place there too (src/regions.ts `boundPath`), and one written in no
 * place of the bound turn, a cons cell's `cons`, half a place before the
 * first: kept at its written place, recursive's `cons` shared [h2~m0,1,3,0]
 * with the 1 parked where the bound turn draws it, and the hole the 1 was
 * carried into took the `cons` into its own ink [measured
 * 2026-10-01T16:05:46+10:00: ai-tmp/ai-probe-step-start.mjs on f8df247, fitted
 * carry recursive step 2].
 * Time: O(P·H), P primitives and H paths covered by the holes and sibling runs.
 */
function landedPrimitives(current: readonly Primitive[], future: readonly Primitive[], holes: readonly Slot[]): Primitive[] {
  // The gaps the holes write, per cell, as src/regions.ts gapsIn reads them.
  const gaps = new Map<string, Map<string, Gap>>();
  for (const [cell, at, landed, run] of holes) {
    if (run === undefined || landed === undefined || at.length === 0) continue;
    const written = gaps.get(cell) ?? new Map<string, Gap>();
    written.set(JSON.stringify(at.slice(0, -1)), { index: at.at(-1)!, run, shift: at.at(-1)! - landed.at(-1)! });
    gaps.set(cell, written);
  }
  const output: Primitive[] = [];
  const placed = new Set<string>();
  for (const primitive of current) {
    const path = primitive.at ?? [];
    const matching = holes.filter(slot => beneath(path, slotPrefix(slot)));
    if (matching.length === 0) {
      const written = path.length === 0 ? undefined : gaps.get(path[0]!);
      if (written === undefined) {
        output.push(primitive);
        continue;
      }
      // Its key names its place as `at` does, so both move.
      const bound = [path[0]!, ...boundPath(path.slice(1).map(Number), written).map(String)];
      output.push({ ...primitive, at: bound, key: primitive.key.replace(/\[[^\]]*\]/, pathKey(bound)) });
      continue;
    }
    for (const hole of matching) {
      const key = JSON.stringify(hole);
      if (placed.has(key)) continue;
      const [cell, at] = hole;
      const value = landedSpan(hole);
      const was = slotBounds(current, cell, at);
      const now = spanBounds(future, value);
      if (was === null || now === null) {
        output.push(primitive);
        continue;
      }
      placed.add(key);
      output.push(...fitBlockInk(landedIn(future, hole), now, was));
    }
  }
  return output;
}

/**
 * Every hole the values setting out on a turn land in, each once: a value
 * landing in the hole's own cell, which stands in the hole at the end of the
 * turn. A copy a `match` lands in another alternative lands in the turn after.
 */
function landingSlots(records: readonly RouteRecord[]): Slot[] {
  const slots = new Map<string, Slot>();
  for (const record of records) {
    if (record.phase !== "transfer" || !record.drawing || record.into === undefined || record.targetPath === undefined) continue;
    if (record.landingCell !== undefined) continue;
    const slot = recordSlot(record);
    slots.set(slotKey(slot), slot);
  }
  return [...slots.values()];
}

/** The hole a route lands in, and where its value stands once landed. */
function recordSlot(record: RouteRecord): Slot {
  return [
    record.into as string,
    record.targetPath as readonly number[],
    record.landingPath ?? record.targetPath,
    record.landingRun,
    record.landingCell,
  ];
}

/**
 * Where a hole a value is travelling into is drawn at `layout` of its step,
 * and where the value lands in it: moved only as far as the hole's slot has
 * moved between the turn before and this one, by its centre. A uniform fit
 * may leave room on either axis; that inset is not movement of the slot.
 * `x` and `y` are where the fitted value's first glyph lands,
 * `hole` the hole's extent;
 * `dx` and `dy` how far the hole has moved by `layout`, and `fullDx` and
 * `fullDy` how far it moves over the whole step.
 */
function landing(
  before: readonly Primitive[],
  after: readonly Primitive[],
  slot: Slot,
  layout: number,
): {
  readonly dx: number;
  readonly dy: number;
  readonly fullDx: number;
  readonly fullDy: number;
  readonly x: number;
  readonly y: number;
  readonly hole: Bounds;
  readonly drawing: NonNullable<ReturnType<typeof blockBindingDrawing>>;
} | null {
  const [cell, at] = slot;
  const value = landedSpan(slot);
  const was = slotBounds(before, cell, at);
  const now = spanBounds(after, value);
  if (was === null || now === null) return null;
  const fullDx = slot[4] === undefined ? (now[0] + now[2] - was[0] - was[2]) / 2 : 0;
  const fullDy = slot[4] === undefined ? (now[1] + now[3] - was[1] - was[3]) / 2 : 0;
  const dx = fullDx * layout;
  const dy = fullDy * layout;
  const hole: Bounds = [was[0] + dx, was[1] + dy, was[2] + dx, was[3] + dy];
  const drawing = blockBindingDrawing(fitBlockInk(landedIn(after, slot), now, hole), ...value);
  if (drawing === null) return null;
  return {
    dx,
    dy,
    fullDx,
    fullDy,
    x: drawing.x,
    y: drawing.y,
    hole,
    drawing,
  };
}

/** The copy's cover opens the hole; reflow materializes the fitted ink beneath the copy. */
interface Opening {
  readonly opened: number;
  readonly materialized: number;
}

/**
 * Each hole a value is travelling into opens as far as the value's copy covers
 * it and no faster than a third a drawing (`opened`), measured on flights found
 * over the holes held whole, so a hole stands as it rests until its value
 * reaches it and is open under the value a drawing or two after it lands, and
 * open by the step's end. The fitted copy remains whole through arrival; its
 * keyed ink materializes during the following reflow.
 * Time: O(p·R + p·k), p flights, R route records and k the primitives a copy is drawn as.
 */
function openings(
  plan: BlockPlan,
  sample: TransitionSample,
  flying: readonly SubstitutionPlacement[],
  whole: readonly Primitive[],
): Map<string, Opening> {
  const after = plan.routed[sample.index]!;
  const left = (1 - sample.amount) * plan.drawings[sample.index - 1]!;
  const holes = new Map<string, Opening>();
  for (const placement of flying) {
    const record = after.find((one) =>
      one.phase === "transfer" && one.drawing && one.targetKey === placement.targetKey && one.sourceKey === placement.sourceKey);
    if (record?.into === undefined || record.targetPath === undefined) continue;
    const key = slotKey([record.into, record.targetPath]);
    const hole = slotBounds(whole, record.into, record.targetPath);
    const held = holes.get(key);
    holes.set(key, {
      // Dependency scheduling can leave a final hop a rounding below one; its
      // variable is open by the completed transition all the same (`left`).
      opened: Math.max(held?.opened ?? 0, hole === null ? giveWay([0], left) : opened(placement, hole, interpolateCarry, left)),
      materialized: 0,
    });
  }
  return holes;
}

/**
 * A step's drawn primitives with each hole its values are travelling into
 * drawn as it stood before the step, whole, moved only as far as its slot's
 * centre has moved by `layout`: the hole is there until its value
 * has landed inside it, which the overlay draws (`landing`), and its
 * name leaves it as it opens, as far as the value covers it. A glyph
 * the value agrees with, spelled alike at the same place under the landing, a
 * constant of a pattern a `match` lays a copy over, stays as the hole opens,
 * as the graph lane keeps its node (`openedBy` in src/frames.ts). On landing
 * the travelling copy stays opaque. During reflow the old hole retires and
 * the fitted block rises beneath that copy, without a separate handover beat.
 * Time: O(P + H d + S log S), P frame primitives, H holes d deep and S slot
 * primitives including overlaps, after each array's path index. Space: O(P + S).
 */
function holdingHoles(
  before: readonly Primitive[],
  after: readonly Primitive[],
  drawn: readonly Primitive[],
  slots: readonly Slot[],
  layout: number,
  opening: ReadonlyMap<string, Opening>,
  future: readonly Primitive[],
): Primitive[] {
  const held = new Map<string, Primitive[]>();
  const variables = new Set(before.filter(p => p.kind === "text" && p.role === "variable").map(p => p.key.slice(2)));
  for (const slot of slots) {
    const next = slot[4] === undefined ? after : future;
    const moved = landing(before, next, slot, layout);
    const dx = moved?.dx ?? 0;
    const dy = moved?.dy ?? 0;
    const toGo = dx - (moved?.fullDx ?? 0);
    const down = dy - (moved?.fullDy ?? 0);
    const { opened, materialized } = opening.get(slotKey(slot)) ?? { opened: 0, materialized: 0 };
    // Each glyph and backing of the landing by its place under the landing, to
    // tell a part of the hole the value agrees with from one it opens. A run of
    // siblings lands as a splice: it replaces the gap `(:seg $v)` whole and no
    // part of the gap stands for any one sibling, so nothing corresponds, every
    // part of the gap opens, its surfaces included, and none turns into a
    // value's surface. Paired by place instead, the gap's backing and its
    // variable's pill found nothing and stood at full strength under the
    // landed run to the end of the step [measured 2026-10-01T01:04:36+10:00:
    // ai-tmp/ai-probe-planturns.mjs and ai-probe-region.mjs on the tour's step
    // 30, drawings 880 to 902].
    const splice = slot[3] !== undefined;
    const [, landAt] = landedSpan(slot);
    const landed = splice ? [] : landedIn(next, slot);
    const lands = new Map(landed.filter((primitive) => primitive.kind === "text").map((primitive) =>
      [(primitive.at ?? []).slice(1 + landAt.length).join("."), primitive] as const));
    const backings = new Map(landed.filter(primitive => primitive.kind === "path" && primitive.key.startsWith("b:")).map(primitive =>
      [(primitive.at ?? []).slice(1 + landAt.length).join("."), primitive] as const));
    const opens = (primitive: Primitive): boolean => splice ? primitive.kind !== "hit" :
      primitive.kind === "text" && lands.get((primitive.at ?? []).slice(1 + slot[1].length).join("."))?.text !== primitive.text;
    const was = primitivesUnder(before, slotPrefix(slot)).flatMap((primitive): Primitive[] => {
      const relative = (primitive.at ?? []).slice(1 + slot[1].length).join(".");
      const value = lands.get(relative);
      const backing = backings.get(relative);
      // As the variable opens, its surface leaves with its name while its
      // value's surface arrives beneath it. The palette's pair is reversed for coloured block
      // glyphs (a number is blue on DARK); orange remains the binding outline.
      const bound = primitive.kind === "path" && variables.has(primitive.key.slice(2)) &&
        (backing !== undefined || value && value.role !== "variable");
      const moved = {
        ...primitive,
        x: primitive.x + dx, y: primitive.y + dy, tx: primitive.tx + dx, ty: primitive.ty + dy,
        opacity: primitive.opacity * (opens(primitive) ? 1 - opened : 1),
      };
      return bound ? [
        { ...moved, identity: `${moved.identity}${BOUND}`,
          fill: backing?.fill ?? glyphBacking(value!), stroke: ROLE_STYLES.variable.fill,
          opacity: moved.opacity * opened },
        { ...moved, opacity: moved.opacity * (1 - opened) },
      ] : [moved];
    });
    const now = (slot[4] === undefined ? landedIn(after, slot) : []).map((primitive) => ({
      ...primitive,
      x: primitive.x + toGo, y: primitive.y + down, tx: primitive.tx + toGo, ty: primitive.ty + down,
    }));
    // Pair agreed pattern parts once. During reflow, an incoming glyph already
    // has the copy's fitted geometry: interpolate only its strength, or a bare
    // value and its copy paint at different sizes. An outline or surface
    // closes from the hole's room onto the value's as the value materializes,
    // as the transition morphs any pair: taking the fitted outline at once
    // dropped the state example's [h1] backing from a stroke of 1 to 0.826
    // within the first instant of the reflow [measured
    // 2026-10-01T14:24:22+10:00: ai-tmp/ai-probe-step-start.mjs on f78f734,
    // fitted carry state step 7]. The hole keeps its geometry during flight,
    // before materialization starts.
    const arriving = new Map(now.map(primitive => [primitive.key, primitive]));
    const materializing = interpolateBlocks(was, now, materialized, 1 - materialized).map(primitive => {
      const fresh = arriving.get(primitive.key);
      return materialized > 0 && primitive.kind === "text" && fresh?.kind === "text" &&
        fresh.identity === primitive.identity && fresh.text === primitive.text
        ? { ...fresh, opacity: primitive.opacity } : primitive;
    });
    held.set(slotKey(slot), [
      ...materializing,
      ...was.filter(p => p.kind === "hit").map(p => ({ ...p, opacity: p.opacity * (1 - materialized) })),
      ...now.filter(p => p.kind === "hit").map(p => ({ ...p, opacity: p.opacity * materialized })),
    ].filter(primitive => primitive.opacity > 0));
  }
  // Each drawn primitive's first slot, in the slots' order, that it stands in
  // or under where that slot's value lands.
  // Each part's first slot, in the slots' order: a part of the hole found
  // where it stands in the turn before, a part of what lands found where it
  // stands in the turn it lands in, and the drawn ink, which holds parts of
  // both, read by who each part is (`named`). A pattern and its bound term
  // count places differently once a cons cell or a gap mid-expression is
  // written in it, and read by place in the drawn ink, recursive's run, at
  // the bound place where `$_1` is written, was taken into `$_1`'s slot and
  // never drawn [measured 2026-10-01T16:25:56+10:00: ai-tmp/ai-trace-hold.mjs
  // on 9469e18, fitted carry recursive step 3].
  const owner = new Map<string, Slot>();
  for (const slot of slots) {
    for (const primitive of [...primitivesUnder(before, slotPrefix(slot)), ...landedIn(slot[4] === undefined ? after : future, slot)]) {
      if (!owner.has(named(primitive))) owner.set(named(primitive), slot);
    }
  }
  const output: Primitive[] = [];
  const placed = new Set<string>();
  for (const primitive of drawn) {
    const slot = owner.get(named(primitive));
    if (slot === undefined) {
      output.push(primitive);
      continue;
    }
    if (placed.has(slotKey(slot))) continue;
    placed.add(slotKey(slot));
    output.push(...(held.get(slotKey(slot)) ?? []));
  }
  for (const slot of slots) if (!placed.has(slotKey(slot))) output.push(...(held.get(slotKey(slot)) ?? []));
  return output;
}

/**
 * Reflow the enclosing expression, then restore each landed value's natural
 * size about the moving slot centre. A contracting slot constrains its value
 * throughout; expansion waits until the layout has made room on both sides.
 * Time: O(P log P + H d + K), P primitives, H slots d deep and K primitives
 * under their landings, after each array's path index. Space: O(P + H).
 */
function settleLandings(before: readonly Primitive[], after: readonly Primitive[], slots: readonly Slot[], amount: number,
  curve: ProgressCurve): readonly Primitive[] {
  const layout = curve.at(Math.min(1, amount * 2)), restore = curve.at(Math.max(0, amount * 2 - 1));
  // Incompatible backing paths crossfade over this reflow, with complementary
  // strengths. The ordinary early-departure clock would erase one outline
  // before the other filled it during this shorter geometry interval.
  const drawn = interpolateBlocks(before, after, layout, 1 - layout);
  const fitted = new Map<Slot, readonly Primitive[]>();
  for (const slot of slots) {
    const was = spanBounds(before, landedSpan(slot)), now = spanBounds(after, landedSpan(slot));
    if (was === null || now === null) continue;
    const dimensions = [0, 1].map(axis => {
      const old = was[axis + 2]! - was[axis]!, full = now[axis + 2]! - now[axis]!;
      return Math.min(old + (full - old) * layout, old + (full - old) * restore);
    });
    const centres = [0, 1].map(axis =>
      ((was[axis]! + was[axis + 2]!) * (1 - layout) + (now[axis]! + now[axis + 2]!) * layout) / 2);
    const room: Bounds = [centres[0]! - dimensions[0]! / 2, centres[1]! - dimensions[1]! / 2,
      centres[0]! + dimensions[0]! / 2, centres[1]! + dimensions[1]! / 2];
    fitted.set(slot, fitBlockInk(landedIn(after, slot), now, room));
  }
  // Each drawn primitive's first fitted slot, in the slots' order, whose value it lands under.
  const slotOf = new Map<Primitive, Slot>();
  for (const slot of slots) {
    if (!fitted.has(slot)) continue;
    for (const one of landedIn(drawn, slot)) if (!slotOf.has(one)) slotOf.set(one, slot);
  }
  const placed = new Set<Slot>();
  return drawn.flatMap(one => {
    const slot = slotOf.get(one);
    if (slot === undefined) return [one];
    if (placed.has(slot)) return [];
    placed.add(slot);
    return [...fitted.get(slot)!];
  });
}

/** Each keyed carry keeps one similarity transform while the enclosing ink retires.
 * Time: O(P + H d + K + C), P primitives, H arrivals d deep, K primitives
 * under them and C carried path coordinates, after each array's path index.
 */
function flyLandings(before: readonly Primitive[], parked: readonly Primitive[], slots: readonly Slot[], amount: number,
  surrounding: readonly Primitive[] = interpolateBlocks(before, parked, amount),
  origins?: ReadonlyMap<Slot, readonly (string | number)[]>): readonly Primitive[] {
  const fitted = new Map<string, Primitive>();
  for (const slot of slots) {
    const origin = origins?.get(slot);
    const departing = origin === undefined ? before : primitivesUnder(before, origin);
    const carried = new Set(departing.map(one => `${one.kind}:${one.identity || one.key}`));
    const target = landedIn(parked, slot).filter(one =>
      origin === undefined || carried.has(`${one.kind}:${one.identity || one.key}`));
    const identities = new Set(target.map(one => `${one.kind}:${one.identity || one.key}`));
    const source = departing.filter(one => identities.has(`${one.kind}:${one.identity || one.key}`));
    for (const one of interpolateCarry(source, target, amount)) fitted.set(one.key, one);
  }
  // A carried subtree is one paint group. Sorting all its children among the
  // stationary tree's depths lets a foreign orange hole cover its backing
  // but remain under its blue number while it crosses that hole.
  const identities = new Set([...fitted.values()].map(one => `${one.kind}:${one.identity || one.key}`));
  return [...surrounding.filter(one => !identities.has(`${one.kind}:${one.identity || one.key}`)), ...fitted.values()];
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
 *
 * A hole left lit as its value materializes is outlined in `lit` rather than
 * among the primitives, so the renderer draws it over what travels.
 */
function withoutOutgoingHoles(
  motion: SubstitutionMotion,
  framePrimitives: readonly Primitive[],
  previous: readonly RouteRecord[],
  following: readonly RouteRecord[],
  placements: readonly SubstitutionPlacement[],
): { readonly primitives: Primitive[]; readonly lit: Primitive[] } {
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
  const outlined: Primitive[] = [];
  for (const primitive of framePrimitives) {
    if (departed.has(primitive.key)) continue;
    if (backing.has(primitive.key)) {
      const glow = glows.get(primitive.key) ?? 0;
      if (glow > 0) {
        outlined.push({
          ...primitive,
          key: `${primitive.key}:glow`,
          identity: `${primitive.identity}:glow`,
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
  for (const primitive of output) {
    if (primitive.kind !== "path") continue;
    const light = lit.get(primitive.key.replace("b:", "t:"));
    if (light === undefined) continue;
    outlined.push({ ...primitive, key: `${primitive.key}:source`, identity: `${primitive.identity}:source`, fill: "none", stroke: HIGHLIGHT,
      strokeWidth: motion.targetStrokeWidth, opacity: primitive.opacity * light, dataPath: null });
  }
  return { primitives: output, lit: outlined };
}

/** Map the room a turn asks for onto the stage. */
function cameraFor(
  stageWidth: number,
  view: ViewBox,
): readonly [number, number, number] {
  const scale = stageWidth / Math.max(1e-6, view[2]);
  return [scale, -view[0] * scale, -view[1] * scale];
}

/**
 * One drawing, from everything that goes on it: the boxes, the blocks, then
 * what the bindings carry and the routes they travel, and over them the
 * yellow each binding lights, `lit` among it, so a value arriving is seen
 * inside the border it lands in [reported 2026-09-27: "the yellow border
 * should be on top, and THEN fade out"]. A route to or from a glyph ends on
 * the block drawn round it.
 */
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
  onPrimitives?: (primitives: readonly Primitive[], values: readonly Primitive[]) => void,
  lit: readonly Primitive[] = [],
  motions: readonly BagMotion[] = [],
  idPrefix = "",
): MarkupBranch {
  const motion = plan.motion;
  const targetPaths = new Map<string, number>();
  for (const placement of placements) {
    const path = placement.targetKey.replace("t:", "b:");
    targetPaths.set(path, Math.max(targetPaths.get(path) ?? 0, placement.targetOpacity));
  }
  const strokes: Primitive[] = [...lit];
  const glyphs = new Map<string, Primitive>();
  const backings = new Map<string, Primitive>();
  for (const primitive of framePrimitives) {
    if (primitive.kind === "text") glyphs.set(primitive.key, primitive);
    if (primitive.kind === "path") backings.set(primitive.key, primitive);
    const glow = targetPaths.get(primitive.key);
    if (glow === undefined || glow <= 0) continue;
    const bare = primitive.stroke === "" || primitive.stroke === "none";
    const base = bare ? 0 : primitive.strokeWidth;
    strokes.push({
      ...primitive,
      key: `${primitive.key}:lit`,
      identity: `${primitive.identity}:lit`,
      fill: "none",
      stroke: HIGHLIGHT,
      strokeWidth: base + (motion.targetStrokeWidth - base) * glow,
      opacity: primitive.opacity * glow,
      dataPath: null,
    });
  }
  const outlineAt = (key: string): Point[] | undefined => {
    const glyph = glyphs.get(key);
    const backing = backings.get(key.replace("t:", "b:"));
    const silhouette = glyph === undefined || backing === undefined ? null : blockSilhouette(backing, glyph.x, glyph.y);
    return silhouette === null ? undefined : silhouettePoints(silhouette);
  };
  const bags = blockBags(motions, framePrimitives, SITE_SETTINGS.fontSize * plan.scale * 2);
  const bagAt = new Map(bags.map(one => [one.cell, one]));
  const bagPrefix = `${idPrefix}blocks-`;
  const decoration = bagLayers(bags, bagPrefix);
  const values: Primitive[] = [];
  const overlay = decoration.over + substitutionOverlaySvg(
    placements,
    { fontSize: SITE_SETTINGS.fontSize, motion, outlineAt, interpolateInk: interpolateCarry,
      onValueInk: ink => values.push(...ink) },
  ) + primitiveSvg(strokes);
  onPrimitives?.(paintedInk(framePrimitives), paintedInk(values));
  return blockFrameMarkup(
    framePrimitives,
    plan.canvas,
    plan.width,
    plan.height,
    background,
    {
      underlay: regionsSvg(frameRegions) + (bags.length === 0 ? "" : `<defs>${bagDefs(bagPrefix)}</defs>`) + decoration.under,
      ...(bags.length === 0 ? {} : { wrap: (primitive: Primitive, svg: string) => bagWrap(svg, bagAt.get(primitive.at?.[0] ?? "")) }),
      overlay,
      furniture: traySvg(tray, SITE_SETTINGS.canvas),
      camera: cameraFor(plan.stageWidth, view),
    },
  );
}

/** Locate every witness, hatching only the outer backing of a nested block.
 * Time/space: O(P + M), primitives and marked cells.
 */
function blockBags(motions: readonly BagMotion[], primitives: readonly Primitive[], unit: number): BagDrawing[] {
  if (motions.length === 0) return [];
  const marked = new Set(motions.map(one => one.cell));
  const grouped = new Map<string, BagShape[]>();
  const lettering = new Map<string, NonNullable<BagDrawing["lettering"]>[number][]>();
  for (const p of paintedInk(primitives)) {
    const cell = p.at?.[0];
    if (p.kind !== "path" || !p.key.endsWith(":surface") || cell === undefined || !marked.has(cell)) continue;
    const bounds = lettering.get(cell) ?? [];
    bounds.push({ key: p.identity || p.key, bounds: pathBounds(p), opacity: p.opacity }); lettering.set(cell, bounds);
  }
  const paths = new Set(primitives.filter(one => one.kind === "path" && one.dataPath !== null)
    .map(one => JSON.stringify(one.at)));
  for (const primitive of primitives) {
    const path = primitive.at, cell = path?.[0];
    if (cell === undefined || !marked.has(cell) || primitive.kind === "hit") continue;
    const held = grouped.get(cell) ?? [];
    const at = atomPath(path!.slice(1));
    if (primitive.kind === "path" && primitive.dataPath !== null) held.push({
      key: JSON.stringify([primitive.kind, primitive.identity || primitive.key]), at, surface: true, opacity: primitive.opacity,
      path: primitive.path, x: primitive.tx, y: primitive.ty, bounds: pathBounds(primitive),
    });
    else if (primitive.kind === "text" && !paths.has(JSON.stringify(path))) {
      const width = tokenWidth(primitive.text, unit / (SITE_SETTINGS.fontSize * 2));
      const x = primitive.x - width / 2, y = primitive.y - unit / 2;
      held.push({ key: JSON.stringify([primitive.kind, primitive.identity || primitive.key]), at, surface: true,
        opacity: primitive.opacity, path: `M0 0H${width}V${unit}H0Z`, x, y, bounds: [x, y, x + width, y + unit] });
    }
    grouped.set(cell, held);
  }
  return motions.flatMap(one => {
    const shapes = grouped.get(one.cell);
    if (shapes === undefined || shapes.length === 0) return [];
    const depth = Math.min(...shapes.map(shape => shape.at.length));
    return [{ ...one, unit, lettering: lettering.get(one.cell) ?? [],
      shapes: shapes.map(shape => ({ ...shape, surface: shape.at.length === depth })) }];
  });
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
  onPrimitives?: (primitives: readonly Primitive[], values: readonly Primitive[]) => void,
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
  onPrimitives?: (primitives: readonly Primitive[], values: readonly Primitive[]) => void,
  camera: Camera = "turn",
  idPrefix = "",
): string {
  return serialize(blockDrawingMarkupAt(plan, sample, background, onPrimitives, camera, idPrefix));
}

/** The same drawing as keyed markup, which a page repaints only where it changed. */
export function blockDrawingMarkupAt(
  plan: BlockPlan,
  sample: TransitionSample | null,
  background?: string,
  onPrimitives?: (primitives: readonly Primitive[], values: readonly Primitive[]) => void,
  camera: Camera = "turn",
  idPrefix = "",
): MarkupBranch {
  if (sample === null) {
    const scene = blockSceneAt(plan, null, camera);
    const opening = plan.routed[0] as readonly RouteRecord[];
    const belt = plan.belts[0] ?? null;
    return renderFrame(
      plan,
      heldOutlines(plan.primitives[0]!, null, plan.held[0]!, 1, plan.scale),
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
  const motions = bagMotion(plan.bags[turn - 1], plan.bags[turn], progress);
  const before = plan.routed[turn - 1] as readonly RouteRecord[];
  const after = plan.routed[turn] as readonly RouteRecord[];
  const { primitives: interpolated, heldBefore, placements } = blockInkAt(plan, sample);
  const scene = blockSceneAt(plan, sample, camera);
  const { layout } = turnLayout(plan, turn, progress);
  const { primitives: shown, lit } = withoutOutgoingHoles(plan.motion, interpolated, before, after, placements);
  // What the step lights of its own accord, fading over the step as the graph
  // lane's glow of the form being rewritten does (`activationRedex`), and each
  // lambda a value is crossing into from outside it, as strong as the crossing
  // (`captureGlows`): each form's block stroked with the highlight a binding's
  // destination takes.
  const lights: (readonly [string, readonly number[], number])[] = [
    ...(plan.lit[turn] ?? []).map(([cell, at]) => [cell, at, activationStrength(progress)] as const),
    ...placements.flatMap((placement) => placement.captures === undefined ? [] : [
      [...placement.captures, Math.sin(Math.PI * placement.progress) * placement.opacity] as const,
    ]),
  ];
  const lighting = shown.flatMap((primitive): Primitive[] => {
    if (primitive.kind !== "path") return [];
    const parts = primitive.at;
    if (parts === null) return [];
    const at = atomPath(parts.slice(1)).join();
    const strength = Math.max(0, ...lights.filter(([cell, path]) => parts[0] === cell && path.join() === at).map(([, , one]) => one));
    if (strength <= 0) return [];
    const bare = primitive.stroke === "" || primitive.stroke === "none";
    const base = bare ? 0 : primitive.strokeWidth;
    return [{
      ...primitive,
      key: `${primitive.key}:lit`,
      identity: `${primitive.identity}:lit`,
      fill: "none",
      stroke: HIGHLIGHT,
      strokeWidth: base + (plan.motion.targetStrokeWidth - base) * strength,
      opacity: primitive.opacity * strength,
      dataPath: null,
    }];
  });
  return renderFrame(
    plan,
    heldOutlines(shown, heldBefore, plan.held[turn]!, layout, plan.scale),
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
    [...lit, ...lighting],
    motions,
    idPrefix,
  );
}

/** Whether a turn carries a value into a hole, and how far its layout has moved at `progress`: a transfer's within its first third. */
function turnLayout(plan: BlockPlan, turn: number, progress: number): { readonly transfer: boolean; readonly layout: number } {
  const transfer = plan.routed[turn]!.some((record) => record.phase === "transfer" && record.drawing);
  return { transfer, layout: transfer ? Math.min(1, progress * 3) : progress };
}

/**
 * Where each binding of a sample travels and what it is drawn as, both ends
 * anchored where `interpolated` has the value and its hole now, and a hop
 * leaving a hole going round that hole as `interpolated` draws it.
 * Time: O(p·R) record lookups for p placements and R route records, plus one
 * `landing` per landing slot and one drawing query per placement, each
 * O(d + k) after the ink's path index, d a path's depth and k the primitives
 * under it.
 */
function flights(plan: BlockPlan, sample: TransitionSample, interpolated: readonly Primitive[], geometry: readonly Primitive[]): SubstitutionPlacement[] {
  const { index: turn, amount } = sample;
  const progress = plan.progressCurve.at(amount);
  const motions = bagMotion(plan.bags[turn - 1], plan.bags[turn], progress);
  const lifts = new Map(motions.map(one => [one.cell, one.lift * SITE_SETTINGS.fontSize * plan.scale * 2]));
  const before = plan.routed[turn - 1] as readonly RouteRecord[];
  const after = plan.routed[turn] as readonly RouteRecord[];
  const aligned = alignMaterializing(
    plan.motion,
    interpolated,
    before,
    after,
    interpolateSubstitutions(before, after, amount, plan.motion),
  );
  // Where each value was carried to at the drawings before this one, which the
  // hole it lands in gives way behind (`openings`).
  const drawings = plan.drawings[turn - 1]!;
  const earlier = Array.from({ length: GIVE_WAY_DRAWINGS - 1 }, (_, back) => new Map(
    interpolateSubstitutions(before, after, Math.max(0, amount - (back + 1) / drawings), plan.motion)
      .map((one) => [routeKey(one), one] as const)));
  // Where each value setting out on this step lands, found as the holes are
  // held (`blockInkAt`), so a value lands in the hole as it is drawn.
  const { transfer, layout } = turnLayout(plan, turn, progress);
  const landings = new Map<string, NonNullable<ReturnType<typeof landing>>>();
  if (transfer) {
    for (const slot of landingSlots(after)) {
      const one = landing(plan.primitives[turn - 1]!, plan.primitives[turn]!, slot, layout);
      if (one !== null) {
        const lift = lifts.get(slot[0]) ?? 0;
        landings.set(slotKey(slot), { ...one, y: one.y - lift, hole: [one.hole[0], one.hole[1] - lift, one.hole[2], one.hole[3] - lift] });
      }
    }
  }
  return aligned.map((placement): SubstitutionPlacement => {
    if (!placement.drawing) return placement;
    const record = [...after, ...before].find(record =>
      record.targetKey === placement.targetKey && record.sourceKey === placement.sourceKey) ??
      [...after, ...before].find(record => record.targetKey === placement.targetKey);
    if (!record?.into || !record.targetPath) return placement;
    // Both ends are anchored where the value's own drawing is anchored, its
    // first glyph, as that glyph is drawn now: the frame under a binding can
    // still be moving, and a compound value has a backing rather than a glyph
    // at its own path, so looking its key up among the glyphs left its outline
    // where the block had been. A value leaving a hole another has just filled
    // leaves from where that one landed.
    const from = structuralPath(placement.sourceKey) ?? [];
    const prior = before.find(one => one.phase === "transfer" && one.drawing && one.targetKey === placement.sourceKey);
    // A forwarded value remains fitted as the next turn begins. Its source
    // silhouette follows that same reflow geometry; returning to the raw
    // route record here would abruptly shorten the arrow against a full-size
    // outline while the actual value is still small.
    const settling = prior === undefined ? null : blockBindingDrawing(geometry, ...landedSpan(recordSlot(prior)));
    const leaving = from.length === 0 ? undefined : [from[0] as string, atomPath(from.slice(1))] as const;
    const filled = leaving === undefined ? undefined : landings.get(slotKey(leaving));
    const left = filled ?? (settling === null ? undefined : { x: settling.x, y: settling.y, drawing: settling });
    // A value leaving a hole it was carried into leaves from that hole, so the
    // yellow at this end goes round the hole as it is drawn now, over the
    // orange of its binding, and not round the value inside it as a second
    // ring [reported 2026-09-30 14:02: "the circle of the 3 shouldnt be
    // highlighted"]; the hole is the slot's backing where the value landed.
    const holeAt = left === undefined ? undefined : filled !== undefined ? leaving : prior === undefined ? undefined : landedSpan(recordSlot(prior));
    const hole = holeAt === undefined ? undefined : interpolated.find(one => one.kind === "path" && one.key.startsWith("b:") &&
      one.at?.join() === [holeAt[0], ...holeAt[1]].join());
    const departure = left === undefined ? placement.drawing.source : hole === undefined ? left.drawing :
      { ...left.drawing, ring: [{ ...hole, tx: hole.tx - left.x, ty: hole.ty - left.y }] };
    // A hop taking a rest pattern's run out of the call leaves as all of it.
    const source = left ?? (record.sourceRun !== undefined
      ? blockBindingDrawing(interpolated, record.cell, record.path, record.sourceRun)
      : from.length === 0 ? null : blockBindingDrawing(interpolated, from[0] as string, atomPath(from.slice(1))));
    const origin = source === null ? {} : { originX: source.x, originY: source.y };
    const slot = recordSlot(record);
    // A copy a `match` lands in another alternative flies onto the pattern and
    // stays a copy until the turn after, where that alternative stands.
    const elsewhere = record.landingCell !== undefined;
    const landed = elsewhere ? landing(plan.primitives[turn - 1]!, plan.primitives[turn + 1] ?? [], slot, 0) ?? undefined : landings.get(slotKey(slot));
    const setting = after.some((one) =>
      one.phase === "transfer" && one.targetKey === placement.targetKey && one.sourceKey === placement.sourceKey);
    if (landed !== undefined && setting) {
      // The shared route prepares the arrow and hole, then carries the value.
      // Fitting uses that flight clock all the way to its centred endpoint;
      // the next transition reflows the enclosing block and restores the value.
      const carried = progress === 1 ? 1 : plan.progressCurve.at(placement.progress);
      const hole = blockBindingDrawing(plan.primitives[turn - 1]!, slot[0], slot[1]);
      return {
        ...placement,
        ...origin,
        drawing: { source: departure, target: landed.drawing },
        ...(hole?.outline == null ? {} : { targetOutline: silhouettePoints(hole.outline).map(([x, y]): Point =>
          [x + hole.x + landed.dx - landed.x, y + hole.y + landed.dy - (lifts.get(slot[0]) ?? 0) - landed.y]) }),
        targetX: landed.x,
        targetY: landed.y,
        progress: carried,
        earlier: earlier.map((routes) => {
          const then = routes.get(routeKey(placement));
          const at = then === undefined ? 0 : plan.progressCurve.at(then.progress);
          return at > 0 ? at : null;
        }),
        prepare: 0,
        tokenOpacity: carried > 0 ? 1 : 0,
        targetOpacity: placement.prepare,
      };
    }
    const target = blockBindingDrawing(geometry, ...landedSpan(slot));
    // Keep the fitted copy whole while reflow materializes its keyed block.
    // Once the block is opaque, both restore together as the overlay leaves.
    const landedBefore = before.some((one) =>
      one.phase === "transfer" && one.drawing && one.targetKey === placement.targetKey && one.sourceKey === placement.sourceKey);
    if (landedBefore && !setting) {
      const { copy } = handover(progress);
      const border = interpolated.find(one => one.kind === "path" && one.key.startsWith("b:") &&
        one.at?.join() === [slot[0], ...slot[1]].join());
      const outline = border === undefined || target === null ? null : blockSilhouette(border, target.x, target.y);
      return {
        ...placement,
        ...origin,
        ...(target === null ? {} : {
          targetX: target.x, targetY: target.y,
          drawing: { source: departure, target: { ...target, ink: target.ink.map(one => ({ ...one, opacity: 1 })) } },
        }),
        tokenOpacity: copy,
        prepare: 0,
        ...(outline === null ? {} : { targetOutline: silhouettePoints(outline) }),
      };
    }
    return {
      ...placement,
      ...origin,
      drawing: { ...placement.drawing, source: departure },
      ...(target === null ? {} : { targetX: target.x, targetY: target.y }),
    };
  });
}

/**
 * One interpolation supplies fitted geometry and visible keyed ink. A landed
 * overlay reads the geometry, so fading old holes never enter its value.
 */
/** What a sample of a block transition draws: fitted geometry, the visible ink, the marks held before it, and its bindings' flights. */
type SampleInk = {
  readonly geometry: readonly Primitive[];
  readonly primitives: readonly Primitive[];
  readonly heldBefore: HeldMarks;
  readonly placements: readonly SubstitutionPlacement[];
};

/**
 * The last sample each plan was asked for, its ink and its scene under each
 * camera. A frame asks for one sample several times: its drawing, the scene
 * that drawing frames, and the workspace's space handles over it, which made
 * each playback frame interpolate three times: 267 ms of scene against 536 ms
 * of drawing over 120 frames of Generate, prune and collect's blocks in
 * Chrome [measured 2026-09-30T12:04:51+10:00:
 * docs/journal/2026-09-30-each-frame-drawn-once.md]. A plan is never edited
 * once made and a sample is its turn and amount, so those are the whole key.
 */
const lastSample = new WeakMap<BlockPlan, {
  readonly index: number;
  readonly amount: number;
  ink?: SampleInk;
  readonly scenes: Map<Camera, ReturnType<typeof sceneOf>>;
}>();

/** The entry for this sample of this plan, emptied when the plan is asked for another; the opening is turn -1. */
function sampleEntry(plan: BlockPlan, sample: TransitionSample | null): NonNullable<ReturnType<typeof lastSample.get>> {
  const index = sample?.index ?? -1, amount = sample?.amount ?? 1;
  const held = lastSample.get(plan);
  if (held !== undefined && held.index === index && held.amount === amount) return held;
  const entry = { index, amount, scenes: new Map<Camera, ReturnType<typeof sceneOf>>() };
  lastSample.set(plan, entry);
  return entry;
}

function blockInkAt(plan: BlockPlan, sample: TransitionSample): SampleInk {
  const entry = sampleEntry(plan, sample);
  entry.ink ??= inkOf(plan, sample);
  return entry.ink;
}

function inkOf(plan: BlockPlan, sample: TransitionSample): SampleInk {
  const progress = plan.progressCurve.at(sample.amount);
  const { transfer, layout } = turnLayout(plan, sample.index, progress);
  const before = plan.primitives[sample.index - 1]!;
  const after = plan.primitives[sample.index]!;
  const arrival = plan.arrivals[sample.index];
  const settledSlots = transfer ? [] : landingSlots(plan.routed[sample.index - 1]!);
  const fitting = arrival !== null && arrival !== undefined && arrival.slots.length > 0;
  const base = fitting
    ? sample.amount <= .5 ? flyLandings(before, arrival.parked, arrival.slots, plan.progressCurve.at(sample.amount * 2))
      : settleLandings(arrival.parked, after, arrival.slots, sample.amount * 2 - 1, plan.progressCurve)
    : settledSlots.length > 0 ? settleLandings(before, after, settledSlots, sample.amount, plan.progressCurve)
      : interpolateBirths(before, after, plan.bags[sample.index], layout);
  const drawn = arrival?.bodies.length ? flyLandings(before, after, arrival.bodies, progress, base, arrival.sources) : base;
  // Reflow has its own geometry clock. Retired ink still leaves over the full
  // semantic transition, including while a replacement travels into its slot.
  // Otherwise a rule kept through flight loses all its opacity in a quarter step.
  const fading = arrival != null || settledSlots.length > 0 ? (() => {
    const retained = new Set(after.map(one => `${one.kind}:${one.identity || one.key}`));
    const original = new Map(before.map(one => [`${one.kind}:${one.identity || one.key}`, one.opacity]));
    return drawn.map(one => {
      const key = `${one.kind}:${one.identity || one.key}`;
      return retained.has(key) || !original.has(key) ? one : { ...one, opacity: original.get(key)! * leaving(progress) };
    });
  })() : drawn;
  // A value a carry landed last turn settles in its slot this turn on the
  // carry's own clock, parked and then restored (settleLandings, holdingHoles).
  // The redex it answers is a recorded carry, which supplies its identity, not
  // a computed value opening at the redex's head; grown as one, the slot's
  // backing blended linearly and the state example's room widened 290 to
  // 321 px before the reflow began [tested 2026-09-30T12:56:59+10:00:
  // test/block-carry-fit.test.ts, "state", bisected to bf67d12; source:
  // docs/journal/2026-09-30-computed-values-grow-at-the-redex.md].
  const rewrites = settledSlots.length === 0 ? plan.rewrites[sample.index]! : plan.rewrites[sample.index]!
    .filter(({ at }) => !settledSlots.some((slot) => {
      const [cell, landing, run] = landedSpan(slot);
      return beneathSpan(at, [cell], landing, run);
    }));
  const computed = growRewrites(before, after, fading, rewrites, progress);
  const continuous = retireIntoValues(before, after, computed, plan.promotions[sample.index]!, progress);
  // An alternative a copy a `match` took lands in rises under the copy on the
  // turn it arrives (`handover`), where it would fade in over the whole turn.
  const arriving = plan.routed[sample.index - 1]!.filter((record) =>
    record.phase === "transfer" && record.drawing && record.landingCell !== undefined && record.targetPath !== undefined);
  const risen = arriving.length === 0 ? continuous : (() => {
    const { landed } = handover(progress);
    const settled = new Map(after.map((primitive) => [primitive.key, primitive.opacity] as const));
    return continuous.map((primitive) => {
      const path = primitive.at ?? [];
      const under = arriving.some((record) =>
        beneathSpan(path, [record.landingCell as string], record.landingPath ?? record.targetPath as readonly number[], record.landingRun));
      return under && primitive.kind !== "hit" ? { ...primitive, opacity: (settled.get(primitive.key) ?? primitive.opacity) * landed } : primitive;
    });
  })();
  // A later-cell copy remains over its empty hole at the transfer endpoint;
  // putting the variable back there would flash it before the handover.
  const holes = transfer ? [...landingSlots(plan.routed[sample.index]!), ...plan.routed[sample.index]!
    .filter(record => record.phase === "transfer" && record.drawing && record.landingCell !== undefined).map(recordSlot)] : [];
  const heldWith = (opening: ReadonlyMap<string, Opening>): readonly Primitive[] => transfer
    ? holdingHoles(before, after, risen, holes, layout, opening, plan.primitives[sample.index + 1] ?? [])
    : settledSlots.length > 0
      ? holdingHoles(plan.primitives[sample.index - 2]!, continuous, risen, settledSlots, 1,
        new Map(settledSlots.map(slot => [slotKey(slot), { opened: 1, materialized: handover(progress).landed }])), [])
      : risen;
  const motions = bagMotion(plan.bags[sample.index - 1], plan.bags[sample.index], progress);
  const lift = SITE_SETTINGS.fontSize * plan.scale * 2;
  const previous = plan.held[sample.index - 1]!;
  // Retiring hole ink comes from the frame before its value travelled. Its
  // held status leaves with that ink, even though the planned landed frame
  // already gives the slot to a different identity.
  const origin = settledSlots.length === 0 ? undefined : plan.held[sample.index - 2];
  const heldBefore = origin === undefined ? previous : {
    held: new Map([...origin.held].filter(([key]) => !previous.drawn.has(key)).concat([...previous.held])),
    drawn: new Set([...origin.drawn, ...previous.drawn]),
  };
  // The stored equation gains a surface coat and outline while its copy leaves.
  // Glyphs retain their role colours and inherited backgrounds. A variable's
  // orange fill already has full strength, so only its outline lights.
  const lights = firingLights(plan.bags[sample.index - 1], plan.bags[sample.index], progress);
  const active = new Set([...plan.active[sample.index - 1]!, ...plan.active[sample.index]!,
    ...[...(plan.bags[sample.index - 1]?.fired ?? []), ...(plan.bags[sample.index]?.fired ?? [])].map(copy => copy.cell)]);
  const layer = (one: Primitive): number => {
    const cell = one.at?.[0] ?? "";
    return active.has(cell) ? 2 : lights.has(cell) ? 1 : 0;
  };
  const finished = (held: readonly Primitive[]): readonly Primitive[] => {
    const lit = lights.size === 0 ? held : held.flatMap(one =>
      one.kind !== "path" || !one.key.startsWith("b:") || !lights.has(one.at?.[0] ?? "") ? [one] :
        [one, { ...one, key: `${one.key}:firing`, identity: `${one.identity}:firing`, dataPath: null,
          fill: one.fill === SITE_SETTINGS.holeFill ? "none" : SITE_SETTINGS.outlineBlockColor,
          stroke: HIGHLIGHT, opacity: one.opacity * lights.get(one.at![0]!)! }]);
    // Stable sorting keeps each expression's internal paint order. Time:
    // O(P log P), P visible primitives; space: O(P), owned by this sample.
    const ordered = lights.size === 0 ? lit : [...lit].sort((a, b) => layer(a) - layer(b));
    return liftedPrimitives(ordered, motions, lift);
  };
  const geometry = liftedPrimitives(continuous, motions, lift);
  const whole = finished(heldWith(new Map()));
  if (!transfer) return { geometry, primitives: whole, heldBefore, placements: flights(plan, sample, whole, geometry) };
  // Each hole opens as far as its value's flight covers it, and the flights
  // drawn are found again over the ink as drawn. The two inks differ only in
  // which of a hole's surfaces is drawn and how strongly, never in where
  // anything stands, so the flights agree on every position; but a hop leaving
  // a hole goes round that hole's surface as drawn, the value's surface
  // `:bound` once it has landed. Drawn from the whole ink, the ring kept the
  // variable's surface to the end of the step and changed paint identity
  // where the next step began: no-flicker failed 130 of its 143 runs [tested
  // 2026-10-01T01:25:20+10:00: ai-tmp/ai-probe-outline.mjs, fitted carry
  // narrow, the ring [h0,1] at step 1's end and [h0,1]:bound at step 2's
  // start]. A transfer's sample holds its holes and finds its flights twice,
  // O(P log P) again.
  const primitives = finished(heldWith(openings(plan, sample, flights(plan, sample, whole, geometry), whole)));
  return { geometry, primitives, heldBefore, placements: flights(plan, sample, primitives, geometry) };
}

/** One birth geometry, with rule copies lifting before their travel beat.
 * Time: O(P log P), P primitives, including paint ordering. Space: O(P).
 */
function interpolateBirths(before: readonly Primitive[], after: readonly Primitive[], bag: BagFrame | undefined, amount: number): Primitive[] {
  const origins = birthCopies(before, after, bag);
  const firing = new Set(bag?.fired?.map(one => one.cell));
  const isFiring = (one: Primitive): boolean => firing.has(one.at?.[0] ?? "");
  if (firing.size === 0) return interpolateBlocks(origins, after, amount);
  return [...interpolateBlocks(origins.filter(one => !isFiring(one)), after.filter(one => !isFiring(one)), amount),
    ...interpolateBlocks(origins.filter(isFiring), after.filter(isFiring), firingTravel(amount))
      .map(one => ({ ...one, opacity: one.opacity * Math.min(1, amount * 2) }))];
}

/** Lift the same geometry when measuring a view and when drawing its sample. */
function liftedPrimitives(primitives: readonly Primitive[], motions: readonly BagMotion[], unit: number): readonly Primitive[] {
  if (motions.length === 0) return primitives;
  const lifts = new Map(motions.map(one => [one.cell, one.lift * unit]));
  return primitives.map(one => {
    const lift = lifts.get(one.at?.[0] ?? "") ?? 0;
    return lift === 0 ? one : { ...one, y: one.y - lift, ty: one.ty - lift };
  });
}

/** Clone each recorded parent into all its children before interpolating them.
 * Time/space: O(P + B), primitives and births; branch identity stays the child's.
 */
function birthCopies(before: readonly Primitive[], after: readonly Primitive[], bag: BagFrame | undefined): readonly Primitive[] {
  const births = new Map(bagCopies(bag).map(one => [one.cell, one]));
  if (births.size === 0) return before;
  const firing = new Set(bag?.fired?.map(one => one.cell));
  const byCell = (primitives: readonly Primitive[]): Map<string, Map<string, Primitive>> => {
    const cells = new Map<string, Map<string, Primitive>>();
    for (const primitive of primitives) {
      const path = primitive.at;
      if (path === null) continue;
      const held = cells.get(path[0]!) ?? new Map<string, Primitive>();
      held.set(`${primitive.key[0]}:${JSON.stringify(path.slice(1))}`, primitive);
      cells.set(path[0]!, held);
    }
    return cells;
  };
  const was = byCell(before), now = byCell(after);
  const identities = new Set(before.map(one => `${one.kind}:${one.identity}`));
  const retained = new Set(after.map(one => `${one.kind}:${one.identity}`));
  const root = (cell: Map<string, Primitive> | undefined): Primitive | undefined => cell?.get("b:[]") ?? cell?.get("t:[]");
  const used = new Set<Primitive>(), copies: Primitive[] = [];
  for (const fresh of after) {
    if (identities.has(`${fresh.kind}:${fresh.identity}`)) continue;
    const path = fresh.at, birth = births.get(path?.[0] ?? "");
    if (path === null || birth === undefined) continue;
    const source = was.get(birth.from), parent = root(source), target = root(now.get(birth.cell));
    if (parent === undefined || target === undefined) throw new RangeError(`bag birth ${birth.cell} has no drawn parent or child`);
    const old = source?.get(`${fresh.key[0]}:${JSON.stringify(path.slice(1))}`);
    if (old === undefined || (!morphable(old, fresh) && !(firing.has(birth.cell) && old.kind === "text"))) continue;
    if (!retained.has(`${old.kind}:${old.identity}`)) used.add(old);
    copies.push({ ...old, key: fresh.key, identity: fresh.identity, at: fresh.at });
  }
  return [...before.filter(one => !used.has(one)), ...copies];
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
  const entry = sampleEntry(plan, sample);
  const held = entry.scenes.get(camera);
  if (held !== undefined) return held;
  const scene = sceneOf(plan, sample, camera, sample === null ? null : blockInkAt(plan, sample).primitives);
  entry.scenes.set(camera, scene);
  return scene;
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
  let view = camera === "run" ? plan.whole : was.map((value, i) => value + (now[i]! - value) * travel) as unknown as ViewBox;
  const blended = interpolateRegions(plan.regions[before], plan.regions[turn], progress, travel);
  const motions = bagMotion(plan.bags[before], plan.bags[turn], progress);
  // Endpoint margins are measured from the ink including its lift, so the
  // fitted region meets the staged box as a step settles.
  const settled = sample === null || sample.amount === 1;
  const regions = drawn === null || settled ? blended : fittedRegions(plan, turn, progress, blended, drawn);
  if (camera === "turn" && drawn !== null) {
    let bounds = bagLayers(blockBags(motions, drawn, SITE_SETTINGS.fontSize * plan.scale * 2)).bounds;
    for (const region of regions) {
      if ((region.opacity ?? 1) <= .02) continue;
      const next: Bounds = [region.x, region.y, region.x + region.width, region.y + region.height];
      bounds = bounds === null ? next : [Math.min(bounds[0], next[0]), Math.min(bounds[1], next[1]),
        Math.max(bounds[2], next[2]), Math.max(bounds[3], next[3])];
    }
    if (bounds !== null) {
      // As fitViewport does for the graph, retain the zoom and pan wherever
      // they fit; a camera on the settle curve must not outrun the ink on the
      // progress curve. Its aspect stays the stage's, including while growing.
      const aspect = view[2] / view[3];
      const width = Math.max(view[2], bounds[2] - bounds[0], (bounds[3] - bounds[1]) * aspect);
      const height = width / aspect;
      view = [Math.min(bounds[0], Math.max(bounds[2] - width, view[0])),
        Math.min(bounds[1], Math.max(bounds[3] - height, view[1])), width, height];
    }
  }
  return { regions, camera: cameraFor(plan.stageWidth, view), view };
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
 * blocks are, so the fitted box meets the staged one at either end, including
 * an endpoint whose ink is raised by a birth.
 * A new copy's preceding owner is its recorded origin's box, so lifting it
 * does not stretch the destination back over its source.
 * Time: O(P + R + B) at bounded box depth, P primitives, R boxes, B copies.
 */
function fittedRegions(plan: BlockPlan, turn: number, progress: number, blended: readonly Region[], drawn: readonly Primitive[]): Region[] {
  const was = plan.places[turn - 1]!, now = plan.places[turn]!;
  const origins = new Map(bagCopies(plan.bags[turn]).map(one => [one.cell, one.from]));
  const holding = (key: string | undefined): string[] => {
    const chain: string[] = [];
    for (let at = key; at !== undefined && !chain.includes(at); at = plan.parents[at]) chain.push(at);
    return chain;
  };
  const owner = (cell: string | undefined): string | undefined => {
    if (cell === undefined) return undefined;
    const from = was.get(cell) ?? was.get(origins.get(cell) ?? ""), to = now.get(cell);
    if (from === undefined || to === undefined || from === to) return to ?? from;
    const before = new Set(holding(from));
    return holding(to).find((box) => before.has(box));
  };
  const contents = drawn
    .filter((primitive) => primitive.kind === "path" && primitive.dataPath !== null)
    .map((primitive) => [owner(primitive.at?.[0]), pathBounds(primitive), primitive.opacity] as const);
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
  const natural = blockPlan(semanticFrames, paced);
  const [width, height] = withinPixelBudget(natural.width, natural.height, natural.count);
  const plan = { ...natural, width, height };
  return {
    frames: Array.from({ length: plan.count }, (_, index) => blockDrawing(plan, index)),
    durations: [...plan.durations],
    width: plan.width,
    height: plan.height,
  };
}
