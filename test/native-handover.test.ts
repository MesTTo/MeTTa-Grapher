/**
 * Purpose: hold the walk's step at a form the engine reduces itself to what the
 *   engine hands over: the part a native control form selects is promoted from
 *   where it stood and both lanes draw it moving from there, a part the form
 *   binds into first is not handed over as written, an answer the engine
 *   computed is recorded as computed, and a rule inside a part a form selects
 *   fires only after the form selects it.
 * Assumes: what TSMeTTa 0.0.1-alpha.2 documents each form selecting, which the
 *   generators restate independently of the walk: `if` its second part when its
 *   condition is True and its third otherwise, `if-equal` its third part when
 *   its first two are identical and its fourth otherwise, `if-error` its second
 *   operand when its first is an (Error ...) and its third otherwise,
 *   `return-on-error` its first operand when it is an (Error ...) and its second
 *   otherwise, and `superpose` each item [source 2026-09-27T06:35:04+10:00:
 *   tsmetta@0.0.1-alpha.2 _runtime/engine/metta/prelude.pl, the
 *   `prelude_document` rows for if-equal, if-error and return-on-error], with
 *   `if-error` and `return-on-error` evaluating their operands first [source
 *   2026-09-27T06:37:23+10:00: the same package,
 *   _runtime/engine/translator/special_forms.pl lines 96-111].
 * Owns resources: one TSMeTTa engine per test and the named spaces it opens,
 *   released and disposed however the test ends [source
 *   2026-09-27T07:40:56+10:00: test/native-handover.test.ts, each test's
 *   `finally`].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, sym, termVars, type Atom, type MeTTa, type Space } from "tsmetta";
import { alphaKey } from "tsmetta/matching";
import { blockDrawing } from "../src/animation.js";
import { pathKey, type Primitive } from "../src/blocks.js";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import type { AtomPath, PathState, ReductionFrame } from "../src/reduce-model.js";
import { replaceAt, sameAtom } from "../src/reduce-walk.js";
import { cellsOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf } from "../src/stage.js";
import { stepDrawings } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { recordedPaths } from "./record-cases.js";

function subterm(atom: Atom, path: AtomPath): Atom | undefined {
  let current: Atom | undefined = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) return undefined;
    current = current.items[index];
  }
  return current;
}

/** The walk of `source` to each of its answers, with the answers. */
function walks(engine: MeTTa, space: Space, source: string): [Atom, PathState[]][] {
  const query = engine.parse(source);
  const paths = recordedPaths(engine, space, query);
  assert.ok(paths.length > 0, `${source} answers nothing`);
  return paths.map(path => [path.at(-1)!.atom, [...path]]);
}

/**
 * Every promotion a walk records, each held to the term it names: what stood
 * at the promoted place in the state before is what stands at the redex after.
 */
function promotions(source: string, path: readonly PathState[]): [AtomPath, AtomPath][] {
  const found: [AtomPath, AtomPath][] = [];
  for (let at = 1; at < path.length; at += 1) {
    const state = path[at]!;
    if (state.redex === null || state.promoted === null) continue;
    const stood = subterm(path[at - 1]!.atom, state.promoted);
    const stands = subterm(state.atom, state.redex);
    assert.ok(
      stood !== undefined && stands !== undefined && alphaKey(stood) === alphaKey(stands),
      `${source}: state ${at} promotes ${JSON.stringify(state.promoted)} to ${JSON.stringify(state.redex)}, which do not hold the same term`,
    );
    found.push([state.redex, state.promoted]);
  }
  return found;
}

/** A settled operand, or a call the walk settles before a form that evaluates its operands. */
const operand = fc.oneof(
  fc.constantFrom("a", "b", "c", "1", "2", "7"),
  fc.tuple(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 })).map(([x, y]) => `(+ ${x} ${y})`),
);
/** A symbol, for a form that compares its operands as written. */
const word = fc.constantFrom("a", "b", "c");
const error = fc.constantFrom("(Error x y)", "(Error (+ 1 2) BadType)");

