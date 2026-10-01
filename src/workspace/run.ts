/**
 * Purpose: turn a program's settled states into something a transport can play,
 *   draw one picture of it at a time, and export a whole run in a view.
 * Assumes: the settled states are one whole reduction's, in the order it
 *   settled through them, and the settings are a whole `GrapherSettings`
 *   [source 2026-09-26T23:28:42+10:00: src/workspace/service.ts, which hands
 *   `layoutOf` what `reduceWorkspace` answers].
 * Guarantees: the canvas and every export share one layout and the same stage
 *   growth. The canvas keeps its natural dimensions; an export fits those
 *   dimensions to the pixel budget for its own frame count. A still export
 *   depicts the canvas's drawing `n` [source 2026-09-29T17:21:00+10:00:
 *   drawingSize, exportSize and exportAt]. The canvas
 *   paces every step by time alone, at `step-ms` a drawing, and a file of
 *   frames paces the same steps from the same demands within `max-frames`, so
 *   no graph drawing on the canvas cuts a node in or out [tested
 *   2026-09-27T05:32:24+10:00: test/no-flicker.test.ts, every drawing of the
 *   8 catalog examples and the 16 recorded programs]. The block lane's layout
 *   retains at least one sample per semantic state even when an export budget
 *   cannot hold them [source 2026-09-29T08:04:09+10:00: src/workspace/run.ts:blockPacing].
 *   The canvas draws either lane at the moment its
 *   own timeline gives a drawing, `sampleAt` [source: src/workspace/run.ts
 *   `frameAt`, `blockAt` and `blockSceneOf`].
 *   `frameAt`, `drawingOf` and `blockAt` draw through the camera asked for:
 *   the export camera, which frames each call on everything it draws, or with
 *   `"run"` the one camera that frames the whole run and never moves, which is
 *   what the workspace draws with [tested
 *   2026-09-27T05:32:24+10:00: test/space-boxes.test.ts]. A settled drawing the
 *   workspace asks for is made once and kept; one in flight is made each time
 *   it is shown, once however often that frame asks for it or its scene
 *   [tested 2026-09-30T12:14:07+10:00: test/frame-once.test.ts]. `drawingSize` selects the
 *   dimensions owned by the chosen renderer, including the block lane's answer
 *   area, and layoutOf and restoreRun retain identical drawings across the
 *   worker boundary. [tested 2026-09-26T23:29:03+10:00: test/catalog.test.ts,
 *   test/workspace-worker.test.ts]
 *   `animationOf` draws a run in graph, blocks or side-by-side at its file's
 *   pace and the size `exportSize` gives that many frames, the side-by-side
 *   view within the pixel budget and the largest side; `scaledAnimation` sizes
 *   any animation to a render scale within the pixel budget.
 *   [tested 2026-09-27T05:32:24+10:00: test/export-views.test.ts]
 *   `exportFrame` draws any sample of a run as one picture at the view's own
 *   size, the frame a video is made of, so a video is drawn at the moments its
 *   frame rate asks for rather than a file's frames [tested
 *   2026-09-29T23:04:07+10:00: test/export-views.test.ts "a video frame is the
 *   export's own drawing", "animationTiming states the frames and length
 *   animationOf draws" and "scaledSize is the size scaledAnimation makes"];
 *   `scaledSize` is the one computation of what `scaledAnimation` makes.
 *   A run the reader has placed is drawn with its unplaced run's camera at
 *   every drawing, its graph carried rigidly under it, so a graph grabbed
 *   mid-transition moves exactly with the pointer.
 *   [tested 2026-09-27T01:19:36+10:00: test/space-placement.test.ts "a placed
 *   run is drawn with its unplaced run's camera"]
 * Fails when: there is no settled state to open on, which is a program that
 *   reduced to nothing and has no animation to play [source:
 *   src/workspace/run.ts `layoutOf`, its RangeError].
 * Decides: the frames are built ONCE for a run and the passes under them are
 *   allowed to write into them, which is what `reductionGraphFrames` promises;
 *   nothing here hands the same frames to two players [source:
 *   src/graph-frames.ts header, Guarantees].
 */

