/**
 * Purpose: say what the engine did while running a program, one line a port,
 *   read from the run the workspace draws.
 * Assumes: the program is recorded as the workspace records it
 *   (src/workspace/reduce.ts:recordDocument), whose rows name each call's
 *   parent, a call's row coming before every row that names it.
 * Guarantees: a call is traced when the program's own knowledge takes part in
 *   it: one of its equations rewrites the call, or the call reads or changes a
 *   space or a state. It is entered there, the Byrd box's call port, after its
 *   arguments are computed, and named as it was entered: `(fact 2)`, the head
 *   its equation matched, not the `(fact (- 3 1))` it was written as. It is
 *   entered again each time backtracking computes it a new argument, as
 *   `(big (pick))` enters `(big 1)`, then `(big 2)`. An entry gives a call
 *   step, an exit step for each answer and a fail step when it ends without
 *   one, at the depth of the entries it runs inside, so the calls computing its
 *   arguments stand before it, beside it; TSMeTTa's own tracer reads the same
 *   wherever it reads at all. The builtins a program computes with stay out,
 *   so a recursion reads one line a level, and a program whose questions are
 *   matches traces its matches [tested 2026-10-01T06:08:04+10:00: test/trace.test.ts].
 *   A trace whose record left rows out, past a call's max-events, says how
 *   many, and a form the engine refused is named with its reason.
 * Fails when: a setting the program writes is refused (recordDocument), which
 *   is thrown with its path.
 */
import { Expression, type Atom, type MeTTa } from "tsmetta";
import { canonicalAtom } from "./canonical.js";
import { text } from "./engine.js";
import type { RecordedEvent } from "./record-run.js";
import { recordDocument } from "./workspace/reduce.js";

/** One port of a traced call: its call, an answer standing in its place, or its failing without one. */
export interface Step {
  readonly depth: number;
  readonly kind: "call" | "exit" | "fail";
  readonly term: string;
  readonly answer?: string;
}

/** What the engine did while running a program, and what the trace cannot show of it. */
export interface Trace {
  readonly steps: readonly Step[];
  /**
   * How many rows of explanation the record left out past a call's
   * max-events, or null when it kept them all. A trace that does not admit to
   * missing rows would say a call never answered where its answer was not kept.
   */
  readonly stopped: string | null;
  /** Why a form refused, one message per refusal, in program order. */
  readonly refusals: readonly string[];
}

/** The rows through which the program's own knowledge takes part in the call they name as their parent. */
const KNOWING: ReadonlySet<RecordedEvent["kind"]> = new Set(["rule", "matching", "added", "removed", "created", "written", "read", "alias"]);

/**
 * What the engine did while running `source`, recorded as the workspace
 * records it, read form by form from the rows the drawing reads of each.
 */
export function trace(engine: MeTTa, source: string): Trace {
  const { recorded } = recordDocument(engine, source);
  const rows = recorded.forms.map((form) => form.events);
  let elided = 0;
  for (const event of rows.flat()) if (event.kind === "elided") elided += event.count;
  return {
    steps: rows.flatMap(traceSteps),
    stopped: elided === 0 ? null : `${elided.toLocaleString("en-US")} rows of explanation past max-events`,
    refusals: recorded.forms.flatMap((form) => form.failure === null ? [] : [form.failure]),
  };
}

/**
 * Each entry's ports, in the order the run passed them.
 *
 * A call is in an entry from a row of its own knowledge until the entry ends:
 * it unwinds, or a call computing one of its arguments answers anew, which is
 * backtracking handing it another argument. Its next row of knowledge enters it
 * again, under the head that argument gives.
 * Time: O(E) map operations plus the spelling of each step's term, E the rows.
 */
export function traceSteps(events: readonly RecordedEvent[]): Step[] {
  // Per call: its term, the nearest call around it in an entry when it began,
  // and the call it computes an argument of, when it began before that call's
  // entry. Per call in an entry: that entry.
  const calls = new Map<number, { readonly term: Atom; readonly around: number | null; readonly argumentOf: number | null }>();
  const entries = new Map<number, { readonly depth: number; readonly term: string; answered: boolean }>();
  const steps: Step[] = [];
  const end = (call: number): void => {
    const entry = entries.get(call);
    if (entry === undefined) return;
    entries.delete(call);
    if (!entry.answered) steps.push({ depth: entry.depth, kind: "fail", term: entry.term });
  };
  for (const event of events) {
    if (event.kind === "call") {
      const inEntry = entries.has(event.parent);
      calls.set(event.id, {
        term: event.term,
        around: inEntry ? event.parent : calls.get(event.parent)?.around ?? null,
        argumentOf: inEntry ? null : event.parent,
      });
    } else if (KNOWING.has(event.kind) && "parent" in event && !entries.has(event.parent)) {
      // A load's own rows name no call, and nor does a row whose call's row
      // the budget left out; neither is a call the trace can enter.
      const call = calls.get(event.parent);
      if (call === undefined) continue;
      const depth = call.around === null ? 0 : (entries.get(call.around)?.depth ?? -1) + 1;
      const term = spelled(event.kind === "rule" ? headOf(event.term, call.term) : call.term);
      entries.set(event.parent, { depth, term, answered: false });
      steps.push({ depth, kind: "call", term });
    } else if (event.kind === "exit") {
      const argumentOf = calls.get(event.call)?.argumentOf;
      if (argumentOf !== undefined && argumentOf !== null) end(argumentOf);
      const entry = entries.get(event.call);
      if (entry === undefined) continue;
      entry.answered = true;
      steps.push({ depth: entry.depth, kind: "exit", term: entry.term, answer: spelled(event.value) });
    } else if (event.kind === "failed" || event.kind === "exhausted") {
      end(event.call);
    }
  }
  return steps;
}

/** The head an instantiated equation `(= head body)` matched, else the call's own term. */
function headOf(equation: Atom, term: Atom): Atom {
  return equation instanceof Expression && equation.items.length === 3 ? equation.items[1]! : term;
}

/** An atom as MeTTa spells it, with the variables the engine named numbered by first appearance. */
function spelled(atom: Atom): string {
  return text(canonicalAtom(atom));
}
