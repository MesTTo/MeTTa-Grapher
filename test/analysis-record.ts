/**
 * Purpose: ask the engine which equation applies to each call in
 *   `fixtures/analysis.json` and where every value in the answer came from, in
 *   the shape of `fixtures/analysis-expected.json`.
 * Assumes: the caller hands in a freshly booted engine; `analysisAnswers`
 *   registers the analysis on it before asking anything.
 */

import type { MeTTa } from "tsmetta";
import {
  bindingsOf,
  carriedOf,
  readerTokens,
  register,
  rewrites,
  sites,
  type ReaderClass,
  type Site,
} from "../src/analysis.js";
import { canonicalText } from "../src/canonical.js";
import { text } from "../src/engine.js";
import { readFixture, type Recorded } from "./fixture.js";

export interface AnalysisCases {
  readonly sites: readonly { name: string; pattern: string; filled: string }[];
  readonly rewrites: readonly {
    name: string;
    call: string;
    equations: readonly (readonly [string, string])[];
  }[];
}

export interface AnalysisAnswers {
  readonly sites: Record<string, unknown>;
  readonly rewrites: Record<string, unknown>;
  readonly tokens: unknown;
}

export const CASES = readFixture<AnalysisCases>("analysis.json");

/**
 * A site as text, with variables named by position so the engine's counter
 * cannot show, and a gap's run and a variable's written place only where the
 * site has them.
 */
const show = ([variable, value, path, run, at]: Site): unknown[] => [
  canonicalText(text(variable)),
  canonicalText(text(value)),
  [...path],
  ...(run === undefined ? [] : [run]),
  ...(at === undefined ? [] : [[...at]]),
];

/** Reader classes as the recorded file holds them: the constructor as its name. */
export const shownClasses = (classes: readonly ReaderClass[]): unknown[] =>
  classes.map(([pattern, constructor, origin]) => [pattern, constructor.name, origin]);

/** Every answer, in the shape the recorded file is written in. */
export function analysisAnswers(engine: MeTTa): AnalysisAnswers {
  register(engine);
  const siteAnswers: Record<string, unknown> = {};
  for (const each of CASES.sites) {
    siteAnswers[each.name] = sites(engine.parse(each.pattern), engine.parse(each.filled)).map(show);
  }
  const rewriteAnswers: Record<string, unknown> = {};
  for (const each of CASES.rewrites) {
    const equations = each.equations.map(
      ([lhs, rhs]) => [engine.parse(lhs), engine.parse(rhs)] as const,
    );
    rewriteAnswers[each.name] = rewrites(engine, engine.parse(each.call), equations).map((r) => ({
      index: r.index,
      lhs: canonicalText(text(r.lhs)),
      rhs: canonicalText(text(r.rhs)),
      matched: canonicalText(text(r.matched)),
      contractum: canonicalText(text(r.contractum)),
      bindings: bindingsOf(r).map(show),
      carried: carriedOf(r).map(show),
    }));
  }
  return { sites: siteAnswers, rewrites: rewriteAnswers, tokens: shownClasses(readerTokens(engine)) };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "analysis-expected.json": (engine) => analysisAnswers(engine),
};
