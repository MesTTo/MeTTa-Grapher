/**
 * Purpose: hold the settings layer to what it was recorded resolving and
 *   refusing.
 * Assumes: `fixtures/settings-expected.json` is what `settings-record.ts`
 *   answered when `npm run record` last ran [source: tools/record-fixtures.mjs,
 *   which writes every file a record module claims].
 * Guarantees: every case is compared as stored atoms, as the refusal it was
 *   answered with if any, and as the whole resolved policy, so a drift anywhere
 *   in this module fails here rather than in a picture [tested 2026-09-27T20:34:00+10:00:
 *   test/settings.test.ts].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import { G, Rational, exprOf, float, sym, type Atom, type MeTTa } from "tsmetta";
import { open, text } from "../src/engine.js";
import { DIRECTIVE_SPACE } from "../src/serialize.js";
import { DEFAULT_SUBSTITUTION_MOTION, type SubstitutionMotion } from "../src/substitution.js";
import {
  type GrapherSettings,
  DEFAULT_GRAPHER_SETTINGS,
  grapherSettings,
  overrideSettings,
  settingsFromSpace,
  settingsToJson,
} from "../src/settings.js";
import { CASES, settingsAnswer } from "./settings-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, unknown>>("settings-expected.json");

let engine: MeTTa;

before(async () => {
  engine = await open();
});

after(() => {
  engine.dispose();
});

describe("what a program's own equations decide", () => {
  Object.entries(CASES).forEach(([name, sources], index) => {
    test(name, () => {
      assert.deepEqual(settingsAnswer(engine, `&pg-settings-${index}`, sources), EXPECTED[name]);
    });
  });

  test("a settings space has to be a space name", () => {
    assert.throws(
      () => settingsFromSpace(engine, "mettagrapher"),
      /must be a MeTTa space name starting with &/,
    );
  });

  test("the space read by default is the one a program writes its settings to", () => {
    const space = engine.space(DIRECTIVE_SPACE);
    space.clear();
    try {
      space.add(engine.parse("(= (setting output width) 300)"));
      assert.equal(settingsFromSpace(engine).width, 300);
    } finally {
      space.clear();
    }
  });

  test("a space no program ever wrote to resolves to the defaults themselves", () => {
    assert.equal(
      settingsFromSpace(engine, "&pg-settings-never-written"),
      DEFAULT_GRAPHER_SETTINGS,
    );
  });

  test("a rational a program computes is the number it holds", () => {
    const name = "&pg-settings-rational";
    const space = engine.space(name);
    space.clear();
    try {
      engine.runStatus(
        "!(import! &self (library lib_math))\n(= (setting output scale) (math-rational 3 2))",
        space,
      );
      assert.equal(settingsFromSpace(engine, name).scale, 1.5);
    } finally {
      space.clear();
    }
  });

  /**
   * A number setting is read by the atom the engine answered, whatever its
   * kind: an integer, an integer past a double's exact range, a float written
   * whole or not, and a rational are numbers at their value, while a symbol
   * spelled like a number, a string, a boolean and an expression are refused
   * as not numbers. The values are built as atoms, so every kind reaches the
   * space without a library to compute it.
   */
  test("a number setting is the number MeTTa made, of every kind, and nothing spelled like one", () => {
    const name = "&pg-settings-number-kinds";
    const space = engine.space(name);
    // The camera release is read as a number with no upper bound, so every
    // number of at least 1 is answered as itself.
    const head = engine.parse("(setting animation camera-release)");
    const read = (value: Atom): number => {
      space.clear();
      space.add(exprOf([sym("="), head, value]));
      return settingsFromSpace(engine, name).cameraRelease;
    };
    const numbers: fc.Arbitrary<readonly [Atom, number]> = fc.oneof(
      fc.integer({ min: 1, max: 1_000_000 }).map((whole) => [G(whole), whole] as const),
      fc.bigInt({ min: 2n ** 53n + 1n, max: 2n ** 80n }).map((big) => [G(big), Number(big)] as const),
      fc.double({ min: 1, max: 1e6, noNaN: true }).map((real) => [float(real), real] as const),
      fc
        .tuple(fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 1, max: 10_000 }))
        .map(([top, bottom]) => [G(new Rational(top + bottom, bottom)), (top + bottom) / bottom] as const),
    );
    const others: fc.Arbitrary<Atom> = fc.oneof(
      fc.constantFrom(".5", "+.5", "0x10", "0b1", "0o7", "1_000", "Infinity").map((spelled) => sym(spelled)),
      fc.nat().map((whole) => sym(`${whole}.`)),
      fc.nat().map((whole) => sym(`.${whole}`)),
      fc.string().map((characters) => G(characters)),
      fc.boolean().map((truth) => G(truth)),
      fc.integer().map((whole) => exprOf([G(whole), G(whole)])),
    );
    try {
      fc.assert(
        fc.property(numbers, ([value, expected]) => {
          assert.equal(read(value), expected, text(value));
        }),
        { seed: 2609, numRuns: 150 },
      );
      fc.assert(
        fc.property(others, (value) => {
          assert.throws(() => read(value), {
            name: "TypeError",
            message: `(setting animation camera-release) must evaluate to a number, got ${text(value)}`,
          });
        }),
        { seed: 2609, numRuns: 150 },
      );
    } finally {
      space.clear();
    }
  });
});

