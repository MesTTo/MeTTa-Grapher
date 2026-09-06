/**
 * Purpose: run one PeTTa query to completion, then reconstruct the truthful
 *   sequence of semantic frames which explains its authoritative answers.
 * Assumes: `evalStatus` is the synchronous answer authority; derivation and
 *   trace are corroborating channels which may refuse without changing those
 *   answers; `reduce-isolation` restores every program-owned engine space.
 * Guarantees: evaluation finishes before analysis starts; empty, declined,
 *   and reduced statuses remain distinct; every final frontier equals the
 *   engine's answers including duplicate occurrences; all returned atoms are
 *   rehomed from the private execution space to the caller's program space.
 * Fails when: the authoritative evaluation refuses, the query is unreduced
 *   and is not already a value, or a resource bound stops the semantic run.
 * Owns resources: one borrowed reduction scratch for the duration of the
 *   call. `isolated` clears it and restores all caller-owned spaces on exit.
 * Decides: all serial evidence channels use photograph-and-restore isolation.
 *   metta-node exposes neither Python's `effect_plan` bridge nor concurrency
 *   in this wasm build, so this module never guesses effects from syntax.
 * [source: MeTTaScript packages/grapher/src/reduce.ts, blob
 *   94354cabf17867cb1ffb99929e285bd0de7305e2, at commit
 *   a9a5e7f0c0db3da26af244ba8dcc4762bae8560a in /home/user/Dev/MeTTaLingo, whose origin
 *   is MesTTo/MeTTaScript. That commit is local to `feat/one-substrate-symbols` and no
 *   remote branch contains it, so a github.com permalink to it does not resolve;
 *   commit=6faa5aab47a65a3673fab6f483c80d4b89e9015e]
 * [source: https://arxiv.org/abs/0903.2207 section 2; commit=6faa5aab47a65a3673fab6f483c80d4b89e9015e]
 */

import {
  Atom,
  Expression,
  MettaError,
  Space,
  type Derivation,
  type MeTTa,
  type TraceEvent,
} from "metta-node";
import {
  bounded,
  deriveSync,
  emptied,
  isolated,
  rehome,
  restored,
  traceSync,
} from "./reduce-isolation.js";
import {
  DEFAULT_MAX_EVENTS,
  type Collected,
  type Match,
  type PathState,
  type Reduction,
  type ReductionFrame,
} from "./reduce-model.js";
import {
  failedTraceCalls,
  hasNestedSteps,
  includeCollapseFrames,
  includePrunedFrames,
  includeTraceFrames,
  parallelTraceFrames,
  TraceStructureError,
  traceFrames,
} from "./reduce-trace.js";
import {
  atomKey,
  collapsePlan,
  combinePaths,
  enginePath,
  hyperposePlan,
  isValue,
  proofPath,
  sameAtom,
  uniqueAtoms,
  validateReductionOptions,
  type PrunedCalls,
} from "./reduce-walk.js";
import type { Binding } from "./substitution.js";

export {
  DEFAULT_MAX_EVENTS,
  emptied,
  isolated,
  type Collected,
  type Match,
  type Reduction,
  type ReductionFrame,
};

/** Controls for completed-run analysis. The answer-producing run is unbounded. */
export interface ReductionOptions {
  /** Program context. The engine root is used when this is absent. */
  readonly space?: Space;
  /** Explanatory frames before the authoritative final answer. */
  readonly maxSteps?: number;
  /** Whether confirmed empty branches should be drawn. */
  readonly showPruned?: boolean;
  /** Maximum public trace events retained for corroborating detail. */
  readonly maxEvents?: number;
  /** Engine inferences available to derivation and visual path analysis. */
  readonly maxInferences?: number;
}

interface ResolvedOptions {
  readonly space: Space;
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxEvents: number;
  readonly maxInferences: number;
}

function optionsOf(engine: MeTTa, options: ReductionOptions): ResolvedOptions {
  const resolved: ResolvedOptions = {
    space: options.space ?? engine.self,
    maxSteps: options.maxSteps ?? 300,
    showPruned: options.showPruned ?? false,
    maxEvents: options.maxEvents ?? DEFAULT_MAX_EVENTS,
    maxInferences: options.maxInferences ?? 2_000_000,
  };
  if (!(resolved.space instanceof Space)) {
    throw new TypeError(`space must be a metta-node Space, got ${typeof resolved.space}`);
  }
  validateReductionOptions(
    resolved.maxSteps,
    resolved.showPruned,
    resolved.maxEvents,
  );
  if (!Number.isInteger(resolved.maxInferences) || resolved.maxInferences < 1) {
    throw new RangeError(
      `maxInferences must be a positive integer, got ${String(resolved.maxInferences)}`,
    );
  }
  return resolved;
}

