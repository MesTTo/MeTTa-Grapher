/**
 * Purpose: choose the grid the plane is drawn with, so that zooming feels like
 *   passing over the squares rather than stretching them.
 * Assumes: a scale in screen pixels per world unit.
 * Guarantees: the on-screen spacing of the fine grid stays inside a fixed band
 *   at every zoom, so the squares never grow without bound and never collapse;
 *   and the step is always a 1, 2 or 5 times a power of ten, so the plane is
 *   measured in numbers a reader can hold.
 * Fails when: never. A scale that is zero, negative or not a number answers the
 *   unit grid rather than dividing by it.
 * Decides: the step ladder is the one every plotting library rounds ticks with,
 *   and the heavy line falls every five fine ones, which is the ratio
 *   MeTTaLingo's structural editor draws.
 * [source: d3-array/src/ticks.js `tickSpec`, whose factor is 10, 5, 2 or 1 by
 *   comparing the mantissa against sqrt(50), sqrt(10) and sqrt(2) -- the
 *   geometric midpoints, which is what makes the choice the nearest one in log
 *   space; commit=5c40a38494e025e7a0699413669e046421ed61c1]
 */

/** What the fine grid aims to measure on screen, in pixels. */
const TARGET = 26;
/** How many fine squares to a heavy line. */
const MAJOR = 5;
/**
 * The band the fine spacing actually lands in, in pixels.
 *
 * The ladder rounds to the nearest step in log space, so the chosen step is
 * within a factor of sqrt(10)/2 below and sqrt(2) above what was wanted. Those
 * bounds are `TARGET * 0.632` and `TARGET * 1.582`, and the fade below runs
 * across them so a step change is a crossfade rather than a jump.
 */
const FAINT = TARGET * 0.632;

/** The three geometric midpoints of the 1, 2, 5, 10 ladder. */
const E10 = Math.sqrt(50);
const E5 = Math.sqrt(10);
const E2 = Math.sqrt(2);

/** The nearest 1, 2 or 5 times a power of ten, in log space. */
export function niceStep(wanted: number): number {
  if (!Number.isFinite(wanted) || wanted <= 0) return 1;
  const power = Math.floor(Math.log10(wanted));
  const decade = Math.pow(10, power);
  const error = wanted / decade;
  const factor = error >= E10 ? 10 : error >= E5 ? 5 : error >= E2 ? 2 : 1;
  return factor * decade;
}

/** The two spacings the plane is ruled at, and how far the fine one has faded. */
export interface Grid {
  /** World units between fine lines. */
  readonly fine: number;
  /** World units between heavy lines. */
  readonly major: number;
  /** Screen pixels between fine lines, which is what the pattern is sized in. */
  readonly finePixels: number;
  /** Screen pixels between heavy lines. */
  readonly majorPixels: number;
  /**
   * How much of the fine grid is showing.
   *
   * It reaches nothing exactly where the ladder is about to move up a step, so
   * the lines about to be replaced are already gone when they are.
   */
  readonly fineOpacity: number;
}

export function gridOf(scale: number): Grid {
  const safe = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const fine = niceStep(TARGET / safe);
  const finePixels = fine * safe;
  return {
    fine,
    major: fine * MAJOR,
    finePixels,
    majorPixels: finePixels * MAJOR,
    fineOpacity: Math.max(0, Math.min(1, (finePixels - FAINT) / (TARGET - FAINT))),
  };
}
