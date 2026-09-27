/**
 * Purpose: the taut string through a sequence of intervals: the path, one
 *   value per step, that stays inside every step's interval and moves as
 *   little as any such path can, in total and in its largest step alike.
 * Assumes: `lows[t] <= highs[t]` at every step, both finite [source:
 *   src/graph-frames.ts `fittedCameras`, which builds each interval from a
 *   span's two ends and collapses a span too big for the view to its middle].
 * Guarantees: `tautString` answers one value per step, each inside its
 *   interval; among every such path it minimises the sum of every convex
 *   function of the steps at once, so the total distance, the sum of squares
 *   and the largest single step together [source: Kirisits and Setterqvist,
 *   "On the ROF Model in Rectilinear Anisotropy", arXiv 1910.05186, section 1:
 *   the taut string minimises each problem where the graph length's integrand
 *   is replaced by an arbitrary convex function; Lifshits and Podchishchailov,
 *   arXiv 2411.04690, section 1: one solution for all convex functions, unique
 *   for a strictly convex one; tested 2026-09-27T20:34:00+10:00: test/taut.test.ts against the
 *   minimum of the sum of squared steps found by projected descent]. Both ends
 *   are free: the path is flat at either end until an interval makes it move,
 *   and where no interval ever does it is the constant nearest `rest` that
 *   every interval holds.
 * Fails when: an interval is empty or not finite, which is refused [tested
 *   2026-09-27T20:34:00+10:00: test/taut.test.ts "an interval that is empty or not finite is
 *   refused"].
 */

/** A point of the path's graph: a step and a value. */
type Vertex = readonly [number, number];

/**
 * The taut string through `lows[t]..highs[t]`, as one value per step.
 *
 * Run as the funnel of the shortest path through vertical gates: from each
 * apex, the slopes that still reach every later gate narrow to a funnel, and
 * where a gate falls wholly outside it the path bends at the gate that made
 * the funnel's crossed edge, which is where the string touches the tube. A
 * free end is taken flat: the string leaves its apex at the slope nearest
 * zero the funnel allows, and bends again where that slope first has to give.
 * Time: O(T^2) in the worst case over T steps, O(T) where the string bends
 * rarely. Space: O(T).
 */
export function tautString(lows: readonly number[], highs: readonly number[], rest: number): number[] {
  const count = lows.length;
  if (highs.length !== count) throw new RangeError(`${count} lower bounds and ${highs.length} upper ones`);
  for (let at = 0; at < count; at += 1) {
    const low = lows[at] as number;
    const high = highs[at] as number;
    if (!Number.isFinite(low) || !Number.isFinite(high) || low > high) {
      throw new RangeError(`step ${at} allows ${low} to ${high}, which is no interval`);
    }
  }
  const path = new Array<number>(count);
  if (count === 0) return path;
  const fill = (from: Vertex, to: Vertex): void => {
    for (let at = from[0]; at <= to[0]; at += 1) {
      path[at] = to[0] === from[0] ? from[1] : from[1] + ((to[1] - from[1]) * (at - from[0])) / (to[0] - from[0]);
    }
  };
  // The flat start: as long as every interval so far shares a value.
  let least = lows[0] as number;
  let most = highs[0] as number;
  let step = 1;
  while (step < count && Math.max(least, lows[step] as number) <= Math.min(most, highs[step] as number)) {
    least = Math.max(least, lows[step] as number);
    most = Math.min(most, highs[step] as number);
    step += 1;
  }
  if (step === count) {
    path.fill(Math.min(Math.max(rest, least), most));
    return path;
  }
  // The first interval that shares none: the string runs flat at the bound it
  // has to leave from, to the last step that bound was set at, and bends there.
  const rising = (lows[step] as number) > most;
  const level = rising ? most : least;
  let last = 0;
  for (let at = 0; at < step; at += 1) {
    if ((rising ? highs[at] : lows[at]) === level) last = at;
  }
  let apex: Vertex = [last, level];
  fill([0, level], apex);
  while (apex[0] < count - 1) {
    let lowest = -Infinity;
    let highest = Infinity;
    let lowAt = apex[0];
    let highAt = apex[0];
    let next: Vertex | null = null;
    for (let at = apex[0] + 1; at < count; at += 1) {
      const run = at - apex[0];
      const below = ((lows[at] as number) - apex[1]) / run;
      const above = ((highs[at] as number) - apex[1]) / run;
      if (below > highest) {
        next = [highAt, highs[highAt] as number];
        break;
      }
      if (above < lowest) {
        next = [lowAt, lows[lowAt] as number];
        break;
      }
      if (below >= lowest) {
        lowest = below;
        lowAt = at;
      }
      if (above <= highest) {
        highest = above;
        highAt = at;
      }
    }
    if (next === null) {
      // Every later interval is reached straight: leave as flat as the funnel
      // allows, and bend where that slope first stops being allowed.
      if (lowest > 0) next = [lowAt, lows[lowAt] as number];
      else if (highest < 0) next = [highAt, highs[highAt] as number];
      else {
        fill(apex, [count - 1, apex[1]]);
        return path;
      }
    }
    fill(apex, next);
    apex = next;
  }
  return path;
}
