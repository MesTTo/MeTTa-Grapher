/**
 * Purpose: turn the engine's flat public trace into call-stack, parallel,
 *   pruning, and collapse frames, then keep those additions inside the visual
 *   step budget.
 * Assumes: `reduce-model.frame` supplies empty metadata defaults, and trace
 *   depths follow TSMeTTa's public call/exit/fail discipline
 *   [source 2026-09-27T07:38:58+10:00: src/reduce-model.ts `frame`, and
 *   tsmetta@0.0.1-alpha.2 dist/metta.d.ts lines 127-144, `TraceEvent`].
 * Guarantees: an exit is associated only with an open unifying call at the
 *   same depth; duplicate parallel completions keep their order; a cut always
 *   retains the authoritative final answer frame; an answer frame set down
 *   behind frames it did not follow, inserted or cut, keeps what it shows and
 *   records no step, since its redexes, moves, matches and bindings were the
 *   step from the frame it followed [tested 2026-09-27T08:00:08+10:00:
 *   test/tsmetta.test.ts "only explicit failure prunes a trace, for generated
 *   call depths", test/reduction.test.ts "a step budget always retains the
 *   authoritative final answer" and the cases of test/fixtures/reduction.json,
 *   collapse-join and pruned-shown among them].
 * Fails when: a trace record is malformed or a terminal event has no matching open
 *   call. Both cases throw instead of drawing an invented relationship
 *   [source 2026-09-27T07:38:58+10:00: src/reduce-trace.ts `TraceStructureError`,
 *   thrown in `traceFrames` and `parallelTraceFrames`].
 * Decides: a public parallel trace reports completion order, never source-lane
 *   identity, because TraceEvent carries no branch identifier [source
 *   2026-09-27T07:38:58+10:00: tsmetta@0.0.1-alpha.2 dist/metta.d.ts lines
 *   131-144, whose fields are seq, time, depth, kind, term and an exit's answer].
 */

import {
  Atom,
  Expression,
  Var,
  exprOf,
  sym,
  termVars,
  unifyTerms,
  type Derivation,
  type ProofNode,
  type Step as DerivationStep,
  type TraceEvent,
} from "tsmetta";
import { sites } from "./analysis.js";
import {
  frame,
  stepsCut,
  type ReductionFrame,
} from "./reduce-model.js";
import { atomKey, sameAtom } from "./reduce-walk.js";

interface ObservedCall {
  readonly depth: number;
  readonly term: Atom;
  exited: boolean;
  failed: boolean;
  closeIndex: number | null;
}

interface ObservedEvent {
  readonly depth: number;
  readonly kind: "call" | "exit" | "fail";
  readonly term: Atom;
  readonly answer: Atom | null;
  readonly call: ObservedCall;
}

interface TraceFrameOptions {
  readonly includeSuccess: boolean;
  readonly includeFailed: boolean;
}

interface ParallelFrameOptions {
  readonly showPruned: boolean;
  readonly prunedIndices: ReadonlySet<number>;
  readonly collapsedCompletions?: readonly Atom[];
}

interface StackEntry {
  readonly call: ObservedCall;
  term: Atom;
}

const PRUNED = sym("pruned");

/** A flat public trace cannot be reconstructed into a truthful call stack. */
export class TraceStructureError extends Error {
  override readonly name = "TraceStructureError";
}

/** Validate one record from the engine-owned trace boundary. */
function traceEvent(event: unknown, index: number): TraceEvent {
  if (typeof event !== "object" || event === null) {
    throw new TypeError(`TSMeTTa trace event ${index} is not a public TraceEvent`);
  }
  const candidate = event as {
    readonly depth?: unknown;
    readonly kind?: unknown;
    readonly term?: unknown;
    readonly answer?: unknown;
  };
  if (
    typeof candidate.depth !== "number" ||
    !Number.isInteger(candidate.depth) ||
    candidate.depth < 0
  ) {
    throw new TypeError(`TSMeTTa trace event ${index} has an invalid depth`);
  }
  if (
    (candidate.kind !== "call" && candidate.kind !== "exit" && candidate.kind !== "fail") ||
    !(candidate.term instanceof Atom)
  ) {
    throw new TypeError(`TSMeTTa trace event ${index} is not a public TraceEvent`);
  }
  if (candidate.kind === "exit") {
    if (!(candidate.answer instanceof Atom)) {
      throw new TypeError(`TSMeTTa trace exit event ${index} has no Atom answer`);
    }
  } else if (candidate.answer !== undefined) {
    throw new TypeError(`TSMeTTa trace ${candidate.kind} event ${index} must not carry an answer`);
  }
  return event as TraceEvent;
}

