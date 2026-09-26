/**
 * Purpose: hold `roundHalfEven` and `fixedHalfEven` to IEEE 754's
 *   roundTiesToEven over every kind of finite double, each against an oracle
 *   built from a different rule.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { fixedHalfEven, roundHalfEven } from "../src/rounding.js";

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

/**
 * `value` to `places` decimals by exact rational arithmetic on the double's
 * own bits: sign, then mantissa times a power of two, times 10^places, divided
 * out and rounded half to even in BigInt, where nothing is approximate.
 * [source 2026-09-27T01:55:45+10:00: IEEE 754-2019 section 3.4, binary64's
 *  sign, 11-bit biased exponent and 52-bit trailing significand]
 */
function exactDecimal(value: number, places: number): string {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const negative = bits >> 63n === 1n;
  const biased = Number((bits >> 52n) & 0x7ffn);
  const trailing = bits & ((1n << 52n) - 1n);
  const mantissa = biased === 0 ? trailing : trailing | (1n << 52n);
  const exponent = biased === 0 ? -1074 : biased - 1075;
  let numerator = mantissa * 10n ** BigInt(places);
  let denominator = 1n;
  if (exponent >= 0) numerator <<= BigInt(exponent);
  else denominator <<= BigInt(-exponent);
  let whole = numerator / denominator;
  const remainder = numerator % denominator;
  if (2n * remainder > denominator || (2n * remainder === denominator && whole % 2n === 1n)) whole += 1n;
  const digits = whole.toString().padStart(places + 1, "0");
  let text = places === 0 ? digits : `${digits.slice(0, -places)}.${digits.slice(-places)}`;
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "");
  return negative && whole !== 0n ? `-${text}` : text;
}

test("a double written to decimals is its exact value's nearest, a tie to the even digit", () => {
  // Doubles of every size below toFixed's 1e21, the exact ties at each count of
  // places, which are the odd multiples of 2^-(places+1), and their neighbours.
  const places = fc.constantFrom(0, 1, 2, 3, 6);
  const any = fc.double({ min: -1e20, max: 1e20, noNaN: true });
  const cases = places.chain((count) => {
    const tie = fc.integer({ min: -(2 ** 40), max: 2 ** 40 }).map((odd) => (2 * odd + 1) / 2 ** (count + 1));
    const near = tie.chain((value) => fc.constantFrom(value, value - Number.EPSILON * Math.abs(value), value + Number.EPSILON * Math.abs(value)));
    return fc.tuple(fc.oneof(any, tie, near), fc.constant(count));
  });
  fc.assert(
    fc.property(cases, ([value, count]) => {
      assert.equal(fixedHalfEven(value, count), exactDecimal(value, count), `${value} to ${count}`);
    }),
    { numRuns: 20_000 },
  );
});

test("decimals are written without trailing zeros and never as negative zero", () => {
  for (const [value, count, written] of [
    [9.865, 2, "9.87"],
    [1493.5390625, 6, "1493.539062"],
    [12.5, 0, "12"],
    [13.5, 0, "14"],
    [-2.5, 0, "-2"],
    [3, 6, "3"],
    [2.5, 2, "2.5"],
    [-0, 2, "0"],
    [-0.001, 2, "0"],
    [-0.125, 2, "-0.12"],
  ] as const) {
    assert.equal(fixedHalfEven(value, count), written, `${value} to ${count}`);
  }
  assert.throws(() => fixedHalfEven(Number.NaN, 2), { name: "RangeError" });
  assert.throws(() => fixedHalfEven(1, 1.5), { name: "RangeError" });
});