/** A native control form, and which of its parts TSMeTTa's documentation says it selects. */
const control: fc.Arbitrary<readonly [string, AtomPath]> = fc.oneof(
  fc.tuple(fc.boolean(), operand, operand).map(([yes, left, right]): readonly [string, AtomPath] =>
    [`(if ${yes ? "True" : "False"} ${left} ${right})`, [yes ? 2 : 3]]),
  fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }), operand, operand).map(([x, y, left, right]): readonly [string, AtomPath] =>
    [`(if (== ${x} ${y}) ${left} ${right})`, [x === y ? 2 : 3]]),
  fc.tuple(word, word, word, word).map(([x, y, left, right]): readonly [string, AtomPath] =>
    [`(if-equal ${x} ${y} (got ${left}) (lost ${right}))`, [x === y ? 3 : 4]]),
  fc.tuple(fc.oneof(error, operand), operand, operand).map(([first, left, right]): readonly [string, AtomPath] =>
    [`(if-error ${first} ${left} ${right})`, [first.startsWith("(Error") ? 2 : 3]]),
  fc.tuple(fc.oneof(error, operand), operand).map(([first, then]): readonly [string, AtomPath] =>
    [`(return-on-error ${first} ${then})`, [first.startsWith("(Error") ? 1 : 2]]),
);

test("the part a native control form selects is carried from where it stood, and the walk never jumps to the answer", async () => {
  const engine = await open();
  const space = engine.space("&native-handover");
  try {
    fc.assert(fc.property(control, fc.boolean(), ([form, selected], wrapped) => {
      const source = wrapped ? `(wrap ${form})` : form;
      const at: AtomPath = wrapped ? [1] : [];
      for (const [answer, path] of walks(engine, space, source)) {
        assert.ok(sameAtom(path.at(-2)!.atom, answer), `${source}: the last recorded step did not reach ${text(answer)}`);
        assert.ok(sameAtom(path.at(-1)!.atom, answer), `${source}: the walk ended at ${text(path.at(-1)!.atom)}, not ${text(answer)}`);
        const found = promotions(source, path).filter(([redex]) => JSON.stringify(redex) === JSON.stringify(at));
        assert.deepEqual(found, [[at, [...at, ...selected]]], `${source}: the form's own step`);
      }
    }), { seed: 927, numRuns: 60 });
  } finally { space.release(); engine.dispose(); }
});

test("each item superpose hands over is carried from its place in the fan, to whichever answer it reaches", async () => {
  const engine = await open();
  const space = engine.space("&native-fan");
  try {
    const items = fc.uniqueArray(fc.oneof(fc.constantFrom("a", "b", "c", "d"), fc.integer({ min: 1, max: 9 }).map(String)), { minLength: 2, maxLength: 4 });
    fc.assert(fc.property(items, (fan) => {
      const source = `(superpose (${fan.join(" ")}))`;
      for (const [answer, path] of walks(engine, space, source)) {
        assert.deepEqual(promotions(source, path), [[[], [1, fan.indexOf(text(answer))]]], `${source} to ${text(answer)}`);
      }
    }), { seed: 927, numRuns: 30 });
  } finally { space.release(); engine.dispose(); }
});

