/**
 * Purpose: verify the drawings preserve the native order of observable effects.
 * Owns resources: each test disposes its engine even when an assertion fails.
 * [measured 2026-09-29T02:25:44+10:00: ai-tmp/ai-effect-branches-22.jsonl
 * combines the writes of 1 and 2, omitting the intermediate cell value 1]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { metta } from "tsmetta";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { cellsOf, isStateCell, storedCell } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { nativeContents } from "./record-cases.js";

test("referenced stores stay visible and equal facts in local and parent spaces keep distinct origins", async t => {
  for (const inherited of [false, true]) for (const preloaded of [false, true]) {
    await t.test(`${inherited ? "parent" : "implementation"} store, ${preloaded ? "initial" : "recorded"} insertion`, async () => {
      const space = inherited ? "&child" : "&self";
      const setup = inherited
        ? "!(bind! &root &self)\n!(new-space &child (inherits &self))\n!(add-atom &self (unrelated 9))"
        : "!(add-atom &metta (unrelated 9))";
      const insertions = inherited
        ? "!(add-atom &root (row 1))\n!(add-atom &child (row 1))"
        : "!(add-atom &metta (row 1))\n!(add-atom &metta (row 1))";
      const query = `!(match ${inherited ? "&self" : "&metta"} (row $n) $n)`;
      const source = preloaded ? query : `${insertions}\n${query}`;
      const native = await metta({ actor: "recorded-owner-visibility" });
      const observed = await metta({ actor: "recorded-owner-visibility" });
      try {
        for (const engine of [native, observed]) {
          engine.run(setup);
          if (preloaded) engine.run(insertions);
        }
        const answers = native.runStatus(source, native.space(space))
          .flatMap(group => group.filter(row => row.status !== "empty").map(row => text(row.answer)));
        const run = programReduction(observed, observed.space(space), source);
        assert.deepEqual(run.answers.map(text), answers);
        assert.deepEqual(run.refusals, []);
        assert.deepEqual(nativeContents(observed), nativeContents(native));
        const origins = new Map<string, string>();
        for (const frame of run.frames) {
          assert.ok(!frame.frontier.some(atom => text(atom) === "(unrelated 9)"));
          for (const [, ref] of frame.fetched) {
            const cell = storedCell(frame, ref);
            assert.notEqual(cell, null, JSON.stringify(ref));
            origins.set(cell!, ref.space);
          }
        }
        assert.equal(origins.size, 2, "two native stored occurrences need two origin cells, even when both contain (row 1)");
        assert.deepEqual([...origins.values()].sort(), inherited ? ["&child", "&self"] : ["&metta", "&metta"]);
        blocksOf(runOf(run.frames, DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
      } finally { observed.dispose(); native.dispose(); }
    });
  }
});

test("inherited matches retain every native occurrence and draw each copy from its owning store", async () => {
  await fc.assert(fc.asyncProperty(
    fc.array(fc.array(fc.integer({ min: 0, max: 2 }), { maxLength: 3 }), { minLength: 1, maxLength: 4 }),
    async rows => {
      const source = rows.flatMap((values, index) => [
        `!(new-space &layer${index} (inherits ${index === 0 ? "&self" : `&layer${index - 1}`}))`,
        ...values.map(value => `!(add-atom &layer${index} (row ${value}))`),
      ]).concat(`!(match &layer${rows.length - 1} (row $n) $n)`).join("\n");
      const native = await metta({ actor: "inherited-recording" });
      const observed = await metta({ actor: "inherited-recording" });
      try {
        const answers = native.runStatus(source).flatMap(group => group.filter(row => row.status !== "empty").map(row => text(row.answer)));
        const run = programReduction(observed, observed.self, source);
        assert.deepEqual(run.answers.map(text), answers, source);
        assert.deepEqual(run.refusals, []);
        assert.deepEqual(nativeContents(observed), nativeContents(native));
        const fetched = run.frames.flatMap(frame => frame.fetched.map(([, ref]) => {
          assert.notEqual(storedCell(frame, ref), null, `${ref.space}: ${ref.text}`);
          return ref;
        }));
        assert.equal(fetched.length, rows.flat().length);
        for (const [index, values] of rows.entries()) {
          assert.equal(fetched.filter(ref => ref.space === `&layer${index}`).length, values.length);
        }
        blocksOf(runOf(run.frames, DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
      } finally { observed.dispose(); native.dispose(); }
    },
  ), { seed: 290932, numRuns: 20, examples: [
    [[[1, 1], [1]]], [[[0], [0], [0], [0]]], [[Array<number>(35).fill(0)]],
  ], verbose: 1 });
});

test("alternatives share one state and display each write in its native order", async () => {
  const engine = await open();
  try {
    fc.assert(fc.property(
      fc.integer({ min: -10, max: 10 }),
      fc.array(fc.integer({ min: -10, max: 10 }), { minLength: 2, maxLength: 6 }),
      (initial, changes) => {
        const source = `!(let $s (new-state ${initial}) (superpose (${changes.map(value => `(change-state! $s ${value})`).join(" ")})))`;
        const run = programReduction(engine, engine.self, source);
        assert.deepEqual(run.refusals, []);
        const values: string[] = [];
        for (const frame of run.frames) {
          if (frame.writes.length === 0) continue;
          const cells = cellsOf(frame).flatMap((cell, index) => isStateCell(cell) ? [frame.frontier[index]!] : []);
          assert.equal(cells.length, 1, source);
          assert.equal(frame.writes.length, 1, "each recorded write has its own visible step");
          values.push(text(cells[0]!));
        }
        assert.deepEqual(values, [initial, ...changes].map(String), source);
        assert.equal(run.answers.length, changes.length);
        const births = run.frames.filter(frame => frame.born.length > 0);
        assert.equal(births.length, 1);
        assert.equal(births[0]!.born.length, changes.length);
      },
    ), { seed: 2909, numRuns: 30 });
  } finally { engine.dispose(); }
});

test("an atom stored, matched and removed in one query has its actual visible lifetime", async () => {
  const engine = await open();
  try {
    const run = programReduction(engine, engine.self,
      "!(progn (add-atom &self (kept 1)) (match &self (kept $x) $x) (remove-atom &self (kept 1)))");
    assert.deepEqual(run.refusals, []);
    const stored = run.frames.map(frame => storedCell(frame, { space: "&self", text: "(kept 1)", after: 0 }));
    assert.equal(stored[0], null);
    assert.ok(stored.some(cell => cell !== null));
    assert.equal(stored.at(-1), null);
    const fetched = run.frames.filter(frame => frame.fetched.length > 0);
    assert.ok(fetched.length > 0);
    for (const frame of fetched) for (const [, ref] of frame.fetched) assert.notEqual(storedCell(frame, ref), null);
    const graph = runOf(run.frames, DEFAULT_GRAPHER_SETTINGS);
    assert.equal(blocksOf(graph, DEFAULT_GRAPHER_SETTINGS).primitives.length, graph.frames.length);
    assert.equal(engine.self.size, 0);
  } finally { engine.dispose(); }
});

test("failed alternatives retain their actual state writes before a sibling reads them", async () => {
  const engine = await open();
  try {
    const run = programReduction(engine, engine.self,
      "!(let $s (new-state 0) (superpose ((progn (change-state! $s 1) (empty)) (get-state $s))))");
    assert.deepEqual(run.refusals, []);
    assert.deepEqual(run.answers.map(text), ["1"]);
    const writes = run.frames.filter(frame => frame.writes.length > 0).map(frame => {
      const index = cellsOf(frame).findIndex(isStateCell);
      assert.ok(index >= 0);
      return text(frame.frontier[index]);
    });
    assert.deepEqual(writes, ["0", "1"]);
    for (const frame of run.frames) for (const [, ref] of frame.fetched) {
      const cell = storedCell(frame, ref);
      assert.notEqual(cell, null, "the read must copy the value actually displayed in its state");
    }
    blocksOf(runOf(run.frames, DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
  } finally { engine.dispose(); }
});

test("a rolled-back insertion is visible while its failed transaction is running", async () => {
  const engine = await open();
  try {
    const run = programReduction(engine, engine.self,
      "!(transaction (progn (add-atom &self (scratch 1)) (empty)))");
    assert.deepEqual(run.refusals, []);
    assert.deepEqual(run.answers, []);
    assert.ok(run.frames.some(frame => storedCell(frame, { space: "&self", text: "(scratch 1)", after: 0 }) !== null));
    assert.equal(storedCell(run.frames.at(-1)!, { space: "&self", text: "(scratch 1)", after: 0 }), null);
    assert.equal(engine.self.size, 0);
    blocksOf(runOf(run.frames, DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
  } finally { engine.dispose(); }
});
