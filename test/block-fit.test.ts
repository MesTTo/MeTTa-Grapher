/**
 * Purpose: verify fitted block ink against its endpoint rectangles independently
 *   of the animation schedule, including uniform glyph proportions, containment
 *   and preservation of endpoint opacity and stroke width during interpolation.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { fitBlockInk, interpolate, interpolateCarry, makePrimitive, pathBounds, primitiveSvg } from "../src/blocks.js";
import type { Bounds } from "../src/field.js";
import { ADVANCE } from "../src/typefaces.js";
import { inkOpacities } from "./svg-ink.js";

const room = fc.tuple(fc.integer({ min: -500, max: 500 }), fc.integer({ min: -500, max: 500 }),
  fc.integer({ min: 1, max: 500 }), fc.integer({ min: 1, max: 500 }))
  .map(([x, y, w, h]): Bounds => [x, y, x + w, y + h]);
const near = (actual: number, expected: number): void => {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
};

test("fitted ink is the largest centred uniform fit and every primitive follows one logarithmic scale", () => {
  const fraction = fc.integer({ min: 0, max: 100 }).map(value => value / 100);
  const glyph = fc.record({ cells: fc.integer({ min: 1, max: 1000 }), x: fraction, y: fraction,
    fill: fc.integer({ min: 1, max: 100 }).map(value => value / 100),
    aspect: fc.option(fc.integer({ min: 1, max: 40 }).map(value => value / 10), { nil: undefined }) });
  fc.assert(fc.property(room, room, fc.array(glyph, { minLength: 1, maxLength: 8 }), fraction, (from, to, glyphs, between) => {
    const w = from[2] - from[0], h = from[3] - from[1];
    const source = [
      makePrimitive({ kind: "path", key: "b", identity: "b", tx: from[0], ty: from[1], w, h, radius: 3, strokeWidth: 2, dash: "3 5",
        path: `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z` }),
      makePrimitive({ kind: "hit", key: "r", x: from[0], y: from[1], w, h }),
      ...glyphs.map((glyph, i) => {
        const size = Math.min(w / (glyph.cells * ADVANCE * (glyph.aspect ?? 1)), h) * glyph.fill;
        const width = size * glyph.cells * ADVANCE * (glyph.aspect ?? 1);
        return makePrimitive({ kind: "text", key: `t${i}`, identity: `t${i}`, role: "symbol",
          text: "x".repeat(glyph.cells), size, backing: "#21262d", w: width, h: size,
          ...(glyph.aspect === undefined ? {} : { textScaleX: glyph.aspect }),
          x: from[0] + width / 2 + (w - width) * glyph.x,
          y: from[1] + size / 2 + (h - size) * glyph.y });
      }),
    ];
    const fitted = fitBlockInk(source, from, to);
    const scale = Math.min((to[2] - to[0]) / w, (to[3] - to[1]) / h);
    const box = pathBounds(fitted[0]!);
    near(box[2] - box[0], w * scale);
    near(box[3] - box[1], h * scale);
    near(box[0] + box[2], to[0] + to[2]);
    near(box[1] + box[3], to[1] + to[3]);
    fitted.slice(2).forEach((one, i) => {
      const was = source[i + 2]!;
      near(one.x, box[0] + (was.x - from[0]) * scale);
      near(one.y, box[1] + (was.y - from[1]) * scale);
      near(one.size, was.size * scale);
      near(one.textScaleX ?? 1, was.textScaleX ?? 1);
    });
    const restored = fitBlockInk(fitted, box, from);
    restored.forEach((one, i) => {
      const was = source[i]!;
      for (const key of ["x", "y", "tx", "ty", "w", "h"] as const) near(one[key], was[key]);
    });
    for (const amount of [0, .25, .5, .75, between, 1]) {
      const drawing = interpolateCarry(source, fitted, amount);
      const box = pathBounds(drawing.find(one => one.kind === "path")!);
      near((box[2] - box[0]) / w, scale ** amount);
      near((box[3] - box[1]) / h, scale ** amount);
      for (const one of drawing) {
        const was = source.find(p => p.key === one.key)!;
        for (const key of ["w", "h", "radius", "strokeWidth"] as const) near(one[key], was[key] * scale ** amount);
        if (one.dash) one.dash.split(" ").forEach((length, i) => near(Number(length), Number(was.dash.split(" ")[i]) * scale ** amount));
      }
      for (const text of drawing.filter(one => one.kind === "text")) {
        const was = source.find(one => one.key === text.key)!;
        const width = text.size * text.text.length * ADVANCE * (text.textScaleX ?? 1);
        const oldWidth = was.size * was.text.length * ADVANCE * (was.textScaleX ?? 1);
        near(text.textScaleX ?? 1, was.textScaleX ?? 1);
        near(text.size / was.size, width / oldWidth);
        near(text.size / was.size, scale ** amount);
        const svg = primitiveSvg([text]);
        const renderedSize = Number(/font-size="([^"]+)"/.exec(svg)![1]);
        const renderedWidth = renderedSize * text.text.length * ADVANCE * (text.textScaleX ?? 1);
        const x = Number(/\bx="([^"]+)"/.exec(svg)![1]), y = Number(/\by="([^"]+)"/.exec(svg)![1]);
        near(renderedSize / text.size, 1);
        assert.ok(x - renderedWidth / 2 >= box[0] - .01 && x + renderedWidth / 2 <= box[2] + .01 &&
          y - renderedSize / 2 >= box[1] - .01 && y + renderedSize / 2 <= box[3] + .01,
        `${text.key} escapes its backing at ${amount}`);
      }
    }
  }), { seed: 290901, numRuns: 300 });
});

test("fitting retains path coordinates written in scientific notation", () => {
  const from: Bounds = [1e-7, -2e-7, 4e-7, 6e-7], to: Bounds = [11, 23, 71, 103];
  const ink = makePrimitive({ kind: "path", key: "tiny", identity: "tiny",
    path: "M 1e-7 -2E-7 L 4e-7 -2E-7 L 4e-7 6E-7 L 1e-7 6E-7 Z" });
  pathBounds(ink).forEach((value, axis) => near(value, from[axis]!));
  const fitted = fitBlockInk([ink], from, to);
  const contained: Bounds = [26, 23, 56, 103];
  pathBounds(fitted[0]!).forEach((value, axis) => near(value, contained[axis]!));
  const keys = (items: readonly typeof ink[]) => [...inkOpacities(`<svg>${primitiveSvg(items)}</svg>`).keys()];
  assert.deepEqual(keys([ink]), keys(fitted), "numeric exponent spelling cannot change a path's paint identity");
  pathBounds(interpolate([ink], fitted, .5)[0]!).forEach((value, axis) => near(value, (from[axis]! + contained[axis]!) / 2));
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

test("a retained outline interpolates its stroke coverage with its geometry", () => {
  fc.assert(fc.property(fc.double({ min: 0, max: 4, noNaN: true }),
    fc.double({ min: 0, max: 4, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }),
    (oldWidth, newWidth, between) => {
      const old = makePrimitive({ kind: "path", key: "b:[h0]", identity: "b",
        path: "M 0 0 L 4 0 L 4 5 Z", strokeWidth: oldWidth });
      const next = { ...old, strokeWidth: newWidth };
      for (const amount of [0, between, 1])
        near(interpolate([old], [next], amount)[0]!.strokeWidth, oldWidth * (1 - amount) + newWidth * amount);
    }), { seed: 300092, numRuns: 200 });
});
