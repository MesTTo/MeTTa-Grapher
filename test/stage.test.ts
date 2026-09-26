/**
 * Purpose: hold the stage pass to its recorded answers, and to what it promises
 *   whatever it is given.
 * Assumes: `fixtures/stage-expected.json` is what `stage-record.ts` answered when
 *   `npm run record` last ran.
 * Guarantees: at effort zero, where the packer keeps its greedy placement, and
 *   at the default effort, where it searches, every node, every colour, every
 *   hugged box, which box holds each form and the stage size are compared to the
 *   last digit; over generated rooms and nodes, every box `hugged` draws lies in
 *   its room and covers the padded span of what it holds there.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import {
  Form,
  REGION_LABEL,
  REGION_PAD,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  Step,
  type RegionBox,
} from "../src/field.js";
import type { FrameNode } from "../src/frames.js";
import { cellOf, extentOf, hugged, segments, stage } from "../src/stage.js";
import { CASES, EFFORTS, semanticOf, stageAnswer } from "./stage-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, unknown>>("stage-expected.json");

/** A node of one form at a point, a width and a scale, which is all hugging reads. */
function nodeAt(
  cell: string,
  index: number,
  at: { x: number; y: number; width: number; scale: number },
): FrameNode {
  return {
    key: `${cell}.${index}`,
    text: "",
    role: "leaf",
    width: at.width,
    x: at.x,
    y: at.y,
    fill: "",
    border: "",
    borderOpacity: 1,
    textColor: "",
    hollow: false,
    active: false,
    control: false,
    label: "",
    leaf: true,
    cell,
    scale: at.scale,
  };
}

let engine: MeTTa;

before(async () => {
  engine = await open();
});

after(() => {
  engine.dispose();
});

describe("where the stage pass puts everything", () => {
  for (const [section, effort] of Object.entries(EFFORTS)) {
    for (const [name, each] of Object.entries(CASES)) {
      test(`${name}, ${section} (effort ${effort})`, () => {
        assert.deepEqual(
          stageAnswer(engine, each, effort),
          (EXPECTED[section] as Record<string, unknown>)[name],
        );
      });
    }
  }
});

