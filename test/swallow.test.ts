/**
 * Purpose: hold the walk to drawing a binder whose value stands outside its
 *   scope as the language applies it: a lambda takes its arguments into its
 *   parameters and a `case` tries its key against each row in turn, each row
 *   that refuses it on a step of its own and dropped on the next, before the
 *   value binds, fills its variables at once and the binder opens onto its
 *   body; and a `let`, whose value stands inside its own form, as before.
 * Assumes: TSMeTTa applies a written `(|-> Params Body)` head itself and
 *   tries a `case`'s rows in order, the first whose pattern matches the key
 *   taken, `Empty` only where the key has no result [source
 *   2026-09-28T00:48:00+10:00: TSMeTTa runtime.pl, `Goal = (Decide -> Then ;
 *   Next)` for a case's rows, and lowering.pl's case 3b for a lambda head].
 * Owns resources: one engine per test, disposed after it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, type Atom } from "tsmetta";
import { open, text } from "../src/engine.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import type { Run } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, frameAt, runOf } from "../src/workspace/run.js";

/** The subterm at a path, or undefined off the end of the term. */
function at(atom: Atom | undefined, path: readonly number[]): Atom | undefined {
  let here = atom;
  for (const index of path) here = here instanceof Expression ? here.items[index] : undefined;
  return here;
}

/** Each frame's kind and label, as the walk says them. */
function steps(frames: readonly ReductionFrame[]): string[] {
  return frames.map((frame) => `${frame.kind}: ${frame.label}`);
}

/** What the engine answers for a query, in its order. */
function answersOf(engine: Awaited<ReturnType<typeof open>>, query: string): string[] {
  return engine.evalStatus(engine.parse(query)).filter((row) => row.status !== "empty").map((row) => text(row.answer));
}

test("a lambda takes its arguments into its parameters, then binds, fills and opens onto its body", async () => {
  const engine = await open();
  try {
    // The body builds a term of its parameters, which no rule reduces, so the
    // answer is the arguments in their places.
    const applications = fc.array(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 3 }).map((values) => {
      const names = values.map((_value, index) => `$p${index}`);
      return {
        values,
        source: `((|-> (${names.join(" ")}) (t ${names.join(" ")})) ${values.join(" ")})`,
      };
    });
    fc.assert(fc.property(applications, ({ values, source }) => {
      const frames = reduceWorkspace(engine, `!${source}`);
      const take = frames.findIndex((frame) => frame.kind === "reduce" && frame.lit.length > 0);
      assert.ok(take > 0, `${source}: no step takes the arguments in: ${steps(frames).join(" / ")}`);
      const taking = frames[take] as ReductionFrame;
      const before = frames[take - 1] as ReductionFrame;
      const [head] = taking.lit[0] as readonly [number, readonly number[]];
      const offset = taking.focus?.[0] ?? 0;
      // It lights the application, lambda and arguments together.
      assert.deepEqual(taking.lit.map(([, path]) => path), [[]], source);
      // Each argument moves into its own parameter, and nothing else is left
      // after the lambda.
      values.forEach((value, index) => {
        assert.ok(taking.moves.some(([one, from, to]) =>
          one === head && from.join() === `${index + 1}` && to.join() === `0,1,${index}`),
        `${source}: argument ${index + 1} does not move into parameter ${index}`);
        assert.equal(text(at(taking.frontier[offset + head], [0, 1, index]) as Atom), String(value), source);
      });
      assert.equal((taking.frontier[offset + head] as Expression).items.length, 1, `${source}: an argument is left behind`);
      assert.equal(text(at(before.frontier[offset + head], [0, 0]) as Atom), "|->", source);
      // Then the substitution, the materialized binding, and the body opening,
      // which is labelled the answer where it is the walk's last step.
      assert.deepEqual(frames.slice(take + 1, take + 3).map((frame) => frame.kind), ["substitute", "bind"], source);
      assert.ok(["reduce", "answer"].includes((frames[take + 3] as ReductionFrame).kind), source);
      const opening = frames[take + 3] as ReductionFrame;
      assert.ok(opening.redexes.some(([, path, promoted]) => path.length === 0 && promoted?.join() === "0,2"), source);
      assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), answersOf(engine, source));
    }), { seed: 2809, numRuns: 30 });
  } finally { engine.dispose(); }
});