import { DEFAULT_ACTIVATION_GLOW, type ActivationGlow } from "../activation.js";
import type { Primitive } from "../blocks.js";
import {
  MAX_TOTAL_PIXELS,
  blockDrawingAt,
  blockDrawingMarkupAt,
  blockSceneAt,
  blockPlan,
  pacing,
  withinPixelBudget,
  type BlockPlan,
  type Pacing,
} from "../animation.js";
import { CANVAS_BG, PLAIN_FACE } from "../color.js";
import { STAGE_WIDTH } from "../field.js";
import {
  graphFrameMarkup,
  graphFrameSvg,
  interpolate,
  framePreparer,
  phasedRoutes,
  preparePositionedFrame,
  type Camera,
  type DrawnFrame,
  type Frame,
  type Viewport,
} from "../frames.js";
import { stepPaces, transitionSamples, type Pace, type TransitionSample } from "../gif.js";
import { serialize, type Markup } from "../markup.js";
import { reductionGraphFrames, positionGraphSpaces } from "../graph-frames.js";
import type { SpacePositions } from "../space-placement.js";
import { positionBlockSpaces } from "./spaces.js";
import type { ProgressCurve, SettleCurve } from "../motion.js";
import type { SvgAnimation } from "../raster.js";
import type { ReductionFrame } from "../reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, MAX_DIMENSION, type GrapherSettings, type OutputView } from "../settings.js";
import { GIVE_WAY_DRAWINGS, scheduleLength, type SubstitutionMotion } from "../substitution.js";
import { escapeText } from "../svg.js";
import { faceAttributes } from "../typefaces.js";
import { sampleAt, settled, type Run, type RunData } from "./model.js";
import { nudged, type Nudge } from "./nudge.js";
import { lazyMap } from "./lazy.js";

/** What a program is drawn at when its own settings say nothing else. */
export const DEFAULT_WIDTH = 720;

/**
 * What each step of a run asks for: as many hop-lengths as its bindings take,
 * read off the same phased routes `interpolate` schedules.
 */
function demandsOf(frames: readonly Frame[], motion: SubstitutionMotion): number[] {
  return frames.slice(1).map((frame, index) => scheduleLength(phasedRoutes(frames[index]!), phasedRoutes(frame), motion));
}

/**
 * How each step of a run is drawn in a medium with this many frames.
 *
 * `stepPaces` gives each step its demand in morphs and the drawings they hold:
 * the program's own frames-per-step per morph when it has one, otherwise the
 * morph time over the step time. A view that draws each drawing as it shows it
 * has no frame budget, so its sampling is set by time alone; a file of frames,
 * a GIF or a video, is held to `max-frames`. Paced by the file's budget, the
 * workspace drew factorial's thirty-one steps at eight or nine drawings a step
 * [measured 2026-09-27T04:43:00+10:00: ai-tmp/ai-probe-paces.mjs factorial].
 */
function pacesFor(demands: readonly number[], settings: GrapherSettings, maxFrames: number): Pace[] {
  return stepPaces(demands, {
    morphMs: settings.morphMs,
    stepMs: settings.stepMs,
    maxFrames,
    explicit: settings.framesPerStep ?? undefined,
  });
}

/** A run, built from the states a reduction settled through. */
export function runOf(
  semantic: readonly ReductionFrame[],
  settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
  width = DEFAULT_WIDTH,
): Run {
  return restoreRun(layoutOf(semantic, settings, width));
}

/** Attach local caches to a layout computed in either the worker or this process. */
export function restoreRun(data: RunData): Run {
  return { ...data, prepared: lazyMap(data.frames, framePreparer()),
    drawings: Array.from({ length: data.count }, () => null), blocks: null };
}

