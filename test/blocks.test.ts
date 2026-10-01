/**
 * Purpose: hold the block lane to its recorded answers and its geometry,
 *   identity and paint-order contracts.
 * Assumes: `fixtures/blocks-expected.json` is what `blocks-record.ts` answered
 *   when `npm run record` last ran [source 2026-09-30T00:05:13+10:00:
 *   test/blocks-record.ts blockAnswers and tools/record-fixtures.mjs].
 * Guarantees: every box, every primitive, every SVG, every staged frame, every
 *   name a rewrite carried and every blend between two turns is compared, so a
 *   drift anywhere in the module fails here rather than in a picture.
 *   Nesting orders paint within a cell; independent cells remain complete
 *   surfaces [tested 2026-09-30T01:49:55+10:00: "independent cells paint as
 *   complete surfaces, each container before its descendants", 200 cases].
 * Owns resources: the before hook opens one engine; the after hook disposes
 *   it [source 2026-09-30T00:05:13+10:00: test/blocks.test.ts before and after].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import {
  SITE_SETTINGS,
  build,
  boxesToPrimitives,
  identities,
  pathKey,
  placeProgram,
  resized,
  roundedBackingPath,
  slotKey,
  stageProgram,
  interpolate,
  makePrimitive,
  morphable,
  primitiveMarkup,
  structuralPath,
  type Primitive,
  type BlockBox,
  type ProfileRow,
} from "../src/blocks.js";
import {
  CASES,
  blockAnswers,
  placesOf,
  programAnswer,
  regionOf,
  runAnswer,
  turnsOf,
} from "./blocks-record.js";
import { open } from "../src/engine.js";
import { NODE_H, textUnits } from "../src/layout.js";
import { nodeSilhouette, silhouettePolygon, type Point } from "../src/shapes.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, Record<string, unknown>>>("blocks-expected.json");

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = blockAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("the drawing each case records", () => {
  test("both palettes, field by field", () => {
    assert.deepEqual(answers["settings"], EXPECTED["settings"]);
    assert.deepEqual(answers["settings refused"], EXPECTED["settings refused"]);
  });

  test("a rounded rectangle at fifteen sizes, radii on the half unit included", () => {
    // The radius is rounded half to even, and a block layout makes exact halves
    // constantly, which is where `Math.round`, rounding every half up, would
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
   * A block that was rewritten in place reshapes as the block it was.
   *
   * `(if (> 3 0) X 1)` becoming `(if True X 1)` rewrites the condition, and no
   * alignment pairs a three-child expression with the leaf that replaced it: the
   * whole blob cross-faded where it should have changed its text and reshaped
   * [reported 2026-09-06]. The run says where it rewrote, and the slot keeps the
   * condition's block as its container for that turn, so the outline reshapes
   * round `True`. `True` itself is newly made, since a root keeps its identity
   * across a rewrite only as the same kind of node and a computed value is
   * never one of its operands [source 2026-09-30T10:30:46+10:00: src/align.ts
   * `rewritten`, docs/journal/2026-09-30-computed-values-grow-at-the-redex.md].
   */
  test("a block rewritten in place reshapes as the block it was", () => {
    const each = CASES.runs["a condition settling, then its branch rising"];
    assert.ok(each !== undefined, "the case went missing");
    const turns = turnsOf(engine, each);
    const rewrites = (each.rewrites ?? []).map((turn) =>
      turn.map((one) => ({ at: [...one.at], from: [...one.from] })),
    );

    // Turn 1 is the equation's body in the call's place; turn 2 is that body
    // with its condition rewritten, which is the step under test. The
    // condition is child 1 of the `if` at [h0].
    const [told, held] = identities(turns, rewrites);
    const condition = "[h0,1]";
    const slot = (names: ReadonlyMap<string, string>): string => slotKey(names.get("[h0]") ?? "[h0]", 1);
    assert.equal(
      (held[2] as Map<string, string>).get(slot(told[2] as Map<string, string>)),
      (told[1] as Map<string, string>).get(condition),
      "the condition's block did not reshape across its own rewrite",
    );

    // And that it is the RUN saying so: without its account nothing keeps the
    // condition's block in the slot, which is the state that was reported.
    const [guessed, guessedHeld] = identities(turns);
    assert.notEqual(
      (guessedHeld[2] as Map<string, string>).get(slot(guessed[2] as Map<string, string>)),
      (guessed[1] as Map<string, string>).get(condition),
      "the alignment kept the block on its own, so this case proves nothing",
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
    assert.ok((kept[2] as ReadonlyMap<string, string>).has(`${parent} 1`), "the condition's slot");

    // And a turn that rewrote nothing keeps nothing at all.
    assert.equal((kept[0] as ReadonlyMap<string, string>).size, 0);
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
    // that way: a slot is `h<n>` or `s<n>:<its own text>`.
    for (const path of [
      ["h0"],
      ["s1:(f a, b)", 0, 2],
      ["100%", 3],
      ["a,b,c", "d%e"],
      ["~"],
      ["s1:(= (f4_Spec_[+ 1]) done)", 0],
      ["%5D]", "%2C,"],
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
      ["x]y"],
      ["x%5Dy"],
    ] as const) {
      const key = pathKey(path);
      const already = spelled.get(key);
      assert.equal(already, undefined, `${JSON.stringify(path)} spells ${key} like ${already}`);
      spelled.set(key, JSON.stringify(path));
    }
  });

  test("a term as deep as a program makes it is laid out and drawn", () => {
    // Every walk here carries its own stack rather than recursing per level, so
    // how deep a term can be is bounded by memory and not by the call stack.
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

  test("a space's name is drawn in its node's outline, round its glyph", () => {
    // The outline a space's node has in the graph lane, at the height of a
    // hole's pill and unfilled, where a hole's pill is filled; no other name
    // is drawn in one.
    const inside = (polygon: readonly Point[], [x, y]: Point): boolean => {
      let crossings = 0;
      polygon.forEach(([x1, y1], index) => {
        const [x2, y2] = polygon[(index + 1) % polygon.length] as Point;
        if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) crossings += 1;
      });
      return crossings % 2 === 1;
    };
    for (const name of ["&self", "&kb", "&a-much-longer-space"]) {
      const drawn = boxesToPrimitives(placeProgram([engine.parse(`(match ${name} (p $x) $x)`)]));
      const glyph = drawn.find((primitive) => primitive.kind === "text" && primitive.text === name);
      assert.ok(glyph !== undefined, `${name} drew no glyph`);
      const outlines = drawn.filter((primitive) => primitive.key.startsWith("o:"));
      assert.equal(outlines.length, 1, `${name} drew ${outlines.length} outlines`);
      const outline = outlines[0] as Primitive;
      assert.equal(outline.key, glyph.key.replace("t:", "o:"), `${name}'s outline is another atom's`);
      assert.equal(outline.fill, "none");
      assert.equal(outline.stroke, SITE_SETTINGS.spacerefColor);
      const numbers = (outline.path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const drawnPoints = Array.from({ length: numbers.length / 2 }, (_unused, index): Point =>
        [outline.tx + (numbers[2 * index] as number), outline.ty + (numbers[2 * index + 1] as number)]);
      const node = silhouettePolygon(nodeSilhouette("spaceref", outline.w, outline.h / NODE_H));
      assert.equal(drawnPoints.length, node.length, `${name}'s outline has ${drawnPoints.length} points`);
      node.forEach(([x, y], index) => {
        const [px, py] = drawnPoints[index] as Point;
        const off = Math.hypot(px - (outline.tx + outline.w / 2 + x), py - (outline.ty + outline.h / 2 + y));
        assert.ok(off < 0.01, `${name}'s outline point ${index} is ${off} off its node's outline`);
      });
      const across = (textUnits(name) * SITE_SETTINGS.unitWidth) / 2;
      const up = glyph.size / 2;
      for (const [dx, dy] of [[-across, -up], [across, -up], [across, up], [-across, up]] as const) {
        assert.ok(inside(drawnPoints, [glyph.x + dx, glyph.y + dy]), `${name}'s glyph corner (${dx}, ${dy}) is outside its outline`);
      }
      // In the middle of the room the outline leaves on the glyph's row.
      const crossings: number[] = [];
      drawnPoints.forEach(([x1, y1], index) => {
        const [x2, y2] = drawnPoints[(index + 1) % drawnPoints.length] as Point;
        if (y1 <= glyph.y !== y2 <= glyph.y) crossings.push(x1 + ((glyph.y - y1) * (x2 - x1)) / (y2 - y1));
      });
      const middle = (Math.max(...crossings) + Math.min(...crossings)) / 2;
      assert.ok(Math.abs(glyph.x - middle) < 0.01, `${name}'s glyph stands at ${glyph.x}, its room's middle at ${middle}`);
    }
    const plain = boxesToPrimitives(placeProgram([engine.parse("(match self (p $x) $x)")]));
    assert.ok(!plain.some((primitive) => primitive.key.startsWith("o:")), "a name that is no space was outlined");
  });

  test("a form stacks exactly when its children fill the cutoff, at any scale", () => {
    // Every child is a whole number of cells, so whether a form stacks is a
    // question about integers however a cell's width rounds: fourteen cells
    // of 10.54 once added up to 13.999999999999996 and left flat a form the
    // rule stacks, at one scale and not another.
    const headerItems: Record<string, number> = { if: 2, let: 2, case: 1 };
    fc.assert(fc.property(
      fc.constantFrom("if", "let", "case"),
      fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 6 }),
      fc.double({ min: 0.05, max: 4, noNaN: true }),
      (head, lengths, scale) => {
        const atom = engine.parse(`(${head} ${lengths.map((length) => "x".repeat(length)).join(" ")})`);
        const cells = head.length + lengths.reduce((sum, length) => sum + length, 0);
        const stacks = cells >= SITE_SETTINGS.cutoff && 1 + lengths.length > (headerItems[head] as number);
        const box = build(atom, 0, ["f"], false, resized(SITE_SETTINGS, scale));
        assert.equal(box.orient, stacks ? "v" : "h", `${cells} cells at scale ${scale}`);
      },
    ), { seed: 928, numRuns: 1000 });
  });

  test("a block's backing is drawn from its rows' whole cells, at any scale", () => {
    // Every row of a stacked form ends a whole number of cells out, reached by
    // different sums: the header's widths and gaps, a body row's indent and
    // width. Two rows at one count are one straight edge, and read 2e-14 apart
    // as a step they cut a notch a corner's radius deep into the join.
    const term: fc.Arbitrary<string> = fc.letrec<{ term: string }>((tie) => ({
      term: fc.oneof(
        { depthSize: "small", withCrossShrink: true },
        fc.integer({ min: 1, max: 12 }).map((length) => "x".repeat(length)),
        fc.integer({ min: 1, max: 6 }).map((length) => `$${"v".repeat(length)}`),
        fc.tuple(fc.constantFrom("if", "let", "case", "f"), fc.array(tie("term"), { minLength: 1, maxLength: 4 }))
          .map(([head, items]) => `(${head} ${items.join(" ")})`),
      ),
    })).term;
    const numbers = (path: string): number[] => (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    let stacked = 0;
    fc.assert(fc.property(term, fc.double({ min: 0.05, max: 4, noNaN: true }), (source, scale) => {
      const s = resized(SITE_SETTINGS, scale);
      const cells = (rows: readonly ProfileRow[]): ProfileRow[] =>
        rows.map((row) => ({ ...row, x: Math.round(row.x / s.unitWidth) * s.unitWidth }));
      const pending = [build(engine.parse(source), 0, ["f"], false, s)];
      while (pending.length > 0) {
        const box = pending.pop() as BlockBox;
        pending.push(...box.children);
        if (box.orient !== "v") continue;
        stacked += 1;
        const drawn = numbers(roundedBackingPath(box, s.radius));
        const whole = numbers(roundedBackingPath({ ...box, rightProfile: cells(box.rightProfile), leftProfile: cells(box.leftProfile) }, s.radius));
        assert.equal(drawn.length, whole.length);
        // A path is written to the hundredth, so the two may round a tie apart.
        const off = Math.max(...drawn.map((value, at) => Math.abs(value - (whole[at] as number))));
        assert.ok(off <= 0.01 + 1e-9, `${source} at scale ${scale}: the backing is ${off} off its rows' whole cells`);
      }
    }), { seed: 928, numRuns: 1000 });
    assert.ok(stacked > 100, `only ${stacked} stacked forms were drawn`);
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
  test("a carried glyph changing spelling keeps its combined strength and both spellings travel together", () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.integer({ min: -1000, max: 1000 }),
      fc.integer({ min: -1000, max: 1000 }), (amount, x, y) => {
        const old = makePrimitive({ kind: "text", key: "t:[rule,2]", identity: "variable", text: "$_0", x: 0, y: 0, size: 12 });
        const fresh = { ...old, key: "t:[call,1]", text: "$_2", x, y };
        const glyphs = interpolate([old], [fresh], amount);
        assert.equal(glyphs.length, 2);
        assert.ok(Math.abs(glyphs.reduce((sum, glyph) => sum + glyph.opacity, 0) - 1) < 1e-12);
        assert.deepEqual([glyphs[0]!.x, glyphs[0]!.y], [glyphs[1]!.x, glyphs[1]!.y]);
        assert.ok(glyphs.every(glyph => glyph.x >= Math.min(0, x) && glyph.x <= Math.max(0, x) &&
          glyph.y >= Math.min(0, y) && glyph.y <= Math.max(0, y)));
      }), { seed: 2837, numRuns: 300 });
  });

  /** One backing block at a structural key, enough of a primitive to order. */
  const block = (key: string): Primitive => makePrimitive({
    kind: "path", key, identity: "", opacity: 1,
    path: "M 0 0 L 40 0 L 40 20 L 0 20 Z", tx: 0, ty: 0,
    fill: "#2b313b", stroke: "#3d444d", strokeWidth: 1,
    x: 0, y: 0, text: "", size: 0, role: "", w: 40, h: 20, radius: 0, dataPath: null, dash: "",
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
    // Replacements have distinct identities in the same cell. Different
    // cells are independent surfaces, ordered as whole groups in 21f65e6.
    const old = [block("b:[h0]"), block("b:[h0,0]")].map(one => ({ ...one, identity: `old:${one.key}` }));
    const fresh = [block("b:[h0]"), block("b:[h0,0]"), block("b:[h0,0,0]")]
      .map(one => ({ ...one, identity: `fresh:${one.key}` }));
    const drawn = interpolate(old, fresh, 0.1);
    const order = drawn.map(primitive => primitive.identity);
    const deep = drawn.map(primitive => (structuralPath(primitive.key) ?? []).length);

    assert.deepEqual(deep, [...deep].sort((a, b) => a - b), `out of order: ${order}`);
    assert.ok(order.indexOf(old[0]!.identity) < order.indexOf(fresh[1]!.identity), "over an arriving child");
    assert.ok(order.indexOf(old[0]!.identity) < order.indexOf(fresh[2]!.identity), "over a deeper one");
    // At one depth, what is leaving goes under what is staying.
    assert.ok(order.indexOf(old[0]!.identity) < order.indexOf(fresh[0]!.identity), "over its replacement");
    // And nothing is dropped by the reordering.
    assert.deepEqual([...order].sort(), [...old, ...fresh].map(one => one.identity).sort());
  });

  test("independent cells paint as complete surfaces, each container before its descendants", () => {
    // The order a frame lists its ink in, reversed included, does not decide the paint order.
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 8 }), fc.integer({ min: 0, max: 8 })),
      { minLength: 2, maxLength: 8 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.boolean(), (depths, amount, reversed) => {
      const frame = (side: 0 | 1) => depths.flatMap((depth, cell) => Array.from({ length: depth[side] }, (_, level) =>
        block(`b:${pathKey([`cell${cell}`, ...Array.from({ length: level }, () => 0)])}`)));
      const before = frame(0), after = frame(1), drawn = interpolate(reversed ? [...before].reverse() : before, after, amount);
      const closed = new Set<string>(), lastDepth = new Map<string, number>();
      let previous: string | undefined;
      for (const primitive of drawn) {
        const [cell, ...path] = structuralPath(primitive.key)!;
        if (cell !== previous) {
          assert.ok(!closed.has(cell!), `${cell} is interleaved with another cell`);
          if (previous !== undefined) closed.add(previous);
          previous = cell;
        }
        assert.ok(path.length >= (lastDepth.get(cell!) ?? 0), `${cell}: a parent covers its descendant`);
        lastDepth.set(cell!, path.length);
      }
      assert.deepEqual(new Set(drawn.map(p => p.key)), new Set([...before, ...after].map(p => p.key)));
    }), { seed: 30022, numRuns: 200 });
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

