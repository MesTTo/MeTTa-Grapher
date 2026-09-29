/**
 * Purpose: verify recorded inner calls keep their caller and collected values
 * in the same cells in both drawing lanes until the native collection joins.
 * Owns resources: settledSource disposes each program's engine; generated
 * cases reuse one engine for pure queries and dispose it in finally.
 * [source 2026-09-29T03:13:18+10:00: src/record-analysis.ts:beside/#collection]
 * Guarantees: the identity check spans a detail prefix's whole lifetime,
 * including gaps caused by a nested empty collection.
 * [tested 2026-09-29T22:20:48+10:00: ten checks pass in
 * ai-battery-0/ai-tmp/ai-regressions-208-focused.log; the nested-empty probe
 * fails before the repair in ai-tmp/ai-nested-empty-207-before.log]
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { S, type Atom } from "tsmetta";
import { alphaKey } from "tsmetta/matching";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { open, text } from "../src/engine.js";
import type { FrameNode } from "../src/frames.js";
import { framesInProgram } from "../src/payload.js";
import { frame, type ReductionFrame } from "../src/reduce-model.js";
import { reductionTrace } from "../src/reduction.js";
import { cellsOf, stepCarries } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf } from "../src/stage.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

const collapse = CATALOG.find(example => example.id === "collapse");
if (collapse === undefined) throw new Error("the catalog has no collapse example");

const RUNS: readonly (readonly [string, string, number])[] = [
  ["catalog:collapse", collapse.source, 3],
  ["program:a-superpose-that-fans-and-collects", PROGRAMS["a-superpose-that-fans-and-collects"]!, 2],
  ["program:a-program-that-has-to-be-magnified", PROGRAMS["a-program-that-has-to-be-magnified"]!, 0],
  ["a failed alternative", [
    "!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))",
    "(= (choose) (superpose ((dead) live)))", "(= (dead) (empty))", "!(choose)",
  ].join("\n"), 0],
  ["a recursive collected answer", [
    "(= (fib $n) (if (< $n 2) $n (+ (fib (- $n 1)) (fib (- $n 2)))))",
    "!(collapse (fib 4))",
  ].join("\n"), 1],
  ["equal collected answers", "!(collapse (superpose ((+ 1 2) (+ 2 1) 3)))", 3],
  ["an empty collection", "!(collapse (superpose ()))", 0],
  ["an empty collection inside a surviving caller", "!(collapse (collapse (superpose ())))", 1],
];

/** The focused calls, excluding equation instances attached beside them. */
function focused(one: ReductionFrame): Map<string, Atom> {
  const [offset, count] = one.focus ?? [0, one.frontier.length];
  return new Map(cellsOf(one).slice(offset, offset + count - one.matches.length)
    .map((cell, index) => [cell, one.frontier[offset + index]!]));
}

function graphKeys(nodes: readonly FrameNode[], cell: string): string[] {
  return nodes.filter(node => cellOf(node) === cell).map(node => node.key).sort();
}

/** Ignore the outline retired after a rewrite; glyph identities must persist. */
function blockIdentities(primitives: readonly Primitive[], cell: string): string[] {
  return primitives.filter(one => one.kind === "text" && structuralPath(one.key)?.[0] === cell)
    .map(one => one.identity).sort();
}

