/**
 * Purpose: run every teaching case in `fixtures/catalog-cases.json` and every
 *   example in the catalog natively, recording what each answers, in the shape of
 *   `fixtures/catalog-answers.json` and `fixtures/showcase-answers.json`.
 * Guarantees: expectations come from native MeTTa.load, independently
 *   of the drawing walk, with one fresh engine per program.
 * [source 2026-09-29T00:02:22+10:00: tsmetta@0.0.1-alpha.2 dist/metta.d.ts AnswerGroup and MeTTa.load]
 * Owns resources: each catalog engine is disposed however its native load ends.
 * [source 2026-09-29T05:00:27+10:00: test/catalog-record.ts nativeAnswers finally]
 */

import { open } from "../src/engine.js";
import { atomKey } from "../src/canonical.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { readFixture, type Recorded } from "./fixture.js";

export const CASES = readFixture<typeof CATALOG>("catalog-cases.json");

/** Native answers in execution order, with no history shared between programs. */
async function nativeAnswers(examples: typeof CATALOG): Promise<Record<string, string[]>> {
  const answers: Record<string, string[]> = {};
  for (const { id, source } of examples) {
    const engine = await open();
    try {
      answers[id] = engine.load(source).flatMap(({ answers }) => answers.map(atomKey));
    } finally {
      engine.dispose();
    }
  }
  return answers;
}

/** The files this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "catalog-answers.json": () => nativeAnswers(CASES),
  "showcase-answers.json": () => nativeAnswers(CATALOG),
};
