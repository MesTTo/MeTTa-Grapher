/**
 * Purpose: hold what a reduction inserts before its answer (a trace's call
 *   stack, the answers a collapse gathers, a branch it inspects) to being drawn
 *   beside the frame it follows, in both lanes, and hold `traceFrames` and the
 *   naming of a frame's heads to their rules over generated traces.
 * Owns resources: one engine per run, through `settledSource`, which disposes
 *   it however the run ends [source 2026-09-27T09:16:12+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { S, sym, type Atom, type TraceEvent } from "tsmetta";
import { alphaKey } from "tsmetta/matching";
import { atomKey } from "../src/canonical.js";
import { structuralPath, type Primitive } from "../src/blocks.js";
import type { FrameNode } from "../src/frames.js";
import { framesInProgram } from "../src/payload.js";
import { frame, type ReductionFrame } from "../src/reduce-model.js";
import { includePrunedFrames, includeTraceFrames, traceFrames } from "../src/reduce-trace.js";
import { cellsOf, stepCarries } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf } from "../src/stage.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";

const collapse = CATALOG.find((example) => example.id === "collapse");
if (collapse === undefined) throw new Error("the catalog has no collapse example");

/**
 * Every run that inserts frames before an answer, one of each kind, with how
 * many answers a collapse in it gathers from its trace.
 */
const RUNS: readonly (readonly [string, string, number])[] = [
  ["catalog:collapse", collapse.source, 3],
  ["program:a-superpose-that-fans-and-collects", PROGRAMS["a-superpose-that-fans-and-collects"] as string, 2],
  ["program:a-program-that-has-to-be-magnified", PROGRAMS["a-program-that-has-to-be-magnified"] as string, 0],
  ["a branch pruned and shown", [
    "!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))",
    "(= (choose) (superpose ((dead) live)))",
    "(= (dead) (empty))",
    "!(choose)",
  ].join("\n"), 0],
  ["a collapse whose argument answers after its own calls", [
    "(= (fib $n) (if (< $n 2) $n (+ (fib (- $n 1)) (fib (- $n 2)))))",
    "!(collapse (fib 4))",
  ].join("\n"), 1],
];

/**
 * A frame the reduction inserted before an answer, known by what it says it
 * shows: a trace's call or exit, an answer gathered, a branch inspected or
 * pruned.
 */
const INSERTED = /^(call depth|exit depth|gather |move call-depth|materialize call-depth|inspect branch|pruned branch)/;

/** The terms a frame's focused cells hold, by cell. */
function focused(frame: ReductionFrame): Map<string, Atom> {
  const cells = cellsOf(frame);
  const [offset, count] = frame.focus ?? [0, cells.length];
  return new Map(cells.slice(offset, offset + count).map((cell, at) => [cell, frame.frontier[offset + at] as Atom]));
}

/** What the graph lane draws a cell with: its nodes' keys, root first. */
function graphKeys(nodes: readonly FrameNode[], cell: string): string[] {
  return nodes
    .filter((node) => cellOf(node) === cell)
    .sort((left, right) => (left.at ?? []).length - (right.at ?? []).length || left.key.localeCompare(right.key))
    .map((node) => node.key);
}

/**
 * What the block lane draws a cell's term with: its glyphs' identities. The
 * outline a slot keeps on the turn its term was rewritten is left out, since
 * it goes on the next turn whatever that turn is (see `identities`).
 */
function blockIdentities(primitives: readonly Primitive[], cell: string): string[] {
  return primitives
    .filter((primitive) => primitive.kind === "text" && (structuralPath(primitive.key) ?? [])[0] === cell)
    .map((primitive) => primitive.identity)
    .sort();
}

describe("what a reduction inserts before its answer is drawn beside what it follows", () => {
  for (const [name, source] of RUNS) {
    test(name, async () => {
      const frames = await settledSource(source);
      const run = runOf(frames, settings);
      const plan = blocksOf(run, settings);
      assert.equal(run.frames.length, frames.length);
      const inserted = frames.map((one) => INSERTED.test(one.label));
      assert.ok(inserted.some(Boolean), `${name} inserts nothing`);
      for (let index = 1; index < frames.length; index += 1) {
        if (!inserted[index]) continue;
        // The first frame of the stretch is what every inserted frame keeps.
        let start = index;
        while (start > 0 && inserted[start - 1]) start -= 1;
        const kept = [...focused(frames[start - 1] as ReductionFrame)];
        const now = focused(frames[index] as ReductionFrame);
        for (const [cell, term] of kept) {
          const held = now.get(cell);
          assert.ok(held !== undefined && alphaKey(held) === alphaKey(term), `${name} frame ${index}: ${cell} left or changed`);
          assert.deepEqual(
            graphKeys(run.frames[index]!.nodes, cell),
            graphKeys(run.frames[start - 1]!.nodes, cell),
            `${name} frame ${index}: the graph lane redrew ${cell}`,
          );
          assert.deepEqual(
            blockIdentities(plan.primitives[index] ?? [], cell),
            blockIdentities(plan.primitives[start - 1] ?? [], cell),
            `${name} frame ${index}: the block lane redrew ${cell}`,
          );
        }
      }
    });
  }
});

