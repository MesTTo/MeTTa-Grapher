/**
 * Purpose: hold every run's placement to its recorded distance from the most
 *   compact stage the run allows, and hold that bound to what makes it one: no
 *   placement the model accepts goes below it, and a bound with a room factor
 *   swapped in one term does.
 * Assumes: `fixtures/packing-bound.json` is what `packing-record.ts` answered
 *   when `npm run record` last ran [source: tools/record-fixtures.mjs, which
 *   writes every file a record module claims]. The model is one space's units
 *   over four turns, pairwise at least the gap apart at every turn they share,
 *   inside the space's box, which is what `stage` keeps [source: src/stage.ts
 *   `placeSpace`, `place` at FORM_GAP and `padded`].
 * Guarantees: each run's certificate at the fixture clock is compared to the
 *   last digit [source 2026-09-29T02:55:04+10:00: packingAnswer in test/packing-record.ts], and every
 *   recorded ratio is at least 1; over the old bound-generator's inputs, forms
 *   of sides 0 to 600 in rooms of 0.35 to 3 times the square root of their
 *   padded area on each side, every placement `place` makes, with a room and
 *   without, and every random placement the model accepts has a
 *   `packingWorst` at least the bound, less a relative 1e-9 for rounding
 *   [tested 2026-09-27T21:20:20+10:00: node --test build/test/packing.test.js];
 *   a bound whose widest-unit term uses roomX, or whose tallest-unit term uses
 *   roomY, fails that property [tested 2026-09-27T21:20:20+10:00: node --test
 *   build/test/packing.test.js].
 * Owns resources: the wall-clock regression temporarily replaces Date.now and
 *   restores the original method even when an assertion fails.
 * [source 2026-09-29T02:55:04+10:00: the ambient.mock.restore finally clause below]
 */

import assert from "node:assert/strict";
import { describe, mock, test } from "node:test";
import fc from "fast-check";
import { place, type Edges, type Occupant, type Point } from "../src/placement.js";
import type { PackedTurn, Packing } from "../src/stage.js";
import { real } from "./arbitraries.js";
import { readFixture } from "./fixture.js";
import { TERMS, packingAnswer, packingBound, packingWorst, runs, type Certificate, type Terms } from "./packing-record.js";
import { sourceTodo } from "./catalog-pending.js";

const EXPECTED = readFixture<Record<string, Certificate>>("packing-bound.json");

/** The turns a generated space is drawn over. */
const TURNS = 4;

/** One space's units, the pads its box keeps, the gap, the room's shape and three ways to place them. */
const models = fc.record({
  shapes: fc.array(
    fc.record({
      at: fc.uniqueArray(fc.integer({ min: 0, max: TURNS - 1 }), { minLength: 1, maxLength: TURNS }),
      sizes: fc.array(fc.tuple(real(0, 600), real(0, 600), real(0, 1), real(0, 1)), { minLength: TURNS, maxLength: TURNS }),
      target: fc.tuple(real(-600, 600), real(-600, 600)),
      anywhere: fc.tuple(real(-2000, 2000), real(-2000, 2000)),
    }),
    { minLength: 1, maxLength: 6 },
  ),
  gap: fc.constantFrom(0, 10, 26),
  side: real(0, 40),
  label: real(0, 40),
  shares: fc.tuple(fc.double({ min: 0.35, max: 3, noNaN: true }), fc.double({ min: 0.35, max: 3, noNaN: true })),
});

type Model = typeof models extends fc.Arbitrary<infer T> ? T : never;

/** The occupants a model places: each unit's extent round its anchor at every turn it is drawn. */
function occupantsOf(model: Model): Occupant[] {
  return model.shapes.map((shape, index) => ({
    key: `u${index}`,
    extents: new Map(shape.at.map((turn) => {
      const [width, height, across, down] = shape.sizes[turn] as [number, number, number, number];
      return [turn, [-across * width, -down * height, (1 - across) * width, (1 - down) * height] as Edges];
    })),
    target: { of: null, at: shape.target },
  }));
}

/** A room the shape the model asks for, sized from the largest turn's padded area, as the old generator sized it. */
function roomOf(model: Model, occupants: readonly Occupant[]): Point {
  let largest = 0;
  for (let turn = 0; turn < TURNS; turn += 1) {
    let area = 0;
    for (const occupant of occupants) {
      const edges = occupant.extents.get(turn);
      if (edges !== undefined) area += (edges[2] - edges[0] + model.gap) * (edges[3] - edges[1] + model.gap);
    }
    largest = Math.max(largest, area);
  }
  const span = Math.sqrt(largest);
  return [Math.max(1, model.shares[0] * span), Math.max(1, model.shares[1] * span)];
}

/** Whether the model accepts anchors: every two units at least the gap apart at every turn both are drawn. */
function accepted(occupants: readonly Occupant[], anchors: ReadonlyMap<string, Point>, gap: number): boolean {
  return occupants.every((one, index) => occupants.slice(0, index).every((other) =>
    [...one.extents].every(([turn, own]) => {
      const theirs = other.extents.get(turn);
      if (theirs === undefined) return true;
      const a = anchors.get(one.key) as Point;
      const b = anchors.get(other.key) as Point;
      return Math.max(
        b[0] + theirs[0] - (a[0] + own[2]),
        a[0] + own[0] - (b[0] + theirs[2]),
        b[1] + theirs[1] - (a[1] + own[3]),
        a[1] + own[1] - (b[1] + theirs[3]),
      ) >= gap - 1e-6;
    })));
}

