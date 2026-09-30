/**
 * Purpose: hold the structural path index to the filters it replaces, over
 *   generated primitive arrays and queries.
 * Assumes: `beneath` and `beneathSpan` in src/binding-drawing.ts define what
 *   stands under a path and under a span [source 2026-09-30T11:05:00+10:00:
 *   src/binding-drawing.ts beneath, beneathSpan].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { beneath, beneathSpan } from "../src/binding-drawing.js";
import { makePrimitive, pathKey, type Primitive } from "../src/blocks.js";
import { primitivesAt, primitivesUnder, primitivesUnderSpan } from "../src/primitive-index.js";

/** A path over few cells and indices, so arrays share prefixes and repeat paths. */
const path = fc.tuple(fc.constantFrom("h0", "h1", "s:(f a, b]"), fc.array(fc.nat({ max: 2 }), { maxLength: 3 }))
  .map(([cell, at]) => [cell, ...at] as const);

/** A primitive at a path, or one whose key names none, as a relative binding key does. */
const primitive = fc.oneof(
  fc.tuple(fc.constantFrom("path", "text", "hit") as fc.Arbitrary<Primitive["kind"]>, path, fc.constantFrom("", ":lit", ":glow"))
    .map(([kind, at, suffix]) => makePrimitive({ kind, key: `${kind === "path" ? "b" : kind === "text" ? "t" : "r"}:${pathKey(at)}${suffix}` })),
  fc.constantFrom("path:", "text:0", "text:").map((key) => makePrimitive({ kind: "text", key })),
);

const ink = fc.array(primitive, { maxLength: 24 });
const same = (actual: readonly Primitive[], expected: readonly Primitive[]): void =>
  assert.ok(actual.length === expected.length && actual.every((one, i) => one === expected[i]), "same primitives in the same order");

test("primitivesUnder and primitivesAt equal the filters they replace, in order, duplicates kept", () => {
  fc.assert(fc.property(ink, fc.oneof(path, fc.constant([] as const)), (primitives, query) => {
    same(primitivesUnder(primitives, query), primitives.filter((one) => beneath(one.at ?? [], query)));
    same(primitivesAt(primitives, query),
      primitives.filter((one) => beneath(one.at ?? [], query) && (one.at ?? []).length === query.length));
  }), { seed: 30011, numRuns: 500 });
});

test("primitivesUnderSpan equals beneathSpan's filter for a subterm and for a run of siblings", () => {
  fc.assert(fc.property(ink, fc.constantFrom("h0", "h1"), fc.array(fc.nat({ max: 2 }), { maxLength: 3 }),
    fc.option(fc.integer({ min: 0, max: 3 }), { nil: undefined }), (primitives, cell, root, run) => {
      same(primitivesUnderSpan(primitives, [cell], root, run),
        primitives.filter((one) => beneathSpan(one.at ?? [], [cell], root, run)));
    }), { seed: 30012, numRuns: 500 });
});

test("an index answers again for the same array without rebuilding what it answered", () => {
  const primitives = [makePrimitive({ kind: "text", key: "t:[h0,1]" }), makePrimitive({ kind: "path", key: "b:[h0]" })];
  same(primitivesUnder(primitives, ["h0"]), primitives);
  same(primitivesUnder(primitives, ["h0"]), primitives);
  same(primitivesAt(primitives, ["h0", 1]), [primitives[0]!]);
});
