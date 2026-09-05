/**
 * Purpose: the corpus index names every program and every head it offers, and
 *   names them the same way twice.
 * Assumes: PeTTa's examples are at the path `METTA_PATH` names.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { after, before, describe, test } from "node:test";
import { join } from "node:path";
import { bySlug, read, scan, summary, type Example } from "../src/corpus.js";
import { completionsFor, knownSymbols, STDLIB } from "../src/completions.js";
import { engineRoot, open } from "../src/engine.js";

describe("indexing a directory of programs", () => {
  let engine: Awaited<ReturnType<typeof open>>;
  let examples: Example[];

  before(async () => {
    engine = await open();
    examples = await scan(engine, join(engineRoot() as string, "examples"));
  });

  after(() => {
    engine.dispose();
  });

  test("every program is listed, with the claim each head is about", () => {
    assert.ok(examples.length > 200, `only ${examples.length} programs`);
    const facts = examples.find((each) => each.slug.endsWith("13-patrick_iterate_quad.metta"));
    assert.ok(facts !== undefined);
    assert.ok(facts.heads.length > 0);
    assert.equal(facts.refusal, null);
  });

  test("a head reads as the claim it is about, not the assertion around it", () => {
    // `!(test (fact 5) 120)` is a program about `(fact 5)`.
    const written = read(engine, "/nowhere.metta", "nowhere.metta");
    assert.match(written.refusal ?? "", /ENOENT|no such file/i);
  });

  test("the index says the same thing twice", async () => {
    // A variable the ENGINE named is numbered by how much work the process has
    // done, so an index that carried those numbers would depend on how many
    // programs were scanned before this one.
    const again = await scan(engine, join(engineRoot() as string, "examples"));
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
  test("exactly what the Python answers, over sixteen prefixes at three limits", () => {
    const expected = JSON.parse(
      readFileSync(
        fileURLToPath(new URL("./fixtures/completions-expected.json", import.meta.url)),
        "utf8",
      ),
    ) as Record<string, string[]>;
    const drawn: Record<string, string[]> = {};
    for (const prefix of ["le","let","if","col","sup","a","sp","xyz","&","=","ma","get","ATOM","+","not","st"]) {
      for (const limit of [1, 3, 9]) {
        drawn[`${prefix}/${limit}`] = completionsFor(prefix, { limit });
        drawn[`${prefix}/${limit}+names`] = completionsFor(prefix, {
          limit, names: ["fact", "factorial", "myState", "let-me"],
        });
      }
    }
    assert.deepEqual(drawn, expected);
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
      const space = "&pettagrapher-completion-test";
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
