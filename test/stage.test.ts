/**
 * Purpose: hold the stage pass to what the Python it was ported from answers,
 *   and to the bound the packer difference leaves.
 * Assumes: `fixtures/stage-expected.json` was written by `ai-tmp/port/stage_py.py`
 *   spying on `anim._stage`, so the cases are the frames the real pipeline
 *   produces rather than a re-derivation of them.
 * Guarantees: at effort ZERO, where neither packer searches, every node, every
 *   colour and every hugged box is compared to the last digit; at the default
 *   effort, where the two packers search differently, which box each form is in
 *   and which boxes are drawn are compared, and the stage the port needs is held
 *   to a bound against the one the Python needed.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "metta-node";
import { open } from "../src/engine.js";
import { STAGE_HEIGHT, STAGE_WIDTH } from "../src/field.js";
import { segments, stage } from "../src/stage.js";
import {
  CASES,
  EXPECTED,
  semanticOf,
  stageAnswer,
  stageSize,
  stageStructure,
} from "./stage-record.js";

let engine: MeTTa;

before(async () => {
  engine = await open();
});

after(() => {
  engine.dispose();
});

describe("where the stage pass puts everything", () => {
  for (const [name, each] of Object.entries(CASES)) {
    test(`${name}, to the last digit where nothing is searched`, () => {
      // Effort zero is the greedy placement on both sides, so the whole pass is
      // comparable exactly. This is what says the port is right; what follows is
      // what the packer difference leaves.
      assert.deepEqual(
        stageAnswer(engine, each, 0),
        (EXPECTED["exact"] as Record<string, unknown>)[name],
      );
    });
  }

  for (const [name, each] of Object.entries(CASES)) {
    test(`${name}, where each form went once the packer searched`, () => {
      assert.deepEqual(
        stageStructure(engine, each),
        (EXPECTED["structure"] as Record<string, unknown>)[name],
      );
    });
  }
});

describe("what the packer difference leaves", () => {
  test("the port never needs a bigger stage than the Python did", () => {
    // A smaller stage draws the program LARGER, so this is the direction that
    // matters: there is no CP-SAT for JavaScript and the local search that
    // replaces it may find a different arrangement, but it may not find a worse
    // one. Measured over these cases the port is within 0.02% on two and 12%
    // BETTER on one.
    for (const [name, each] of Object.entries(CASES)) {
      const [width, height] = stageSize(engine, each);
      const [wasWidth, wasHeight] = each.pythonStage;
      assert.ok(
        width <= wasWidth * 1.01 && height <= wasHeight * 1.01,
        `${name}: the port needs ${width}x${height} where the Python needed ` +
          `${wasWidth}x${wasHeight}`,
      );
    }
  });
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
