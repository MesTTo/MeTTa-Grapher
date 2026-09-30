/**
 * Purpose: expose one actual TSMeTTa execution as immutable events and answers.
 * Assumes: tsmetta@0.0.1-alpha.2; installRecorder runs before program definitions
 * [source 2026-09-29T07:59:02+10:00: src/record-run.ts:installRecorder].
 * Guarantees: the rows cross from the engine a slice at a time
 *   (grapher_record:rows), each slice at most half the stack room left, so no
 *   one query copies the whole record; a record whose budget left rows out
 *   says how many in an elided event [tested 2026-10-01T06:06:45+10:00:
 *   test/record-program.test.ts, "each form keeps the rows of explanation its
 *   budget allows, counts the rest and keeps every effect"].
 * Owns resources: one recording buffer per synchronous call, released on success
 * and error. The caller owns the engine and every effect of the recorded run.
 * [source 2026-09-28T22:43:59+10:00: src/record-observer.ts:begin/finish]
 */
import { Atom, Expression, type MeTTa, type Space, type StatusGroup } from "tsmetta";
import { RECORD_OBSERVER } from "./record-observer.js";
import { RULES_METTA, RUNTIME_VERSION } from "./sources.js";

export interface RecordedCall {
  readonly kind: "call";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly site: number;
  readonly source: { readonly parent: number; readonly path: readonly number[] } | null;
  readonly template: Atom;
  readonly term: Atom;
  readonly boundParent: Atom | null;
  readonly tail: boolean;
  readonly held: RecordedHolding;
}

export type RecordedHolding = readonly (readonly [Atom, ReadonlySet<number>])[];

/** A source occurrence and the answer group that its native loader produced. */
export interface RecordedForm {
  readonly kind: "form";
  readonly id: number;
  readonly position: number;
  readonly formKind: string;
  /** The native loader's answer-group position, assigned at this occurrence. */
  readonly group: number | null;
  readonly space: Atom;
  readonly term: Atom;
}
export interface RecordedFormed {
  readonly kind: "formed";
  readonly id: number;
  readonly form: number;
  readonly answers: readonly Atom[];
}
export interface RecordedExecuting {
  readonly kind: "executing";
  readonly id: number;
  readonly form: number;
}
/**
 * How many rows of explanation a form's event budget left out of the record,
 * where the form ends; `form` is -1 for a lone call's recording.
 */
export interface RecordedElided {
  readonly kind: "elided";
  readonly id: number;
  readonly form: number;
  readonly count: number;
}

export interface RecordedExit {
  readonly kind: "exit";
  readonly id: number;
  readonly call: number;
  readonly previous: number;
  readonly term: Atom;
  readonly value: Atom;
}

export interface RecordedEnd {
  readonly kind: "failed" | "exhausted";
  readonly id: number;
  readonly call: number;
}

export interface RecordedMatch {
  readonly kind: "matching";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly term: Atom;
}

export type ObservationKind = "rule" | "expansion" | "matched" | "taken" | "added" | "removed" | "written" | "read" | "alias" | "created";
export interface RecordedObservation {
  readonly kind: ObservationKind;
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly match: number | null;
  readonly template: Atom | null;
  readonly term: Atom;
  readonly origin: readonly number[] | null;
}

export interface RecordedCandidates {
  readonly kind: "candidates";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly match: number;
  readonly candidates: readonly { readonly space: Atom; readonly atom: Atom; readonly token: Atom; readonly near: boolean }[];
}

export interface RecordedSelection {
  readonly kind: "selected";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly site: number;
  readonly source: { readonly parent: number; readonly path: readonly number[] } | null;
}

export interface RecordedGathering {
  readonly kind: "gathering";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly template: Atom;
}

export interface RecordedYield {
  readonly kind: "yielded";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly collection: number;
  readonly term: Atom;
}

export interface RecordedGathered {
  readonly kind: "gathered";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly collection: number;
  readonly yields: readonly number[];
}

/** An operand assigned to the output, before or after its producer executes. */
export interface RecordedReturn {
  readonly kind: "returned" | "linked";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly origin: readonly number[];
  readonly call: number;
}

/** The branch the native collection predicate took after testing its callback. */
export interface RecordedDecision {
  readonly kind: "decided";
  readonly id: number;
  readonly parent: number;
  readonly previous: number;
  readonly branch: number;
  readonly passed: boolean;
}

/** A native closure-conversion definition, retained before any run uses it. */
export interface RecordedClosure {
  readonly kind: "closure";
  readonly id: number;
  readonly name: Atom;
  readonly parameters: readonly Atom[];
  readonly body: Atom;
}

