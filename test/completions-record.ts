/**
 * Purpose: complete sixteen prefixes at three limits, with and without names the
 *   caller supplies, in the shape of `fixtures/completions-expected.json`.
 */

import { completionsFor } from "../src/completions.js";
import type { Recorded } from "./fixture.js";

const PREFIXES = [
  "le", "let", "if", "col", "sup", "a", "sp", "xyz", "&", "=", "ma", "get", "ATOM", "+", "not", "st",
];
const LIMITS = [1, 3, 9];
const NAMES = ["fact", "factorial", "myState", "let-me"];

/** Every completion, keyed `prefix/limit` and `prefix/limit+names`. */
export function completionAnswers(): Record<string, string[]> {
  const drawn: Record<string, string[]> = {};
  for (const prefix of PREFIXES) {
    for (const limit of LIMITS) {
      drawn[`${prefix}/${limit}`] = completionsFor(prefix, { limit });
      drawn[`${prefix}/${limit}+names`] = completionsFor(prefix, { limit, names: NAMES });
    }
  }
  return drawn;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "completions-expected.json": () => completionAnswers(),
};
