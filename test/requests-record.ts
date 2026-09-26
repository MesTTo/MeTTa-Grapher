/**
 * Purpose: check every request in `fixtures/requests-cases.json` and report what
 *   was answered or refused, in the shape of `fixtures/requests-expected.json`.
 * Assumes: the caller hands in a booted engine, because a mapper function and a
 *   directive are named as source text.
 * Guarantees: a refusal is recorded as its message, which is what a client is
 *   told.
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "tsmetta";
import { text } from "../src/engine.js";
import {
  directiveSources,
  emptyRequest,
  exampleRequest,
  firstFiniteNumber,
  mapperRequest,
  sourceRequest,
  strictJson,
  traceRequest,
} from "../src/requests.js";
import type { Recorded } from "./fixture.js";

export interface Cases {
  readonly json: readonly string[];
  readonly source: readonly unknown[];
  readonly trace: readonly unknown[];
  readonly example: readonly unknown[];
  readonly empty: readonly unknown[];
  readonly mapper: readonly unknown[];
  readonly numbers: readonly (readonly string[])[];
  readonly directives: readonly (readonly string[])[];
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/requests-cases.json", import.meta.url), "utf8"),
) as Cases;

/**
 * A malformed body is refused by the language's own JSON reader, and the two
 * word that differently. What is compared is that it was refused and why in this
 * package's own terms; a duplicate field, which BOTH readers are told to refuse,
 * is compared by its whole message.
 */
const MALFORMED = "request body must be valid JSON";

function answered(body: () => unknown): { error: string | null; value?: unknown } {
  try {
    return { error: null, value: body() ?? null };
  } catch (error) {
    const said = (error as Error).message;
    return { error: said.startsWith(MALFORMED) ? MALFORMED : said };
  }
}

/** A case's key: its JSON, with every object's keys sorted. */
function sortedJson(value: unknown): string {
  const sorted = (one: unknown): unknown => {
    if (Array.isArray(one)) return one.map((each) => sorted(each));
    if (typeof one === "object" && one !== null) {
      return Object.fromEntries(
        Object.keys(one as Record<string, unknown>)
          .sort()
          .map((key) => [key, sorted((one as Record<string, unknown>)[key])]),
      );
    }
    return one;
  };
  return JSON.stringify(sorted(value));
}

/** Every answer, in the shape the frozen record is written in. */
export function requestAnswers(engine: MeTTa): Record<string, unknown> {
  return {
    json: Object.fromEntries(
      CASES.json.map((one) => [one, answered(() => strictJson(one))]),
    ),
    source: Object.fromEntries(
      CASES.source.map((one) => [sortedJson(one), answered(() => sourceRequest(one))]),
    ),
    trace: Object.fromEntries(
      CASES.trace.map((one) => [
        sortedJson(one),
        answered(() => {
          const made = traceRequest(one);
          return [made.source, made.head, made.slug];
        }),
      ]),
    ),
    example: Object.fromEntries(
      CASES.example.map((one) => [sortedJson(one), answered(() => exampleRequest(one))]),
    ),
    empty: Object.fromEntries(
      CASES.empty.map((one) => [
        sortedJson(one),
        answered(() => {
          emptyRequest(one);
          return null;
        }),
      ]),
    ),
    mapper: Object.fromEntries(
      CASES.mapper.map((one) => [
        sortedJson(one),
        answered(() => {
          const made = mapperRequest(engine, one);
          return [
            made.source,
            made.functions.map((atom) => text(atom)),
            made.nodes.map((atom) => text(atom)),
          ];
        }),
      ]),
    ),
    numbers: Object.fromEntries(
      CASES.numbers.map((sources) => [
        JSON.stringify(sources),
        answered(() =>
          firstFiniteNumber(sources.map((source) => engine.parse(source))),
        ),
      ]),
    ),
    directives: Object.fromEntries(
      CASES.directives.map((sources, index) => [
        JSON.stringify(sources),
        answered(() =>
          directiveSources(
            `&pg-directives-${index}`,
            sources.map((source) => engine.parse(source)),
          ),
        ),
      ]),
    ),
  };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "requests-expected.json": (engine) => requestAnswers(engine),
};
