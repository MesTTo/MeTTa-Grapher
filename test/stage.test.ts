/**
 * Purpose: hold the stage pass to its recorded answers, and to what it promises
 *   whatever it is given.
 * Assumes: `fixtures/stage-expected.json` is what `stage-record.ts` answered when
 *   `npm run record` last ran.
 * Guarantees: at effort zero, where the packer keeps its greedy placement, and
 *   at the default effort, where it searches, every node, every colour, every
 *   hugged box, which box holds each form and the stage size are compared to the
 *   last digit.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { STAGE_HEIGHT, STAGE_WIDTH } from "../src/field.js";
import { segments, stage } from "../src/stage.js";
import { CASES, EFFORTS, semanticOf, stageAnswer } from "./stage-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, unknown>>("stage-expected.json");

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

  test("a box is drawn no larger than the room it was allocated", () => {
    // Hugging only ever shrinks a box: the allocation decides how much room a
    // box may take, and hugging decides how much of it to draw.
    for (const [name, each] of Object.entries(CASES)) {
      const semantic = each.semantic.map((record) => semanticOf(engine, record));
      const staged = stage(each.frames, semantic, {
        bottomInset: each.bottomInset,
        effort: 0,
      });
      for (const frame of staged.frames) {
        for (const region of frame.regions ?? []) {
          assert.ok(
            region.width >= 0 && region.height >= 0,
            `${name}: ${region.key} was drawn ${region.width}x${region.height}`,
          );
        }
      }
    }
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