/** Compute the transferable layout once; sampled outlines stay lazy on the UI thread. */
export function layoutOf(
  semantic: readonly ReductionFrame[],
  settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
  width = DEFAULT_WIDTH,
): RunData {
  if (semantic.length === 0) {
    throw new RangeError("a program with no settled state has nothing to play");
  }
  const frames = reductionGraphFrames(semantic, settings.substitutionMotion, {
    minScale: settings.minScale,
    maxGrowth: settings.maxStageGrowth,
    cameraRelease: settings.cameraRelease,
  });
  const demands = demandsOf(frames, settings.substitutionMotion);
  const paces = pacesFor(demands, settings, Number.POSITIVE_INFINITY);
  // A drawing that had to be magnified to keep its nodes readable is laid out
  // on a larger stage, and the picture grows with it: rendering the larger
  // stage into the same pixels would put the nodes back where they were.
  const stage = frames[0]?.stage;
  const growth = stage === undefined ? 1 : stage.width / STAGE_WIDTH;
  const drawnWidth = Math.max(1, Math.round(width * growth));
  const drawnHeight = Math.max(1, Math.round(drawnWidth * 0.5));
  const durations: number[] = [Math.round(settings.holdMs)];
  for (const sample of transitionSamples(paces, settings.holdMs)) {
    durations.push(sample.duration);
  }
  return {
    semantic,
    frames,
    demands,
    paces,
    durations,
    count: durations.length,
    width: drawnWidth,
    height: drawnHeight,
    layoutWidth: width,
  };
}

/**
 * The drawing at an index, as interpolated from the settled frames either side.
 *
 * A run the reader has placed is drawn with the camera its unplaced run shows
 * at the same index: placement moves what is drawn and never the view onto it.
 * `interpolate` fits the camera round the boxes of the frames it is given, and
 * a placed run's boxes are the moved ones, so neither fitting them nor skipping
 * the fit keeps the view the reader was looking at. Placed frames used to skip
 * it, which swapped the fitted camera for the raw one as a drag began, and a
 * graph grabbed mid-transition slid under the pointer by the difference (1.6
 * units at factorial's tenth step once `separated` moved its boxes)
 * [measured 2026-09-27T01:16:01+10:00: tools/workspace-page.mjs --check on
 * e3b2cf4, the handle's move logged].
 */
function between(
  run: Run,
  sample: TransitionSample | null,
  motion: SubstitutionMotion,
  progress: ProgressCurve,
  settle: SettleCurve,
  still?: Viewport,
): DrawnFrame {
  const drawn = drawnAt(run, sample, motion, progress, settle, still);
  // A placed run's frames carry its base run's whole-run camera, so only the
  // per-turn camera needs the base run asked for it.
  if (still !== undefined || run.placement === undefined) return drawn;
  return { ...drawn, viewport: between(run.placement.base, sample, motion, progress, settle).viewport };
}

/**
 * The drawing a sample of a transition shows, or the opening one for none,
 * with its holes paced by the run's own drawings of the step (`DrawingGrid`),
 * whoever samples it: an animation paced apart from the run samples the same
 * motion.
 */
export function drawnAt(
  run: Run,
  sample: TransitionSample | null,
  motion: SubstitutionMotion,
  progress: ProgressCurve,
  settle: SettleCurve,
  still?: Viewport,
): DrawnFrame {
  if (sample === null) {
    const opening = run.prepared[0];
    if (opening === undefined) throw new RangeError("a run with no opening frame");
    return interpolate(opening, opening, 1, motion, 1, still);
  }
  const { index: step, amount } = sample;
  const first = run.prepared[step - 1];
  const second = run.prepared[step];
  if (first === undefined || second === undefined) {
    throw new RangeError(`transition ${step} is not one this run has`);
  }
  const drawings = run.paces[step - 1]?.drawings;
  const grid = drawings === undefined ? undefined : {
    earlier: Array.from({ length: GIVE_WAY_DRAWINGS - 1 }, (_, back) => progress.at(Math.max(0, amount - (back + 1) / drawings))),
    left: (1 - amount) * drawings,
  };
  return interpolate(first, second, progress.at(amount), motion, settle.at(amount), still, grid);
}

