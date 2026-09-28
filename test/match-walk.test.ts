/**
 * Purpose: hold the walk and both lanes to drawing a `match` against a space
 *   as the query reads it: each stored atom whose shape could take the
 *   pattern judged together, refusals marked in place, each
 *   one it takes copied onto the pattern, the space keeping it, the pattern
 *   then standing bound, its bindings filling the template, and the filled
 *   template handed over; and each copy leaving the atom's own cell in the
 *   field and landing in the alternative its answer is. A match that takes
 *   nothing shows one verdict step, then answers nothing.
 * Assumes: a ground fact matches a pattern exactly where every place of the
 *   pattern holds a variable, bound alike wherever it is written, or the
 *   fact's own atom there, which is what `matches` below checks, and what
 *   first-order matching of a ground term is
 *   [source 2026-09-29T08:04:09+10:00: test/match-walk.test.ts:matches].
 * Owns resources: one engine per test, disposed after it
 *   [source 2026-09-29T08:04:09+10:00: test/match-walk.test.ts finally clauses].
 * Guarantees: generated programs own separate spaces; the recorded execution
 * retains each program's effects until that space is released.
 * [source 2026-09-29T03:08:08+10:00: src/program.ts:programReduction]
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, type Atom } from "tsmetta";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf, storedCell } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blocksOf, frameAt, runOf } from "../src/workspace/run.js";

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

/**
 * Whether a ground fact, as its items, matches a pattern, as its items: each
 * place a variable, bound alike wherever it is written, or the fact's atom.
 */
function matches(pattern: readonly string[], fact: readonly string[]): boolean {
  if (pattern.length !== fact.length) return false;
  const bound = new Map<string, string>();
  return pattern.every((part, index) => {
    const value = fact[index] as string;
    if (!part.startsWith("$")) return part === value;
    const was = bound.get(part);
    bound.set(part, value);
    return was === undefined || was === value;
  });
}

const RELATIONS = ["edge", "item"] as const;
const NAMES = ["a", "b", "c"] as const;

/** A space of distinct ground facts, some of a relation no pattern asks for, and a match over it. */
const programs = fc.record({
  facts: fc.uniqueArray(
    fc.tuple(fc.constantFrom(...RELATIONS, "other"), fc.constantFrom(...NAMES), fc.constantFrom(...NAMES)),
    { minLength: 1, maxLength: 6, selector: (fact) => fact.join(" ") },
  ),
  pattern: fc.tuple(
    fc.constantFrom(...RELATIONS),
    fc.constantFrom("$u", ...NAMES),
    fc.constantFrom("$u", "$v", ...NAMES),
  ),
}).map(({ facts, pattern }) => {
  const variables = [...new Set(pattern.slice(1).filter((part) => part.startsWith("$")))];
  const template = variables.length === 0 ? "found" : `(got ${variables.join(" ")})`;
  const written = facts.map((fact) => `(${fact.join(" ")})`);
  return {
    facts,
    pattern,
    source: `${written.join("\n")}\n!(match &self (${pattern.join(" ")}) ${template})\n`,
  };
});