/** Associate each terminal event with its open call; an exit may have siblings. */
function observedTrace(
  events: readonly TraceEvent[],
): readonly [readonly ObservedEvent[], readonly ObservedCall[]] {
  const active: ObservedCall[] = [];
  const calls: ObservedCall[] = [];
  const observed: ObservedEvent[] = [];

  const closeFrom = (depth: number, eventIndex: number): void => {
    while ((active.at(-1)?.depth ?? -1) >= depth) {
      const closing = active.pop();
      if (closing !== undefined) closing.closeIndex = eventIndex;
    }
  };

  for (let index = 0; index < events.length; index += 1) {
    const event = traceEvent(events[index], index);
    if (event.kind === "call") {
      closeFrom(event.depth, index);
      const call: ObservedCall = {
        depth: event.depth,
        term: event.term,
        exited: false,
        failed: false,
        closeIndex: null,
      };
      active.push(call);
      calls.push(call);
      observed.push({
        depth: event.depth,
        kind: event.kind,
        term: event.term,
        answer: null,
        call,
      });
      continue;
    }

    let call: ObservedCall | undefined;
    for (let at = active.length - 1; at >= 0; at -= 1) {
      const candidate = active[at] as ObservedCall;
      if (
        candidate.depth === event.depth &&
        unifyTerms(candidate.term, event.term) !== undefined
      ) {
        call = candidate;
        break;
      }
    }
    if (call === undefined) {
      throw new TraceStructureError(
        `TSMeTTa trace ${event.kind} event ${index} has no matching open call`,
      );
    }
    if (event.kind === "exit") call.exited = true;
    else {
      call.failed = !call.exited;
      closeFrom(event.depth, index + 1);
    }
    observed.push({
      depth: event.depth,
      kind: event.kind,
      term: event.term,
      answer: event.kind === "exit" ? event.answer : null,
      call,
    });
  }
  closeFrom(0, events.length);
  return [observed, calls];
}

/** Only an explicit failure proves absence; a truncated open call does not. */
export function failedTraceCalls(events: readonly TraceEvent[]): Atom[] {
  const [, calls] = observedTrace(events);
  return calls.filter((call) => call.failed).map((call) => call.term);
}

function isDerivationStep(node: ProofNode): node is DerivationStep {
  return node.kind === "step";
}

/** Whether any proof contains a step nested beneath another step. */
export function hasNestedSteps(proofs: readonly Derivation[]): boolean {
  const pending: DerivationStep[] = [];
  for (const proof of proofs) {
    for (const child of proof.children) {
      if (isDerivationStep(child)) pending.push(child);
    }
  }
  while (pending.length > 0) {
    const step = pending.pop() as DerivationStep;
    let nested = false;
    for (const child of step.children) {
      if (!isDerivationStep(child)) continue;
      nested = true;
      pending.push(child);
    }
    if (nested) return true;
  }
  return false;
}

/** Whether the trace call acquired a value rather than retaining its hole. */
function callBoundValue(call: Atom, term: Atom): boolean {
  if (termVars(call).length === 0) return false;
  return sites(call, term).some(
    ([variable, value]) =>
      !(value instanceof Var && value.name === variable.name),
  );
}

/**
 * Draw nested public-trace calls as the open call stack.
 *
 * A flat sequence of lone terms made `(compilefib)` flicker through its whole
 * recursion without showing where any nested term came from [reported
 * 2026-09-02]. Depth is the trace's caller relation, so the open stack is the
 * evidence the engine actually supplied.
 */