test("the operand a form selects moves in both lanes from where it stood, where the other operand is spelled the same", async () => {
  // Two leaves spelled alike leave where one arrives, so neither lane can pair
  // them by spelling: only the walk's promotion says which one moved.
  const engine = await open();
  try {
    for (const [source, selected] of [["!(if-error (Error x y) refused refused)", 2], ["!(if-error 5 kept kept)", 3]] as const) {
      const frames = reduceWorkspace(engine, source);
      const step = frames.findIndex((frame) =>
        frame.redexes.some(([, at, promoted]) => at.length === 0 && JSON.stringify(promoted) === JSON.stringify([selected])));
      assert.ok(step > 0, `${source}: no step promotes [${selected}]`);
      const offset = frames[step]!.focus?.[0] ?? 0;
      const [head] = frames[step]!.redexes[0]!;
      const cell = cellsOf(frames[step]!)[offset + head]!;
      const run = runOf(frames, settings);
      const slot = (turn: number, path: AtomPath) =>
        run.prepared[turn]!.slots.find((one) => cellOf(one) === cell && (one.at ?? []).join(",") === path.join(","));
      const arriving = slot(step, [])?.key;
      assert.equal(arriving, slot(step - 1, [selected])?.key, `${source}: the graph lane draws the answer as the node at [${selected}]`);
      for (const index of stepDrawings(run, step).slice(1)) {
        assert.equal(frameAt(run, index, settings).nodes.find((node) => node.key === arriving)?.opacity, 1, `${source}: graph drawing ${index} fades the answer`);
      }
      const plan = blocksOf(run, settings);
      const glyph = (primitives: readonly Primitive[], path: readonly (string | number)[]) =>
        primitives.find((primitive) => primitive.kind === "text" && primitive.key === `t:${pathKey([cell, ...path])}`);
      const stood = glyph(plan.primitives[step - 1]!, [selected]);
      const twin = glyph(plan.primitives[step - 1]!, [selected === 2 ? 3 : 2]);
      assert.ok(stood !== undefined && stood.kind === "text" && twin !== undefined && twin.kind === "text", `${source}: the two operands are not drawn`);
      const drawings = [...plan.samples.entries()].filter(([, sample]) => sample.index === step).map(([at]) => at + 1);
      for (const [order, index] of drawings.entries()) {
        let drawn: readonly Primitive[] = [];
        blockDrawing(plan, index, "none", (primitives) => { drawn = primitives; });
        const shown = glyph(drawn, []);
        assert.ok(shown !== undefined && shown.kind === "text", `${source}: block drawing ${index} does not draw the answer`);
        assert.equal(shown.opacity, 1, `${source}: block drawing ${index} fades the answer`);
        assert.ok(!drawn.some((primitive) => primitive.key === `t:${pathKey([cell])}:x`), `${source}: block drawing ${index} cross-fades the answer`);
        if (order === 0) {
          assert.ok(Math.hypot(shown.x - stood.x, shown.y - stood.y) < Math.hypot(shown.x - twin.x, shown.y - twin.y),
            `${source}: the answer sets out from its twin's place rather than from [${selected}]`);
        }
      }
    }
  } finally { engine.dispose(); }
});

test("a part the form binds variables in before handing it over is not drawn handed over as written", async () => {
  // `match` hands over its template under what its pattern bound, and `unify`
  // its branch under what it unified. Drawn as written, join's inner `match`
  // stood with `$x` unbound where the engine had bound it to `bob`. A template
  // holding no variable is handed over as it stands, and so is one whose
  // variables the form does not bind, as the inner match's `$y` is to the
  // outer: a variable the form binds is one another of its parts holds too.
  const engine = await open();
  try {
    engine.run("(parent tom bob)\n(parent bob ann)");
    for (const source of [
      "(match &self (parent tom $x) (match &self (parent $x $y) $y))",
      "(match &self (parent tom $x) (found $x))",
      "(unify (a 1) (a $x) (got $x) no)",
    ]) {
      for (const [, path] of walks(engine, engine.self, source)) {
        for (let at = 1; at < path.length; at += 1) {
          const { promoted, redex } = path[at]!;
          if (promoted === null || redex === null) continue;
          const before = path[at - 1]!.atom;
          const stood = subterm(before, promoted);
          const form = subterm(before, redex);
          if (stood === undefined || form === undefined) continue;
          const elsewhere = new Set(termVars(replaceAt(form, promoted.slice(redex.length), sym("mettagrapher-part"))).map((one) => one.name));
          const bound = termVars(stood).filter((one) => elsewhere.has(one.name)).map((one) => one.name);
          assert.deepEqual(bound, [], `${source}: state ${at} hands over ${text(stood)} as written`);
        }
      }
    }
    const [[, closed]] = walks(engine, engine.self, "(match &self (parent tom bob) found)") as [[Atom, PathState[]]];
    assert.deepEqual(promotions("(match &self (parent tom bob) found)", closed), [[[], [3]]]);
  } finally { engine.dispose(); }
});

