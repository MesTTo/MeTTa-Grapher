/**
 * Purpose: turn a program's settled states into something a transport can play,
 *   and draw one picture of it at a time.
 * Assumes: the settled states are one whole reduction's, in the order it
 *   settled through them, and the settings are a whole `GrapherSettings`
 *   [source 2026-09-26T23:28:42+10:00: src/workspace/service.ts, which hands
 *   `layoutOf` what `reduceWorkspace` answers].
 * Guarantees: the pacing and the stage growth are decided here once, and the
 *   workspace canvas and the GIF writer both draw through these functions, so
 *   under the same settings a program is drawn on the canvas at the size its
 *   GIF is written at, and drawing `n` on the canvas is drawing `n` of the GIF
 *   [source 2026-09-26T23:28:42+10:00: tools/readme-gifs.mjs, which calls
 *   `runOf`, `drawingSize`, `drawingOf` and `blockAt`]. A drawing is made when
 *   it is first asked for and kept, because a run is hundreds of pictures and a
 *   canvas shows one.
 *   `drawingSize` selects the dimensions owned by the chosen renderer, including
 *   the block lane's answer area.
 *   layoutOf and restoreRun retain identical drawings across the worker boundary.
 *   [tested 2026-09-26T23:29:03+10:00: test/catalog.test.ts,
 *   test/workspace-worker.test.ts]
 * Fails when: there is no settled state to open on, which is a program that
 *   reduced to nothing and has no animation to play.
 * Decides: the frames are built ONCE for a run and the passes under them are
 *   allowed to write into them, which is what `reductionGraphFrames` promises;
 *   nothing here hands the same frames to two players.
 */

import { DEFAULT_ACTIVATION_GLOW, type ActivationGlow } from "../activation.js";
import type { Primitive } from "../blocks.js";
import { blockDrawing, blockPlan, pacing, transitionSamples, type BlockPlan, type Pacing } from "../animation.js";
import { STAGE_WIDTH } from "../field.js";
import {
  graphFrameSvg,
  interpolate,
  framePreparer,
  preparePositionedFrame,
  type DrawnFrame,
} from "../frames.js";
import { framesPerStep } from "../gif.js";
import { reductionGraphFrames, positionGraphSpaces } from "../graph-frames.js";
import type { SpacePositions } from "../space-placement.js";
import { positionBlockSpaces } from "./spaces.js";
import type { ProgressCurve, SettleCurve } from "../motion.js";
import type { ReductionFrame } from "../reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import type { SubstitutionMotion } from "../substitution.js";
import type { Run, RunData } from "./model.js";
import { nudged, type Nudge } from "./nudge.js";
import { lazyMap } from "./lazy.js";

/** What a program is drawn at when its own settings say nothing else. */
export const DEFAULT_WIDTH = 720;

/**
 * The pacing a run of this length asks for.
 *
 * `framesPerStep` chooses it from the number of transitions, so a long run is
 * not drawn at hundreds of frames a step: the program's own frames-per-step
 * setting when it has one, otherwise the morph time over the step time, and
 * never more than the frame cap shares out between the transitions.
 */
function pacingFor(transitions: number, settings: GrapherSettings): number {
  const options: { explicit?: number; morphMs: number; stepMs: number; maxFrames: number } = {
    morphMs: settings.morphMs,
    stepMs: settings.stepMs,
    maxFrames: settings.maxFrames,
  };
  if (settings.framesPerStep !== null) options.explicit = settings.framesPerStep;
  return framesPerStep(transitions, options);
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
    drift: settings.drift,
    effort: settings.packEffort,
  });
  const perStep = pacingFor(Math.max(0, frames.length - 1), settings);
  // A drawing that had to be magnified to keep its nodes readable is laid out
  // on a larger stage, and the picture grows with it: rendering the larger
  // stage into the same pixels would put the nodes back where they were.
  const stage = frames[0]?.stage;
  const growth = stage === undefined ? 1 : stage.width / STAGE_WIDTH;
  const drawnWidth = Math.max(1, Math.round(width * growth));
  const drawnHeight = Math.max(1, Math.round(drawnWidth * 0.5));
  const durations: number[] = [Math.round(settings.holdMs)];
  for (const sample of transitionSamples(
    frames.length,
    perStep,
    settings.holdMs,
    settings.morphMs,
  )) {
    durations.push(sample.duration);
  }
  return {
    semantic,
    frames,
    perStep,
    durations,
    count: durations.length,
    width: drawnWidth,
    height: drawnHeight,
  };
}