export function traceFrames(
  events: readonly TraceEvent[],
  options: TraceFrameOptions,
): ReductionFrame[] {
  const [observed, calls] = observedTrace(events);
  const closures = new Map<number, ObservedCall[]>();
  for (const call of calls) {
    if (call.closeIndex === null) continue;
    const at = closures.get(call.closeIndex);
    if (at === undefined) closures.set(call.closeIndex, [call]);
    else at.push(call);
  }

  const frames: ReductionFrame[] = [];
  const stack: StackEntry[] = [];
  const frontier = (): Atom[] => stack.map((entry) => entry.term);

  for (let index = 0; index <= observed.length; index += 1) {
    const closing = closures.get(index) ?? [];
    for (let at = closing.length - 1; at >= 0; at -= 1) {
      const call = closing[at] as ObservedCall;
      if (options.includeFailed && call.failed && call.depth > 0) {
        frames.push(
          frame(
            [exprOf([PRUNED, call.term])],
            "prune",
            `pruned branch ${atomKey(call.term)} produced no answer`,
          ),
        );
      }
    }
    if (index === observed.length) continue;
    const event = observed[index] as ObservedEvent;
    if (event.depth === 0 || event.kind === "fail") continue;

    if (event.kind === "call") {
      while ((stack.at(-1)?.call.depth ?? -1) >= event.depth) stack.pop();
      stack.push({ call: event.call, term: event.term });
      if (
        (event.call.exited && options.includeSuccess) ||
        (event.call.failed && options.includeFailed)
      ) {
        frames.push(
          frame(
            frontier(),
            "query",
            `call depth ${event.depth}: ${atomKey(event.term)}`,
          ),
        );
      }
      continue;
    }
    if (!options.includeSuccess) continue;

    while (stack.at(-1)?.call !== event.call && stack.length > 0) stack.pop();
    if (stack.length === 0) {
      stack.push({ call: event.call, term: event.call.term });
    }
    const current = stack.at(-1) as StackEntry;

    // A ground call has nothing to bind, so `callBoundValue` answers false
    // before walking either term and `sameAtom` is never asked.
    if (
      callBoundValue(event.call.term, event.term) &&
      !sameAtom(event.call.term, event.term)
    ) {
      current.term = event.call.term;
      frames.push(
        frame(
          frontier(),
          "substitute",
          `move call-depth ${event.depth} values into variable holes`,
        ),
      );
      current.term = event.term;
      frames.push(
        frame(
          frontier(),
          "bind",
          `materialize call-depth ${event.depth} substitutions`,
        ),
      );
    }
    if (event.answer === null) {
      throw new TypeError("an observed trace exit has no Atom answer");
    }
    current.term = event.answer;
    frames.push(
      frame(
        frontier(),
        "reduce",
        `exit depth ${event.depth}: ${atomKey(event.answer)}`,
      ),
    );
    stack.pop();
  }
  return frames;
}

/** Render parallel completion order without inventing source-lane identity. */
export function parallelTraceFrames(
  events: readonly TraceEvent[],
  branches: readonly Atom[],
  options: ParallelFrameOptions,
): ReductionFrame[] {
  if (branches.length === 0) return [];
  const exits: Atom[] = [];
  for (let index = 0; index < events.length; index += 1) {
    const event = traceEvent(events[index], index);
    if (
      event.kind === "exit" &&
      event.depth === 0 &&
      branches.some((branch) => unifyTerms(branch, event.term) !== undefined)
    ) {
      exits.push(event.answer);
    }
  }

  const collapsed = options.collapsedCompletions ?? [];
  const fromCollapse = exits.length === 0 && collapsed.length > 0;
  if (fromCollapse) exits.push(...collapsed);

  const frames = [
    frame(
      branches,
      "parallel",
      `start ${branches.length} parallel branches`,
    ),
  ];
  const observedAnswers: Atom[] = [];
  for (let index = 0; index < exits.length; index += 1) {
    observedAnswers.push(exits[index] as Atom);
    const completion = index + 1;
    frames.push(
      frame(
        [...observedAnswers],
        "parallel",
        `${fromCollapse ? "collapsed" : "observed"} parallel completion ` +
          `${completion}/${exits.length}; ` +
          (fromCollapse
            ? "collapse result preserves completion order but has no branch identity"
            : "public trace has no branch identity"),
      ),
    );
  }
  if (options.showPruned && options.prunedIndices.size > 0) {
    frames.push(
      frame(
        branches.map((branch, index) =>
          options.prunedIndices.has(index)
            ? exprOf([PRUNED, branch])
            : branch,
        ),
        "parallel",
        "isolated eval_status confirms the retained failed lanes",
      ),
    );
  }
  return frames;
}

