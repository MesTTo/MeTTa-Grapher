/**
 * Purpose: hold the walk and both lanes to drawing a program's states as the
 *   engine runs them: each state a cell of its own in a box of its own from
 *   the step that makes it, holding the last value written into it, a write
 *   carrying its value from its form into the cell, and a read copying the
 *   value out of the cell onto where the read stood, the state keeping it.
 * Assumes: a state holds the value `new-state` made it with until
 *   `change-state!` writes another, and `get-state` answers what it holds,
 *   which `model` below computes and the engine's own answers are held to in
 *   the same property [source 2026-09-28T17:31:56+10:00:
 *   ai-tmp/ai-state/ai-state-facts.mjs, `(let $c (new-state 1) (let $_
 *   (change-state! $c 2) (get-state $c)))` answering 2].
 * Owns resources: each generated program and each other test owns an engine,
 *   disposed after reduction [source 2026-09-29T05:40:40+10:00:
 *   test/programs.ts settledSource and the finally clauses below].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { structuralPath } from "../src/blocks.js";
import { open, text } from "../src/engine.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf, isStateCell, programRegions, stateCell, stepCarries, storedCell } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import type { BlockPlan } from "../src/animation.js";
import { settledSource } from "./programs.js";

/** A laid-out run, as `runOf` answers it. */
type Run = ReturnType<typeof runOf>;

/** Each frame's kind and label, as the walk says them. */
function steps(frames: readonly ReductionFrame[]): string[] {
  return frames.map((frame) => `${frame.kind}: ${frame.label}`);
}

/** What each state cell of a frame holds, by the name its box carries, sorted. */
function held(frame: ReductionFrame): string[][] {
  const spaces = new Map(frame.spaces);
  return cellsOf(frame).flatMap((cell, index) =>
    isStateCell(cell) ? [[spaces.get(cell) ?? "", text(frame.frontier[index]!)]] : []).sort();
}

/** One operation of a generated program on its states. */
type Operation =
  | { readonly kind: "write"; readonly state: number; readonly value: string }
  | { readonly kind: "read"; readonly state: number };

/** A value of one of the two shapes a state is made with, as MeTTa spells it. */
const value = (pair: boolean) => pair
  ? fc.tuple(fc.integer({ min: 0, max: 9 }), fc.integer({ min: 0, max: 9 })).map(([a, b]) => `(pair ${a} ${b})`)
  : fc.integer({ min: 0, max: 9 }).map(String);

/**
 * One to three states, each bound to a token and made with a value, then a
 * run of writes and reads over them, each write keeping its state's shape.
 */
const programs = fc.array(fc.boolean(), { minLength: 1, maxLength: 3 }).chain((shapes) => fc.record({
  shapes: fc.constant(shapes),
  made: fc.tuple(...shapes.map(value)),
  operations: fc.array(fc.integer({ min: 0, max: shapes.length - 1 }).chain((state) => fc.oneof(
    value(shapes[state]!).map((written): Operation => ({ kind: "write", state, value: written })),
    fc.constant<Operation>({ kind: "read", state }),
  )), { maxLength: 5 }),
}));

/**
 * What a program's states hold after each of its queries and what each query
 * answers: a made state holds its value and answers True, a write replaces
 * the value and answers True, and a read answers the value.
 */
function model(made: readonly string[], operations: readonly Operation[]): { contents: string[][][]; answers: string[] } {
  const holds = [...made];
  const contents: string[][][] = [];
  const answers: string[] = [];
  const snapshot = (count: number) => holds.slice(0, count).map((one, index) => [`&s${index}`, one]).sort();
  made.forEach((_one, index) => {
    answers.push("True");
    contents.push(snapshot(index + 1));
  });
  for (const operation of operations) {
    if (operation.kind === "write") {
      holds[operation.state] = operation.value;
      answers.push("True");
    } else {
      answers.push(holds[operation.state]!);
    }
    contents.push(snapshot(made.length));
  }
  return { contents, answers };
}

