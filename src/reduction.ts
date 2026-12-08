/**
 * Purpose: execute one query once, then analyse its native event record.
 * Guarantees: answers and effects belong to that same execution; drawing never
 * evaluates the query, a subterm, a derivation or a second trace
 * [source 2026-09-29T08:04:09+10:00: src/reduction.ts:reductionTrace, reductionFromRecord].
 * Printed handle aliases preserve literal strings and stored origins
 * [tested 2026-09-29T13:49:11+10:00: test/reduction.test.ts structural renaming;
 * test/record-program.test.ts quoted child-space names].
 *   The event bound counts the rows a recording's budget left out as recorded,
 *   so its verdict is the run's, and a record missing any is never analysed as
 *   a whole one.
 * Owns resources: the caller owns the engine and all effects retained in it.
 * [source 2026-09-28T23:50:12+10:00: src/record-run.ts:recordCall;
 * src/record-analysis.ts:analyseRecord]
 */
import { Atom, Expression, Space, mapTerm, type MeTTa } from "tsmetta";
import { Closures } from "./closures.js";
import { text } from "./engine.js";
import { analyseRecord } from "./record-analysis.js";
import { RecordedFailure, recordCall, recordedHolding, recordedReferences, type RecordedEvent, type RecordedHolding } from "./record-run.js";
import {
  DEFAULT_MAX_EVENTS, DEFAULT_MAX_STEPS, frame, renamedFrame,
  type AtomPath, type Collected, type Match, type Reduction, type ReductionFrame,
} from "./reduce-model.js";
import { atomKey, heldArguments, validateReductionOptions } from "./reduce-walk.js";
import { sourceTokens } from "./source-tokens.js";

export { DEFAULT_MAX_EVENTS, type Collected, type Match, type Reduction, type ReductionFrame };

/** Bounds apply to analysis; the answer-producing execution runs to completion. */
export interface ReductionOptions {
  readonly space?: Space;
  readonly maxSteps?: number;
  readonly showPruned?: boolean;
  readonly maxEvents?: number;
  /**
   * The heads whose calls are drawn in one step: the equation each fires still
   * matches and shows what it bound, and its answer replaces the call in that
   * same step, with nothing of the body between.
   */
  readonly stepOver?: readonly string[];
  readonly closures?: Closures;
}

/** Drawing data and its causal record, kept outside the frame interface. */
export interface RecordedReduction extends Reduction {
  readonly events: readonly RecordedEvent[];
  readonly moments: readonly number[];
}

/**
 * Rename complete bare tokens; strings and comments remain literal data.
 * Time: expected Θ(L + O), L input characters, O output characters, with one
 * map lookup per word. Space: the O-character output and its token segments.
 */
export function renamedWords(renames: ReadonlyMap<string, string>): (value: string) => string {
  if (renames.size === 0) return value => value;
  return value => Array.from(sourceTokens(value), token => token.kind === "word"
    ? renames.get(token.text) ?? token.text : token.text).join("");
}

/** The run's own space drawn under the name its program wrote. */
export interface RecordedSpace { readonly name: string; readonly handle: Atom }
/** A local &self alias must not collapse a referenced native parent into it. */
export function selfForRecord(space: RecordedSpace, self: RecordedSpace, events: readonly RecordedEvent[]): RecordedSpace {
  if (space.name !== self.name) {
    for (const [owner] of recordedReferences(events)) if (text(owner) === self.name) return space;
  }
  return self;
}
export function selfSpelled(value: Atom, space: RecordedSpace, self: RecordedSpace): Atom {
  return space.name === self.name ? value : mapTerm(value, leaf =>
    leaf.kind === "space" && leaf.text === space.name ? self.handle : leaf);
}

