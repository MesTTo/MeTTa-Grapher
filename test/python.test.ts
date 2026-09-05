/**
 * Purpose: hold the four cross-language answers to what CPython answers.
 * Assumes: `fixtures/python-expected.json` was written by
 *   `ai-tmp/port/python_py.py` against CPython.
 * Guarantees: every case is compared, and the sections that would otherwise
 *   pass by covering nothing are checked for size and for disagreement.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { compareText, pythonFloat, pythonRepr, roundHalfEven } from "../src/python.js";
import { EXPECTED, pythonAnswers } from "./python-record.js";

const ANSWERS = pythonAnswers();

describe("answering the way Python answers", () => {
  for (const section of ["compare", "round", "float", "repr", "reprFloat", "reprOther"] as const) {
    test(section, () => {
      assert.deepEqual(ANSWERS[section], EXPECTED[section]);
    });
  }

  test("every section covers something and discriminates", () => {
    assert.deepEqual(Object.keys(ANSWERS).sort(), Object.keys(EXPECTED).sort());
    for (const [section, answers] of Object.entries(EXPECTED)) {
      assert.ok(Object.keys(answers).length >= 5, `${section} has too few cases`);
      assert.ok(
        new Set(Object.values(answers).map((one) => JSON.stringify(one))).size > 1,
        `${section} answers every case the same way`,
      );
    }
  });
});

describe("what each one promises whatever it is given", () => {
  test("ordering is by code point, which is not the default", () => {
    // JavaScript compares UTF-16 units. An astral character starts with a
    // surrogate in `D800..DBFF`, so it sorts BEFORE every basic-plane character
    // above `DBFF` there and after it by code point: the two languages put
    // these two names in opposite orders.
    const astral = "\u{1d518}";
    const high = "\ufffd";
    assert.ok(compareText(astral, high) > 0, "by code point the astral one is later");
    assert.ok(astral < high, "and by UTF-16 unit it is earlier, which is the divergence");
  });

  test("rounding refuses what it cannot round", () => {
    assert.throws(() => roundHalfEven(Number.NaN), /must be finite/);
    assert.throws(() => roundHalfEven(Infinity), /must be finite/);
  });

  test("reading a number answers null rather than guessing", () => {
    for (const refused of ["0x10", "", "abc", "1__0", "1e", "²"]) {
      assert.equal(pythonFloat(refused), null, refused);
    }
    // And accepts every decimal digit, which `Number` does not.
    assert.equal(pythonFloat("١٢٣"), 123);
    assert.equal(pythonFloat("1_000"), 1000);
    assert.equal(Number.isNaN(Number("1_000")), true, "which is why this is not Number");
  });

  test("naming a value quotes it the way a refusal has to", () => {
    assert.equal(pythonRepr("plain"), "'plain'");
    assert.equal(pythonRepr("it's"), '"it\'s"');
    assert.equal(pythonRepr(4), "4");
    assert.equal(pythonRepr(4, "float"), "4.0");
    assert.equal(pythonRepr(Number.NaN), "nan");
    assert.equal(pythonRepr(1e-5, "float"), "1e-05");
  });
});