test("a match judges all candidates in one step, then copies each taken atom into its own alternative", async () => {
  const engine = await open();
  try {
    // How many runs refused an atom, how many took several and how many
    // refused some and took none, so the property is known to have met each.
    let refusing = 0;
    let several = 0;
    let failing = 0;
    let program = 0;
    fc.assert(fc.property(programs, ({ facts, pattern, source }) => {
      const space = engine.space(`&match-property-${program++}`);
      let frames: readonly ReductionFrame[];
      try { frames = programReduction(engine, space, source).frames; }
      finally { space.release(); }
      const answers = frames.at(-1)!.collected.map((answer) => text(answer.atom));
      const candidates = facts.filter(([relation]) => relation === pattern[0]);
      const taken = candidates.filter((fact) => matches(pattern, fact));
      const context = `${source} ${steps(frames).join(" / ")}`;
      // One answer for each atom taken, as the engine answers them.
      assert.equal(answers.length, taken.length, context);
      const records = frames.flatMap((frame) => frame.fetched.map((record) => [frame, record] as const));
      // Every copy leaves the cell the field draws its atom in, and lies over
      // the pattern of the head it is carried to.
      for (const [frame, [head, ref, path]] of records) {
        const cell = storedCell(frame, ref);
        assert.ok(cell !== null, `${context}: ${JSON.stringify(ref)} is drawn nowhere`);
        const term = frame.frontier[(frame.focus?.[0] ?? 0) + head];
        assert.equal(text(at(term, path) as Atom), `(${pattern.join(" ")})`, context);
      }
      const judged = frames.filter(frame => frame.verdicts.length > 0);
      assert.equal(judged.length, candidates.length > 0 ? 1 : 0, context);
      const verdicts = judged.flatMap(frame => frame.verdicts);
      const refused = verdicts.filter(one => one.kind !== "taken").map(one => one.atom.text).sort();
      const copied = records;
      if (refused.length > 0) refusing += 1;
      if (copied.length > 1) several += 1;
      const written = (fact: readonly string[]): string => `(${fact.join(" ")})`;
      assert.deepEqual(refused, candidates.filter((fact) => !matches(pattern, fact)).map(written).sort(), context);
      assert.deepEqual(copied.map(([, [, ref]]) => ref.text).sort(), taken.map(written).sort(), context);
      for (const verdict of verdicts) {
        const fact = candidates.find(fact => written(fact) === verdict.atom.text)!;
        const loose = pattern.every((part, i) => part.startsWith("$") || part === fact[i]);
        assert.equal(verdict.kind, matches(pattern, fact) ? "taken" : loose ? "near" : "refused", context);
        assert.ok(storedCell(judged[0]!, verdict.atom) !== null, context);
        if (verdict.kind === "near") assert.deepEqual(verdict.witnesses, [[1], [2]], context);
        if (verdict.kind === "refused") assert.deepEqual(verdict.witnesses, [[pattern.findIndex((part, i) => !part.startsWith("$") && part !== fact[i])]], context);
      }
      if (taken.length === 0) {
        // Taking nothing, the match ends on its refusals and answers nothing.
        if (refused.length > 0) failing += 1;
        assert.ok(frames.at(-1)!.frontier.every((atom) => !text(atom).startsWith("(match")), context);
        return;
      }
      assert.deepEqual(copied.map(([, [, , , lands]]) => lands as number).sort((a, b) => a - b), taken.map((_fact, index) => index), context);
      const carry = frames.findIndex((frame) => frame.fetched.length > 0);
      assert.ok(frames.slice(carry + 1).every((frame) => frame.fetched.length === 0), context);
      assert.equal(frames[carry]!.kind, "substitute", context);
      if (taken.length > 1) {
        assert.equal(frames[carry - 1]!.born.length, taken.length, context);
        assert.equal(new Set(copied.map(([, [head]]) => head)).size, taken.length, context);
      }
      // Each copy lands where its answer's pattern stands bound as the atom.
      const landed = frames[carry + 1]!;
      for (const [, [, ref, path, lands]] of copied) {
        const term = landed.frontier[(landed.focus?.[0] ?? 0) + (lands as number)];
        assert.equal(text(at(term, path) as Atom), ref.text, context);
      }
    }), { seed: 2811, numRuns: 25 });
    assert.ok(refusing > 0 && several > 0 && failing > 0, `${refusing} runs refused an atom, ${several} took several and ${failing} took none`);
  } finally { engine.dispose(); }
});

