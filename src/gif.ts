/**
 * Purpose: decide how long each reduction step lasts and how many frames it is
 *   drawn over, within the whole animation's frame budget.
 * Assumes: a step's demand is how many hop-lengths its binding schedule takes,
 *   at least 1, which `scheduleLength` in `src/substitution.ts` answers.
 * Guarantees: the same program paces the same way every time; a step lasts its
 *   demand in morphs, so every beat of every binding keeps the length one hop
 *   has; and the semantic states themselves are never dropped to make room for
 *   morph frames. [tested 2026-09-27T04:45:10+10:00: test/gif.test.ts]
 * Fails when: the budget cannot hold one frame per semantic state, which is a
 *   budget too small to draw the program at all rather than one to work around.
 *
 * The encoder itself is the `gifenc` package, which `raster.ts` imports.
 */

import { roundHalfEven } from "./rounding.js";

/** How long a step's morph lasts, in milliseconds. */
export const DEFAULT_MORPH_MS = 550;
/** How long one frame is shown, in milliseconds. */
export const DEFAULT_STEP_MS = 20;
/** How long a settled state is held, in milliseconds. */
export const DEFAULT_HOLD_MS = 120;
/** The most frames one animation may hold. */
export const DEFAULT_MAX_FRAMES = 360;

/** What may be said about pacing, beyond what each step asks for. */
export interface PacingOptions {
  morphMs?: number;
  stepMs?: number;
  /** Frames per morph the caller insists on, whatever the timings work out to. */
  explicit?: number | undefined;
  /** The most frames the whole run may hold, or unbounded for a view that draws on demand. */
  maxFrames?: number;
}

/** How one step is drawn: over how many frames, the settled one last, and how long its morph lasts. */
export interface Pace {
  readonly drawings: number;
  readonly morphMs: number;
}

/**
 * How each step is drawn, from what it asks for.
 *
 * A step whose values propagate through `demand` hop-lengths lasts that many
 * morphs, so each beat of each hop -- its arrow drawn, its destination
 * prepared, its value carried -- keeps the length one hop has, and it is drawn
 * over as many frames as that time holds at `stepMs` each, or `explicit` per
 * morph. Squeezed into one morph, factorial's binding step gave each beat 46 ms,
 * shorter than one of its 55 ms frames, so the holes a value fills blinked out
 * rather than faded [measured 2026-09-27T04:09:11+10:00:
 * ai-tmp/ai-probe-flicker.mjs, 46 drawings across the catalog losing or
 * gaining more than half their opacity in one frame].
 *
 * A file of frames stays within `maxFrames`; a view that draws each frame as it
 * is shown has no such budget and passes it unbounded, so its sampling is set
 * by time alone. Within a budget every step keeps its settled frame, and the
 * frames left over are shared among the steps in proportion to what each asked
 * for beyond that, by largest remainders, Hamilton's apportionment method
 * [source: M. L. Balinski and H. P. Young, "Fair Representation", 2nd ed.,
 * Brookings Institution Press, 2001], so the budget is spent to the last frame and a step
 * asking for more gets more. Ties go to the earlier step.
 * Time: O(T log T) for T steps. Space: O(T).
 */
export function stepPaces(demands: readonly number[], options: PacingOptions = {}): Pace[] {
  const morphMs = options.morphMs ?? DEFAULT_MORPH_MS;
  const stepMs = options.stepMs ?? DEFAULT_STEP_MS;
  const maxFrames = options.maxFrames ?? DEFAULT_MAX_FRAMES;
  const explicit = options.explicit;
  if (!Number.isFinite(morphMs) || morphMs < 0) {
    throw new RangeError("morphMs must be a non-negative finite number");
  }
  if (!Number.isFinite(stepMs) || stepMs <= 0) {
    throw new RangeError("stepMs must be a positive finite number");
  }
  if (maxFrames !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxFrames) || maxFrames < 1)) {
    throw new RangeError("maxFrames must be a positive integer, or unbounded");
  }
  if (explicit !== undefined && (!Number.isInteger(explicit) || explicit < 1)) {
    throw new RangeError("explicit frames per step must be a positive integer");
  }
  for (const demand of demands) {
    if (!Number.isFinite(demand) || demand < 1) throw new RangeError(`a step's demand must be a finite number of at least 1, got ${demand}`);
  }
  const transitions = demands.length;
  if (transitions + 1 > maxFrames) {
    throw new RangeError(
      `maxFrames=${maxFrames} cannot retain ${transitions + 1} semantic states`,
    );
  }
  const perMorph = explicit ?? morphMs / stepMs;
  const wanted = demands.map((demand) => Math.max(1, Math.floor(perMorph * demand + 0.5)));
  const budget = maxFrames - 1;
  const asked = wanted.reduce((sum, count) => sum + count, 0);
  let drawings = wanted;
  if (asked > budget) {
    const beyond = wanted.map((count) => count - 1);
    const pool = budget - transitions;
    const total = asked - transitions;
    const quotas = beyond.map((extra) => (pool * extra) / total);
    drawings = quotas.map((quota) => 1 + Math.floor(quota));
    let left = budget - drawings.reduce((sum, count) => sum + count, 0);
    const order = quotas.map((quota, index) => [quota - Math.floor(quota), index] as const)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, index] of order) {
      if (left <= 0) break;
      drawings[index]! += 1;
      left -= 1;
    }
  }
  return demands.map((demand, index) => ({ drawings: drawings[index]!, morphMs: morphMs * demand }));
}

/** One sample of a transition: which step it is inside, how far, how long. */
export interface TransitionSample {
  readonly index: number;
  readonly amount: number;
  readonly duration: number;
}

/**
 * Every frame a run is drawn on beyond its first settled one, step by step at
 * each step's own pace.
 *
 * The last frame of a step is the settled state, so it is held for `holdMs`
 * while the frames before it share the step's morph between them.
 * Time: O(F), F the frames drawn.
 */
export function* transitionSamples(
  paces: readonly Pace[],
  holdMs: number,
): Generator<TransitionSample> {
  for (const [at, pace] of paces.entries()) {
    const transitionMs = pace.morphMs / Math.max(1, pace.drawings - 1);
    for (let step = 1; step <= pace.drawings; step += 1) {
      yield {
        index: at + 1,
        amount: step / pace.drawings,
        duration: roundHalfEven(step === pace.drawings ? holdMs : transitionMs),
      };
    }
  }
}