/**
 * Keep at most maxSteps explanatory frames and the authoritative answer, set
 * down behind the frames kept when a cut removed the one it followed.
 */
export function withinBudget(
  frames: readonly ReductionFrame[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  if (frames.length <= maxSteps + 1) return [...frames];
  missing?.push(stepsCut(maxSteps));
  const last = frames.at(-1);
  if (last?.kind !== "answer") return frames.slice(0, maxSteps + 1);
  return [...frames.slice(0, maxSteps), settledBehind(last)];
}

/**
 * The authoritative answer frame set down behind frames it did not follow:
 * ones drawn before it after it was made, or with the frames it followed cut.
 *
 * Its redexes, moves, matches and bindings said what the step into it did from
 * the frame it followed, and behind another frame they name places that frame
 * need not hold. On 2eb66de the answer of `(choose)` behind its pruned
 * branch's frames promoted a `[1,1]` that `(pruned (dead))` does not have, the
 * answer of `(fib 5)` behind the trace's frames drew `2` becoming `5` at the
 * root, and a `collapse`'s answer re-made the list its join had just drawn
 * [measured 2026-09-27T07:24:32+10:00: npm run record in a battery, 4 answer
 * frames of test/fixtures/reduction-expected.json and program-expected.json].
 * Nothing the run records separates the answer from the frame it now follows,
 * so it records no step and keeps what it shows.
 */
function settledBehind(answer: ReductionFrame): ReductionFrame {
  return { ...answer, matches: [], locals: [], moves: [], redexes: [] };
}

/**
 * Frames drawn between the last step of a run and its authoritative answer,
 * the answer set down behind them, within the step budget.
 */
function beforeAnswer(
  frames: readonly ReductionFrame[],
  inserted: readonly ReductionFrame[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  if (inserted.length === 0) return [...frames];
  const last = frames.at(-1);
  if (last?.kind !== "answer") return withinBudget([...frames, ...inserted], maxSteps, missing);
  return withinBudget([...frames.slice(0, -1), ...inserted, settledBehind(last)], maxSteps, missing);
}

/** Insert completed public-trace observations before the final answer. */
export function includeTraceFrames(
  frames: readonly ReductionFrame[],
  traced: readonly ReductionFrame[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  return beforeAnswer(frames, traced, maxSteps, missing);
}

/** Insert observed failed branches before the authoritative answer frontier. */
export function includePrunedFrames(
  frames: readonly ReductionFrame[],
  calls: readonly Atom[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  const inspected = calls.flatMap((call) => [
    frame([call], "query", `inspect branch ${atomKey(call)}`),
    frame(
      [exprOf([PRUNED, call])],
      "prune",
      `pruned branch ${atomKey(call)} produced no answer`,
    ),
  ]);
  return beforeAnswer(frames, inspected, maxSteps, missing);
}

/** Show collapse alternatives becoming one term without escaping the budget. */
export function includeCollapseFrames(
  frames: readonly ReductionFrame[],
  result: Atom,
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  const gathering =
    result instanceof Expression && result.items.length > 0
      ? result.items
      : [result];
  return beforeAnswer(frames, [
    frame(
      gathering,
      "join-wait",
      `${gathering.length} alternatives, each still its own term`,
    ),
    frame(
      [result],
      "join-pass",
      `collected into one term of ${gathering.length}`,
    ),
  ], maxSteps, missing);
}
