/**
 * Purpose: hold the complete drawing pipeline to native answers and effects,
 * and hold each service program's drawings and rooms independent of its history.
 * Owns resources: every native engine is disposed on success and failure
 * [source 2026-09-29T08:04:09+10:00: test/record-program.test.ts finally clauses].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { G, metta } from "tsmetta";
import { registerProvider } from "tsmetta/provider";
import { open, text } from "../src/engine.js";
import { analyseProgram, programReduction } from "../src/program.js";
import { recordProgram } from "../src/record-program.js";
import { installRecorder } from "../src/record-run.js";
import { programTops } from "../src/serialize.js";
import { cellsOf, isStateCell, stateCell, storedCell } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { engineService } from "../src/workspace/service.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, boxesOf, restoreRun, runOf } from "../src/workspace/run.js";
import { readFixture } from "./fixture.js";
import { BACKWARD_CHAINER_EASY, nativeContents, RECORD_REGRESSIONS } from "./record-cases.js";

const regressions = [
  ...RECORD_REGRESSIONS.map((source, index) => ({ id: `fidelity-${index}`, source })),
  ...readFixture<{ id: string; source: string }[]>("record-regressions.json"),
  ...CATALOG.filter(example => ["stdlib-reference-rows", "stdlib-annotated-answers"].includes(example.id)),
];

test("quoted child-space names keep their stored origins after engine disposal in both lanes", async () => {
  const engine = await open();
  const values = ["&child", "&child-prefix", 'a "&child"; \\ &child'];
  const record = (() => {
    try {
      engine.run('!(bind! &child (new-space))');
      const child = engine.space("&child");
      for (const value of values) engine.run(`!(add-atom &child (value ${text(G(value))}))`);
      const source = "!(match &self (value $v) $v)";
      return recordProgram(engine, child, source, programTops(engine, source));
    } finally { engine.dispose(); }
  })();
  const drawn = analyseProgram(record);
  assert.deepEqual(drawn.refusals, []);
  assert.deepEqual(drawn.answers.map(text), values.map(value => text(G(value))));
  const copies = drawn.frames.flatMap(frame => frame.fetched.map(([, ref]) => ({ frame, ref })));
  assert.equal(copies.length, values.length);
  for (const { frame, ref } of copies) assert.notEqual(storedCell(frame, ref), null, JSON.stringify(ref));
  for (const frame of drawn.frames) for (const verdict of frame.verdicts) {
    assert.notEqual(storedCell(frame, verdict.atom), null, JSON.stringify(verdict.atom));
  }
  const run = runOf(drawn.frames, settings);
  assert.equal(run.frames.length, drawn.frames.length);
  assert.equal(blocksOf(run, settings).primitives.length, drawn.frames.length);
});

test("a whole program can be analysed repeatedly after engine disposal, with effects retained at every drawing bound", async () => {
  const engine = await open();
  const source = "!(bind! &cell (new-state 1))\n!(change-state! &cell 7)\n!(get-state &cell)\n(kept after-the-last-query)";
  const recorded = (() => {
    try { return recordProgram(engine, engine.self, source, programTops(engine, source)); }
    finally { engine.dispose(); }
  })();
  const complete = analyseProgram(recorded);
  assert.deepEqual(analyseProgram(recorded), complete);
  for (const options of [{}, { maxEvents: 1 }, { maxSteps: 1 }]) {
    const run = analyseProgram(recorded, options);
    assert.deepEqual(run.answers.map(text), ["True", "True", "7"]);
    const last = run.frames.at(-1)!;
    const state = cellsOf(last).findIndex(isStateCell);
    assert.equal(text(last.frontier[state]), "7");
    assert.ok(last.spaces.some(([, name]) => name === "&cell"));
    assert.notEqual(storedCell(last, { space: "&self", text: "(kept after-the-last-query)", after: 0 }), null);
    blocksOf(runOf(run.frames, settings), settings);
  }
});

// A garbage collection may come whenever the recorder sweeps the calls
// backtracking unwound, and must leave the program as the engine runs it.
// While that sweep ran as an undo/1 goal, one coming there crashed the engine
// on this program, a user's, and read a depth unbound on the rest of it.
test("a garbage collection at every sweep of unwound calls leaves each form's answers as the engine gives them", async () => {
  const plain = await open();
  let expected: string[][];
  try {
    expected = plain.runStatus(BACKWARD_CHAINER_EASY, plain.self).map((group) => group.filter((row) => row.status !== "empty").map((row) => text(row.answer)));
  } finally { plain.dispose(); }
  const engine = await open();
  try {
    installRecorder(engine);
    engine.engine.once(String.raw`\+ \+ wrap_predicate(grapher_record:unwound(Run), collection_test, Sweep, (garbage_collect, call(Sweep)))`);
    const recorded = recordProgram(engine, engine.self, BACKWARD_CHAINER_EASY, programTops(engine, BACKWARD_CHAINER_EASY),
      () => ({ maxSteps: 1000, showPruned: false, maxEvents: 10_000 }));
    assert.equal(recorded.failure, null);
    assert.deepEqual(recorded.forms.filter((form) => form.entry.group !== null).map((form) => form.answers.map(text)), expected);
  } finally { engine.dispose(); }
});

test("a foreign provider is pulled once and equal matches fork before either template lands", async () => {
  const engine = await open();
  let pulls = 0, visits = 0;
  try {
    const rows = ["(p 1 1)", "(p 1 2)", "(p 1 1)"].map(source => engine.parse(source));
    registerProvider(engine.engine, "&foreign", {
      *match() { pulls++; for (const row of rows) { visits++; yield row; } },
    });
    const source = "!(match &foreign (p $x $x) $x)";
    const record = recordProgram(engine, engine.self, source, programTops(engine, source));
    assert.equal(pulls, 1);
    assert.equal(visits, 3);
    engine.dispose();
    const run = analyseProgram(record);
    assert.deepEqual(run.answers.map(text), ["1", "1"]);
    assert.deepEqual(run.refusals, []);
    const birth = run.frames.find(frame => frame.born.length > 0)!;
    assert.equal(birth.born.length, 2);
    assert.deepEqual(birth.frontier.map(text), ["(match &foreign (p $x $x) $x)", "(match &foreign (p $x $x) $x)"]);
    blocksOf(runOf(run.frames, settings), settings);
  } finally { engine.dispose(); }
});

test("every fidelity regression draws both lanes without diagnostics and keeps the plain run's answers and effects", async t => {
  for (const { id, source } of regressions) await t.test(id, async () => {
    const native = await metta({ actor: "recorded-program-differential" });
    const recorded = await metta({ actor: "recorded-program-differential" });
    try {
      const answers = native.runStatus(source).flatMap(group => group.filter(row => row.status !== "empty").map(row => text(row.answer)));
      const drawn = programReduction(recorded, recorded.self, source);
      assert.deepEqual(drawn.refusals, [], source);
      assert.deepEqual(drawn.answers.map(text), answers, source);
      assert.deepEqual(nativeContents(recorded), nativeContents(native), source);
      for (const frame of drawn.frames) for (const atom of [
        ...frame.frontier, ...frame.collected.map(one => one.atom),
      ]) assert.doesNotMatch(text(atom), /lambda_[0-9a-f]{16}/, `${id}: ${text(atom)}`);
      const run = runOf(drawn.frames, settings);
      assert.equal(run.frames.length, drawn.frames.length);
      const blocks = blocksOf(run, settings);
      assert.equal(blocks.primitives.length, drawn.frames.length);
      const handles = native.engine.once("findall(Cell, metta_engine:metta_state_value(Cell,_), Cells)").Cells as string[];
      const expectedCells = handles.map(stateCell).sort();
      for (const frame of drawn.frames) {
        const cells = cellsOf(frame).filter(isStateCell);
        assert.equal(new Set(cells).size, cells.length, `${id}: a state was drawn twice`);
        assert.ok(cells.every(cell => expectedCells.includes(cell)), `${id}: a drawn state has no native allocation`);
      }
      assert.deepEqual(cellsOf(drawn.frames.at(-1)!).filter(isStateCell).sort(), expectedCells, id);
      const expectedBoxes = handles.map(handle => `state:${handle}`).sort();
      for (const regions of [run.frames.at(-1)!.regions ?? [], blocks.regions.at(-1)!]) {
        assert.deepEqual(regions.filter(region => region.key.startsWith("state:")).map(region => region.key).sort(), expectedBoxes, id);
      }
      // Analysis and layout cannot have changed the program's native state.
      assert.deepEqual(nativeContents(recorded), nativeContents(native), source);
    } finally { recorded.dispose(); native.dispose(); }
  });
});

test("one service draws the same program and reserves the same rooms in varied orders", async () => {
  const sources = [
    RECORD_REGRESSIONS[0]!, RECORD_REGRESSIONS[1]!, RECORD_REGRESSIONS[15]!,
    '!(register-token! "^recorded-word$" literal)\n!(bind! &history (new-space))\n!(add-atom &history (kept 1))',
    "!(+ 1 2)",
    CATALOG.find(example => example.id === "two-spaces")!.source,
    RECORD_REGRESSIONS[19]!,
  ];
  const engine = await open();
  try {
    const service = engineService(engine);
    const draw = async (source: string) => {
      const result = await service.reduce(source);
      assert.deepEqual(result.diagnostics, []);
      return { semantic: result.layout.semantic, boxes: boxesOf(restoreRun(result.layout), settings) };
    };
    const alone = [];
    for (const source of sources) alone.push(await draw(source));
    for (const order of [[6, 5, 4, 3, 2, 1, 0], [2, 0, 6, 5, 3, 1, 2, 4, 0, 5, 6]]) {
      for (const index of order) assert.deepEqual(await draw(sources[index]!), alone[index], `program ${index}, order ${order}`);
    }
  } finally { engine.dispose(); }
});
