/**
 * Purpose: verify event provenance reaches the existing drawing contract.
 * Owns resources: each case owns and disposes its native engine.
 * [source 2026-09-28T23:50:12+10:00: src/record-analysis.ts:analyseRecord]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, metta, type MeTTa } from "tsmetta";
import { Closures } from "../src/closures.js";
import { text } from "../src/engine.js";
import { analyseRecord } from "../src/record-analysis.js";
import { installRecorder, recordCall } from "../src/record-run.js";
import { reductionTrace } from "../src/reduction.js";

async function analyse(query: string, definitions = "", prepare?: (engine: MeTTa) => void) {
  const engine = await metta();
  try {
    prepare?.(engine);
    installRecorder(engine);
    engine.runStatus(definitions);
    const term = engine.parse(query);
    const run = recordCall(engine, term);
    const answers = run.result.filter(row => row.status !== "empty").map(row => row.answer);
    // The native engine is gone before analysis, so even a hidden analysis
    // query cannot pass this test by restoring what it changed afterwards.
    engine.dispose();
    const drawn = analyseRecord(term, answers, run.events, { maxSteps: 1000, showPruned: true, stepOver: [], closures: new Closures() });
    assert.deepEqual(drawn.missing, []);
    return { ...drawn, answers, events: run.events };
  } finally { engine.dispose(); }
}

test("the recorded walk can be built after the engine is disposed", async () => {
  const run = await analyse("(double (+ 1 2))", "(= (double $x) (* 2 $x))");
  assert.deepEqual(run.answers.map(text), ["6"]);
  assert.ok(run.frames.some(frame => frame.matches.length > 0));
  assert.ok(run.frames.some(frame => frame.frontier.some(atom => text(atom) === "(double 3)")));
  assert.deepEqual(run.frames.at(-1)!.frontier.map(text), ["6"]);
});

test("generated equation and local bindings name the holes actually drawn", async () => {
  await fc.assert(fc.asyncProperty(
    fc.array(fc.integer({ min: -5, max: 5 }), { minLength: 1, maxLength: 4 }), fc.boolean(),
    async (values, nested) => {
      const parameters = values.map((_, index) => `$value${index}`);
      const body = `(let $local ${parameters[0]} (tuple ${[...parameters, "$local", ...parameters].join(" ")}))`;
      const call = `(relay ${values.join(" ")})`;
      const run = await analyse(nested ? `(wrap ${call})` : call, `(= (relay ${parameters.join(" ")}) ${body})`);
      let equations = 0, locals = 0;
      for (const frame of run.frames) for (const group of [...frame.matches, ...frame.locals]) {
        if (group.bindings.length === 0) continue;
        if ("atom" in group) equations++; else locals++;
        const holes = new Set(group.holes.map(hole => hole.name));
        for (const binding of group.bindings) assert.ok(holes.has(binding.name), `${call}: ${binding.name} has no drawn hole`);
      }
      assert.ok(equations > 0 && locals > 0);
    },
  ), { seed: 290978, numRuns: 20 });
});

test("equal native alternatives remain distinct paths and are born before landing", async () => {
  for (const [query, definitions] of [["(superpose (1 1))", ""], ["(match &self (p $x) $x)", "(p 1) (p 1)"]] as const) {
    const run = await analyse(query, definitions);
    assert.equal(run.paths.length, 2);
    assert.deepEqual(run.answers.map(text), ["1", "1"]);
    const birth = run.frames.findIndex(frame => frame.born.length > 0);
    assert.ok(birth > 0);
    assert.equal(run.frames[birth]!.born.length, 2);
    if (definitions !== "") {
      const verdict = run.frames.findIndex(frame => frame.verdicts.length > 0);
      const copies = run.frames.findIndex(frame => frame.fetched.length > 0);
      assert.ok(verdict > 0 && verdict < birth && birth < copies);
      assert.deepEqual(run.frames[copies]!.fetched.map(copy => copy[3]), [0, 1]);
    }
  }
});

test("runtime alternatives split by native exit before any equal result lands", async () => {
  for (const values of [[], ["a"], ["a", "a"], ["a", "b", "b", "c", "b", "c", "c", "d"]]) {
    const term = `(superpose (${values.join(" ")}))`;
    const run = await analyse(`(let $values (${values.join(" ")}) (superpose $values))`);
    assert.deepEqual(run.answers.map(text), values);
    assert.equal(run.paths.length, values.length === 0 ? 1 : values.length);
    const births = run.frames.filter(frame => frame.born.length > 0);
    if (values.length < 2) assert.equal(births.length, 0);
    else {
      assert.equal(births.length, 1);
      assert.equal(births[0]!.born.length, values.length);
      assert.deepEqual(births[0]!.frontier.map(text), values.map(() => term));
      const heads = births[0]!.names;
      for (const frame of run.frames.slice(run.frames.indexOf(births[0]!))) assert.deepEqual(frame.names, heads);
    }
  }
});

test("stream collection births retain repeated native alternatives before landing", async () => {
  for (const [operation, left, right, values] of [
    ["union", "a b b c", "b c c d", ["a", "b", "b", "c", "b", "c", "c", "d"]],
    ["intersection", "a b c c", "b c c c d", ["b", "c", "c"]],
  ] as const) {
    const run = await analyse(`(collapse (${operation} (superpose (${left})) (superpose (${right}))))`);
    assert.deepEqual(run.answers.map(text), [`(${values.join(" ")})`]);
    const wait = run.frames.findLastIndex(frame => frame.kind === "join-wait");
    const born = run.frames.slice(0, wait).findLastIndex(frame => frame.born.length > 0);
    assert.ok(born > 0);
    assert.equal(run.frames[born]!.born.length, values.length);
    assert.deepEqual(run.frames[born]!.frontier.slice(1).map(text), values.map(() => `(superpose (${values.join(" ")}))`));
    const names = run.frames[born]!.names;
    for (const frame of run.frames.slice(born, wait + 1)) assert.deepEqual(frame.names, names);
    assert.deepEqual(run.frames[wait]!.frontier.slice(1).map(text), values);
  }
});

test("both answer histories share one allocation and one state box identity", async () => {
  const run = await analyse("(let $c (new-state 1) (superpose ((get-state $c) (+ 1 (get-state $c)))))");
  const writes = run.frames.flatMap(frame => frame.writes);
  assert.equal(writes.length, 1);
  assert.equal(writes[0]![2], "&state-#0");
  assert.deepEqual(run.answers.map(text), ["1", "2"]);
  for (const [index, frame] of run.frames.entries()) for (const [head, path] of frame.writes) {
    let value = run.frames[index - 1]!.frontier[head];
    for (const child of path) value = value instanceof Expression ? value.items[child] : undefined;
    assert.equal(text(value), "1");
  }
});

test("collected siblings are born where they appear and an empty bag has none", async () => {
  for (const dynamic of [false, true]) for (const values of [[], ["a"], ["a", "b", "b"]]) {
    const body = `(superpose (${values.join(" ")}))`;
    const run = await analyse(dynamic ? `(let $body (noeval ${body}) (collapse $body))` : `(collapse ${body})`);
    assert.deepEqual(run.answers.map(text), [`(${values.join(" ")})`]);
    const wait = run.frames.find(frame => frame.kind === "join-wait")!;
    assert.ok(wait);
    assert.deepEqual(wait.frontier.slice(1).map(text), values);
    assert.ok(run.frames.some(frame => frame.kind === "join-pass"));
    const births = run.frames.filter(frame => frame.born.length > 0);
    if (values.length < 2) assert.equal(births.length, 0);
    else {
      assert.equal(births.length, 1);
      assert.equal(births[0]!.born.length, values.length);
      assert.ok(run.frames.indexOf(births[0]!) < run.frames.indexOf(wait));
      assert.equal(new Set(wait.names).size, values.length + 1);
    }
  }
});

test("nested collections retain separate head names until their own join", async () => {
  for (const query of [
    "(collapse (superpose ((collapse (superpose (a b))) (collapse (superpose (c d))))))",
    "(collapse (pair (collapse (superpose (a b))) (collapse (superpose (c d)))))",
    "(let $body (noeval (superpose ((collapse (superpose (a b))) (collapse (superpose (c d)))))) (collapse $body))",
  ]) {
    const run = await analyse(query);
    for (const frame of run.frames) {
      if (frame.names !== null) assert.equal(new Set(frame.names).size, frame.names.length, `${query}: ${frame.kind} ${frame.names}`);
    }
  }
});

test("an output alias made before its producer enters keeps the parent's later goals", async () => {
  const run = await analyse("(let* (($value (+ 2 2)) ($checked (assertEqualMsg $value 4 \"four\"))) $value)");
  assert.deepEqual(run.answers.map(text), ["4"]);
  for (const event of run.events) if (event.kind === "returned" || event.kind === "linked") {
    assert.ok(Number.isInteger(event.call));
    if (event.call >= 0) assert.ok(run.events.some(one => one.kind === "call" && one.id === event.call));
  }
  assert.ok(run.events.some(event => event.kind === "linked"));
  assert.ok(run.frames.some(frame => frame.frontier.some(atom => text(atom).includes("assertEqualMsg"))));
});

test("a native collection without child evaluations forks equal items before they land", async () => {
  const prepare = (engine: MeTTa) => engine.registerProlog({
    source: "'native-bag'(Items,Out) :- findall(Item,lists:member(Item,Items),Out).",
  }, ["native-bag"]);
  for (const values of [[], ["a"], ["a", "a", "b"]]) {
    const run = await analyse(`(native-bag (${values.join(" ")}))`, "", prepare);
    assert.deepEqual(run.answers.map(text), [`(${values.join(" ")})`]);
    const wait = run.frames.find(frame => frame.kind === "join-wait");
    assert.ok(wait);
    assert.equal(wait.frontier.length, values.length + 1);
    assert.deepEqual(wait.frontier.slice(1).map(text), values);
    const births = run.frames.filter(frame => frame.born.length > 0);
    if (values.length < 2) assert.equal(births.length, 0);
    else {
      assert.equal(births.length, 1);
      assert.equal(births[0]!.born.length, values.length);
      assert.ok(run.frames.indexOf(births[0]!) < run.frames.indexOf(wait));
      assert.equal(new Set(births[0]!.born.map(({ head }) => text(births[0]!.frontier[head]))).size, 1);
    }
  }
});

test("an event display bound does not interrupt the native run or discard its effects", async () => {
  const engine = await metta();
  try {
    const run = reductionTrace(engine, engine.parse("(let $s (new-state 7) (add-atom &self (holder $s)))"), { maxEvents: 1 });
    assert.ok(run.events.length > 1);
    assert.equal(run.frames.length, 2);
    assert.equal(run.boundaryOnly, true);
    assert.equal(text(run.answers[0]!), "True");
    assert.equal(text(engine.runOne(engine.parse("(match &self (holder $s) (get-state $s))"))), "7");
  } finally { engine.dispose(); }
});
