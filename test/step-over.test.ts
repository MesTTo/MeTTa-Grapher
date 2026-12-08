/**
 * Purpose: hold a drawing to the calls a reader asked to step over, and to the
 *   run they are drawn from, which is the same run either way.
 * Assumes: `(setting evaluation step-over)` is the list of heads a program
 *   names, read where the call begins [source 2026-10-06T12:00:00+11:00:
 *   src/settings.ts `readHeads`, src/workspace/reduce.ts `recordDocument`].
 * Guarantees: a stepped-over call still draws the equation it fired and what
 *   that equation bound, and its answer replaces the call in ONE step, with no
 *   frame of its body drawn and no call inside it drawn beside it; the answers,
 *   the effects and the final state are the ones the plain run reached; a call
 *   whose subtree wrote something is drawn in full however it is named; and a
 *   head no call of which exists changes nothing.
 * [tested 2026-10-06T12:00:00+11:00: the programs below, measured on
 *   ai-tmp/stepover/dump.mjs and ai-tmp/stepover/cases.mjs]
 * Owns resources: one engine per program, disposed in the test that opened it.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { open, text } from "../src/engine.js";
import type { TraceNode } from "../src/graph.js";
import { cellsOf } from "../src/regions.js";
import { steppedOver } from "../src/workspace/edit.js";
import { analyseProgram, programReduction, type ProgramOptions } from "../src/program.js";
import { recordProgram } from "../src/record-program.js";
import { validateReductionOptions } from "../src/reduce-walk.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, grapherSettings, settingsFromSpace } from "../src/settings.js";
import { reduceProgram } from "../src/workspace/reduce.js";
import { parseProgramTops } from "../src/serialize.js";

/** A program's frames and answers as the workspace draws it, under `options`. */
async function drawn(source: string, options: ProgramOptions = {}): Promise<{
  readonly frames: readonly ReductionFrame[];
  readonly answers: readonly string[];
}> {
  const engine = await open();
  try {
    const run = analyseProgram(recordProgram(engine, engine.self, source, parseProgramTops(engine, source)), options);
    return { frames: run.frames, answers: run.answers.map(text) };
  } finally {
    engine.dispose();
  }
}

/** Every term each settled frame draws, without the equations drawn beside them. */
function calls(frames: readonly ReductionFrame[]): string[] {
  return frames.flatMap(frame => frame.frontier.slice(0, frame.frontier.length - frame.matches.length).map(text));
}

/** The call each settled frame is reducing: its last term, the program's own definitions standing before it. */
function active(frames: readonly ReductionFrame[]): (string | undefined)[] {
  return frames.map(frame => frame.frontier.slice(0, frame.frontier.length - frame.matches.length).map(text).at(-1));
}

/** The one frame that reduces `before` and the step it takes to `after`, with its label and where it happened. */
function stepOf(frames: readonly ReductionFrame[], before: string, after: string) {
  const terms = active(frames);
  const at = terms.findIndex((one, index) => one === before && terms[index + 1] === after);
  assert.ok(at >= 0, `no step from ${before} to ${after} in\n${terms.join("\n")}`);
  return { before: frames[at]!, after: frames[at + 1]! };
}

const FOO_AND_BAR = `(= (foo $x) (+ $x 1))
(= (bar $x) (* (foo $x) 2))
`;

const FOO_RECURSIVE = `(= (foo $n) (if (== $n 0) 0 (+ $n (foo (- $n 1)))))
`;

