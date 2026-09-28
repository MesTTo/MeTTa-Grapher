/**
 * Purpose: reduce every teaching case in `fixtures/catalog-cases.json` and every
 *   example in the catalog, recording what each answers, in the shape of
 *   `fixtures/catalog-answers.json` and `fixtures/showcase-answers.json`.
 * Assumes: the caller hands in a booted engine for the historical teaching cases.
 * [source 2026-09-29T01:04:43+10:00: tools/record-fixtures.mjs recordModule]
 * Guarantees: showcase expectations come from native MeTTa.load, independently
 *   of the drawing walk, with one fresh engine per catalog program.
 * [source 2026-09-29T00:02:22+10:00: tsmetta@0.0.1-alpha.2 dist/metta.d.ts AnswerGroup and MeTTa.load]
 * Owns resources: each catalog engine is disposed however its native load ends.
 * [source 2026-09-29T01:04:43+10:00: test/catalog-record.ts showcaseAnswers finally]
 */

import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { atomKey } from "../src/canonical.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { readFixture, type Recorded } from "./fixture.js";

export const CASES = readFixture<typeof CATALOG>("catalog-cases.json");

/** What each teaching case collects by its last frame, keyed by its id. */
export function catalogAnswers(engine: MeTTa): Record<string, string[]> {
  const answers: Record<string, string[]> = {};
  for (const example of CASES) {
    const frames = reduceWorkspace(engine, example.source, (refusals) => {
      if (refusals.length > 0) throw new Error(`${example.id} was refused: ${refusals.join("; ")}`);
    });
    answers[example.id] = (frames.at(-1)?.collected ?? []).map(({ atom }) => atomKey(atom));
  }
  return answers;
}

/** What each catalog example answers, in the order it answers, keyed by its id. */
export async function showcaseAnswers(): Promise<Record<string, string[]>> {
  const answers: Record<string, string[]> = {};
  for (const { id, source } of CATALOG) {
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
  "catalog-answers.json": (engine) => catalogAnswers(engine),
  "showcase-answers.json": () => showcaseAnswers(),
};
