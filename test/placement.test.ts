/**
 * Purpose: hold `place` and `nearestFree` in src/placement.ts to what they
 *   promise, over generated occupants and obstacles: nothing placed comes
 *   within the gap of anything it shares a frame with, without a room each
 *   anchor is the free point nearest its target, and with one no free anchor
 *   needs the union drawn smaller.
 * Assumes: with whole-number boxes and targets the nearest free point has
 *   whole-number coordinates, since it is the target or the target's
 *   projection onto one box's edge line, clamped at most to another box's
 *   edge, so every whole-number point of a range holding every box is an
 *   exhaustive check [source: src/placement.ts `nearestFree`, the edge-line
 *   argument in its comment].
 * Guarantees: repeating an unchanged extent preserves anchors and clearance,
 *   including sparse and reordered frame keys.
 * [tested 2026-09-29T12:51:45+10:00: test/placement.test.ts persistent extents;
 * ai-battery-0/ai-tmp/ai-placement-166-test.log, nine placement checks passed]
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { nearestFree, place, type Edges, type Occupant, type Point, type Room } from "../src/placement.js";

const METRIC: Point = [800, 372];
const ROOM: Room = { size: [800, 372], pad: [36, 58] };

/** An extent round an anchor, as left, top, right, bottom, from a corner and a size. */
const extent = fc
  .tuple(fc.integer({ min: -40, max: 0 }), fc.integer({ min: -40, max: 0 }), fc.integer({ min: 4, max: 60 }), fc.integer({ min: 4, max: 60 }))
  .map(([left, top, width, height]): Edges => [left, top, left + width, top + height]);

/** Up to six occupants, each drawn at some of four frames and wanted at a point or beside one placed before it. */
const occupants = fc
  .array(
    fc.tuple(
      fc.uniqueArray(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 4 }),
      fc.array(extent, { minLength: 4, maxLength: 4 }),
      fc.tuple(fc.integer({ min: -60, max: 60 }), fc.integer({ min: -60, max: 60 })),
      fc.option(fc.nat(), { nil: null }),
    ),
    { minLength: 1, maxLength: 6 },
  )
  .map((made) =>
    made.map(([frames, shapes, at, beside], index): Occupant => ({
      key: `o${index}`,
      extents: new Map(frames.map((frame) => [frame, shapes[frame] as Edges])),
      target: { of: beside === null || index === 0 ? null : `o${beside % index}`, at: [at[0], at[1]] },
    })),
  );

const gap = fc.constantFrom(0, 10, 26);

/** How far apart two extents stand: the larger of their separations across and down. */
function apart(left: Edges, right: Edges): number {
  return Math.max(right[0] - left[2], left[0] - right[2], right[1] - left[3], left[1] - right[3]);
}

function shifted(edges: Edges, by: Point): Edges {
  return [edges[0] + by[0], edges[1] + by[1], edges[2] + by[0], edges[3] + by[1]];
}

/** Every pair sharing a frame stands at least the gap apart there. */
function assertClear(made: readonly Occupant[], anchors: ReadonlyMap<string, Point>, spacing: number): void {
  made.forEach((one, at) => {
    for (const other of made.slice(0, at)) {
      for (const [frame, own] of one.extents) {
        const theirs = other.extents.get(frame);
        if (theirs === undefined) continue;
        const distance = apart(shifted(own, anchors.get(one.key) as Point), shifted(theirs, anchors.get(other.key) as Point));
        assert.ok(distance >= spacing - 1e-6, `${one.key} and ${other.key} stand ${distance} apart at frame ${frame}`);
      }
    }
  });
}

/** Whether an anchor for `one` is clear of every occupant placed before it, as `place` defines clear. */
function clearAt(one: Occupant, anchor: Point, before: readonly Occupant[], anchors: ReadonlyMap<string, Point>, spacing: number): boolean {
  return before.every((other) =>
    [...one.extents].every(([frame, own]) => {
      const theirs = other.extents.get(frame);
      return theirs === undefined || apart(shifted(own, anchor), shifted(theirs, anchors.get(other.key) as Point)) >= spacing - 1e-6;
    }));
}

/** The scale the union, padded, needs to fit the room: 1 fills it exactly on one axis. */
function overflow(union: Edges): number {
  return Math.max((union[2] - union[0] + ROOM.pad[0]) / ROOM.size[0], (union[3] - union[1] + ROOM.pad[1]) / ROOM.size[1]);
}

function envelope(one: Occupant, anchor: Point): Edges {
  let whole: Edges | null = null;
  for (const own of one.extents.values()) {
    const moved = shifted(own, anchor);
    whole = whole === null ? moved : [Math.min(whole[0], moved[0]), Math.min(whole[1], moved[1]), Math.max(whole[2], moved[2]), Math.max(whole[3], moved[3])];
  }
  return whole as Edges;
}

function joined(left: Edges | null, right: Edges): Edges {
  return left === null ? right : [Math.min(left[0], right[0]), Math.min(left[1], right[1]), Math.max(left[2], right[2]), Math.max(left[3], right[3])];
}

