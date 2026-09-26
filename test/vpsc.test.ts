/**
 * Purpose: hold the overlap solver to its recorded arrangements and to the
 *   properties it promises.
 * Assumes: `fixtures/rects.json` is the input and `fixtures/rects-solved.json`
 *   what `vpsc-record.ts` answered for it when `npm run record` last ran.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { removeOverlaps, SEPARATION_SLACK, type Rect } from "../src/vpsc.js";
import { readFixture } from "./fixture.js";
import { CASES, moved, type RectCase } from "./vpsc-record.js";

const SOLVED = readFixture<Record<string, [number, number][]>>("rects-solved.json");

describe("moving rectangles apart", () => {
  for (const each of CASES) {
    test(`${each.name}: the recorded arrangement, to the last bit`, () => {
      assert.deepEqual(moved(each), SOLVED[each.name]);
    });
  }

  test("nothing is left overlapping, beyond the slack", () => {
    for (const each of CASES) {
      const placed = moved(each).map(([x, y], index) => ({
        ...(each.rects[index] as Rect),
        x,
        y,
      }));
      const wanted = Math.max(0, each.separation - SEPARATION_SLACK);
      for (let first = 0; first < placed.length; first += 1) {
        for (let second = first + 1; second < placed.length; second += 1) {
          const left = placed[first] as Rect;
          const right = placed[second] as Rect;
          const across = (left.width + right.width) / 2 - Math.abs(left.x - right.x);
          const down = (left.height + right.height) / 2 - Math.abs(left.y - right.y);
          assert.ok(
            across <= -wanted + 1e-6 || down <= -wanted + 1e-6,
            `${each.name}: ${first} and ${second} still overlap`,
          );
        }
      }
    }
  });

  test("a heavy rectangle holds its place and the others give way", () => {
    // Which is the whole point of the weights for a drawing: the thing that is
    // happening does not get shoved aside by the things that are not.
    const pinned = CASES.find((each) => each.name === "pinned") as RectCase;
    const placed = moved(pinned);
    const heavy = pinned.rects[0] as Rect;
    const [x, y] = placed[0] as [number, number];

    assert.ok(Math.abs(x - heavy.x) < 0.01 && Math.abs(y - heavy.y) < 0.01);
    assert.ok(placed.slice(1).some(([, other]) => Math.abs(other - heavy.y) > 1));
  });

  test("two overlapping rectangles move along one axis only", () => {
    // The one where their overlap, counting the gap asked for, is the smaller,
    // and the other axis is left where it was, to rounding: the solver puts an
    // unconstrained rectangle back at its weight times its place over its
    // weight, which can land one bit off. The vertical pass once read a pair the
    // horizontal pass had just put exactly the gap apart as still overlapping,
    // by rounding, and pushed it apart vertically as well: a-recursive-call's
    // equation went 303 units down after being cleared sideways by 18.
    const size = fc.double({ min: 1, max: 400, noNaN: true });
    const weight = fc.constantFrom(1, 7.5, 1e6);
    const pair = fc
      .record({
        x: fc.double({ min: -500, max: 500, noNaN: true }),
        y: fc.double({ min: -500, max: 500, noNaN: true }),
        widths: fc.tuple(size, size),
        heights: fc.tuple(size, size),
        // Where the second stands, as a fraction of the reach at which it would
        // stop overlapping the first, so every pair drawn overlaps.
        along: fc.double({ min: -0.999, max: 0.999, noNaN: true }),
        down: fc.double({ min: -0.999, max: 0.999, noNaN: true }),
        weights: fc.tuple(weight, weight),
        separation: fc.double({ min: 0, max: 40, noNaN: true }),
      })
      .map(({ x, y, widths, heights, along, down, weights, separation }) => {
        const reachX = (widths[0] + widths[1]) / 2 + separation;
        const reachY = (heights[0] + heights[1]) / 2 + separation;
        const rects: Rect[] = [
          { x, y, width: widths[0], height: heights[0], weight: weights[0] },
          { x: x + along * reachX, y: y + down * reachY, width: widths[1], height: heights[1], weight: weights[1] },
        ];
        return { rects, separation };
      });
    fc.assert(
      fc.property(pair, ({ rects, separation }) => {
        const [first, second] = rects as [Rect, Rect];
        const across = (first.width + second.width) / 2 - Math.abs(first.x - second.x) + separation;
        const down = (first.height + second.height) / 2 - Math.abs(first.y - second.y) + separation;
        fc.pre(across > 0 && down > 0);
        const [[x1, y1], [x2, y2]] = removeOverlaps(rects, separation) as [[number, number], [number, number]];
        const sideways = across <= down;
        const apart = sideways
          ? Math.abs(x1 - x2) - (first.width + second.width) / 2
          : Math.abs(y1 - y2) - (first.height + second.height) / 2;
        assert.ok(
          apart >= separation - SEPARATION_SLACK,
          `${apart} apart ${sideways ? "sideways" : "down"}, asked for ${separation}`,
        );
        const still = sideways ? [y1 - first.y, y2 - second.y] : [x1 - first.x, x2 - second.x];
        assert.ok(
          still.every((moved) => Math.abs(moved) <= 1e-9),
          `moved ${sideways ? "down" : "sideways"} by ${still.join(", ")} as well`,
        );
      }),
      { numRuns: 2000 },
    );
  });
});
