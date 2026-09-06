/**
 * Purpose: hold the block lane to what the Python it was ported from answers,
 *   and to the four things this module's header promises.
 * Assumes: `fixtures/blocks-expected.json` was written by
 *   `ai-tmp/port/blocks_py.py` against `pettagrapher/blocks.py`, and is the
 *   record of it.
 * Guarantees: every box, every primitive, every SVG, every staged frame, every
 *   name a rewrite carried and every blend between two turns is compared, so a
 *   drift anywhere in the module fails here rather than in a picture.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "metta-node";
import {
  boxesToPrimitives,
  identities,
  pathKey,
  placeProgram,
  stageProgram,
  interpolate,
  structuralPath,
  type Primitive,
  type BlockBox,
} from "../src/blocks.js";
import {
  CASES,
  EXPECTED,
  blockAnswers,
  placesOf,
  programAnswer,
  regionOf,
  runAnswer,
  turnsOf,
} from "./blocks-record.js";
import { open } from "../src/engine.js";

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = blockAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("the drawing the Python decided", () => {
  test("both palettes, field by field", () => {
    assert.deepEqual(answers["settings"], EXPECTED["settings"]);
    assert.deepEqual(answers["settings refused"], EXPECTED["settings refused"]);
  });

  test("a rounded rectangle at fifteen sizes, radii on the half unit included", () => {
    // Where the two languages part: the radius is `round(r)` and a block layout
    // makes exact halves constantly, so `Math.round` and Python's round-to-even
    // answer differently.
    assert.deepEqual(answers["rects"], EXPECTED["rects"]);
  });

  for (const name of Object.keys(CASES.programs)) {
    for (const palette of ["site", "teal"]) {
      test(`${name} laid out and drawn, in ${palette}`, () => {
        const key = `${name}@${palette}`;
        const drawn = programAnswer(
          CASES.programs[name]?.map((source) => engine.parse(source)) ?? [],
          palette,
        );
        assert.deepEqual(
          drawn,
          (EXPECTED["programs"] as Record<string, unknown>)[key],
        );
      });
    }
  }

  test("a program given the wrong number of keys is refused by count", () => {
    assert.deepEqual(
      answers["place_program refused"],
      EXPECTED["place_program refused"],
    );
  });
});

describe("a whole run staged at once", () => {
  for (const [name, each] of Object.entries(CASES.runs)) {
    test(name, () => {
      assert.deepEqual(
        runAnswer(turnsOf(engine, each), each),
        (EXPECTED["runs"] as Record<string, unknown>)[name],
      );
    });
  }

  test("what is refused, and what the refusal says", () => {
    assert.deepEqual(answers["refusals"], EXPECTED["refusals"]);
  });

  /**
   * A block that was rewritten in place keeps its identity.
   *
   * `(if (> 3 0) X 1)` becoming `(if True X 1)` rewrites the condition, and no
   * alignment pairs a three-child expression with the leaf that replaced it: the
   * condition took a fresh identity and the whole blob cross-faded where it
   * should have changed its text and reshaped [reported 2026-09-06]. The run
   * says where it rewrote, and that is what fills the pairing in.
   */
  test("a block rewritten in place keeps the identity it had", () => {
    const each = CASES.runs["a condition settling, then its branch rising"];
    assert.ok(each !== undefined, "the case went missing");
    const turns = turnsOf(engine, each);
    const rewrites = (each.rewrites ?? []).map((turn) =>
      turn.map((one) => ({ at: [...one.at], from: [...one.from] })),
    );

    // Turn 1 is the equation's body in the call's place; turn 2 is that body
    // with its condition rewritten, which is the step under test.
    const [told] = identities(turns, rewrites);
    const condition = "[h0,1]";
    assert.equal(
      (told[2] as Map<string, string>).get(condition),
      (told[1] as Map<string, string>).get(condition),
      "the condition did not carry its identity across its own rewrite",
    );

    // And that it is the RUN saying so: without its account the alignment
    // cannot pair them, which is the state that was reported.
    const [guessed] = identities(turns);
    assert.notEqual(
      (guessed[2] as Map<string, string>).get(condition),
      (guessed[1] as Map<string, string>).get(condition),
      "the alignment paired them on its own, so this case proves nothing",
    );
  });

  /**
   * A container is drawn on the step that changed the slot, and on no other.
   *
   * It used to be kept on the turn AFTER the slot held a term, and a turn later
   * is whatever step happens to come next: on `!(fact 3)` turn 8 is the equation
   * arriving beside the call, and it kept the container turn 7's rewrite had
   * left, so an outline blinked on over a step that touched nothing
   * [reported 2026-09-06].
   */
  test("a container is kept on the step that changed the slot, and no other", () => {
    const each = CASES.runs["a condition settling, then its branch rising"];
    assert.ok(each !== undefined);
    const turns = turnsOf(engine, each);
    const rewrites = (each.rewrites ?? []).map((turn) =>
      turn.map((one) => ({ at: [...one.at], from: [...one.from] })),
    );
    const [names, kept] = identities(turns, rewrites);

    // Turn 2 rewrote the condition, so the slot the condition sits in keeps its
    // container while the value arrives in it.
    const parent = (names[2] as Map<string, string>).get("[h0]") as string;
    assert.ok((kept[2] as ReadonlySet<string>).has(`${parent} 1`), "the condition's slot");

    // And a turn that rewrote nothing keeps nothing at all.
    assert.equal((kept[0] as ReadonlySet<string>).size, 0);
    const idle = identities(turns, [[], [], [], []])[1];
    for (const [at, one] of idle.entries()) {
      assert.equal(one.size, 0, `turn ${at} kept a container for a step that did nothing`);
    }
  });

  /**
   * And a branch that was PROMOTED keeps its identity as it rises.
   *
   * `(if True X 1)` becoming `X` puts the branch where the whole form stood.
   * The alignment reaches this one on its own; the run agrees with it, which is
   * what says the two accounts do not fight.
   */
  test("a promoted branch keeps its identity as it rises", () => {
    const each = CASES.runs["a condition settling, then its branch rising"];
    assert.ok(each !== undefined);
    const turns = turnsOf(engine, each);
    const rewrites = (each.rewrites ?? []).map((turn) =>
      turn.map((one) => ({ at: [...one.at], from: [...one.from] })),
    );
    const [told] = identities(turns, rewrites);
    assert.equal(
      (told[3] as Map<string, string>).get("[h0]"),
      (told[2] as Map<string, string>).get("[h0,2]"),
      "the branch did not rise into the place the form held",
    );
  });
});

