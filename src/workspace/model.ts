/**
 * Purpose: what a workspace holds, and the arithmetic that turns a run into
 *   something a transport can step through.
 * Assumes: a run's drawings are one settled opening drawing, then each
 *   transition's samples at its own pace, the order `transitionSamples` yields
 *   them in
 *   [source 2026-09-26T23:28:42+10:00: src/workspace/run.ts `layoutOf`,
 *   which counts the opening hold and then one drawing per sample].
 * Guarantees: `stepDrawing` and `drawingStep` are inverses on settled indices,
 *   so stepping by step and stepping by frame address the same pictures.
 *   RunData carries layout alone; SourceProgram carries source and semantic history.
 *   [tested 2026-09-26T23:29:03+10:00: test/workspace-worker.test.ts, and
 *   test/workspace.test.ts "the two grains address the same pictures"]
 *   A step press traverses the existing drawing indices once, forwards or
 *   backwards, over that transition's morphMs. Replacing an active step
 *   starts from its destination; reduced motion and frame grain seek directly
 *   [source 2026-09-29T21:26:49+10:00: beginStep and advanceStep below].
 * Fails when: never. Every function here is total over the state it is given.
 * Decides: a program's `at` is the CENTRE of its drawing rather than a corner,
 *   because moving a program is meant to say where it happens, and a drawing
 *   that changes size would otherwise crawl away from where it was put.
 */

import type { Frame, PreparedFrame } from "../frames.js";
import { transitionSamples, type Pace, type TransitionSample } from "../gif.js";
import type { Markup } from "../markup.js";
import type { ReductionFrame } from "../reduce-model.js";
import type { SpacePositions } from "../space-placement.js";

/** Which drawing of the program a lane shows. */
export type View = "graph" | "blocks";

/**
 * What one press of the transport moves.
 *
 * A STEP plays the transition to a settled state the reduction passed through.
 * A FRAME is one of the pictures between two settled states, and stepping by
 * them is stepping through
 * the motion, which is what catches a wrong move.
 */
export type Grain = "frame" | "step";

/** One bounded traversal of the existing drawings, with time in run milliseconds. */
export interface StepMotion {
  readonly from: number;
  readonly to: number;
  readonly duration: number;
  readonly elapsed: number;
}

/** Where a program sits on the canvas, as the centre of its drawing. */
export interface Placement {
  readonly x: number;
  readonly y: number;
}

/** A program's run, built once and then only read. */
export interface Run {
  readonly placement?: { readonly base: Run; readonly positions: SpacePositions; readonly cells: SpacePositions };
  /** The settled states, which is what a step addresses. */
  readonly semantic: readonly ReductionFrame[];
  /** One drawn frame per settled state. */
  readonly frames: readonly Frame[];
  /** Those frames prepared for interpolation, which is per-frame work. */
  readonly prepared: readonly PreparedFrame[];
  /** What each transition asks for: how many hop-lengths its bindings take, at least 1. */
  readonly demands: readonly number[];
  /** How each transition is drawn on the canvas: over how many drawings, and for how long. */
  readonly paces: readonly Pace[];
  /** How long each drawing is held, in milliseconds. */
  readonly durations: readonly number[];
  /** How many drawings there are in all. */
  readonly count: number;
  readonly width: number;
  readonly height: number;
  /** The width the run was laid out at before its stage grew, which the block lane is laid out at too. */
  readonly layoutWidth: number;
  /** Every settled graph drawing the workspace has shown, made when first asked for and kept. */
  readonly drawings: (Markup | null)[];
  /**
   * The block lane's plan, made the first time that lane is shown.
   *
   * Held rather than made per drawing: the plan is a run's whole per-frame
   * layout and it costs 23 ms for a thirty-turn run, where one drawing off it
   * costs 0.4 ms. Held as `unknown` so this module keeps no opinion about the
   * block lane, which `run.ts` owns.
   */
  blocks: unknown;
}

/** Portable layout, before drawing caches and lazy outlines acquire local state. */
export type RunData = Omit<Run, "placement" | "prepared" | "drawings" | "blocks">;

/** One program in the workspace. */
export interface Program {
  readonly id: string;
  name: string;
  source: string;
  at: Placement;
  view: View;
  grain: Grain;
  /** Whether the drawing is on the canvas at all. */
  visible: boolean;
  /** Semantic focus. At most one program in a workspace has it. */
  locked: boolean;
  playing: boolean;
  /** Multiplier on the run's own pacing. 1 is the speed the GIF is written at. */
  speed: number;
  /** Which drawing is shown, in DRAWING indices whatever the grain is. */
  cursor: number;
  run: Run | null;
  /** What the last attempt to run it said, or null. */
  error: string | null;
  /** Refusals and missing trace detail from a run that still produced a drawing. */
  diagnostics: readonly string[];
  /** Whether the source has moved on from the run that is loaded. */
  stale: boolean;
}

