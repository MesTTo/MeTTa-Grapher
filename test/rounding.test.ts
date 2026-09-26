/**
 * Purpose: hold `roundHalfEven` to IEEE 754's roundTiesToEven over every kind of
 *   finite double, against an oracle built from a different rule.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { roundHalfEven } from "../src/rounding.js";

/**
 * The nearest integer, ties to even, from `Math.round`, which the language
 * defines as the exactly nearest integer with a tie going toward +Infinity.
 * A double is a tie exactly when doubling it, which is exact, makes it an
 * integer it was not already.
 * [source 2026-09-26T21:22:24+10:00: https://tc39.es/ecma262/2025/#sec-math.round]
 */
function nearestEven(value: number): number {
  const tie = Number.isInteger(2 * value) && !Number.isInteger(value);
  const rounded = tie
    ? (Math.floor(value) % 2 === 0 ? Math.floor(value) : Math.ceil(value))
    : Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

test("every finite double rounds to its nearest integer, a tie to the even one", () => {
  // Doubles of every size, halves of every size, and the neighbours of halves,
  // where a subtraction that is not exact would pick the wrong side.
  const half = fc.integer({ min: -(2 ** 52), max: 2 ** 52 - 1 }).map((whole) => whole + 0.5);
  const nearHalf = half.chain((value) =>
    fc.constantFrom(value, value - Number.EPSILON * Math.abs(value), value + Number.EPSILON * Math.abs(value)),
  );
  fc.assert(
    fc.property(fc.oneof(fc.double({ noNaN: true, noDefaultInfinity: true }), half, nearHalf), (value) => {
      assert.ok(Object.is(roundHalfEven(value), nearestEven(value)), `${value}`);
    }),
    { numRuns: 20_000 },
  );
});

test("the answer is an integer and never negative zero", () => {
  for (const [value, rounded] of [
    [12.5, 12],
    [13.5, 14],
    [-0.5, 0],
    [-0, 0],
    [-1.5, -2],
    [-2.5, -2],
    [0.49999999999999994, 0],
    [-0.49999999999999994, 0],
    [2 ** 52 - 0.5, 2 ** 52],
    [Number.MAX_VALUE, Number.MAX_VALUE],
  ] as const) {
    assert.ok(Object.is(roundHalfEven(value), rounded), `${value}`);
  }
});

test("a value that is not finite is refused", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => roundHalfEven(value), { name: "RangeError", message: `a rounded value must be finite, got ${value}` });
  }
});