/** A placement as the stage reports it: each turn's units, its space's box round them, and the union of the boxes. */
function packingOf(model: Model, occupants: readonly Occupant[], anchors: ReadonlyMap<string, Point>, room: Point): Packing {
  const pad: Point = [2 * model.side, 2 * model.side + model.label];
  let union: Edges | null = null;
  const turns: PackedTurn[] = [];
  for (let turn = 0; turn < TURNS; turn += 1) {
    const units = occupants.flatMap((occupant) => {
      const edges = occupant.extents.get(turn);
      if (edges === undefined) return [];
      const [x, y] = anchors.get(occupant.key) as Point;
      return [{ edges: [x + edges[0], y + edges[1], x + edges[2], y + edges[3]] as Edges, pad }];
    });
    let held: Edges | null = null;
    for (const { edges } of units) {
      held = held === null ? edges : [Math.min(held[0], edges[0]), Math.min(held[1], edges[1]), Math.max(held[2], edges[2]), Math.max(held[3], edges[3])];
    }
    const extent: Edges | null = held === null
      ? null
      : [held[0] - model.side, held[1] - model.side - model.label, held[2] + model.side, held[3] + model.side];
    if (extent !== null) {
      union = union === null ? extent : [Math.min(union[0], extent[0]), Math.min(union[1], extent[1]), Math.max(union[2], extent[2]), Math.max(union[3], extent[3])];
    }
    turns.push({ units, extent });
  }
  return { union, room, gap: model.gap, turns };
}

/** Whether no placement of a model goes below the bound `terms` make: `place`'s, with a room and without, and a random one the model accepts. */
function holdsFor(terms: Terms, model: Model): boolean {
  const occupants = occupantsOf(model);
  const room = roomOf(model, occupants);
  const pad: Point = [2 * model.side, 2 * model.side + model.label];
  const placements: ReadonlyMap<string, Point>[] = [
    place(occupants, model.gap, room),
    place(occupants, model.gap, room, new Map(), { size: room, pad }),
  ];
  const random = new Map(model.shapes.map((shape, index): [string, Point] => [`u${index}`, shape.anywhere]));
  if (accepted(occupants, random, model.gap)) placements.push(random);
  return placements.every((anchors) => {
    const packing = packingOf(model, occupants, anchors, room);
    const bound = packingBound(packing, terms);
    return packing.union === null || bound === null || packingWorst(packing.union, room, model.gap) >= bound.value * (1 - 1e-9);
  });
}

/** A bound whose widest-unit term uses the room's width where it takes the room's height. */
const WIDTH_ACROSS: Terms = { ...TERMS, width: (widest, room) => widest * room[0] };
/** A bound whose tallest-unit term uses the room's height where it takes the room's width. */
const HEIGHT_DOWN: Terms = { ...TERMS, height: (tallest, room) => tallest * room[1] };

describe("how far the placement is from the most compact stage", () => {
  test("the record holds every run and nothing else", () => {
    assert.deepEqual(Object.keys(EXPECTED).sort(), runs().map(([name]) => name).sort());
  });

  for (const [name, source] of runs()) {
    test(`${name}: its stage against its bound, to the last digit`, async (t) => {
      const answer = await packingAnswer(source);
      await t.test("recorded certificate", { todo: sourceTodo(source, "packing") }, () =>
        assert.deepEqual(JSON.parse(JSON.stringify(answer)), EXPECTED[name]));
      assert.ok(answer.ratio >= 1, `${name}: the stage is ${answer.ratio} of its bound`);
    });
  }

  test("wall-clock inputs repeat and the prior clock survives success and failure", async () => {
    const realClock = Date.now;
    const ambient = mock.method(Date, "now", () => 1800000000123);
    try {
      const first = await packingAnswer("!(current-time)");
      assert.equal(Date.now, ambient);
      ambient.mock.mockImplementation(() => 1800000000000);
      assert.deepEqual(await packingAnswer("!(current-time)"), first);
      assert.equal(Date.now, ambient);
      await assert.rejects(packingAnswer("!("));
      assert.equal(Date.now, ambient);
    } finally { ambient.mock.restore(); }
    assert.equal(Date.now, realClock);
  });

  test("no placement the model accepts goes below the bound", () => {
    fc.assert(fc.property(models, (model) => {
      assert.ok(holdsFor(TERMS, model), "a placement went below the bound");
    }), { seed: 927, numRuns: 400 });
  });

  test("a bound with a room factor swapped in one term fails that property", () => {
    for (const [what, terms] of [["the widest unit against the room's width", WIDTH_ACROSS], ["the tallest unit against the room's height", HEIGHT_DOWN]] as const) {
      const run = fc.check(fc.property(models, (model) => holdsFor(terms, model)), { seed: 927, numRuns: 400 });
      assert.ok(run.failed, `a bound measuring ${what} went unnoticed over ${run.numRuns} models`);
    }
  });
});
