/**
 * Purpose: hold the overlap solver to its recorded arrangements and to the
 *   properties it promises.
 * Assumes: `fixtures/rects.json` is the input and `fixtures/rects-solved.json`
 *   what `vpsc-record.ts` answered for it when `npm run record` last ran.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SEPARATION_SLACK, type Rect } from "../src/vpsc.js";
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
});
