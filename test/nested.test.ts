/**
 * Purpose: hold `separateNested` to what it promises over generated nested
 *   drawings: every level ends its gap apart, a level already apart does not
 *   move, a box carries what it holds rigidly, and a box nested in itself is
 *   refused.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { boxRound } from "../src/field.js";
import { separateNested, type Edges, type Move, type Nesting, type Piece } from "../src/nested.js";
import { SEPARATION_SLACK } from "../src/vpsc.js";

/** Room enough that every generated level can be arranged inside it. */
const WIDE: Edges = [-1e5, -1e5, 1e5, 1e5];

/** Boxes hugged round what they hold, as the packer draws them. */
function hugging(parents: ReadonlyMap<string, string>): Nesting {
  return {
    parent: (box) => parents.get(box),
    drawn: (_box, inside) => (inside === null ? null : boxRound(inside)),
    room: () => WIDE,
  };
}

const shifted = (edges: Edges, move: Move): Edges =>
  [edges[0] + move[0], edges[1] + move[1], edges[2] + move[0], edges[3] + move[1]];

/** Whether two rectangles stand `gap` apart, less the slack, on at least one axis. */
function apart(left: Edges, right: Edges, gap: number): boolean {
  const need = gap - SEPARATION_SLACK - 1e-6;
  return Math.max(left[0], right[0]) - Math.min(left[2], right[2]) >= need ||
    Math.max(left[1], right[1]) - Math.min(left[3], right[3]) >= need;
}

/** A drawing of up to three boxes at the top, each holding up to two, and pieces anywhere. */
const drawing = fc
  .record({
    tops: fc.integer({ min: 1, max: 3 }),
    inner: fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 3, maxLength: 3 }),
    pieces: fc.array(
      fc.record({
        x: fc.double({ min: 0, max: 400, noNaN: true }),
        y: fc.double({ min: 0, max: 400, noNaN: true }),
        width: fc.double({ min: 4, max: 80, noNaN: true }),
        height: fc.double({ min: 4, max: 40, noNaN: true }),
        home: fc.nat(),
        active: fc.boolean(),
      }),
      { minLength: 1, maxLength: 9 },
    ),
    gap: fc.double({ min: 0, max: 30, noNaN: true }),
  })
  .map(({ tops, inner, pieces, gap }) => {
    const parents = new Map<string, string>();
    const boxes: string[] = [];
    for (let top = 0; top < tops; top += 1) {
      boxes.push(`t${top}`);
      for (let child = 0; child < (inner[top] as number); child += 1) {
        boxes.push(`t${top}.${child}`);
        parents.set(`t${top}.${child}`, `t${top}`);
      }
    }
    // A piece's home is a box, or the top when its number runs past them.
    const homes = [...boxes, undefined];
    const made: Piece[] = pieces.map(({ x, y, width, height, home, active }) => ({
      edges: [x, y, x + width, y + height],
      box: homes[home % homes.length],
      weight: active ? 1e6 : 1,
    }));
    return { parents, boxes, pieces: made, gap };
  });

test("every level of a nested drawing ends its gap apart, a box measured round what it holds", () => {
  fc.assert(
    fc.property(drawing, ({ parents, boxes, pieces, gap }) => {
      const nesting = hugging(parents);
      const moved = separateNested(pieces, boxes, nesting, gap);
      const edges = pieces.map((piece, index) => shifted(piece.edges, moved.pieces[index] as Move));
      const extent = (box: string): Edges | null => {
        let inside: Edges | null = null;
        const grow = (more: Edges | null): void => {
          if (more === null) return;
          inside = inside === null ? more : [
            Math.min(inside[0], more[0]), Math.min(inside[1], more[1]),
            Math.max(inside[2], more[2]), Math.max(inside[3], more[3]),
          ];
        };
        pieces.forEach((piece, index) => { if (piece.box === box) grow(edges[index] as Edges); });
        for (const child of boxes) if (parents.get(child) === box) grow(extent(child));
        return nesting.drawn(box, inside, [0, 0]);
      };
      for (const level of [...boxes, undefined]) {
        const items: Edges[] = [];
        pieces.forEach((piece, index) => { if (piece.box === level) items.push(edges[index] as Edges); });
        for (const box of boxes) {
          if ((parents.get(box) ?? undefined) !== level) continue;
          const drawn = extent(box);
          if (drawn !== null) items.push(drawn);
        }
        for (let first = 0; first < items.length; first += 1) {
          for (let second = first + 1; second < items.length; second += 1) {
            assert.ok(apart(items[first] as Edges, items[second] as Edges, gap),
              `${String(level)}: ${JSON.stringify(items[first])} and ${JSON.stringify(items[second])} closer than ${gap}`);
          }
        }
      }
    }),
    { numRuns: 400 },
  );
});

test("a level whose items already stand the gap apart does not move", () => {
  // A row of pieces each the gap and a bit clear of the last, in one box and at
  // the top: nothing overlaps, so nothing may move.
  fc.assert(
    fc.property(
      fc.array(fc.record({ width: fc.double({ min: 4, max: 60, noNaN: true }), clear: fc.double({ min: 0.5, max: 40, noNaN: true }) }), { minLength: 1, maxLength: 8 }),
      fc.double({ min: 0, max: 30, noNaN: true }),
      fc.boolean(),
      (row, gap, boxed) => {
        let at = 0;
        const pieces: Piece[] = row.map(({ width, clear }) => {
          const edges: Edges = [at, 0, at + width, 20];
          at += width + gap + clear;
          return { edges, box: boxed ? "b" : undefined, weight: 1 };
        });
        const moved = separateNested(pieces, boxed ? ["b"] : [], hugging(new Map()), gap);
        for (const move of moved.pieces) assert.deepEqual(move, [0, 0]);
      },
    ),
    { numRuns: 300 },
  );
});

test("a box that gives way carries what it holds without rearranging it", () => {
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 30, noNaN: true }),
      fc.double({ min: -30, max: 30, noNaN: true }),
      (gap, offset) => {
        // Two pieces already apart inside box b, and a heavy piece at the top
        // lying across b's box: b gives way as one.
        const pieces: Piece[] = [
          { edges: [0, 0, 20, 20], box: "b", weight: 1 },
          { edges: [20 + gap + 5, 0, 60 + gap, 20], box: "b", weight: 1 },
          { edges: [10 + offset, 10, 50 + offset, 30], box: undefined, weight: 1e6 },
        ];
        const moved = separateNested(pieces, ["b"], hugging(new Map()), gap);
        assert.deepEqual(moved.pieces[0], moved.pieces[1]);
        assert.deepEqual(moved.boxes.get("b"), moved.pieces[0]);
      },
    ),
    { numRuns: 200 },
  );
});

test("a box nested inside itself is refused, naming it", () => {
  const parents = new Map([["a", "b"], ["b", "a"]]);
  assert.throws(
    () => separateNested([{ edges: [0, 0, 1, 1], box: "a", weight: 1 }], ["a", "b"], hugging(parents), 4),
    (error: unknown) => error instanceof RangeError && /sits inside itself/.test(error.message),
  );
});
