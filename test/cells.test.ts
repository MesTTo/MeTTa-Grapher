/**
 * Purpose: hold the reading of a cell's name and the order of a call's marks
 *   to their rules, and show the block lane laying a call's heads out in the
 *   order they were made past the tenth.
 * Owns resources: one engine, through `settledSource`, which disposes it
 *   however the run ends [source 2026-09-27T09:16:12+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { byCodePoint } from "tsmetta";
import { callCell, compareMarks } from "../src/cells.js";
import { compareCells } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

const mark = fc.stringMatching(/^[a-z0-9]{0,6}$/);

test("a call's cell is its source position and its mark, and nothing else is a call's", () => {
  fc.assert(fc.property(fc.nat({ max: 10_000 }), mark, (position, made) => {
    const cell = made === "" ? `h${position}` : `h${position}~${made}`;
    assert.deepEqual(callCell(cell), [position, made]);
  }));
  for (const cell of ["s1:(fact 3)", "h", "hx", "h1x~2", "&self", "h-1"]) assert.equal(callCell(cell), null, cell);
});

test("marks are totally ordered, and a run of digits by the number it spells", () => {
  fc.assert(fc.property(mark, mark, mark, (a, b, c) => {
    const sign = (n: number): number => Math.sign(n);
    assert.equal(sign(compareMarks(a, b)) + sign(compareMarks(b, a)), 0);
    assert.equal(compareMarks(a, b) === 0, a === b);
    if (compareMarks(a, b) <= 0 && compareMarks(b, c) <= 0) assert.ok(compareMarks(a, c) <= 0, `${a} ${b} ${c}`);
  }), { numRuns: 2000 });
  fc.assert(fc.property(fc.stringMatching(/^[a-z]{0,3}$/), fc.nat(), fc.nat(), (prefix, m, n) => {
    fc.pre(m !== n);
    assert.equal(Math.sign(compareMarks(`${prefix}${m}`, `${prefix}${n}`)), Math.sign(m - n));
  }));
  // Letters keep code-point order, and the first head is before every other.
  fc.assert(fc.property(fc.stringMatching(/^[a-z]{1,4}$/), fc.stringMatching(/^[a-z]{1,4}$/), (a, b) => {
    assert.equal(Math.sign(compareMarks(a, b)), Math.sign(byCodePoint(a, b)));
    assert.ok(compareMarks("", a) < 0);
  }));
});

test("a call's heads sort in the order they were made, past the tenth", () => {
  const made = ["h1", ...Array.from({ length: 11 }, (_, index) => `h1~${index + 1}`), "h1~c2", "h1~c10", "h1~m0"];
  const shuffled = [...made].reverse();
  assert.deepEqual(shuffled.sort(compareCells), made);
});

test("the block lane lays a twelve-way answer out in the order its heads were made", async () => {
  const frames = await settledSource("(= (pick) (superpose (a0 a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11)))\n!(pick)");
  const plan = blocksOf(runOf(frames, settings), settings);
  const turn = frames.findIndex((frame) => frame.kind === "answer" && (frame.slots ?? []).includes("h1~11"));
  assert.ok(turn >= 0, "a frame holds all twelve heads");
  const cells = ["h1", ...Array.from({ length: 11 }, (_, index) => `h1~${index + 1}`)];
  const glyphs = cells.map((cell) => {
    const found = (plan.primitives[turn] ?? []).find((primitive) => primitive.kind === "text" && primitive.key === `t:[${cell}]`);
    assert.ok(found !== undefined, `${cell} is drawn`);
    return { cell, x: found.x, y: found.y, size: found.size };
  });
  // Columns are read left to right and each top to bottom; a glyph within a
  // glyph's height of the one before it stands in the same column.
  const byX = [...glyphs].sort((left, right) => left.x - right.x);
  const columns: (typeof glyphs)[] = [];
  for (const glyph of byX) {
    const column = columns.at(-1);
    if (column !== undefined && glyph.x - (column[0] as (typeof glyphs)[number]).x < glyph.size) column.push(glyph);
    else columns.push([glyph]);
  }
  const read = columns.flatMap((column) => [...column].sort((left, right) => left.y - right.y).map((glyph) => glyph.cell));
  assert.deepEqual(read, cells);
});