/** The native specializer's generated symbol and the head it specializes. */
export interface RecordedSpelling {
  readonly kind: "spelling";
  readonly id: number;
  readonly name: Atom;
  readonly base: Atom;
}

export type RecordedEvent = RecordedCall | RecordedExit | RecordedEnd | RecordedMatch | RecordedObservation | RecordedSelection | RecordedGathering | RecordedYield | RecordedGathered | RecordedCandidates | RecordedClosure | RecordedReturn | RecordedDecision | RecordedSpelling | RecordedForm | RecordedFormed | RecordedExecuting | RecordedElided;

/** Native owners and occurrence tokens needed by a recorded lookup. */
export function* recordedReferences(events: readonly RecordedEvent[]): Generator<readonly [Atom, Atom]> {
  for (const event of events) {
    if (event.kind === "candidates") {
      for (const candidate of event.candidates) yield [candidate.space, candidate.token];
    } else if (event.kind === "taken" && event.term instanceof Expression) {
      yield [event.term.items[0]!, event.term.items[2]!];
    }
  }
}

export interface RecordedRun<T> {
  readonly events: readonly RecordedEvent[];
  readonly result: T;
}

/** A failed native call keeps its completed observations and original error. */
export class RecordedFailure extends Error {
  constructor(readonly events: readonly RecordedEvent[], cause: unknown) {
    super(String(cause), { cause });
    this.name = "RecordedFailure";
  }
}

const installed = new WeakSet<MeTTa>();
type FormCallback = (phase: "before" | "after", position: number, kind: string) => void;
export interface RecordCallbacks {
  readonly form: FormCallback;
  readonly complete?: () => void;
}
const formCallbacks = new WeakMap<MeTTa, FormCallback>();

/** Install once so definitions compiled before the first ! retain observations. */
export function installRecorder(engine: MeTTa): void {
  if (installed.has(engine)) return;
  if (RUNTIME_VERSION !== "0.0.1-alpha.2") {
    throw new Error(`the recorded-run observer requires tsmetta@0.0.1-alpha.2; found ${RUNTIME_VERSION}`);
  }
  engine.registerProlog({ source: RECORD_OBSERVER });
  engine.engine.once("grapher_record:install");
  engine.engine.provide({ name: "$grapher-form", arity: 3, kind: "raw_det", effect: "pureStructural",
    run: args => {
      const phase = String(args[0]);
      if (phase !== "before" && phase !== "after") throw new Error(`unknown native form boundary ${phase}`);
      formCallbacks.get(engine)?.(phase, Number(String(args[1])), String(args[2]));
      return true;
    },
  });
  for (const form of engine.forms(RULES_METTA)) {
    engine.engine.once("grapher_record:define_rule(Wire)", { Wire: engine.engine.encodeAtom(form.atom) });
  }
  installed.add(engine);
}

/**
 * The rows of explanation the form now recording may keep, its analysis's
 * max-events: set before each form of a source and once for a lone call.
 */
export function explainAtMost(engine: MeTTa, budget: number): void {
  if (!Number.isInteger(budget) || budget < 1) throw new RangeError(`an event budget must be a positive integer, got ${String(budget)}`);
  engine.engine.once(`grapher_record:budget(${budget})`);
}

/** Run exactly one query, retaining its effects in the supplied engine and at most `budget` rows explaining it. */
export function recordCall(
  engine: MeTTa,
  query: Atom,
  space: Space = engine.self,
  budget?: number,
): RecordedRun<StatusGroup> {
  return record(engine, () => engine.evalStatus(query, space), budget);
}

/**
 * Run a source program once, including the definitions between its queries,
 * keeping at most `budget` rows explaining whatever runs before its first
 * form; each form's own budget is set by its `before` callback.
 */
