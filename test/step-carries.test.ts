/**
 * Purpose: hold `stepCarries` to what each step of a run carried between cells
 *   (the carries the walk records, and every other cell the step made paired
 *   with what the step used up only where the two terms bear it out), and hold
 *   the walk's own records to the frames they describe.
 * Assumes: `settledSource` reduces a catalog example or recorded program the
 *   way the workspace does [source 2026-09-27T07:41:19+10:00: test/programs.ts
 *   `settledSource`, which calls `reduceWorkspace` in an engine of its own].
 * Owns resources: one engine per run, through `settledSource`, which disposes
 *   it however the run ends [source 2026-09-27T07:41:19+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { Expression, exprOf, sym, type Atom } from "tsmetta";
import { alphaKey } from "tsmetta/matching";
import { blockDrawing } from "../src/animation.js";
import type { Primitive } from "../src/blocks.js";
import { atomKey } from "../src/canonical.js";
import { frame, type AtomPath, type ReductionFrame } from "../src/reduce-model.js";
import { cellsOf, stepCarries, type Carry } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf } from "../src/stage.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { stepDrawings } from "../src/workspace/model.js";
import { blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

const SOURCES = new Map<string, string>([
  ...CATALOG.map((example): [string, string] => [`catalog:${example.id}`, example.source]),
  ...Object.entries(PROGRAMS).map(([name, source]): [string, string] => [`program:${name}`, source]),
]);

/** A run's settled frames, refused rather than skipped if the run is unknown. */
async function framesOf(run: string): Promise<readonly ReductionFrame[]> {
  const source = SOURCES.get(run);
  if (source === undefined) throw new Error(`no run named ${run}`);
  return settledSource(source);
}

/**
 * What a step of a run carried from one cell into another: the step at `step`,
 * or the first step that makes the cell `step` names.
 */
async function across(run: string, step: number | string): Promise<Carry[]> {
  const frames = await framesOf(run);
  const at = typeof step === "number" ? step
    : frames.findIndex((frame, index) => index > 0 && cellsOf(frame).includes(step) && !cellsOf(frames[index - 1]!).includes(step));
  return stepCarries(frames[at - 1], frames[at]!).filter(([fromCell, , toCell]) => fromCell !== toCell);
}

/** The subterm at a path, or undefined where the path leaves the term. */
function subterm(atom: Atom | undefined, path: AtomPath): Atom | undefined {
  let current = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) return undefined;
    current = current.items[index];
  }
  return current;
}