/** The source and semantic history used by edits, independent of drawing caches. */
export interface SourceProgram {
  readonly source: string;
  readonly run: { readonly semantic: readonly ReductionFrame[] } | null;
}

/** The whole workspace. */
export interface Workspace {
  programs: Program[];
  /** World-to-screen: the canvas pan and zoom. */
  pan: Placement;
  scale: number;
  /** Which program the sidebar has open, or null. */
  selected: string | null;
}

/**
 * The drawing index a settled state is at.
 *
 * The opening drawing is the first settled state drawn against itself, and each
 * transition after it contributes its pace's drawings, whose LAST one is settled.
 */
export function stepDrawing(run: Run, step: number): number {
  const bounded = Math.max(0, Math.min(step, run.semantic.length - 1));
  return timeline(run).settledAt[bounded]!;
}

/** Which settled state a drawing index is at or after. */
export function drawingStep(run: Run, drawing: number): number {
  if (drawing <= 0) return 0;
  const samples = timeline(run).samples;
  return (samples[Math.min(drawing, samples.length) - 1] as TransitionSample).index;
}

/** Whether a drawing index is a settled state rather than one in flight. */
export function settled(run: Run, drawing: number): boolean {
  return drawing <= 0 || timeline(run).samples[drawing - 1]?.amount === 1;
}

/**
 * The moment the canvas draws at a drawing: none for the opening one, else which
 * transition it is inside and how far through; an index past either end of the
 * run is the drawing at that end.
 */
export function sampleAt(run: Run, drawing: number): TransitionSample | null {
  const at = Math.max(0, Math.min(drawing, run.count - 1));
  if (at === 0) return null;
  const sample = timeline(run).samples[at - 1];
  if (sample === undefined) throw new RangeError(`drawing ${drawing} names a transition this run does not have`);
  return sample;
}

/** Every drawing that shows one step's transition, the settled drawings at both ends included. */
export function stepDrawings(run: Run, step: number): number[] {
  const from = stepDrawing(run, step - 1), to = stepDrawing(run, step);
  return Array.from({ length: to - from + 1 }, (_, at) => from + at);
}

const timelines = new WeakMap<readonly Pace[], { samples: readonly TransitionSample[]; settledAt: readonly number[] }>();

/**
 * A run's drawings as samples, and the drawing each settled state is at, made
 * once per run's paces, which a placed run shares with the run it was placed
 * from. Time: O(D) once, D the drawings; O(1) a lookup after.
 */
function timeline(run: Pick<Run, "paces">): { samples: readonly TransitionSample[]; settledAt: readonly number[] } {
  let made = timelines.get(run.paces);
  if (made === undefined) {
    const samples = [...transitionSamples(run.paces, 0)];
    const settledAt = [0];
    samples.forEach((sample, at) => { if (sample.amount === 1) settledAt.push(at + 1); });
    made = { samples, settledAt };
    timelines.set(run.paces, made);
  }
  return made;
}

/**
 * Whether a program can be pointed at and changed right now.
 *
 * There has to be a run to point at, and the grain has to be steps. Nothing
 * else: a program that is PLAYING can be pointed at, because the hit test asks
 * the drawing on screen where its nodes are rather than the settled state it is
 * heading for, and a hand closing on a node stops the film. Refusing while it
 * played meant a reader watching a run had to stop it, find the node again and
 * start over to change anything [reported 2026-09-06].
 *
 * Frame grain is the exception, and it is the reader's own choice: asking for
 * the in-between drawings one at a time is asking to watch the motion, and an
 * edit made there is still attributed to the step the motion is heading for,
 * which is not what pointing at a frame means.
 */
export function editable(program: Program): boolean {
  return program.run !== null && program.grain === "step";
}

/** How long the drawing at an index is held, at this program's speed. */
export function holdMs(program: Program, drawing: number): number {
  const run = program.run;
  if (run === null) return 0;
  const held = run.durations[Math.max(0, Math.min(drawing, run.durations.length - 1))] ?? 40;
  return held / Math.max(0.05, program.speed);
}

const playbackTimes = new WeakMap<Pick<Run, "durations" | "count">, readonly number[]>();

/**
 * Jump over elapsed cycles, then find the held frame by its cumulative time.
 *
 * `loop` is whether the run starts again at the end. When it does not, the
 * last drawing is held for the rest of its duration and then `ended` says to
 * stop the transport there, rather than wrapping onto the opening drawing.
 * Time: O(log F) per tick after O(F) preparation; space: O(F) per live run.
 * F is the frame count. Full elapsed time matters when a tab resumes or a
 * drawing returns to view. Seeking does no rendering or engine evaluation.
 * [tested 2026-12-08T11:00:00+00:00: test/playback-clock.test.ts "playback stops
 * on the last drawing when it does not loop"]
 */