test("a case tries its key against each row before the one that matches, and takes it into that row's pattern", async () => {
  const engine = await open();
  try {
    // Rows whose patterns refuse `(some N)`: another constructor, a number,
    // a symbol. Then the row that takes it, `((some $x) (+ $x 1))`.
    const refusing = fc.constantFrom("(none 0)", "((other $y) $y)", "(5 5)", "(nothing 1)");
    const cases = fc.tuple(fc.integer({ min: 1, max: 50 }), fc.array(refusing, { minLength: 0, maxLength: 3 }))
      .map(([key, rows]) => ({ rows, source: `(case (some ${key}) (${[...rows, "((some $x) (+ $x 1))"].join(" ")}))` }));
    fc.assert(fc.property(cases, ({ rows, source }) => {
      const frames = reduceWorkspace(engine, `!${source}`);
      const tries = frames.filter((frame) => frame.tried.length > 0);
      assert.equal(tries.length, rows.length, `${source}: ${steps(frames).join(" / ")}`);
      for (const tried of tries) {
        const index = frames.indexOf(tried);
        const before = frames[index - 1] as ReductionFrame;
        const [head, value, pattern] = tried.tried[0] as readonly [number, readonly number[], readonly number[]];
        const offset = tried.focus?.[0] ?? 0;
        // Trying changes no term: it lights the row and the key, and the key
        // it tries is the case's key, against the first row left.
        assert.equal(text(tried.frontier[offset + head] as Atom), text(before.frontier[offset + head] as Atom), source);
        assert.deepEqual([value, pattern], [[1], [2, 0, 0]], source);
        assert.deepEqual(tried.lit.map(([, path]) => path.join()).sort(), ["1", "2,0"], source);
        // The next step drops that row, and every row after it moves up one.
        const dropped = frames[index + 1] as ReductionFrame;
        const was = at(before.frontier[offset + head], [2]) as Expression;
        const now = at(dropped.frontier[offset + head], [2]) as Expression;
        assert.equal(now.items.length, was.items.length - 1, source);
        assert.equal(dropped.moves.length, now.items.length, `${source}: ${JSON.stringify(dropped.moves)}`);
      }
      const take = frames.findIndex((frame) => frame.kind === "reduce" && frame.lit.length > 0 && frame.tried.length === 0);
      assert.ok(take > 0, `${source}: the key is never taken: ${steps(frames).join(" / ")}`);
      const taking = frames[take] as ReductionFrame;
      const offset = taking.focus?.[0] ?? 0;
      const [head] = taking.lit[0] as readonly [number, readonly number[]];
      // The key moves into the pattern of the one row left, and the list of
      // rows keeps its identity as it closes up.
      assert.ok(taking.moves.some(([one, from, to]) => one === head && from.join() === "1" && to.join() === "1,0,0"), source);
      assert.equal(text(at(taking.frontier[offset + head], [1, 0, 0]) as Atom), text(at(frames[0]!.frontier[0], [1]) as Atom), source);
      assert.deepEqual(frames.slice(take + 1, take + 4).map((frame) => frame.kind), ["substitute", "bind", "reduce"], source);
      assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), answersOf(engine, source));
    }), { seed: 2810, numRuns: 30 });
  } finally { engine.dispose(); }
});

test("a let, whose value stands inside its own form, is drawn as before", async () => {
  const engine = await open();
  try {
    for (const query of ["(let $y 12 (+ $y $y))", "(let (pair $x $y) (pair 3 4) (+ $x $y))", "(chain 12 $y (+ $y $y))"]) {
      const frames = reduceWorkspace(engine, `!${query}`);
      assert.ok(frames.every((frame) => frame.lit.length === 0 && frame.tried.length === 0), `${query}: ${steps(frames).join(" / ")}`);
      assert.ok(frames.some((frame) => frame.kind === "substitute"), query);
    }
  } finally { engine.dispose(); }
});

