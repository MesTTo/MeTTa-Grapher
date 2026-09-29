/**
 * Purpose: hold lifetime placement to fixed anchors, containment and disjoint
 *   rooms, and prove that replacing equal forms does not reserve them together.
 * Assumes: generated turns name stable cells in a fixed region tree
 *   [source 2026-09-29T17:36:15+10:00: src/blocks.ts stageProgram].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Sym } from "tsmetta";
import { stageProgram, type Turn } from "../src/blocks.js";
import { Region, STAGE_WIDTH, STAGE_HEIGHT } from "../src/field.js";

test("equal forms with disjoint lives reuse the same room regardless of their count", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 80 }), fc.boolean(), (count, length, branches) => {
    const atom = new Sym("x".repeat(length));
    const turns: Turn[] = Array.from({ length: count }, (_, index) => [[branches ? `h0~${index}` : `h${index}`, atom]]);
    const places = turns.map(turn => new Map(turn.map(([cell]) => [cell, "self"])));
    const root = new Region("self", "self");
    const many = stageProgram(turns, places, [root]);
    const one = stageProgram(turns.slice(0, 1), places.slice(0, 1), [root]);
    assert.ok(many.stage.every((value, axis) => Math.abs(value - one.stage[axis]!) < 1e-8));
    assert.ok(Math.abs(many.scale - one.scale) < 1e-8);
    const at = many.frames.map(frame => frame.boxes.map(box => [box.x, box.y, box.w, box.h]));
    assert.ok(at.every(room => room.every((box, index) =>
      box.every((value, axis) => Math.abs(value - at[0]![index]![axis]!) < 1e-8))));
  }), { seed: 290930, numRuns: 80 });
});

test("a call's coexisting heads stay in reading order through changing lifetimes and sizes", () => {
  fc.assert(fc.property(fc.array(fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
    { minLength: 1, maxLength: 12 }), masks => {
    const turns: Turn[] = masks.map((mask, turn) => [
      ["stored", new Sym("definition")] as const,
      ...mask.flatMap((shown, index) => shown ? [[`h0~${index}`, new Sym("x".repeat(1 + index * 3 + turn))] as const] : []),
    ]);
    const places = turns.map(turn => new Map(turn.map(([cell]) => [cell, "self"])));
    const staged = stageProgram(turns, places, [new Region("self", "self")]);
    const anchors = new Map<string, readonly number[]>();
    for (const frame of staged.frames) {
      const heads = frame.boxes.map((box, index) => ({ box, cell: frame.cells[index]! }))
        .filter(({ cell }) => cell !== "stored");
      const read = [...heads].sort((a, b) => Math.abs(a.box.x - b.box.x) < 1e-8 ? a.box.y - b.box.y : a.box.x - b.box.x);
      assert.deepEqual(read.map(({ cell }) => cell), heads.map(({ cell }) => cell));
      frame.boxes.forEach((box, index) => {
        const cell = frame.cells[index]!, anchor = [box.x, box.y];
        if (anchors.has(cell)) assert.deepEqual(anchor, anchors.get(cell));
        else anchors.set(cell, anchor);
      });
    }
  }), { seed: 290932, numRuns: 100 });
});

test("short simultaneous answers use columns that fit the nominal stage", () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 40 }), count => {
    const turn: Turn = Array.from({ length: count }, (_, index) => [`h0~${index}`, new Sym(`v${index}`)]);
    const staged = stageProgram([turn], [new Map(turn.map(([cell]) => [cell, "self"]))], [new Region("self", "self")]);
    assert.deepEqual(staged.stage, [0, 0, STAGE_WIDTH, STAGE_HEIGHT]);
  }), { seed: 290933, numRuns: 40 });
});

test("generated nested rooms contain their forms and keep every cell's anchor", () => {
  fc.assert(fc.property(fc.array(fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
    { minLength: 1, maxLength: 12 }), masks => {
    const children = [0, 1, 2].map(index => new Region(`store:${index}`, `room ${index}`));
    const root = new Region("self", "self", "space", false, children);
    const turns: Turn[] = masks.map(mask => mask.flatMap((shown, index) =>
      shown ? [[`h${index}`, new Sym("x".repeat(1 + index * 7))] as const] : []));
    const places = turns.map(turn => new Map(turn.map(([cell]) => [cell, `store:${Number(cell.slice(1)) % 3}`])));
    const staged = stageProgram(turns, places, [root]);
    const anchors = new Map<string, readonly number[]>();
    staged.frames.forEach((frame, index) => {
      frame.boxes.forEach((box, at) => {
        const cell = frame.cells[at]!, room = frame.regions.find(region => region.key === places[index]!.get(cell))!;
        const anchor = [box.x, box.y];
        if (anchors.has(cell)) assert.deepEqual(anchor, anchors.get(cell));
        else anchors.set(cell, anchor);
        assert.ok(box.x >= room.x - 1e-8 && box.y >= room.y - 1e-8 &&
          box.x + box.w <= room.x + room.width + 1e-8 && box.y + box.h <= room.y + room.height + 1e-8);
      });
      const peers = frame.regions.filter(region => region.key !== "self");
      peers.forEach((a, at) => peers.slice(at + 1).forEach(b => {
        assert.ok(Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) <= 1e-8 ||
          Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) <= 1e-8);
      }));
    });
  }), { seed: 290931, numRuns: 100 });
});