describe("a collapse draws every answer it gathers from the frame the trace gives it until the join", () => {
  for (const [name, source, gathers] of RUNS) {
    test(name, async () => {
      const frames = await settledSource(source);
      const run = runOf(frames, settings);
      const plan = blocksOf(run, settings);
      const join = frames.findIndex((one) => one.kind === "join-pass");
      const gathered = new Map<string, number>();
      frames.forEach((one, index) => {
        if (one.kind === "join-wait") return;
        for (const cell of cellsOf(one)) if (/~c[0-9]+$/.test(cell) && !gathered.has(cell)) gathered.set(cell, index);
      });
      assert.equal(gathered.size, gathers, `${name} gathers ${gathered.size} answers before its join`);
      if (gathers === 0) return;
      assert.ok(join > 0, `${name} gathers answers and never joins them`);
      for (const [cell, first] of gathered) {
        const term = focused(frames[first] as ReductionFrame).get(cell) as Atom;
        const graph = graphKeys(run.frames[first]!.nodes, cell);
        const blocks = blockIdentities(plan.primitives[first] ?? [], cell);
        for (let index = first + 1; index < join; index += 1) {
          const held = focused(frames[index] as ReductionFrame).get(cell);
          assert.ok(held !== undefined && alphaKey(held) === alphaKey(term), `${name} frame ${index}: gathered ${cell} left or changed`);
          assert.deepEqual(graphKeys(run.frames[index]!.nodes, cell), graph, `${name} frame ${index}: the graph lane redrew ${cell}`);
          assert.deepEqual(blockIdentities(plan.primitives[index] ?? [], cell), blocks, `${name} frame ${index}: the block lane redrew ${cell}`);
        }
        // The join carries it into the list, at its own place.
        const place = Number(cell.slice(cell.lastIndexOf("~c") + 2));
        const into = stepCarries(frames[join - 1], frames[join] as ReductionFrame).filter(([from]) => from === cell);
        assert.deepEqual(into.map(([, , , to]) => to), [[place]], `${name}: the join does not take ${cell}`);
      }
    });
  }
});

/**
 * One call of a generated trace: the answers it gives in order, each either a
 * value of its own or every answer of a call it makes, passed up as the
 * recursion of `upto` passes them.
 */
type Call = { readonly name: string; readonly alternatives: readonly (string | Call)[] };

const callTree: fc.Arbitrary<Call> = fc.letrec<{ call: Call }>((tie) => ({
  call: fc.record({
    name: fc.constantFrom("f", "g", "h"),
    alternatives: fc.array(fc.oneof({ depthSize: "small", withCrossShrink: true }, fc.constantFrom("a", "b", "c", "d"), tie("call")), { maxLength: 3 }),
  }),
})).call;

/**
 * The events a lazy depth-first evaluation of the call reports, and the answers
 * it gives: each answer is reported by every call it passes up through before
 * the next is looked for, as TSMeTTa reports `(upto 1 4)`'s.
 */
function eventsOf(root: Call): { events: TraceEvent[]; answers: Atom[] } {
  const events: TraceEvent[] = [];
  let counter = 0;
  const emit = (depth: number, kind: TraceEvent["kind"], term: Atom, answer?: Atom): void => {
    const seq = events.length;
    events.push(kind === "exit" ? { seq, time: seq, depth, kind, term, answer: answer as Atom } : { seq, time: seq, depth, kind, term });
  };
  function* evaluate(call: Call, depth: number): Generator<Atom> {
    const term = S[call.name]!(counter++);
    emit(depth, "call", term);
    let answered = false;
    for (const alternative of call.alternatives) {
      for (const answer of typeof alternative === "string" ? [sym(alternative)] : evaluate(alternative, depth + 1)) {
        answered = true;
        emit(depth, "exit", term, answer);
        yield answer;
      }
    }
    if (!answered) emit(depth, "fail", term);
  }
  const answers = [...evaluate(root, 0)];
  return { events, answers };
}

