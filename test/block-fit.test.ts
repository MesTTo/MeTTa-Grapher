/**
 * Purpose: verify fitted block ink against its endpoint rectangles independently
 *   of the animation schedule, including nonuniform scale, inverse mapping
 *   and preservation of endpoint opacity during interpolation.
 * Guarantees: generated rooms exercise both expansion and contraction on each axis.
 *   [source 2026-09-29T09:11:01+10:00: test/block-fit.test.ts:room and its fit/inverse property]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { fitBlockInk, interpolate, makePrimitive, pathBounds, primitiveSvg } from "../src/blocks.js";
import type { Bounds } from "../src/field.js";

const room = fc.tuple(fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }),
  fc.integer({ min: 1, max: 500 }), fc.integer({ min: 1, max: 500 }))
  .map(([x, y, w, h]): Bounds => [x, y, x + w, y + h]);
const near = (actual: number, expected: number): void => {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
};

test("fitted ink reaches every room edge and its inverse restores glyphs and hit areas", () => {
  fc.assert(fc.property(room, room, (from, to) => {
    const w = from[2] - from[0], h = from[3] - from[1];
    const source = [
      makePrimitive({ kind: "path", key: "b", identity: "b", tx: from[0], ty: from[1], w, h,
        path: `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z` }),
      makePrimitive({ kind: "text", key: "t", identity: "t", x: from[0] + w / 3, y: from[1] + h / 2,
        text: "value", size: 17, role: "symbol" }),
      makePrimitive({ kind: "hit", key: "r", x: from[0], y: from[1], w, h }),
    ];
    const fitted = fitBlockInk(source, from, to);
    pathBounds(fitted[0]!).forEach((value, axis) => near(value, to[axis]!));
    near(fitted[1]!.x, to[0] + (to[2] - to[0]) / 3);
    near(fitted[1]!.y, (to[1] + to[3]) / 2);
    const restored = fitBlockInk(fitted, to, from);
    restored.forEach((one, i) => {
      const was = source[i]!;
      for (const key of ["x", "y", "tx", "ty", "w", "h", "size"] as const) near(one[key], was[key]);
      near(one.textScaleX ?? 1, was.textScaleX ?? 1);
    });
    for (const amount of [0, .25, .5, .75, 1]) {
      const glyph = interpolate(fitted, source, amount).find(one => one.kind === "text")!;
      near(glyph.size * (glyph.textScaleX ?? 1),
        fitted[1]!.size * fitted[1]!.textScaleX! * (1 - amount) + 17 * amount);
    }
    assert.ok(primitiveSvg(fitted).includes('scale(') || fitted[1]!.textScaleX === 1);
  }), { seed: 290901, numRuns: 300 });
});

test("fitting retains path coordinates written in scientific notation", () => {
  const from: Bounds = [1e-7, -2e-7, 4e-7, 6e-7], to: Bounds = [11, 23, 71, 103];
  const ink = makePrimitive({ kind: "path", key: "tiny", identity: "tiny",
    path: "M 1e-7 -2E-7 L 4e-7 -2E-7 L 4e-7 6E-7 L 1e-7 6E-7 Z" });
  pathBounds(ink).forEach((value, axis) => near(value, from[axis]!));
  const fitted = fitBlockInk([ink], from, to);
  pathBounds(fitted[0]!).forEach((value, axis) => near(value, to[axis]!));
  pathBounds(interpolate([ink], fitted, .5)[0]!).forEach((value, axis) => near(value, (from[axis]! + to[axis]!) / 2));
});

test("interpolation preserves endpoint opacity through missing, renamed and incompatible ink", () => {
  const strength = fc.integer({ min: 0, max: 100 }).map(value => value / 100);
  fc.assert(fc.property(strength, strength, strength, (oldOpacity, newOpacity, between) => {
    const old = makePrimitive({ kind: "text", key: "t:[h0,1]", identity: "value", text: "$x", opacity: oldOpacity });
    const fresh = { ...old, opacity: newOpacity };
    const path = makePrimitive({ kind: "path", key: "b:[h0,1]", identity: "value", path: "M 0 0 L 4 5 Z", opacity: oldOpacity });
    const pairs = [
      [[], [fresh]], [[old], []], [[old], [fresh]],
      [[old], [{ ...fresh, identity: "other" }]],
      [[old], [{ ...fresh, text: "value" }]],
      [[path], [{ ...path, path: "M 0 0 C 1 2 3 4 5 6 Z", opacity: newOpacity }]],
    ] as const;
    for (const [before, after] of pairs) for (const amount of [0, between, 1]) {
      const sum = (ink: readonly { opacity: number }[]) => ink.reduce((total, one) => total + one.opacity, 0);
      near(sum(interpolate(before, after, amount, 1 - amount)), sum(before) * (1 - amount) + sum(after) * amount);
    }
  }), { seed: 290929, numRuns: 300 });
});
