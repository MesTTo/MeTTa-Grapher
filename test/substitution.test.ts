/**
 * Purpose: hold the substitution motion to its recorded answers, over cases that
 *   exercise every branch of it, and hold real runs in both lanes to binding a
 *   value once and then filling every other hole of its variable at once.
 *   And hold a hole to giving way behind its value's cover, by no more than
 *   a third a drawing, and open by its step's end (`giveWay`) [assumed
 *   2026-10-06T14:23:09+11:00, not run on this commit: node --test
 *   build/test/substitution.test.js].
 * Owns resources: one engine for the recorded cases, disposed in `after`, and
 *   one for each real run, disposed in that run's `finally` [source
 *   2026-09-27T12:03:02+10:00: test/substitution.test.ts `before`, `after`
 *   and the fan-out test].
 * Assumes: `fixtures/substitution.json` is the input and
 *   `fixtures/substitution-expected.json` what `substitution-record.ts` answered
 *   for it when `npm run record` last ran [tested 2026-09-27T12:01:45+10:00:
 *   every comparison here passed against the file that run rewrote at
 *   2026-09-27T11:40:54+10:00].
 */

import assert from "node:assert/strict";
import fc from "fast-check";
import { after, before, describe, test } from "node:test";
import { open } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { bindingGroups } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  GIVE_WAY_DRAWINGS,
  giveWay,
  interpolateSubstitutions,
  miniature,
  type RouteRecord,
} from "../src/substitution.js";
import { OPENING } from "../src/workspace/examples.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { readFixture } from "./fixture.js";
import {
  CASES,
  routed,
  substitutionAnswers,
  type RouteCase,
  type SubstitutionAnswers,
} from "./substitution-record.js";

const EXPECTED = readFixture<SubstitutionAnswers>("substitution-expected.json");