/**
 * The frame a drawing SHOWS.
 *
 * A drawing between two settled states is interpolated, and its camera and its
 * node positions are both part way between. Anything asking where a node is on
 * screen right now -- a pointer over it, a sheet of springs picking it up --
 * has to ask this rather than the settled state it is heading for, or it aims
 * at where the node will be when the step finishes.
 *
 * `camera` says what frames it; everything that turns a pointer into a place
 * on the drawing has to ask with the camera the drawing was made with.
 */
export function frameAt(run: Run, drawing: number, settings: GrapherSettings, camera: Camera = "turn"): DrawnFrame {
  return frameAtSample(run, sampleAt(run, drawing), settings, camera);
}

/**
 * The last sample each run was drawn at, under each camera, for one settings.
 * A playback frame asks for its sample to draw it and twice more for the
 * space handles over it, and each asked the transition to interpolate again
 * [measured 2026-09-30T12:04:51+10:00: docs/journal/2026-09-30-each-frame-drawn-once.md].
 * A run is never edited once made and a sample is its turn and amount, so
 * with the settings those are the whole key.
 */
const lastFrames = new WeakMap<Run, {
  readonly index: number;
  readonly amount: number;
  readonly settings: GrapherSettings;
  readonly frames: Map<Camera, DrawnFrame>;
}>();

/** The frame a sample of a transition shows, the opening one for none: what an animation paced apart from the run draws. */
function frameAtSample(run: Run, sample: TransitionSample | null, settings: GrapherSettings, camera: Camera): DrawnFrame {
  const index = sample?.index ?? -1, amount = sample?.amount ?? 1;
  let entry = lastFrames.get(run);
  if (entry === undefined || entry.index !== index || entry.amount !== amount || entry.settings !== settings) {
    entry = { index, amount, settings, frames: new Map() };
    lastFrames.set(run, entry);
  }
  const held = entry.frames.get(camera);
  if (held !== undefined) return held;
  const frame = between(
    run,
    sample,
    settings.substitutionMotion,
    settings.progressCurve,
    settings.settleCurve,
    camera === "run" ? stillOf(run) : undefined,
  );
  entry.frames.set(camera, frame);
  return frame;
}

/** The camera a run frames every turn with at once, which its layout carries on each frame. */
function stillOf(run: Run): Viewport {
  const still = run.frames[0]?.still;
  if (still === undefined) throw new RangeError("this run was laid out without a camera for the whole run, so none can frame it");
  return still;
}

/** One drawing of a run, made if it has not been made before. */
export function drawingOf(
  run: Run,
  drawing: number,
  settings: GrapherSettings,
  idPrefix: string,
  activation: ActivationGlow = DEFAULT_ACTIVATION_GLOW,
  background = "none",
  nudges: ReadonlyMap<string, Nudge> = new Map(),
  camera: Camera = "turn",
): string {
  return serialize(drawingMarkupOf(run, drawing, settings, idPrefix, activation, background, nudges, camera));
}

/** The same graph drawing as keyed markup, which a page repaints only where it changed. */
export function drawingMarkupOf(
  run: Run,
  drawing: number,
  settings: GrapherSettings,
  idPrefix: string,
  activation: ActivationGlow = DEFAULT_ACTIVATION_GLOW,
  background = "none",
  nudges: ReadonlyMap<string, Nudge> = new Map(),
  camera: Camera = "turn",
): Markup {
  const at = Math.max(0, Math.min(drawing, run.count - 1));
  const held = run.drawings[at];
  // A drawing is kept only if it is a settled one, which the view holds on
  // screen, and only in the shape the workspace asks for: through the run's own
  // camera, on the plane's background, and no node moved. A drawing in flight
  // is shown for one sample and costs about a millisecond to make again, while
  // keeping every one kept fifty kilobytes a drawing, sixty megabytes for a run
  // of factorial's length paced at step-ms [measured 2026-09-27T04:45:44+10:00:
  // ai-tmp/ai-probe-cost.mjs, 1.06 ms and 51.7 KiB a graph drawing]. A program
  // someone is dragging a node in is drawn afresh, which is what the drag needs.
  const plain = camera === "run" && background === "none" && nudges.size === 0 && settled(run, at);
  if (held !== null && held !== undefined && plain) return held;
  const frame = frameAt(run, at, settings, camera);
  const markup = graphFrameMarkup(
    nudged(frame, nudges),
    run.width,
    run.height,
    background,
    settings.substitutionMotion,
    activation,
    idPrefix,
  );
  if (plain) run.drawings[at] = markup;
  return markup;
}