test("an answer the engine computes is new, however it is spelled beside the operands", async () => {
  const engine = await open();
  const space = engine.space("&native-computed");
  try {
    const digit = fc.integer({ min: 0, max: 9 });
    const computed = fc.oneof(
      digit.map((x) => `(* ${x} 1)`),
      digit.map((x) => `(* 1 ${x})`),
      digit.map((x) => `(+ ${x} 0)`),
      digit.map((x) => `(- ${x} 0)`),
      fc.tuple(digit, digit).map(([x, y]) => `(max-atom (${x} ${y}))`),
    );
    fc.assert(fc.property(computed, (source) => {
      for (const [, path] of walks(engine, space, source)) {
        assert.deepEqual(promotions(source, path), [], `${source}: an operand spelled like the answer was carried`);
        assert.ok(path.some((state) => state.kind === "reduce" && JSON.stringify(state.redex) === "[]"), `${source}: no step computed the answer`);
      }
    }), { seed: 927, numRuns: 40 });
  } finally { space.release(); engine.dispose(); }
});

test("catch hands over a body the walk can go on from, and not the open body whose refusal it caught", async () => {
  const engine = await open();
  const space = engine.space("&native-catch");
  try {
    const [[, live]] = walks(engine, space, "(catch (car-atom ()))") as [[Atom, PathState[]]];
    assert.deepEqual(promotions("(catch (car-atom ()))", live), [[[], [1]]]);
    // The runtime example's call: catch's step computes the error it made of
    // car-atom's refusal, and if-error then hands over its second operand.
    const source = "(let $result (catch (car-atom $unbound)) (if-error $result refused answered))";
    const [[, caught]] = walks(engine, space, source) as [[Atom, PathState[]]];
    const steps = caught.filter((state) => state.redex !== null).map((state) => [state.redex, state.promoted]);
    assert.deepEqual(steps, [[[2], null], [[], [3]], [[], [2]]]);
  } finally { space.release(); engine.dispose(); }
});

test("a rule inside the part a form selects fires after the form selects it, and a rule in the condition before", async () => {
  const engine = await open();
  try {
    // Whether a frame draws an equation for `name` beside its call.
    const fires = (frame: ReductionFrame, name: string): boolean =>
      frame.matches.some((match) => text(match.atom).startsWith(`(= (${name} `));
    let sequence = 0;
    // The index of the first frame drawing a rule of `g`, and of the first
    // frame recording the selection of the part holding the call.
    const order = (source: string, selection: AtomPath): [number, number] => {
      const space = engine.space(`&handover-order-${sequence++}`);
      let frames: readonly ReductionFrame[];
      try { frames = programReduction(engine, space, source).frames; }
      finally { space.release(); }
      const rule = frames.findIndex((frame) => fires(frame, "g"));
      const selected = frames.findIndex((frame) => frame.redexes.some(([, , promoted]) => JSON.stringify(promoted) === JSON.stringify(selection)));
      return [selected, rule];
    };
    const program = "(= (g $y) (* $y 10))\n";
    for (const [source, selection] of [
      [`${program}(= (h $x) (if (== $x 1) (g 3) (g 4)))\n!(h 1)`, [2]],
      [`${program}(= (h $x) (wrap (if (== $x 1) (g 3) (g 4))))\n!(h 1)`, [1, 2]],
      [`${program}(= (h $x) (superpose ((g $x) (g 5))))\n!(h 1)`, [1, 0]],
    ] as const) {
      const [selected, rule] = order(source, selection);
      assert.ok(selected > 0 && rule > 0, `${source}: selected at ${selected}, rule at ${rule}`);
      assert.ok(selected < rule, `${source}: the rule of g fired at frame ${rule}, before the selection at ${selected}`);
    }
    // A rule standing in an `if`'s condition is evaluated before the `if`, so
    // it fires where it stands and the walk does not jump to the answer.
    const frames = reduceWorkspace(engine, "(= (pos $x) (> $x 0))\n(= (h $x) (if (pos $x) yes no))\n!(h 3)");
    assert.ok(frames.some((frame) => fires(frame, "pos")), "the rule in the condition was never drawn");
    assert.ok(frames.some((frame) => frame.redexes.some(([, , promoted]) => JSON.stringify(promoted) === "[2]")), "the if never selected its branch");
  } finally { engine.dispose(); }
});