describe("carrying a value into an equation's holes", () => {
  // One engine for the suite, because the only thing asked of it here is
  // `parse`, which reads source and leaves nothing behind. A test that RUNS a
  // program gets its own, since a shared one carries the last program's atoms
  // into the next.
  let engine: Awaited<ReturnType<typeof open>>;
  let answers: SubstitutionAnswers;

  before(async () => {
    engine = await open();
    answers = substitutionAnswers(engine);
  });

  after(() => {
    engine.dispose();
  });

  test("a compound value is the little graph it is, and one atom is not", () => {
    // A token carrying `(S Z)` was a pill with the text `(S Z)` in it, and what
    // landed was two nodes joined by a line.
    assert.deepEqual(answers.miniature, EXPECTED.miniature);
    assert.equal(miniature(engine.parse("Z")), null);
  });

  test("a match's bindings read the same", () => {
    assert.deepEqual(answers.records, EXPECTED.records);
  });

  test("each value is routed from where it sat to the holes that take it", () => {
    assert.deepEqual(answers.geometry, EXPECTED.geometry);
  });

  test("a binding whose argument is not drawn produces no record at all", () => {
    // An arrow from an invented point claims a propagation the run never made.
    const missing = CASES.routes.find((each) => each.name === "origin not drawn");
    assert.ok(missing !== undefined);
    assert.deepEqual(routed(engine, missing), []);
  });

  test("the motion between two frames, at five points and both morph modes", () => {
    assert.deepEqual(answers.interpolated, EXPECTED.interpolated);
  });

  test("bindings set out one behind the next, not all on one beat", () => {
    // A rule binds its variables in the order they are read, so drawing them on
    // one beat says they happened at once when what happened was a sequence.
    const fanned = CASES.routes.find((each) => each.name === "fanned out") as RouteCase;
    const records = routed(engine, fanned);
    const first = records.map((r) => ({ ...r, phase: "source" }));
    const second = records.map((r) => ({ ...r, phase: "transfer" }));
    const early = interpolateSubstitutions(first, second, 0.2, DEFAULT_SUBSTITUTION_MOTION);

    assert.ok(records.length > 1, "the fixture propagates a value through several holes");
    assert.equal(early.length, 1, "only the first hop can be visible before it arrives");
    // Under way and not arrived: its arrow is being drawn, and it has not
    // landed. A hop travels only in the last third of its own time, after its
    // arrow and its destination, so this early it is still being drawn.
    assert.ok(early[0]!.reveal > 0 && early[0]!.progress < 1);
  });

  test("a value binds its variable first, then fills every other hole of it at once", async () => {
    // It goes from the call into the one hole where it is bound, the first of
    // its variable's holes as the term is written, which is in an equation's
    // head or a binder's pattern, and from there into every other hole of its
    // variable on one beat, leaving none out. Filling each hole from the one
    // before drew factorial's 0 travelling out of `(> 0 0)` into the
    // multiplication; a hole at the head of an expression, which the graph lane
    // drew folded into the expression's own node, was left out, and the value
    // entered at the next hole instead.
    const programs = [
      (OPENING.find(([title]) => title.startsWith("Factorial")) as readonly [string, string])[1],
      (OPENING.find(([title]) => title.startsWith("Sequential and pattern")) as readonly [string, string])[1],
      "!(let $y (+ 1 2) (* $y (- $y 1)))",
      // `chain` is `let` with its pattern and value exchanged, so its first
      // hole is the pattern in its second place.
      "!(chain (+ 1 2) $y (chain (* $y 2) $z (+ $y (* $z $y))))",
      // A lambda binds its parameters, the first of which stands at the head of
      // its parameter list, and a closure bound to a name travels into the head
      // of the call it makes.
      "!((|-> ($x $y) (+ $x (* $x $y))) 2 3)",
      "!(let $f (|-> ($x) (* $x 2)) ($f ($f 3)))",
      // A value taken from the head of an expression in the call, which the
      // graph lane draws folded into that expression's node.
      "(= (swap-head ($f $a)) ($a $f))\n!(swap-head (double 5))",
      // A rest pattern's run of siblings, which a defining rule takes out of
      // the call whole (src/rules.metta).
      "!(map-atom (1 2 3) $y (+ $y 1))",
    ];
    let fanned = 0;
    let local = 0;
    for (const source of programs) {
      const engine = await open();
      try {
        const semantic = programReduction(engine, engine.space("&fan-out"), source).frames;
        const run = runOf(semantic);
        const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
        assert.equal(plan.routed.length, run.frames.length);
        const lanes: readonly (readonly [string, (step: number) => readonly RouteRecord[]])[] = [
          ["graph", (step) => run.prepared[step]!.substitutions],
          ["blocks", (step) => plan.routed[step]!],
        ];
        for (const [lane, routes] of lanes) {
          for (let step = 1; step < run.frames.length; step += 1) {
            const first = routes(step - 1);
            const second = routes(step);
            const transfers = second.filter((record) => (record.phase ?? "transfer") === "transfer");
            // Every binding the frame says happened, so one drawn with no hop
            // at all is caught too.
            for (const group of bindingGroups(semantic[step]!)) {
              for (const binding of group.bindings) {
                const where = `${lane} step ${step}, ${binding.variable} = ${binding.value}`;
                const wanted = group.holes.filter((hole) => hole.variable === binding.variable);
                const hops = transfers.filter(
                  (hop) => hop.cell === group.from && hop.into === group.into && hop.variable === binding.variable,
                );
                // A run of none carries nothing: no sibling stands in the call
                // to leave, and the bind step fills its holes with the empty
                // list it projects to.
                if (binding.run === 0) {
                  assert.equal(hops.length, 0, `${where}: an empty run was carried`);
                  continue;
                }
                // A value a binder took into its pattern on the step before, a
                // lambda's argument or a case's key, already stands in its first
                // hole, so only its fills are hops, and they leave from there.
                const took = semantic[step - 1]!.kind === "reduce" && semantic[step - 1]!.lit.length > 0;
                const standing = took && !hops.some((hop) => hop.targetPath?.join() === wanted[0]?.path.join());
                assert.equal(hops.length, wanted.length - (standing ? 1 : 0), `${where}: ${hops.length} hops for ${wanted.length} holes`);
                if (hops.length === 0) continue;
                const holes = new Set(hops.map((hop) => hop.targetKey));
                const binds = hops.filter((hop) => !holes.has(hop.sourceKey));
                if (standing) {
                  const from = new Set(hops.map((hop) => hop.sourceKey));
                  assert.equal(from.size, 1, `${where}: its fills leave from ${from.size} places`);
                  for (let tick = 0; tick <= 20; tick += 1) {
                    const drawn = interpolateSubstitutions(first, second, tick / 20);
                    const moving = new Set(hops.map((hop) =>
                      drawn.find((placement) => placement.sourceKey === hop.sourceKey && placement.targetKey === hop.targetKey)?.progress ?? 0));
                    assert.ok(moving.size <= 1, `${where}, at ${tick / 20}: its fills stand at ${[...moving].join(", ")}`);
                  }
                  if (hops.length > 1) fanned += 1;
                  local += 1;
                  continue;
                }
                assert.equal(binds.length, 1, `${where}: ${binds.length} hops come from outside its holes`);
                const bind = binds[0]!;
                assert.deepEqual(bind.targetPath, wanted[0]!.at ?? wanted[0]!.path, `${where}: the value enters at a hole other than its first`);
                const fills = hops.filter((hop) => hop !== bind);
                for (const fill of fills) {
                  assert.equal(fill.sourceKey, bind.targetKey, `${where}: a hole is filled from another fill`);
                }
                if (fills.length > 1) fanned += 1;
                if (fills.length > 0 && bind.cell === bind.into) local += 1;
                for (let tick = 0; tick <= 20; tick += 1) {
                  const drawn = interpolateSubstitutions(first, second, tick / 20);
                  const progress = (hop: RouteRecord): number =>
                    drawn.find((placement) => placement.sourceKey === hop.sourceKey && placement.targetKey === hop.targetKey)
                      ?.progress ?? 0;
                  const moving = new Set(fills.map(progress));
                  assert.ok(moving.size <= 1, `${where}, at ${tick / 20}: its fills stand at ${[...moving].join(", ")}`);
                  if (fills.length > 0 && progress(fills[0]!) > 0) {
                    assert.equal(progress(bind), 1, `${where}, at ${tick / 20}: a fill set out before the binding landed`);
                  }
                }
              }
            }
          }
        }
      } finally {
        engine.dispose();
      }
    }
    assert.ok(fanned > 0, "no value filled two holes or more");
    assert.ok(local > 0, "no binder's value filled its body");
  });
});

