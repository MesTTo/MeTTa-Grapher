/**
 * Purpose: decide how many frames one reduction step is drawn over, within the
 *   whole animation's frame budget.
 * Assumes: every step gets the same number of frames, so the animation is
 *   evenly paced whatever the program does.
 * Guarantees: the same program paces the same way every time, and the semantic
 *   states themselves are never dropped to make room for morph frames.
 * Fails when: the budget cannot hold one frame per semantic state, which is a
 *   budget too small to draw the program at all rather than one to work around.
 *
 * The encoder itself is the `gifenc` package. The Python this was ported from
 * carried a minified copy of gifenc 1.0.3 as a string literal, because a Python
 * package had no other way to hand JavaScript to a browser; a TypeScript
 * package imports it.
 */

/** How long a step's morph lasts, in milliseconds. */
export const DEFAULT_MORPH_MS = 550;
/** How long one frame is shown, in milliseconds. */
export const DEFAULT_STEP_MS = 20;
/** How long a settled state is held, in milliseconds. */
export const DEFAULT_HOLD_MS = 120;
/** The most frames one animation may hold. */
export const DEFAULT_MAX_FRAMES = 360;

/** What may be said about pacing, beyond how many transitions there are. */
export interface PacingOptions {
  morphMs?: number;
  stepMs?: number;
  /** A frame count the caller insists on, whatever the timings work out to. */
  explicit?: number;
  maxFrames?: number;
}

/** How many frames each step is drawn over. */
export function framesPerStep(transitions: number, options: PacingOptions = {}): number {
  const morphMs = options.morphMs ?? DEFAULT_MORPH_MS;
  const stepMs = options.stepMs ?? DEFAULT_STEP_MS;
  const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
  const explicit = options.explicit;
  if (!Number.isInteger(transitions) || transitions < 0) {
    throw new RangeError("transitions must be a non-negative integer");
  }
  if (!Number.isFinite(morphMs) || morphMs < 0) {
    throw new RangeError("morphMs must be a non-negative finite number");
  }
  if (!Number.isFinite(stepMs) || stepMs <= 0) {
    throw new RangeError("stepMs must be a positive finite number");
  }
  if (!Number.isInteger(maxFrames) || maxFrames < 1) {
    throw new RangeError("maxFrames must be a positive integer");
  }
  if (explicit !== undefined && (!Number.isInteger(explicit) || explicit < 1)) {
    throw new RangeError("explicit frames per step must be a positive integer");
  }
  if (transitions + 1 > maxFrames) {
    throw new RangeError(
      `maxFrames=${maxFrames} cannot retain ${transitions + 1} semantic states`,
    );
  }
  const wanted = explicit ?? Math.max(1, Math.floor(morphMs / stepMs + 0.5));
  const budget = Math.floor((maxFrames - 1) / Math.max(1, transitions));
  return Math.max(1, Math.min(wanted, budget));
}
