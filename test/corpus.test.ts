/**
 * Purpose: the corpus index names every program and every head it offers, and
 *   names them the same way twice.
 * Assumes: `fixtures/corpus/` is a corpus built to reach every case `scan`
 *   decides, and `examples/` holds both shipped and excluded lessons [assumed
 *   2026-09-27T12:07:34+10:00: its directories were written for the cases the
 *   tests below name; nothing measures which of scan's branches they reach].
 * Owns resources: the directory suite disposes its engine in `after`; the
 *   completion probe disposes its engine in `finally` [source
 *   2026-09-29T01:38:27+10:00: test/corpus.test.ts engine.dispose].
 */

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { sep } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, test } from "node:test";
import { bySlug, read, scan, summary, type Example } from "../src/corpus.js";
import { completionsFor, knownSymbols, STDLIB } from "../src/completions.js";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { restored } from "../src/reduce-isolation.js";
import { completionAnswers } from "./completions-record.js";
import { readFixture } from "./fixture.js";

/** The corpus committed beside the tests, and the repository's own examples. */
const CORPUS = fileURLToPath(new URL("./fixtures/corpus/", import.meta.url));
const EXAMPLES = fileURLToPath(new URL("../../examples/", import.meta.url));

describe("indexing a directory of programs", () => {
  let engine: Awaited<ReturnType<typeof open>>;
  let examples: Example[];

  before(async () => {
    engine = await open();
    examples = await scan(engine, CORPUS);
  });

  after(() => {
    engine.dispose();
  });

  test("every program is listed in code point order, and a _fixtures directory is not", () => {
    // U+E000 comes before U+1D518 by code point and after it by UTF-16 unit,
    // so the last two slugs are in this order only if paths sort by code point.
    assert.deepEqual(
      examples.map((each) => each.slug),
      [
        "a-root.metta",
        "ch01-basics/01-facts.metta",
        "ch01-basics/02-defines-only.metta",
        "ch01-basics/03-unbalanced.metta",
        "ch02-control/nested/05-branch.metta",
        "ch03-order/.metta",
        "ch03-order/\u{1d518}.metta",
      ],
    );
  });

  test("a chapter is the whole directory a program sits in, and empty at the root", () => {
    assert.deepEqual(
      examples.map((each) => [each.chapter, each.name]),
      [
        ["", "a-root.metta"],
        ["ch01-basics", "01-facts.metta"],
        ["ch01-basics", "02-defines-only.metta"],
        ["ch01-basics", "03-unbalanced.metta"],
        ["ch02-control/nested", "05-branch.metta"],
        ["ch03-order", ".metta"],
        ["ch03-order", "\u{1d518}.metta"],
      ],
    );
  });

  test("a head reads as the claim it is about, not the assertion around it", () => {
    // `!(test (fact 5) 120)` is a program about `(fact 5)`; an author's own
    // variable keeps the name it was written with.
    const facts = bySlug(examples, "ch01-basics/01-facts.metta");
    assert.deepEqual(facts.heads, ["(fact 5)", "(match &self (parent $who bob) $who)"]);
    assert.equal(facts.refusal, null);
    assert.deepEqual(bySlug(examples, "a-root.metta").heads, ["(double 21)"]);
  });

  test("heads are counted over the program's own forms, as the walk counts its calls", () => {
    // A configuration write is not the program, so its `!` does not mark the
    // program, and a `(style ...)` block is not a form of it at all: `(f 3)` is
    // the one head, and the walk runs it as the one call.
    const path = fileURLToPath(
      new URL("./fixtures/corpus/ch01-basics/_fixtures/06-configured.metta", import.meta.url),
    );
    const configured = read(engine, path, "ch01-basics/_fixtures/06-configured.metta");
    assert.deepEqual(configured.heads, ["(f 3)"]);
    assert.equal(configured.refusal, null);
    const space = engine.space("&pg-corpus-walk");
    try {
      const run = restored(engine, space, () => programReduction(engine, space, configured.source));
      assert.deepEqual(run.answers.map((answer) => text(answer)), ["6"]);
    } finally {
      space.release();
    }
  });

  test("a program that cannot be read, parsed or reduced carries its refusal", () => {
    const missing = read(engine, "/nowhere.metta", "nowhere.metta");
    assert.match(missing.refusal ?? "", /ENOENT|no such file/i);
    assert.equal(
      bySlug(examples, "ch01-basics/02-defines-only.metta").refusal,
      "the program only defines, so it has no head to reduce",
    );
    const unbalanced = bySlug(examples, "ch01-basics/03-unbalanced.metta");
    assert.ok(unbalanced.refusal !== null && unbalanced.refusal.length > 0);
    assert.deepEqual(unbalanced.heads, []);
  });

  test("every shipped or excluded example indexes with a head and no refusal", async () => {
    const offered = await scan(engine, EXAMPLES);
    const files = readdirSync(EXAMPLES, { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".metta")).map((name) => name.split(sep).join("/"));
    assert.deepEqual(offered.map(({ slug }) => slug).sort(), files.sort());
    for (const one of offered) {
      assert.equal(one.refusal, null, one.slug);
      assert.ok(one.heads.length > 0, `${one.slug} offers no head`);
    }
  });

  test("the index says the same thing twice", async () => {
    // A variable the ENGINE named is numbered by how much work the process has
    // done, so an index that carried those numbers would depend on how many
    // programs were scanned before this one.
    const again = await scan(engine, CORPUS);
    assert.deepEqual(again.map((each) => each.heads), examples.map((each) => each.heads));
  });

  test("a summary carries what a sidebar shows and not the source", () => {
    const one = summary(examples[0] as Example);
    assert.deepEqual(Object.keys(one).sort(), ["chapter", "heads", "name", "refusal", "slug"]);
    assert.equal(typeof one["heads"], "number");
  });

  test("an unknown slug is refused by name", () => {
    assert.throws(() => bySlug(examples, "nothing/here.metta"), /nothing\/here\.metta/);
  });
});

describe("completing a name", () => {
  test("the recorded completions, over sixteen prefixes at three limits", () => {
    assert.deepEqual(
      completionAnswers(),
      readFixture<Record<string, string[]>>("completions-expected.json"),
    );
  });

  test("ranked by kind of match, then by length, then by the alphabet", () => {
    // `sealed` beats `collapse` at the same score because it is shorter, which
    // is what puts the likely answer first.
    assert.deepEqual(completionsFor("le", { limit: 3 }), ["let", "let*", "sealed"]);
    assert.deepEqual(completionsFor("", {}), []);
    assert.deepEqual(completionsFor("if", { limit: 0 }), []);
    assert.throws(() => completionsFor("if", { limit: -1 }), /non-negative/);
  });

  test("a name the caller knows ranks beside the standard forms", () => {
    assert.deepEqual(completionsFor("fac", { names: ["fact", "factorial"], limit: 2 }), [
      "fact",
      "factorial",
    ]);
  });

  test("the symbols a space holds are offered too", async () => {
    const engine = await open();
    try {
      const space = "&mettagrapher-completion-test";
      engine.space(space).add(engine.parse("(mysteriousThing 1)"));

      assert.ok(knownSymbols(engine, space).has("mysteriousThing"));
      assert.deepEqual(
        completionsFor("myst", { space: { engine, name: space }, limit: 1 }),
        ["mysteriousThing"],
      );
    } finally {
      engine.dispose();
    }
  });

  test("the standard forms are the ones a program reaches for", () => {
    for (const name of ["if", "match", "superpose", "collapse", "&self"]) {
      assert.ok(STDLIB.includes(name), `${name} is not offered`);
    }
  });
});