/** How far a hole has given way at each of a step's drawings, the last settled, under a cover drawn at each (0 before the step). */
function givenWay(covers: readonly number[]): number[] {
  const at = (drawing: number): number => drawing < 0 ? 0 : covers[drawing]!;
  return covers.map((_, drawing) => giveWay(Array.from({ length: GIVE_WAY_DRAWINGS }, (_, back) => at(drawing - back)), covers.length - 1 - drawing));
}

test("a hole gives way behind its cover, by a third a drawing at most, and is open by its step's end", () => {
  fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: GIVE_WAY_DRAWINGS, maxLength: 40 }), (shares) => {
    // A cover only grows as a copy comes in over its hole.
    const covers = [...shares].sort((a, b) => a - b);
    const opened = givenWay(covers);
    opened.forEach((share, drawing) => {
      const before = drawing === 0 ? 0 : opened[drawing - 1]!;
      assert.ok(share >= before && share - before <= 1 / GIVE_WAY_DRAWINGS + 1e-12, `drawing ${drawing}: ${before} to ${share}`);
      // Ahead of its cover only where it has to be, to be open by the step's end.
      const left = covers.length - 1 - drawing;
      assert.ok(share <= Math.max(covers[drawing]!, 1 - left / GIVE_WAY_DRAWINGS) + 1e-12, `drawing ${drawing}: ${share} over a cover of ${covers[drawing]}`);
    });
    assert.equal(opened.at(-1), 1);
  }), { seed: 20261001, numRuns: 500 });
  // Covered within one drawing in the middle of its step, a hole gives way
  // under the landed copy over the drawings after; a cover growing slowly is
  // followed as it is.
  assert.deepEqual(givenWay([0, 0, 1, 1, 1, 1, 1, 1]).map((share) => Math.round(share * 3) / 3), [0, 0, 1 / 3, 2 / 3, 1, 1, 1, 1]);
  assert.deepEqual(givenWay([0, .1, .3, .5, .7, .9, 1, 1, 1, 1]), [0, .1, .3, .5, .7, .9, 1, 1, 1, 1]);
});
