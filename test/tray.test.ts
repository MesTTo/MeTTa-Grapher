/**
 * Purpose: hold the answer belt to what it was recorded deciding, and to the
 *   three things it promises whatever it is given.
 * Assumes: `fixtures/tray-expected.json` is what `tray-record.ts` answered when
 *   `npm run record` last ran.
 * Guarantees: every belt, every item's place, every squeeze and every dropped
 *   lane is compared, so a drift here fails against the record rather than in a
 *   picture.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { STAGE_HEIGHT } from "../src/field.js";
import { traySvg } from "../src/frames.js";
import {
  TRAY_BUDGET,
  TRAY_LANE_MIN,
  TRAY_MARGIN,
  trayLanes,
  trayView,
} from "../src/tray.js";
import {
  CASES,
  beltAnswers,
  collectedOf,
  optionsOf,
  trayAnswers,
} from "./tray-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, Record<string, unknown>>>("tray-expected.json");

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = beltAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("what the belt shows at one frame", () => {
  for (const [name, each] of Object.entries(CASES.cases)) {
    test(name, () => {
      const drawn = trayAnswers(engine, name, each);
      const expected = EXPECTED["views"] as Record<string, unknown>;
      for (const [key, view] of Object.entries(drawn)) {
        assert.deepEqual(view, expected[key], key);
      }
    });
  }

  test("how many lanes are drawn, at every band", () => {
    assert.deepEqual(answers["lanes"], EXPECTED["lanes"]);
  });

  test("what the belt says about what it is not showing", () => {
    assert.deepEqual(answers["notes"], EXPECTED["notes"]);
  });

  test("an item is measured the way a node is", () => {
    assert.deepEqual(answers["widths"], EXPECTED["widths"]);
  });
});

describe("what the belt promises whatever it is given", () => {
  test("answer lettering stays visible when the canvas is transparent or changes colour", () => {
    const tray = trayView([{ key: "h0#0", atom: engine.parse("(tag a)"), lane: 0, lanes: 1 }]);
    const lettering = (background: string): string => /<text class="mg-belt-answer"[^>]*>[^<]*<\/text>/.exec(traySvg(tray, background))![0];
    const opaque = lettering("#1b1d23");
    assert.doesNotMatch(opaque, /fill="(?:none|transparent)"/);
    fc.assert(fc.property(fc.oneof(fc.constantFrom("none", "transparent"),
      fc.integer({ min: 0, max: 0xffffff }).map(value => `#${value.toString(16).padStart(6, "0")}`)),
      background => assert.equal(lettering(background), opaque)), { seed: 2839, numRuns: 100 });
  });

  test("no answers is no belt at all", () => {
    assert.equal(trayView([]), null);
  });

  test("an answer is never lost, only its track", () => {
    // A lane that is not drawn puts its answers on the last one that is.
    for (const [name, each] of Object.entries(CASES.cases)) {
      const collected = collectedOf(engine, each);
      const view = trayView(collected, optionsOf(each));
      if (view === null) {
        assert.equal(collected.length, 0, name);
        continue;
      }
      assert.equal(view.items.length + view.hidden, collected.length, name);
      assert.equal(view.total, collected.length, name);
      for (const item of view.items) {
        assert.ok(
          (item.lane as number) < view.lanes,
          `${name}: an item is on lane ${item.lane} of ${view.lanes}`,
        );
      }
    }
  });

  test("the belt never takes more of the stage than its budget", () => {
    const band = TRAY_BUDGET * STAGE_HEIGHT;
    for (const [name, each] of Object.entries(CASES.cases)) {
      const view = trayView(collectedOf(engine, each), optionsOf(each));
      if (view === null || each.band !== undefined) continue;
      assert.ok(
        view.height + 2 * TRAY_MARGIN <= band + 1e-9,
        `${name}: the belt is ${view.height} tall in a band of ${band}`,
      );
    }
  });

  test("a lane is squeezed before any lane is dropped", () => {
    // Which is the whole rule: a shorter lane says the same thing in smaller
    // type, and five readable lanes say more than six unreadable ones.
    const band = TRAY_BUDGET * STAGE_HEIGHT;
    let squeezed = 0;
    let dropped = 0;
    for (let lanes = 1; lanes <= 40; lanes += 1) {
      const [shown, height, , hidden] = trayLanes(lanes, band);
      assert.ok(height >= TRAY_LANE_MIN, `${lanes} lanes were drawn at ${height}`);
      assert.equal(shown + hidden, lanes);
      if (hidden > 0) dropped += 1;
      else if (shown === lanes && height < 30) squeezed += 1;
    }
    assert.ok(squeezed > 0, "no lane count was ever squeezed");
    assert.ok(dropped > 0, "no lane count ever had to drop a lane");
  });

  test("a lane that is not a position on the belt is refused", () => {
    // A lane is an index into the belt's rows, so a negative, fractional or
    // not-a-number lane names no row and is refused rather than drawn somewhere.
    for (const lane of [-1, -3, 1.5, Number.NaN]) {
      assert.throws(
        () => trayView([{ key: "a0", atom: engine.parse("42"), lane, lanes: 1 }]),
        /belt lane/,
        `lane ${lane} was accepted`,
      );
    }
    assert.ok(trayView([{ key: "a0", atom: engine.parse("42"), lane: 0, lanes: 1 }]));
  });

  test("the text shrinks with its lane rather than being clipped by it", () => {
    const wide = trayView(
      collectedOf(engine, CASES.cases["a twelve-way fan drops lanes"] as never),
      {},
    );
    const narrow = trayView(
      collectedOf(engine, CASES.cases["one answer"] as never),
      {},
    );
    assert.ok(wide !== null && narrow !== null);
    assert.ok((wide.fontSize as number) < (narrow.fontSize as number));
  });
});