describe("what an element is known by", () => {
  test("an element keeps one key through a morph, an outline gaining or losing curves among them, and a pair that crosses over has two, the departing one its old element's", () => {
    const keyOf = (primitive: Primitive): string => primitiveMarkup([primitive])[0]![0];
    const glyph = (text: string): Primitive => makePrimitive({ kind: "text", key: "t:[c,1]", identity: "[c,1]", text,
      x: 4, y: 8, size: 12, fill: "#e6edf3" });
    const backing = (path: string, dash: string): Primitive => makePrimitive({ kind: "path", key: "b:[c,1]", identity: "[c,1]",
      path, dash, fill: "#21262d", stroke: "#3d444d" });
    // An outline drawn in more curves while it morphs than once it settles.
    const square = "M0 0L20 0L20 20L0 20Z";
    const rounded = "M4 0L16 0C18 0 20 2 20 4L20 16C20 18 18 20 16 20L4 20C2 20 0 18 0 16L0 4C0 2 2 0 4 0Z";
    const pairs = fc.oneof(
      fc.tuple(fc.constantFrom("10", "7", "$x"), fc.constantFrom("10", "7", "$x"))
        .map(([was, now]): readonly [Primitive, Primitive] => [glyph(was), glyph(now)]),
      fc.tuple(fc.constantFrom(square, rounded), fc.constantFrom(square, rounded), fc.constantFrom("", "1.4 4.5"), fc.constantFrom("", "1.4 4.5"))
        .map(([was, now, dashed, dashing]): readonly [Primitive, Primitive] => [backing(was, dashed), backing(now, dashing)]),
    );
    fc.assert(fc.property(pairs, fc.double({ min: 0.01, max: 0.99, noNaN: true }), ([old, fresh], amount) => {
      const drawn = primitiveMarkup(interpolate([old], [fresh], amount)).map(([key]) => key);
      // Only a new dash or a new spelling crosses over; an outline drawn in
      // more curves or fewer is the same element changing shape.
      assert.equal(morphable(old, fresh), old.dash === fresh.dash && old.text === fresh.text);
      if (morphable(old, fresh)) {
        assert.equal(keyOf(old), keyOf(fresh));
        assert.deepEqual(drawn, [keyOf(old)]);
      } else {
        assert.notEqual(keyOf(old), keyOf(fresh));
        assert.deepEqual(new Set(drawn), new Set([keyOf(old), keyOf(fresh)]));
        assert.equal(drawn.length, 2);
      }
    }), { seed: 3013, numRuns: 300 });
  });
});
