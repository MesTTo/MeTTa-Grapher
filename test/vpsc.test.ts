/**
 * Purpose: hold the overlap solver to the arrangement the Python it was ported
 *   from answers, and to the properties it promises.
 * Assumes: `test/fixtures/rects.json` is the input and `rects-solved.json` what
 *   the Python answered for it, both checked in.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { SEPARATION_SLACK, removeOverlaps, type Rect } from "../src/vpsc.js";

interface Case {
  name: string;
  rects: Rect[];
  separation: number;
  bounds: [number, number, number, number] | null;
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));

const CASES = read("rects.json") as Case[];
const SOLVED = read("rects-solved.json") as Record<string, [string, string][]>;

/** The exact double, so a comparison cannot be decided by how each side rounds. */
function hex(value: number): string {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  if (value === 0) return "0x0.0p+0";
  const sign = value < 0 ? "-" : "";
  const exponent = Number((bits >> 52n) & 0x7ffn) - 1023;
  const mantissa = (bits & 0xfffffffffffffn).toString(16).padStart(13, "0");
  return `${sign}0x1.${mantissa}p${exponent >= 0 ? "+" : ""}${exponent}`;
}

const moved = (each: Case): [number, number][] =>
  removeOverlaps(each.rects, each.separation, each.bounds ?? undefined);

describe("moving rectangles apart", () => {
  for (const each of CASES) {
    test(`${each.name}: the same arrangement the Python answers`, () => {
      assert.deepEqual(
        moved(each).map(([x, y]) => [hex(x), hex(y)]),
        SOLVED[each.name],
      );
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
    const pinned = CASES.find((each) => each.name === "pinned") as Case;
    const placed = moved(pinned);
    const heavy = pinned.rects[0] as Rect;
    const [x, y] = placed[0] as [number, number];

    assert.ok(Math.abs(x - heavy.x) < 0.01 && Math.abs(y - heavy.y) < 0.01);
    assert.ok(placed.slice(1).some(([, other]) => Math.abs(other - heavy.y) > 1));
  });
});
