/**
 * Purpose: move apart every set of rectangles in `fixtures/rects.json`, in the
 *   shape of `fixtures/rects-solved.json`.
 * Guarantees: a recorded position is the double the solver returned, so an
 *   exact comparison is bit for bit.
 */

import { removeOverlaps, type Rect } from "../src/vpsc.js";
import { readFixture, type Recorded } from "./fixture.js";

export interface RectCase {
  readonly name: string;
  readonly rects: Rect[];
  readonly separation: number;
  readonly bounds: [number, number, number, number] | null;
}

export const CASES = readFixture<RectCase[]>("rects.json");

/** Where the solver moves one case's rectangles. */
export function moved(each: RectCase): [number, number][] {
  return removeOverlaps(each.rects, each.separation, each.bounds ?? undefined);
}

/** Every case's positions, keyed by the case's name. */
export function solvedRects(): Record<string, [number, number][]> {
  return Object.fromEntries(CASES.map((each) => [each.name, moved(each)]));
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "rects-solved.json": () => solvedRects(),
};
