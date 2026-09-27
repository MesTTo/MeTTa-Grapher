/**
 * Purpose: hold the stage pass to its recorded answers, and to what it promises
 *   whatever it is given.
 * Assumes: `fixtures/stage-expected.json` is what `stage-record.ts` answered when
 *   `npm run record` last ran [source: tools/record-fixtures.mjs, which writes
 *   every file a record module claims].
 * Guarantees: for every case, every node, every colour, every box, which box
 *   holds each form and the stage size are compared to the last digit; the
 *   pass writes nothing into what it is given, every holder it names is a box
 *   it draws, an empty run keeps the nominal stage, and frames without their
 *   meaning are refused [tested 2026-09-27T20:34:00+10:00: test/stage.test.ts].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { STAGE_HEIGHT, STAGE_WIDTH } from "../src/field.js";
import { stage } from "../src/stage.js";
import { CASES, semanticOf, stageAnswer } from "./stage-record.js";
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
  for (const [name, each] of Object.entries(CASES)) {
    test(name, () => {
      assert.deepEqual(stageAnswer(engine, each), EXPECTED[name]);
    });
  }
});

describe("what the stage pass promises whatever it is given", () => {
  test("nothing it was given is written into", () => {
    // Every frame comes back new, so a caller can stage the same frames twice.
    for (const each of Object.values(CASES)) {
      const semantic = each.semantic.map((record) => semanticOf(engine, record));
      const before_ = JSON.stringify(each.frames);
      stage(each.frames, semantic, { bottomInset: each.bottomInset });
      assert.equal(JSON.stringify(each.frames), before_);
    }
  });

  test("the box a cell was put in is one that is drawn", () => {
    // Which is the fact the holder map carries: a hyperpose's forms sit in
    // panes nested in their space's box, so containment by geometry finds two
    // boxes round each of them and cannot say which one holds it.
    for (const [name, each] of Object.entries(CASES)) {
      const staged = stage(
        each.frames,
        each.semantic.map((record) => semanticOf(engine, record)),
        { bottomInset: each.bottomInset },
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

});