/**
 * The finite sampling schedule used for block exports.
 * Every semantic state needs a sample, even when the requested file budget
 * cannot hold the run. The canvas samples this layout on demand; `animationOf`
 * separately enforces the file budget when exporting. This keeps a long native
 * run drawable without dropping states or changing the export limit.
 * [source 2026-09-29T04:42:01+10:00: src/animation.ts `blockPlan`]
 */
export function blockPacing(run: Run, settings: GrapherSettings, width = DEFAULT_WIDTH): Pacing {
  return pacing({
    width,
    paces: pacesFor(run.demands, settings, Math.max(settings.maxFrames, run.semantic.length)),
    holdMs: settings.holdMs,
    motion: settings.substitutionMotion,
    activation: settings.activationGlow,
    progressCurve: settings.progressCurve,
    settleCurve: settings.settleCurve,
    cameraRelease: settings.cameraRelease,
    minScale: settings.minScale,
    maxGrowth: settings.maxStageGrowth,
  });
}

/**
 * The same run, as blocks.
 *
 * The block lane lays a whole run out at once and then draws one frame off that
 * layout, so the plan is made the first time this lane is shown and kept. It is
 * sampled for layout by `blockPacing` and laid out at the width the run
 * was; the canvas draws it at the moment its own timeline gives each drawing,
 * as it draws the graph lane, so a drawing index means the same picture in
 * either.
 */
export function blocksOf(run: Run, settings: GrapherSettings, width = run.layoutWidth): BlockPlan {
  if (run.blocks !== null) return run.blocks as BlockPlan;
  if (run.placement !== undefined) {
    run.blocks = positionBlockSpaces(blocksOf(run.placement.base, settings, width), run.semantic, run.placement.positions, run.placement.cells);
    return run.blocks as BlockPlan;
  }
  const plan = blockPlan(run.semantic, blockPacing(run, settings, width));
  run.blocks = plan;
  return plan;
}

/**
 * One drawing of the block lane, by the same index the graph lane uses.
 *
 * With no plate by default, the way the graph lane draws on the plane: the grid
 * shows through and the region boxes are the only outline. An export asks for
 * the canvas colour instead, because a file has nothing behind it.
 */
export function blockAt(
  run: Run,
  drawing: number,
  settings: GrapherSettings,
  background = "none",
  onPrimitives?: (primitives: readonly Primitive[]) => void,
  camera: Camera = "turn",
  idPrefix = "",
): string {
  return serialize(blockMarkupAt(run, drawing, settings, background, onPrimitives, camera, idPrefix));
}

/** The same block drawing as keyed markup, which a page repaints only where it changed. */
export function blockMarkupAt(
  run: Run,
  drawing: number,
  settings: GrapherSettings,
  background = "none",
  onPrimitives?: (primitives: readonly Primitive[]) => void,
  camera: Camera = "turn",
  idPrefix = "",
): Markup {
  return blockDrawingMarkupAt(blocksOf(run, settings), sampleAt(run, drawing), background, onPrimitives, camera, idPrefix);
}

/** The block lane's region boxes and camera at a drawing, by the same index the graph lane uses. */
export function blockSceneOf(run: Run, drawing: number, settings: GrapherSettings, camera: Camera = "turn"): ReturnType<typeof blockSceneAt> {
  return blockSceneAt(blocksOf(run, settings), sampleAt(run, drawing), camera);
}