describe("the rest of the surface", () => {
  test("a block key read back as the path it names", () => {
    assert.deepEqual(answers["keys"], EXPECTED["keys"]);
  });

  test("how present a block that is going still is", () => {
    assert.deepEqual(answers["leaving"], EXPECTED["leaving"]);
    assert.deepEqual(answers["departure"], EXPECTED["departure"]);
  });

  test("the type, the union of two boxes, and the box round nothing", () => {
    assert.deepEqual(answers["font"], EXPECTED["font"]);
    assert.deepEqual(answers["union"], EXPECTED["union"]);
    assert.deepEqual(answers["empty bounds"], EXPECTED["empty bounds"]);
  });
});

describe("what the module promises whatever it is given", () => {
  test("a key survives a round trip for any component that is not empty", () => {
    // The separator and the escape character themselves, because a stored atom
    // names itself by its own text and MeTTa lets it hold both. An EMPTY
    // component does not survive, and cannot: `[]` is both the empty path and
    // the path of one empty component, which is why `structuralPath` drops the
    // empty parts rather than answering one of the two. No cell is ever spelled
    // that way -- a slot is `h<n>` or `s<n>:<its own text>` -- and the Python
    // this is proven against answers the same.
    for (const path of [
      ["h0"],
      ["s1:(f a, b)", 0, 2],
      ["100%", 3],
      ["a,b,c", "d%e"],
      ["~"],
    ] as const) {
      const key = pathKey(path);
      assert.deepEqual(
        structuralPath(`b:${key}`),
        path.map((part) => String(part)),
        `${key} did not read back`,
      );
    }
  });

  test("two different paths never spell one key", () => {
    // Which is the whole reason the components are percent-encoded: replacing
    // the comma with a semicolon merged `(f a, b)` and `(f a; b)` into one block.
    const spelled = new Map<string, string>();
    for (const path of [
      ["f a, b"],
      ["f a; b"],
      ["a", "b"],
      ["a,b"],
      ["100%", "2"],
      ["100%2C2"],
      ["%252C"],
    ] as const) {
      const key = pathKey(path);
      const already = spelled.get(key);
      assert.equal(already, undefined, `${JSON.stringify(path)} spells ${key} like ${already}`);
      spelled.set(key, JSON.stringify(path));
    }
  });

  test("a term as deep as a program makes it is laid out and drawn", () => {
    // Every walk here carries its own stack. Recursing per level raised between
    // depth 500 and 1,000 in the Python this came from, and that is what the
    // whole file's shape is for.
    const depth = 2500;
    const atom = engine.parse(`${"(S ".repeat(depth)}Z${")".repeat(depth)}`);
    const boxes = placeProgram([atom]);
    const drawn = boxesToPrimitives(boxes);
    assert.equal(drawn.length, 3 * depth + 2);
    let walked: BlockBox = boxes[0] as BlockBox;
    let levels = 0;
    while (walked.children.length > 0) {
      walked = walked.children[1] as BlockBox;
      levels += 1;
    }
    assert.equal(levels, depth);
  });

  test("every form a turn shows is inside the region it names", () => {
    for (const [name, each] of Object.entries(CASES.runs)) {
      const turns = turnsOf(engine, each);
      const places = placesOf(each);
      const staged = stageProgram(turns, places, each.regions.map((one) => regionOf(one)), {
        ...(each.width === undefined ? {} : { width: each.width }),
        ...(each.height === undefined ? {} : { height: each.height }),
        ...(each.minScale === undefined ? {} : { minScale: each.minScale }),
        ...(each.maxGrowth === undefined ? {} : { maxGrowth: each.maxGrowth }),
      });
      staged.frames.forEach((frame, index) => {
        const drawn = new Map(frame.regions.map((region) => [region.key, region]));
        frame.cells.forEach((cell, at) => {
          const box = frame.boxes[at] as BlockBox;
          const region = drawn.get(places[index]?.get(cell) as string);
          if (region === undefined) return;
          const slack = 1e-9;
          assert.ok(
            box.x >= region.x - slack &&
              box.y >= region.y - slack &&
              box.x + box.w <= region.x + region.width + slack &&
              box.y + box.h <= region.y + region.height + slack,
            `${name} turn ${index}: ${cell} is outside ${region.key}`,
          );
        });
      });
    }
  });

  test("a cell keeps one place and one size for the whole run", () => {
    // The reason the run is laid out once: a form no turn touched must neither
    // move nor be redrawn when a neighbour appears or grows.
    const each = CASES.runs["a stored atom joins between two calls"];
    assert.ok(each !== undefined);
    const turns = turnsOf(engine, each);
    const staged = stageProgram(
      turns,
      placesOf(each),
      each.regions.map((one) => regionOf(one)),
    );
    const seen = new Map<string, [number, number]>();
    for (const frame of staged.frames) {
      frame.cells.forEach((cell, at) => {
        const box = frame.boxes[at] as BlockBox;
        const was = seen.get(cell);
        if (was === undefined) {
          seen.set(cell, [box.x, box.y]);
          return;
        }
        assert.deepEqual([box.x, box.y], was, `${cell} moved`);
      });
    }
    assert.ok(seen.has("h1"));
  });

  test("a name is never given to two blocks of one turn", () => {
    // What `spokenFor` is for: an inherited name is claimed once, and anything
    // left over keeps its own position or is minted a fresh one.
    for (const [name, each] of Object.entries(CASES.runs)) {
      const [names] = identities(turnsOf(engine, each));
      names.forEach((turn, index) => {
        assert.equal(
          new Set(turn.values()).size,
          turn.size,
          `${name} turn ${index} gave one name to two blocks`,
        );
      });
    }
  });
});