export function recordSource(
  engine: MeTTa,
  source: string,
  space: Space = engine.self,
  callbacks?: RecordCallbacks,
  budget?: number,
): RecordedRun<readonly StatusGroup[]> {
  installRecorder(engine);
  if (callbacks !== undefined) {
    formCallbacks.set(engine, callbacks.form);
    engine.engine.once("assertz(grapher_record:form_callbacks)");
  }
  let run: RecordedRun<readonly StatusGroup[]>;
  try { run = record(engine, () => {
    try { return engine.runStatus(source, space); }
    finally { if (callbacks?.complete !== undefined) unrecorded(engine, callbacks.complete); }
  }, budget); } finally {
    if (callbacks !== undefined) {
      engine.engine.once("retractall(grapher_record:form_callbacks)");
      formCallbacks.delete(engine);
    }
  }
  // filereader:metta_host_status_groups emits one group per runnable form.
  // Its occurrence records that group's index before evaluation. Attach the
  // atoms returned by that same job, preserving its variable names and native
  // handles; no second execution or equality-based answer pairing is involved.
  // [source 2026-09-29T04:22:26+10:00: tsmetta@0.0.1-alpha.2
  // _runtime/engine/filereader.pl:metta_host_status_groups/4]
  const groups = new Map(run.events.flatMap(event => event.kind === "form" && event.group !== null
    ? [[event.id, event.group] as const] : []));
  const events = run.events.map(event => {
    if (event.kind !== "formed") return event;
    const index = groups.get(event.form);
    if (index === undefined) return event;
    const group = run.result[index];
    if (group === undefined) throw new Error(`native form ${event.form} lost answer group ${index}`);
    return { ...event, answers: group.filter(row => row.status !== "empty").map(row => row.answer) };
  });
  return { ...run, events };
}

function record<T>(engine: MeTTa, execute: () => T, budget?: number): RecordedRun<T> {
  installRecorder(engine);
  engine.engine.once("grapher_record:begin(recording)");
  if (budget !== undefined) explainAtMost(engine, budget);
  const rows: unknown[] = [];
  let outcome: { readonly result: T } | { readonly error: unknown };
  try {
    outcome = { result: execute() };
  } catch (error) {
    outcome = { error };
  } finally {
    engine.engine.once("grapher_record:finish");
    // A slice at a time, as grapher_record:rows answers them, so no one query
    // copies the whole record.
    for (let slice = drained(engine); slice.length > 0; slice = drained(engine)) for (const row of slice) rows.push(row);
  }
  const events = decodeEvents(engine, rows);
  if ("error" in outcome) throw new RecordedFailure(events, outcome.error);
  return { events, result: outcome.result };
}

/** The next slice of recorded rows, taken out of the engine's record. */
function drained(engine: MeTTa): unknown[] {
  const slice = engine.engine.once("grapher_record:rows(Rows)").Rows;
  if (!Array.isArray(slice)) throw new TypeError("the recorder answered no row slice");
  return slice;
}

/** Read every arrow spelling through the reader used by TSMeTTa's compiler. */
export function arrowChain(engine: MeTTa, type: Atom): readonly Atom[] | null {
  installRecorder(engine);
  const row = engine.engine.once("grapher_record:arrow(Wire,Chain)", { Wire: engine.engine.encodeAtom(type) });
  if (Array.isArray(row.Chain) && row.Chain.length === 0) return null;
  const chain = engine.engine.decodeAtom(row.Chain);
  if (!(chain instanceof Expression)) throw new TypeError("TSMeTTa returned a non-expression arrow chain");
  return chain.items;
}

/** Exact occurrence tokens beside their native stored atoms. */
export function recordedRows(engine: MeTTa, space: Space): readonly (readonly [Atom, Atom])[] {
  installRecorder(engine);
  const row = engine.engine.once("grapher_record:native_rows(Wire,Rows)", { Wire: engine.engine.encodeAtom(space.handle) });
  return (row.Rows as unknown[]).map(wire => {
    const pair = engine.engine.decodeAtom(wire) as Expression;
    return [pair.items[0]!, pair.items[1]!] as const;
  });
}

/** Apply the loader's local-self and token substitutions in their native order. */
export function resolvedTokens(engine: MeTTa, space: Space, atom: Atom): Atom {
  installRecorder(engine);
  const row = engine.engine.once("grapher_record:tokens(Space,Wire,Changed)", {
    Space: engine.engine.encodeAtom(space.handle), Wire: engine.engine.encodeAtom(atom),
  });
  return engine.engine.decodeAtom(row.Changed);
}

/**
 * Ask the engine something of the grapher's own while a program is recording,
 * with the recording paused, so the program's record holds none of it
 * (grapher_record:pause, which the form callbacks take too).
 */
function unrecorded(engine: MeTTa, ask: () => void): void {
  engine.engine.once("grapher_record:pause");
  try { ask(); } finally { engine.engine.once("grapher_record:resume"); }
}

/** Freeze the native type readers for a term before its declarations change. */
export function recordedHolding(engine: MeTTa, space: Space, term: Atom): RecordedHolding {
  installRecorder(engine);
  const row = engine.engine.once("grapher_record:held_terms_in(Space,Term,Rows)", {
    Space: engine.engine.encodeAtom(space.handle), Term: engine.engine.encodeAtom(term),
  });
  return decodeHolding(engine, row.Rows);
}