/** Each renderer's natural room, including the block belt, independent of export sampling. */
export function drawingSize(run: Run, view: "graph" | "blocks", settings: GrapherSettings): { width: number; height: number } {
  const layout = view === "blocks" ? blocksOf(run, settings) : run;
  return { width: layout.width, height: layout.height };
}

/** The room a program's drawing takes on the plane in each view, as `drawingSize` answers it for one. */
export interface Boxes {
  readonly graph: { readonly width: number; readonly height: number };
  readonly blocks: { readonly width: number; readonly height: number };
}

/** Both views' rooms at once, which is what an example records before it is ever run in a page. */
export function boxesOf(run: Run, settings: GrapherSettings): Boxes {
  return { graph: drawingSize(run, "graph", settings), blocks: drawingSize(run, "blocks", settings) };
}

/** The views a whole run is exported in: either lane alone, or both side by side, in step. */
export type ExportView = OutputView;

/** How an exported drawing is dressed. */
export interface Plate {
  /** What fills behind the drawing: a file has nothing behind it, so the canvas colour by default. */
  readonly background?: string;
  /** Put before the graph lane's ids, so two drawings in one document cannot share one. */
  readonly idPrefix?: string;
  /** Nodes a hand has moved, drawn where they were put. */
  readonly nudges?: ReadonlyMap<string, Nudge>;
}

