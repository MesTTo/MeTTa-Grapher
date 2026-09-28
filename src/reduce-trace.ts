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
 *   A trace's call stack and a branch inspected as pruned are drawn beside
 *   the call heads of the frame they are inserted after, which keep their
 *   terms and names until the answer or a collapse's join replaces them; each
 *   head an inserted frame adds is named for what it is, `t<d>` the call at
 *   depth d, `c<k>` a collapse's k-th gathered answer, `p<i>` an inspected
 *   branch, `b<i>` and `a<i>` a parallel call's lanes; and a collapse whose
 *   trace answers its items in order draws each from the exit that gives it
 *   until the join [tested 2026-09-27T09:12:48+10:00:
 *   test/inserted-beside.test.ts, over collapse, the magnified fib, a pruned
 *   branch, a collapse of fib and 300 generated depth-first traces].
 *   A collapse that first opens several alternatives records all their births;
 *   an empty collection opens no alternative, then joins to the empty expression
 *   [source 2026-09-29T00:12:20+10:00: `includeCollapseFrames`].
 * Fails when: a trace record is malformed, which `traceEvent` refuses with a
 *   TypeError wherever a trace is read; or a terminal event has no matching
 *   open call, or a failed call has left the open stack, which `observedTrace`
 *   and `traceFrames` refuse with a `TraceStructureError`. Each throws instead
 *   of drawing an invented relationship [source 2026-09-27T09:13:13+10:00:
 *   src/reduce-trace.ts `traceEvent`, `observedTrace` and `traceFrames`].
 * Decides: a public parallel trace reports completion order, never source-lane
 *   identity, because TraceEvent carries no branch identifier [source
 *   2026-09-27T07:38:58+10:00: tsmetta@0.0.1-alpha.2 dist/metta.d.ts lines
 *   131-144, whose fields are seq, time, depth, kind, term and an exit's answer].
 */

import {
  Atom,
  Expression,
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
  type FrameKind,
  type Move,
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
  /**
   * The items a `collapse` of the traced evaluation answered, when the trace is
   * of a collapse's argument; see `traceFrames`.
   */
  readonly collapsed?: readonly Atom[];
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
  // `sites` reports no variable the term left in place.
  return sites(call, term).length > 0;
}

/**
 * Draw nested public-trace calls as the open call stack.
 *
 * A flat sequence of lone terms made `(compilefib)` flicker through its whole
 * recursion without showing where any nested term came from [reported
 * 2026-09-02]. Depth is the trace's caller relation, so the open stack is the
 * evidence the engine actually supplied. A call on the stack is named by its
 * depth, `t<d>`, so it keeps one cell while it runs and the answer it exits
 * with takes that cell, and a call that fails is wrapped where it stands,
 * `(pruned X)`, carried into its wrapper.
 *
 * Depth 0 is the query's own evaluation, which the walk draws, except under a
 * `collapse`: there it is the collapse's argument, and each answer it exits
 * with is one the collapse gathers. Where those answers are the collapse's
 * items in order, each is drawn from its exit on, ahead of the stack, as
 * `c<k>`, the name the join-wait keeps, so an answer is never drawn, dropped
 * and drawn again before the collapse takes it into its list; where they are
 * not (the argument answered an item with no traced call, or the trace
 * stopped short), none is, rather than a gathering the collapse did not make.
 * Time: O(E·S) for E events and a stack at most S deep.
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
  const answered = observed.flatMap((event) =>
    event.depth === 0 && event.kind === "exit" && event.answer !== null ? [event.answer] : [],
  );
  const collapsed = options.collapsed;
  const gather =
    options.includeSuccess &&
    collapsed !== undefined &&
    collapsed.length === answered.length &&
    collapsed.every((item, index) => atomKey(item) === atomKey(answered[index] as Atom));

  const frames: ReductionFrame[] = [];
  const stack: StackEntry[] = [];
  const gathered: Atom[] = [];
  const shown = (kind: FrameKind, label: string, moves: readonly Move[] = []): ReductionFrame =>
    frame([...gathered, ...stack.map((entry) => entry.term)], kind, label, {
      names: [
        ...gathered.map((_answer, index) => `c${index}`),
        ...stack.map((entry) => `t${entry.call.depth}`),
      ],
      moves,
    });

  for (let index = 0; index <= observed.length; index += 1) {
    const closing = closures.get(index) ?? [];
    for (let at = closing.length - 1; at >= 0; at -= 1) {
      const call = closing[at] as ObservedCall;
      if (!(options.includeFailed && call.failed && call.depth > 0)) continue;
      // A failed call never exited, so nothing popped it: in a depth-first
      // evaluation it ends before any call above it answers.
      const place = stack.findIndex((entry) => entry.call === call);
      if (place < 0) {
        throw new TraceStructureError(`failed call ${atomKey(call.term)} is not on the open stack`);
      }
      (stack[place] as StackEntry).term = exprOf([PRUNED, call.term]);
      frames.push(
        shown("prune", `pruned branch ${atomKey(call.term)} produced no answer`, [
          [gathered.length + place, [], [1]],
        ]),
      );
    }
    if (index === observed.length) continue;
    const event = observed[index] as ObservedEvent;
    if (event.kind === "fail") continue;

    if (event.kind === "call") {
      while ((stack.at(-1)?.call.depth ?? -1) >= event.depth) stack.pop();
      if (event.depth === 0) continue;
      stack.push({ call: event.call, term: event.term });
      if (
        (event.call.exited && options.includeSuccess) ||
        (event.call.failed && options.includeFailed)
      ) {
        frames.push(shown("query", `call depth ${event.depth}: ${atomKey(event.term)}`));
      }
      continue;
    }
    if (event.answer === null) {
      throw new TypeError("an observed trace exit has no Atom answer");
    }
    if (event.depth === 0) {
      if (!gather) continue;
      // Every call above the argument has ended or waits on it to be asked for
      // another answer, which a later exit of that call brings back.
      stack.length = 0;
      gathered.push(event.answer);
      frames.push(shown("reduce", `gather ${atomKey(event.answer)} from ${atomKey(event.call.term)}`));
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
      frames.push(shown("substitute", `move call-depth ${event.depth} values into variable holes`));
      current.term = event.term;
      frames.push(shown("bind", `materialize call-depth ${event.depth} substitutions`));
    }
    current.term = event.answer;
    frames.push(shown("reduce", `exit depth ${event.depth}: ${atomKey(event.answer)}`));
    stack.pop();
  }
  return frames;
}

/**
 * Render parallel completion order without inventing source-lane identity.
 *
 * What a parallel call shows is two bags at two moments: its branches, named
 * `b<i>`, and its completed answers together, named `a<i>`. The trace's
 * observation order supplies array order, never an animation stagger.
 * They are named apart because they are not each other: sharing one name made
 * one cell the first branch in one frame and the first answer in the next, so
 * it reserved room for the larger and its pane came out three times its
 * siblings'. The first branch is named too: keeping the call's own name made
 * it share a placement cell with the call, so it was measured at the size of
 * the whole term and its pane came out four times the size of its siblings'.
 */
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
      { names: branches.map((_branch, index) => `b${index}`),
        born: branches.length > 1 ? branches.map((_branch, head) => ({ head, from: 0, at: [] })) : [] },
    ),
  ];
  if (exits.length > 0) {
    frames.push(
      frame(
        exits,
        "parallel",
        `${fromCollapse ? "collapsed" : "observed"} parallel completion ` +
          `${exits.length}/${exits.length}; ` +
          (fromCollapse
            ? "collapse result preserves completion order but has no branch identity"
            : "public trace has no branch identity"),
        { names: exits.map((_answer, at) => `a${at}`) },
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
        { names: branches.map((_branch, index) => `a${index}`) },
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
  return { ...answer, matches: [], locals: [], moves: [], redexes: [],
    lit: [], tried: [], fetched: [], verdicts: [], born: [], writes: [], aliases: [] };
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

/**
 * Frames drawn beside the heads of the frame they are inserted after, which
 * stay as they were under the names they had: what a trace shows happening
 * inside the query, or a branch the run inspects, is drawn next to the query
 * rather than in its place. Drawn in its place, the query's head was paired by
 * position with the first call on the stack, so collapse's
 * `(collapse (upto 1 4))` became `(upto 2 4)` with `collapse` respelled `upto`
 * and its `4` faded out and back in, and the magnified fib's `(+ 3 2)` was
 * respelled `(fib 4)` [measured 2026-09-27T08:29:18+10:00:
 * ai-tmp/ai-c9a-probe-readded-all.mjs and ai-c9a-probe-labels.mjs on
 * 79d8708]. Each inserted frame names its own heads, apart from the kept ones.
 * Time: O(I·H) for I inserted frames of at most H heads.
 */
function besideLast(
  frames: readonly ReductionFrame[],
  inserted: readonly ReductionFrame[],
): ReductionFrame[] {
  const last = frames.at(-1);
  const shown = last?.kind === "answer" ? frames.at(-2) : last;
  if (shown === undefined) return [...inserted];
  const calls = shown.frontier.length - shown.matches.length;
  const kept = shown.frontier.slice(0, calls);
  const names = shown.names ?? kept.map((_atom, index) => (index === 0 ? "" : `${index}`));
  return inserted.map((one) => {
    if (one.names === null || one.matches.length > 0 || one.locals.length > 0) {
      throw new RangeError(`a frame drawn beside another names no heads of its own: ${one.label}`);
    }
    return {
      ...one,
      frontier: [...kept, ...one.frontier],
      names: [...names, ...one.names],
      moves: one.moves.map(([head, from, to]) => [head + calls, from, to] as const),
      redexes: one.redexes.map(([head, at, promoted]) => [head + calls, at, promoted] as const),
    };
  });
}

/**
 * Insert a trace's call stack before the final answer, beside the query it ran
 * inside.
 */
export function includeTraceFrames(
  frames: readonly ReductionFrame[],
  traced: readonly ReductionFrame[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  return beforeAnswer(frames, besideLast(frames, traced), maxSteps, missing);
}

/**
 * Insert a parallel call's lanes before the final answer, in place of the call
 * they fan out of, which they are.
 */
export function includeParallelFrames(
  frames: readonly ReductionFrame[],
  lanes: readonly ReductionFrame[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  return beforeAnswer(frames, lanes, maxSteps, missing);
}

/**
 * Insert observed failed branches before the authoritative answer frontier,
 * each beside the query in a cell of its own, `p<i>`, and wrapped there with
 * the branch carried into its wrapper.
 */
export function includePrunedFrames(
  frames: readonly ReductionFrame[],
  calls: readonly Atom[],
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  const inspected = calls.flatMap((call, index) => [
    frame([call], "query", `inspect branch ${atomKey(call)}`, { names: [`p${index}`] }),
    frame([exprOf([PRUNED, call])], "prune", `pruned branch ${atomKey(call)} produced no answer`, {
      names: [`p${index}`],
      moves: [[0, [], [1]]],
    }),
  ]);
  return beforeAnswer(frames, besideLast(frames, inspected), maxSteps, missing);
}

/**
 * Show collapse alternatives becoming one term without escaping the budget:
 * the call becomes its alternatives, each its own term named `c<i>` as a
 * gathered answer of `traceFrames` is, and they become the call's one list.
 */
export function includeCollapseFrames(
  frames: readonly ReductionFrame[],
  result: Atom,
  maxSteps: number,
  missing?: string[],
): ReductionFrame[] {
  const gathering = result instanceof Expression ? result.items : [result];
  const last = frames.at(-1);
  const before = last?.kind === "answer" ? frames.at(-2) : last;
  // A trace may already show the argument's alternatives beside the query.
  // If only the query stood, this is their first appearance as siblings.
  const opens = gathering.length > 1 && before !== undefined && before.frontier.length - before.matches.length === 1;
  return beforeAnswer(frames, [
    frame(
      gathering,
      "join-wait",
      `${gathering.length} alternatives, each still its own term`,
      { names: gathering.map((_item, index) => `c${index}`),
        born: opens ? gathering.map((_item, head) => ({ head, from: 0, at: [] })) : [] },
    ),
    frame(
      [result],
      "join-pass",
      `collected into one term of ${gathering.length}`,
    ),
  ], maxSteps, missing);
}