/** Record the native run before constructing any path from its events. */
export function reductionTrace(engine: MeTTa, query: Atom, options: ReductionOptions = {}): RecordedReduction {
  if (!(query instanceof Atom)) throw new TypeError(`query must be a TSMeTTa Atom, got ${typeof query}`);
  const space = options.space ?? engine.self;
  if (!(space instanceof Space)) throw new TypeError(`space must be a TSMeTTa Space, got ${typeof space}`);
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const showPruned = options.showPruned ?? false;
  const stepOver = options.stepOver ?? [];
  validateReductionOptions(maxSteps, showPruned, maxEvents, stepOver);
  const holding = recordedHolding(engine, space, query);
  let events: readonly RecordedEvent[];
  let answers: readonly Atom[];
  let failure: string | null = null;
  try {
    const run = recordCall(engine, query, space, maxEvents);
    events = run.events;
    answers = run.result.filter(row => row.status !== "empty").map(row => row.answer);
  } catch (error) {
    if (!(error instanceof RecordedFailure)) throw error;
    events = error.events;
    answers = [];
    failure = String(error.cause);
  }
  return reductionFromRecord(query, answers, events, holding, space, engine.self, options, failure);
}

/** Analyse captured atoms and reader metadata after the native run has finished. */
export function reductionFromRecord(
  query: Atom, answers: readonly Atom[], events: readonly RecordedEvent[], holding: RecordedHolding,
  space: RecordedSpace, self: RecordedSpace, options: ReductionOptions = {}, failure: string | null = null,
): RecordedReduction {
  self = selfForRecord(space, self, events);
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const showPruned = options.showPruned ?? false;
  const stepOver = options.stepOver ?? [];
  validateReductionOptions(maxSteps, showPruned, maxEvents, stepOver);
  const closures = options.closures ?? new Closures();
  closures.observe(events);
  // The rows a budget left out count as recorded, so the bound reads the same
  // total the run made; a record missing any is never analysed as a whole one.
  let elided = 0;
  for (const event of events) if (event.kind === "elided") elided += event.count;
  const count = events.filter(event => event.kind !== "closure" && event.kind !== "spelling" && event.kind !== "elided").length + elided;
  const analysed = count <= maxEvents && elided === 0 ? analyseRecord(query, answers, events, { maxSteps, showPruned, stepOver, closures }) : {
    frames: [frame([closures.drawn(query)], "query", `evaluate ${text(query)}`), frame(answers.map(answer => closures.drawn(answer)), "answer", `${answers.length} recorded answers`)],
    moments: [events[0]?.id ?? -1, events.at(-1)?.id ?? -1],
    // A record kept under a smaller budget than this analysis reads cannot
    // be drawn at this bound either, and says so rather than that the run
    // outgrew it.
    missing: [count > maxEvents
      ? `events: ${count} recorded events exceed max-events ${maxEvents}; the complete native answers and effects are retained`
      : `events: the recording kept ${count - elided} of the run's ${count} events, fewer than max-events ${maxEvents} draws; the complete native answers and effects are retained`],
  };
  const cache = new Map(holding.map(([head, positions]) => [atomKey(head), positions]));
  let cursor = 0;
  const atom = (value: Atom) => selfSpelled(value, space, self);
  const words = renamedWords(new Map([[space.name, self.name]]));
  const frames = analysed.frames.map((made, index) => {
    while (cursor < events.length && events[cursor]!.id <= analysed.moments[index]!) {
      const event = events[cursor++]!;
      if (event.kind === "call") for (const [head, positions] of event.held) cache.set(atomKey(head), positions);
    }
    const held: (readonly [number, AtomPath])[] = [];
    made.frontier.forEach((one, head) => {
      const rule = head >= made.frontier.length - made.matches.length;
      const value = rule && one instanceof Expression ? one.items[2] : one;
      if (value === undefined) return;
      for (const path of heldArguments(value, head => cache.get(atomKey(head)) ?? new Set())) held.push([head, rule ? [2, ...path] : path]);
    });
    const named = renamedFrame({ ...made, held }, atom, words);
    return { ...named,
      fetched: named.fetched.map(([head, ref, path, lands]) => [head, { ...ref, space: words(ref.space), text: words(ref.text) }, path, lands] as const),
      verdicts: named.verdicts.map(verdict => ({ ...verdict, atom: { ...verdict.atom, space: words(verdict.atom.space), text: words(verdict.atom.text) } })),
    };
  });
  return { query, answers: answers.map(atom), frames, events, moments: analysed.moments,
    boundaryOnly: failure !== null || analysed.missing.length > 0,
    missing: failure === null ? analysed.missing : [failure, ...analysed.missing] };
}
