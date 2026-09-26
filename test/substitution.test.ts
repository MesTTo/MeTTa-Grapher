/**
 * Purpose: hold the substitution motion to its recorded answers, over cases that
 *   exercise every branch of it.
 * Assumes: `fixtures/substitution.json` is the input and
 *   `fixtures/substitution-expected.json` what `substitution-record.ts` answered
 *   for it when `npm run record` last ran.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { open } from "../src/engine.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  interpolateSubstitutions,
  miniature,
} from "../src/substitution.js";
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

  test("an already-made hop bends against the live route", () => {
    assert.deepEqual(answers.trailArc, EXPECTED.trailArc);
  });
});