/** Obstacle boxes with whole-number corners, as `nearestFree` takes them: open, so their edges are free. */
const boxes = fc.array(
  fc
    .tuple(fc.integer({ min: -30, max: 30 }), fc.integer({ min: -30, max: 30 }), fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }))
    .map(([left, top, width, height]): Edges => [left, top, left + width, top + height]),
  { maxLength: 8 },
);

describe("placing things drawn over a run", () => {
  test("persistent extents keep their anchors under repeated, sparse and reordered frame keys", () => {
    fc.assert(fc.property(occupants, gap, fc.integer({ min: 2, max: 40 }), (made, spacing, repeats) => {
      const expanded = made.map((one): Occupant => ({ ...one,
        extents: new Map([...one.extents].flatMap(([frame, extent]) =>
          Array.from({ length: repeats }, (_, i) => [(frame + 1) * 1000 + i / 3, [...extent] as Edges] as const)).reverse()),
      }));
      assert.deepEqual(place(expanded, spacing, METRIC), place(made, spacing, METRIC));
      assertClear(expanded, place(expanded, spacing, METRIC, new Map(), ROOM), spacing);
    }), { seed: 929, numRuns: 200 });
  });

  test("no two occupants ever come within the gap", () => {
    fc.assert(fc.property(occupants, gap, (made, spacing) => {
      assertClear(made, place(made, spacing, METRIC), spacing);
      assertClear(made, place(made, spacing, METRIC, new Map(), ROOM), spacing);
    }), { seed: 927, numRuns: 300 });
  });

  test("the anchor is the nearest free point", () => {
    fc.assert(fc.property(boxes, fc.integer({ min: -30, max: 60 }), fc.integer({ min: -30, max: 60 }), (obstacles, tx, ty) => {
      const found = nearestFree([tx, ty], obstacles, METRIC) as Point;
      const free = (x: number, y: number): boolean =>
        !obstacles.some((box) => box[0] < x && x < box[2] && box[1] < y && y < box[3]);
      const distance = (x: number, y: number): number => ((x - tx) / METRIC[0]) ** 2 + ((y - ty) / METRIC[1]) ** 2;
      assert.ok(free(found[0], found[1]), `(${found}) is inside a box`);
      let best: Point | null = null;
      for (let y = -31; y <= 61; y += 1) {
        for (let x = -31; x <= 61; x += 1) {
          if (!free(x, y)) continue;
          if (best === null || distance(x, y) < distance(best[0], best[1]) - 1e-15) best = [x, y];
        }
      }
      // The grid is scanned by y and then x, so the first of equally near points
      // is the one with the smaller y and then the smaller x.
      assert.deepEqual(found, best, `the nearest free point to (${tx}, ${ty})`);
    }), { seed: 927, numRuns: 400 });
  });

  test("with a room, no free anchor needs the union drawn smaller than the one chosen", () => {
    fc.assert(fc.property(occupants, gap, (made, spacing) => {
      const anchors = place(made, spacing, METRIC, new Map(), ROOM);
      let union: Edges | null = null;
      made.forEach((one, at) => {
        const chosen = anchors.get(one.key) as Point;
        if (union !== null) {
          const reached = overflow(joined(union, envelope(one, chosen)));
          const before = made.slice(0, at);
          let least = Infinity;
          for (let y = -160; y <= 160; y += 2) {
            for (let x = -160; x <= 160; x += 2) {
              if (!clearAt(one, [x, y], before, anchors, spacing)) continue;
              least = Math.min(least, overflow(joined(union, envelope(one, [x, y]))));
            }
          }
          assert.ok(reached <= least + 1e-6, `${one.key} needs ${reached} where a free anchor needs ${least}`);
        }
        union = joined(union, envelope(one, chosen));
      });
    }), { seed: 927, numRuns: 60 });
  });

  test("a point two units aside is nearer than one a unit above, in the stage's metric", () => {
    // (2/800)^2 and (1/372)^2 are 6.25e-6 and 7.2e-6 of a room squared, less
    // than 1e-6 apart, which is what counted as a tie when squares were
    // compared against the drawing's tolerance, and the smaller y then won.
    assert.deepEqual(nearestFree([0, 0], [[-50, -1, 2, 50]], METRIC), [2, 0]);
  });

  test("a target beside an occupant not yet placed, an occupant placed twice and an extent that is not finite are refused", () => {
    const one = (key: string, of: string | null, box: Edges = [0, 0, 10, 10]): Occupant =>
      ({ key, extents: new Map([[0, box]]), target: { of, at: [0, 0] } });
    assert.throws(() => place([one("a", "b")], 0, METRIC), /not placed before it/);
    assert.throws(() => place([one("a", null), one("a", null)], 0, METRIC), /placed twice/);
    assert.throws(() => place([one("a", null, [0, 0, Number.NaN, 10])], 0, METRIC), /not finite/);
    assert.throws(() => place([{ key: "a", extents: new Map(), target: { of: null, at: [0, 0] } }], 0, METRIC), /drawn at no frame/);
    assert.throws(() => place([], 0, METRIC, new Map([["x", [0, 0]]])), /start empty/);
  });
});