describe("what covers what", () => {
  /** One backing block at a structural key, enough of a primitive to order. */
  const block = (key: string): Primitive => ({
    kind: "path", key, identity: "", opacity: 1,
    path: "M 0 0 L 40 0 L 40 20 L 0 20 Z", tx: 0, ty: 0,
    fill: "#2b313b", stroke: "#3d444d", strokeWidth: 1,
    x: 0, y: 0, text: "", size: 0, weight: false, w: 0, h: 0, dataPath: null,
  });

  /**
   * A container being removed was painted OVER the body that replaced it.
   *
   * Blocks that are leaving were appended after everything else, and on the
   * first drawing of a step one is still at 0.99, so it hid what had arrived
   * inside it completely [reported 2026-09-06, `!(fact 3)` drawing 34]. The
   * graph lane already had this rule as "the call that is reducing is drawn on
   * top"; this lane did not.
   */
  test("a container is painted before what is inside it", () => {
    const drawn = interpolate(
      [block("b:[h0]"), block("b:[h0,0]")],
      [block("b:[h1]"), block("b:[h1,0]"), block("b:[h1,0,0]")],
      0.1,
    );
    const order = drawn.map((primitive) => primitive.key);
    const deep = order.map((key) => (structuralPath(key) ?? []).length);

    assert.deepEqual(deep, [...deep].sort((a, b) => a - b), `out of order: ${order}`);
    assert.ok(order.indexOf("b:[h0]") < order.indexOf("b:[h1,0]"), "over an arriving child");
    assert.ok(order.indexOf("b:[h0]") < order.indexOf("b:[h1,0,0]"), "over a deeper one");
    // At one depth, what is leaving goes under what is staying.
    assert.ok(order.indexOf("b:[h0]") < order.indexOf("b:[h1]"), "over its replacement");
    // And nothing is dropped by the reordering.
    assert.deepEqual([...order].sort(), [
      "b:[h0,0]", "b:[h0]", "b:[h1,0,0]", "b:[h1,0]", "b:[h1]",
    ]);
  });

  /**
   * A block on its way out that sits INSIDE one that stays is not buried.
   *
   * Putting every departing block first instead of ordering by depth would
   * paint a leaving child under its own parent's fill, and it would vanish
   * rather than fade.
   */
  test("a leaving child is not buried by the parent it is inside", () => {
    const drawn = interpolate(
      [block("b:[h0]"), block("b:[h0,0]"), block("b:[h0,1]")],
      [block("b:[h0]"), block("b:[h0,0]")],
      0.1,
    );
    const order = drawn.map((primitive) => primitive.key);
    assert.ok(order.indexOf("b:[h0]") < order.indexOf("b:[h0,1]"), "under its parent");
  });
});
