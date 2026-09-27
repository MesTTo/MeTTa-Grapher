/**
 * Purpose: the timing laws are the written ones, and a law a program states is
 *   read from the engine rather than assumed.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { open } from "../src/engine.js";
import {
  CURVE_SAMPLE_COUNT,
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  ProgressCurve,
  SETTLE_OVERSHOOT,
  SettleCurve,
  compileProgressCurve,
  compileSettleCurve,
  dampedSpring,
} from "../src/motion.js";

describe("how a step is timed", () => {
  test("both laws start at exactly 0 and end at exactly 1", () => {
    for (const curve of [DEFAULT_PROGRESS_CURVE, DEFAULT_SETTLE_CURVE]) {
      assert.equal(curve.at(0), 0);
      assert.equal(curve.at(1), 1);
    }
  });

  test("the written settle samples are the law they say they are", () => {
    // The samples are written out rather than derived, because `Math.exp` is not
    // correctly rounded: ECMA-262 leaves its precision to the implementation, so
    // two engines can disagree in the last place and put two different curves in
    // two payloads of the same program. This holds the table to the law, so it
    // cannot drift from what it claims to be; the tolerance is a few of those
    // last places.
    // [source: https://tc39.es/ecma262/#sec-math.exp, "implementation-approximated"]
    for (let index = 0; index < CURVE_SAMPLE_COUNT; index += 1) {
      const amount = index / (CURVE_SAMPLE_COUNT - 1);
      const written = DEFAULT_SETTLE_CURVE.samples[index] as number;
      assert.ok(
        Math.abs(written - dampedSpring(amount)) <= 8 * Number.EPSILON,
        `sample ${index} is ${written}, and the law says ${dampedSpring(amount)}`,
      );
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
      const policy = "&mettagrapher-motion-test";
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

  test("a law's answer is a number only where MeTTa made one", async () => {
    // Read by the atom's kind, not its spelling: a rational from `lib_math` is
    // the number it holds, and `.5` and `0x0` are symbols to the MeTTa reader
    // whatever `Number()` would make of their text.
    const engine = await open();
    try {
      const stated = (name: string, body: string) => {
        const policy = `&mettagrapher-motion-${name}`;
        engine.runStatus(
          `!(import! &self (library lib_math))\n(= (animation-progress $t) ${body})`,
          engine.space(policy),
        );
        return () => compileProgressCurve(engine, policy);
      };

      const half = stated("rational", "(if (== $t 0) 0 (if (== $t 1) 1 (math-rational 1 2)))")();
      assert.equal(half.at(0.5), 0.5);
      assert.throws(
        stated("dot", "(if (== $t 0) 0 (if (== $t 1) 1 .5))"),
        /\(animation-progress 0\.015625\) must answer a finite number, got \.5$/,
      );
      assert.throws(
        stated("hex", "(if (== $t 0) 0x0 $t)"),
        /\(animation-progress 0\) must answer a finite number, got 0x0$/,
      );
    } finally {
      engine.dispose();
    }
  });
});