describe("the bounds a resolved policy has to fall inside", () => {
  const refused: Record<string, unknown[]> = {
    width: [0, -1, 4097, 1.5, Number.NaN, Number.POSITIVE_INFINITY],
    scale: [0, -1, Number.NaN, Number.POSITIVE_INFINITY],
    minScale: [-1, 5, Number.NaN, Number.POSITIVE_INFINITY],
    maxStageGrowth: [0.5, 0, 99, Number.NaN],
    framesPerStep: [0, 361, 1.5],
    maxFrames: [0, 361],
    maxSteps: [0, 10_001],
    maxEvents: [0, 10_000_001],
    maxInferences: [0, 1_000_000_001],
    holdMs: [-1, 60_001, Number.NaN],
    stepMs: [0, 60_001, Number.NaN],
    morphMs: [-1, 60_001],
    cameraRelease: [0.5, 0, Number.NaN, Number.POSITIVE_INFINITY],
  };
  for (const [name, values] of Object.entries(refused)) {
    test(`${name} is refused by name`, () => {
      for (const value of values) {
        assert.throws(
          () => grapherSettings({ [name]: value } as Partial<GrapherSettings>),
          new RegExp(name),
          `${name}=${String(value)} was accepted`,
        );
      }
    });
  }

  test("the ends of a range are accepted, so a floor can be turned off", () => {
    assert.equal(grapherSettings({ minScale: 0 }).minScale, 0);
    assert.equal(grapherSettings({ maxStageGrowth: 1 }).maxStageGrowth, 1);
    assert.equal(grapherSettings({ holdMs: 0 }).holdMs, 0);
    assert.equal(grapherSettings({ framesPerStep: null }).framesPerStep, null);
  });

  test("a width that fits until it is scaled is refused for the scaled width", () => {
    assert.throws(() => grapherSettings({ width: 4000, scale: 2 }), /scaled width/);
    assert.equal(grapherSettings({ width: 4000, scale: 1 }).width, 4000);
  });

  test("a view is one of the ones there is a renderer for", () => {
    assert.throws(() => grapherSettings({ gifView: "sideways" as never }), /gifView/);
    assert.throws(() => grapherSettings({ editorView: "tree" as never }), /editorView/);
    for (const view of ["blocks", "graph", "side-by-side"] as const) {
      assert.equal(grapherSettings({ gifView: view }).gifView, view);
    }
  });

  /** A policy whose motion differs from the default's in the fields given. */
  const moving = (fields: Partial<SubstitutionMotion>): GrapherSettings =>
    grapherSettings({ substitutionMotion: { ...DEFAULT_SUBSTITUTION_MOTION, ...fields } });

  test("a substitution motion out of its range is refused by name", () => {
    // One field of each kind of range: a size that has to be there, a distance
    // that may be nothing, an opacity, a start that leaves time to happen, a
    // share a renderer divides by, and a count of samples.
    const refused: Partial<Record<keyof SubstitutionMotion, unknown[]>> = {
      strokeWidth: [0, -3, Number.NaN, Number.POSITIVE_INFINITY],
      curveDistanceRatio: [-0.01, Number.POSITIVE_INFINITY],
      routeOpacity: [-0.1, 1.5],
      targetGlowStart: [1, -0.1],
      enterFraction: [0, 1.01, -1],
      pathSamples: [1, 2.5, 0],
    };
    for (const [field, values] of Object.entries(refused)) {
      for (const value of values) {
        assert.throws(() => moving({ [field]: value }), new RegExp(`^RangeError: ${field} must be`), `${field}=${String(value)}`);
      }
    }
  });

  test("the ends a motion range includes are accepted", () => {
    const ends: Partial<SubstitutionMotion> = {
      curveDistanceRatio: 0,
      routeOpacity: 1,
      sourceOpacity: 0,
      targetGlowStart: 0,
      enterFraction: 1,
      pathSamples: 2,
      curveMinBend: 18,
      curveMaxBend: 18,
    };
    assert.deepEqual(moving(ends).substitutionMotion, { ...DEFAULT_SUBSTITUTION_MOTION, ...ends });
  });

  test("a minimum past its maximum, or a fan-out that closes before it opens, is refused", () => {
    assert.throws(() => moving({ curveMinBend: 19 }), /curveMinBend must be at most curveMaxBend, got 19 and 18/);
    assert.throws(() => moving({ arrowMinLength: 9 }), /arrowMinLength must be at most arrowMaxLength, got 9 and 8.5/);
    assert.throws(
      () => moving({ fanoutSplitStartRatio: 0.65 }),
      /fanoutSplitStartRatio must be less than fanoutSplitEndRatio, got 0.65 and 0.65/,
    );
  });
});

