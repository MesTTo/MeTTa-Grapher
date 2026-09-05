/**
 * Purpose: what a workspace holds, and the arithmetic that turns a run into
 *   something a transport can step through.
 * Assumes: a run's drawings are laid out the way `raster._graph_animation` lays
 *   them out: one settled opening drawing, then `perStep` samples per
 *   transition.
 * Guarantees: `stepDrawing` and `drawingStep` are inverses on settled indices,
 *   so stepping by step and stepping by frame address the same pictures; and
 *   `editable` is false for every frame that is not a settled one.
 * Fails when: never. Every function here is total over the state it is given.
 * Decides: a program's `at` is the CENTRE of its drawing rather than a corner,
 *   because moving a program is meant to say where it happens, and a drawing
 *   that changes size would otherwise crawl away from where it was put.
 */

import type { Frame, PreparedFrame } from "../frames.js";
import type { ReductionFrame } from "../reduce-model.js";

/** Which drawing of the program a lane shows. */
export type View = "graph" | "blocks";

/**
 * What one press of the transport moves.
 *
 * A STEP is a settled state the reduction actually passed through: its nodes
 * are where they came to rest, so they can be pointed at and edited. A FRAME is
 * one of the pictures between two settled states, where everything is in
 * flight; it is what catches a wrong move, and there is nothing stable in it to
 * click.
 */
export type Grain = "frame" | "step";

/** Where a program sits on the canvas, as the centre of its drawing. */
export interface Placement {
  readonly x: number;
  readonly y: number;
}

/** A program's run, built once and then only read. */
export interface Run {
  /** The settled states, which is what a step addresses. */
  readonly semantic: readonly ReductionFrame[];
  /** One drawn frame per settled state. */
  readonly frames: readonly Frame[];
  /** Those frames prepared for interpolation, which is per-frame work. */
  readonly prepared: readonly PreparedFrame[];
  /** How many drawings one transition is drawn with. */
  readonly perStep: number;
  /** How long each drawing is held, in milliseconds. */
  readonly durations: readonly number[];
  /** How many drawings there are in all. */
  readonly count: number;
  readonly width: number;
  readonly height: number;
  /** Every drawing, made when first asked for and kept. */
  readonly drawings: (string | null)[];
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
  /** Whether the source has moved on from the run that is loaded. */
  stale: boolean;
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
 * transition after it contributes `perStep` drawings whose LAST one is settled.
 */
export function stepDrawing(run: Run, step: number): number {
  const bounded = Math.max(0, Math.min(step, run.semantic.length - 1));
  return bounded === 0 ? 0 : bounded * run.perStep;
}

/** Which settled state a drawing index is at or after. */
export function drawingStep(run: Run, drawing: number): number {
  if (drawing <= 0) return 0;
  return Math.min(run.semantic.length - 1, Math.ceil(drawing / run.perStep));
}

/** Whether a drawing index is a settled state rather than one in flight. */
export function settled(run: Run, drawing: number): boolean {
  return drawing === 0 || drawing % run.perStep === 0;
}

/**
 * Whether a program can be pointed at and changed right now.
 *
 * Three things have to hold. It cannot be playing, because a drawing that is
 * moving under the cursor is not something to aim at. The grain has to be
 * steps, because a frame between two settled states is mid-flight and its nodes
 * are not where anything is. And there has to be a run to point at.
 */
export function editable(program: Program): boolean {
  if (program.playing || program.run === null) return false;
  if (program.grain !== "step") return false;
  return settled(program.run, program.cursor);
}

/** How long the drawing at an index is held, at this program's speed. */
export function holdMs(program: Program, drawing: number): number {
  const run = program.run;
  if (run === null) return 0;
  const held = run.durations[Math.max(0, Math.min(drawing, run.durations.length - 1))] ?? 40;
  return held / Math.max(0.05, program.speed);
}

/** The next drawing index one press of the transport moves to. */
export function moved(program: Program, by: number): number {
  const run = program.run;
  if (run === null) return 0;
  if (program.grain === "frame") {
    return Math.max(0, Math.min(run.count - 1, program.cursor + by));
  }
  const step = drawingStep(run, program.cursor);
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
    stale: false,
  };
}