/** The program a generated case spells. */
function source(made: readonly string[], operations: readonly Operation[]): string {
  return [
    ...made.map((one, index) => `!(bind! &s${index} (new-state ${one}))`),
    ...operations.map((one) => one.kind === "write" ? `!(change-state! &s${one.state} ${one.value})` : `!(get-state &s${one.state})`),
  ].join("\n");
}

/**
 * Whether a lane draws a state's written value as the value that left its
 * form: the state's glyph, or its node, is the one the form drew the turn
 * before, by the identity a transition pairs on.
 */
function carriedIn(run: Run, plan: BlockPlan, step: number, form: string, handle: string): string[] {
  const wrong: string[] = [];
  const nodeOf = (turn: number, cell: string) => run.frames[turn]!.nodes.filter((node) => node.cell === cell).map((node) => node.key);
  const [stored] = nodeOf(step, stateCell(handle));
  if (stored === undefined || !nodeOf(step - 1, form).includes(stored)) wrong.push(`graph lane step ${step}: ${stored} did not leave ${form}`);
  const glyphs = (turn: number, cell: string) => plan.primitives[turn]!
    .filter((primitive) => primitive.kind === "text" && structuralPath(primitive.key)?.[0] === cell).map((primitive) => primitive.identity);
  const [glyph] = glyphs(step, stateCell(handle));
  if (glyph === undefined || !glyphs(step - 1, form).includes(glyph)) wrong.push(`block lane step ${step}: ${glyph} did not leave ${form}`);
  return wrong;
}

test("each state holds what the engine says it holds, from the step that makes it, and each write and read carries its value", async () => {
    await fc.assert(fc.asyncProperty(programs, async ({ made, operations }) => {
      const frames = await settledSource(source(made, operations));
      const expected = model(made, operations);
      // The engine agrees with the model.
      assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), expected.answers, steps(frames).join(" / "));
      // Each query's closing frame draws each state made so far holding what the model says.
      expected.contents.forEach((contents, query) => {
        const closing = frames.find((frame) => frame.label.startsWith(`${query + 1} answer`));
        assert.ok(closing !== undefined, `no frame closes query ${query + 1}`);
        assert.deepEqual(held(closing), contents, `after query ${query + 1}`);
      });
      const run = runOf(frames, DEFAULT_GRAPHER_SETTINGS);
      const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
      const wrong: string[] = [];
      frames.forEach((frame, step) => {
        const before = frames[step - 1];
        const offset = frame.focus?.[0] ?? 0;
        // A write carries its value from its form into the state's cell, whole.
        for (const [head, path, handle] of frame.writes) {
          const form = cellsOf(frame)[offset + head]!;
          const carried = stepCarries(before, frame).some(([from, at, into, to, whole]) =>
            from === form && at.join() === path.join() && into === stateCell(handle) && to.length === 0 && whole);
          if (!carried) wrong.push(`step ${step}: no carry of ${path} from ${form} into ${handle}`);
          wrong.push(...carriedIn(run, plan, step, form, handle));
        }
        // A read copies what the state holds out of its cell onto where it stood.
        for (const [head, ref, pattern] of frame.fetched) {
          const from = storedCell(frame, ref);
          if (from === null || !isStateCell(from)) continue;
          const holds = frame.frontier[cellsOf(frame).indexOf(from)]!;
          if (text(holds) !== ref.text) wrong.push(`step ${step}: the copy reads ${ref.text} where ${from} holds ${text(holds)}`);
          const into = cellsOf(frame)[offset + head]!;
          for (const [lane, records] of [["graph", run.frames[step]!.substitutions ?? []], ["blocks", plan.routed[step]!]] as const) {
            const copy = records.find((one) => one.cell === from && one.into === into && one.targetPath?.join() === pattern.join());
            if (copy?.drawing === undefined) wrong.push(`${lane} lane step ${step}: no copy of ${ref.text} drawn out of ${from}`);
          }
        }
      });
      assert.deepEqual(wrong, [], source(made, operations));
    }), { numRuns: 24, seed: 2809 });
});

