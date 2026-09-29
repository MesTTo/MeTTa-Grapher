/**
 * Purpose: compare recorded execution with native execution and test event identity.
 * Owns resources: independent engines for the oracle and observed run, both disposed.
 * [source 2026-09-28T23:05:28+10:00: src/record-run.ts:recordSource]
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import { metta, type MeTTa, type StatusGroup } from "tsmetta";
import { text } from "../src/engine.js";
import { arrowChain, recordCall, recordSource, type RecordedCall, type RecordedExit, type RecordedObservation, type RecordedGathered } from "../src/record-run.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { readFixture } from "./fixture.js";

import { nativeContents, RECORD_REGRESSIONS as regressions } from "./record-cases.js";

const answers = (groups: readonly StatusGroup[]) => groups.map((group) => group.map((row) => [row.status, text(row.answer)]));

async function equivalent(source: string, prepare?: (engine: MeTTa) => void): Promise<void> {
  const native = await metta({ actor: "recorded-run-differential" });
  const observed = await metta({ actor: "recorded-run-differential" });
  try {
    prepare?.(native);
    prepare?.(observed);
    const plain = native.runStatus(source);
    const run = recordSource(observed, source);
    assert.deepEqual(answers(run.result), answers(plain), source);
    for (const form of run.events) if (form.kind === "form" && form.group !== null) {
      const formed = run.events.find(event => event.kind === "formed" && event.form === form.id);
      assert.ok(formed?.kind === "formed");
      assert.deepEqual(formed.answers, run.result[form.group]!.filter(row => row.status !== "empty").map(row => row.answer));
    }
    assert.deepEqual(nativeContents(observed), nativeContents(native), source);
    const ids = new Set(run.events.map((event) => event.id));
    assert.equal(ids.size, run.events.length);
    for (const event of run.events) {
      if ("previous" in event && event.previous >= 0) assert.ok(ids.has(event.previous), `missing predecessor ${event.previous}`);
      if ("parent" in event && event.parent >= 0) assert.ok(ids.has(event.parent), `missing parent ${event.parent}`);
    }
  } finally {
    observed.dispose();
    native.dispose();
  }
}

test("recording preserves ordered answers, every space digest and all state values", async (t) => {
  const directory = new URL("./fixtures/programs/", import.meta.url);
  const cases = [
    ...readFixture<{ id: string; source: string }[]>("catalog-cases.json"),
    ...CATALOG,
    ...readdirSync(directory).filter((file) => file.endsWith(".metta"))
      .map((file) => ({ id: file, source: readFileSync(new URL(file, directory), "utf8") })),
    ...regressions.map((source, index) => ({ id: `regression-${index}`, source })),
    ...readFixture<{ id: string; source: string }[]>("record-regressions.json"),
  ];
  for (const one of cases) await t.test(one.id, () => equivalent(one.source));
});

test("generated branches keep native state effects and duplicate answers", async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: -10, max: 10 }), fc.array(fc.integer({ min: -5, max: 5 }), { minLength: 0, maxLength: 5 }), fc.boolean(),
    async (initial, changes, dynamic) => {
      const branches = changes.map((n) => `(let $_ (change-state! $cell (+ ${n} (get-state $cell))) (get-state $cell))`);
      const body = `(superpose (${branches.join(" ")}))`;
      await equivalent(`!(let $cell (new-state ${initial}) ${dynamic ? `(let $body (noeval ${body}) (collapse $body))` : `(collapse ${body})`})`);
    },
  ), { seed: 2809, numRuns: 30 });
});

test("one allocation event is an ancestor of both branches", async () => {
  const engine = await metta();
  try {
    const run = recordSource(engine, regressions[1]!);
    const calls = run.events.filter((event): event is RecordedCall => event.kind === "call");
    const allocation = calls.filter((event) => text(event.term) === "(new-state 1)");
    assert.equal(allocation.length, 1);
    const exits = run.events.filter((event): event is RecordedExit => event.kind === "exit");
    const made = exits.find((event) => event.call === allocation[0]!.id)!;
    assert.equal(text(made.value), "&state-#0");
    const root = calls.find((event) => event.parent === -1)!;
    const results = exits.filter((event) => event.call === root.id);
    assert.equal(results.length, 2);
    const byId = new Map(run.events.map((event) => [event.id, event]));
    for (const result of results) {
      const chain = new Set<number>();
      let at = result.id;
      while (at >= 0) {
        chain.add(at);
        const event = byId.get(at)!;
        at = "previous" in event ? event.previous : -1;
      }
      assert.ok(chain.has(made.id));
    }
  } finally { engine.dispose(); }
});

test("equal match answers retain their native occurrence tokens", async () => {
  const engine = await metta();
  try {
    const run = recordSource(engine, regressions[6]!);
    const taken = run.events.filter((event): event is RecordedObservation => event.kind === "taken");
    assert.equal(taken.length, 2);
    assert.notEqual(text(taken[0]!.term), text(taken[1]!.term));
    assert.deepEqual(answers(run.result), [[["value", "1"], ["value", "1"]]]);
  } finally { engine.dispose(); }
});

test("a collected bag retains the successful history of every copied alternative", async () => {
  const engine = await metta();
  try {
    const run = recordSource(engine, "!(collapse (superpose (1 1)))");
    const collected = run.events.filter((event): event is RecordedGathered => event.kind === "gathered");
    assert.equal(collected.length, 1);
    assert.equal(collected[0]!.yields.length, 2);
    assert.notEqual(...collected[0]!.yields as [number, number]);
    for (const id of collected[0]!.yields) {
      const yielded = run.events.find((event) => event.id === id)!;
      assert.equal(yielded.kind, "yielded");
      assert.ok("previous" in yielded && yielded.previous >= 0);
    }
  } finally { engine.dispose(); }
});

test("native helper collections preserve module scope, cuts, empty and duplicate yields", async () => {
  const prepare = (engine: MeTTa): void => {
    engine.registerProlog({ source: `
'record-bag'(all,Items,Out) :- findall(X,lists:member(X,Items),Out).
'record-bag'(cut,Items,Out) :- findall(X,(lists:member(X,Items),!),Out), !.
'record-bag'(failed,Items,Out) :- findall(X,(lists:member(X,Items),fail),Out).
'record-bag'(tuple,Items,Out) :- (findall([X,X],lists:member(X,Items),Bag) -> Out=Bag ; Out=[]).
'record-bag'(identity,Items,Items).
` }, ["record-bag"]);
  };
  for (const [mode, values] of [["all", ["a", "b", "b"]], ["cut", ["a"]], ["failed", []], ["tuple", ["(a a)", "(b b)", "(b b)"]], ["identity", null]] as const) {
    const source = `!(record-bag ${mode} (a b b))`;
    await equivalent(source, prepare);
    const engine = await metta();
    try {
      prepare(engine);
      const run = recordSource(engine, source);
      const bags = run.events.filter((event): event is RecordedGathered => event.kind === "gathered");
      assert.equal(bags.length, values === null ? 0 : 1, mode);
      if (values !== null) {
        const ids = bags[0]!.yields;
        assert.equal(new Set(ids).size, values.length);
        assert.deepEqual(ids.map(id => {
          const event = run.events.find(event => event.id === id);
          assert.ok(event?.kind === "yielded");
          return text(event.term);
        }), values);
      }
    } finally { engine.dispose(); }
  }
});

test("a rolled-back transaction keeps its observations and rolls back only its program writes", async () => {
  const source = "!(transaction (progn (add-atom &self (scratch 1)) (empty)))";
  await equivalent(source);
  const engine = await metta();
  try {
    const run = recordSource(engine, source);
    assert.ok(run.events.some((event) => event.kind === "added" && text(event.term).includes("(scratch 1)")));
    const lifetime = run.events.filter((event): event is RecordedObservation =>
      (event.kind === "added" || event.kind === "removed") && text(event.term).includes("(scratch 1)"));
    assert.deepEqual(lifetime.map(event => event.kind), ["added", "removed"]);
    assert.equal(text(lifetime[0]!.term), text(lifetime[1]!.term), "rollback names the same occurrence");
    const ids = new Set(run.events.map((event) => event.id));
    for (let id = 0; id < run.events.length; id++) assert.ok(ids.has(id));
  } finally { engine.dispose(); }
});

test("bulk clear records the removal of every distinct stored occurrence", async () => {
  const source = "!(add-atom &bag (kept 1)) !(add-atom &bag (kept 1)) !(add-atom &bag (kept 2)) !(record-clear &bag)";
  const prepare = (engine: MeTTa): void => {
    engine.registerProlog({ source: "'record-clear'(Space,true) :- spaces:metta_host_clear_space(Space)." }, ["record-clear"]);
  };
  await equivalent(source, prepare);
  const engine = await metta();
  try {
    prepare(engine);
    const run = recordSource(engine, source);
    assert.equal(engine.space("&bag").size, 0);
    const lifetimes = new Map<string, string[]>();
    for (const event of run.events) {
      if ((event.kind !== "added" && event.kind !== "removed") || !text(event.term).includes("(kept ")) continue;
      const key = text(event.term);
      lifetimes.set(key, [...(lifetimes.get(key) ?? []), event.kind]);
    }
    assert.equal(lifetimes.size, 3);
    for (const lifetime of lifetimes.values()) assert.deepEqual(lifetime, ["added", "removed"]);
  } finally { engine.dispose(); }
});

test("failed invocations are recorded and the next run starts a new history", async () => {
  const engine = await metta();
  try {
    const failed = recordSource(engine, regressions[8]!);
    assert.ok(failed.events.some((event) => event.kind === "failed"));
    const run = recordCall(engine, engine.parse("(+ 1 2)"));
    const root = run.events.find((event) => event.kind === "call") as RecordedCall;
    assert.equal(root.parent, -1);
    assert.equal(root.previous, -1);
    assert.equal(text(run.result[0]!.answer), "3");
  } finally { engine.dispose(); }
});

test("garbage collection retains every failed invocation through native backtracking", async () => {
  const prepare = (engine: MeTTa): void => {
    engine.registerProlog({ source: "'record-gc'(true) :- garbage_collect." }, ["record-gc"]);
  };
  const definition = "(= (descend $n) (if (== $n 0) (progn (record-gc) (empty)) (descend (- $n 1))))";
  const queries = [
    "!(descend 50)",
    "!(collapse (superpose ((descend 30) 1 (descend 40) 1)))",
    "!(if (== 1 1) (descend 25) 2)",
  ];
  const engine = await metta();
  try {
    prepare(engine);
    recordSource(engine, definition);
    for (const source of queries) {
      await equivalent(`${definition} ${source}`, prepare);
      const run = recordSource(engine, source);
      const ended = new Set(run.events.flatMap(event =>
        event.kind === "exit" || event.kind === "failed" || event.kind === "exhausted" ? [event.call] : []));
      for (const event of run.events) if (event.kind === "call") {
        assert.ok(ended.has(event.id), `call ${event.id}: ${text(event.term)} has no native outcome`);
      }
      const descents = run.events.filter(event => event.kind === "call" && text(event.term).startsWith("(descend "));
      const failed = new Set(run.events.flatMap(event => event.kind === "failed" ? [event.call] : []));
      assert.ok(descents.length > 20);
      for (const call of descents) assert.ok(failed.has(call.id), `descend call ${call.id} lost its failure`);
    }
  } finally { engine.dispose(); }
});

test("annotated arrows use the engine's own arrow reader", async () => {
  const engine = await metta();
  try {
    for (const arrow of ["->", "-[det]->", "-[det,writesState]->", "-[$e]->"]) {
      assert.deepEqual(arrowChain(engine, engine.parse(`(${arrow} Atom Number)`))?.map(text), ["Atom", "Number"]);
    }
    assert.equal(arrowChain(engine, engine.parse("(List Number)")), null);
  } finally { engine.dispose(); }
});

test("the compiler records distinct occurrences of a variable pattern and body", async () => {
  const engine = await metta();
  try {
    const before = engine.engine.once("current_prolog_flag(last_call_optimisation,Flag)").Flag;
    for (const value of ["7", "same", "(long-value alpha beta)", "(pair (same same) (same same))"]) {
      const query = engine.parse(`(let $x ${value} $x)`);
      const run = recordCall(engine, query);
      const root = run.events.find((event): event is RecordedCall => event.kind === "call" && event.parent === -1)!;
      const variables = run.events.filter((event): event is RecordedCall =>
        event.kind === "call" && event.parent === root.id && text(event.template) === "$x");
      assert.deepEqual(variables.map(event => event.source), [
        { parent: root.site, path: [1] }, { parent: root.site, path: [3] },
      ], value);
      assert.deepEqual(variables.map(event => event.tail), [false, true]);
      assert.equal(engine.engine.once("current_prolog_flag(last_call_optimisation,Flag)").Flag, before);
      await equivalent(`!${text(query)}`);
    }
  } finally { engine.dispose(); }
});

test("compiler frame retention restores the native optimisation flag before evaluation", async () => {
  for (const flag of ["true", "false"]) {
    const source = "!(let $flag (record-compiler-flag) $flag)";
    const prepare = (engine: MeTTa): void => {
      engine.engine.once(`set_prolog_flag(last_call_optimisation,${flag})`);
      engine.registerProlog({ source: "'record-compiler-flag'(Flag) :- current_prolog_flag(last_call_optimisation,Flag)." }, ["record-compiler-flag"]);
    };
    await equivalent(source, prepare);
    const engine = await metta();
    try {
      prepare(engine);
      const run = recordSource(engine, source);
      assert.equal(text(run.result[0]![0]!.answer), flag === "true" ? "True" : "False");
      assert.equal(String(engine.engine.once("current_prolog_flag(last_call_optimisation,Flag)").Flag), flag);
    } finally { engine.dispose(); }
  }
});