/** Every engine refusal inside one thrown value, or null when it is not one. */
function refusals(error: unknown): MettaError[] | null {
  if (error instanceof MettaError) return [error];
  // A channel that refuses AND leaves a space unrestored arrives as one
  // AggregateError from `withCleanup`, and both halves are still engine
  // refusals. Unwrapping them keeps the rule the same as Python's, where the
  // restoration runs in a `finally` and its exception is classified on its own
  // type: the channel's detail is lost and the call is not.
  if (error instanceof AggregateError && error.errors.length > 0) {
    const inner = error.errors.map((held: unknown) => refusals(held));
    if (inner.every((held) => held !== null)) return inner.flat() as MettaError[];
  }
  return null;
}

/** Read a corroborating channel, recording a metta-node refusal as lost detail. */
function evidence<T>(what: string, missing: string[], gather: () => T): T | null {
  try {
    return gather();
  } catch (error) {
    const declined = refusals(error);
    if (declined === null) throw error;
    for (const held of declined) missing.push(`${what}: ${held.name}: ${held.message}`);
    return null;
  }
}

/**
 * What pymetta's `eval` would answer, from metta-node's statuses.
 *
 * Everything but `empty`, and the `not-reducible` row is the reason. pymetta
 * hands a term it cannot reduce back AS its own answer, so the two line up
 * exactly [measured 2026-09-05]:
 *
 *     (f 1)        ['one']          value:one
 *     (f 2)        []               empty:none
 *     (+ 1 2)      ['3']            value:3
 *     nosuchthing  ['nosuchthing']  not-reducible:nosuchthing
 *     (empty)      []               empty:none
 *
 * `reduceWalk` filters to `value` alone, and that is not an inconsistency: it
 * asks what a term reduces TO, and drops a successor equal to the term itself
 * anyway, which is what a `not-reducible` row is.
 */
function answersOf(engine: MeTTa, space: Space, query: Atom): Atom[] {
  return engine
    .evalStatus(query, space)
    .filter((row) => row.status !== "empty")
    .map((row) => row.answer);
}

function pathSignature(path: readonly PathState[]): string {
  return path
    .map(
      (state) =>
        `${atomKey(state.atom)}|` +
        state.bindings
          .map((binding) => `${binding.name}=${atomKey(binding.value)}`)
          .join(";"),
    )
    .join("\n");
}

function uniquePaths(paths: readonly (readonly PathState[])[]): PathState[][] {
  const seen = new Set<string>();
  const result: PathState[][] = [];
  for (const path of paths) {
    const signature = pathSignature(path);
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push([...path]);
  }
  return result;
}

/** Confirm empty parallel lanes through isolated status probes. */
function parallelPrunedIndices(
  engine: MeTTa,
  space: Space,
  branches: readonly Atom[],
  maxInferences: number,
): ReadonlySet<number> {
  const pruned = new Set<number>();
  branches.forEach((branch, index) => {
    const statuses = restored(engine, space, () =>
      bounded(engine, maxInferences, () => engine.evalStatus(branch, space)),
    );
    if (statuses.length > 0 && statuses.every((row) => row.status === "empty")) {
      pruned.add(index);
    }
  });
  return pruned;
}

function homeBinding(binding: Binding, scratch: Space, base: Space): Binding {
  return { ...binding, value: rehome(binding.value, scratch, base) };
}

function homeCollected(item: Collected, scratch: Space, base: Space): Collected {
  return { ...item, atom: rehome(item.atom, scratch, base) };
}

function homeMatch(match: Match, scratch: Space, base: Space): Match {
  return {
    ...match,
    atom: rehome(match.atom, scratch, base),
    bindings: match.bindings.map((binding) => homeBinding(binding, scratch, base)),
    carried: match.carried.map((binding) => homeBinding(binding, scratch, base)),
    holes: match.holes.map((binding) => homeBinding(binding, scratch, base)),
  };
}

// What ends a MeTTa token, and therefore what a space name may sit against.
// Anything else continues the name, so `&pettagrapher-scratch-1` inside
// `&pettagrapher-scratch-1x` is not that space.
const NAME_CHARACTER = "[^\\s()\\[\\]{}'\",;]";

