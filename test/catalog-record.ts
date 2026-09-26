/**
 * Purpose: reduce every teaching case in `fixtures/catalog-cases.json` and every
 *   example in the catalog, recording what each answers, in the shape of
 *   `fixtures/catalog-answers.json` and `fixtures/showcase-answers.json`.
 * Assumes: the caller hands in a booted engine; the teaching cases share it in
 *   file order, the way the catalog test's first pass does, and each catalog
 *   example is reduced in a space of its own, the way the TSMeTTa test does.
 * Owns resources: each example's space is released however its reduction ends.
 */

import type { MeTTa } from "tsmetta";
import { text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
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
    answers[example.id] = (frames.at(-1)?.collected ?? []).map(({ atom }) => text(atom));
  }
  return answers;
}

/** What each catalog example answers, in the order it answers, keyed by its id. */
export function showcaseAnswers(engine: MeTTa): Record<string, string[]> {
  const answers: Record<string, string[]> = {};
  for (const [index, { id, source }] of CATALOG.entries()) {
    const space = engine.space(`&opening-${index}`);
    try {
      answers[id] = programReduction(engine, space, source).answers.map(text);
    } finally {
      space.release();
    }
  }
  return answers;
}

/** The files this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "catalog-answers.json": (engine) => catalogAnswers(engine),
  "showcase-answers.json": (engine) => showcaseAnswers(engine),
};