test("a state passed through let is drawn from the step that makes it, named by its handle, holding each value written", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "!(let $cell (new-state 1)\n   (let $_ (change-state! $cell 2) (get-state $cell)))\n");
    const made = frames.findIndex((frame) => frame.writes.length > 0);
    assert.ok(made > 0, steps(frames).join(" / "));
    assert.deepEqual(frames.slice(0, made).map(held), frames.slice(0, made).map(() => []));
    const handle = frames[made]!.writes[0]![2];
    assert.match(handle, /^&state-#\d+$/);
    assert.deepEqual(held(frames[made]!), [[handle, "1"]]);
    const written = frames.findIndex((frame, index) => index > made && frame.writes.length > 0);
    assert.deepEqual(held(frames[written - 1]!), [[handle, "1"]]);
    assert.deepEqual(held(frames[written]!), [[handle, "2"]]);
    const read = frames.find((frame) => frame.fetched.length > 0);
    assert.ok(read !== undefined);
    assert.equal(storedCell(read, read.fetched[0]![1]), stateCell(handle));
    assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), ["2"]);
  } finally { engine.dispose(); }
});

test("a function a program defines to read a state is drawn by its equation, and the get-state it reaches reads", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, [
      "(: my-get (-> (StateMonad $t) $t))",
      "(= (my-get $s) (get-state $s))",
      "!(bind! &c (new-state 3))",
      "!(my-get &c)",
    ].join("\n"));
    const read = frames.findIndex((frame) => frame.fetched.length > 0);
    assert.ok(read > 0, steps(frames).join(" / "));
    const offset = frames[read]!.focus?.[0] ?? 0;
    const reading = frames[read]!.frontier[offset + frames[read]!.fetched[0]![0]]!;
    assert.equal(text(reading), "(get-state &c)");
    // The equation fired before: my-get was rewritten, not read.
    assert.ok(frames.slice(0, read).some((frame) => frame.matches.some((match) => text(match.atom).includes("my-get"))), steps(frames).join(" / "));
    assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), ["True", "3"]);
  } finally { engine.dispose(); }
});

test("a call reading or writing a state stands in the space it runs in, and each state has a box of its own", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "!(bind! &counter (new-state 0))\n!(change-state! &counter 5)\n!(get-state &counter)\n");
    for (const frame of frames) {
      for (const [slot, space] of frame.spaces) if (!isStateCell(slot)) assert.equal(space, "&self", `${slot} stands in ${space}`);
    }
    // The state's box is keyed by the handle the engine made for it.
    const { regions } = programRegions(frames);
    assert.deepEqual(regions.map((region) => [region.key.replace(/#\d+$/, "#N"), region.style]).sort(),
      [["space:&self", "space"], ["state:&state-#N", "state"]]);
    // It is named as the frame names the state, in both lanes: by its handle on
    // the step that makes it, and by the token from the step that binds it on.
    const run = runOf(frames, DEFAULT_GRAPHER_SETTINGS);
    const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
    const made = frames.findIndex((frame) => frame.writes.length > 0);
    const bound = frames.findIndex((frame) => frame.aliases.length > 0);
    assert.ok(made > 0 && bound > made, steps(frames).join(" / "));
    const handle = frames[made]!.writes[0]![2];
    const lanes = [
      ["graph", run.frames.map((one) => (one.regions ?? []).find((region) => region.key.startsWith("state:"))?.label)],
      ["blocks", plan.regions.map((turn) => turn.find((region) => region.key.startsWith("state:"))?.label)],
    ] as const;
    for (const [lane, labels] of lanes) {
      assert.equal(labels[made], handle, `${lane}: ${labels.join(" | ")}`);
      assert.ok(labels.slice(bound).every((label) => label === "&counter"), `${lane}: ${labels.join(" | ")}`);
    }
    // And the program reads as it was written once the token names the state.
    const last = frames.find((frame) => frame.label.startsWith("2 answer"))!;
    assert.ok(last.frontier.some((atom) => text(atom) === "(get-state &counter)"), last.frontier.map((atom) => text(atom)).join(" | "));
  } finally { engine.dispose(); }
});
