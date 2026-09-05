/**
 * Purpose: the timing laws are the ones the Python compiled, and a law a
 *   program states is read from the engine rather than assumed.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { open } from "../src/engine.js";
import {
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  ProgressCurve,
  SETTLE_OVERSHOOT,
  SettleCurve,
  compileProgressCurve,
  compileSettleCurve,
} from "../src/motion.js";

describe("how a step is timed", () => {
  test("both laws start at exactly 0 and end at exactly 1", () => {
    for (const curve of [DEFAULT_PROGRESS_CURVE, DEFAULT_SETTLE_CURVE]) {
      assert.equal(curve.at(0), 0);
      assert.equal(curve.at(1), 1);
    }
  });

  test("the progress law never moves backwards", () => {
    let previous = -Infinity;
    for (let at = 0; at <= 1; at += 1 / 128) {
      const now = DEFAULT_PROGRESS_CURVE.at(at);
      assert.ok(now >= previous - 1e-9, `went backwards at ${at}`);
      previous = now;
    }
  });

  test("the settle law overshoots once, by about a twentieth", () => {
    // A form that moves arrives with give in it rather than stopping dead.
    const peak = Math.max(...DEFAULT_SETTLE_CURVE.samples);
    assert.ok(peak > 1.04 && peak < 1.05, `overshot to ${peak}`);
    assert.ok(peak < 1 + SETTLE_OVERSHOOT);
  });

  test("a progress law that goes backwards is refused", () => {
    assert.throws(() => new ProgressCurve([0, 0.7, 0.2, 1]), /must not move backwards/);
  });

  test("a settle law may pass 1, and a progress law may not", () => {
    assert.doesNotThrow(() => new SettleCurve([0, 1.2, 1]));
    assert.throws(() => new ProgressCurve([0, 1.2, 1]), /must be from 0 to 1/);
  });

  test("a program that states its own law has that law compiled from the engine", async () => {
    const engine = await open();
    try {
      const policy = "&pettagrapher-motion-test";
      engine.space(policy).add(engine.parse("(= (animation-progress $t) (* $t $t))"));
      const stated = compileProgressCurve(engine, policy);

      assert.equal(stated.at(0.5), 0.25);
      assert.notDeepEqual(stated.samples, DEFAULT_PROGRESS_CURVE.samples);
      // And a space that states nothing keeps the default.
      assert.deepEqual(
        compileSettleCurve(engine, policy).samples,
        DEFAULT_SETTLE_CURVE.samples,
      );
    } finally {
      engine.dispose();
    }
  });
});