describe("what a step of a real run carries between cells", () => {
  test("a branch of the one call the step before focused on comes from where the walk says it stood", async () => {
    assert.deepEqual(await across("catalog:collapse", 7), [["h1", [1, 1], "h1~1", [], true]]);
  });

  test("a branch of one call among several comes from the one holding, at the path the walk recorded, what the branch holds", async () => {
    assert.deepEqual(await across("catalog:collapse", 15), [["h1~1", [1, 1], "h1~2", [], true]]);
  });

  test("an answer passes up a trace's stack and into the collapse gathering it, one cell to the next", async () => {
    // (upto 2 4) answers 2 and its caller answers the same 2, which collapse
    // gathers; (upto 3 4)'s 3 passes up through (upto 2 4) the same way.
    assert.deepEqual(await across("catalog:collapse", 29), [["h2~t1", [], "h2~c1", [], true]]);
    assert.deepEqual(await across("catalog:collapse", 32), [["h2~t2", [], "h2~t1", [], true]]);
    assert.deepEqual(await across("catalog:collapse", 33), [["h2~t1", [], "h2~c2", [], true]]);
  });

  test("collapse gathers its alternatives into its list, in order", async () => {
    assert.deepEqual(await across("catalog:collapse", 35), [
      ["h2~c0", [], "h2", [0], true],
      ["h2~c1", [], "h2", [1], true],
      ["h2~c2", [], "h2", [2], true],
    ]);
    assert.deepEqual(await across("program:a-superpose-that-fans-and-collects", 4), [
      ["h2~c0", [], "h2", [0], true],
      ["h2~c1", [], "h2", [1], true],
    ]);
  });

  test("add-atom's argument becomes the stored atom, whole even with its variables renamed", async () => {
    assert.deepEqual(await across("catalog:two-spaces", "s1:(item away)"), [["h2", [2], "s1:(item away)", [], true]]);
    assert.deepEqual(await across("catalog:two-spaces", "s1:(= (double $a) (* 2 $a))"), [["h4", [2], "s1:(= (double $a) (* 2 $a))", [], true]]);
  });

  test("a rule body replacing its call arrives whole", async () => {
    assert.deepEqual(await across("catalog:collapse", 4), [["h1~m0", [2], "h1", [], true]]);
  });

  test("an equation the engine stored of its own accord is new, however many of its leaves the call spelled alike", async () => {
    // TSMeTTa specialises f3 and f4 for the constant `+` and stores both
    // specialisations in the space as the call settles (ts-metta-issues.md,
    // `engine-origin`); `if`, `f4` and `0` stand once in each, and pairing them
    // flew the call's leaves into equations nothing wrote.
    assert.deepEqual(await across("program:a-value-carried-through-two-rewrites", 17), []);
  });

  test("the operand a native control form selects is carried from where it stood, and both lanes draw it moving", async () => {
    // `if-error` is a builtin with no equation to fire, so the walk asked the
    // engine for its answer and recorded `refused` as a value it computed, and
    // the graph lane faded it out of the form and back in where the form stood.
    // The block lane glided the glyph even then, by its spelling, which only a
    // spelling nothing else shares allows; test/native-handover.test.ts holds
    // both lanes to the carry where two operands are spelled alike.
    const frames = await framesOf("catalog:runtime");
    const form = "(if-error (Error (metta_unbound_input car-atom 1) (context car-atom invalid MeTTa operation argument)) refused answered)";
    const termOf = (at: number): string | undefined => {
      const index = cellsOf(frames[at]!).indexOf("h4");
      return index < 0 ? undefined : atomKey(frames[at]!.frontier[index]!);
    };
    const step = frames.findIndex((_frame, at) => at > 0 && termOf(at - 1) === form && termOf(at) === "refused");
    assert.ok(step > 0, "no step of the runtime example takes the if-error form to refused");
    const now = frames[step]!;
    const offset = now.focus?.[0] ?? 0;
    assert.deepEqual(now.redexes.map(([head, at, promoted]) => [cellsOf(now)[offset + head], at, promoted]), [["h4", [], [2]]]);
    assert.deepEqual(stepCarries(frames[step - 1], now), [["h4", [2], "h4", [], true]]);

    const run = runOf(frames, settings);
    const slot = (turn: number, path: AtomPath) =>
      run.prepared[turn]!.slots.find((one) => cellOf(one) === "h4" && (one.at ?? []).join(",") === path.join(","));
    assert.equal(slot(step, [])?.key, slot(step - 1, [2])?.key, "the graph lane draws refused as the node that stood at [2]");
    for (const index of stepDrawings(run, step).slice(1)) {
      const node = frameAt(run, index, settings).nodes.find((one) => one.key === slot(step, [])?.key);
      assert.equal(node?.opacity, 1, `graph drawing ${index} fades refused`);
    }
    const plan = blocksOf(run, settings);
    for (const [at, sample] of plan.samples.entries()) {
      if (sample.index !== step) continue;
      let drawn: readonly Primitive[] = [];
      blockDrawing(plan, at + 1, "none", (primitives) => { drawn = primitives; });
      const glyphs = drawn.filter((primitive) => primitive.kind === "text" && primitive.text === "refused");
      assert.equal(glyphs.length, 1, `block drawing ${at + 1} draws refused ${glyphs.length} times`);
      assert.equal(glyphs[0]!.opacity, 1, `block drawing ${at + 1} fades refused`);
    }
  });
});