test("a match that takes nothing judges every candidate together, then answers nothing", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "(parent bob ann)\n(parent liz tom)\n(age tom 40)\n!(match &self (parent tom $x) (found $x))\n");
    const tries = frames.filter((frame) => frame.verdicts.length > 0);
    assert.equal(tries.length, 1);
    assert.deepEqual(
      tries.flatMap((frame) => frame.verdicts.map(one => [one.atom.text, one.pattern.join(), one.kind])).sort(),
      [["(parent bob ann)", "2", "refused"], ["(parent liz tom)", "2", "refused"]],
      steps(frames).join(" / "),
    );
    // Each try stands still, and the match is gone once they are done.
    for (const tried of tries) assert.equal(tried.kind, "reduce");
    const last = frames.indexOf(tries.at(-1)!);
    assert.ok(frames.slice(last + 1).every((frame) => frame.fetched.length === 0 && frame.frontier.every((atom) => !text(atom).startsWith("(match"))));
    assert.deepEqual(frames.at(-1)!.collected, []);
  } finally { engine.dispose(); }
});

test("the join example reads each fact out of &self onto its pattern, then fills its template from the pattern", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "(parent tom bob)\n(parent bob ann)\n!(match &self (parent tom $x) (match &self (parent $x $y) $y))\n");
    assert.deepEqual(steps(frames).slice(0, 7), [
      "query: evaluate (match &self (parent tom $x) (match &self (parent $x $y) $y))",
      "reduce: judge 2 candidates together",
      "substitute: copy (parent tom bob) onto (parent tom $x)",
      "bind: (parent tom bob) matches the pattern",
      "substitute: bind the pattern and propagate into the template",
      "bind: materialize the filled template",
      "reduce: hand over the filled template",
    ]);
    // The binding leaves the place in the pattern its value now stands in for
    // every place the template writes its variable.
    const binding = frames[4]!;
    assert.deepEqual(binding.locals.map((local) => local.holes.map((hole) => [hole.name, text(hole.value), hole.path.join()])), [
      [["x", "bob", "2,2"], ["x", "bob", "3,2,1"]],
    ]);
    // The match form becomes its template, which was there all along.
    assert.deepEqual(frames[6]!.redexes, [[0, [], [3]]]);
    assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)), ["ann"]);
  } finally { engine.dispose(); }
});

test("both lanes carry taken copies from their stored cells and never fly refused copies", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "(parent tom bob)\n(parent bob ann)\n!(match &self (parent tom $x) (found $x))\n");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
    const tried = semantic.findIndex((frame) => frame.verdicts.length > 0);
    const carry = semantic.findIndex((frame) => frame.fetched.length > 0);
    assert.ok(tried > 0 && carry > tried, steps(semantic).join(" / "));
    const query = cellsOf(semantic[carry]!)[semantic[carry]!.focus?.[0] ?? 0];
    assert.equal(run.frames[tried]!.probes?.length ?? 0, 0);
    assert.equal(plan.routed[tried]!.filter(one => one.phase === "probe").length, 0);
    for (const [step, fact, lane] of [
      [carry, storedCell(semantic[carry]!, semantic[carry]!.fetched[0]![1]), "transfer"],
    ] as const) {
      const graph = [...(run.frames[step]!.substitutions ?? []).map((one) => ({ ...one, phase: "transfer" })),
        ...(run.frames[step]!.probes ?? []).map((one) => ({ ...one, phase: "probe" }))];
      const blocks = plan.routed[step]!;
      for (const [name, records] of [["graph", graph], ["blocks", blocks]] as const) {
        const copy = records.find((one) => one.cell === fact && (one.phase ?? "transfer") === lane);
        assert.ok(copy !== undefined, `${name} lane, step ${step}: no ${lane} out of ${fact}`);
        assert.equal(copy.into, query, name);
        assert.deepEqual(copy.targetPath, [2], name);
        assert.ok(copy.drawing !== undefined, `${name} lane: the copy is not drawn as the atom`);
      }
    }
  } finally { engine.dispose(); }
});

