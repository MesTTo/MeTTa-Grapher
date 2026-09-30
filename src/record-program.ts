/**
 * Purpose: capture a complete native source run and its form-boundary metadata.
 * Guarantees: source preparation and execution use one native runStatus job;
 * answer groups come from that job's process_form occurrences. Frame analysis
 * consumes these values after execution, without a reader or evaluator callback
 * [source 2026-09-29T08:04:09+10:00: src/record-program.ts:recordProgram;
 * src/program.ts:analyseProgram].
 *   Each form keeps as many rows of explanation as the max-events its analysis
 *   reads, set as the form begins, so a form whose search makes millions of
 *   events records its answers and effects in bounded memory [measured
 *   2026-10-01T05:34:11+10:00: tools/record-time.mjs, the backward chainer
 *   over demo0.mm, 28 of 28 answer groups alike at a 1.37 GiB peak].
 * Owns resources: the caller owns the engine; callbacks are removed by recordSource.
 * [source 2026-09-29T03:57:16+10:00: record-run.ts:recordSource;
 * tsmetta@0.0.1-alpha.2 filereader.pl:metta_host_run_source_status]
 */
import { Expression, exprOf, type Atom, type MeTTa, type Space } from "tsmetta";
import { atomKey } from "./canonical.js";
import type { RecordedStore } from "./record-field.js";
import {
  RecordedFailure, explainAtMost, installRecorder, recordedHolding, recordedRows, recordSource, resolvedTokens,
  type RecordedEvent, type RecordedForm, type RecordedHolding,
} from "./record-run.js";
import { DEFAULT_MAX_EVENTS } from "./reduce-model.js";
import { isConfiguration, parseProgramTops, type TopForm } from "./serialize.js";
import type { ProgramBounds } from "./program.js";
import type { RecordedSpace } from "./reduction.js";

export interface ProgramBoundary {
  readonly read: readonly Atom[];
  readonly holding: RecordedHolding;
  readonly bounds: ProgramBounds | undefined;
}
export interface ProgramOccurrence {
  readonly entry: RecordedForm;
  readonly end: number;
  readonly events: readonly RecordedEvent[];
  readonly answers: readonly Atom[];
  readonly before: ProgramBoundary;
  readonly after: ProgramBoundary;
  readonly failure: string | null;
}
export interface RecordedProgram {
  readonly source: string;
  readonly written: readonly TopForm[];
  readonly space: RecordedSpace;
  readonly self: RecordedSpace;
  readonly events: readonly RecordedEvent[];
  readonly forms: readonly ProgramOccurrence[];
  readonly stores: RecordedStore;
  readonly states: readonly (readonly [string, Atom])[];
  readonly failure: string | null;
}

/**
 * Capture native storage before the run; this census executes no MeTTa form.
 * Each form keeps at most as many rows explaining it as the analysis reads,
 * its bounds' max-events when it is a call with bounds and `budget` otherwise,
 * which is the analysis's own default for such a form (`analyseProgram`).
 */
export function recordProgram(
  engine: MeTTa, space: Space, source: string, forms: readonly TopForm[] = parseProgramTops(engine, source),
  bounds?: () => ProgramBounds,
  complete?: () => void,
  budget: number = DEFAULT_MAX_EVENTS,
): RecordedProgram {
  installRecorder(engine);
  const stores: RecordedStore = engine.spaces().map(identity => {
    const one = engine.space(identity);
    return [one.name, recordedRows(engine, one)] as const;
  });
  const stateRows = engine.engine.once("findall([S,W],(metta_engine:metta_state_value(S,V),grapher_record:wire(V,[],W)),Rows)").Rows as [string, unknown][];
  const states = stateRows.map(([name, wire]) => [name, engine.engine.decodeAtom(wire)] as const);
  const before = new Map<number, ProgramBoundary>();
  const after = new Map<number, ProgramBoundary>();
  let metadataFailure: { readonly error: unknown } | undefined;
  const metadata = (read: () => void): void => {
    try { read(); }
    catch (error) { metadataFailure = { error }; throw error; }
  };
  const written = exprOf(forms.map(form => form.atom));
  const snapshot = (position: number, phase: "before" | "after"): void => {
    const resolved = resolvedTokens(engine, space, written);
    if (!(resolved instanceof Expression)) throw new Error("native source forms ceased to be a sequence");
    const read = resolved.items;
    const holding = recordedHolding(engine, space, resolved);
    const form = forms[position];
    if (form === undefined) throw new Error(`native source occurrence ${position} has no written form`);
    const under = phase === "before" && form.bang && !isConfiguration(form.atom) ? bounds?.() : undefined;
    (phase === "before" ? before : after).set(position, { read, holding, bounds: under });
    if (phase === "before") explainAtMost(engine, under?.maxEvents ?? budget);
  };
  let events: readonly RecordedEvent[];
  let failure: string | null = null;
  try { events = recordSource(engine, source, space, {
    form: (phase, position) => metadata(() => snapshot(position, phase)),
    ...(complete === undefined ? {} : { complete: () => metadata(complete) }),
  }, budget).events; }
  catch (error) {
    if (metadataFailure !== undefined) throw metadataFailure.error;
    if (!(error instanceof RecordedFailure)) throw error;
    events = error.events;
    failure = String(error.cause);
  }
  const shared = events.filter(event => event.kind === "closure" || event.kind === "spelling");
  const completed = new Map(events.flatMap(event => event.kind === "formed" ? [[event.form, event] as const] : []));
  const occurrences: ProgramOccurrence[] = [];
  const at = new Map(events.map((event, index) => [event.id, index]));
  for (const entry of events) if (entry.kind === "form") {
    const start = before.get(entry.position);
    if (start === undefined) throw new Error(`native source occurrence ${entry.position} lost its entry metadata`);
    const exit = completed.get(entry.id);
    const end = exit?.id ?? events.at(-1)!.id;
    occurrences.push({ entry, end, events: [...events.slice(at.get(entry.id)! + 1, at.get(end)), ...shared],
      answers: exit?.answers ?? [], before: start, after: after.get(entry.position) ?? start,
      failure: exit === undefined ? failure : null });
  }
  if (failure !== null && occurrences.length === 0) throw new Error(failure);
  return { source, written: forms, space: { name: space.name, handle: space.handle },
    self: { name: engine.self.name, handle: engine.self.handle }, events, forms: occurrences, stores, states, failure };
}

/** Native type metadata frozen at a source boundary, keyed as analysis names it. */
export function holdingOf(holding: RecordedHolding): (head: Atom) => ReadonlySet<number> {
  const heads = new Map(holding.map(([head, positions]) => [atomKey(head), positions]));
  const empty = new Set<number>();
  return head => heads.get(atomKey(head)) ?? empty;
}