/** What the drawing at an index is interpolated from. */
function between(
  run: Run,
  drawing: number,
  motion: SubstitutionMotion,
  progress: ProgressCurve,
  settle: SettleCurve,
): DrawnFrame {
  if (drawing <= 0) {
    const opening = run.prepared[0];
    if (opening === undefined) throw new RangeError("a run with no opening frame");
    return interpolate(opening, opening, 1, motion, 1);
  }
  // Which transition this drawing is inside, and how far through it. The
  // opening drawing is index 0, so the samples start one later.
  const step = Math.floor((drawing - 1) / run.perStep) + 1;
  const within = ((drawing - 1) % run.perStep) + 1;
  const amount = within / run.perStep;
  const first = run.prepared[step - 1];
  const second = run.prepared[step];
  if (first === undefined || second === undefined) {
    throw new RangeError(`drawing ${drawing} names a transition this run does not have`);
  }
  return interpolate(first, second, progress.at(amount), motion, settle.at(amount));
}

/**
 * The frame a drawing SHOWS.
 *
 * A drawing between two settled states is interpolated, and its camera and its
 * node positions are both part way between. Anything asking where a node is on
 * screen right now -- a pointer over it, a sheet of springs picking it up --
 * has to ask this rather than the settled state it is heading for, or it aims
 * at where the node will be when the step finishes.
 */
export function frameAt(run: Run, drawing: number, settings: GrapherSettings): DrawnFrame {
  return between(
    run,
    Math.max(0, Math.min(drawing, run.count - 1)),
    settings.substitutionMotion,
    settings.progressCurve,
    settings.settleCurve,
  );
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
): string {
  const at = Math.max(0, Math.min(drawing, run.count - 1));
  const held = run.drawings[at];
  // A drawing is kept only in the shape everything else asks for: the plane's
  // background, and no node moved. A program someone is dragging a node in is
  // drawn afresh, which is what the drag needs anyway.
  const plain = background === "none" && nudges.size === 0;
  if (held !== null && held !== undefined && plain) return held;
  const frame = frameAt(run, at, settings);
  const svg = graphFrameSvg(
    nudged(frame, nudges),
    run.width,
    run.height,
    background,
    settings.substitutionMotion,
    activation,
    idPrefix,
  );
  if (plain) run.drawings[at] = svg;
  return svg;
}

/**
 * The pacing the block lane draws a run at: the run's own step count, and every
 * other law from the settings, so a drawing index means the same moment in
 * either lane.
 */
export function blockPacing(run: Run, settings: GrapherSettings, width = DEFAULT_WIDTH): Pacing {
  return pacing({
    width,
    perStep: run.perStep,
    holdMs: settings.holdMs,
    morphMs: settings.morphMs,
    motion: settings.substitutionMotion,
    activation: settings.activationGlow,
    progressCurve: settings.progressCurve,
    settleCurve: settings.settleCurve,
    cameraRelease: settings.cameraRelease,
    minScale: settings.minScale,
    maxGrowth: settings.maxStageGrowth,
    drift: settings.drift,
    packEffort: settings.packEffort,
  });
}

/**
 * The same run, as blocks.
 *
 * The block lane lays a whole run out at once and then draws one frame off that
 * layout, so the plan is made the first time this lane is shown and kept. It is
 * paced from the same settings as the graph lane, so a drawing index means the
 * same picture in either.
 */
export function blocksOf(run: Run, settings: GrapherSettings, width = DEFAULT_WIDTH): BlockPlan {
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
): string {
  const plan = blocksOf(run, settings);
  return blockDrawing(plan, Math.max(0, Math.min(drawing, plan.count - 1)), background, onPrimitives);
}

/** Each renderer owns its output dimensions; blocks need room for their belt. */
export function drawingSize(run: Run, view: "graph" | "blocks", settings: GrapherSettings): { width: number; height: number } {
  const layout = view === "blocks" ? blocksOf(run, settings) : run;
  return { width: layout.width, height: layout.height };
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