describe("recorded inner calls and collections preserve their drawing identities", () => {
  for (const [name, source, count] of RUNS) test(name, async () => {
    const frames = await settledSource(source);
    const run = runOf(frames, settings);
    const plan = blocksOf(run, settings);
    const unchanged = (cell: string, from: number, to: number): void => {
      const before = focused(frames[from]!).get(cell);
      const after = focused(frames[to]!).get(cell);
      assert.ok(before !== undefined && after !== undefined, name + ": " + cell + " disappeared at " + to);
      assert.equal(alphaKey(after), alphaKey(before), name + ": " + cell + " changed at " + to);
      assert.deepEqual(graphKeys(run.frames[to]!.nodes, cell), graphKeys(run.frames[from]!.nodes, cell), name + ": graph " + cell + " at " + to);
      assert.deepEqual(blockIdentities(plan.primitives[to]!, cell), blockIdentities(plan.primitives[from]!, cell), name + ": blocks " + cell + " at " + to);
    };
    // An inserted frame's event prefix names its lifetime. The surrounding
    // calls stay unchanged for that whole lifetime, including nested details.
    const prefixes = new Set<string>();
    for (let index = 1; index < frames.length; index++) {
      for (const cell of focused(frames[index]!).keys()) {
        if (!/~r\d+:/.test(cell)) continue;
        const prefix = cell.slice(0, cell.lastIndexOf(":") + 1);
        if (prefixes.has(prefix)) continue;
        prefixes.add(prefix);
        const held = [...focused(frames[index - 1]!).keys()];
        const end = frames.findLastIndex(one => [...focused(one).keys()].some(key => key.startsWith(prefix)));
        for (let at = index; at <= end; at++) {
          for (const key of held) unchanged(key, index - 1, at);
        }
      }
    }
    const joins = frames.flatMap((one, index) => one.kind === "join-wait" ? [index] : []);
    const collected = joins.reduce((total, index) => total + [...focused(frames[index]!).keys()].filter(cell => /:c\d+$/.test(cell)).length, 0);
    assert.equal(collected, count, name);
    for (const waiting of joins) {
      assert.equal(frames[waiting + 1]?.kind, "join-pass");
      const items = [...focused(frames[waiting]!)].filter(([cell]) => /:c\d+$/.test(cell));
      for (const [place, [cell, value]] of items.entries()) {
        const first = frames.findIndex(one => {
          const term = focused(one).get(cell);
          return term !== undefined && alphaKey(term) === alphaKey(value);
        });
        assert.ok(first >= 0 && first <= waiting);
        for (let at = first + 1; at <= waiting; at++) unchanged(cell, first, at);
        const into = stepCarries(frames[waiting], frames[waiting + 1]!).filter(([from]) => from === cell);
        assert.deepEqual(into.map(([, , , to]) => to), [[place]], name + ": the join lost " + cell);
      }
    }
    if (count > 0) assert.ok(prefixes.size > 0, name + " never shows its collection");
  });
});

test("generated native collections retain every equal item and its own yield identity", async () => {
  const engine = await open();
  try {
    const tree = fc.array(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 3 }), { maxLength: 4 });
    fc.assert(fc.property(tree, groups => {
      const source = "(collapse (superpose (" + groups.map(values => "(superpose (" + values.map(value => "(+ " + value + " 0)").join(" ") + "))").join(" ") + ")))";
      const run = reductionTrace(engine, engine.parse(source));
      assert.deepEqual(run.missing, []);
      assert.deepEqual(run.answers.map(text), ["(" + groups.flat().join(" ") + ")"]);
      const collection = run.events.find(event => event.kind === "gathered");
      assert.ok(collection?.kind === "gathered");
      const wait = run.frames.find(one => one.kind === "join-wait")!;
      const own = wait.names!.filter(name => name.startsWith("r" + collection.collection + ":c"));
      assert.deepEqual(own, collection.yields.map(id => "r" + collection.collection + ":c" + id));
      assert.equal(new Set(own).size, groups.flat().length);
      assert.deepEqual(wait.frontier.slice(1).map(text), groups.flat().map(String));
      if (own.length === 0) assert.deepEqual(run.frames.flatMap(one => one.born), []);
    }), { seed: 290930, numRuns: 80 });
  } finally { engine.dispose(); }
});

test("framesInProgram names a frame's heads as the frame names them, and by position where it names none", () => {
  const heads = [S.f!(1), S.g!(2)];
  const named = framesInProgram([frame(heads, "reduce", "named", { names: ["c0", "t1"] }), frame(heads, "reduce", "positional")], [], [], "h3", [], new Map());
  assert.deepEqual(named.map(one => one.slots), [["h3~c0", "h3~t1"], ["h3", "h3~1"]]);
  assert.ok(named.every(one => one.names === null));
  assert.throws(() => framesInProgram([frame(heads, "reduce", "short", { names: ["c0"] })], [], [], "h3", [], new Map()), RangeError);
  assert.throws(() => framesInProgram([frame(heads, "reduce", "twice", { names: ["t1", "t1"] })], [], [], "h3", [], new Map()), RangeError);
});