export function advancePlayback(
  run: Pick<Run, "durations" | "count">,
  cursor: number,
  held: number,
  elapsed: number,
  speed: number,
  loop = true,
): { cursor: number; held: number; ended: boolean } {
  let times = playbackTimes.get(run);
  if (times === undefined) {
    const prefix = [0];
    for (const duration of run.durations) prefix.push(prefix.at(-1)! + duration);
    times = prefix;
    playbackTimes.set(run, times);
  }
  const rate = Math.max(.05, speed);
  const time = times[cursor]! + (held + Math.max(0, elapsed)) * rate;
  const total = times.at(-1)!;
  if (total <= 0) {
    return { cursor: loop ? 0 : Math.max(0, run.count - 1), held: 0, ended: !loop };
  }
  // Four arithmetic operations can round a cycle boundary onto either side.
  const tolerance = Number.EPSILON * Math.max(total, time) * 4;
  if (!loop && total - time <= tolerance) {
    return { cursor: Math.max(0, run.count - 1), held: 0, ended: true };
  }
  let phase = loop ? time % total : time;
  if (loop && total - phase <= tolerance) phase = 0;
  let low = 0, high = run.count;
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    if (times[mid]! <= phase + tolerance) low = mid;
    else high = mid;
  }
  return { cursor: low, held: Math.max(0, phase - times[low]!) / rate, ended: false };
}

/**
 * Replace an active step at its destination, then play the adjacent transition.
 * A paused in-between drawing continues to its next settled neighbour in the
 * requested direction. Frames and reduced motion have no running segment.
 * Time and space: O(1) after the run's sample index has been prepared.
 */
export function beginStep(program: Program, by: -1 | 1, previous: StepMotion | null, reducedMotion = false): { cursor: number; motion: StepMotion | null } {
  const run = program.run;
  if (run === null) return { cursor: 0, motion: null };
  const from = program.playing && previous !== null ? previous.to : program.cursor;
  const to = moved({ ...program, cursor: from }, by);
  if (program.grain === "frame" || reducedMotion || from === to) return { cursor: to, motion: null };
  const pace = run.paces[drawingStep(run, Math.max(from, to)) - 1]!;
  const duration = pace.morphMs * Math.abs(to - from) / pace.drawings;
  return duration === 0 ? { cursor: to, motion: null } :
    { cursor: from, motion: { from, to, duration, elapsed: 0 } };
}

/**
 * Move the playhead, leaving every shape and easing to the existing renderer.
 * This is Timeline.tweenTo's bounded linear-time traversal, applied to recorded
 * samples instead of DOM properties; the user's repeated-press rule finishes
 * the old bound before replacement in beginStep.
 * [source 2026-09-29T21:26:49+10:00:
 * https://github.com/greensock/GSAP/blob/13e2b790546426a1a2e0e9b409f3f8dc6d6611f2/src/gsap-core.js#L1838-L1865]
 * Time and space: O(1). Dropped display frames skip samples, never extend the
 * segment or queue another step. Pace.morphMs is exact; GIF hold rounding is
 * not part of a single transition's clock.
 */
export function advanceStep(motion: StepMotion, elapsed: number, speed: number, reducedMotion = false): { cursor: number; motion: StepMotion | null } {
  const time = reducedMotion ? motion.duration : motion.elapsed + Math.max(0, elapsed) * Math.max(.05, speed);
  const tolerance = Number.EPSILON * Math.max(1, motion.duration, time) * 4;
  if (time >= motion.duration - tolerance) return { cursor: motion.to, motion: null };
  const distance = Math.abs(motion.to - motion.from);
  const frames = Math.floor(distance * time / motion.duration + Number.EPSILON * distance * 4);
  return { cursor: motion.from + Math.sign(motion.to - motion.from) * frames,
    motion: { ...motion, elapsed: time } };
}

/** The next drawing index one press of the transport moves to. */
export function moved(program: Program, by: number): number {
  const run = program.run;
  if (run === null) return 0;
  if (program.grain === "frame") {
    return Math.max(0, Math.min(run.count - 1, program.cursor + by));
  }
  const step = drawingStep(run, program.cursor) - (by > 0 && !settled(run, program.cursor) ? 1 : 0);
  return stepDrawing(run, Math.max(0, Math.min(run.semantic.length - 1, step + by)));
}

/** A program, before anything has been run for it. */
export function program(id: string, name: string, source: string, at: Placement): Program {
  return {
    id,
    name,
    source,
    at,
    view: "graph",
    grain: "step",
    visible: true,
    locked: false,
    playing: false,
    speed: 1,
    cursor: 0,
    run: null,
    error: null,
    diagnostics: [],
    stale: false,
  };
}
