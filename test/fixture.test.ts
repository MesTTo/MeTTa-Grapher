/**
 * Purpose: hold the fixture writer to what a recorded file needs: it reads back
 *   as exactly the value written, its text depends on the value alone, and
 *   anything JSON cannot hold is refused with where it was.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { byCodePoint } from "tsmetta";
import { canonicalJson } from "./fixture.js";

/** The same value with every object's keys inserted in reverse. */
function reversed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversed);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).reverse().map((key) => [key, reversed((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/** Whether any object in the value has a key that is an array index. */
function hasIndexKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasIndexKey);
  if (value !== null && typeof value === "object") {
    return Object.entries(value).some(
      ([key, item]) => /^(0|[1-9]\d*)$/.test(key) || hasIndexKey(item),
    );
  }
  return false;
}

/** Whether the value holds a negative zero anywhere. */
function hasNegativeZero(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasNegativeZero);
  if (value !== null && typeof value === "object") return Object.values(value).some(hasNegativeZero);
  return Object.is(value, -0);
}

/** The value with every object's keys in code point order. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort(byCodePoint)
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

test("a canonical fixture reads back as exactly the value written", () => {
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      assert.deepEqual(JSON.parse(canonicalJson(value)), value);
    }),
  );
});

test("the text depends on the value, not on the order its keys were made in", () => {
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      assert.equal(canonicalJson(reversed(value)), canonicalJson(value));
    }),
  );
});

test("the layout is JSON.stringify's two-space layout of the key-sorted value", () => {
  // Only where no key is an array index and no number is -0: an object lists
  // index keys first whatever order they were inserted in, and JSON.stringify
  // writes -0 as 0, and those are the two places this writer departs from it.
  fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      fc.pre(!hasIndexKey(value) && !hasNegativeZero(value));
      assert.equal(canonicalJson(value), JSON.stringify(sorted(value), null, 2));
    }),
  );
});

test("negative zero is written as -0 and read back as -0", () => {
  assert.equal(canonicalJson(-0), "-0");
  assert.ok(Object.is((JSON.parse(canonicalJson({ z: -0 })) as { z: number }).z, -0));
});

test("keys are ordered by code point, not by UTF-16 unit", () => {
  // U+1D518 comes after U+FFFF by code point; its first UTF-16 unit, U+D835,
  // comes before it.
  const text = canonicalJson({ "\u{1d518}": 2, "￿": 1 });
  assert.ok(text.indexOf("￿") < text.indexOf("\u{1d518}"));
});

test("anything JSON cannot hold is refused, naming where it is", () => {
  class Point {
    readonly x = 1;
  }
  // eslint-disable-next-line no-sparse-arrays
  const holed = [, 1];
  const refused: [unknown, RegExp][] = [
    [{ a: [1, Number.NaN] }, /^\$\["a"\]\[1\] is NaN/],
    [{ a: Number.POSITIVE_INFINITY }, /^\$\["a"\] is Infinity/],
    [{ a: undefined }, /^\$\["a"\] is undefined/],
    [[1, () => 1], /^\$\[1\] is function/],
    [{ n: 1n }, /^\$\["n"\] is bigint/],
    [{ s: Symbol("s") }, /^\$\["s"\] is symbol/],
    [holed, /^\$\[0\] is a hole/],
    [{ m: new Map() }, /^\$\["m"\] is a Map/],
    [new Point(), /^\$ is a Point/],
  ];
  for (const [value, message] of refused) {
    assert.throws(() => canonicalJson(value), { name: "TypeError", message });
  }
});