describe("what every step of every run carries", () => {
  for (const [run] of SOURCES) {
    test(`${run}: each carry joins two places that are there, says truly whether it arrives whole, and no two land in one place`, async () => {
      const frames = await framesOf(run);
      const wrong: string[] = [];
      for (let step = 1; step < frames.length; step += 1) {
        const was = frames[step - 1]!, now = frames[step]!;
        const before = new Map(cellsOf(was).map((cell, at) => [cell, was.frontier[at]]));
        const after = new Map(cellsOf(now).map((cell, at) => [cell, now.frontier[at]]));
        const landed = new Set<string>();
        for (const [fromCell, from, toCell, to, whole] of stepCarries(was, now)) {
          const stood = subterm(before.get(fromCell), from), stands = subterm(after.get(toCell), to);
          const where = `step ${step}: ${fromCell} ${JSON.stringify(from)} to ${toCell} ${JSON.stringify(to)}`;
          if (stood === undefined || stands === undefined) wrong.push(`${where} names a place that is not there`);
          else if (whole !== (alphaKey(stood) === alphaKey(stands))) wrong.push(`${where} says whole is ${whole}`);
          const place = `${toCell} ${JSON.stringify(to)}`;
          if (landed.has(place)) wrong.push(`${where} lands where another carry did`);
          landed.add(place);
        }
      }
      assert.deepEqual(wrong.slice(0, 8), []);
    });

    test(`${run}: each promotion the walk records stood in the frame before and stands where the redex was, and each move joins two places that are there`, async () => {
      // A path already at its answer stays on the frontier; recording its last
      // step again in every later frame named, in collapse, a [1,0] of the bare
      // `1` it had settled to.
      const frames = await framesOf(run);
      const wrong: string[] = [];
      for (let step = 1; step < frames.length; step += 1) {
        const was = frames[step - 1]!, now = frames[step]!;
        const before = new Map(cellsOf(was).map((cell, at) => [cell, was.frontier[at]]));
        const after = new Map(cellsOf(now).map((cell, at) => [cell, now.frontier[at]]));
        const cells = cellsOf(now);
        const offset = now.focus?.[0] ?? 0;
        const records = new Set<string>();
        for (const [head, at, promoted] of now.redexes) {
          const record = JSON.stringify([head, at, promoted]);
          if (records.has(record)) wrong.push(`step ${step}: redex ${record} recorded twice`);
          records.add(record);
          const cell = cells[offset + head];
          if (cell === undefined || promoted === null || !before.has(cell)) continue;
          const stood = subterm(before.get(cell), promoted), stands = subterm(after.get(cell), at);
          if (stood === undefined || stands === undefined || alphaKey(stood) !== alphaKey(stands)) {
            wrong.push(`step ${step}: ${cell} promotes ${JSON.stringify(promoted)} to ${JSON.stringify(at)}`);
          }
        }
        for (const [head, from, to] of now.moves) {
          const record = JSON.stringify(["move", head, from, to]);
          if (records.has(record)) wrong.push(`step ${step}: move ${record} recorded twice`);
          records.add(record);
          const cell = cells[offset + head];
          if (cell === undefined || !before.has(cell)) continue;
          // A move may change what it carries on the way, as a `let*` hands on
          // its pairs short of the first, so it is held to its two places.
          if (subterm(before.get(cell), from) === undefined || subterm(after.get(cell), to) === undefined) {
            wrong.push(`step ${step}: ${cell} moves ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
          }
        }
      }
      assert.deepEqual(wrong.slice(0, 8), []);
    });
  }
});

describe("the rule a made cell is paired by", () => {
  const leaf = fc.constantFrom("a", "b", "c", "d", "e").map((name) => sym(name) as Atom);
  const term: fc.Arbitrary<Atom> = fc.letrec<{ term: Atom }>((tie) => ({
    term: fc.oneof({ depthSize: "small", withCrossShrink: true }, leaf, fc.array(tie("term"), { minLength: 1, maxLength: 3 }).map((items) => exprOf(items) as Atom)),
  })).term;
  /** Every subtree of a term with its path. */
  const subtrees = (atom: Atom, path: AtomPath = []): [AtomPath, Atom][] =>
    [[path, atom], ...(atom instanceof Expression ? atom.items.flatMap((item, index) => subtrees(item, [...path, index])) : [])];
  const within = (outer: Atom, inner: Atom): boolean => subtrees(outer).some(([, atom]) => alphaKey(atom) === alphaKey(inner));
  /** One step: the cells before and after, each focused, named as given. */
  const step = (was: readonly [string, Atom][], now: readonly [string, Atom][]): [ReductionFrame, ReductionFrame] => [
    frame(was.map(([, atom]) => atom), "reduce", "before", { slots: was.map(([cell]) => cell), focus: [0, was.length] }),
    frame(now.map(([, atom]) => atom), "reduce", "after", { slots: now.map(([cell]) => cell), focus: [0, now.length] }),
  ];
  const settled = sym("settled") as Atom;

  test("a whole carried destination owns every descendant regardless of the order of nested move records", () => {
    fc.assert(fc.property(term, fc.boolean(), (body, reversed) => {
      const call = exprOf([sym("f"), body, body]) as Atom;
      const [before, after] = step([["h", call]], [["h", call]]);
      const paths = subtrees(body).map(([path]) => path);
      const moves = paths.map(path => [0, [2, ...path], [1, ...path]] as const);
      const carried = stepCarries(before, { ...after, moves: reversed ? moves.reverse() : moves });
      assert.deepEqual(carried, [["h", [2], "h", [1], true]]);
    }), { seed: 2838, numRuns: 200 });
  });

  test("a partial carry leaves a changed descendant's separate origin intact", () => {
    fc.assert(fc.property(term, body => {
      const old = exprOf([sym("old"), body]), fresh = exprOf([sym("new"), body]);
      const [before, after] = step([["h", exprOf([sym("f"), old, body])]], [["h", exprOf([sym("f"), fresh, body])]]);
      assert.deepEqual(stepCarries(before, { ...after, moves: [[0, [1], [1]], [0, [2], [1, 1]]] }),
        [["h", [1], "h", [1], false], ["h", [2], "h", [1, 1], true]]);
    }), { seed: 2840, numRuns: 200 });
  });

  test("a made cell holding what stood once in the call it used up is carried from there, whole", () => {
    fc.assert(fc.property(term, fc.nat(), (call, pick) => {
      const once = subtrees(call).filter(([, atom]) => subtrees(call).filter(([, other]) => alphaKey(other) === alphaKey(atom)).length === 1);
      const [path, stored] = once[pick % once.length]!;
      const carried = stepCarries(...step([["c", call]], [["c", settled], ["m", stored]])).filter(([, , toCell]) => toCell === "m");
      assert.deepEqual(carried, [["c", path, "m", [], true]]);
    }), { seed: 927, numRuns: 300 });
  });

  test("a made cell holding what stood twice in the calls it used up is not carried from either", () => {
    fc.assert(fc.property(term, term, (left, right) => {
      const call = exprOf([sym("f"), left, right, left]) as Atom;
      const carried = stepCarries(...step([["c", call]], [["c", settled], ["m", left]])).filter(([, , toCell]) => toCell === "m");
      // `left` stands at least twice, so neither is the one place the cell came
      // from, and no part of it is a whole cell on either side.
      assert.equal(carried.length, 0);
    }), { seed: 927, numRuns: 300 });
  });

  test("a part of a made cell equal to a part of a call it used up is not carried unless one of them is the whole cell", () => {
    fc.assert(fc.property(term, term, (call, made) => {
      fc.pre(!within(call, made) && !within(made, call));
      const carried = stepCarries(...step([["c", call]], [["c", settled], ["m", made]])).filter(([, , toCell]) => toCell === "m");
      assert.deepEqual(carried, []);
    }), { seed: 927, numRuns: 300 });
  });

  test("the calls a step gathers into one list are carried into it in order, alike ones included", () => {
    // The list's items are the calls the step before focused on, in the order
    // it focused on them, so alike items and an item standing inside another
    // pair by position rather than by being the only one of their kind.
    fc.assert(fc.property(fc.array(term, { minLength: 1, maxLength: 5 }), (items) => {
      const cells = items.map((item, index): [string, Atom] => [`h~c${index}`, item]);
      const carried = stepCarries(...step(cells, [["h", exprOf(items) as Atom]]));
      assert.deepEqual(carried, items.map((_, index) => [`h~c${index}`, [], "h", [index], true]));
    }), { seed: 927, numRuns: 300 });
  });
});