describe("what the stage pass promises whatever it is given", () => {
  test("nothing it was given is written into", () => {
    // Every frame comes back new, so a caller can stage the same frames twice.
    for (const each of Object.values(CASES)) {
      const semantic = each.semantic.map((record) => semanticOf(engine, record));
      const before_ = JSON.stringify(each.frames);
      stage(each.frames, semantic, { bottomInset: each.bottomInset, effort: 0 });
      assert.equal(JSON.stringify(each.frames), before_);
    }
  });

  test("the box a cell was put in is one that is drawn", () => {
    // Which is the fact the holder map carries and nothing downstream can
    // recover. A box is CLIPPED to the room it was allocated, so a form wider
    // than its allocation is inside no box by geometry: guessing the holder by
    // containment finds nothing to hold 904 of 2,794 forms, which is why the map
    // travels rather than being re-derived.
    for (const [name, each] of Object.entries(CASES)) {
      const staged = stage(
        each.frames,
        each.semantic.map((record) => semanticOf(engine, record)),
        { bottomInset: each.bottomInset, effort: 0 },
      );
      let checked = 0;
      staged.frames.forEach((frame, index) => {
        const drawn = new Set((frame.regions ?? []).map((region) => region.key));
        for (const [cell, key] of staged.holders[index] as Map<string, string>) {
          assert.ok(drawn.has(key), `${name} frame ${index}: ${cell} names ${key}, which is not drawn`);
          checked += 1;
        }
      });
      assert.ok(checked > 0, `${name}: no cell was placed at all`);
    }
  });

  test("a box is drawn inside the room it was allocated, round everything it holds there", () => {
    // The allocation decides how much room a box may take, and hugging how much
    // of it to draw: the padded span of the box's nodes, cut at the room. Rooms
    // and nodes are generated anywhere, so contents overflow their room, lie
    // wholly outside it, or belong to a region with no box; a pane key holds
    // its one form in place of the region's box.
    const coordinate = fc.double({ min: -1500, max: 1500, noNaN: true });
    const length = fc.double({ min: 0, max: 900, noNaN: true });
    const room = fc.record({
      key: fc.constantFrom("r0", "r1", "r2", "r0/f0", "r1/f1"),
      x: coordinate,
      y: coordinate,
      width: length,
      height: length,
    });
    const node = fc.record({
      form: fc.nat(3),
      x: coordinate,
      y: coordinate,
      width: length,
      scale: fc.double({ min: 0.1, max: 3, noNaN: true }),
    });
    fc.assert(
      fc.property(
        fc.uniqueArray(room, { selector: (one) => one.key, minLength: 1, maxLength: 5 }),
        fc.array(fc.nat(3), { minLength: 4, maxLength: 4 }),
        fc.array(node, { maxLength: 12 }),
        (rooms, regionOf, placed) => {
          const boxes: RegionBox[] = rooms.map((one) => ({ ...one, label: one.key, style: "space" }));
          const forms = regionOf.map((region, index) => new Form(`f${index}`, `r${region}`, 10, 10));
          const nodes = placed.map((one, index) => nodeAt(`f${one.form}`, index, one));
          const [drawn, holders] = hugged(boxes, new Step(forms), nodes);
          const roomOf = new Map(boxes.map((one) => [one.key, one]));
          const drawnOf = new Map(drawn.map((one) => [one.key, one]));
          // `x + width` is `left + (right - left)`, which may pass `right` by
          // the last bit.
          const slack = (of: RegionBox) => 1e-9 * (1 + Math.abs(of.x) + Math.abs(of.y) + of.width + of.height);
          for (const box of drawn) {
            const was = roomOf.get(box.key) as RegionBox;
            assert.ok(box.width >= 0 && box.height >= 0, `${box.key} was drawn ${box.width}x${box.height}`);
            assert.ok(
              was.x <= box.x && box.x + box.width <= was.x + was.width + slack(was)
                && was.y <= box.y && box.y + box.height <= was.y + was.height + slack(was),
              `${box.key} was drawn at ${box.x},${box.y} ${box.width}x${box.height} outside its room ` +
                `${was.x},${was.y} ${was.width}x${was.height}`,
            );
          }
          for (const one of nodes) {
            const key = holders.get(cellOf(one));
            if (key === undefined) continue;
            const box = drawnOf.get(key);
            assert.ok(box !== undefined, `${cellOf(one)} is held by ${key}, which is not drawn`);
            const was = roomOf.get(key) as RegionBox;
            const [left, right, top, bottom] = extentOf(one);
            const within = [
              Math.max(was.x, left - REGION_PAD),
              Math.min(was.x + was.width, right + REGION_PAD),
              Math.max(was.y, top - REGION_PAD - REGION_LABEL),
              Math.min(was.y + was.height, bottom + REGION_PAD),
            ] as const;
            if (within[0] > within[1] || within[2] > within[3]) continue;
            assert.ok(
              box.x <= within[0] && within[1] <= box.x + box.width + slack(was)
                && box.y <= within[2] && within[3] <= box.y + box.height + slack(was),
              `${key} does not cover ${one.key}`,
            );
          }
        },
      ),
    );
  });

  test("a run with no forms at all keeps the nominal stage", () => {
    const empty = stage([], [], {});
    assert.deepEqual(empty.stage, [STAGE_WIDTH, STAGE_HEIGHT]);
    assert.deepEqual(empty.frames, []);
  });

  test("a run and what its frames mean have to be the same length", () => {
    const each = Object.values(CASES)[0] as (typeof CASES)[string];
    assert.throws(
      () => stage(each.frames, [], {}),
      /frames and 0 of what they mean/,
    );
  });

  test("every frame belongs to exactly one segment, in order", () => {
    // A call is the unit that holds still, so the frames partition into calls
    // and nothing is staged twice or left out.
    for (const [name, each] of Object.entries(CASES)) {
      const semantic = each.semantic.map((record) => semanticOf(engine, record));
      const grouped = segments(semantic);
      assert.deepEqual(
        grouped.flat(),
        semantic.map((_one, index) => index),
        `${name}: the segments are not the frames in order`,
      );
    }
  });
});
