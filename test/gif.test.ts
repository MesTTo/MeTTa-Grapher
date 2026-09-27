/**
 * Purpose: hold `stepPaces` to its contract: a step lasts its demand in morphs
 *   and is drawn over the frames that time holds, the whole run within its frame
 *   budget when it has one, with the frames the budget cannot give shared out
 *   by largest remainders; with none, as the canvas paces, every step gets what
 *   it asks for.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { stepPaces } from "../src/gif.js";

/** What each step asks for: one for a step with at most one hop, more for values that propagate. */
const demands = fc.array(fc.oneof(fc.constant(1), fc.double({ min: 1, max: 6, noNaN: true })), { maxLength: 60 });
const options = fc.record({
  morphMs: fc.integer({ min: 0, max: 2000 }),
  stepMs: fc.integer({ min: 1, max: 100 }),
  maxFrames: fc.oneof(fc.integer({ min: 61, max: 2000 }), fc.constant(Number.POSITIVE_INFINITY)),
  explicit: fc.option(fc.integer({ min: 1, max: 60 }), { nil: undefined }),
});
const asked = (demand: number, o: { morphMs: number; stepMs: number; explicit: number | undefined }): number =>
  Math.max(1, Math.floor((o.explicit ?? o.morphMs / o.stepMs) * demand + 0.5));

test("every step keeps its settled frame, the run stays within its budget, and a morph lasts its demand", () => {
  fc.assert(fc.property(demands, options, (wanted, o) => {
    const paces = stepPaces(wanted, o);
    assert.equal(paces.length, wanted.length);
    const total = paces.reduce((sum, pace) => sum + pace.drawings, 0);
    assert.ok(1 + total <= o.maxFrames, `${1 + total} frames in a budget of ${o.maxFrames}`);
    paces.forEach((pace, at) => {
      assert.ok(Number.isInteger(pace.drawings) && pace.drawings >= 1);
      assert.equal(pace.morphMs, o.morphMs * wanted[at]!);
    });
  }), { seed: 927, numRuns: 1000 });
});

test("a run within its budget gets what each step asks for, and one over it spends the budget to the last frame", () => {
  fc.assert(fc.property(demands, options, (wanted, o) => {
    const paces = stepPaces(wanted, o);
    const asks = wanted.map((demand) => asked(demand, o));
    const total = paces.reduce((sum, pace) => sum + pace.drawings, 0);
    if (asks.reduce((sum, count) => sum + count, 0) <= o.maxFrames - 1) {
      assert.deepEqual(paces.map((pace) => pace.drawings), asks);
    } else {
      assert.equal(total, o.maxFrames - 1);
      paces.forEach((pace, at) => assert.ok(pace.drawings <= asks[at]!, "no step gets more than it asked for"));
    }
  }), { seed: 927, numRuns: 1000 });
});

test("a step asking for more never gets fewer frames, and steps asking alike differ by at most one", () => {
  fc.assert(fc.property(demands, options, (wanted, o) => {
    const paces = stepPaces(wanted, o);
    const asks = wanted.map((demand) => asked(demand, o));
    for (let a = 0; a < paces.length; a++) {
      for (let b = 0; b < paces.length; b++) {
        if (asks[a]! > asks[b]!) assert.ok(paces[a]!.drawings >= paces[b]!.drawings, `step ${a} asked ${asks[a]} and got ${paces[a]!.drawings}, step ${b} asked ${asks[b]} and got ${paces[b]!.drawings}`);
        if (asks[a] === asks[b]) assert.ok(Math.abs(paces[a]!.drawings - paces[b]!.drawings) <= 1);
      }
    }
  }), { seed: 927, numRuns: 400 });
});

test("a step whose values propagate through three hops lasts three morphs and is drawn over three times the frames", () => {
  const [one, three] = stepPaces([1, 3], { morphMs: 550, stepMs: 20, maxFrames: 360 });
  assert.deepEqual(one, { drawings: 28, morphMs: 550 });
  assert.deepEqual(three, { drawings: 83, morphMs: 1650 });
});

test("a budget that cannot hold every settled state, or a step asking for less than one hop, is refused", () => {
  assert.throws(() => stepPaces([1, 1, 1], { maxFrames: 3 }), /cannot retain 4 semantic states/);
  assert.throws(() => stepPaces([0.5]), /at least 1/);
  assert.throws(() => stepPaces([Number.NaN]), /at least 1/);
});

test("a step asks for the length of its binding schedule: one hop-length, a stagger for each value set out behind another, and a length for each hop that waits for another to land, however many wait on it together", async () => {
  const { scheduleLength, DEFAULT_SUBSTITUTION_MOTION } = await import("../src/substitution.js");
  const hop = (sourceKey: string, targetKey: string, phase?: string) =>
    ({ variable: "$x", value: "3", sourceKey, targetKey, ...(phase === undefined ? {} : { phase }) }) as never;
  const other = (sourceKey: string, targetKey: string) =>
    ({ variable: "$y", value: "4", sourceKey, targetKey }) as never;
  const stagger = DEFAULT_SUBSTITUTION_MOTION.arrivalStagger;
  assert.equal(scheduleLength([], []), 1);
  assert.equal(scheduleLength([], [hop("a", "b")]), 1);
  assert.equal(scheduleLength([], [hop("a", "b"), hop("c", "d")]), 1 + stagger);
  // The second copy leaves the hole the first fills, so it waits for it.
  assert.equal(scheduleLength([], [hop("a", "b"), hop("b", "c")]), 2);
  // A binding and the holes it fills: every fill waits for the binding, and
  // they all leave together however many there are. Spaced by their place in
  // the rule, the fifth left 1.12 lengths in and the step took 2.4.
  assert.equal(scheduleLength([], [hop("a", "b"), ...["c", "d", "e", "f", "g"].map((hole) => hop("b", hole))]), 2);
  // Two variables, each bound and then filled: only the bindings are spaced.
  assert.equal(
    scheduleLength([], [hop("a", "b"), hop("b", "c"), other("p", "q"), other("q", "r"), other("q", "s")]),
    2 + stagger,
  );
  // A value already carried on the step before is in flight, not setting out.
  assert.equal(scheduleLength([hop("a", "b")], [hop("a", "b")]), 1);
  // A value read on the step before sets out now.
  assert.equal(scheduleLength([hop("a", "b", "source")], [hop("a", "b")]), 1);
});
