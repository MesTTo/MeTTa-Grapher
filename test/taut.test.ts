/**
 * Purpose: hold the taut string to what it promises: a path inside every
 *   interval that moves as little as any such path can, in total, in its
 *   largest step and in the sum of its squared steps at once.
 * Assumes: the oracles below are exact for what each measures: the least total
 *   distance is the greedy that stays put while it can and otherwise moves to
 *   the nearest point of the next interval; the least largest step is the
 *   smallest bound for which intervals grown by it and carried forward stay
 *   non-empty, found by halving; the least sum of squares is reached by
 *   projected coordinate descent, which converges for this convex problem
 *   [source: test/taut.test.ts `leastDistance`, `leastLargestStep` and
 *   `leastSquares`].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { tautString } from "../src/taut.js";
import { real } from "./arbitraries.js";

/** Intervals from centres and half-widths. */
const intervals = fc.array(fc.tuple(real(-100, 100), real(0, 40)), { minLength: 1, maxLength: 24 })
  .map((pairs) => ({ lows: pairs.map(([centre, half]) => centre - half), highs: pairs.map(([centre, half]) => centre + half) }));

const steps = (path: readonly number[]): number[] => path.slice(1).map((value, at) => value - (path[at] as number));

/** The least total distance any path inside the intervals can move. */
function leastDistance(lows: readonly number[], highs: readonly number[]): number {
  let low = lows[0] as number;
  let high = highs[0] as number;
  let moved = 0;
  for (let at = 1; at < lows.length; at += 1) {
    const nextLow = lows[at] as number;
    const nextHigh = highs[at] as number;
    if (Math.max(low, nextLow) <= Math.min(high, nextHigh)) {
      low = Math.max(low, nextLow);
      high = Math.min(high, nextHigh);
    } else if (nextLow > high) {
      moved += nextLow - high;
      low = high = nextLow;
    } else {
      moved += low - nextHigh;
      low = high = nextHigh;
    }
  }
  return moved;
}

/** The least largest step any path inside the intervals can take, to within 1e-9. */
function leastLargestStep(lows: readonly number[], highs: readonly number[]): number {
  const reaches = (bound: number): boolean => {
    let low = lows[0] as number;
    let high = highs[0] as number;
    for (let at = 1; at < lows.length; at += 1) {
      low = Math.max(low - bound, lows[at] as number);
      high = Math.min(high + bound, highs[at] as number);
      if (low > high + 1e-12) return false;
    }
    return true;
  };
  let low = 0;
  let high = Math.max(...highs) - Math.min(...lows);
  while (high - low > 1e-9) {
    const middle = (low + high) / 2;
    if (reaches(middle)) high = middle;
    else low = middle;
  }
  return high;
}

/** The least sum of squared steps, by projected coordinate descent from the taut string's rival start. */
function leastSquares(lows: readonly number[], highs: readonly number[]): number {
  const path = lows.map((low, at) => (low + (highs[at] as number)) / 2);
  for (let sweep = 0; sweep < 20000; sweep += 1) {
    for (let at = 0; at < path.length; at += 1) {
      const around = [path[at - 1], path[at + 1]].filter((value): value is number => value !== undefined);
      const wanted = around.length === 0 ? (path[at] as number) : around.reduce((sum, value) => sum + value, 0) / around.length;
      path[at] = Math.min(Math.max(wanted, lows[at] as number), highs[at] as number);
    }
  }
  return steps(path).reduce((sum, step) => sum + step * step, 0);
}

describe("the taut string", () => {
  test("every value is inside its interval", () => {
    fc.assert(fc.property(intervals, real(-200, 200), ({ lows, highs }, rest) => {
      const path = tautString(lows, highs, rest);
      assert.equal(path.length, lows.length);
      path.forEach((value, at) => {
        assert.ok((lows[at] as number) - 1e-9 <= value && value <= (highs[at] as number) + 1e-9, `step ${at}: ${value}`);
      });
    }), { seed: 927, numRuns: 500 });
  });

  test("it moves no further in total than the least any path must", () => {
    fc.assert(fc.property(intervals, ({ lows, highs }) => {
      const moved = steps(tautString(lows, highs, 0)).reduce((sum, step) => sum + Math.abs(step), 0);
      assert.ok(moved <= leastDistance(lows, highs) + 1e-7, `${moved} against ${leastDistance(lows, highs)}`);
    }), { seed: 927, numRuns: 500 });
  });

  test("its largest step is the least largest step any path can take", () => {
    fc.assert(fc.property(intervals, ({ lows, highs }) => {
      const largest = Math.max(0, ...steps(tautString(lows, highs, 0)).map(Math.abs));
      assert.ok(largest <= leastLargestStep(lows, highs) + 1e-6, `${largest} against ${leastLargestStep(lows, highs)}`);
    }), { seed: 927, numRuns: 300 });
  });

  test("its squared steps sum to the least any path's can", () => {
    fc.assert(fc.property(intervals, ({ lows, highs }) => {
      const squares = steps(tautString(lows, highs, 0)).reduce((sum, step) => sum + step * step, 0);
      assert.ok(squares <= leastSquares(lows, highs) + 1e-6, `${squares} against ${leastSquares(lows, highs)}`);
    }), { seed: 927, numRuns: 60 });
  });

  test("where every interval shares a value it holds the one nearest where it would rest", () => {
    assert.deepEqual(tautString([0, 2, 1], [10, 8, 9], 5), [5, 5, 5]);
    assert.deepEqual(tautString([0, 2, 1], [10, 8, 9], -3), [2, 2, 2]);
    assert.deepEqual(tautString([4], [6], 9), [6]);
    assert.deepEqual(tautString([], [], 0), []);
  });

  test("an interval that is empty or not finite is refused", () => {
    assert.throws(() => tautString([1], [0], 0), /no interval/);
    assert.throws(() => tautString([Number.NaN], [0], 0), /no interval/);
    assert.throws(() => tautString([0, 1], [1], 0), /lower bounds/);
  });
});
