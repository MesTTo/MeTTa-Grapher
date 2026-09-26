/**
 * Purpose: reduce every case in `fixtures/reduction.json` and record the frame
 *   stream as JSON, in the shape of `fixtures/reduction-expected.json`.
 * Guarantees: each case runs in an engine of its own, disposed however the
 *   reduction ends, so no case sees another's atoms.
 * Owns resources: one engine per case, released in a `finally` block.
 */

import { open } from "../src/engine.js";
import {
  reductionRecord,
  type ReductionFixtures,
  type ReductionRecord,
} from "../src/reduce-json.js";
import { reductionTrace } from "../src/reduction.js";
import { readFixture, type Recorded } from "./fixture.js";

export const FIXTURES = readFixture<ReductionFixtures>("reduction.json");

/** One case reduced in a fresh engine. */
export async function reductionAnswer(
  fixture: ReductionFixtures["cases"][number],
): Promise<ReductionRecord> {
  const engine = await open();
  try {
    if (fixture.program.length > 0) engine.run(fixture.program);
    return reductionRecord(reductionTrace(engine, engine.parse(fixture.query), fixture.options));
  } finally {
    engine.dispose();
  }
}

/** Every case, keyed by its name. */
export async function reductionAnswers(): Promise<Record<string, ReductionRecord>> {
  const answers: Record<string, ReductionRecord> = {};
  for (const fixture of FIXTURES.cases) answers[fixture.name] = await reductionAnswer(fixture);
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "reduction-expected.json": () => reductionAnswers(),
};
