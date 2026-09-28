/**
 * Purpose: run one TSMeTTa query to completion, then reconstruct the truthful
 *   sequence of semantic frames which explains its authoritative answers.
 * Assumes: `evalStatus` is the synchronous answer authority; derivation and
 *   trace are corroborating channels which may refuse without changing those
 *   answers; `reduce-isolation` leaves nothing a channel wrote in the engine
 *   [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a single-job channel leaves no
 *   write behind and sees what the program imported"].
 * Guarantees: evaluation finishes before analysis starts; empty, declined,
 *   and reduced statuses remain distinct; every final frontier equals the
 *   engine's answers including duplicate occurrences, each closure in them
 *   drawn as the lambda it was made from where the walk met that lambda, while
 *   `answers` keeps the engine's own atoms; every channel runs in the caller's
 *   program space, and that space is spelled `&self` in every returned atom and
 *   label, as the program wrote it.
 *   [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a program's own space is drawn as
 *   &self and a space whose name extends it keeps its name"]
 *   [tested 2026-09-27T05:36:59+10:00: test/closure-drawing.test.ts]
 *   A resource bound reached by the analysis costs one channel's detail, named
 *   in `missing`, and never the call.
 *   [tested 2026-09-27T01:24:10+10:00: test/reduction.test.ts "an inference bound costs the
 *   analysis its detail and never the call", bounds 1 to 16,384]
 *   Each frame's `held` names every argument its calls take as written, and
 *   of a rule's instance only its body's, by the walk's own `heldArguments`,
 *   read after the walk with the types the call ran under [tested
 *   2026-09-27T18:38:33+10:00: test/held-edges.test.ts "is held exactly where
 *   its frame says a form holds that argument" and "into an if's branches and
 *   a let's pattern and body"].
 * Fails when: the authoritative evaluation refuses, which TSMeTTa's own limits
 *   also end in, or the query is unreduced and is not already a value. No bound
 *   of this module's stops the evaluation: it runs first and unbounded
 *   [source 2026-09-27T09:16:12+10:00: src/reduction.ts `reductionTrace`,
 *   which runs `answersOf` outside `bounded` and throws RangeError "query
 *   does not reduce"].
 * Owns resources: none of its own. Each channel's scope or photograph belongs
 *   to `reduce-isolation`, which releases or restores it when the channel
 *   returns or throws [source: src/reduction.ts `reductionTrace`, which opens
 *   every scope through `callIsolation` and `speculated`].
 * Decides: a channel that is one engine job runs in TSMeTTa's speculative
 *   scope; the walks of a call run there too when the engine's effect plan
 *   says the call writes nothing, and under a photograph otherwise
 *   (`walkIsolation`). Nothing here predicts an effect from a call's syntax.
 *   Each equation of the space with a gap in its head is given a probe of the
 *   engine's own equation matcher first, before any scope opens, since a job
 *   in a speculative scope keeps nothing it wrote (`analysis.probeEquations`).
 * [source 2026-09-26T22:45:46+10:00:
 *   MeTTaScript packages/grapher/src/reduce.ts, blob
 *   94354cabf17867cb1ffb99929e285bd0de7305e2, at commit
 *   a9a5e7f0c0db3da26af244ba8dcc4762bae8560a in /home/user/Dev/MeTTaLingo, whose origin
 *   is MesTTo/MeTTaScript. That commit is local to `feat/one-substrate-symbols` and no
 *   remote branch contains it, so a github.com permalink to it does not resolve]
 * [source 2026-09-26T22:43:50+10:00: https://arxiv.org/abs/0903.2207 section 2]
 */

import {
  Atom,
  Expression,
  MettaError,
  Space,
  mapTerm,
  type Derivation,
  type MeTTa,
  type TraceEvent,
} from "tsmetta";
import { Closures } from "./closures.js";
import { probeEquations } from "./analysis.js";
import {
  bounded,
  callIsolation,
  deriveSync,
  speculated,
  traceSync,
  type CallIsolation,
} from "./reduce-isolation.js";
import {
  DEFAULT_MAX_EVENTS,
  DEFAULT_MAX_INFERENCES,
  DEFAULT_MAX_STEPS,
  renamedFrame,
  type AtomPath,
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
  includeParallelFrames,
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
  failurePath,
  gappedEquationsOf,
  heldArguments,
  hyperposePlan,
  isValue,
  proofPath,
  sameAtom,
  specialFormsOf,
  uniqueAtoms,
  validateReductionOptions,
  type PrunedCalls,
} from "./reduce-walk.js";