test("a case takes the Empty row for a key with no result without taking the key into it", async () => {
  const engine = await open();
  try {
    const source = "(case (superpose ()) ((Empty none) ($x some)))";
    const frames = reduceWorkspace(engine, `!${source}`);
    assert.ok(frames.every((frame) => frame.lit.length === 0 && frame.tried.length === 0), steps(frames).join(" / "));
    assert.ok(frames.every((frame) => frame.moves.length === 0), steps(frames).join(" / "));
    assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), answersOf(engine, source));
  } finally { engine.dispose(); }
});

test("the graph lane keeps an argument's node as it moves into its parameter", async () => {
  // Carried by its key, the argument's own node travels into the parameter,
  // where a fresh node grown there said the value appeared from nowhere.
  const engine = await open();
  try {
    for (const source of ["!((|-> ($x) (+ $x 1)) 5)", "!(case (some 7) ((none 0) ((some $x) (+ $x 1))))"]) {
      const semantic = reduceWorkspace(engine, source);
      const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
      const take = semantic.findIndex((frame) => frame.kind === "reduce" && frame.lit.length > 0 && frame.tried.length === 0);
      assert.ok(take > 0, source);
      const taking = semantic[take] as ReductionFrame;
      const cell = cellsOf(taking)[(taking.focus?.[0] ?? 0) + (taking.lit[0] as readonly [number, readonly number[]])[0]] as string;
      for (const [, from, to] of taking.moves.filter(([, from]) => from.length === 1)) {
        const stood = run.frames[take - 1]!.nodes.find((node) => node.cell === cell && (node.at ?? []).join() === from.join());
        const stands = run.frames[take]!.nodes.find((node) => node.cell === cell && (node.at ?? []).join() === to.join());
        assert.ok(stood !== undefined && stands !== undefined, `${source}: no node at ${from} or ${to}`);
        assert.equal(stands.key, stood.key, `${source}: the value at ${from} did not carry its key to ${to}`);
      }
      // The step lights the form, not only the parameter it fills.
      assert.ok((run.frames[take]!.lit ?? []).length > 0, source);
    }
  } finally { engine.dispose(); }
});

/** The drawings of the step into frame `into`, first to last, the last one settled. */
function stepDrawings(run: Run, into: number): number[] {
  const start = 1 + run.paces.slice(0, into - 1).reduce((sum, pace) => sum + pace.drawings, 0);
  return Array.from({ length: (run.paces[into - 1] as { drawings: number }).drawings }, (_unused, at) => start + at);
}

/** A block drawing's highlighted blocks: each path the lane strokes with a binding's yellow. */
function yellowBlocks(svg: string): number {
  return [...svg.matchAll(/<path class="blk-block"[^>]* stroke="#f2cc60"/g)].length;
}

test("a tried key goes out to the pattern that refuses it and back, landing nowhere, in both lanes", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "!(case (some 7) ((none 0) ((some $x) (+ $x 1))))");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const tried = semantic.findIndex((frame) => frame.tried.length > 0);
    assert.ok(tried > 0);
    const drawings = stepDrawings(run, tried);
    const probes = drawings.map((drawing) => frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS).substitutions);
    const progress = probes.map((placements) => Math.max(0, ...placements.map((one) => one.progress)));
    // Out and back on one step: at the pattern midway, where it started at both ends.
    assert.ok(Math.max(...progress) > 0.9, `it never reached the pattern: ${progress.join(" ")}`);
    assert.ok((progress[0] as number) < 0.1 && (progress.at(-1) as number) < 0.1, `it did not come back: ${progress.join(" ")}`);
    // Nothing lands: no destination shaped, no border lit, the pattern never hidden.
    for (const placements of probes) {
      for (const one of placements) assert.ok(one.prepare === 0 && one.targetOpacity === 0, JSON.stringify(one));
    }
    // The pattern `none` heads its row, and the graph lane draws a head in its
    // expression's node, so the node the value turns at stands for the row.
    const cell = cellsOf(semantic[tried] as ReductionFrame)[0] as string;
    const at = (path: string) => run.frames[tried]!.nodes.find((node) => node.cell === cell && (node.at ?? []).join() === path);
    const pattern = at("2,0,0") ?? at("2,0");
    assert.ok(pattern !== undefined);
    const patternKey = pattern.key;
    for (const drawing of drawings) {
      const shown = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS).nodes.find((node) => node.key === patternKey);
      assert.ok(shown !== undefined && shown.opacity > 0.98, `drawing ${drawing}: the pattern ${patternKey} was hidden`);
    }
    // The block lane carries it as its own glyph and shapes nothing where it turns.
    const middle = blockAt(run, drawings[Math.floor(drawings.length / 2)] as number, DEFAULT_GRAPHER_SETTINGS);
    assert.ok(middle.includes('class="mg-sub-value"'), "the block lane carries no value");
    assert.ok(!middle.includes('class="mg-sub-target-outline"'), "the block lane shapes a destination the value never lands in");
  } finally { engine.dispose(); }
});

