/**
 * Purpose: hold the substitution motion to its recorded answers, over cases that
 *   exercise every branch of it, and hold real runs in both lanes to binding a
 *   value once and then filling every other hole of its variable at once.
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
import { after, before, describe, test } from "node:test";
import { open } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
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

/** One step's hops, a list for each value: the call it left, the form it went into, its variable and itself. */
function byValue(records: readonly RouteRecord[]): RouteRecord[][] {
  const values = new Map<string, RouteRecord[]>();
  for (const record of records) {
    const key = JSON.stringify([record.cell, record.into ?? "", record.variable, record.value]);
    const held = values.get(key);
    if (held === undefined) values.set(key, [record]);
    else held.push(record);
  }
  return [...values.values()];
}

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

  test("an already-made hop bends against the live route", () => {
    assert.deepEqual(answers.trailArc, EXPECTED.trailArc);
  });

  test("a value binds its variable first, then fills every other hole of it at once", async () => {
    // It goes from the call into the one hole where it is bound, the head of an
    // equation or the pattern of a binder, and from there into every other hole
    // of its variable on one beat. Filling each hole from the one before drew
    // factorial's 0 travelling out of `(> 0 0)` into the multiplication.
    const programs = [
      (OPENING.find(([title]) => title.startsWith("Factorial")) as readonly [string, string])[1],
      (OPENING.find(([title]) => title.startsWith("Sequential and pattern")) as readonly [string, string])[1],
      "!(let $y (+ 1 2) (* $y (- $y 1)))",
      // `chain` is `let` with its pattern and value exchanged, so its first
      // hole is the pattern in its second place.
      "!(chain (+ 1 2) $y (chain (* $y 2) $z (+ $y (* $z $y))))",
    ];
    let fanned = 0;
    let local = 0;
    for (const source of programs) {
      const engine = await open();
      try {
        const run = runOf(programReduction(engine, engine.space("&fan-out"), source).frames);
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
            for (const hops of byValue(transfers)) {
              const where = `${lane} step ${step}, ${hops[0]!.variable} = ${hops[0]!.value}`;
              const holes = new Set(hops.map((hop) => hop.targetKey));
              const binds = hops.filter((hop) => !holes.has(hop.sourceKey));
              assert.equal(binds.length, 1, `${where}: ${binds.length} hops come from outside its holes`);
              const bind = binds[0]!;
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
      } finally {
        engine.dispose();
      }
    }
    assert.ok(fanned > 0, "no value filled two holes or more");
    assert.ok(local > 0, "no binder's value filled its body");
  });
});