function decodeHolding(engine: MeTTa, rows: unknown): RecordedHolding {
  return (rows as [unknown, number[]][]).map(([head, positions]) => [engine.engine.decodeAtom(head), new Set(positions)]);
}

// Each wire value crosses through the same codec and native-handle table as an
// ordinary answer. No printed representation is parsed back into a fresh value.
// Time and space: Theta(E+B), E event headers and B total encoded atom cells.
function decodeEvents(engine: MeTTa, rows: unknown): RecordedEvent[] {
  if (!Array.isArray(rows)) throw new TypeError("the recorder returned no event list");
  const returned = new Set<number>();
  for (const row of rows) if (row[1] === "exit") returned.add(row[2]);
  const atom = (wire: unknown): Atom => engine.engine.decodeAtom(wire);
  return rows.map((row): RecordedEvent => {
    const id = row[0] as number;
    const kind = row[1] as string | unknown[];
    switch (kind) {
      case "call": {
        const relation = row[5];
        return { kind, id, parent: row[2], previous: row[3], site: row[4],
          source: relation[0] === "child" ? { parent: relation[1], path: relation[2] } : null,
          template: atom(row[6]), term: atom(row[7]), boundParent: row[8].length === 0 ? null : atom(row[8]), tail: row[9] === "true", held: decodeHolding(engine, row[10]) };
      }
      case "form": return { kind, id, position: row[2], formKind: row[3], space: atom(row[4]), term: atom(row[5]), group: row[6] < 0 ? null : row[6] };
      case "formed": return { kind, id, form: row[2], answers: row[3].map(atom) };
      case "executing": return { kind, id, form: row[2] };
      case "elided": return { kind, id, form: row[2], count: row[3] };
      case "exit": return { kind, id, call: row[2], previous: row[3], term: atom(row[4]), value: atom(row[5]) };
      case "closure": {
        const definition = atom(row[2]) as Expression;
        const [name, parameters, body] = definition.items;
        if (name === undefined || !(parameters instanceof Expression) || body === undefined) throw new TypeError("incomplete native closure definition");
        return { kind, id, name, parameters: parameters.items, body };
      }
      case "spelling": {
        const names = atom(row[2]) as Expression;
        return {kind, id, name: names.items[0]!, base: names.items[1]!};
      }
      case "unwind": return { kind: returned.has(row[2]) ? "exhausted" : "failed", id, call: row[2] };
      case "matching": return { kind, id, parent: row[2], previous: row[3], term: atom(row[4]) };
      case "gathering": return { kind, id, parent: row[2], previous: row[3], template: atom(row[4]) };
      case "candidates": return { kind, id, parent: row[2], previous: row[3], match: row[4],
        candidates: row[5].map(([wire, near]: [unknown, string]) => {
          const pair = atom(wire) as Expression;
          return { space: pair.items[0]!, atom: pair.items[1]!, token: pair.items[2]!, near: near === "true" };
        }) };
    }
    if (!Array.isArray(kind)) throw new TypeError(`unknown recorded event ${String(kind)}`);
    const tag = kind[0] as ObservationKind | "selected" | "gathered" | "yielded" | "returned" | "linked" | "decided";
    const shared = { id, parent: row[2] as number, previous: row[3] as number };
    switch (tag) {
      case "decided": return { ...shared, kind: tag, branch: kind[1] as number, passed: kind[2] === "true" };
      case "returned": case "linked": {
        if (!Number.isInteger(kind[2])) throw new TypeError(`recorded return ${id} has no native invocation identity`);
        return { ...shared, kind: tag, origin: kind[1] as number[], call: kind[2] as number };
      }
      case "selected": {
        const relation = kind[2] as unknown[];
        return { ...shared, kind: tag, site: kind[1] as number,
          source: relation[0] === "child" ? { parent: relation[1] as number, path: relation[2] as number[] } : null };
      }
      case "rule": case "expansion": return { ...shared, kind: tag, match: null, template: atom(kind[1]), term: atom(kind[2]), origin: null };
      case "yielded": return { ...shared, kind: tag, collection: kind[1] as number, term: atom(kind[2]) };
      case "gathered": return { ...shared, kind: tag, collection: kind[1] as number, yields: kind[2] as number[] };
      case "matched": case "taken": return { ...shared, kind: tag, match: kind[1] as number, template: null, term: atom(kind[2]), origin: null };
      case "added": case "removed": case "written": case "read": case "alias": case "created":
        return { ...shared, kind: tag, match: null, template: null, term: atom(kind[1]), origin: tag === "written" ? kind[2] as number[] : null };
      default: throw new TypeError(`unknown recorded observation ${String(tag)}`);
    }
  });
}