test("a step lights what it is about: the application a lambda takes its arguments into, the row and key a case tries", async () => {
  const engine = await open();
  try {
    for (const [source, wanted] of [
      ["!((|-> ($x) (+ $x 1)) 5)", (_at: readonly number[]) => true],
      ["!(case (some 7) ((none 0) ((some $x) (+ $x 1))))", (at: readonly number[]) => at.join().startsWith("1") || at.join().startsWith("2,0")],
    ] as const) {
      const semantic = reduceWorkspace(engine, source);
      const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
      const step = semantic.findIndex((frame) => frame.lit.length > 0);
      assert.ok(step > 0, source);
      const [first] = stepDrawings(run, step) as [number];
      const drawn = frameAt(run, first, DEFAULT_GRAPHER_SETTINGS);
      const before = run.frames[step - 1]!;
      const cell = cellsOf(semantic[step] as ReductionFrame)[0] as string;
      const lit = before.nodes.filter((node) => node.cell === cell && wanted(node.at ?? []));
      const shown = new Set((drawn.redex?.shapes ?? []).map((shape) => `${shape.x.toFixed(3)},${shape.y.toFixed(3)}`));
      for (const node of lit) {
        const at = drawn.nodes.find((one) => one.key === node.key);
        assert.ok(at !== undefined && shown.has(`${at.x.toFixed(3)},${at.y.toFixed(3)}`), `${source}: ${node.key} at ${node.at} is not lit`);
      }
      assert.equal(drawn.redex?.shapes.length, lit.length, `${source}: the glow lights more than the step is about`);
      assert.ok(yellowBlocks(blockAt(run, first, DEFAULT_GRAPHER_SETTINGS)) > 0, `${source}: the block lane lights nothing`);
    }
  } finally { engine.dispose(); }
});

test("a lambda a value is carried into from outside it lights while the value crosses, in both lanes", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "!(let $k 10 (let $f (|-> ($x) (+ $x $k)) ($f 5)))");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    let crossing = 0;
    let lambdas = 0;
    for (let drawing = 0; drawing < run.count; drawing += 1) {
      const drawn = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      if (drawn.captures.length === 0) continue;
      crossing += 1;
      // Every silhouette is a node of the lambda: its head, its parameters or its body.
      for (const shape of drawn.captures) {
        const node = drawn.nodes.find((one) => one.x === shape.x && one.y === shape.y);
        assert.ok(node !== undefined, `drawing ${drawing}: a capture lights no node`);
      }
      if (yellowBlocks(blockAt(run, drawing, DEFAULT_GRAPHER_SETTINGS)) > 0) lambdas += 1;
    }
    assert.ok(crossing > 0, "the value carried into the lambda lit nothing");
    assert.ok(lambdas > 0, "the block lane lit no lambda the value crossed into");
    // Taking its own argument in, a lambda captures nothing.
    const own = runOf(reduceWorkspace(engine, "!((|-> ($x) (+ $x 1)) 5)"), DEFAULT_GRAPHER_SETTINGS);
    for (let drawing = 0; drawing < own.count; drawing += 1) {
      assert.equal(frameAt(own, drawing, DEFAULT_GRAPHER_SETTINGS).captures.length, 0, `drawing ${drawing}`);
    }
  } finally { engine.dispose(); }
});