test("a copy laid over a pattern leaves the parts it agrees with standing and opens the variables", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "(parent tom bob)\n!(match &self (parent tom $x) (found $x))\n");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const carry = semantic.findIndex((frame) => frame.fetched.length > 0);
    const cell = cellsOf(semantic[carry]!)[semantic[carry]!.focus?.[0] ?? 0];
    const node = (path: string) => run.frames[carry]!.nodes.find((one) => one.cell === cell && (one.at ?? []).join() === path);
    const [tom, variable] = [node("2,1"), node("2,2")];
    assert.ok(tom !== undefined && variable !== undefined);
    const start = 1 + run.paces.slice(0, carry - 1).reduce((sum, pace) => sum + pace.drawings, 0);
    const drawings = Array.from({ length: run.paces[carry - 1]!.drawings }, (_unused, index) => start + index);
    let opened = false;
    for (const drawing of drawings) {
      const shown = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS).nodes;
      const opacity = (key: string) => shown.find((one) => one.key === key)?.opacity ?? 0;
      assert.ok(opacity(tom.key) > 0.98, `drawing ${drawing}: the pattern's tom, which the copy agrees with, was hidden`);
      if (opacity(variable.key) < 0.02) opened = true;
    }
    assert.ok(opened, "the pattern's $x never opened for the copy's bob");
  } finally { engine.dispose(); }
});

test("several atoms taken at once each land in the alternative their answer is, in both lanes", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "(item a)\n(item b)\n(item c)\n!(match &self (item $x) $x)\n");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
    const carry = semantic.findIndex((frame) => frame.fetched.length > 0);
    const landing = semantic[carry + 1]!;
    const heads = cellsOf(landing).slice(landing.focus?.[0] ?? 0);
    for (const records of [run.frames[carry]!.substitutions ?? [], plan.routed[carry]!.filter((one) => one.phase === "transfer")]) {
      const lands = records.filter((one) => one.cell.startsWith("s")).map((one) => [one.value, one.landingCell ?? one.into]);
      assert.deepEqual(lands.sort(), [["(item a)", heads[0]], ["(item b)", heads[1]], ["(item c)", heads[2]]].sort());
      for (const [value, into] of lands) {
        const stands = landing.frontier[cellsOf(landing).indexOf(into as string)];
        assert.equal(text(at(stands, [2]) as Atom), value);
      }
    }
  } finally { engine.dispose(); }
});

test("a match against a space the program binds reads that space's atoms and no other's", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "(kv key 1)\n!(bind! &store (new-space))\n!(add-atom &store (kv key 7))\n!(match &store (kv key $v) $v)\n");
    const carry = frames.find((frame) => frame.fetched.length > 0);
    assert.ok(carry !== undefined, steps(frames).join(" / "));
    const [[, ref]] = carry.fetched as [readonly [number, { readonly space: string; readonly text: string; readonly after: number }, readonly number[], number | null]];
    assert.deepEqual([ref.space, ref.text], ["&store", "(kv key 7)"]);
    assert.ok(storedCell(carry, ref) !== null, "the copy's atom is drawn nowhere");
    // The fact in &self the pattern would take is not tried: the match reads &store.
    assert.ok(frames.every((frame) => frame.fetched.every(([, one]) => one.space === "&store")));
    assert.deepEqual(frames.at(-1)!.collected.map((answer) => text(answer.atom)).slice(-1), ["7"]);
  } finally { engine.dispose(); }
});

test("a match whose argument is no space the engine holds, as a state's handle is not, draws no copy", async () => {
  const engine = await open();
  try {
    // The handle is spelled `&state-#0`, as a space's name is spelled.
    const frames = reduceWorkspace(engine, "(x 5)\n!(let $c (new-state (x 1)) (match $c (x $y) $y))\n");
    assert.ok(frames.every((frame) => frame.fetched.length === 0), steps(frames).join(" / "));
  } finally { engine.dispose(); }
});
