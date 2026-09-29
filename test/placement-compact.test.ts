/**
 * Purpose: compare swept placement with exhaustive candidate scoring, including
 * open obstacle edges, frame costs and both global tie thresholds.
 * Assumes: finite ordered rectangles and positive room and metric dimensions.
 * [source 2026-09-29T11:09:15+10:00: src/placement.ts:compactest]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { compactest, nearestFree, type Edges, type Point, type Room } from "../src/placement.js";
import { readFixture } from "./fixture.js";

interface Grid {
  readonly target: Point;
  readonly boxes: readonly Edges[];
  readonly scale: Point;
  readonly within: Edges;
  readonly extents: readonly (readonly [number, Edges])[];
  readonly contents: readonly (readonly [number, Edges])[];
  readonly room: Room;
}

// This oracle enumerates the written rule. It has no sweep, insertion searches
// or shared coverage state with the implementation. Time: O(X Y (B + F)).
function exhaustive(input: Grid): Point | null {
  const contents = new Map(input.contents);
  const coordinates = (axis: 0 | 1): number[] => [...new Set([
    input.within[axis], input.within[axis + 2]!,
    Math.min(Math.max(input.target[axis], input.within[axis]), input.within[axis + 2]!),
    ...input.boxes.flatMap(box => [box[axis], box[axis + 2]!]),
    ...input.extents.flatMap(([frame, own]) => {
      const content = contents.get(frame);
      return content === undefined ? [] : [content[axis] - own[axis], content[axis + 2]! - own[axis + 2]!];
    }),
  ].filter(at => at >= input.within[axis] && at <= input.within[axis + 2]!))];
  const candidates: { point: Point; cost: number; distance: number }[] = [];
  for (const x of coordinates(0)) for (const y of coordinates(1)) {
    if (input.boxes.some(([left, top, right, bottom]) => left + 1e-6 < x && x < right - 1e-6 && top + 1e-6 < y && y < bottom - 1e-6)) continue;
    let cost = 0;
    for (const [frame, own] of input.extents) {
      const moved: Edges = [x + own[0], y + own[1], x + own[2], y + own[3]], held = contents.get(frame);
      const union: Edges = held === undefined ? moved : [Math.min(held[0], moved[0]), Math.min(held[1], moved[1]), Math.max(held[2], moved[2]), Math.max(held[3], moved[3])];
      cost += Math.max((union[2] - union[0] + input.room.pad[0]) / input.room.size[0], (union[3] - union[1] + input.room.pad[1]) / input.room.size[1]);
    }
    candidates.push({ point: [x, y], cost, distance: Math.hypot((x - input.target[0]) / input.scale[0], (y - input.target[1]) / input.scale[1]) });
  }
  const cheapest = candidates.reduce((least, one) => Math.min(least, one.cost), Infinity);
  const cheap = candidates.filter(one => one.cost <= cheapest + 1e-6);
  const nearest = cheap.reduce((least, one) => Math.min(least, one.distance), Infinity);
  const tied = cheap.filter(one => one.distance <= nearest + 1e-6 / Math.max(...input.scale));
  return tied.sort((a, b) => a.point[1] - b.point[1] || a.point[0] - b.point[0])[0]?.point ?? null;
}

const selected = (input: Grid): Point | null => compactest(input.target, input.boxes, input.scale, input.within,
  new Map(input.extents), new Map(input.contents), input.room);
const coordinate = fc.tuple(fc.integer({ min: -12, max: 12 }), fc.constantFrom(0, 1e-6, -1e-6, 1e-7, -1e-7)).map(([whole, part]) => whole + part);
const rectangle: fc.Arbitrary<Edges> = fc.tuple(coordinate, coordinate, coordinate, coordinate)
  .map(([a, b, c, d]) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]);
const dimensions: fc.Arbitrary<Point> = fc.tuple(fc.integer({ min: 1, max: 1000 }), fc.integer({ min: 1, max: 1000 }));

test("a placement with no concurrent content keeps the nearest free anchor", () => {
  fc.assert(fc.property(fc.array(rectangle, { maxLength: 8 }), rectangle,
    fc.tuple(coordinate, coordinate), dimensions, rectangle, (boxes, within, target, size, own) => {
      const actual = compactest(target, boxes, size, within, new Map([[0, own]]), new Map(), { size, pad: [36, 58] });
      const expected = nearestFree(target, boxes, size, within);
      if (actual === null || expected === null) { assert.equal(actual, expected); return; }
      const distance = ([x, y]: Point): number => Math.hypot((x - target[0]) / size[0], (y - target[1]) / size[1]);
      // The allocator treats subpixel distances as ties; nearestFree can return
      // the exact target before reaching its boundary tie pass.
      assert.ok(distance(actual) <= distance(expected) + 1e-6 / Math.max(...size));
    }), { seed: 290932, numRuns: 600 });
});

test("swept placement equals exhaustive scoring at every generated candidate", () => {
  fc.assert(fc.property(
    fc.array(rectangle, { maxLength: 8 }), rectangle, fc.tuple(coordinate, coordinate), dimensions,
    fc.array(fc.tuple(rectangle, fc.option(rectangle, { nil: null })), { minLength: 1, maxLength: 5 }), dimensions,
    (boxes, within, target, scale, frames, size) => {
      const input: Grid = { boxes, within, target, scale, room: { size, pad: [36, 58] },
        extents: frames.map(([own], frame) => [frame, own]),
        contents: frames.flatMap(([, content], frame) => content === null ? [] : [[frame, content] as const]),
      };
      assert.deepEqual(selected(input), exhaustive(input));
    },
  ), { seed: 2909131, numRuns: 600 });
});

test("the captured recorded-run placement keeps its exact selected anchor", () => {
  const input = readFixture<Grid & { expected: Point }>("placement-grid.json");
  assert.deepEqual(selected(input), input.expected);
  assert.deepEqual(exhaustive(input), input.expected);
});

test("candidate grids larger than a JavaScript argument list retain their minimum", () => {
  const count = 512;
  const input: Grid = { target: [count / 2, count / 2], scale: [800, 372], within: [-1, -1, count + 1, count + 1],
    boxes: Array.from({ length: count }, (_, at) => [at, at, at + .4, at + .4]),
    extents: [[0, [-.25, -.25, .25, .25]]], contents: [[0, [0, 0, count, count]]],
    room: { size: [800, 372], pad: [36, 58] },
  };
  assert.deepEqual(selected(input), input.target);
});
