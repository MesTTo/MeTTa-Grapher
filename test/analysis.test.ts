/**
 * Purpose: the engine answers which equation applies to a call, and where every
 *   value in the answer came from, and it answers the same as the Python.
 * Assumes: `test/fixtures/analysis.json` is the input and
 *   `analysis-expected.json` what the Python answered for it.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MatcherUnavailable,
  bindingsOf,
  carriedOf,
  engineHeads,
  readerTokens,
  register,
  rewrites,
  sites,
} from "../src/analysis.js";
import { canonicalText } from "../src/canonical.js";
import { learnTokens, readerClasses, roleOf } from "../src/color.js";
import { open, text } from "../src/engine.js";

interface Fixtures {
  sites: { name: string; pattern: string; filled: string }[];
  rewrites: { name: string; call: string; equations: [string, string][] }[];
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));

const FIXTURES = read("analysis.json") as Fixtures;
const EXPECTED = read("analysis-expected.json") as {
  sites: Record<string, unknown>;
  rewrites: Record<string, unknown>;
  tokens: [string, string][];
};

const show = (site: readonly [unknown, unknown, readonly number[]]): unknown[] => [
  canonicalText(text(site[0])),
  canonicalText(text(site[1])),
  [...site[2]],
];

describe("asking the engine what one rewrite does", () => {
  let engine: Awaited<ReturnType<typeof open>>;

  before(async () => {
    engine = await open();
    register(engine);
  });

  after(() => {
    engine.dispose();
  });

  test("where every value in a filled pattern came from", () => {
    for (const each of FIXTURES.sites) {
      assert.deepEqual(
        sites(engine.parse(each.pattern), engine.parse(each.filled)).map(show),
        EXPECTED.sites[each.name],
        each.name,
      );
    }
  });

  test("which equations apply, and what they bound", () => {
    for (const each of FIXTURES.rewrites) {
      const equations = each.equations.map(
        ([lhs, rhs]) => [engine.parse(lhs), engine.parse(rhs)] as const,
      );
      assert.deepEqual(
        rewrites(engine, engine.parse(each.call), equations).map((r) => ({
          index: r.index,
          lhs: canonicalText(text(r.lhs)),
          rhs: canonicalText(text(r.rhs)),
          matched: canonicalText(text(r.matched)),
          contractum: canonicalText(text(r.contractum)),
          bindings: bindingsOf(r).map(show),
          carried: carriedOf(r).map(show),
        })),
        EXPECTED.rewrites[each.name],
        each.name,
      );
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
    // answer built in the analysis space would otherwise address pettagrapher's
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
    assert.doesNotMatch(text(found.contractum), /pettagrapher-analysis/);
  });

  test("what the engine's own reader calls a literal", () => {
    // Kept nowhere here: a program may teach the reader a new class with
    // `register-token!` and the drawing has to follow.
    assert.deepEqual(readerTokens(engine), EXPECTED.tokens);
  });

  /**
   * And the copy of them the palette ships.
   *
   * A browser cannot ask -- the classes come through `analysis.pl`, which needs
   * a path to mount -- so `color.ts` starts from a copy of the engine's answer
   * rather than from nothing. A copy goes stale silently, so this is where it
   * is checked: the palette's classes are what the engine says, or this fails
   * and names the difference.
   */
  test("the classes the palette ships are the ones the engine gives", () => {
    assert.deepEqual(
      [...readerClasses()].map(([pattern, constructor]) => [pattern, constructor]),
      readerTokens(engine),
    );
  });

  /**
   * And that the host can actually MATCH with them.
   *
   * The engine writes Prolog regular expressions and its string class opens
   * with `(?s)`, which JavaScript takes only as a flag on the whole expression.
   * Compiling it whole threw and the class was dropped without a word, so a
   * quoted string answered `symbol` here while the Python answered `string`
   * [measured 2026-09-06].
   */
  test("every class the engine gives is one this host can match with", () => {
    learnTokens(readerTokens(engine));
    assert.equal(roleOf('"hi"'), "string");
    assert.equal(roleOf('"a\nb"'), "string", "the class exists to match a newline");
    assert.equal(roleOf("42"), "number");
    assert.equal(roleOf("1.0e-9"), "number");
    // And what the engine's reader does NOT take as a number.
    assert.equal(roleOf("42."), "symbol");
    assert.equal(roleOf("0x10"), "symbol");
  });

  test("the engine's head surface, and what this host does not bridge to", () => {
    const heads = engineHeads(engine);

    assert.ok(heads.size > 200, `only ${heads.size} heads`);
    assert.equal(heads.get("collapse"), "control");
    // pymetta reports eleven more, every one a bridge to something a Python
    // host has: the eight `py-` operations, MORK's two, and `mm2-exec`. They
    // are drawn as plain symbols here.
    for (const absent of ["py-call", "py-list", "mork-flush", "mm2-exec"]) {
      assert.equal(heads.get(absent), undefined, `${absent} is bridged after all`);
    }
  });

  test("the refusal names the library rather than answering nothing reduces", () => {
    // A silently absent matcher would draw every program as a single jump to
    // its answer, which is the failure this whole channel exists to prevent.
    assert.ok(new MatcherUnavailable("x") instanceof Error);
    assert.equal(new MatcherUnavailable("x").name, "MatcherUnavailable");
  });
});
