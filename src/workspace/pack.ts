/**
 * Purpose: put the programs where they can all be read, and keep a program
 *   being dragged from landing on top of another.
 * Assumes: each program reports the box its drawing occupies at REST [source:
 *   2026-10-01T01:23:19+10:00: src/workspace/app/camera.ts `organise` and
 *   src/workspace/app/programs.ts `boxOf`, which hand in `drawingSize`, one
 *   size for the whole run, or before an example has run the size its run was
 *   recorded taking].
 * Guarantees: `organised` answers a position for every box it was given, in the
 *   order it was given them, and never overlaps two boxes. `apart` moves boxes
 *   the least distance that separates them, which is what keeps a nudge from
 *   rearranging the canvas [tested 2026-09-27T20:40:34+10:00: test/workspace.test.ts
 *   "organising answers one place per program, in the order it was given
 *   them", "organising never overlaps two programs" and "separating leaves the
 *   one being dragged exactly where it is"].
 * Fails when: never. An empty workspace organises to an empty workspace
 *   [tested 2026-09-27T20:40:34+10:00: test/workspace.test.ts "one program organises to
 *   itself and none to nothing"].
 * Decides: the box a program claims is the one its drawing is laid out on for
 *   the whole run, not the one it needs right now. A program that is animating
 *   grows and shrinks, and packing against what it happens to be doing this
 *   frame would shove its neighbours around for the length of the run [source:
 *   2026-10-01T01:23:19+10:00: src/workspace/app/programs.ts `boxOf`].
 */

import { removeOverlaps, type Rect } from "../vpsc.js";

/** One thing to place: how big it is, and what it is. */
export interface Boxed {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

/** Where one went, as the CENTRE of its box. */
export interface Placed {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** The gap left between two programs, so their boxes do not touch. */
export const GAP = 48;

/**
 * How hard the program under the cursor resists being moved.
 *
 * Not infinite: the solver divides by the total weight of a block, and a weight
 * that swamps the arithmetic would leave everything else where it was.
 */
const PINNED = 10_000;

/**
 * Every program in rows, tallest first.
 *
 * Shelf packing: boxes go on a shelf until the next one would not fit the
 * width, then a new shelf opens below at the height of the tallest so far.
 * Sorting by height first is what keeps a shelf from being one tall box and a
 * lot of air. It is the standard first-fit-decreasing-height shelf, and for a
 * dozen programs on a canvas it is the right amount of machinery: there is
 * nothing here worth searching for.
 */
/**
 * How wide to fill a row so the block of programs ends up the shape of the
 * canvas it has to be read on.
 *
 * `n` boxes of `w` by `h` in `c` columns make a block `c*w` wide and
 * `ceil(n/c)*h` tall. Every `c` from one to `n` is tried and the one whose
 * block is nearest the canvas in LOG aspect wins, which is the measure that
 * treats twice too wide and twice too tall as the same mistake. Solving it in
 * closed form means dropping the ceiling, and the ceiling is most of the answer
 * at small counts: five programs on a canvas slightly taller than wide came out
 * in one column of five rather than two of three, a block two and a half times
 * further from the canvas's shape.
 *
 * Without any of this the row was a fixed 1200 units, which fits ONE drawing of
 * the default width: a dozen programs came out in a column a dozen tall, and
 * framing them all drew every one at an eighth of its size
 * [reported 2026-09-06].
 */
export function rowWidth(
  count: number,
  box: { readonly width: number; readonly height: number },
  aspect: number,
): number {
  const row = box.width + GAP;
  if (count <= 1 || !(box.width > 0) || !(box.height > 0) || !(aspect > 0)) return row;
  let best = 1;
  let nearest = Infinity;
  for (let columns = 1; columns <= count; columns += 1) {
    const wide = columns * box.width;
    const tall = Math.ceil(count / columns) * box.height;
    const miss = Math.abs(Math.log(wide / tall / aspect));
    if (miss < nearest) {
      nearest = miss;
      best = columns;
    }
  }
  return best * row;
}

export function organised(boxes: readonly Boxed[], width: number): Placed[] {
  if (boxes.length === 0) return [];
  const room = Math.max(width, Math.max(...boxes.map((box) => box.width)) + GAP);
  const order = [...boxes].sort((left, right) => right.height - left.height);
  const placed = new Map<string, Placed>();
  let x = GAP;
  let y = GAP;
  let shelf = 0;
  for (const box of order) {
    if (x > GAP && x + box.width > room) {
      x = GAP;
      y += shelf + GAP;
      shelf = 0;
    }
    placed.set(box.id, { id: box.id, x: x + box.width / 2, y: y + box.height / 2 });
    x += box.width + GAP;
    shelf = Math.max(shelf, box.height);
  }
  // Back into the order they arrived in, so a caller can zip them with its own
  // list rather than looking each one up.
  return boxes.map((box) => placed.get(box.id) as Placed);
}

/**
 * The same programs, moved the least that stops them overlapping.
 *
 * This is what runs while a program is being dragged, so it has to be stable:
 * the separation is computed from the boxes at rest and the dragged one is
 * PINNED, so the canvas opens around it rather than pushing back against the
 * cursor.
 */
export function apart(
  boxes: readonly (Boxed & Placed)[],
  pinned: string | null,
): Placed[] {
  if (boxes.length < 2) return boxes.map(({ id, x, y }) => ({ id, x, y }));
  // A rectangle here is its CENTRE and its size, which is what a program's
  // position already is, and the one being dragged is HEAVY rather than put
  // back afterwards: the solver moves what it can move least, so telling it
  // what may not move is what opens the canvas around the cursor instead of
  // leaving an overlap behind.
  const rects: Rect[] = boxes.map((box) => ({
    x: box.x,
    y: box.y,
    width: box.width + GAP,
    height: box.height + GAP,
    weight: box.id === pinned ? PINNED : 1,
  }));
  const placed = removeOverlaps(rects);
  return boxes.map((box, index) => {
    const at = placed[index] as [number, number];
    return { id: box.id, x: at[0], y: at[1] };
  });
}
