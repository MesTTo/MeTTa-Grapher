/**
 * Purpose: hold the request checks to what they were recorded answering and
 *   refusing.
 * Assumes: `fixtures/requests-expected.json` is what `requests-record.ts`
 *   answered when `npm run record` last ran.
 * Guarantees: every request in the record is compared by what it answered or by
 *   the message it was refused with, and the two bounds a mapper request lives
 *   inside are checked at their edges rather than only in the middle.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import {
  MAX_MAPPER_FUNCTIONS,
  MAX_MAPPER_NODES,
  exampleDirectory,
  mapperRequest,
  strictJson,
} from "../src/requests.js";
import { CASES, requestAnswers } from "./requests-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<
  Record<string, Record<string, { error: string | null; value?: unknown }>>
>("requests-expected.json");

let engine: MeTTa;
let answers: Record<string, unknown>;

before(async () => {
  engine = await open();
  answers = requestAnswers(engine);
});

after(() => {
  engine.dispose();
});

describe("what the editor may ask for", () => {
  for (const section of [
    "json",
    "source",
    "trace",
    "example",
    "empty",
    "mapper",
    "numbers",
    "directives",
  ] as const) {
    test(section, () => {
      assert.deepEqual(answers[section], EXPECTED[section]);
    });
  }
});

describe("what the checks promise whatever they are given", () => {
  test("a field written twice is refused however it is spelled", () => {
    // `JSON.parse` collapses a duplicate to its last value before any reviver
    // sees it, so this is read off the text; these are the shapes that reading
    // has to get right.
    for (const body of [
      '{"a":1,"a":2}',
      '{"a" : 1 , "a" : 2}',
      '{"a\\u0062":1,"ab":2}',
      '{"outer":{"a":1,"a":2}}',
      '{"list":[{"a":1,"a":2}]}',
      '{"a:b":1,"a:b":2}',
    ]) {
      assert.throws(() => strictJson(body), /duplicate JSON field/, body);
    }
  });

  test("a colon inside a string is not a field, and a brace inside one is not an object", () => {
    for (const body of [
      '{"a":"b:c","d":"e"}',
      '{"a":"{\\"x\\":1}","x":2}',
      '{"a":"}","b":1}',
      '{"a":"\\\\","b":1}',
    ]) {
      assert.doesNotThrow(() => strictJson(body), body);
    }
  });

  test("a mapper request is bounded at both ends", () => {
    const source = "(= (heat $x) 1)";
    const many = (count: number): string[] => Array.from({ length: count }, () => "heat");
    assert.doesNotThrow(() =>
      mapperRequest(engine, {
        source,
        functions: many(MAX_MAPPER_FUNCTIONS),
        nodes: [],
      }),
    );
    assert.throws(
      () =>
        mapperRequest(engine, {
          source,
          functions: many(MAX_MAPPER_FUNCTIONS + 1),
          nodes: [],
        }),
      /at most 64 functions/,
    );
    assert.doesNotThrow(() =>
      mapperRequest(engine, {
        source,
        functions: ["heat"],
        nodes: Array.from({ length: MAX_MAPPER_NODES }, () => "a"),
      }),
    );
    assert.throws(
      () =>
        mapperRequest(engine, {
          source,
          functions: ["heat"],
          nodes: Array.from({ length: MAX_MAPPER_NODES + 1 }, () => "a"),
        }),
      /at most 10000 nodes/,
    );
  });

  test("a buffer nobody opened from the corpus has no directory", () => {
    const corpus = [
      { slug: "ch01/hello", path: "/corpus/ch01/hello.metta" },
    ] as unknown as Parameters<typeof exampleDirectory>[0];
    assert.equal(exampleDirectory(corpus, "ch01/hello"), "/corpus/ch01");
    assert.equal(exampleDirectory(corpus, "ch99/gone"), null);
    assert.equal(exampleDirectory(corpus, null), null);
    assert.equal(exampleDirectory(corpus, ""), null);
    assert.equal(exampleDirectory([], "ch01/hello"), null);
  });

  test("every section of the record discriminates", () => {
    // Or a section could cover nothing and still pass. `numbers` is the one
    // section that never refuses: reading no finite number out of a program's
    // answers is what it is FOR, so it says so with null rather than raising.
    for (const [section, cases] of Object.entries(EXPECTED)) {
      const outcomes = new Set(
        Object.values(cases).map((one) => JSON.stringify([one.error, one.value ?? null])),
      );
      assert.ok(Object.keys(cases).length > 0, `${section} has no cases`);
      assert.ok(outcomes.size > 1, `${section} answers every case the same way`);
      if (section !== "numbers") {
        assert.ok(
          Object.values(cases).some((one) => one.error !== null),
          `${section} has no case that is refused`,
        );
      }
    }
    assert.equal(Object.keys(EXPECTED).length, Object.keys(CASES).length);
  });
});
