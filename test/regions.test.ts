/**
 * Purpose: hold the region layer to its recorded answers, and prove that what it
 *   says composes with what the block lane asks for.
 * Assumes: `fixtures/regions-expected.json` is what `regions-record.ts` answered
 *   when `npm run record` last ran.
 * Guarantees: every box tree, every per-frame placement, every cell name and
 *   every ordering is compared; and the placement handed to `stageProgram` is
 *   one it accepts, which is the whole reason both lanes ask this of one
 *   function.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Atom, MeTTa } from "tsmetta";
import { stageProgram, type Turn } from "../src/blocks.js";
import { open } from "../src/engine.js";
import { cellsOf, firings, programRegions, regionsOf } from "../src/regions.js";
import { CASES, frameOf, regionAnswers, runAnswer } from "./regions-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, unknown>>("regions-expected.json");

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = regionAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("which box every form belongs in", () => {
  for (const [name, records] of Object.entries(CASES.runs)) {
    test(name, () => {
      assert.deepEqual(
        runAnswer(records.map((record) => frameOf(engine, record))),
        (EXPECTED["runs"] as Record<string, unknown>)[name],
      );
    });
  }

  test("the tree these keys name, spaces known and unknown", () => {
    assert.deepEqual(answers["keySets"], EXPECTED["keySets"]);
  });

  test("calls in source order, then everything else by name", () => {
    assert.deepEqual(answers["cellOrder"], EXPECTED["cellOrder"]);
    assert.deepEqual(answers["cellsSorted"], EXPECTED["cellsSorted"]);
  });
});

describe("what the region layer promises the lanes that read it", () => {
  test("every cell a frame shows has a box, and the box is declared", () => {
    // Which is exactly what `stageProgram` refuses on. Both lanes ask this of
    // one function so that neither can be handed a placement the other made.
    for (const [name, records] of Object.entries(CASES.runs)) {
      const frames = records.map((record) => frameOf(engine, record));
      const { regions, places, cells } = programRegions(frames);
      const declared = new Set<string>();
      for (const root of regions) for (const region of root.walk()) declared.add(region.key);
      places.forEach((mapping, index) => {
        for (const cell of cells[index] as readonly string[]) {
          const region = mapping.get(cell);
          assert.ok(region !== undefined, `${name} frame ${index}: ${cell} has no box`);
          assert.ok(
            declared.has(region),
            `${name} frame ${index}: ${cell} names ${region}, which is not declared`,
          );
        }
      });
    }
  });

  test("what it says is a placement the block lane accepts", () => {
    for (const [name, records] of Object.entries(CASES.runs)) {
      const frames = records.map((record) => frameOf(engine, record));
      const { regions, places, cells } = programRegions(frames);
      const turns: Turn[] = frames.map((one, index) =>
        (cells[index] as readonly string[]).map(
          (cell, at) => [cell, one.frontier[at] as Atom] as readonly [string, Atom],
        ),
      );
      const staged = stageProgram(turns, places, regions);
      assert.equal(staged.frames.length, frames.length, name);
      // And a fan really is drawn as one split box rather than as a stack.
      if (name === "a hyperpose fans then collects") {
        const fan = staged.frames[1]?.regions.find((region) =>
          region.key.startsWith("parallel:"),
        );
        assert.ok(fan !== undefined, "the fan's box was not drawn on the fan's turn");
      }
    }
  });

  test("a box whose space is unknown stands on the stage rather than vanishing", () => {
    // A branch placed into a box that does not exist is the one thing this
    // cannot do, because `stageProgram` would refuse the whole run for it.
    const made = regionsOf(new Set(["parallel:h0", "space:&self"]), new Map());
    const keys = made.flatMap((region) => [...region.walk()].map((one) => one.key));
    assert.ok(keys.includes("parallel:h0"), "the fan's box was dropped");
    assert.ok(keys.includes("space:&self"));
  });

  test("a frame that names no slots numbers its heads once, here", () => {
    const [record] = CASES.runs["a frame that names no slots at all"] as [
      (typeof CASES.runs)[string][number],
    ];
    assert.deepEqual(cellsOf(frameOf(engine, record)), ["h0", "h1", "h2"]);
  });
});

describe("which firing a box is", () => {
  const rule = (key: string) => ({ key, style: "rule" });
  const space = (key: string) => ({ key, style: "space" });

  test("a box that comes and goes is counted each time it comes back", () => {
    const counted = firings([
      [space("s")],
      [space("s"), rule("r")],
      [space("s"), rule("r")],
      [space("s")],
      [space("s"), rule("r")],
    ]);
    assert.deepEqual(
      counted.map((turn) => turn.get("r")),
      [undefined, 1, 1, undefined, 2],
    );
  });

  test("a box that fires once is not numbered at all", () => {
    // A program matching one equation once has nothing to count, and saying
    // `rule 1` on it would claim there is a second.
    const counted = firings([[rule("r")], [rule("r")], []]);
    assert.deepEqual(counted.map((turn) => turn.size), [0, 0, 0]);
  });

  test("two boxes are counted apart", () => {
    const counted = firings([
      [rule("a")],
      [],
      [rule("a"), rule("b")],
      [],
      [rule("b")],
    ]);
    assert.deepEqual(counted.map((turn) => [turn.get("a"), turn.get("b")]), [
      [1, undefined],
      [undefined, undefined],
      // `b` is only appearing now, so this is its first firing, not `a`'s
      // second by association.
      [2, 1],
      [undefined, undefined],
      [undefined, 2],
    ]);
  });

  test("only the style asked for is counted", () => {
    assert.deepEqual(firings([[space("s")], [], [space("s")]]).map((t) => t.size), [0, 0, 0]);
  });
});