describe("a head a program steps over", () => {
  test("answers in one step, after the equation it fired has shown what it bound", async () => {
    const plain = await drawn(`${FOO_AND_BAR}!(bar 42)`);
    const over = await drawn(`${FOO_AND_BAR}!(bar 42)`, { stepOver: ["foo"] });

    // The same run, drawn shorter: not one answer changed.
    assert.deepEqual(over.answers, plain.answers);
    assert.deepEqual(over.answers, ["86"]);
    assert.ok(!calls(over.frames).some(one => one.includes("(+ 42 1)")),
      `a frame of the stepped-over body is still drawn:\n${calls(over.frames).join("\n")}`);
    assert.ok(calls(plain.frames).some(one => one.includes("(+ 42 1)")));

    // The equation still matches and binds, and the answer lands in the one
    // step that follows: what stood at [1] of the caller became the 43.
    const step = stepOf(over.frames, "(* (foo 42) 2)", "(* 43 2)");
    assert.equal(step.after.kind, "rule");
    assert.match(step.after.label, /to its answer$/);
    assert.deepEqual(step.after.redexes, [[0, [1], null]]);

    // The equation is drawn beside the call, with what it bound, and nowhere is
    // drawn for that value to land, since the body it would land in is not.
    const matches = over.frames.flatMap(frame => frame.matches);
    assert.ok(matches.some(match => text(match.atom) === "(= (foo 42) (+ 42 1))"));
    const bound = matches.find(match => text(match.atom) === "(= (foo $_0) (+ $_0 1))" && match.bindings.length > 0);
    assert.deepEqual(bound?.bindings.map(binding => [binding.name, text(binding.value)]), [["_0", "42"]]);
    assert.deepEqual(bound?.carried, []);
    assert.ok((bound?.holes.length ?? 0) > 0);
  });

  test("is taken out of a recursion whole, and the run still answers what it answered", async () => {
    const factorial = `(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n`;
    const plain = await drawn(`${factorial}!(fact 3)`);
    const over = await drawn(`${factorial}!(fact 3)`, { stepOver: ["fact"] });
    assert.deepEqual(over.answers, plain.answers);
    assert.deepEqual(over.answers, ["6"]);
    assert.ok(over.frames.length < plain.frames.length / 4, `${over.frames.length} frames against ${plain.frames.length}`);
    // The program's only call, so the step that answers it is the run's last.
    const step = stepOf(over.frames, "(fact 3)", "6");
    assert.equal(step.after.kind, "answer");
    assert.ok(!calls(over.frames).some(one => one.includes("(- 3 1)")));
    assert.ok(over.frames.flatMap(frame => frame.matches).some(match => text(match.atom).startsWith("(= (fact 3) (if (> 3 0)")));
  });

  test("folds a recursion inside a call that is stepped into, whole", async () => {
    // Both depths in one program: `bar` is stepped into, so its equation firing
    // and its body are drawn, and `foo` is stepped over, so its four levels,
    // its guard and its arithmetic are the one step that answers `(foo 3)`.
    const recursive = `(= (foo $n) (if (== $n 0) 0 (+ $n (foo (- $n 1)))))\n(= (bar $x) (* (foo $x) 2))\n`;
    const over = await drawn(`${recursive}!(bar 3)`, { stepOver: ["foo"] });
    assert.equal(active(over.frames).at(-2), "12");
    const step = stepOf(over.frames, "(* (foo 3) 2)", "(* 6 2)");
    assert.match(step.after.label, /to its answer$/);
    assert.ok(!calls(over.frames).some(one => one.includes("(- 3 1)") || one.includes("(foo 2)")));
    // Stepped INTO, not over: the caller's own firing is still four steps.
    assert.deepEqual(over.frames.slice(0, 5).map(frame => frame.kind), ["query", "rule", "substitute", "bind", "rule"]);
  });

  test("folds a recursion that runs through a head it does not name, when the named one is outside", async () => {
    const source = `(= (fact $n) (if (== $n 0) 1 (* $n (helper (- $n 1)))))
(= (helper $n) (fact $n))
`;
    const plain = await drawn(`${source}!(fact 3)`);
    const over = await drawn(`${source}!(fact 3)`, { stepOver: ["fact"] });
    assert.deepEqual(over.answers, plain.answers);
    assert.ok(over.frames.length < plain.frames.length / 5, `${over.frames.length} against ${plain.frames.length}`);
    // A term that IS a call of either head, rather than the definitions, which
    // are drawn in the field and mention both.
    assert.ok(!calls(over.frames).some(one => /^\((helper|fact) /.test(one) && one !== "(fact 3)"));
  });

  test("steps over each call of that head in an argument position once, never into either", async () => {
    // The outer call's argument is computed by the CALLER before the outer call
    // matches, so `(foo (foo 2))` is two calls, each answered in its own step:
    // the argument becomes 3, then the call becomes 6. Nothing of either body
    // is drawn.
    const over = await drawn(`${FOO_RECURSIVE}!(foo (foo 2))`, { stepOver: ["foo"] });
    assert.deepEqual(over.answers, ["6"]);
    // The argument, at [1] of the caller, and then the call itself.
    const argument = stepOf(over.frames, "(foo (foo 2))", "(foo 3)");
    assert.equal(argument.after.kind, "rule");
    assert.match(argument.after.label, /to its answer$/);
    assert.deepEqual(argument.after.redexes, [[0, [1], null]]);
    const outer = stepOf(over.frames, "(foo 3)", "6");
    assert.equal(outer.after.kind, "answer");
    assert.ok(!calls(over.frames).some(one => one.startsWith("(== ")));
  });

  test("does not draw a call inside it beside it as a detail of its own", async () => {
    // `(foo 42)` is an argument of `(*)`, so without the step over its own
    // evaluation is embedded in the caller's frames; stepping over it must
    // leave no separate drawing of `(+ 42 1)` anywhere in the run.
    const over = await drawn(`${FOO_AND_BAR}!(bar 42)`, { stepOver: ["foo"] });
    assert.ok(!calls(over.frames).some(one => one.includes("(+ 42 1)")));
    // The equation it fired is still drawn beside the call, and says what the
    // body was: stepping over the body is not hiding the definition.
    assert.ok(over.frames.some(frame => frame.matches.some(match => text(match.atom) === "(= (foo 42) (+ 42 1))")));
  });

  test("gives each alternative of one call its own single step", async () => {
    const source = `(= (foo) (superpose (1 2)))
(= (bar) (+ (foo) 10))
!(bar)`;
    const plain = await drawn(source);
    const over = await drawn(source, { stepOver: ["foo"] });
    assert.deepEqual(over.answers, plain.answers);
    assert.deepEqual(over.answers, ["11", "12"]);
    const terms = calls(over.frames);
    assert.ok(!terms.includes("(foo)") && !terms.includes("(superpose (1 2))"),
      `a stepped-over call is drawn somewhere:\n${terms.join("\n")}`);
    assert.ok(terms.includes("(+ (foo) 10)"), "the caller is still drawn round its argument");
    assert.ok(terms.includes("(+ 1 10)") && terms.includes("(+ 2 10)"), terms.join("\n"));
  });

  test("is drawn in full where its subtree wrote something, so no effect leaves the picture", async () => {
    const source = `(= (put $x) (add-atom &self (put $x)))
(= (bar) (+ 1 (put 5)))
!(bar)`;
    const plain = await drawn(source);
    const over = await drawn(source, { stepOver: ["put"] });
    assert.deepEqual(over.answers, plain.answers);
    assert.deepEqual(calls(over.frames), calls(plain.frames));
    assert.ok(calls(over.frames).some(one => one.includes("(put 5)")));
  });

  test("leaves the drawing exactly as it was when no call of that head is made", async () => {
    const plain = await drawn(`${FOO_AND_BAR}!(bar 42)`);
    const over = await drawn(`${FOO_AND_BAR}!(bar 42)`, { stepOver: ["nothing", "+", "*"] });
    assert.deepEqual(calls(over.frames), calls(plain.frames));
    assert.deepEqual(over.frames.map(frame => frame.kind), plain.frames.map(frame => frame.kind));
  });
});

describe("the setting a program writes", () => {
  const program = (names: string, call = "!(bar 42)") => `${FOO_AND_BAR}!(add-atom &mettagrapher (= (setting evaluation step-over) ${names}))\n${call}`;

  test("names the heads its calls are stepped over in", async () => {
    const engine = await open();
    try {
      const stepped = reduceProgram(engine, program(`("foo")`));
      assert.deepEqual(stepped.settings.stepOver, ["foo"]);
      assert.ok(!calls(stepped.frames).some(one => one.includes("(+ 42 1)")));
      assert.ok(active(stepped.frames).includes("86"));
    } finally { engine.dispose(); }
  });

  test("asks about a name written twice once", async () => {
    const engine = await open();
    try {
      const space = engine.space("&pg-step-over");
      try {
        space.add(engine.parse(`(= (setting evaluation step-over) ("foo" "foo" "bar"))`));
        assert.deepEqual(settingsFromSpace(engine, "&pg-step-over").stepOver, ["foo", "bar"]);
      } finally { space.clear(); }
    } finally { engine.dispose(); }
  });

  test("is refused by name when the engine evaluates the list to something else", async () => {
    // A list of symbols is evaluated, and `foo` writes equations, so this asks
    // the engine for a call of `foo` with no arguments. The refusal says which
    // setting it was, rather than drawing with a default.
    const engine = await open();
    try {
      assert.throws(() => reduceProgram(engine, program(`(foo)`)), /\(setting evaluation step-over\) must evaluate to a list of head names/);
    } finally { engine.dispose(); }
  });

  test("is refused by name when an element is not a name", async () => {
    const engine = await open();
    try {
      assert.throws(() => reduceProgram(engine, program(`("foo" 42)`)), /\(setting evaluation step-over\) must evaluate to a list of head names/);
    } finally { engine.dispose(); }
  });
});

describe("the options a caller hands in", () => {
  test("a list of head names and nothing else", () => {
    assert.deepEqual(grapherSettings().stepOver, []);
    assert.deepEqual(grapherSettings({ stepOver: ["foo"] }).stepOver, ["foo"]);
    assert.throws(() => grapherSettings({ stepOver: [1] as unknown as string[] }), /stepOver must be a list of head names/);
    assert.throws(() => grapherSettings({ stepOver: "" as unknown as string[] }), /stepOver must be a list of head names/);
    assert.deepEqual(DEFAULT_GRAPHER_SETTINGS.stepOver, []);
  });

  test("refuses a name that is not a string where the record is analysed", () => {
    assert.doesNotThrow(() => validateReductionOptions(10, false, 100, []));
    assert.doesNotThrow(() => validateReductionOptions(10, false, 100, ["foo"]));
    assert.throws(() => validateReductionOptions(10, false, 100, [null]), /stepOver must be a list of head names/);
    assert.throws(() => validateReductionOptions(10, false, 100, ""), /stepOver must be a list of head names/);
    assert.throws(() => validateReductionOptions(10, false, 100, ["foo", ""]), /stepOver must be a list of head names/);
  });

  test("draws a whole query stepped over from its first frame", async () => {
    const engine = await open();
    try {
      const run = programReduction(engine, engine.self, `${FOO_AND_BAR}!(foo 41)`, { stepOver: ["foo"] });
      assert.deepEqual(run.answers.map(text), ["42"]);
      assert.deepEqual(run.frames.map(frame => frame.kind), ["query", "rule", "substitute", "bind", "answer", "answer"]);
    } finally { engine.dispose(); }
  });
});

describe("a press on a call's head", () => {
  /** A program's frames and settings as the workspace draws it, in an engine of its own. */
  async function reduced(source: string) {
    const engine = await open();
    try { return reduceProgram(engine, source); } finally { engine.dispose(); }
  }

  /** What a press does to `source`, and the frames the program it leaves is drawn in. */
  async function press(source: string, step = 0, index = -1, path: readonly number[] = []) {
    const before = await reduced(source);
    const semantic = before.frames[step]!;
    const asked = semantic.frontier.slice(0, semantic.frontier.length - semantic.matches.length);
    const which = index < 0 ? semantic.frontier.indexOf(asked.at(-1)!) : index;
    const cell = cellsOf(semantic)[which]!;
    const node = { cell, slot: cell, at: path, text: "the node" } as unknown as TraceNode;
    const engine = await open();
    try {
      const change = steppedOver(engine, { source, run: { semantic: before.frames } }, step, node);
      return { change, after: await reduced(change.source) };
    } finally { engine.dispose(); }
  }
  /** The line a program writes, holding this very list of names. */
  const LINE = (list: string) => `!(add-atom &mettagrapher (= (setting evaluation step-over) ${list}))`;

  test("writes the program's own line before its first call, and leaves the rest of the source alone", async () => {
    const source = "; a worked example\n(= (foo $x) (+ $x 1))\n\n(= (bar $x) (* (foo $x) 2))\n!(bar 42)";
    const { change } = await press(source);
    assert.equal(change.head, "bar");
    assert.deepEqual(change.over, ["bar"]);
    assert.equal(change.stepping, true);
    assert.equal(change.source, `; a worked example\n(= (foo $x) (+ $x 1))\n\n(= (bar $x) (* (foo $x) 2))\n${LINE(`("bar")`)}\n!(bar 42)`);
  });

  test("keeps the line a program already wrote where it wrote it, and adds the head to it", async () => {
    const source = `${FOO_AND_BAR}${LINE(`("foo")`)}\n!(bar 42)`;
    const { change } = await press(source);
    assert.deepEqual(change.over, ["foo", "bar"]);
    assert.equal(change.source, `${FOO_AND_BAR}${LINE(`("foo" "bar")`)}\n!(bar 42)`);
  });

  test("takes a head back out again, which is stepping into it once more", async () => {
    const source = `${FOO_AND_BAR}${LINE(`("foo")`)}\n!(foo 41)`;
    const { change, after } = await press(source);
    assert.equal(change.head, "foo");
    assert.equal(change.stepping, false);
    assert.deepEqual(change.over, []);
    assert.equal(change.source, `${FOO_AND_BAR}${LINE("()")}\n!(foo 41)`);
    assert.ok(calls(after.frames).some(one => one.includes("(+ 41 1)")), "the body is drawn again");
  });

  test("reads the names a quoted list writes, so a press does not lose them", async () => {
    // The frames of the same program without the line, since the line is a
    // configuration write and is not drawn: what is under test is the line the
    // press reads and rewrites.
    const plain = `${FOO_AND_BAR}!(foo 41)`;
    const written = `${FOO_AND_BAR}${LINE("(quote (bar baz))")}\n!(foo 41)`;
    const before = await reduced(plain);
    const engine = await open();
    try {
      const cell = cellsOf(before.frames[0]!)[before.frames[0]!.frontier.length - 1]!;
      const node = { cell, slot: cell, at: [], text: "foo" } as unknown as TraceNode;
      const change = steppedOver(engine, { source: written, run: { semantic: before.frames } }, 0, node);
      assert.equal(change.head, "foo");
      assert.deepEqual(change.over, ["bar", "baz", "foo"]);
      assert.equal(change.source, `${FOO_AND_BAR}${LINE(`("bar" "baz" "foo")`)}\n!(foo 41)`);
    } finally { engine.dispose(); }
  });

  test("leaves a program that draws the call in one step", async () => {
    const { change, after } = await press(`${FOO_AND_BAR}!(bar 42)`);
    assert.deepEqual(change.over, ["bar"]);
    assert.ok(!calls(after.frames).some(one => one.includes("(* (foo 42) 2)")));
    assert.ok(calls(after.frames).some(one => one.endsWith("86")));
  });

  test("refuses a node that is not the head of a call", async () => {
    await assert.rejects(press(`${FOO_AND_BAR}!(bar 42)`, 0, -1, [1]), /a call is stepped over by its head/);
    // The equation drawn beside a call is a node of the drawing too, and it is
    // not a call to step over.
    await assert.rejects(press(`${FOO_AND_BAR}!(bar 42)`, 1, 3, []), /part of the equation that matched/);
  });
});
