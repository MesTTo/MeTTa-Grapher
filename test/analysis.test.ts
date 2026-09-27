/**
 * Purpose: the engine answers which equation applies to a call, and where every
 *   value in the answer came from, and it answers as recorded.
 * Assumes: `fixtures/analysis.json` is the input and
 *   `fixtures/analysis-expected.json` what `analysis-record.ts` answered for it
 *   when `npm run record` last ran [tested 2026-09-27T12:10:05+10:00: every comparison here
 *   passed against the file, which npm run record left unchanged at
 *   2026-09-27T11:40:54+10:00].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import { Grounded } from "tsmetta";
import {
  MatcherUnavailable,
  engineHeads,
  readerTokens,
  rewrites,
} from "../src/analysis.js";
import { learnTokens, roleOf } from "../src/color.js";
import { numberOf, open, text } from "../src/engine.js";
import { CASES, analysisAnswers, shownClasses, type AnalysisAnswers } from "./analysis-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<AnalysisAnswers>("analysis-expected.json");

/** A MeTTa string literal holding `value`, escaped the way the reader decodes one. */
const mettaString = (value: string): string =>
  `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

describe("asking the engine what one rewrite does", () => {
  let engine: Awaited<ReturnType<typeof open>>;
  let answers: AnalysisAnswers;

  before(async () => {
    engine = await open();
    answers = analysisAnswers(engine);
  });

  after(() => {
    engine.dispose();
  });

  test("where every value in a filled pattern came from", () => {
    for (const each of CASES.sites) {
      assert.deepEqual(answers.sites[each.name], EXPECTED.sites[each.name], each.name);
    }
  });

  test("which equations apply, and what they bound", () => {
    for (const each of CASES.rewrites) {
      assert.deepEqual(answers.rewrites[each.name], EXPECTED.rewrites[each.name], each.name);
    }
  });

  test("an equation the engine declines produces no rewrite at all", () => {
    // Not a guess and not a refusal: the matcher answers nothing, and the
    // engine says `empty` rather than handing the call back.
    const declined = rewrites(engine, engine.parse("(other 1)"), [
      [engine.parse("(fact $n)"), engine.parse("(* $n 1)")],
    ]);

    assert.deepEqual(declined, []);
  });

  test("a space handle comes back as the one the question carried", () => {
    // `&self` is a HANDLE whose name is the space it is rendered in, so an
    // answer built in the analysis space would otherwise address MeTTaGrapher's
    // own space and the walk would ask it a question only the program's space
    // can answer.
    const [found] = rewrites(engine, engine.parse("(children-of tom)"), [
      [
        engine.parse("(children-of $p)"),
        engine.parse("(match &self (parent $p $c) $c)"),
      ],
    ]);

    assert.ok(found !== undefined);
    assert.match(text(found.contractum), /&self/);
    assert.doesNotMatch(text(found.contractum), /mettagrapher-analysis/);
  });

  test("what the engine's own reader calls a literal", () => {
    // Kept nowhere here: a program may teach the reader a new class with
    // `register-token!` and the drawing has to follow.
    assert.deepEqual(answers.tokens, EXPECTED.tokens);
  });

  /**
   * In the order the reader tries them, since the reader takes the first class
   * that matches: a program's classes newest first, then the shipped ones.
   *
   * The source string `"\\d+"` is the pattern `\d+`, one backslash, and that is
   * the pattern a matcher has to be handed: read off the printed string, it
   * came back with two.
   */
  test("the engine's reader classes come back in the order the reader tries them", () => {
    try {
      engine.runStatus('!(register-token! "[0-9]+" nat)');
      engine.runStatus(`!(register-token! ${mettaString("\\d+")} digits)`);
      assert.deepEqual(shownClasses(readerTokens(engine)), [
        ["\\d+", "digits", "custom"],
        ["[0-9]+", "nat", "custom"],
        ...(EXPECTED.tokens as unknown[]),
      ]);
      // Registering a pattern again puts it first again, as the reader tries it.
      engine.runStatus('!(register-token! "[0-9]+" nat)');
      assert.deepEqual(
        readerTokens(engine).slice(0, 2).map(([pattern]) => pattern),
        ["[0-9]+", "\\d+"],
      );
    } finally {
      engine.runStatus('!(unregister-token! "[0-9]+")');
      engine.runStatus(`!(unregister-token! ${mettaString("\\d+")})`);
    }
    assert.deepEqual(shownClasses(readerTokens(engine)), EXPECTED.tokens);
  });

  /**
   * The palette against the reader itself. For generated tokens, under
   * generated program classes, a token is a number or a string to `roleOf`
   * exactly when the engine's own parse makes it one: a shipped class makes the
   * literal, a program's class builds `(constructor "token")` whatever it is
   * called, and the first class that matches decides.
   */
  test("the palette reads a token as the engine's reader does, a program's classes included", () => {
    const patterns = [
      "[0-9]+",
      "\\d+",
      "0x[0-9a-f]+",
      "#[0-9a-f]+",
      "[a-f]+",
      "-?[0-9]+[.]",
      "[0-9]+e[0-9]+",
      '"[a-z]*"',
    ];
    const classes = fc.array(
      fc.tuple(fc.constantFrom(...patterns), fc.constantFrom("nat", "number", "string", "hex")),
      { maxLength: 3 },
    );
    const tokens = fc.array(
      fc.oneof(
        fc.integer().map(String),
        fc.double({ noNaN: true, noDefaultInfinity: true }).map(String),
        fc.stringMatching(/^[-+]?[0-9]{0,3}[.]?[0-9]{0,3}([eE][-+]?[0-9]{1,2})?$/).filter((one) => one !== ""),
        fc.stringMatching(/^(0x|#)[0-9a-f]{1,4}$/),
        fc.stringMatching(/^[a-f]{1,4}$/),
        fc.stringMatching(/^"[a-z ]{0,4}"$/),
      ),
      { minLength: 1, maxLength: 12 },
    );
    const literal = (role: string): string | null =>
      role === "number" || role === "string" ? role : null;
    try {
      fc.assert(
        fc.property(classes, tokens, (registered, written) => {
          try {
            for (const [pattern, constructor] of registered) {
              engine.runStatus(`!(register-token! ${mettaString(pattern)} ${constructor})`);
            }
            learnTokens(readerTokens(engine));
            for (const token of written) {
              const read = engine.parse(token);
              const made =
                numberOf(read) !== null
                  ? "number"
                  : read instanceof Grounded && typeof read.value === "string"
                    ? "string"
                    : null;
              assert.equal(
                literal(roleOf(token)),
                made,
                `${token} reads as ${text(read)} under ${JSON.stringify(registered)}`,
              );
            }
          } finally {
            for (const [pattern] of registered) {
              engine.runStatus(`!(unregister-token! ${mettaString(pattern)})`);
            }
          }
        }),
        { seed: 2609, numRuns: 120 },
      );
    } finally {
      learnTokens(readerTokens(engine));
    }
    assert.deepEqual(shownClasses(readerTokens(engine)), EXPECTED.tokens);
  });

  /**
   * And that the host can actually MATCH with them.
   *
   * The engine writes Prolog regular expressions and its string class opens
   * with `(?s)`, which JavaScript takes only as a flag on the whole expression.
   * Compiling it whole threw and the class was dropped without a word, so a
   * quoted string answered `symbol` rather than `string`
   * [measured 2026-09-06].
   */
  test("every class the engine gives is one this host can match with", () => {
    learnTokens(readerTokens(engine));
    assert.equal(roleOf('"hi"'), "string");
    assert.equal(roleOf('""'), "string");
    assert.equal(roleOf('"a b"'), "string");
    assert.equal(roleOf('"a\nb"'), "string", "the class exists to match a newline");
    assert.equal(roleOf("42"), "number");
    assert.equal(roleOf("-3"), "number");
    assert.equal(roleOf("1.5"), "number");
    assert.equal(roleOf("1.0e-9"), "number");
    // And what the engine's reader does NOT take as a number.
    assert.equal(roleOf("42."), "symbol");
    assert.equal(roleOf("0x10"), "symbol");
  });

  test("the engine's head surface", () => {
    const heads = engineHeads(engine);

    assert.ok(heads.size > 200, `only ${heads.size} heads`);
    assert.equal(heads.get("collapse"), "control");
  });

  test("the refusal names the library rather than answering nothing reduces", () => {
    // A silently absent matcher would draw every program as a single jump to
    // its answer, which is the failure this whole channel exists to prevent.
    assert.ok(new MatcherUnavailable("x") instanceof Error);
    assert.equal(new MatcherUnavailable("x").name, "MatcherUnavailable");
  });
});