export {
  DEFAULT_MAX_EVENTS,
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
  /**
   * What each closure the engine answers is drawn as. A program's calls share
   * one, so a closure one call stores is drawn as its lambda where a later
   * call's field holds it; a reduction given none starts its own.
   */
  readonly closures?: Closures;
}

interface ResolvedOptions {
  readonly space: Space;
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxEvents: number;
  readonly maxInferences: number;
  readonly closures: Closures;
}

function optionsOf(engine: MeTTa, options: ReductionOptions): ResolvedOptions {
  const resolved: ResolvedOptions = {
    space: options.space ?? engine.self,
    maxSteps: options.maxSteps ?? DEFAULT_MAX_STEPS,
    showPruned: options.showPruned ?? false,
    maxEvents: options.maxEvents ?? DEFAULT_MAX_EVENTS,
    maxInferences: options.maxInferences ?? DEFAULT_MAX_INFERENCES,
    closures: options.closures ?? new Closures(),
  };
  if (!(resolved.space instanceof Space)) {
    throw new TypeError(`space must be a TSMeTTa Space, got ${typeof resolved.space}`);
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
  // A walk that refuses AND leaves a space unrestored arrives as one
  // AggregateError from the photograph's cleanup, and both halves are still engine
  // refusals. Unwrapping them classifies each half on its own type, so the
  // channel's detail is lost and the call is not.
  if (error instanceof AggregateError && error.errors.length > 0) {
    const inner = error.errors.map((held: unknown) => refusals(held));
    if (inner.every((held) => held !== null)) return inner.flat() as MettaError[];
  }
  return null;
}

/** Read a corroborating channel, recording a TSMeTTa refusal as lost detail. */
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
 * The answers TSMeTTa's statuses give for a query: every row but `empty`.
 *
 * A `not-reducible` row is kept, because a term that does not reduce is its
 * own answer. With `(= (f 1) one)` stored, the statuses are [measured
 * 2026-09-26T22:45:34+10:00: ai-tmp/comments-proof/ai-comments-claims.mjs T7]:
 *
 *     (f 1)        value:one
 *     (f 2)        empty:none
 *     (+ 1 2)      value:3
 *     nosuchthing  not-reducible:nosuchthing
 *     (empty)      empty:none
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

/** A trace event with its terms drawn as the walk draws them, a closure as its lambda. */
function drawnEvent(event: TraceEvent, closures: Closures): TraceEvent {
  return event.kind === "exit"
    ? { ...event, term: closures.drawn(event.term), answer: closures.drawn(event.answer) }
    : { ...event, term: closures.drawn(event.term) };
}

/** Confirm empty parallel lanes through isolated status probes. */
function parallelPrunedIndices(
  engine: MeTTa,
  space: Space,
  branches: readonly Atom[],
  maxInferences: number,
  isolation: CallIsolation,
  missing: string[],
): ReadonlySet<number> {
  const pruned = new Set<number>();
  evidence("pruned branches", missing, () =>
    isolation.job(() =>
      bounded(engine, maxInferences, () => {
        branches.forEach((branch, index) => {
          const statuses = engine.evalStatus(branch, space);
          if (statuses.length > 0 && statuses.every((row) => row.status === "empty")) {
            pruned.add(index);
          }
        });
      }),
    ),
  );
  return pruned;
}

// What ends a MeTTa token, and therefore what a space name may sit against.
// Anything else continues the name, so `&ws-1` inside `&ws-1x` is not that
// space.
const NAME_CHARACTER = "[^\\s()\\[\\]{}'\",;]";

function quoted(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
}

/**
 * Text with each whole name `renames` holds spelled as it maps to. A name is a
 * whole token or it is somebody else's, so `&ws-1` inside `&ws-1x` stays, and
 * the longest name is tried first where one begins another.
 * Time: O(t) over the t characters of a text, after one pattern of the names.
 */
export function renamedWords(renames: ReadonlyMap<string, string>): (value: string) => string {
  if (renames.size === 0) return (value) => value;
  const names = [...renames.keys()].sort((left, right) => right.length - left.length).map(quoted).join("|");
  const whole = new RegExp(`(?<!${NAME_CHARACTER})(?:${names})(?!${NAME_CHARACTER})`, "g");
  return (value) => value.replace(whole, (name) => renames.get(name) ?? name);
}

/** An atom with the program's own space spelled `&self`, as the program wrote it (`spelledAsSelf`). */
export function selfSpelled(value: Atom, space: Space, self: Space): Atom {
  if (space.name === self.name) return value;
  return mapTerm(value, (leaf) => leaf.kind === "space" && leaf.text === space.name ? self.handle : leaf);
}

/**
 * The query with `&self` spelled as the program's own space, which is what
 * every channel asks.
 *
 * TSMeTTa's derivation door does not resolve a built term's `&self` to the
 * space it is handed, where its evaluation door does: `eval` passes the term
 * through `metta_substitute_self` and `derivation` solves the decoded term as
 * it came [source: tsmetta@0.0.1-alpha.2 bridge.pl lines 1209-1214, 1669-1674
 * and 2122-2130]. Deriving `(import! &self (library lib_statistics))` in
 * `&ws-import` passes a 2,000,000-inference bound, where
 * `(import! &ws-import (library lib_statistics))` derives `true` in 95 ms
 * [measured 2026-09-27T00:25:59+10:00: ai-tmp/ai-probe-isolation-import3.mjs].
 * Every channel is asked the same spelling, so the proof's paths and the
 * walks' run over the same atoms, and `spelledAsSelf` writes `&self` back.
 */
function selfAsHandle(query: Atom, space: Space): Atom {
  return mapTerm(query, (leaf) =>
    leaf.kind === "space" && leaf.text === "&self" ? space.handle : leaf,
  );
}

/**
 * Every argument a frame's calls take as written, as `[head, path]` with the
 * head counted from the first head in focus (`ReductionFrame.held`), by the
 * walk's own `heldArguments`. A rule's instance, one of the last
 * `matches.length` heads, is `(= Call Body)`, and only its body is evaluated
 * next, so only the body's are counted.
 * Time: O(n) over the n subterms in focus, plus the `get-type`s `cache` keeps.
 */
function heldIn(
  engine: MeTTa,
  space: Space,
  made: ReductionFrame,
  cache: Map<string, ReadonlySet<number>>,
): (readonly [number, AtomPath])[] {
  const [offset, count] = made.focus ?? [0, made.frontier.length];
  const held: (readonly [number, AtomPath])[] = [];
  for (let head = 0; head < count; head += 1) {
    const atom = made.frontier[offset + head];
    const rule = head >= count - made.matches.length;
    const term = rule ? (atom instanceof Expression ? atom.items[2] : undefined) : atom;
    if (term === undefined) continue;
    for (const path of heldArguments(engine, space, term, cache)) held.push([head, rule ? [2, ...path] : path]);
  }
  return held;
}

/**
 * A reduction with the program's own space spelled `&self`, as the program
 * wrote it, and nothing else renamed.
 *
 * Every channel runs in the space the caller hands over, and a program run in
 * a space of its own is reduced under that space's name wherever the engine
 * resolves `&self`: in `&ws-1` the derivation of `(children-of tom)` reports the
 * equation it fired as `(= (children-of $a) (match &ws-1 (parent $a $b) $b))`,
 * where the space holds it as written, `(match &self ...)`
 * [measured 2026-09-26T23:38:37+10:00: ai-tmp/ai-probe-isolation-home.mjs].
 * The workspace runs each program in a fresh `&ws-N`, so the same program
 * would otherwise be drawn under a different name each time it ran. In the
 * engine root the two are one space and the reduction comes back unchanged.
 *
 * An atom is renamed by its space handles, through TSMeTTa's `mapTerm`, which
 * rebuilds a term on an explicit stack, so depth stays data. A label and a
 * diagnostic are TEXT, and replacing every occurrence of the name in them
 * would rename identifiers that merely start with it: `(add-atom &ws-1x (a b))`
 * would be labelled `evaluate (add-atom &selfx (a b))`, which names a space
 * the program never had. The name is a whole token or it is somebody else's
 * [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a program's own space is drawn as
 * &self and a space whose name extends it keeps its name"].
 */
function spelledAsSelf(reduction: Reduction, space: Space, self: Space): Reduction {
  if (space.name === self.name) return reduction;
  const atom = (value: Atom): Atom => selfSpelled(value, space, self);
  const words = renamedWords(new Map([[space.name, self.name]]));
  return {
    query: reduction.query,
    answers: reduction.answers.map(atom),
    frames: reduction.frames.map((held) => renamedFrame(held, atom, words)),
    boundaryOnly: reduction.boundaryOnly,
    missing: reduction.missing.map(words),
  };
}

interface AnalysisInput {
  readonly engine: MeTTa;
  readonly space: Space;
  readonly isolation: CallIsolation;
  readonly query: Atom;
  readonly answers: readonly Atom[];
  readonly parallelBranches: readonly Atom[] | null;
  readonly traceEvents: readonly TraceEvent[];
  readonly missing: string[];
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxInferences: number;
  readonly closures: Closures;
}

/** Reconstruct frames after the answer-producing run has completed. */
function analyse(input: AnalysisInput): Reduction {
  const {
    engine,
    space,
    isolation,
    query,
    answers,
    parallelBranches,
    traceEvents,
    missing,
    maxSteps,
    showPruned,
    maxInferences,
    closures,
  } = input;
  // One channel, bounded, isolated as this call's effect plan allows. The bound
  // is on the channel and NOT on a restoration after it; see `bounded`.
  const job = <T>(gather: () => T): T =>
    isolation.job(() => bounded(engine, maxInferences, gather));
  const walk = <T>(gather: () => T): T =>
    isolation.walk(() => bounded(engine, maxInferences, gather));
  // Reads the stored equations and evaluates nothing of the call, so the scope
  // is sound for it whatever the call does. Detail like any other channel's:
  // run outside `evidence`, a bound reached reading the equations refused the
  // whole call ((fact 3) under 800 inferences), not a collapse included.
  const collapsed = evidence("collapse", missing, () =>
    speculated(engine, () =>
      bounded(engine, maxInferences, () => collapsePlan(engine, space, query)),
    ),
  );

  let proofs: Derivation[] = [];
  let includeSuccess = false;
  if (parallelBranches === null) {
    const derived = evidence("derivation", missing, () =>
      job(() => deriveSync(engine, space, query)),
    );
    proofs = (derived ?? []).filter((proof) =>
      answers.some((answer) => sameAtom(proof.answer, answer)),
    );
    includeSuccess = !hasNestedSteps(proofs);
  }

  const pruned: PrunedCalls | null = showPruned ? new Map<string, Atom>() : null;
  // A lambda a walk ends on stands for the closure its answer holds only when
  // that answer is the query's one value; see `WalkOptions.only`.
  const only = (): boolean => uniqueAtoms(answers).length === 1;
  const along = { pruned, missing, closures, only };
  const paths: PathState[][] = [];
  for (const proof of proofs) {
    const explained = walk(() => proofPath(engine, space, proof, maxSteps, along));
    // Null is a proof that carries no step for its own call. The walk below is
    // given that answer instead, because it can say how rather than only that.
    if (explained !== null) paths.push(explained);
  }

  const represented = new Set(paths.map((path) => atomKey(path.at(-1)?.atom ?? query)));
  for (const answer of uniqueAtoms(answers)) {
    if (represented.has(atomKey(closures.drawn(answer)))) continue;
    paths.push(walk(() => enginePath(engine, space, query, answer, maxSteps, along)));
  }
  // A query the engine answers nothing for has no answer to walk to, and is
  // walked to where it fails where the run says where: a `match` that takes
  // nothing, each atom it refuses drawn (`failurePath`).
  if (answers.length === 0) {
    const failed = walk(() => failurePath(engine, space, query, maxSteps, along));
    if (failed !== null) paths.push(failed);
  }

  let frames = combinePaths(query, answers, uniquePaths(paths), maxSteps, missing, closures);
  // Every atom below is the engine's, drawn once the walks have met every
  // lambda they are going to.
  const events = traceEvents.map((event) => drawnEvent(event, closures));
  const drawnAnswers = answers.map((answer) => closures.drawn(answer));
  const tracedFailures =
    showPruned && parallelBranches === null ? failedTraceCalls(events) : [];
  const collapsedCompletions =
    collapsed !== null && drawnAnswers.length === 1 && drawnAnswers[0] instanceof Expression
      ? [...drawnAnswers[0].items]
      : [];
  const prunedIndices =
    parallelBranches !== null && showPruned
      ? parallelPrunedIndices(engine, space, parallelBranches, maxInferences, isolation, missing)
      : new Set<number>();
  let supplemental: ReductionFrame[];
  try {
    supplemental =
      parallelBranches === null
        ? traceFrames(events, {
            includeSuccess,
            includeFailed: showPruned,
            ...(collapsed === null ? {} : { collapsed: collapsedCompletions }),
          })
        : parallelTraceFrames(events, parallelBranches, {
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
  frames =
    parallelBranches === null
      ? includeTraceFrames(frames, supplemental, maxSteps, missing)
      : includeParallelFrames(frames, supplemental, maxSteps, missing);
  if (collapsed !== null) {
    if (drawnAnswers.length !== 1) {
      throw new Error("collapse produced more than one collection boundary answer");
    }
    frames = includeCollapseFrames(frames, drawnAnswers[0] as Atom, maxSteps, missing);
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
 *
 * Every channel asks the caller's own space, so a program that imported a
 * library is analysed against what it imported: `(stats-mean (1 2))` after
 * `!(import! &self (library lib_statistics))` answers `3r2` here, where a copy
 * of the same 373 atoms raises an `AssertionError`
 * [measured 2026-09-26T23:55:45+10:00: ai-tmp/ai-probe-survey-stats.mjs]
 * [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a program that imports a library
 * draws the library's answer"].
 */
export function reductionTrace(
  engine: MeTTa,
  query: Atom,
  options: ReductionOptions = {},
): Reduction {
  if (!(query instanceof Atom)) {
    throw new TypeError(`query must be a TSMeTTa Atom, got ${typeof query}`);
  }
  const resolved = optionsOf(engine, options);
  const space = resolved.space;
  // The special forms the walk reads a form's held arguments by, asked before
  // anything here evaluates (`specialFormsOf`).
  specialFormsOf(engine);
  // Each equation with a gap in its head is fired by the engine's own
  // equation matcher through a probe, which has to be added before any
  // speculative scope opens, since a job there keeps nothing it wrote.
  probeEquations(engine, gappedEquationsOf(engine, space));
  const asked = selfAsHandle(query, space);
  const missing: string[] = [];
  const isolation = callIsolation(engine, space, asked, missing);

  // Execution is deliberately first and unbounded. Every later channel
  // interprets a completed answer and cannot change it.
  const answers = isolation.job(() => answersOf(engine, space, asked));
  if (
    answers.length > 0 &&
    uniqueAtoms(answers).length === 1 &&
    sameAtom(asked, answers[0] as Atom) &&
    !isValue(asked)
  ) {
    throw new RangeError(`query does not reduce: ${atomKey(query)}`);
  }

  // Reads the stored equations and evaluates nothing of the call.
  const branches = speculated(engine, () => hyperposePlan(engine, space, asked));
  // Trace precedes derivation, which `analyse` runs on the events it traced.
  const traced = evidence("trace", missing, () =>
    isolation.job(() => traceSync(engine, space, asked, resolved.maxEvents)),
  );
  if (traced?.truncated) {
    missing.push(
      `trace: stopped at the ${resolved.maxEvents.toLocaleString("en-US")}-event ` +
        "bound, so what is drawn from it is a prefix",
    );
  }

  const reduction = analyse({
    engine,
    space,
    isolation,
    query: asked,
    answers,
    parallelBranches: branches,
    traceEvents: traced === null ? [] : [...traced],
    missing,
    maxSteps: resolved.maxSteps,
    showPruned: resolved.showPruned,
    maxInferences: resolved.maxInferences,
    closures: resolved.closures,
  });
  // `&self` rather than the caller's own space name, because it is what the
  // program wrote and what the drawing's own space box is labelled. Naming the
  // caller's space drew `!(add-atom &self (learned 7))` as
  // `(add-atom &pg-program (learned 7))` for exactly the frames in which it
  // was running, while the same call waiting its turn beside it still said
  // `&self`: one call, two spellings, and neither of them the program's.
  // What each frame's forms take as written is read here, with the types
  // the call ran under.
  const lazy = new Map<string, ReadonlySet<number>>();
  const frames = reduction.frames.map((made) => ({ ...made, held: heldIn(engine, space, made, lazy) }));
  return { ...spelledAsSelf({ ...reduction, frames }, space, engine.self), query };
}