describe("explicit values over resolved ones", () => {
  test("nothing given changes nothing, and the same value comes back", () => {
    assert.equal(overrideSettings(DEFAULT_GRAPHER_SETTINGS), DEFAULT_GRAPHER_SETTINGS);
    assert.equal(
      overrideSettings(DEFAULT_GRAPHER_SETTINGS, { width: undefined }),
      DEFAULT_GRAPHER_SETTINGS,
    );
  });

  test("an override is checked like anything else", () => {
    assert.equal(overrideSettings(DEFAULT_GRAPHER_SETTINGS, { width: 900 }).width, 900);
    assert.throws(
      () => overrideSettings(DEFAULT_GRAPHER_SETTINGS, { width: 9000 }),
      /width/,
    );
  });

  test("null is a value here, which is how automatic is asked for", () => {
    // `null` asks for automatic, which is not the same as leaving the setting
    // out: an override of `null` replaces a value that was set.
    const eight = grapherSettings({ framesPerStep: 8 });
    assert.equal(overrideSettings(eight, { framesPerStep: null }).framesPerStep, null);
  });
});

describe("what the browser is handed", () => {
  test("the grouped names a program writes, and nothing else", () => {
    const json = settingsToJson(DEFAULT_GRAPHER_SETTINGS);
    assert.deepEqual(Object.keys(json).sort(), [
      "activationGlow",
      "animation",
      "editor",
      "evaluation",
      "output",
      "playback",
      "substitutionMotion",
    ].sort());
    const animation = json["animation"] as Record<string, unknown>;
    assert.equal((animation["progressCurve"] as number[]).length, 65);
    assert.equal((animation["settleCurve"] as number[]).length, 65);
  });
});