function quoted(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
}

/**
 * Rename the scratch back to the caller's space, and rename nothing else.
 *
 * A label and a diagnostic are TEXT, and replacing every occurrence of the
 * scratch's name in them renamed identifiers that merely start with it: a
 * program holding `&pettagrapher-scratch-1x` was drawn with the frontier
 * `(add-atom &pettagrapher-scratch-1x (a b))` under the label
 * `evaluate (add-atom &selfx (a b))`, which names a space the program never had
 * [measured 2026-09-05, ai-tmp/port/hometext.mjs]. The name is a whole token or
 * it is somebody else's.
 */
function homeText(value: string, scratch: Space, base: Space): string {
  const whole = new RegExp(
    `(?<!${NAME_CHARACTER})${quoted(scratch.name)}(?!${NAME_CHARACTER})`,
    "g",
  );
  return value.replace(whole, base.name);
}

function homeFrame(
  source: ReductionFrame,
  scratch: Space,
  base: Space,
): ReductionFrame {
  return {
    ...source,
    frontier: source.frontier.map((atom) => rehome(atom, scratch, base)),
    label: homeText(source.label, scratch, base),
    collected: source.collected.map((item) => homeCollected(item, scratch, base)),
    spaces: source.spaces.map(([key, name]) => [
      key,
      name === scratch.name ? base.name : name,
    ]),
    matches: source.matches.map((match) => homeMatch(match, scratch, base)),
  };
}

interface AnalysisInput {
  readonly engine: MeTTa;
  readonly space: Space;
  readonly query: Atom;
  readonly answers: readonly Atom[];
  readonly parallelBranches: readonly Atom[] | null;
  readonly traceEvents: readonly TraceEvent[];
  readonly missing: string[];
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxInferences: number;
}

/** Reconstruct frames after the answer-producing run has completed. */
function analyse(input: AnalysisInput): Reduction {
  const {
    engine,
    space,
    query,
    answers,
    parallelBranches,
    traceEvents,
    missing,
    maxSteps,
    showPruned,
    maxInferences,
  } = input;
  // One channel, bounded, in a space put back afterwards. The bound is on the
  // channel and NOT on the restoration; see `bounded`.
  const channel = <T>(gather: () => T): T =>
    restored(engine, space, () => bounded(engine, maxInferences, gather));
  const collapsed = bounded(engine, maxInferences, () =>
    collapsePlan(engine, space, query),
  );
  const collapsedCompletions =
    collapsed !== null && answers.length === 1 && answers[0] instanceof Expression
      ? [...answers[0].items]
      : [];

  let proofs: Derivation[] = [];
  let includeSuccess = false;
  if (parallelBranches === null) {
    const derived = evidence("derivation", missing, () =>
      channel(() => deriveSync(engine, space, query)),
    );
    proofs = (derived ?? []).filter((proof) =>
      answers.some((answer) => sameAtom(proof.answer, answer)),
    );
    includeSuccess = !hasNestedSteps(proofs);
  }

  const pruned: PrunedCalls | null = showPruned ? new Map<string, Atom>() : null;
  const paths: PathState[][] = [];
  for (const proof of proofs) {
    const explained = channel(() =>
      proofPath(engine, space, proof, maxSteps, pruned, missing),
    );
    // Null is a proof that carries no step for its own call. The walk below is
    // given that answer instead, because it can say how rather than only that.
    if (explained !== null) paths.push(explained);
  }

  const tracedFailures =
    showPruned && parallelBranches === null ? failedTraceCalls(traceEvents) : [];
  const represented = new Set(paths.map((path) => atomKey(path.at(-1)?.atom ?? query)));
  for (const answer of uniqueAtoms(answers)) {
    if (represented.has(atomKey(answer))) continue;
    paths.push(
      channel(() => enginePath(engine, space, query, answer, maxSteps, pruned, missing)),
    );
  }

  let frames = combinePaths(query, answers, uniquePaths(paths), maxSteps, missing);
  const prunedIndices =
    parallelBranches !== null && showPruned
      ? parallelPrunedIndices(engine, space, parallelBranches, maxInferences)
      : new Set<number>();
  let supplemental: ReductionFrame[];
  try {
    supplemental =
      parallelBranches === null
        ? traceFrames(traceEvents, {
            includeSuccess,
            includeFailed: showPruned,
          })
        : parallelTraceFrames(traceEvents, parallelBranches, {
            showPruned,
            prunedIndices,
            collapsedCompletions,
          });
  } catch (error) {
    if (
      !(
        error instanceof TypeError ||
        error instanceof RangeError ||
        error instanceof TraceStructureError
      )
    ) {
      throw error;
    }
    supplemental = [];
    missing.push(`trace: ${error.message}`);
  }
  frames = includeTraceFrames(frames, supplemental, maxSteps, missing);
  if (collapsed !== null) {
    if (answers.length !== 1) {
      throw new Error("PeTTa collapse produced more than one collection boundary answer");
    }
    frames = includeCollapseFrames(frames, answers[0] as Atom, maxSteps, missing);
  }
  if (showPruned) {
    const tracedKeys = new Set(tracedFailures.map(atomKey));
    const structural = [...(pruned?.values() ?? [])].filter(
      (call) => !tracedKeys.has(atomKey(call)),
    );
    frames = includePrunedFrames(frames, structural, maxSteps, missing);
  }
  return {
    query,
    answers,
    frames,
    boundaryOnly: frames.length <= 2,
    missing,
  };
}