describe("traceFrames over generated depth-first traces", () => {
  test("each frame is the gathered answers, then the open stack by depth, and a gathered answer never changes", () => {
    fc.assert(fc.property(callTree, fc.boolean(), (root, includeFailed) => {
      const { events, answers } = eventsOf(root);
      const frames = traceFrames(events, { includeSuccess: true, includeFailed, collapsed: answers });
      let gathered: string[] = [];
      for (const one of frames) {
        const names = one.names ?? [];
        assert.equal(names.length, one.frontier.length);
        const marks = names.filter((name) => name.startsWith("c"));
        assert.deepEqual(marks, marks.map((_mark, index) => `c${index}`));
        const depths = names.slice(marks.length).map((name) => {
          assert.match(name, /^t[1-9][0-9]*$/);
          return Number(name.slice(1));
        });
        depths.forEach((depth, at) => assert.ok(at === 0 || depth > (depths[at - 1] as number), `stack ${names.join(" ")}`));
        const terms = one.frontier.slice(0, marks.length).map(atomKey);
        assert.deepEqual(terms.slice(0, gathered.length), gathered, "a gathered answer changed");
        gathered = terms;
      }
      assert.deepEqual(gathered, answers.map(atomKey));
      assert.equal(frames.filter((one) => one.label.startsWith("gather ")).length, answers.length);
    }), { numRuns: 300 });
  });

  test("answers that are not the collapse's items are not gathered", () => {
    fc.assert(fc.property(callTree, (root) => {
      const { events, answers } = eventsOf(root);
      fc.pre(answers.length > 0);
      const collapsed = [...answers.slice(0, -1), sym("not-an-answer")];
      const frames = traceFrames(events, { includeSuccess: true, includeFailed: false, collapsed });
      assert.ok(frames.every((one) => !(one.names ?? []).some((name) => name.startsWith("c"))));
      assert.deepEqual(frames, traceFrames(events, { includeSuccess: true, includeFailed: false }));
    }), { numRuns: 200 });
  });
});

describe("a frame drawn beside the one it follows keeps that frame's heads", () => {
  test("the kept heads come first under their own names, and what is inserted after them under its", () => {
    const query = S.q!(sym("x"));
    const walked = [frame([query], "query", "evaluate"), frame([query, S.w!(1)], "reduce", "two heads", { names: ["", "k"] })];
    const answer = frame([sym("done")], "answer", "completed");
    const traced = [frame([S.f!(1)], "query", "call depth 1: (f 1)", { names: ["t1"] })];
    const drawn = includeTraceFrames([...walked, answer], traced, 100);
    const beside = drawn[2] as ReductionFrame;
    assert.deepEqual(beside.frontier.map(atomKey), ["(q x)", "(w 1)", "(f 1)"]);
    assert.deepEqual(beside.names, ["", "k", "t1"]);
    const pruned = includePrunedFrames([...walked, answer], [S.dead!()], 100);
    assert.deepEqual(pruned.slice(2, 4).map((one) => one.names), [["", "k", "p0"], ["", "k", "p0"]]);
    assert.deepEqual((pruned[3] as ReductionFrame).moves, [[2, [], [1]]]);
    assert.throws(() => includeTraceFrames([...walked, answer], [frame([S.f!(1)], "query", "unnamed")], 100), RangeError);
  });

  test("framesInProgram names a frame's heads as the frame names them, and by position where it names none", () => {
    const heads = [S.f!(1), S.g!(2)];
    const named = framesInProgram([frame(heads, "reduce", "named", { names: ["c0", "t1"] }), frame(heads, "reduce", "positional")], [], [], "h3", [], new Map());
    assert.deepEqual(named.map((one) => one.slots), [["h3~c0", "h3~t1"], ["h3", "h3~1"]]);
    assert.ok(named.every((one) => one.names === null));
    assert.throws(() => framesInProgram([frame(heads, "reduce", "short", { names: ["c0"] })], [], [], "h3", [], new Map()), RangeError);
    assert.throws(() => framesInProgram([frame(heads, "reduce", "twice", { names: ["t1", "t1"] })], [], [], "h3", [], new Map()), RangeError);
  });
});
