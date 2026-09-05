/**
 * Purpose: answer the four questions of `src/python.ts` over the frozen cases,
 *   in the shape `ai-tmp/port/python_py.py` prints from CPython.
 * Assumes: `fixtures/python-cases.json` holds the cases and
 *   `python-expected.json` what Python answered for them.
 * Guarantees: the shapes match key for key, so a difference is a difference in
 *   the answer and not in how it was written down.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compareText, pythonFloat, pythonRepr, roundHalfEven } from "../src/python.js";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8"));

export interface Cases {
  readonly compare: readonly (readonly [string, string])[];
  readonly round: readonly number[];
  readonly float: readonly string[];
  readonly repr: readonly string[];
  readonly reprFloat: readonly string[];
}

export const CASES = read("./fixtures/python-cases.json") as Cases;
export const EXPECTED = read("./fixtures/python-expected.json") as Record<
  string,
  Record<string, unknown>
>;

/** Every answer, in the shape the frozen record is written in. */
export function pythonAnswers(): Record<string, Record<string, unknown>> {
  const compare: Record<string, number> = {};
  for (const pair of CASES.compare) {
    compare[JSON.stringify(pair)] = Math.sign(compareText(pair[0], pair[1]));
  }
  const round: Record<string, number> = {};
  for (const value of CASES.round) round[pythonRepr(value, "float")] = roundHalfEven(value);
  const float: Record<string, string | null> = {};
  for (const text of CASES.float) {
    const value = pythonFloat(text);
    float[text] = value === null || !Number.isFinite(value) ? null : pythonRepr(value, "float");
  }
  const repr: Record<string, string> = {};
  for (const text of CASES.repr) repr[text] = pythonRepr(text);
  const reprFloat: Record<string, string> = {};
  for (const text of CASES.reprFloat) reprFloat[text] = pythonRepr(Number(text), "float");
  return {
    compare,
    round,
    float,
    repr,
    reprFloat,
    reprOther: {
      None: pythonRepr(null),
      True: pythonRepr(true),
      False: pythonRepr(false),
      list: pythonRepr(["a", "it's", 1, 2.5]),
      empty: pythonRepr([]),
    },
  };
}
