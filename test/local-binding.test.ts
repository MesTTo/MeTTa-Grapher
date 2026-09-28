/** Purpose: local binders preserve runtime results and bind inside their calls.
 * Owns resources: one TSMeTTa engine, disposed after the cases.
 * [tested 2026-09-27T05:36:59+10:00: node --test build/test/local-binding.test.js]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { open, text } from "../src/engine.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { enginePath, sameAtom } from "../src/reduce-walk.js";
import { bindingGroups } from "../src/regions.js";
import { roleOf, ROLE_STYLES } from "../src/color.js";

test("local binding never spawns a pattern rule and its arrows stay in the call", async () => {
  const engine = await open();
  try {
    for (const query of [
      "(let $y 12 (+ $y $y))", "(chain 12 $y (+ $y $y))",
      "(+ 3 (let $y (+ 4 8) (+ $y $y)))",
      "(let (pair $x $y) (pair 3 4) (+ $x $y))",
      "(let $y (pair 3 4) (pair $y $y))",
    ]) {
      const frames = reduceWorkspace(engine, `!${query}`);
      assert.ok(frames.some(frame => frame.locals.length > 0), query);
      assert.ok(frames.every(frame => frame.matches.length === 0), `${query}: no detached pattern`);
      for (const frame of frames) for (const group of bindingGroups(frame)) {
        assert.equal(group.from, group.into, query);
        assert.ok(group.holes!.length > 0);
      }
      const answers = engine.evalStatus(engine.parse(query)).map(row => text(row.answer));
      assert.deepEqual(frames.at(-1)!.collected.map(answer => text(answer.atom)), answers);
    }
    // A `let*` fires its defining rule beside the call, as a program's own
    // equation fires (src/rules.metta), and the `let`s it opens into bind inside
    // their calls.
    const starred = "(let* (($x 3) ($y (+ $x 1))) (+ $x $y))";
    const frames = reduceWorkspace(engine, `!${starred}`);
    assert.ok(frames.some(frame => frame.matches.some(match => text(match.atom).startsWith("(= (let* "))), `${starred}: no rule fires`);
    assert.ok(frames.some(frame => frame.locals.length > 0), `${starred}: no let binds in its call`);
    const answers = engine.evalStatus(engine.parse(starred)).map(row => text(row.answer));
    assert.deepEqual(frames.at(-1)!.collected.map(answer => text(answer.atom)), answers);
    // A binder is drawn as a binder, never as the control form that decides
    // what is evaluated, and never as an operator.
    for (const binder of ["let", "let*", "chain"]) {
      const shape = ROLE_STYLES[roleOf(binder)].shape;
      assert.equal(shape, ROLE_STYLES.binder.shape, binder);
      assert.notEqual(shape, ROLE_STYLES.control.shape, binder);
      assert.notEqual(shape, ROLE_STYLES.operator.shape, binder);
    }
  } finally { engine.dispose(); }
});

test("a binder whose value has several answers walks to each of them, never jumping to one", async () => {
  // Among a form's successors the walk takes the one whose evaluation still
  // reaches the answer it is walking to. `chain` declares its pattern a
  // Variable, which the walk read as a position it evaluates, so every chain
  // form holding its pattern variable looked open, none could be evaluated,
  // and the walk to (got 4) took the first successor, 3, and then jumped.
  const engine = await open();
  const space = engine.space("&several");
  try {
    const digits = fc.uniqueArray(fc.integer({ min: 1, max: 9 }), { minLength: 2, maxLength: 3 });
    const binder = fc.tuple(digits, fc.constantFrom("let", "chain", "case", "let*", "let* after another"), fc.boolean())
      .map(([values, form, nested]) => {
        const fan = `(superpose (${values.join(" ")}))`;
        const call = form === "let" ? `(let $v ${fan} (pair $v $v))`
          : form === "chain" ? `(chain ${fan} $v (pair $v $v))`
          : form === "case" ? `(case ${fan} (($v (pair $v $v))))`
          : form === "let*" ? `(let* (($v ${fan})) (pair $v $v))`
          : `(let* (($u 0) ($v ${fan})) (pair $v $v))`;
        return nested ? `(wrap ${call})` : call;
      });
    fc.assert(fc.property(binder, (source) => {
      const query = engine.parse(source);
      const answers = engine.evalStatus(query, space).filter((row) => row.status !== "empty").map((row) => row.answer);
      assert.ok(answers.length >= 2, source);
      for (const answer of answers) {
        const path = enginePath(engine, space, query, answer, 40);
        const jumped = path.filter((state) => state.kind === "answer").map((state) => text(state.atom));
        assert.deepEqual(jumped, [], `${source}: the walk jumped to ${text(answer)}`);
        assert.ok(sameAtom(path.at(-1)!.atom, answer), `${source}: the walk to ${text(answer)} ended at ${text(path.at(-1)!.atom)}`);
      }
    }), { seed: 927, numRuns: 40 });
  } finally { space.release(); engine.dispose(); }
});