/** Where the side-by-side view puts its two cells, and how large the whole is. */
export interface SideBySide {
  readonly cell: number;
  readonly panel: number;
  readonly gap: number;
  readonly label: number;
  readonly fontSize: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The side-by-side geometry: the graph lane in the left cell and the block lane
 * in the right, each letterboxed into a cell of the same size under a label.
 *
 * Equal cells, so neither view dominates: a graph nests tall and blocks nest
 * wide, and sizing each by its own aspect at a shared height lets the block
 * panel run away. The cells' aspect is the geometric mean of the two drawings'
 * aspects, which keeps the letterbox margin about even on either side. Every
 * part is one scale of the size the earlier grapher drew it at, a panel 340
 * high, a gap of 28, a label strip of 30 and 13-point captions, each rounded
 * and at least a pixel. The scale makes a cell as wide as the wider lane is
 * drawn, so neither drawing is shrunk to fit it, or else is the largest at
 * which the whole fits the pixel budget and the largest side, down to three
 * pixels by two, where every part is its one pixel.
 * Time: at most 53 + log2(2·W·max(1, 1/aspect)) layouts, W the wider lane's
 * width: every scale below 1/(680·max(1, aspect)) is the smallest layout, so
 * the halving starts no further than that from where the fit changes.
 * [source 2026-09-26T22:16:43+10:00: https://github.com/MesTTo/MeTTaScript/blob/424239aa0e7d1260c859325ba64dc4aa49d34e9f/packages/grapher/src/sidebyside-gif.ts#L127-L146]
 */
export function sideBySideLayout(
  graph: { width: number; height: number },
  blocks: { width: number; height: number },
  count: number,
): SideBySide {
  const aspect = Math.sqrt((graph.width / graph.height) * (blocks.width / blocks.height));
  const at = (scale: number): SideBySide => {
    const cell = Math.max(1, Math.round(340 * aspect * scale));
    const panel = Math.max(1, Math.round(340 * scale));
    const gap = Math.max(1, Math.round(28 * scale));
    const label = Math.max(1, Math.round(30 * scale));
    return {
      cell,
      panel,
      gap,
      label,
      fontSize: Math.max(8, Math.round(13 * scale)),
      width: cell * 2 + gap,
      height: label + panel,
    };
  };
  const fits = (whole: SideBySide): boolean =>
    whole.width <= MAX_DIMENSION &&
    whole.height <= MAX_DIMENSION &&
    whole.width * whole.height * Math.max(1, count) <= MAX_TOTAL_PIXELS;
  const drawn = Math.max(graph.width, blocks.width) / (340 * aspect);
  if (fits(at(drawn))) return at(drawn);
  if (!fits(at(0))) return at(0);
  // Every part grows with the scale, so whether the whole fits changes once
  // between nothing and `drawn`, and halving the interval finds where until it
  // cannot be halved.
  let fitting = 0;
  let over = drawn;
  for (;;) {
    const middle = (fitting + over) / 2;
    if (middle <= fitting || middle >= over) return at(fitting);
    if (fits(at(middle))) fitting = middle;
    else over = middle;
  }
}

/**
 * The size a run is exported at in a view: one picture, or `count` frames of
 * one animation. Every view shares its pixel budget among those frames.
 */
export function exportSize(run: Run, view: ExportView, settings: GrapherSettings, count = 1): { width: number; height: number } {
  if (view !== "side-by-side") {
    const natural = drawingSize(run, view, settings);
    const [width, height] = withinPixelBudget(natural.width, natural.height, count);
    return { width, height };
  }
  const { width, height } = sideBySideLayout(drawingSize(run, "graph", settings), drawingSize(run, "blocks", settings), count);
  return { width, height };
}

/**
 * One drawing of a run in an export view, on a plate: the picture the canvas
 * shows at `drawing`.
 */
export function exportDrawing(
  run: Run,
  drawing: number,
  view: ExportView,
  settings: GrapherSettings,
  plate: Plate = {},
): string {
  return exportAt(run, sampleAt(run, drawing), view, settings, plate, 1);
}

/**
 * Any sample of a run, or its opening for none, as one picture in an export
 * view at the size `exportSize` gives one picture: a frame of a video, which
 * draws the run at the moments its frame rate asks for.
 */
export function exportFrame(
  run: Run,
  sample: TransitionSample | null,
  view: ExportView,
  settings: GrapherSettings,
  plate: Plate = {},
): string {
  return exportAt(run, sample, view, settings, plate, 1);
}

/**
 * The picture of one sample of a transition, or of the opening for none, in an
 * export view, on a plate; `count` is how many frames the file holds.
 *
 * Side by side, the two lanes' own drawings of the same moment are nested,
 * each the document it is, in a viewport the size of its cell. Each lane's
 * filter and hatch identifiers are scoped to the plate and lane,
 * so nothing one lane names resolves to the other; and nested
 * rather than embedded as images, because an image is a document of its own
 * that would have to carry the faces again, where these share the ones the
 * whole document carries.
 */
function exportAt(
  run: Run,
  sample: TransitionSample | null,
  view: ExportView,
  settings: GrapherSettings,
  plate: Plate,
  count: number,
): string {
  const background = plate.background ?? CANVAS_BG;
  const graph = (size = exportSize(run, "graph", settings, count)): string =>
    graphFrameSvg(
      nudged(frameAtSample(run, sample, settings, "turn"), plate.nudges ?? new Map()),
      size.width,
      size.height,
      background,
      settings.substitutionMotion,
      settings.activationGlow,
      plate.idPrefix ?? "",
    );
  const blocks = (size = exportSize(run, "blocks", settings, count)): string =>
    blockDrawingAt({ ...blocksOf(run, settings), ...size }, sample, background, undefined, "turn", plate.idPrefix ?? "");
  if (view === "graph") return graph();
  if (view === "blocks") return blocks();
  const graphSize = exportSize(run, "graph", settings, count);
  const blocksSize = exportSize(run, "blocks", settings, count);
  const { cell, panel, gap, label, fontSize, width, height } =
    sideBySideLayout(drawingSize(run, "graph", settings), drawingSize(run, "blocks", settings), count);
  const caption = (x: number, said: string): string =>
    `<text x="${x}" y="${label / 2}" font-size="${fontSize}" fill="#8b949e" ` +
    `text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${escapeText(said)}</text>`;
  const lane = (x: number, size: { width: number; height: number }, drawn: string): string =>
    `<svg x="${x}" y="${label}" width="${cell}" height="${panel}" ` +
    `viewBox="0 0 ${size.width} ${size.height}">${drawn}</svg>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${background}"/>` +
    caption(cell / 2, "graph") +
    caption(cell + gap + cell / 2, "blocks") +
    lane(0, graphSize, graph(graphSize)) +
    lane(cell + gap, blocksSize, blocks(blocksSize)) +
    `</svg>`
  );
}

/**
 * A whole run in an export view, which is what a GIF or a video is made from:
 * every step at its own pace within the file's frame budget, `max-frames`, the
 * canvas being paced by time alone, each frame held as long as that pace holds
 * it, at the view's size.
 * Time: one drawing per lane per frame, the file's frames of them.
 */
export function animationOf(
  run: Run,
  view: ExportView,
  settings: GrapherSettings,
  plate: Plate = {},
): SvgAnimation {
  const samples: (TransitionSample | null)[] = [null, ...transitionSamples(animationPaces(run, settings), settings.holdMs)];
  return {
    frames: samples.map((sample, index) => ({
      // Each frame names its ids apart from every other frame's, so any number
      // of them can share one document, as the canvas rasterizer stacks them.
      svg: exportAt(run, sample, view, settings, { ...plate, idPrefix: `${plate.idPrefix ?? ""}${index}-` }, samples.length),
      delay: sample === null ? Math.round(settings.holdMs) : sample.duration,
    })),
    ...exportSize(run, view, settings, samples.length),
    background: plate.background ?? CANVAS_BG,
  };
}

/** How each step of a run is drawn in a file, within its frame budget. */
export function animationPaces(run: Run, settings: GrapherSettings): Pace[] {
  return pacesFor(run.demands, settings, settings.maxFrames);
}

/**
 * How many frames `animationOf` draws a run in, and how long they play: its
 * opening held `hold-ms`, then every drawing its file's paces give, each held
 * as `animationOf` holds it. What a GIF will be, before any frame is drawn.
 * Time: O(F) for F frames, no drawing.
 */
export function animationTiming(run: Run, settings: GrapherSettings): { readonly frames: number; readonly durationMs: number } {
  let frames = 1;
  let durationMs = Math.round(settings.holdMs);
  for (const sample of transitionSamples(animationPaces(run, settings), settings.holdMs)) {
    frames += 1;
    durationMs += sample.duration;
  }
  return { frames, durationMs };
}

/**
 * The size an animation of `frames` frames drawn `width` by `height` is at
 * `scale`: scaled and rounded, then shrunk as a whole until all its frames fit
 * the pixel budget. What `scaledAnimation` makes, for a caller that needs the
 * size before any frame is drawn.
 */
export function scaledSize(width: number, height: number, scale: number, frames: number): readonly [number, number] {
  return withinPixelBudget(
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
    frames,
  );
}

/**
 * An animation drawn `scale` times its size, shrunk rather than refused until
 * all its frames together fit the pixel budget.
 *
 * Each frame's own document is nested, as it is, inside a root of the new size
 * whose view box is the old one, so a rasterizer draws it at exactly the pixels
 * asked for and no frame is written out again. An animation already that size
 * is returned as it is.
 */
export function scaledAnimation(animation: SvgAnimation, scale: number): SvgAnimation {
  const [width, height] = scaledSize(animation.width, animation.height, scale, animation.frames.length);
  if (width === animation.width && height === animation.height) return animation;
  return {
    ...animation,
    width,
    height,
    frames: animation.frames.map((frame) => ({
      delay: frame.delay,
      svg:
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
        `viewBox="0 0 ${animation.width} ${animation.height}">${frame.svg}</svg>`,
    })),
  };
}

/** Cache a translated run separately, leaving the measured layout intact. */
export function positionedRun(base: Run, positions: SpacePositions, settings: GrapherSettings, cells: SpacePositions = new Map()): Run {
  const snapshot = new Map(positions);
  const cellSnapshot = new Map(cells);
  const frames = positionGraphSpaces(base.frames, base.semantic, settings.substitutionMotion, snapshot, cellSnapshot);
  return { ...base, frames, prepared: lazyMap(frames, (frame, index) => preparePositionedFrame(frame, base.prepared[index]!)),
    drawings: Array.from({ length: base.count }, () => null), blocks: null,
    placement: { base, positions: snapshot, cells: cellSnapshot } };
}