/**
 * Run `query` fully, then infer substitution, branch, trace, and collection
 * frames without leaving any evaluation or analysis writes in the engine.
 */
export function reductionTrace(
  engine: MeTTa,
  query: Atom,
  options: ReductionOptions = {},
): Reduction {
  if (!(query instanceof Atom)) {
    throw new TypeError(`query must be a metta-node Atom, got ${typeof query}`);
  }
  const resolved = optionsOf(engine, options);
  return isolated(engine, resolved.space, (scratch, unphotographed) => {
    const privateQuery = rehome(query, resolved.space, scratch);

    // Execution is deliberately first and unbounded. Every later channel
    // interprets a completed answer and cannot change it.
    const answers = restored(engine, scratch, () =>
      answersOf(engine, scratch, privateQuery),
    );
    if (
      answers.length > 0 &&
      uniqueAtoms(answers).length === 1 &&
      sameAtom(privateQuery, answers[0] as Atom) &&
      !isValue(privateQuery)
    ) {
      throw new RangeError(`query does not reduce: ${atomKey(privateQuery)}`);
    }

    const missing: string[] = [...unphotographed];
    const branches = hyperposePlan(engine, scratch, privateQuery);
    // Trace precedes derivation. The Python oracle measured that reversing
    // these calls changes later trace detail for programs which write.
    const traced = evidence("trace", missing, () =>
      restored(engine, scratch, () =>
        traceSync(engine, scratch, privateQuery, resolved.maxEvents),
      ),
    );
    if (traced?.truncated) {
      missing.push(
        `trace: stopped at the ${resolved.maxEvents.toLocaleString("en-US")}-event ` +
          "bound, so what is drawn from it is a prefix",
      );
    }

    const reduction = analyse({
      engine,
      space: scratch,
      query: privateQuery,
      answers,
      parallelBranches: branches,
      traceEvents: traced === null ? [] : [...traced],
      missing,
      maxSteps: resolved.maxSteps,
      showPruned: resolved.showPruned,
      maxInferences: resolved.maxInferences,
    });
    // The scratch comes back as `&self` rather than as the caller's own space
    // name. `rehome` made the two the same thing on the way IN -- a program's
    // `&self` and the space it was handed both became the scratch -- so the
    // inverse has to choose one, and `&self` is what the program wrote and what
    // the drawing's own space box is labelled. Naming the caller's space
    // instead drew `!(add-atom &self (learned 7))` as
    // `(add-atom &pg-program (learned 7))` for exactly the frames in which it
    // was running, while the same call waiting its turn beside it still said
    // `&self`: one call, two spellings, and neither of them the program's
    // [measured 2026-09-05, ai-tmp/port/program_py.py against
    // build/probe/program.js: 6 differences across two of its fifteen programs,
    // and 0 with this]. It is the identity for a caller that passes no space,
    // which is every reduction the corpus sweep and the fixtures record.
    const home = engine.self;
    return {
      query,
      answers: reduction.answers.map((atom) => rehome(atom, scratch, home)),
      frames: reduction.frames.map((item) => homeFrame(item, scratch, home)),
      boundaryOnly: reduction.boundaryOnly,
      missing: reduction.missing.map((item) => homeText(item, scratch, home)),
    };
  });
}
