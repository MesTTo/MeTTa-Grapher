/**
 * Purpose: infer truthful small-step reduction paths from a completed engine
 *   run, then combine those paths into the frontiers an animation draws.
 * Assumes: `analysis.rewrites` is registered before rolled-back analysis and
 *   answers which stored equations the engine's matcher, `unify-mod`, accepted;
 *   `evalStatus` is synchronous and its status distinguishes a value, an empty
 *   branch, and an unreduced term; no program's space gives a meaning to a
 *   symbol spelled `mettagrapher-mark-<n>`, which `standIns` stands in a
 *   form's parts, choosing names the form does not spell, or to
 *   `mettagrapher-taken` and `mettagrapher-refused`, which `matchSuccessors`
 *   asks `unify` to answer [assumed].
 * Guarantees: evaluation candidates follow MeTTa's leftmost-innermost order,
 *   an operator that is itself an expression first; lazy arguments are never
 *   forced, and a native form evaluates first exactly the arguments the
 *   engine evaluates before it acts (`EVALUATED_FIRST`);
 *   every final frontier is reconciled with the authoritative answers; all
 *   term-depth walks use explicit stacks; a lambda form is a value the walk
 *   never asks the engine to reduce, every atom the engine hands the walk is
 *   drawn through `Closures` first, so a state holds the lambda where the
 *   engine holds the closure it compiled, and a walk stops on a term that is
 *   its answer up to a closure the engine made from a lambda the term holds,
 *   never where a name the program wrote stands in the lambda's place
 *   [tested 2026-09-28T01:23:42+10:00: test/closure-drawing.test.ts,
 *   test/local-binding.test.ts, test/swallow.test.ts, whose data-bodied
 *   lambdas 02ee12c answered unreduced].
 *   A binder whose value stands outside the scope it binds, a lambda's
 *   arguments beside it and a `case`'s key beside its rows, first takes the
 *   value into its pattern on a step of its own (`swallowStates`), lighting
 *   the form, and then binds, fills and opens onto its body as `let` does; a
 *   `case` first tries its key against each row before the one the engine
 *   took, each on a step that changes no term and records what it tried
 *   (`PathState.tried`), and drops that row on the next [tested
 *   2026-09-28T01:23:42+10:00: test/swallow.test.ts, generated applications
 *   of one to three arguments and cases with none to three refusing rows].
 *   An argument is left to its form exactly where TSMeTTa passes it as
 *   written: a call's by the engine's rule for parameter types, a special
 *   form's as its own translation takes it, and a collection form's list is
 *   evaluated first [tested 2026-09-27T18:13:28+10:00:
 *   test/held-arguments.test.ts, the engine's own answers for fifteen
 *   parameter types and the steps drawn for three queries].
 *   A frame's redexes, moves, matches and bindings are what the paths that
 *   stepped into it did, each redex and move recorded once, and a promotion
 *   names a subterm that stood in the frame before and stands where the redex
 *   was [tested 2026-09-27T08:00:08+10:00: test/step-carries.test.ts "each
 *   promotion the walk records", every step of the 24 runs].
 *   A step of one of the engine's own operations on states records what it
 *   writes into a state and what token it binds to a state or a space, and a
 *   read of a state is a copy of its value carried onto where the read stood
 *   (`stateRole`, `stateRead`); a function a program defines is drawn by its
 *   equations, whatever its type [tested 2026-09-28T20:03:20+10:00:
 *   test/state-walk.test.ts, the generated programs and "a function a
 *   program defines to read a state is drawn by its equation, and the
 *   get-state it reaches reads"].
 *   A form that fires no stored equation and binds nothing is recorded handing
 *   over the part the engine answers when a fresh symbol stands there alone
 *   (`handoverStep`): a part it holds, or an item of one, as written, where the
 *   walk can go on from it, and otherwise each answer, carried from a settled
 *   part it stood as or else computed, whatever the form is called. A rule of
 *   the proof fires after the first form holding its part hands that part
 *   over, and a walk that stops short of its answer carries the answer from
 *   the last term only where the engine does [tested 2026-09-27T08:00:08+10:00:
 *   test/native-handover.test.ts, test/step-carries.test.ts "the operand a
 *   native control form selects is carried from where it stood, and both
 *   lanes draw it moving"].
 *   A native form with a definition in MeTTa, let* and every spelling of
 *   map-atom, filter-atom and foldl-atom, fires that definition (src/rules.metta)
 *   as a program's own equation fires, the rule drawn beside the call, its
 *   parts routed in and its body in the call's place, where the engine's own
 *   equation matcher says the rule applies and the engine instantiates its
 *   body; a program's equation with a gap in its head is fired the same way
 *   [tested 2026-09-28T10:35:03+10:00: test/rules.test.ts "each native form
 *   is drawn as its defining rules firing, one per item and one for the empty
 *   list, ending on the engine's answer" and "a program's equation with a
 *   rest pattern fires as the engine fires it, its body spliced"].
 *   A `match` against a space reads it as the engine does (`matchSuccessors`):
 *   every candidate is judged on one step, with an engine-confirmed near miss
 *   where renaming variable occurrences apart removes the failure. Taken
 *   atoms fork before their copies land on their own patterns, which stand
 *   bound, the space keeping the atom; its bindings fill the template; and
 *   the filled template is handed over, one answer's walk for each atom taken
 *   [source 2026-09-28T22:42:59+10:00: `readMatch`, `fetchStates` and
 *   `combinePaths`]. A query
 *   the engine answers nothing for is walked to where it fails
 *   (`failurePath`): while it has one way to go, and at a `match` that takes
 *   nothing, all candidate verdicts [source 2026-09-28T22:42:59+10:00:
 *   `failedMatch` and `failurePath`].
 * Fails when: the matcher bridge is unavailable, a resource limit interrupts
 *   analysis, or a derivation names an equation which cannot remain an
 *   expression. Ordinary engine refusal means no visual successor.
 *   A form that decides on the very part it returns is found handing it over
 *   only through a leaf marked inside that part, and a form whose decision a
 *   fresh symbol flipped towards the marked part would be read as handing it
 *   over, which no form of TSMeTTa 0.0.1-alpha.2's vocabulary was seen to do
 *   [measured 2026-09-27T06:53:13+10:00: 30 forms in ai-tmp/ai-answer-colours.mjs,
 *   none answering the mark set where it decides]. A form
 *   that reaches a host operation cannot be asked inside the speculative scope
 *   (ts-metta-issues.md entry 19), so its step stays a computed value. Over
 *   the 78 catalog and test sources the probes cost 2.1% more user
 *   instructions and 33% more engine jobs than the named `if` and `superpose`
 *   cases they replace [measured 2026-09-27T08:01:07+10:00:
 *   ai-tmp/ai-answer-bench.mjs under perf stat -e instructions:u, 409.26 G
 *   against 400.93 G at the least of three interleaved runs, 3,142 evalStatus
 *   jobs against 2,366].
 * Decides: equation applicability comes from `analysis.rewrites`, never host
 *   matching. Host unification only aligns values and repairs equation names.
 *   Which part a form hands over comes from the engine's answers to probes,
 *   never from the form's name, and a probe the engine refuses or one that
 *   runs past the inference bound shows nothing handed over, since the form
 *   it asks about is not the program's.
 * [source 2026-09-26T22:45:46+10:00:
 *   MeTTaScript packages/grapher/src/reduce.ts, blob
 *   94354cabf17867cb1ffb99929e285bd0de7305e2, at commit
 *   a9a5e7f0c0db3da26af244ba8dcc4762bae8560a in /home/user/Dev/MeTTaLingo, whose origin
 *   is MesTTo/MeTTaScript. That commit is local to `feat/one-substrate-symbols` and no
 *   remote branch contains it, so a github.com permalink to it does not resolve]
 * [source 2026-09-26T22:45:46+10:00:
 *   MeTTaScript packages/grapher/src/skeleton.ts, blob
 *   44d35144c310c53cf8daeab1b77c75e319cffde0, at the same unpublished commit
 *   a9a5e7f0c0db3da26af244ba8dcc4762bae8560a in /home/user/Dev/MeTTaLingo]
 */

import {
  Atom,
  Expression,
  MettaError,
  ResourceLimitError,
  SpaceHandle,
  Sym,
  Var,
  alphaEqual,
  exprOf,
  substitute,
  sym,
  toAtom,
  variable,
  termVars,
  unifyTerms,
  type Bindings,
  type Derivation,
  type MeTTa,
  type ProofNode,
  type Space,
  type StatusGroup,
  type Step as DerivationStep,
} from "tsmetta";
import { readable as lettered } from "tsmetta/derivation";
import * as analysis from "./analysis.js";
import { atomKey, canonicalAtom } from "./canonical.js";
import { Closures, holdsLambda, solvesFor, type Learned } from "./closures.js";
import { isLambda } from "./lambda.js";
import { apart, clash, ties } from "./match-witness.js";
import { text } from "./engine.js";
import { heads } from "./model.js";
import { effectsOf, speculated } from "./reduce-isolation.js";
import {
  frame,
  pathState,
  stepsCut,
  type AtomPath,
  type Born,
  type CandidateVerdict,
  type FrameKind,
  type LocalMove,
  type Match,
  type PathState,
  type ReductionFrame,
  type StoredRef,
} from "./reduce-model.js";
import type { Binding } from "./substitution.js";

/** One term a single visible rewrite produces, and what performed it. */
export interface Successor {
  /** The whole term after the rewrite. */
  readonly atom: Atom;
  /** Where inside the term the rewrite happened. */
  readonly at: AtomPath;
  /**
   * Where the thing that replaced the redex STOOD in it, when the rewrite
   * promoted a subterm rather than computing a value.
   *
   * `(if True X 1)` becomes `X`, and `X` was already there: it is the same term
   * moved, and everything else the form held is discarded. A grounded call is
   * the other kind -- `(* 1 1)` becomes `1` and that `1` is a new value the
   * engine computed, however much it looks like an operand -- and answers null.
   * Only the walk can tell them apart, and a drawing that guessed from the text
   * cannot: both look like a form whose answer is spelled the same as one of
   * its children.
   */
  readonly promoted: AtomPath | null;
  /** The equation or binder pattern drawn beside the term. */
  readonly instance: Atom | null;
  /** What the rewrite bound and where each value sat. */
  readonly bindings: readonly Binding[];
  /** Where each value stands after the body replaced the call. */
  readonly carried: readonly Binding[];
  /** The instance with its variables filled. */
  readonly bound: Atom | null;
  /** What the visible step did. */
  readonly label: string;
  /** The word used for what is taking values. */
  readonly subject: string;
  /**
   * Where an in-place binder keeps the pattern it binds and the body it hands
   * over, as paths into the whole term, so the binding is drawn inside the
   * call rather than as a rule instance beside it.
   */
  readonly local: readonly [AtomPath, AtomPath] | null;
  /**
   * Every subterm the rewrite carried to a new place: where it stood in the
   * term and where it stands in what the term became. `bindings` and `carried`
   * pair up into the values an equation carries; this is what a rewrite the
   * walk builds itself carries, such as a `let*` handing its value and body to
   * the `let` it expands into.
   */
  readonly moves: readonly LocalMove[];
  /**
   * How a binder whose values stand outside the scope they are bound in takes
   * them in, relative to the binder form at `at`, and null for any other step.
   * `inside` leaves it as it is, since `at` carries the prefix.
   */
  readonly swallow: Swallow | null;
  /**
   * How a `match` reads its space for the answer this successor stands for,
   * relative to the match form at `at`, and null for any other step.
   */
  readonly fetch: Fetch | null;
  /**
   * Each value the step writes into a state, by its path and the state as the
   * term names it, and each token it binds to a state (`stateRole`).
   */
  readonly writes: readonly (readonly [value: AtomPath, state: Atom])[];
  readonly aliases: readonly (readonly [token: Atom, state: Atom])[];
}

/**
 * How a binder takes in values standing outside the scope they are bound in,
 * relative to the binder form: a lambda's arguments, which stand beside the
 * lambda they are applied to, and a `case` key, which stands beside the rows it
 * is tried against. Each value is taken into its pattern and leaves its slot,
 * as Alligator Eggs' alligator eats the family beside her and Visual Lambda's
 * bubble covers its argument (the 2026-09-27 lambda survey, design A, which
 * the user chose). A `let` or `chain` binds a value its own form holds, and
 * takes nothing in.
 */
interface Swallow {
  /** Each pattern and the argument position of the value it takes, as `binderPlaces` pairs them. */
  readonly pairs: readonly (readonly [pattern: AtomPath, value: number])[];
  /** Where rows tried in turn stand, or null. */
  readonly list: AtomPath | null;
  /** The rows the engine tried and refused before the one it took, first to last. */
  readonly refused: readonly number[];
  /** What the step that takes the values in says it did. */
  readonly label: string;
}

/**
 * How a `match` reads its space, for the answer one successor stands for: the
 * verdicts for every candidate, in the order the space holds them,
 * and the atom it takes with the pattern as that atom binds it, the program's
 * own variables kept; `taken` is null for a match that takes nothing, which a
 * walk to failure ends on (`failurePath`). The copy lands `onto` the form's
 * pattern, its [2], whose bindings then fill its `template`, its [3], which
 * takes the form's place; a read of a state lands its copy onto the form
 * itself, `[]`, with no template, the value it lands as being the answer.
 */
interface Fetch {
  readonly verdicts: readonly CandidateVerdict[];
  readonly taken: { readonly atom: StoredRef; readonly bound: Atom } | null;
  readonly onto: AtomPath;
  readonly template: AtomPath | null;
}

type SuccessorOptions = Partial<Omit<Successor, "atom">>;

function successor(atom: Atom, options: SuccessorOptions = {}): Successor {
  return {
    atom,
    at: [],
    promoted: null,
    instance: null,
    bindings: [],
    carried: [],
    bound: null,
    label: "reduce the active expression",
    subject: "equation",
    local: null,
    moves: [],
    swallow: null,
    fetch: null,
    writes: [],
    aliases: [],
    ...options,
  };
}

/** Collected structurally pruned calls, keyed by their observed occurrence. */
export type PrunedCalls = Map<string, Atom>;

/** Whether an atom answers itself because it is already a value. */
export function isValue(atom: Atom): boolean {
  // A number, string, boolean or space handle is a value. A symbol, a variable
  // or a call is a name, and answering itself means no reduction happened.
  // `heads` is the one predicate shared by both drawing lanes, and a variable
  // heads nothing there, so a variable is named here rather than left to it.
  // This distinction keeps the one-line `ch01/02-string.metta` visible rather
  // than rejecting its subject.
  return !(atom instanceof Expression) && !(atom instanceof Var) && !heads(atom);
}

/** Validate the semantic-analysis and public-trace resource controls. */
export function validateReductionOptions(
  maxSteps: unknown,
  showPruned: unknown,
  maxEvents: unknown,
): asserts maxSteps is number {
  if (!Number.isInteger(maxSteps) || (maxSteps as number) < 1) {
    throw new RangeError(`maxSteps must be a positive integer, got ${String(maxSteps)}`);
  }
  if (typeof showPruned !== "boolean") {
    throw new TypeError(`showPruned must be boolean, got ${typeof showPruned}`);
  }
  if (!Number.isInteger(maxEvents) || (maxEvents as number) < 1) {
    throw new RangeError(`maxEvents must be a positive integer, got ${String(maxEvents)}`);
  }
}

export { atomKey } from "./canonical.js";

/** Whether two atoms are equal after engine-variable canonicalisation. */
export function sameAtom(first: Atom, second: Atom): boolean {
  return atomKey(first) === atomKey(second);
}

/** Keep the first occurrence of each alpha-stable atom. */
export function uniqueAtoms(atoms: readonly Atom[]): Atom[] {
  const seen = new Set<string>();
  const result: Atom[] = [];
  for (const atom of atoms) {
    const key = atomKey(atom);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(atom);
  }
  return result;
}

/** Require one engine result to be an atom. */
export function answerAtom(answer: unknown): Atom {
  if (!(answer instanceof Atom)) {
    throw new TypeError(`TSMeTTa evaluation returned a non-Atom ${typeof answer}`);
  }
  return answer;
}

/** Keep a state unless it puts exactly what the preceding state put on screen. */
function appendState(states: PathState[], state: PathState): void {
  const previous = states.at(-1);
  if (previous === undefined) {
    states.push(state);
    return;
  }
  const sameMatch =
    previous.match === null || state.match === null
      ? previous.match === null && state.match === null
      : sameAtom(previous.match, state.match);
  const unchanged = sameMatch && sameAtom(previous.atom, state.atom);
  // A substitution changes the semantic relation beside a stationary call, a
  // tried pattern refuses a value, a copy is carried out of a space and a
  // step lights a form, writes a state or names one, even when the two atoms
  // themselves have not changed.
  if (!unchanged || state.kind === "substitute" || state.tried.length > 0 || state.fetched.length > 0 ||
    state.verdicts.length > 0 || state.fork !== null ||
    state.lit.length > 0 || state.writes.length > 0 || state.aliases.length > 0) {
    states.push(state);
  }
}

/**
 * Give engine-generated variables stable readable names, and say which name
 * each engine variable got.
 *
 * The names are TSMeTTa's, `readable`'s `$a`, `$b` and on in appearance order,
 * and the map is read off its answer position by position, so it holds what
 * `readable` did rather than a second copy of its rule, and pairs each engine
 * variable exactly even where the name it got is one the author also wrote.
 * Both walks are iterative, because a term is as deep as a program makes it: a
 * peano example builds terms 2,500 levels deep. On a chain 200,000 deep this
 * takes 78 ms where the grapher's own rebuild took 116, and on 5,000 generated
 * terms, anonymous and underscored variables among them, the two agree, map
 * and all [measured 2026-09-27T09:38:03+10:00: ai-tmp/ai-probe-renamers.mjs,
 * against the rebuild's last build, 95f6354].
 * Time: O(N), N the term's nodes counted at every place they stand.
 */
export function machineVariables(atom: Atom): readonly [Atom, ReadonlyMap<string, string>] {
  const display = lettered(atom);
  const names = new Map<string, string>();
  const stack: [Atom, Atom][] = [[atom, display]];
  while (stack.length > 0) {
    const [was, now] = stack.pop() as [Atom, Atom];
    if (was instanceof Expression && now instanceof Expression) {
      for (let index = 0; index < was.items.length; index += 1) {
        stack.push([was.items[index] as Atom, now.items[index] as Atom]);
      }
    } else if (was instanceof Var && now instanceof Var && was.name.startsWith("_")) {
      names.set(was.name, now.name);
    }
  }
  return [display, names];
}

/**
 * One atom as it goes on screen, without the engine's process-local numbering.
 *
 * The same program drew `(f $_10 1)` on its first run and `(f $_20 1)` on its
 * second, changing even the width of its space box
 * [reported 2026-09-03].
 */
export function readable(atom: Atom): Atom {
  return canonicalAtom(atom);
}

/** The left and right sides of an equation, or null for any other atom. */
export function equationParts(equation: Atom): readonly [Atom, Atom] | null {
  if (
    !(equation instanceof Expression) ||
    equation.items.length !== 3 ||
    !(equation.items[0] instanceof Sym) ||
    equation.items[0].name !== "="
  ) {
    return null;
  }
  return [equation.items[1] as Atom, equation.items[2] as Atom];
}

/**
 * Repair an equation instance which renamed one source variable unevenly.
 *
 * `(fact 3)` once arrived with `$a` in its head and `$b` in its recursive
 * body, so substituting 3 left `(- $b 1)` and the engine refused it
 * [reported 2026-09-03]. The stored equation is the naming authority. Host
 * unification locates a candidate, while alpha equality is the acceptance
 * test which prevents an unrelated unifiable equation from collapsing names.
 */
export function aliasedEquation(engine: MeTTa, space: Space, equation: Atom): Atom | null {
  const parts = equationParts(equation);
  if (parts === null) return null;
  for (const stored of equationsOf(engine, space, parts[0])) {
    const bindings = unifyTerms(stored, equation);
    if (bindings === undefined) continue;
    const aligned = substitute(equation, bindings);
    if (alphaEqual(aligned, stored)) return aligned;
  }
  return null;
}

/** Find the first document-order occurrence of `target`. */
export function findPath(atom: Atom, target: Atom): AtomPath | null {
  const stack: [Atom, AtomPath][] = [[atom, []]];
  while (stack.length > 0) {
    const [current, path] = stack.pop() as [Atom, AtomPath];
    if (sameAtom(current, target)) return path;
    if (!(current instanceof Expression)) continue;
    for (let index = current.items.length - 1; index >= 0; index -= 1) {
      stack.push([current.items[index] as Atom, [...path, index]]);
    }
  }
  return null;
}

/** Replace one path and rebuild its ancestors without consuming call stack. */
export function replaceAt(atom: Atom, path: AtomPath, replacement: Atom): Atom {
  if (path.length === 0) return replacement;
  const ancestors: [Expression, number][] = [];
  let current = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) {
      throw new TypeError("replacement path descends through a non-expression");
    }
    const child = current.items[index];
    if (!Number.isInteger(index) || index < 0 || child === undefined) {
      throw new RangeError(`replacement path has no child ${index}`);
    }
    ancestors.push([current, index]);
    current = child;
  }
  let rebuilt = replacement;
  for (let at = ancestors.length - 1; at >= 0; at -= 1) {
    const [parent, index] = ancestors[at] as [Expression, number];
    const items = [...parent.items];
    items[index] = rebuilt;
    rebuilt = exprOf(items);
  }
  return rebuilt;
}

/** The symbol heading an expression. */
export function headName(atom: Atom): string | null {
  if (!(atom instanceof Expression) || atom.items.length === 0) return null;
  const head = atom.items[0];
  return head instanceof Sym ? head.name : null;
}

/** A structurally visible hyperpose fan-out. */
export function hyperposeBranches(atom: Atom): readonly Atom[] | null {
  if (
    headName(atom) === "hyperpose" &&
    atom instanceof Expression &&
    atom.items.length === 2 &&
    atom.items[1] instanceof Expression
  ) {
    return [...atom.items[1].items];
  }
  return null;
}

/** The nondeterministic computation enclosed by one collapse. */
export function collapseBody(atom: Atom): Atom | null {
  if (headName(atom) === "collapse" && atom instanceof Expression && atom.items.length === 2) {
    return atom.items[1] as Atom;
  }
  return null;
}

/**
 * Return the query and matching equation bodies at its outer boundary.
 *
 * The equations are asked for by head, through `equationsOf`, rather than
 * found by walking the space.
 */
export function rootForms(engine: MeTTa, space: Space, query: Atom): Atom[] {
  const forms = [query];
  for (const equation of equationsOf(engine, space, query)) {
    const parts = equationParts(equation);
    if (parts === null) continue;
    const bindings = unifyTerms(parts[0], query);
    if (bindings === undefined) continue;
    forms.push(substitute(parts[1], bindings));
  }
  return forms;
}

/** Find a root hyperpose, including one immediately enclosed by collapse. */
export function hyperposePlan(engine: MeTTa, space: Space, query: Atom): readonly Atom[] | null {
  for (const form of rootForms(engine, space, query)) {
    let branches = hyperposeBranches(form);
    if (branches === null) {
      const collapsed = collapseBody(form);
      branches = collapsed === null ? null : hyperposeBranches(collapsed);
    }
    if (branches !== null) return branches;
  }
  return null;
}

/** Find the collection boundary exposed by the query's root equation. */
export function collapsePlan(engine: MeTTa, space: Space, query: Atom): Atom | null {
  for (const form of rootForms(engine, space, query)) {
    const body = collapseBody(form);
    if (body !== null) return body;
  }
  return null;
}

/**
 * The engine's rows for a term, or none when the term is open or the engine
 * declines it.
 *
 * An open executable term is a pattern from a rule body, not a reduction the
 * completed run took. Evaluating `(prove $k (: $x $a))` in the backward
 * chainer enumerates the whole proof space and does not return. Variables in
 * arguments typed `Atom` or `Expression` remain data, otherwise compiled rules
 * such as `(add-atom &self (= (fib $n) ...))` stop one frame after firing
 * [reported 2026-09-02]. A resource limit is a stopped run, not an ordinary
 * refusal, and therefore propagates. Every other refusal is ordinary, whichever
 * class TSMeTTa gives it, as `equationsOf` and `engineBindings` treat theirs: a
 * builtin refusing a value is an `OperationError`, not an `EngineError`
 * [source: tsmetta@0.0.1-alpha.2 dist/errors.d.ts lines 210 and 431], and the
 * walk of `(stats-mean (1 2))` in the space that imported `lib_statistics`
 * meets `collections-expression` refusing an argument not yet instantiated
 * [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a program that imports a library
 * draws the library's answer"].
 */
function closedRows(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
): StatusGroup {
  if (openTerm(engine, space, atom, lazyCache)) return [];
  try {
    return engine.evalStatus(atom, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
}

/** What one subterm reduces to in one step, or nothing when the engine declines it. */
export function evalSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>> = new Map(),
): Atom[] {
  return uniqueAtoms(
    // `value` alone, unlike `reduction.answersOf`, and deliberately: a step is
    // something the term's head applied. A `not-reducible` row applied nothing
    // there, and what its arguments reduced to, `(wrap (+ 1 2))` answering
    // `(wrap 3)`, the walk reaches through the arguments, one step each
    // [measured 2026-09-27T02:53:21+10:00: ai-tmp/ai-binding-probe-status.mjs].
    closedRows(engine, space, atom, lazyCache)
      .filter((row) => row.status === "value")
      .map((row) => answerAtom(row.answer)),
  ).filter(
    (candidate) =>
      !sameAtom(candidate, atom) && !resolvesASpace(space, atom, candidate),
  );
}

/** Whether a step only resolved a leaf space handle to this space's own name. */
export function resolvesASpace(space: Space, atom: Atom, candidate: Atom): boolean {
  if (atom instanceof Expression) return false;
  return text(candidate) === space.name;
}

/**
 * Whether TSMeTTa passes an argument whose parameter is declared `type` as
 * written rather than evaluating it first.
 *
 * Its rule, `non_evaluated_parameter_type`, holds `Atom`; a refinement
 * `(Annotated T ...)` of a type it holds; a two-item type-position modifier,
 * `(:Atom T)` or `(:Expression T)`; and a type declared `DontEvalType`
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/typing.pl lines
 * 903-915, and _runtime/engine/metta/terms.pl lines 415-422 for the
 * modifiers]. That is the rule for a CALL, a function the program or the
 * engine defines. `Expression` itself is evaluated there, which the walk read
 * the other way, as an earlier reference semantics did: it drew no step for a
 * `car-atom`'s argument the engine reduced, and reduced a `(:Atom Number)`
 * argument the engine hands over as written [tested 2026-09-27T18:01:30+10:00:
 * test/held-arguments.test.ts, the engine answering `!(f (+ 1 2))` for a
 * `(-> T Atom)` declaration of each].
 *
 * A special form is translated by a clause of its own, which is what decides
 * its arguments, and every special form declaring an `Expression` parameter
 * takes it as written: `superpose` and `hyperpose` make a branch of each
 * element of their list, which is never evaluated whole, and `|->` and
 * `sealed` keep theirs as data [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/special_forms.pl, `translate_special_dl` for
 * each; and runtime.pl lines 514-519, `build_superpose_branches`]. Read as a
 * call's, `(superpose ((dead) live))` was drawn reducing `(dead)` inside the
 * list, a step the engine never takes. The collection forms, whose clauses
 * evaluate their list first although it is declared `Expression`, are named
 * with the binders in `heldPositions`.
 */
function passedAsWritten(engine: MeTTa, space: Space, type: Atom, special: boolean): boolean {
  let declared = type;
  while (
    declared instanceof Expression &&
    declared.items.length >= 2 &&
    declared.items[0] instanceof Sym &&
    declared.items[0].name === "Annotated"
  ) {
    declared = declared.items[1] as Atom;
  }
  if (declared instanceof Sym && (declared.name === "Atom" || (special && declared.name === "Expression"))) return true;
  if (declared instanceof Expression && declared.items.length === 2) {
    const modifier = declared.items[0];
    if (modifier instanceof Sym && (modifier.name === ":Atom" || modifier.name === ":Expression")) return true;
  }
  if (declared instanceof Var) return false;
  return evalSuccessors(engine, space, exprOf([sym("get-type"), declared])).some(
    (kind) => kind instanceof Sym && kind.name === "DontEvalType",
  );
}

const specialForms = new WeakMap<MeTTa, ReadonlySet<string>>();

/**
 * The engine's own special forms, `(special-forms)` as `analysis.engineHeads`
 * reads it, asked once per engine and kept.
 *
 * Asked before a walk rather than in the middle of one: reading them imports
 * `lib_reflect` into the analysis space, and done part way through a walk
 * that changed what the walk drew next, `(superpose ((dead) live))` reducing
 * `(dead)` inside its list, where asked first it changed nothing [measured
 * 2026-09-27T18:10:11+10:00: ai-tmp/ai-probe-choose.mjs and
 * ai-probe-choose-heads.mjs in the wt-held worktree]. `reductionTrace` asks
 * on entry, which every walk goes through.
 */
export function specialFormsOf(engine: MeTTa): ReadonlySet<string> {
  let names = specialForms.get(engine);
  if (names === undefined) {
    names = new Set([...analysis.engineHeads(engine)].filter(([, role]) => role === "control").map(([name]) => name));
    specialForms.set(engine, names);
  }
  return names;
}

/**
 * Which argument positions a head consumes unevaluated, by the first type the
 * engine gives the head, each parameter held where `passedAsWritten` says the
 * engine holds it.
 * Time: one `get-type` for the head and one per parameter type that is not
 * held by its shape, once per head, which `cache` keeps.
 */
export function lazyPositions(
  engine: MeTTa,
  space: Space,
  head: Atom,
  cache: Map<string, ReadonlySet<number>>,
): ReadonlySet<number> {
  const key = atomKey(head);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const positions = new Set<number>();
  const types = evalSuccessors(engine, space, exprOf([sym("get-type"), head]));
  const first = types[0];
  if (first instanceof Expression) {
    const typeHead = first.items[0];
    if (typeHead instanceof Sym && typeHead.name === "->") {
      const special = head instanceof Sym && specialFormsOf(engine).has(head.name);
      for (let index = 1; index < first.items.length - 1; index += 1) {
        if (passedAsWritten(engine, space, first.items[index] as Atom, special)) positions.add(index);
      }
    }
  }
  cache.set(key, positions);
  return positions;
}

/**
 * Where a local binder keeps the value it binds, and each pattern it may bind
 * that value to with the body the binding is for, as paths into the form.
 *
 * `let` and `chain` have one pattern. `case` and `switch` have one per row and
 * bind the first row the engine matches, which is asked of the engine, not
 * decided here. Every one of them evaluates its value before anything binds,
 * whatever its type says about the argument: `chain` is `let` with pattern and
 * value exchanged, which the engine translates through `let`'s own clause and
 * reads its pattern from the second argument [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/special_forms.pl lines 832-833,
 * `translate_special_dl(chain, Args, ...) :- translate_let_dl(Args, ...)`,
 * explained at lines 790-794, "CHAIN IS LET"; and line 1806,
 * `lambda_binder_form([chain, _, Pattern, _], Pattern)`], and `case` and
 * `switch` translate their key before `translate_case` tries the rows in order,
 * committing to the first whose pattern matches [source: the same file, lines
 * 722-747 and 769-778, and _runtime/engine/translator/runtime.pl lines 373-383,
 * `Goal = (Decide -> Then ; Next)`]. A `case` row whose pattern is `Empty` is
 * taken out of the rows and answers only for a key with no answers [source:
 * runtime.pl lines 366-371, `case_default_pair`], which the engine's own choice
 * of row already says. TSMeTTa 0.0.1-alpha.2 types them `(-> Atom Variable Atom
 * %Undefined%)` and `(-> Atom Expression %Undefined%)`
 * [tested 2026-09-27T01:28:15+10:00: ai-tmp/ai-binding-probe-case.mjs].
 *
 * A lambda applied to its arguments, `((|-> Params Body) Args...)`, is `let`
 * with the parameters for the pattern: each parameter binds the argument at
 * its place, each argument evaluated first, and the body is handed over.
 * TSMeTTa applies a written lambda head itself, compiling it once and calling
 * the closure [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/lowering.pl lines 904-922, case 3b], and gives a
 * lambda no type, `(get-type (|-> ($x) (+ $x 1)))` answering `%Undefined%`, so
 * no argument is held [measured 2026-09-27T04:14:35+10:00:
 * ai-tmp/ai-probe-lambda-heads.mjs]. Without it, a lambda the walk carries was
 * a call it could only jump over, and a lambda one returns had its answer drawn
 * as the closure's name.
 */
function binderPlaces(atom: Expression): BinderPlaces | null {
  const head = atom.items[0];
  if (head !== undefined && isLambda(head)) {
    const parameters = head.items[1];
    if (!(parameters instanceof Expression) || parameters.items.length !== atom.items.length - 1) {
      return null;
    }
    return {
      values: parameters.items.map((_parameter, at) => at + 1),
      rows: [{
        pairs: parameters.items.map((_parameter, at): readonly [AtomPath, number] => [[0, 1, at], at + 1]),
        region: [0, 1],
        body: [0, 2],
      }],
      list: null,
      label: "apply the lambda to its arguments",
      taking: parameters.items.length === 1
        ? "take the argument into the parameter"
        : "take the arguments into the parameters",
    };
  }
  const name = headName(atom);
  const binding = "hand the body what the pattern bound";
  if (name === "let" && atom.items.length === 4) {
    return { values: [2], rows: [{ pairs: [[[1], 2]], region: [1], body: [3] }], list: null, label: binding, taking: "" };
  }
  if (name === "chain" && atom.items.length === 4) {
    return { values: [1], rows: [{ pairs: [[[2], 1]], region: [2], body: [3] }], list: null, label: binding, taking: "" };
  }
  const rows = atom.items[2];
  if ((name !== "case" && name !== "switch") || atom.items.length !== 3 || !(rows instanceof Expression)) {
    return null;
  }
  // A row that is not a (pattern body) pair is not one `translate_case` reads,
  // so the form is left to the engine whole.
  if (!rows.items.every((row) => row instanceof Expression && row.items.length === 2)) return null;
  return {
    values: [1],
    rows: rows.items.map((_row, index): BinderRow => ({
      pairs: [[[2, index, 0], 1]],
      region: [2, index, 0],
      body: [2, index, 1],
    })),
    list: [2],
    label: binding,
    taking: "take the key into the pattern of the row it matches",
  };
}

/** One way a local binder binds, as paths into the form. */
interface BinderRow {
  /** Each pattern and the argument position of the value it binds, in binding order. */
  readonly pairs: readonly (readonly [pattern: AtomPath, value: number])[];
  /** Where the patterns stand as written, which the drawing fills in place. */
  readonly region: AtomPath;
  /** The body the bindings are handed to. */
  readonly body: AtomPath;
}

/** What `binderPlaces` finds in a binder form. */
interface BinderPlaces {
  /** The argument positions evaluated before anything binds, whatever the rows. */
  readonly values: readonly number[];
  readonly rows: readonly BinderRow[];
  /** Where rows tried in turn stand, for `case` and `switch`; null for a binder of one row. */
  readonly list: AtomPath | null;
  /** What the step that hands the body over says it did. */
  readonly label: string;
  /** What the step that takes values in from outside the scope says it did (`Swallow`). */
  readonly taking: string;
}

/**
 * What each native form a defining rule is drawn for evaluates before it
 * acts, by the number of arguments it is written with: the positions
 * evaluated, every other one passed as written.
 *
 * `let*` evaluates nothing before TSMeTTa rewrites it into nested `let`s
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/special_forms.pl
 * lines 847-850, `letstar_to_rec_let/3`]. The spellings of `map-atom`,
 * `filter-atom` and `foldl-atom` with a variable and a body translate their
 * list, and `foldl-atom` its seed after it, then close over the variables and
 * body [source: special_forms.pl lines 953-968, the `translate_special_dl`
 * clauses for each, and the comment above them, measured there on 2026-08-30:
 * `(map-atom (cdr-atom (a b)) $y (q $y))` answers `((q b))`]. The spellings
 * with a function evaluate their list and their function before any item,
 * keeping every answer of the function, one pass over the list for each:
 * `(map-atom (1 2) (superpose (twice thrice)))` answers `(2 4)` and `(3 6)`,
 * never a function per item [measured 2026-09-28T10:33:32+10:00:
 * ai-tmp/wt-binding/ai-tmp/ai-rules/ai-operator-once.mjs]; a lambda written
 * there is compiled as written [source: _runtime/engine/metta/control.pl
 * lines 2147-2175, `collection_operator`]. `foldl-atom`'s takes its seed as
 * written: `(foldl-atom
 * (cdr-atom (1 2 3)) (seed) (|-> ($a $x) (+ $a $x)))` answers `(Error (+
 * (seed) 2) ...)` where the variable spelling answers 105 [measured
 * 2026-09-28T02:23:01+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-spellings.mjs].
 * The engine's types do not say it: `let*` answers `%Undefined%`, and a
 * collection form's first type is its variable spelling's, which read for the
 * function spelling held the list the engine evaluates [measured
 * 2026-09-28T02:21:52+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-native-types.mjs].
 */
export const EVALUATED_FIRST: ReadonlyMap<string, ReadonlyMap<number, readonly number[]>> = new Map([
  ["let*", new Map([[2, []]])],
  ["map-atom", new Map([[3, [1]], [2, [1, 2]]])],
  ["filter-atom", new Map([[3, [1]], [2, [1, 2]]])],
  ["foldl-atom", new Map([[5, [1, 2]], [3, [1, 3]]])],
]);

/** The subterm at a path, which the caller knows is there. */
function subtermAt(atom: Atom, path: AtomPath): Atom {
  let current = atom;
  for (const index of path) current = (current as Expression).items[index] as Atom;
  return current;
}

/** The longest path both paths start with. Time: O(min(|left|, |right|)). */
function commonPrefix(left: AtomPath, right: AtomPath): AtomPath {
  let depth = 0;
  while (depth < left.length && depth < right.length && left[depth] === right[depth]) depth += 1;
  return left.slice(0, depth);
}

/** Whether `path` is `prefix` or lies under it. */
function under(path: AtomPath, prefix: AtomPath): boolean {
  return prefix.length <= path.length && prefix.every((step, depth) => path[depth] === step);
}

/**
 * The binder form with each value taken into its pattern and out of its slot,
 * where every path of the form went, and what the step carries.
 *
 * `relocate` is total over the form: a path under a taken value goes where the
 * value lands, a path at or under a pattern is gone, since the value replaces
 * it, and every other path keeps its place, less one index for each taken slot
 * before it. The moves are read off it: each value into its pattern; each
 * largest part no pattern lies in whose place the removal shifts, which
 * `stepCarries` carries whole since it is unchanged; and each shifted part a
 * pattern lies in, the list of a `case`'s rows and the row taken, which it
 * carries by its root alone since its content changed, so the list keeps its
 * identity without claiming the place of the pattern the value replaced
 * (`carryOver` takes a whole carry's every node and a changed one's root).
 * Time: O(n) over the form's n subterms.
 */
function swallowed(
  form: Expression,
  pairs: readonly (readonly [pattern: AtomPath, value: number])[],
): { readonly atom: Expression; readonly relocate: (path: AtomPath) => AtomPath | null; readonly moves: LocalMove[] } {
  const taken = new Map(pairs.map(([pattern, value]) => [value, pattern] as const));
  const patterns = pairs.map(([pattern]) => pattern);
  const shift = (index: number): number => index - [...taken.keys()].filter((value) => value < index).length;
  const shifted = (path: AtomPath): AtomPath => (path.length === 0 ? path : [shift(path[0] as number), ...path.slice(1)]);
  const relocate = (path: AtomPath): AtomPath | null => {
    if (path.length === 0) return path;
    const pattern = taken.get(path[0] as number);
    if (pattern !== undefined) return [...shifted(pattern), ...path.slice(1)];
    if (patterns.some((one) => under(path, one))) return null;
    return shifted(path);
  };
  let filled: Atom = form;
  for (const [pattern, value] of pairs) filled = replaceAt(filled, pattern, form.items[value] as Atom);
  const atom = exprOf((filled as Expression).items.filter((_item, index) => !taken.has(index)));
  const moves: LocalMove[] = pairs.map(([pattern, value]): LocalMove => [[value], shifted(pattern)]);
  const pending: AtomPath[] = form.items
    .map((_item, index): AtomPath => [index])
    .filter(([index]) => !taken.has(index as number) && shift(index as number) !== index);
  while (pending.length > 0) {
    const path = pending.pop() as AtomPath;
    if (!patterns.some((one) => under(one, path))) {
      moves.push([path, shifted(path)]);
      continue;
    }
    if (patterns.some((one) => under(path, one))) continue;
    moves.push([path, shifted(path)]);
    (subtermAt(form, path) as Expression).items.forEach((_item, index) => pending.push([...path, index]));
  }
  return { atom, relocate, moves };
}

/**
 * The binder form with the row at `row` of the list at `list` dropped, and each
 * later row moved up a place, as whole moves.
 * Time: O(r) over the list's r rows.
 */
function withoutRow(form: Expression, list: AtomPath, row: number): { readonly atom: Expression; readonly moves: LocalMove[] } {
  const rows = subtermAt(form, list) as Expression;
  const atom = replaceAt(form, list, exprOf(rows.items.filter((_one, index) => index !== row))) as Expression;
  const moves = rows.items
    .slice(row + 1)
    .map((_one, offset): LocalMove => [[...list, row + 1 + offset], [...list, row + offset]]);
  return { atom, moves };
}

/**
 * Which argument positions of a form the engine holds unevaluated: every one
 * but a local binder's value, whose patterns and bodies its own translation
 * holds whatever its type declares (`binderPlaces`), and otherwise the ones
 * the head's type declares. `chain` declares its pattern a `Variable`, and
 * read off the type that position was evaluated, so every `chain` holding its
 * pattern's variable looked like a question about that variable.
 *
 * A form `EVALUATED_FIRST` names holds every argument but the ones it names.
 * Read off its type instead, `let*`'s `%Undefined%` held nothing, and the walk
 * reduced a value inside its list of pairs in place [measured
 * 2026-09-27T05:26:51+10:00: ai-tmp/ai-probe-lambda-letstar.mjs].
 */
function heldPositions(
  engine: MeTTa,
  space: Space,
  form: Expression,
  cache: Map<string, ReadonlySet<number>>,
): ReadonlySet<number> {
  const evaluated = EVALUATED_FIRST.get(headName(form) ?? "")?.get(form.items.length - 1);
  if (evaluated !== undefined) {
    return new Set([...form.items.keys()].filter((index) => index > 0 && !evaluated.includes(index)));
  }
  const places = binderPlaces(form);
  if (places === null) return lazyPositions(engine, space, form.items[0] as Atom, cache);
  return new Set([...form.items.keys()].filter((index) => index > 0 && !places.values.includes(index)));
}

/**
 * Every argument a form inside `atom` takes as written, as its path in `atom`:
 * the positions `heldPositions` says the walk leaves to their form rather than
 * reducing first, for every form at every depth, so a drawing can tell which
 * parts wait for the form around them. `(if (> $a 0) (* $a 2) 1)` holds
 * `[2]` and `[3]`, its two branches, and nothing inside them.
 * Time: O(n) over the n subterms of `atom`, plus one `get-type` per distinct
 * head, which `cache` keeps.
 */
export function heldArguments(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  cache: Map<string, ReadonlySet<number>>,
): AtomPath[] {
  const held: AtomPath[] = [];
  const pending: [Atom, AtomPath][] = [[atom, []]];
  while (pending.length > 0) {
    const [current, path] = pending.pop() as [Atom, AtomPath];
    if (!(current instanceof Expression) || current.items.length === 0) continue;
    const positions = heldPositions(engine, space, current, cache);
    current.items.forEach((item, index) => {
      const at = [...path, index];
      if (positions.has(index)) held.push(at);
      pending.push([item, at]);
    });
  }
  return held;
}

/** Restate a child successor as a successor of its enclosing expression. */
function inside(found: Successor, atom: Expression, index: number): Successor {
  const items = [...atom.items];
  items[index] = found.atom;
  return {
    ...found,
    atom: exprOf(items),
    at: [index, ...found.at],
    local: found.local === null ? null : found.local.map(path => [index, ...path]) as [number[], number[]],
    moves: found.moves.map(([from, to]): LocalMove => [[index, ...from], [index, ...to]]),
    promoted: found.promoted === null ? null : [index, ...found.promoted],
    bindings: found.bindings.map((binding) => ({
      ...binding,
      path: [index, ...binding.path],
    })),
    carried: found.carried.map((binding) => ({
      ...binding,
      path: [index, ...binding.path],
    })),
    writes: found.writes.map(([value, state]): readonly [AtomPath, Atom] => [[index, ...value], state]),
  };
}

function emptyBindings(): Record<string, Atom> {
  return Object.create(null) as Record<string, Atom>;
}

/**
 * What the engine's own binder makes of each pattern against its settled
 * subject, bound together.
 *
 * `Space.solve` is an asynchronous ask door, but its implementation is the
 * ordinary term `(let Pattern Subject (quote (Variables...)))`. Asking that
 * same atom through synchronous `evalStatus` preserves every solution and the
 * variable-column order. This also retains the engine's list matching, where
 * `(cons $h $t)` binds against the flat tuple `(1 2 3)`.
 *
 * Several pairs, a lambda's parameters against its arguments, nest one `let`
 * per pair, so each subject is evaluated as a `let` value on its own and the
 * patterns unify together: `(let $f double (let $x 3 (quote ($f $x))))`
 * binds `$f` to `double` where the tuple `(double 3)` in one `let` is called
 * and answers nothing [measured 2026-09-27T05:12:11+10:00:
 * ai-tmp/ai-probe-lambda-nested-let.mjs].
 *
 * A subject the evaluation could bind a variable of is refused, and a
 * variable inside a lambda form is not one: the lambda is a value, which is
 * why `(let $f (|-> ($x) (+ $x 1)) ...)` binds.
 */
export function engineBindings(
  engine: MeTTa,
  space: Space,
  pairs: readonly (readonly [pattern: Atom, subject: Atom])[],
): Bindings[] {
  const variables = termVars(exprOf(pairs.map(([pattern]) => pattern)));
  if (variables.length === 0 || pairs.some(([, subject]) => solvesFor(subject))) return [];
  let query: Atom = exprOf([sym("quote"), exprOf(variables)]);
  for (let at = pairs.length - 1; at >= 0; at -= 1) {
    const [pattern, subject] = pairs[at] as readonly [Atom, Atom];
    query = exprOf([sym("let"), pattern, subject, query]);
  }
  let rows;
  try {
    rows = engine.evalStatus(query, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
  const found: Bindings[] = [];
  for (const row of rows) {
    if (row.status !== "value" || !(row.answer instanceof Expression)) continue;
    if (row.answer.items.length !== variables.length) continue;
    const bindings = emptyBindings();
    for (let index = 0; index < variables.length; index += 1) {
      const variable = variables[index] as Var;
      bindings[variable.name] = row.answer.items[index] as Atom;
    }
    found.push(bindings);
  }
  return found;
}

function mergeBindings(target: Record<string, Atom>, source: Bindings): boolean {
  for (const [name, value] of Object.entries(source)) {
    if (Object.hasOwn(target, name)) {
      if (!sameAtom(target[name] as Atom, value)) return false;
    } else {
      target[name] = value;
    }
  }
  return true;
}

/** Bindings with every value drawn as the walk draws it. */
function drawnBindings(bindings: Bindings, closures: Closures): Bindings {
  const drawn = emptyBindings();
  for (const [name, value] of Object.entries(bindings)) drawn[name] = closures.drawn(value);
  return drawn;
}

/**
 * What drawing the engine's `value` as the walk's `held` would teach, or null
 * when `held` does not stand for it. A term holding a lambda aligns through
 * `Closures.alignment`; any other stands for `value` exactly when the two are
 * the same term, which is the comparison the walk made before it met lambdas.
 * Each lambda `held` holds is met first, so the alignment knows the closure
 * the engine makes from it and tells it from a name the program wrote.
 */
function standing(
  engine: MeTTa,
  space: Space,
  held: Atom,
  value: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): Learned[] | null {
  if (sameAtom(held, value)) return [];
  if (!holdsLambda(held)) return null;
  meetLambdas(engine, space, held, lazyCache, closures);
  return closures.alignment(held, value);
}

interface StructuralFrame {
  readonly pattern: Atom;
  readonly subject: Atom;
  phase: "enter" | "children";
  index: number;
  awaiting: boolean;
  readonly merged: Record<string, Atom>;
}

function structuralFrame(pattern: Atom, subject: Atom): StructuralFrame {
  return {
    pattern,
    subject,
    phase: "enter",
    index: 0,
    awaiting: false,
    merged: emptyBindings(),
  };
}

/**
 * Align a pattern with a term, descending before asking the engine.
 *
 * Descending keeps the binder off a subject which is still a call. Asked at
 * the top of `(len (1 2 3))`, `let` would evaluate the call a second time,
 * effects and all. The explicit call stack reaches `(cons $h $t)` against the
 * settled tuple instead. Duplicate variable bindings are merged only when
 * their values agree, so `(pair $x $x)` does not match `(pair 1 2)`
 * [tested 2026-09-26T22:50:45+10:00: test/reduction.test.ts "a nonlinear
 *   pattern cannot bind one variable to two unequal values"].
 */
export function structuralBindings(
  engine: MeTTa,
  space: Space,
  pattern: Atom,
  subject: Atom,
  closures: Closures = new Closures(),
): Bindings | null {
  const stack: StructuralFrame[] = [structuralFrame(pattern, subject)];
  let returned: Bindings | null | undefined;
  // What the engine's binder answers, as the walk draws it: a closure the
  // binder compiled from a lambda in the subject is that lambda.
  const bound = (left: Atom, right: Atom): Bindings | null => {
    const found = engineBindings(engine, space, [[left, right]])[0];
    return found === undefined ? null : drawnBindings(found, closures);
  };

  while (stack.length > 0) {
    const current = stack.at(-1) as StructuralFrame;
    if (current.awaiting) {
      if (returned === undefined) {
        throw new Error("structural binding walk lost a child result");
      }
      current.awaiting = false;
      const piece = returned;
      returned = undefined;
      if (piece === null || !mergeBindings(current.merged, piece)) {
        stack.pop();
        returned = bound(current.pattern, current.subject);
        continue;
      }
      current.index += 1;
    }

    if (current.phase === "enter") {
      if (termVars(current.pattern).length === 0) {
        stack.pop();
        returned = sameAtom(current.pattern, current.subject) ? emptyBindings() : null;
        continue;
      }
      const direct = unifyTerms(current.pattern, current.subject);
      if (direct !== undefined) {
        stack.pop();
        returned = direct;
        continue;
      }
      if (
        current.pattern instanceof Expression &&
        current.subject instanceof Expression &&
        current.pattern.items.length === current.subject.items.length
      ) {
        current.phase = "children";
        current.index = 0;
      } else {
        stack.pop();
        returned = bound(current.pattern, current.subject);
        continue;
      }
    }

    if (current.index >= (current.pattern as Expression).items.length) {
      stack.pop();
      returned = current.merged;
      continue;
    }
    const left = (current.pattern as Expression).items[current.index] as Atom;
    const right = (current.subject as Expression).items[current.index] as Atom;
    current.awaiting = true;
    stack.push(structuralFrame(left, right));
  }
  return returned ?? null;
}

/** What a pattern bound, and whether the correspondence is positional. */
export function alignedBindings(
  engine: MeTTa,
  space: Space,
  pattern: Atom,
  subject: Atom,
  closures: Closures = new Closures(),
): readonly [Bindings | null, boolean] {
  const direct = unifyTerms(pattern, subject);
  if (direct !== undefined) return [direct, true];
  return [structuralBindings(engine, space, pattern, subject, closures), false];
}

/**
 * Every stored equation whose head has this shape, as written.
 *
 * One indexed `match` query, where walking the space would make every atom it
 * holds cross the wire and be decoded. Matching `(= (len $argument) $body)`
 * rather than the concrete call also retains cons-headed equations which do
 * not structurally unify with a flat tuple [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T8].
 */
export function equationsOf(engine: MeTTa, space: Space, lhs: Atom): Atom[] {
  let head: Atom;
  let shape: Atom;
  let holes: Var[];
  if (lhs instanceof Expression && lhs.items.length > 0) {
    head = lhs.items[0] as Atom;
    holes = lhs.items.slice(1).map((_item, index) => variable(`mettagrapher-argument-${index}`));
    shape = exprOf([head, ...holes]);
  } else {
    head = lhs;
    holes = [];
    shape = lhs;
  }
  const body = variable("mettagrapher-body");
  const pattern = exprOf([sym("="), shape, body]);
  const template = exprOf([sym("quote"), exprOf([...holes, body])]);
  const query = exprOf([sym("match"), space.handle, pattern, template]);
  let rows;
  try {
    rows = engine.evalStatus(query, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
  const equations: Atom[] = [];
  for (const row of rows) {
    if (row.status !== "value" || !(row.answer instanceof Expression)) continue;
    if (row.answer.items.length !== holes.length + 1) continue;
    const matchedHead =
      holes.length > 0 || lhs instanceof Expression
        ? exprOf([head, ...row.answer.items.slice(0, holes.length)])
        : head;
    equations.push(
      exprOf([sym("="), matchedHead, row.answer.items[holes.length] as Atom]),
    );
  }
  return equations;
}

/** Every stored equation this call could fire, as written. */
export function equationCandidates(
  engine: MeTTa,
  space: Space,
  atom: Expression,
): Atom[] {
  return equationsOf(engine, space, atom);
}

/**
 * One side of a rewrite as the values and positions a viewer sees.
 *
 * A value comes from one place, so the head reports the first occurrence of a
 * variable. A value goes to every place the body writes it, so the body keeps
 * every occurrence. A gap's value keeps the run it spans and a variable written
 * away from where its value stands keeps where it is written (`analysis.Site`).
 */
export function boundValues(
  foundSites: readonly analysis.Site[],
  readableNames: ReadonlyMap<string, string>,
  firstOnly: boolean,
): Binding[] {
  const held: Binding[] = [];
  const seen = new Set<string>();
  for (const [variable, value, path, run, at] of foundSites) {
    const name = readableNames.get(variable.name) ?? variable.name;
    if (firstOnly) {
      if (seen.has(name)) continue;
      seen.add(name);
    }
    held.push({
      name,
      value: canonicalAtom(value),
      path,
      ...(run === undefined ? {} : { run }),
      ...(at === undefined ? {} : { at }),
    });
  }
  return held;
}

/**
 * What one stored equation rewrites this term to, and which equation did it.
 *
 * Asking only for a term's completed evaluation hid every intermediate rule:
 * `(compilefib)` jumped from call to result. Minimal MeTTa defines `eval` as
 * one equality step over retained source equations [source 2026-09-26T22:45:46+10:00:
 * https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/llms.txt#L699-L700],
 * but TSMeTTa's evaluation goes on past that step: with `(= (f 1) (g 2))` and
 * `(= (g 2) 3)` stored, `(eval (f 1))` answers `3`, not `(g 2)`
 * [measured 2026-09-27T01:28:18+10:00: ai-tmp/ai-probe-eval-step.mjs].
 *
 * Applicability comes first from `analysis.rewrites`, through the engine's
 * `unify-mod`, which binds the equation's variables, binds a variable of the
 * call where the equation's head holds a symbol or number opposite it, and
 * refuses where the head holds an expression there: its match binds a variable
 * pattern with `=`, requires a list target for a list pattern, and falls
 * through to `=` for anything else [source: tsmetta@0.0.1-alpha.2
 * _runtime/lib/minimal_metta_lib/minimal_metta_lib.pl lines 263-279, whose own
 * comment calls it one-way]. Symmetric host unification would bind the call's
 * variables wherever they stand, and manufacture a match the engine did not
 * take. The binder fallback is retained only for the engine's cons
 * matching, and it runs only after the engine matcher finds nothing, because it
 * evaluates its subject.
 *
 * A call whose only variables are inside lambda forms is closed: the lambdas
 * are values, so `(apply-twice (|-> ($x) (* $x 2)) 3)` fires its equation.
 *
 * An equation whose head holds a named gap, `(:seg $t)`, is asked of the
 * engine's own equation matcher through its probe (`analysis.probedRewrites`)
 * and never of `unify-mod` or the binder fallback: `unify-mod` reads the gap as
 * a two-item expression, and the fallback fills a body's gap unspliced, which
 * drew `(rest-of (a b c))` as `(wrap (b c) (:seg (b c)))`, a term the engine
 * never makes, before the answer `(wrap (b c) b c)` [measured
 * 2026-09-28T02:31:11+10:00: ai-tmp/wt-binding/ai-tmp/ai-swallow/ai-program.mjs].
 */
export function contractions(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  closures: Closures = new Closures(),
): Successor[] {
  if (solvesFor(atom) || !(atom instanceof Expression) || atom.items.length === 0) {
    return [];
  }
  const candidates: (readonly [Atom, readonly [Atom, Atom]])[] = [];
  for (const equation of equationCandidates(engine, space, atom)) {
    const parts = equationParts(equation);
    if (parts !== null) candidates.push([equation, parts]);
  }
  const gapped = candidates.filter(([, [lhs]]) => analysis.holdsNamedGap(lhs));
  const plain = candidates.filter(([, [lhs]]) => !analysis.holdsNamedGap(lhs));

  const successors: Successor[] = [];
  const asked = [
    ...analysis.rewrites(engine, atom, plain.map((candidate) => candidate[1])).map((rewrite) => [plain, rewrite] as const),
    ...analysis.probedRewrites(engine, atom, gapped.map((candidate) => candidate[1])).map((rewrite) => [gapped, rewrite] as const),
  ];
  for (const [from, rewrite] of asked) {
    const candidate = from[rewrite.index];
    if (candidate === undefined) {
      throw new RangeError(`rewrite names absent equation candidate ${rewrite.index}`);
    }
    const [display, names] = machineVariables(candidate[0]);
    const found = firedSuccessor(atom, rewrite, display, names, "equation");
    if (found !== null) successors.push(found);
  }
  if (successors.length > 0) return successors;

  for (const [equation, [lhs, rhs]] of plain) {
    const [bindings, positional] = alignedBindings(engine, space, lhs, atom, closures);
    if (bindings === null) continue;
    const matched = substitute(lhs, bindings);
    const contractum = substitute(rhs, bindings);
    if (sameAtom(contractum, atom)) continue;
    const [display, names] = machineVariables(equation);
    successors.push(successor(contractum, {
      instance: display,
      bindings: positional ? boundValues(analysis.sites(lhs, matched), names, true) : [],
      carried: boundValues(analysis.sites(rhs, contractum), names, false),
      bound: exprOf([sym("="), matched, contractum]),
      label: "reduce the bound equation to its body",
    }));
  }
  return successors;
}

/**
 * The successor one equation makes where the engine fired it on `call`: the
 * equation drawn beside the call, each value routed from where it sat in the
 * call to where it stands in the body, and the equation with the call's parts
 * in place. Null where the body is the call itself.
 */
function firedSuccessor(
  call: Atom,
  rewrite: analysis.Rewrite,
  display: Atom,
  names: ReadonlyMap<string, string>,
  subject: string,
): Successor | null {
  if (sameAtom(rewrite.contractum, call)) return null;
  return successor(rewrite.contractum, {
    instance: display,
    bindings: boundValues(analysis.bindingsOf(rewrite), names, true),
    carried: boundValues(analysis.carriedOf(rewrite), names, false),
    bound: exprOf([sym("="), rewrite.matched, rewrite.contractum]),
    label: `reduce the bound ${subject} to its body`,
    subject,
  });
}

/** The heads `rules.metta` defines, per engine. */
const definedHeads = new WeakMap<MeTTa, ReadonlySet<string>>();

/**
 * A native form's own definition firing on it, where `rules.metta` defines
 * the form: the rule the engine's own equation matcher says applies, drawn as
 * a program's equation is, the rule as written beside the call and its body,
 * which the engine instantiates, in the call's place. `(let* (($x 3) ($y (* $x
 * 4))) (+ $x $y))` fires `(= (let* (($p $v) (:seg $rest)) $body) (let $p $v
 * (let* $rest $body)))` and becomes `(let $x 3 (let* (($y (* $x 4))) (+ $x
 * $y)))`, and `(map-atom (1 2 3) $y (+ $y 1))` becomes `(cons-atom ((|-> ($y)
 * (+ $y 1)) 1) (map-atom (2 3) $y (+ $y 1)))`.
 */
export function definedSuccessors(engine: MeTTa, atom: Expression): Successor[] {
  const rules = analysis.definingRules(engine);
  let heads = definedHeads.get(engine);
  if (heads === undefined) {
    heads = new Set(rules.flatMap(([lhs]) => {
      const name = headName(lhs);
      return name === null ? [] : [name];
    }));
    definedHeads.set(engine, heads);
  }
  const head = headName(atom);
  if (head === null || !heads.has(head)) return [];
  return analysis.probedRewrites(engine, atom, rules).flatMap((rewrite) => {
    const [lhs, rhs] = rules[rewrite.index] as readonly [Atom, Atom];
    const found = firedSuccessor(atom, rewrite, exprOf([sym("="), lhs, rhs]), new Map(), "rule");
    return found === null ? [] : [found];
  });
}

/**
 * Every stored equation of `space` whose head holds a named gap, which only
 * the engine's own equation matcher decides (`contractions`): one `match` over
 * the space's equations, each checked on the host.
 */
export function gappedEquationsOf(engine: MeTTa, space: Space): (readonly [Atom, Atom])[] {
  const head = variable("mettagrapher-head");
  const body = variable("mettagrapher-body");
  const query = exprOf([
    sym("match"),
    space.handle,
    exprOf([sym("="), head, body]),
    exprOf([sym("quote"), exprOf([head, body])]),
  ]);
  let rows;
  try {
    rows = engine.evalStatus(query, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
  const found: (readonly [Atom, Atom])[] = [];
  for (const row of rows) {
    if (row.status !== "value" || !(row.answer instanceof Expression) || row.answer.items.length !== 2) continue;
    const [lhs, rhs] = row.answer.items as readonly [Atom, Atom];
    if (analysis.holdsNamedGap(lhs)) found.push([lhs, rhs]);
  }
  return found;
}

/**
 * Which rows of a `case` or `switch` the engine takes for its settled key.
 *
 * Asked of the engine as the same form with each row's body replaced by the
 * row's number, so the rows are tried with the engine's own pattern matching,
 * order, commitment and reading of `Empty`, and the answer says which row
 * fired. A nondeterministic key answers several.
 */
function chosenRows(engine: MeTTa, space: Space, atom: Expression, count: number): number[] {
  const rows = atom.items[2] as Expression;
  const numbered = rows.items.map((row, index) =>
    exprOf([(row as Expression).items[0] as Atom, toAtom(index)]),
  );
  const query = exprOf([atom.items[0] as Atom, atom.items[1] as Atom, exprOf(numbered)]);
  let answers;
  try {
    answers = engine.evalStatus(query, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
  const taken: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const marker = toAtom(index);
    if (answers.some((row) => row.status === "value" && row.answer instanceof Atom && sameAtom(row.answer, marker))) {
      taken.push(index);
    }
  }
  return taken;
}

/**
 * The single visible bind-and-handover step of `let`, `chain`, `case`,
 * `switch` or a lambda applied to its arguments, bound inside the form rather
 * than drawn as a rule beside it.
 *
 * Each value the engine bound is drawn as what the walk holds where it stood.
 * A lambda in a value is bound as the closure the engine compiled from it, and
 * in the walk it stays the lambda: the value is fixed, so the closure at each
 * place in every row was compiled from the lambda there.
 */
export function binderSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Expression,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): Successor[] {
  const places = binderPlaces(atom);
  if (places === null) return [];
  if (places.values.some((at) => openTerm(engine, space, atom.items[at] as Atom, lazyCache))) return [];
  const rowed = places.rows.length !== 1 || headName(atom) === "case" || headName(atom) === "switch";
  const rows = rowed ? chosenRows(engine, space, atom, places.rows.length) : [0];
  const successors: Successor[] = [];
  for (const row of rows) {
    const { pairs, region, body: bodyAt } = places.rows[row] as BinderRow;
    const patterns = pairs.map(([at]) => subtermAt(atom, at));
    const values = pairs.map(([, at]) => atom.items[at] as Atom);
    const pattern = subtermAt(atom, region);
    const body = subtermAt(atom, bodyAt);
    const open = termVars(pattern).length > 0;
    // A value standing outside the scope it is bound in, the common prefix of
    // the row's patterns and body, is taken in: a lambda's arguments beside it
    // and a `case` key beside its rows are, a `let`'s own value is not. The
    // rows the engine refused first are every row before the one it took but
    // an `Empty` one, which it takes out of the rows as the answer for a key
    // with none (`case_default_pair`, above), and none at all when that one
    // is taken: TSMeTTa tries the rows in order and commits to the first that
    // matches [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/
    // runtime.pl lines 373-383, `Goal = (Decide -> Then ; Next)`].
    const scope = commonPrefix(region, bodyAt);
    const empty = (index: number): boolean => {
      const one = subtermAt(atom, (places.rows[index] as BinderRow).region);
      return one instanceof Sym && one.name === "Empty";
    };
    // An `Empty` row is taken because the key has no result, not because the
    // key matches it, so nothing is taken into it.
    const swallow: Swallow | null = scope.length > 0 && pairs.every(([, value]) => value !== scope[0]) && !empty(row)
      ? {
        pairs,
        list: places.list,
        refused: places.list === null
          ? []
          : Array.from({ length: row }, (_unused, index) => index).filter((index) => !empty(index)),
        label: places.taking,
      }
      : null;
    // A `let`, `chain` or lambda whose patterns hold no variable binds
    // nothing, and the engine evaluates it whole. A row with a ground pattern
    // still takes the row: the engine chose it, and its body is what the form
    // hands over.
    if (!open && !rowed) continue;
    // A row commits to the first way its pattern matches, where `let` answers
    // every way it does [source: runtime.pl#L368-L376 above, `Decide -> Then`].
    const solutions = open
      ? engineBindings(engine, space, patterns.map((one, at): readonly [Atom, Atom] => [one, values[at] as Atom]))
      : [{}];
    const [display, names] = machineVariables(pattern);
    const positional = unifyTerms(exprOf(patterns), exprOf(values));
    for (const found of rowed ? solutions.slice(0, 1) : solutions) {
      const bindings = emptyBindings();
      let agrees = positional !== undefined;
      for (const [variable, bound] of Object.entries(found)) {
        const placed =
          positional === undefined || !Object.hasOwn(positional, variable)
            ? undefined
            : (positional[variable] as Atom);
        const aligned = placed === undefined ? null : standing(engine, space, placed, bound, lazyCache, closures);
        if (placed !== undefined && aligned !== null) {
          closures.learn(aligned);
          bindings[variable] = placed;
        } else {
          bindings[variable] = closures.drawn(bound);
          agrees = false;
        }
      }
      const filled = substitute(body, bindings);
      // Where each value sat in the form: pattern `at` of the row binds the
      // value at argument position `pairs[at][1]`.
      const held = agrees
        ? boundValues(
            analysis.sites(exprOf(patterns), substitute(exprOf(patterns), bindings)),
            names,
            true,
          ).map(({ path: [at, ...inside], ...binding }) => ({
            ...binding,
            path: [(pairs[at as number] as readonly [AtomPath, number])[1], ...inside],
          }))
        : [];
      successors.push(
        successor(filled, {
          instance: display,
          bindings: held,
          // The landing positions are a fact about the body even when the
          // engine's list binder cannot name an origin position in the flat
          // subject.
          carried: boundValues(analysis.sites(body, filled), names, false),
          bound: substitute(pattern, bindings),
          label: places.label,
          subject: "pattern",
          local: [region, bodyAt],
          swallow,
        }),
      );
    }
  }
  return successors;
}

/**
 * What the engine's `unify` is asked to answer for a stored atom the pattern
 * takes and for one it refuses. Bare symbols, since `unify` evaluates the
 * branch it answers: a branch holding the bound pattern came back evaluated,
 * `(= (f $a) $b)` bound as `True`, and a template's `match` run [measured
 * 2026-09-28T15:28:44+10:00: ai-tmp/ai-match/ai-names.mjs].
 */
const TAKEN = sym("mettagrapher-taken");
const REFUSED = sym("mettagrapher-refused");

/**
 * Whether a stored atom's shape could take the pattern's at all, which is
 * what a space's index tries it for: anything against a variable, one atom
 * against the same atom, and an expression against an expression of as many
 * items headed alike, or by a variable or an expression on either side. Only
 * these are drawn as tried: an equation or a fact of another relation is
 * never a candidate, and drawing it tried would say the engine looked at it.
 */
function candidate(pattern: Atom, stored: Atom): boolean {
  if (pattern instanceof Var || stored instanceof Var) return true;
  if (!(pattern instanceof Expression) || !(stored instanceof Expression)) {
    return !(pattern instanceof Expression) && !(stored instanceof Expression) && sameAtom(pattern, stored);
  }
  if (pattern.items.length !== stored.items.length) return false;
  const [head, storedHead] = [pattern.items[0], stored.items[0]];
  if (head === undefined || storedHead === undefined) return true;
  if (head instanceof Var || storedHead instanceof Var || head instanceof Expression || storedHead instanceof Expression) {
    return true;
  }
  return sameAtom(head, storedHead);
}

/**
 * How the program's field labels the space a `match` reads: `&self` for the
 * space the query runs in, as `programField` labels it, and any other space
 * the engine holds by its name in the engine's registry, which is what the
 * field is read from. Null where the argument names no space the engine
 * holds, a state's handle among them, which is spelled `&state-#0` as a
 * space's name is spelled.
 */
function fieldSpace(engine: MeTTa, space: Space, where: Atom): string | null {
  const name = text(where);
  if (name === "&self" || name === space.name) return "&self";
  try {
    return engine.spaces().some((identity) => engine.space(identity).name === name) ? name : null;
  } catch (error) {
    if (error instanceof MettaError) return null;
    throw error;
  }
}

/**
 * Each stored atom named as the field names it (`StoredRef`): spelled as
 * `programField` spells it, and counted from the last atom spelled alike.
 * Time: O(n) over the n atoms, each spelled once.
 */
function storedRefs(stored: readonly Atom[], space: string, closures: Closures): StoredRef[] {
  const spelled = stored.map((atom) => text(machineVariables(canonicalAtom(closures.drawn(atom)))[0]));
  const seen = new Map<string, number>();
  const refs: StoredRef[] = new Array<StoredRef>(spelled.length);
  for (let index = spelled.length - 1; index >= 0; index -= 1) {
    const one = spelled[index] as string;
    const after = seen.get(one) ?? 0;
    seen.set(one, after + 1);
    refs[index] = { space, text: one, after };
  }
  return refs;
}

/**
 * `answer` with the program's own name back on each variable the engine
 * renamed: a variable the engine answers where `written` holds one, the two
 * walked together place by place, takes the name written there, the first
 * such place deciding. The engine renames the variables a `match` leaves
 * unbound, `$y` coming back `$_3` [measured 2026-09-28T15:28:44+10:00:
 * ai-tmp/ai-match/ai-names.mjs]; one it answers where nothing is written
 * keeps its name.
 * Time: O(n) over the n places `written` and `answer` share.
 */
function spelledAsWritten(written: Atom, answer: Atom): Atom {
  const names = emptyBindings();
  const pending: (readonly [Atom, Atom])[] = [[written, answer]];
  while (pending.length > 0) {
    const [was, now] = pending.pop() as readonly [Atom, Atom];
    if (was instanceof Var && now instanceof Var) {
      if (!Object.hasOwn(names, now.name)) names[now.name] = was;
    } else if (was instanceof Expression && now instanceof Expression && was.items.length === now.items.length) {
      for (let index = was.items.length - 1; index >= 0; index -= 1) {
        pending.push([was.items[index] as Atom, now.items[index] as Atom]);
      }
    }
  }
  return substitute(answer, names);
}

/** What a `match` reads of its space (`readMatch`). */
interface MatchReading {
  /** The pattern beside the template, as the form writes them. */
  readonly written: Expression;
  /** Each answer, the pattern and template as one atom taken binds them, in the order the space holds the atoms. */
  readonly answers: readonly Atom[];
  readonly verdicts: readonly CandidateVerdict[];
  readonly taken: readonly StoredRef[];
}

/**
 * What a `match` against a space reads of it, as the engine answers: every
 * atom whose shape could take the pattern, refused or taken, and the answers
 * the atoms taken give. Null where the form is not a match against a space
 * the field draws, or the engine refuses a question.
 *
 * The engine decides every part. The atoms the space holds come from
 * `get-atoms`, in the order it holds them; which of them the pattern takes,
 * from `unify` answering a bare marker; and what each binds, from one `match`
 * whose template is the pattern beside the template, quoted, which answers
 * each atom taken as its bound pattern and filled template, unevaluated and in
 * the same order [measured 2026-09-28T15:28:44+10:00:
 * ai-tmp/ai-match/ai-names.mjs]. Host unification decides nothing, since it
 * and the engine's matcher disagree in 470 of 4,508 differential cases. Where
 * the atoms taken are not as many as the answers, the reading is refused
 * rather than draw what the engine did not do.
 * Time: one `get-atoms`, one `match`, and one `unify` per candidate plus one
 * per refusal to test the same structure with variable equalities removed.
 */
function readMatch(engine: MeTTa, space: Space, atom: Expression, closures: Closures): MatchReading | null {
  if (headName(atom) !== "match" || atom.items.length !== 4) return null;
  const [, where, pattern, template] = atom.items as [Atom, Atom, Atom, Atom];
  const label = fieldSpace(engine, space, where);
  if (label === null) return null;
  const ask = (query: Atom): Atom[] | null => {
    try {
      return engine.evalStatus(query, space).flatMap((row) => row.status === "value" && row.answer instanceof Atom ? [row.answer] : []);
    } catch (error) {
      if (error instanceof ResourceLimitError) throw error;
      if (error instanceof MettaError) return null;
      throw error;
    }
  };
  const written = exprOf([pattern, template]);
  const answers = ask(exprOf([sym("match"), where, pattern, exprOf([sym("quote"), written])]));
  const stored = answers === null ? null : ask(exprOf([sym("get-atoms"), where]));
  if (answers === null || stored === null) return null;
  const refs = storedRefs(stored, label, closures);
  const verdicts: CandidateVerdict[] = [];
  const taken: StoredRef[] = [];
  for (const [index, fact] of stored.entries()) {
    if (!candidate(pattern, fact)) continue;
    const [verdict] = ask(exprOf([sym("unify"), fact, pattern, TAKEN, REFUSED])) ?? [];
    const ref = refs[index] as StoredRef;
    if (verdict !== undefined && sameAtom(verdict, TAKEN)) {
      taken.push(ref);
      verdicts.push({ atom: ref, pattern: [2], kind: "taken", witnesses: [] });
    } else if (verdict !== undefined && sameAtom(verdict, REFUSED)) {
      const [looseFact, loosePattern] = apart([fact, pattern]) as [Atom, Atom];
      const [loose] = ask(exprOf([sym("unify"), looseFact, loosePattern, TAKEN, REFUSED])) ?? [];
      if (loose === undefined || (!sameAtom(loose, TAKEN) && !sameAtom(loose, REFUSED))) return null;
      const near = sameAtom(loose, TAKEN);
      verdicts.push({ atom: ref, pattern: [2], kind: near ? "near" : "refused",
        witnesses: near ? ties([pattern, fact]) : clash(pattern, fact) });
    } else return null;
  }
  if (taken.length !== answers.length) return null;
  return { written, answers: answers.map((answer) => spelledAsWritten(written, closures.drawn(answer))), verdicts, taken };
}

/**
 * A `match` against a space, as the engine answers it (`readMatch`): one
 * successor for each atom it takes, the match form become its template filled
 * with what that atom binds, and none for a match that takes nothing.
 */
export function matchSuccessors(engine: MeTTa, space: Space, atom: Expression, closures: Closures): Successor[] {
  const reading = readMatch(engine, space, atom, closures);
  if (reading === null) return [];
  const found: Successor[] = [];
  for (const [at, answer] of reading.answers.entries()) {
    if (!(answer instanceof Expression) || answer.items.length !== 2) return [];
    const [bound, filled] = answer.items as [Atom, Atom];
    found.push(successor(filled, {
      label: "hand over the filled template",
      fetch: { verdicts: reading.verdicts, taken: { atom: reading.taken[at] as StoredRef, bound }, onto: [2], template: [3] },
    }));
  }
  return found;
}

/**
 * A `match` that takes nothing, as the step a walk to failure ends on: the
 * form as it stands, with every atom it refuses. Null for any other form, and
 * for a match that refuses nothing, which has nothing to draw.
 */
function failedMatch(engine: MeTTa, space: Space, atom: Expression, closures: Closures): Successor | null {
  const reading = readMatch(engine, space, atom, closures);
  if (reading === null || reading.answers.length > 0 || reading.verdicts.length === 0) return null;
  return successor(atom, {
    label: "the match answers nothing",
    fetch: { verdicts: reading.verdicts, taken: null, onto: [2], template: [3] },
  });
}

/**
 * What a form does to a state, where its head is one of the engine's own
 * operations on states: makes one holding its argument typed `T` where the
 * head answers `(StateMonad T)`, writes its `T` argument into its
 * `(StateMonad T)` one where it takes both, reads the state where it takes one
 * and answers `T`, and names a state where it takes a `Symbol` and answers
 * `Bool`, as a token binder does, its other argument the value named. TSMeTTa types
 * `new-state` `(-> $t (StateMonad $t))`, `change-state!` `(-> (StateMonad $t)
 * $t Bool)`, `get-state` `(-> (StateMonad $t) $t)` and `bind!` `(-> Symbol
 * %Undefined% Bool)` [measured 2026-09-28T17:29:13+10:00:
 * ai-tmp/ai-state/ai-state-types.mjs].
 *
 * The type says where the state and the value are; the engine's own plan of
 * the form's effects (`effectsOf`) says the head is an operation it performs
 * itself and whether it reads or writes, a read `readOnlyLookup` and the rest
 * `writesState`. A function a program defines is not one: typed as `get-state`
 * is and calling it, its plan names only `get-state`, and declared with no
 * equation it names nothing [measured 2026-09-28T17:30:24+10:00:
 * ai-tmp/ai-state/ai-catalog.mjs], so its equations are drawn and the
 * operation they reach is what reads. Every type the engine gives the head at
 * the form's arity must say the same, or the head has no role. No name
 * decides any of it. Kept per space and head, since the types and the plan
 * are read in the space a program runs in, which can declare them.
 */
type StateRole =
  | { readonly kind: "makes"; readonly value: number }
  | { readonly kind: "writes"; readonly state: number; readonly value: number }
  | { readonly kind: "reads"; readonly state: number }
  | { readonly kind: "names"; readonly token: number; readonly state: number };

const stateRoles = new WeakMap<Space, Map<string, StateRole | null>>();

/** The `T` of a `(StateMonad T)` type, or null for any other type. */
function stateOf(type: Atom | undefined): Atom | null {
  return type instanceof Expression && type.items.length === 2 && headName(type) === "StateMonad" ? type.items[1] as Atom : null;
}

/** What a head typed `type` does to a state, for a form of `arity` arguments (`StateRole`), or null for nothing. */
function roleOfType(type: Atom, arity: number): StateRole | null {
  if (!(type instanceof Expression) || headName(type) !== "->" || type.items.length !== arity + 2) return null;
  const parameters = type.items.slice(1, -1) as Atom[];
  const answer = type.items.at(-1) as Atom;
  const made = stateOf(answer);
  if (made !== null) {
    const value = parameters.findIndex((parameter) => sameAtom(parameter, made));
    return value < 0 ? null : { kind: "makes", value: value + 1 };
  }
  const holding = parameters.findIndex((parameter) => stateOf(parameter) !== null);
  const inner = holding < 0 ? null : stateOf(parameters[holding]);
  if (inner !== null) {
    const valued = parameters.findIndex((parameter, at) => at !== holding && sameAtom(parameter, inner));
    if (valued >= 0) return { kind: "writes", state: holding + 1, value: valued + 1 };
    return sameAtom(answer, inner) ? { kind: "reads", state: holding + 1 } : null;
  }
  const token = parameters.findIndex((parameter) => parameter instanceof Sym && parameter.name === "Symbol");
  return token >= 0 && arity === 2 && answer instanceof Sym && answer.name === "Bool"
    ? { kind: "names", token: token + 1, state: 2 - token }
    : null;
}

function stateRole(engine: MeTTa, space: Space, form: Expression): StateRole | null {
  const head = form.items[0];
  if (!(head instanceof Sym)) return null;
  let known = stateRoles.get(space);
  if (known === undefined) {
    known = new Map();
    stateRoles.set(space, known);
  }
  const arity = form.items.length - 1;
  const key = `${head.name}/${arity}`;
  if (known.has(key)) return known.get(key) ?? null;
  const effect = effectsOf(space, form)?.operations.find(([name]) => name === head.name)?.[1];
  const roles = effect === undefined ? [] : evalSuccessors(engine, space, exprOf([sym("get-type"), head]))
    .flatMap((type) => {
      if (!(type instanceof Expression) || type.items.length !== arity + 2) return [];
      return [roleOfType(type, arity)];
    });
  const [first] = roles;
  const agreed = first !== undefined && first !== null &&
    roles.every((one) => JSON.stringify(one) === JSON.stringify(first)) &&
    effect === (first.kind === "reads" ? "readOnlyLookup" : "writesState");
  const role = agreed ? first : null;
  known.set(key, role);
  return role;
}

/**
 * Whether a value is one the engine made and holds by identity, which a
 * drawing names by the token a program binds to it: a space, whose handle the
 * reader gives a registered space's name, or a state, which the engine types
 * `(StateMonad T)`. A number or an expression a token names is the value
 * itself, which the reader puts where the token was written.
 */
export function heldByIdentity(engine: MeTTa, space: Space, atom: Atom): boolean {
  return atom instanceof SpaceHandle ||
    evalSuccessors(engine, space, exprOf([sym("get-type"), atom])).some((type) => stateOf(type) !== null);
}

/**
 * A read of a state as a copy of the value the state holds leaving it and
 * landing where the read stood, the state keeping the value: the successor of
 * a form the engine types as reading a state (`stateRole`), its answer the
 * value the engine reads. Named as the program's field names a state's value,
 * by the state as the form names it and the value as the field spells it.
 */
function stateRead(
  engine: MeTTa,
  space: Space,
  form: Expression,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): Successor[] {
  const role = stateRole(engine, space, form);
  if (role?.kind !== "reads") return [];
  const state = form.items[role.state] as Atom;
  if (openTerm(engine, space, state, lazyCache)) return [];
  const values = evaluated(engine, space, form, lazyCache, closures);
  if (values.length !== 1) return [];
  const [value] = values as [Atom];
  const [spelled] = storedRefs([value], text(state), closures);
  return [successor(value, {
    label: `read ${text(state)}`,
    fetch: { verdicts: [], taken: { atom: spelled as StoredRef, bound: value }, onto: [], template: null },
  })];
}

/**
 * A native step's successors with what it writes into a state and what token
 * it binds to a state or a space (`stateRole`), each by the value's path in the form and the
 * state as the step names it: `(new-state 1)`'s answer is the state it makes,
 * holding its argument; `(change-state! S 2)` writes its argument into `S`;
 * `(bind! T S)` binds `T` to `S` where `S` is a state or a space
 * (`heldByIdentity`).
 */
function withStateEffects(engine: MeTTa, space: Space, form: Expression, found: readonly Successor[]): Successor[] {
  const role = stateRole(engine, space, form);
  if (role === null || role.kind === "reads") return [...found];
  return found.map((one) => {
    if (role.kind === "makes") return { ...one, writes: [[[role.value], one.atom] as const] };
    if (role.kind === "writes") return { ...one, writes: [[[role.value], form.items[role.state] as Atom] as const] };
    const named = form.items[role.state] as Atom;
    return heldByIdentity(engine, space, named) ? { ...one, aliases: [[form.items[role.token] as Atom, named] as const] } : one;
  });
}

/** Mark every interned subterm which contains a variable. */
function variablePresence(atom: Atom): Map<Atom, boolean> {
  const present = new Map<Atom, boolean>();
  const stack: [Atom, boolean][] = [[atom, false]];
  while (stack.length > 0) {
    const [current, expanded] = stack.pop() as [Atom, boolean];
    if (present.has(current)) continue;
    if (current instanceof Expression) {
      if (!expanded) {
        stack.push([current, true]);
        for (let index = current.items.length - 1; index >= 0; index -= 1) {
          stack.push([current.items[index] as Atom, false]);
        }
        continue;
      }
      present.set(current, current.items.some((child) => present.get(child) === true));
    } else {
      present.set(current, current instanceof Var);
    }
  }
  return present;
}

/**
 * Whether a term holds a variable the engine would have to solve for.
 *
 * A variable in an argument typed `Atom` or `Expression` is data. For example,
 * `(add-atom &self (= (fib $n) ...))` stores a rule and does not narrow `$n`.
 * So is one a binder holds, `(wrap (let $v 1 (pair $v $v)))` asks about no
 * variable, and only a variable standing where the engine evaluates, at any
 * depth, is one it would solve for.
 * The explicit stack carries this quoted-position decision through every
 * nesting level, so the depth of a term is data rather than call stack.
 */
export function openTerm(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
): boolean {
  const present = variablePresence(atom);
  const stack: Atom[] = [atom];
  while (stack.length > 0) {
    const current = stack.pop() as Atom;
    if (present.get(current) !== true) continue;
    if (!(current instanceof Expression) || current.items.length === 0) return true;
    const held = heldPositions(engine, space, current, lazyCache);
    for (let index = current.items.length - 1; index >= 0; index -= 1) {
      if (!held.has(index)) stack.push(current.items[index] as Atom);
    }
  }
  return false;
}

interface VisualFrame {
  readonly atom: Atom;
  phase: "enter" | "children";
  nextIndex: number;
  waitingIndex: number | null;
  lazy: ReadonlySet<number> | null;
}

function visualFrame(atom: Atom): VisualFrame {
  return { atom, phase: "enter", nextIndex: 1, waitingIndex: null, lazy: null };
}

/**
 * Ask the engine what closure each lambda form in a term compiles to, once
 * per form, so a result holding one is drawn as the lambda.
 *
 * Every lambda counts wherever it stands, since the engine compiles one it
 * evaluates even where the walk does not look: inside `collapse`, whose
 * argument the walk leaves to the engine. A lambda's own body is not searched,
 * because nothing in it is evaluated until the lambda is applied.
 */
function meetLambdas(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): void {
  const pending: Atom[] = [atom];
  while (pending.length > 0) {
    const current = pending.pop() as Atom;
    if (isLambda(current)) {
      closures.meet(current, () => evalSuccessors(engine, space, current, lazyCache));
    } else if (current instanceof Expression) {
      pending.push(...current.items);
    }
  }
}

/**
 * What the engine reduces a term to, each result drawn as the walk draws it,
 * without the term itself.
 *
 * `(collapse (superpose ((|-> ($x) (+ $x 1)) (|-> ($y) $y))))` answers
 * `(lambda_b91aa99f5b459356 lambda_1b8e05a1b566a04b)`, which is drawn
 * `((|-> ($x) (+ $x 1)) (|-> ($y) $y))` [measured 2026-09-27T04:30:58+10:00:
 * ai-tmp/ai-probe-lambda-frames.mjs].
 */
function evaluated(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): Atom[] {
  meetLambdas(engine, space, atom, lazyCache, closures);
  return uniqueAtoms(
    evalSuccessors(engine, space, atom, lazyCache).map((found) => closures.drawn(found)),
  ).filter((found) => !sameAtom(found, atom));
}

/** What a step says it did when the engine answered a form with one of its parts. */
const SELECTED = "select the active branch";

/**
 * One step of a form that fired no stored equation and binds nothing, which
 * the engine reduces itself: every successor the walk records for it.
 */
type NativeStep = (form: Expression) => Successor[];

/** Every symbol name a term spells, gathered on an explicit stack. */
function spelled(atom: Atom): Set<string> {
  const names = new Set<string>();
  const pending: Atom[] = [atom];
  while (pending.length > 0) {
    const current = pending.pop() as Atom;
    if (current instanceof Sym) names.add(current.name);
    else if (current instanceof Expression) for (const item of current.items) pending.push(item);
  }
  return names;
}

/**
 * Fresh symbols to stand in `count` parts of a form, each spelled as nothing
 * in the form is.
 *
 * Spellable ones, from the family `equationsOf`'s pattern holes are named
 * from: a symbol whose name holds a space, which no source can write, did not
 * survive the engine, `(if True <it> x)` answering `x` where superpose,
 * if-error, car-atom and catch handed it back [measured
 * 2026-09-27T07:04:22+10:00: ai-tmp/ai-answer-mark.mjs].
 */
function standIns(form: Atom, count: number): Sym[] {
  const taken = spelled(form);
  const found: Sym[] = [];
  for (let index = 0; found.length < count; index += 1) {
    const name = `mettagrapher-mark-${index}`;
    if (!taken.has(name)) found.push(sym(name));
  }
  return found;
}

function isStandIn(answer: Atom, mark: Sym): boolean {
  return answer instanceof Sym && answer.name === mark.name;
}

/**
 * The engine's rows for a form some of whose parts stand in for what it held.
 *
 * The run never evaluated this form, so it is asked in the speculative scope,
 * which discards whatever it writes, and a form the engine refuses, or one
 * that runs past the inference bound down a branch the run never took,
 * answers nothing: its stopping is not the run's.
 */
function probed(
  engine: MeTTa,
  space: Space,
  form: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
): StatusGroup {
  try {
    return speculated(engine, () => closedRows(engine, space, form, lazyCache));
  } catch (error) {
    if (error instanceof MettaError) return [];
    throw error;
  }
}

/** Whether the engine answers `form` with a fresh symbol standing at `path` alone. */
function answersStandIn(
  engine: MeTTa,
  space: Space,
  form: Atom,
  path: AtomPath,
  lazyCache: Map<string, ReadonlySet<number>>,
): boolean {
  const [mark] = standIns(form, 1) as [Sym];
  return probed(engine, space, replaceAt(form, path, mark), lazyCache).some((row) => isStandIn(row.answer, mark));
}

/**
 * Whether the form hands over the part at `path` with every variable the part
 * holds still free: with a fresh symbol applied to those variables standing
 * in the part, the engine answers that stand-in with each still a variable,
 * no two the same. It is Prolog's test that a goal binds nothing, call it and
 * ask `var/1` of what it was given, asked of a form the walk cannot see into:
 * `match` answers its template's `$x` as the value its pattern bound, where
 * `if` hands its branch over as it stands.
 */
function leavesFree(
  engine: MeTTa,
  space: Space,
  form: Atom,
  path: AtomPath,
  lazyCache: Map<string, ReadonlySet<number>>,
): boolean {
  const own = termVars(subtermAt(form, path));
  const [mark] = standIns(form, 1) as [Sym];
  return probed(engine, space, replaceAt(form, path, exprOf([mark, ...own])), lazyCache).some(({ answer }) => {
    if (!(answer instanceof Expression) || answer.items.length !== own.length + 1) return false;
    if (!isStandIn(answer.items[0] as Atom, mark)) return false;
    const free = answer.items.slice(1);
    return free.every((one) => one instanceof Var) && new Set(free.map((one) => (one as Var).name)).size === free.length;
  });
}

/**
 * Which of `places` a form hands over as they stand: those where, with a
 * fresh symbol in the place and the rest as the form holds it, the engine
 * answers that symbol.
 *
 * A symbol nothing else spells comes back only if the form returned what
 * stood in its place, which is where-provenance, the place in the input an
 * output was copied from [source: P. Buneman, S. Khanna and W.-C. Tan, "Why
 * and Where: A Characterization of Data Provenance", ICDT 2001,
 * https://doi.org/10.1007/3-540-44503-X_20], asked of a form the walk cannot
 * see into, as REDQUEEN asks a binary which input bytes reach a comparison by
 * replacing them with random ones [source: C. Aschermann et al., "REDQUEEN:
 * Fuzzing with Input-to-State Correspondence", NDSS 2019,
 * https://doi.org/10.14722/ndss.2019.23371, section IV-C]. TSMeTTa has no door
 * naming the place (ts-metta-issues.md entry 26). A place the form decides on
 * can flip the decision once marked, so every place marked at once only
 * proposes: `(if-equal M1 M2 M3 M4)` answers M4 where `(if-equal 1 1 (f 1) no)`
 * takes its third part, and `(and-then M1 M2)` answers `False` [measured
 * 2026-09-27T06:53:13+10:00: ai-tmp/ai-answer-colours.mjs]. Each proposed place
 * is confirmed alone, and each place is asked alone when none is confirmed.
 * Where every mark comes back at once, as each of superpose's items does, the
 * form decided nothing among them and each is taken.
 * Time: at most 1 + p probes for p places, each one reduction of the form.
 */
function handedOver(
  engine: MeTTa,
  space: Space,
  form: Atom,
  places: readonly AtomPath[],
  lazyCache: Map<string, ReadonlySet<number>>,
): AtomPath[] {
  const alone = (path: AtomPath): boolean => answersStandIn(engine, space, form, path, lazyCache);
  if (places.length <= 1) return places.filter(alone);
  const marks = standIns(form, places.length);
  let marked = form;
  places.forEach((path, at) => { marked = replaceAt(marked, path, marks[at] as Sym); });
  const rows = probed(engine, space, marked, lazyCache);
  const proposed = places.filter((_path, at) => rows.some((row) => isStandIn(row.answer, marks[at] as Sym)));
  if (proposed.length === places.length) return [...places];
  const confirmed = proposed.filter(alone);
  if (confirmed.length > 0) return confirmed;
  return places.filter((path) => !proposed.includes(path) && alone(path));
}

/** Every place below the root of `atom`, in document order, whose subterm is `target`. */
function placesOf(atom: Atom, target: Atom): (readonly [AtomPath, Atom])[] {
  const found: (readonly [AtomPath, Atom])[] = [];
  const stack: (readonly [Atom, AtomPath])[] = [[atom, []]];
  while (stack.length > 0) {
    const [current, path] = stack.pop() as readonly [Atom, AtomPath];
    if (path.length > 0 && sameAtom(current, target)) {
      found.push([path, current]);
      continue;
    }
    if (!(current instanceof Expression)) continue;
    for (let index = current.items.length - 1; index >= 0; index -= 1) {
      stack.push([current.items[index] as Atom, [...path, index]]);
    }
  }
  return found;
}

/** The leaves strictly inside an expression, as paths from it, in document order. */
function leavesOf(atom: Atom): AtomPath[] {
  const found: AtomPath[] = [];
  if (!(atom instanceof Expression)) return found;
  const stack: (readonly [Atom, AtomPath])[] = [];
  for (let index = atom.items.length - 1; index >= 0; index -= 1) stack.push([atom.items[index] as Atom, [index]]);
  while (stack.length > 0) {
    const [current, path] = stack.pop() as readonly [Atom, AtomPath];
    if (!(current instanceof Expression) || current.items.length === 0) {
      found.push(path);
      continue;
    }
    for (let index = current.items.length - 1; index >= 0; index -= 1) {
      stack.push([current.items[index] as Atom, [...path, index]]);
    }
  }
  return found;
}

/**
 * Where in `form` the engine's `answer` stood, when it carried it from there:
 * a place spelled as the answer whose fresh stand-in the engine answers in
 * its place, or, since a form may decide on the very part it returns, one of
 * whose leaves comes back inside it: `(return-on-error (Error x y) fine)`
 * marked whole answers `fine`, and with `x` marked answers `(Error M y)`
 * [measured 2026-09-27T06:53:13+10:00: ai-tmp/ai-answer-colours.mjs]. Null
 * where no stand-in comes back, as `(* 1 1)` answers a 1 spelled like both
 * operands that is neither.
 * Time: at most the sum of 1 + l probes over the places spelled as the
 * answer, l the leaves inside each, each one reduction of the form.
 */
function carriedFrom(
  engine: MeTTa,
  space: Space,
  form: Atom,
  answer: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): AtomPath | null {
  const [mark] = standIns(form, 1) as [Sym];
  for (const [path, part] of placesOf(form, answer)) {
    if (answersStandIn(engine, space, form, path, lazyCache)) return path;
    for (const leaf of leavesOf(part)) {
      const carried = replaceAt(part, leaf, mark);
      const rows = probed(engine, space, replaceAt(form, [...path, ...leaf], mark), lazyCache);
      if (rows.some((row) => sameAtom(closures.drawn(row.answer), carried))) return path;
    }
  }
  return null;
}

/**
 * The step of a form the engine reduces itself: the part it hands over,
 * promoted from where it stood, and otherwise each answer, carried from where
 * it stood in the form or else computed.
 *
 * Which part is asked of the engine rather than known by the form's name. A
 * part it holds unevaluated (`handedOver` over `heldPositions`), or an item of
 * one where no held part comes back whole, is handed over as written and the
 * walk goes on reducing it: `if` its branch, `superpose` each item,
 * `if-equal`, `and-then`, `atomically` and `catch` the part they select. Only
 * a part the form cannot bind into is a candidate, one holding no variable
 * another part holds, since `match` and `unify` hand over a part under what
 * they bound, which as written it is not. Such
 * a part has to be live, a part the walk can go on from: one a rule the proof
 * has yet to fire stands in, one with a step of its own, or an answer. That
 * keeps `(catch (car-atom $unbound))` computed, whose body has no step while
 * the engine answers the error `catch` made of its refusal, where `catch`
 * hands back a marked body [measured 2026-09-27T06:57:16+10:00:
 * ai-tmp/ai-answer-errors.mjs]. The step it takes is looked up with the
 * engine's answers alone (`computed`), so a look ahead never looks ahead
 * again. Failing those, each answer that stood in the form settled is carried
 * from there (`carriedFrom`): `if-error` and `return-on-error`, whose
 * operands TSMeTTa evaluates first [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/special_forms.pl lines 96-111,
 * `error_transparent_operation`], hand over one of them settled, so runtime's
 * `(if-error (Error ...) refused answered)` becomes the `refused` at its [2]
 * where it was drawn as a value the engine computed.
 * Time: the probes of `handedOver` over h held parts and, failing those, over
 * their i items, a step's look-ahead per part handed over, one reduction of
 * the form when its answers are needed, and `carriedFrom`'s probes per answer.
 */
function handoverStep(
  engine: MeTTa,
  space: Space,
  protectedCalls: readonly Atom[],
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): NativeStep {
  const computed: NativeStep = (form) =>
    evaluated(engine, space, form, lazyCache, closures).map((found) => successor(found));
  return (form) => {
    if (openTerm(engine, space, form, lazyCache)) return [];
    let answers: Atom[] | null = null;
    const answered = (): Atom[] => (answers ??= evaluated(engine, space, form, lazyCache, closures));
    // A part holding a variable another part of the form holds is one the
    // form may bind before it hands the part over, as `match` hands over its
    // template under what its pattern bound: drawn as written, join's inner
    // `match` lost the `bob` its `$x` had [measured 2026-09-27T07:51:53+10:00:
    // ai-tmp/ai-answer-frames.mjs catalog:join]. A fresh symbol has no
    // variable to show that, so such a part is a candidate for a handover as
    // written only where the form leaves its variables free (`leavesFree`):
    // filter-atom's rule hands `if` two branches that both hold the item's
    // variable, and `if` binds nothing. A variable nothing else holds is one
    // the form cannot bind.
    const [other] = standIns(form, 1) as [Sym];
    const unbound = (path: AtomPath): boolean => {
      const own = termVars(subtermAt(form, path));
      if (own.length === 0) return true;
      const rest = new Set(termVars(replaceAt(form, path, other)).map((one) => one.name));
      return own.every((one) => !rest.has(one.name)) || leavesFree(engine, space, form, path, lazyCache);
    };
    const held = [...heldPositions(engine, space, form, lazyCache)]
      .filter((index) => index > 0 && index < form.items.length && unbound([index]))
      .sort((left, right) => left - right);
    let handed = handedOver(engine, space, form, held.map((index): AtomPath => [index]), lazyCache);
    if (handed.length === 0) {
      const items = held.flatMap((index) => {
        const part = form.items[index];
        return part instanceof Expression ? part.items.map((_item, at): AtomPath => [index, at]) : [];
      });
      handed = handedOver(engine, space, form, items.filter(unbound), lazyCache);
    }
    // Cheapest question first: a leaf has no step but its own evaluation, so
    // whether it is an answer, asked of the form once for every part, settles
    // it, where a look ahead per item made a fan of k leaves cost k jobs on
    // every path to it [measured 2026-09-27T07:35:54+10:00:
    // ai-tmp/ai-answer-bench.mjs, (superpose (a-longer-answer-name-one ...))
    // asks 7 jobs on 2eb66de, 111 asking each leaf's step first and 47 asking
    // whether it is an answer first]; an expression's one step is cheaper than
    // reducing the whole form.
    const isAnswer = (part: Atom): boolean => answered().some((answer) => sameAtom(answer, part));
    const hasStep = (part: Atom): boolean =>
      protectedCalls.some((call) => findPath(part, call) !== null) ||
      visualSuccessors(engine, space, part, protectedCalls, lazyCache, closures, computed).length > 0;
    const live = handed.filter((path) => {
      const part = subtermAt(form, path);
      return part instanceof Expression ? hasStep(part) || isAnswer(part) : isAnswer(part) || hasStep(part);
    });
    if (live.length > 0) {
      const seen = new Set<string>();
      return live.flatMap((path) => {
        const part = subtermAt(form, path);
        const key = atomKey(part);
        if (seen.has(key)) return [];
        seen.add(key);
        return [successor(part, { promoted: path, label: SELECTED })];
      });
    }
    return answered().map((answer) => {
      const origin = carriedFrom(engine, space, form, answer, lazyCache, closures);
      return origin === null
        ? successor(answer)
        : successor(subtermAt(form, origin), { promoted: origin, label: SELECTED });
    });
  };
}

/**
 * Whether the proof's next rule, standing at `occurrence`, has to wait for a
 * form above it to hand over the part it stands in.
 *
 * The first form on the way down that holds the part the rule stands in
 * decides. One that hands that part over, or the item of it the rule stands
 * in, steps first, as `if` selects its branch and `superpose` its item before
 * a rule inside either fires; one that evaluates it in place, as `collapse`
 * does its argument, lets the rule fire where it stands. A form that holds
 * nothing on the way evaluates its parts before itself and decides nothing,
 * so a rule in an `if`'s condition fires before the `if` does.
 */
function waitsForHandover(
  engine: MeTTa,
  space: Space,
  term: Atom,
  occurrence: AtomPath,
  lazyCache: Map<string, ReadonlySet<number>>,
): boolean {
  let form = term;
  for (let depth = 0; depth < occurrence.length; depth += 1) {
    if (!(form instanceof Expression)) return false;
    const index = occurrence[depth] as number;
    if (heldPositions(engine, space, form, lazyCache).has(index)) {
      if (answersStandIn(engine, space, form, [index], lazyCache)) return true;
      const item = occurrence[depth + 1];
      return (
        item !== undefined &&
        form.items[index] instanceof Expression &&
        answersStandIn(engine, space, form, [index, item], lazyCache)
      );
    }
    form = form.items[index] as Atom;
  }
  return false;
}

/**
 * The answer state a walk ends with where it could not step all the way to
 * its answer: carrying the answer from where it stood in the last term, when
 * the engine carried it from there (`carriedFrom`), and saying nothing when
 * nothing did.
 */
function answerState(
  engine: MeTTa,
  space: Space,
  last: Atom,
  answer: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): PathState {
  const origin = sameAtom(last, answer) ? null : carriedFrom(engine, space, last, answer, lazyCache, closures);
  return pathState(answer, "answer", `answer ${atomKey(answer)}`, origin === null ? {} : { redex: [], promoted: origin });
}

/**
 * One visible rewrite, in leftmost-innermost order, with what performed it.
 *
 * This is MeTTaScript's `reduceStep`: eager arguments are tried from the left,
 * positions declared `Atom` or `Expression` are skipped, then the whole term
 * is rewritten [source: MeTTaScript/packages/grapher/src/reduce.ts reduceStep].
 * An operator that is itself an expression is tried first, since the engine
 * reduces it before the call and dispatches on its value: TSMeTTa translates
 * an expression's head before its tail and calls a head that names no
 * function through `metta_dynamic_value_call` at run time [source:
 * tsmetta@0.0.1-alpha.2 _runtime/engine/translator/lowering.pl lines
 * 1297-1299 and 1385-1413]. `reduceStep` starts at the first argument, which
 * jumped `((make) 5)` straight to its answer.
 * The interpreter below carries its own call frames, so nesting depth remains
 * data rather than consuming the JavaScript stack.
 *
 * A lambda form is a value, so it has no successor. Under the substitution
 * model nothing steps inside a lambda before it is applied, which is the
 * reading DrRacket's stepper draws, "there is no break on a lambda"
 * [source: racket/htdp 8d36209050f8d0d0df2f86aa13fbc7c5d698a91a
 * htdp-lib/stepper/private/reconstruct.rkt line 1030]. The engine is still
 * asked, once per form, what closure it compiles the lambda to, so a later
 * answer holding that closure is drawn as the lambda. Reducing it the way any
 * other term is reduced drew fold's `$f` as `lambda_858ab7a91f49b369` where the
 * program wrote `(|-> ($x) (+ $x $offset))` [reported 2026-09-27], and left the
 * walk holding a name that the next speculative job cannot apply
 * [measured 2026-09-27T04:29:09+10:00: ai-tmp/ai-probe-lambda-dangle.mjs].
 *
 * A form that fires no stored equation and binds nothing is rewritten by
 * `native`, the engine's own step: by default `handoverStep`, which asks the
 * engine which of the form's parts it hands over, so that `if`, `superpose`,
 * `if-error` and every other form the engine reduces itself is read by one
 * rule rather than by its name. Naming them decided `if` by its condition's
 * spelling and selected a branch of an `if*` that TSMeTTa 0.0.1-alpha.2 does
 * not reduce [measured 2026-09-27T06:53:13+10:00: ai-tmp/ai-answer-colours.mjs].
 */
export function visualSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  protectedCalls: readonly Atom[],
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
  native: NativeStep = handoverStep(engine, space, protectedCalls, lazyCache, closures),
): Successor[] {
  const stack: VisualFrame[] = [visualFrame(atom)];
  let returned: Successor[] | null = null;

  while (stack.length > 0) {
    const current = stack.at(-1) as VisualFrame;
    if (returned !== null) {
      const childIndex = current.waitingIndex;
      if (childIndex === null) {
        throw new Error("visual successor walk lost its child position");
      }
      current.waitingIndex = null;
      if (returned.length > 0) {
        stack.pop();
        returned = returned.map((found) => inside(found, current.atom as Expression, childIndex));
        continue;
      }
      returned = null;
    }

    if (current.phase === "enter") {
      if (protectedCalls.some((call) => sameAtom(current.atom, call))) {
        stack.pop();
        returned = [];
        continue;
      }
      if (isLambda(current.atom)) {
        meetLambdas(engine, space, current.atom, lazyCache, closures);
        stack.pop();
        returned = [];
        continue;
      }
      if (!(current.atom instanceof Expression) || current.atom.items.length === 0) {
        stack.pop();
        returned = evaluated(engine, space, current.atom, lazyCache, closures).map((found) =>
          successor(found),
        );
        continue;
      }
      current.phase = "children";
      current.nextIndex = current.atom.items[0] instanceof Expression ? 0 : 1;
    }

    const expression = current.atom as Expression;
    if (current.lazy === null) {
      current.lazy = heldPositions(engine, space, expression, lazyCache);
    }
    while (current.nextIndex < expression.items.length && current.lazy.has(current.nextIndex)) {
      current.nextIndex += 1;
    }
    if (current.nextIndex < expression.items.length) {
      const childIndex = current.nextIndex;
      current.nextIndex += 1;
      current.waitingIndex = childIndex;
      stack.push(visualFrame(expression.items[childIndex] as Atom));
      continue;
    }

    const binder = binderSuccessors(engine, space, expression, lazyCache, closures);
    if (binder.length > 0) {
      stack.pop();
      returned = binder;
      continue;
    }
    const matched = matchSuccessors(engine, space, expression, closures);
    if (matched.length > 0) {
      stack.pop();
      returned = matched;
      continue;
    }
    const read = stateRead(engine, space, expression, lazyCache, closures);
    if (read.length > 0) {
      stack.pop();
      returned = read;
      continue;
    }
    const defined = definedSuccessors(engine, expression);
    if (defined.length > 0) {
      stack.pop();
      returned = defined;
      continue;
    }
    const contracted = contractions(engine, space, expression, closures);
    if (contracted.length > 0) {
      stack.pop();
      returned = contracted;
      continue;
    }
    stack.pop();
    returned = withStateEffects(engine, space, expression, native(expression));
  }
  return returned ?? [];
}

/** Choose the successor consistent with the proof remainder and final answer. */
export function chooseSuccessor(
  engine: MeTTa,
  space: Space,
  candidates: readonly Successor[],
  remaining: readonly DerivationStep[],
  answer: Atom,
  lazyCache: Map<string, ReadonlySet<number>>,
  closures: Closures,
): Successor {
  if (candidates.length === 0) {
    throw new RangeError("cannot choose from an empty successor set");
  }
  if (candidates.length === 1) return candidates[0] as Successor;
  const call = remaining[0]?.call;
  const wanted = call === undefined ? undefined : closures.drawn(call);
  const target = closures.drawn(answer);
  if (wanted !== undefined) {
    for (const candidate of candidates) {
      if (findPath(candidate.atom, wanted) !== null) return candidate;
    }
  }
  for (const candidate of candidates) {
    if (sameAtom(candidate.atom, target)) return candidate;
  }
  // This last resort evaluates alternatives to completion, which is why a
  // single candidate is answered at the top and never reaches it. It asks for
  // a candidate's answers, every one, as `reduction.answersOf` reads them: a
  // head that applies nothing still answers with its arguments reduced, and
  // read as a step, `(wrap (let $v 2 (pair $v $v)))` reached nothing, so the
  // walk to `(wrap (pair 2 2))` took the first candidate, 1, and jumped.
  // Each answer is drawn as the walk draws it, a closure the candidate's own
  // lambdas compiled to being those lambdas again.
  for (const candidate of candidates) {
    meetLambdas(engine, space, candidate.atom, lazyCache, closures);
    if (
      closedRows(engine, space, candidate.atom, lazyCache).some(
        (row) => row.status !== "empty" && sameAtom(closures.drawn(answerAtom(row.answer)), target),
      )
    ) {
      return candidate;
    }
  }
  return candidates[0] as Successor;
}

/**
 * Where each part of one value goes, from where it sat to one place it
 * stands: the value whole, or a run of siblings item by item, into the list
 * its projection is or the run it splices into. `(map-atom (1 2 3) $y ...)`'s
 * run `2 3` at [1, 1] goes into the list `(2 3)` at [2, 2, 1] as [1, 1] to
 * [2, 2, 1, 0] and [1, 2] to [2, 2, 1, 1].
 * Time: O(r) over the run's r items.
 */
function valueMoves(from: Binding, to: Binding): LocalMove[] {
  if (from.run === undefined && to.run === undefined) return [[from.path, to.path]];
  const items = from.run ?? (to.run as number);
  const place = (binding: Binding, item: number): AtomPath =>
    binding.run === undefined
      ? [...binding.path, item]
      : [...binding.path.slice(0, -1), (binding.path.at(-1) as number) + item];
  return Array.from({ length: items }, (_unused, item): LocalMove => [place(from, item), place(to, item)]);
}

/** Add the visible rule, substitution, binding, and firing states of a rewrite. */
export function rewriteStates(
  states: PathState[],
  current: Atom,
  found: Successor,
): void {
  if (found.fetch !== null) {
    fetchStates(states, current, found, found.fetch);
    return;
  }
  if (found.local !== null && found.bound !== null && found.swallow !== null) {
    swallowStates(states, current, found, found.local, found.swallow);
    return;
  }
  if (found.local !== null && found.bound !== null) {
    const [pattern, body] = found.local;
    // Keep the binder while its value fills the pattern and then the body.
    // The runtime already supplied the bound pattern and body; no evaluation
    // or substitution by spelling happens in the drawing.
    let filledBody = found.atom;
    for (const index of found.at) filledBody = (filledBody as Expression).items[index]!;
    const filled = replaceAt(replaceAt(current, pattern, found.bound), body, filledBody);
    const holes = boundValues(analysis.sites(current, filled), machineVariables(current)[1], false);
    appendState(states, pathState(current, "substitute", "bind the pattern and propagate into the body", {
      bindings: found.bindings, holes,
    }));
    appendState(states, pathState(filled, "bind", "materialize the local binding"));
    appendState(states, pathState(found.atom, "reduce", found.label, { redex: found.at, promoted: body }));
    return;
  }
  // Every hole of the equation this rewrite fills, in the order it is written.
  // The equation and its filled copy are the same term, so walking one against
  // the other says where each value LANDS -- which the drawing used to look for
  // by matching a node's text against the variable's name, and so found in
  // painting order rather than from the top down. The filled copy is the
  // equation as the engine instantiates it, a gap spliced to its run, which
  // `matchedSites` reads.
  const holes =
    found.instance === null || found.bound === null
      ? []
      : boundValues(analysis.matchedSites(found.instance, found.bound), new Map(), false);
  if (found.instance !== null) {
    appendState(
      states,
      pathState(current, "rule", `match against ${atomKey(found.instance)}`, {
        match: found.instance,
        fork: atomKey(found.instance),
      }),
    );
    if (found.bindings.length > 0) {
      appendState(
        states,
        pathState(
          current,
          "substitute",
          `move the call's values into the ${found.subject}'s variables`,
          {
            bindings: found.bindings,
            match: found.instance,
            carried: found.carried,
            holes,
          },
        ),
      );
    }
    if (found.bound !== null) {
      appendState(
        states,
        pathState(current, "bind", `materialize the bound ${found.subject}`, {
          match: found.bound,
        }),
      );
    }
  }
  const moves: (readonly [AtomPath, AtomPath])[] = [];
  for (const binding of found.bindings) {
    for (const carried of found.carried) {
      // A rule's body replaces the call whole, carried out of the rule drawn
      // beside it (`ruleReplacements`), so a body that is one variable's value,
      // `(= (foldl-atom () $acc $a $x $body) $acc)`, already brings that value
      // to the call's place, and a move of the call's own copy there would land
      // a second value in one place.
      if (found.instance !== null && carried.path.join() === found.at.join()) continue;
      if (binding.name === carried.name) moves.push(...valueMoves(binding, carried));
    }
  }
  moves.push(...found.moves);
  appendState(
    states,
    pathState(
      found.atom,
      found.instance === null ? "reduce" : "rule",
      found.label,
      // `at` is where the walk found the rewrite, prefixed by `inside` on the
      // way back up. Recording it is the difference between a drawing knowing
      // which subterm became which and having to align two trees to guess.
      { moves, redex: found.at, promoted: found.promoted, writes: found.writes, aliases: found.aliases },
    ),
  );
}

/**
 * The steps of a binder that takes its values in from outside its scope.
 *
 * First each row the engine refused, tried and dropped in turn, the way HtDP's
 * `cond` drops a false first clause in a step of its own and DrRacket's stepper
 * draws it [source: https://htdp.org/2020-8-1/Book/i1-2.html, rule condfalse,
 * "the first cond-line disappears, leaving the rest of the lines intact"]; the
 * step lights the row and the key and records the key tried against the row's
 * pattern. Then the values taken into their patterns, each leaving its slot,
 * with the binder form lit; then the fills, which leave each pattern for every
 * other occurrence at once, since each variable's first hole is now where its
 * value already stands; the bound form; and the body handed over. Every path
 * after the taking is read off `swallowed`'s one relocation, so the fills, the
 * body and the moves cannot disagree about where anything went.
 */
function swallowStates(
  states: PathState[],
  current: Atom,
  found: Successor,
  [, bodyAt]: readonly [AtomPath, AtomPath],
  swallow: Swallow,
): void {
  const at = found.at;
  const whole = (path: AtomPath): AtomPath => [...at, ...path];
  let form = subtermAt(current, at) as Expression;
  let before = current;
  let dropped = 0;
  const list = swallow.list;
  // A row's index once the rows before it that were dropped are gone.
  const lift = (path: AtomPath): AtomPath =>
    list !== null && path.length > list.length && under(path, list)
      ? [...list, (path[list.length] as number) - dropped, ...path.slice(list.length + 1)]
      : path;
  for (const row of swallow.refused) {
    if (list === null) break;
    const now = row - dropped;
    const pattern: AtomPath = [...list, now, 0];
    const value = (swallow.pairs[0] as readonly [AtomPath, number])[1];
    const refused = atomKey(subtermAt(form, pattern));
    // The key is tried against the row's pattern on a step of its own, the
    // term standing still while a copy of the key goes out to the pattern and
    // back, and the row falls away on the next: on one step the row faded out
    // before the copy came back.
    appendState(states, pathState(before, "reduce", `try the key against ${refused}`, {
      lit: [whole([...list, now]), whole([value])],
      tried: [[whole([value]), whole(pattern)]],
    }));
    const next = withoutRow(form, list, now);
    const after = replaceAt(before, at, next.atom);
    appendState(states, pathState(after, "reduce", `${refused} does not match: drop its row`, {
      moves: next.moves.map(([from, to]): LocalMove => [whole(from), whole(to)]),
    }));
    form = next.atom;
    before = after;
    dropped += 1;
  }
  const taking = swallowed(form, swallow.pairs.map(([pattern, value]) => [lift(pattern), value] as const));
  const taken = replaceAt(before, at, taking.atom);
  appendState(states, pathState(taken, "reduce", swallow.label, {
    moves: taking.moves.map(([from, to]): LocalMove => [whole(from), whole(to)]),
    lit: [at],
  }));
  const moved = (path: AtomPath): AtomPath => {
    const place = taking.relocate(lift(path.slice(at.length)));
    if (place === null) throw new Error(`a binder's value or body at ${JSON.stringify(path)} went nowhere`);
    return whole(place);
  };
  const bindings = found.bindings.map((binding) => ({ ...binding, path: moved(binding.path) }));
  const body = moved(bodyAt);
  let filledBody = found.atom;
  for (const index of at) filledBody = (filledBody as Expression).items[index]!;
  const filled = replaceAt(taken, body, filledBody);
  // Each variable's first hole is where its value now stands, so its fills
  // leave from there; the rest are the body's.
  const holes = [
    ...bindings,
    ...boundValues(analysis.sites(taken, filled), machineVariables(taken)[1], false),
  ];
  appendState(states, pathState(taken, "substitute", "bind the pattern and propagate into the body", {
    bindings, holes,
  }));
  appendState(states, pathState(filled, "bind", "materialize the local binding"));
  appendState(states, pathState(found.atom, "reduce", found.label, { redex: at, promoted: body }));
}

/**
 * The steps of a `match` reading its space, for the answer `found` stands for.
 *
 * First every candidate is judged in place in one step. Multiple taken atoms
 * then fork by their stored occurrence identity, before any copy travels.
 * A copy of each taken atom is carried onto its fork's pattern, the
 * space keeping the atom, on a step that changes no term, as a rule's values
 * fly on its substitute step; the pattern standing bound, the copy landed on
 * it; each binding filling the template from where its value now stands in
 * the pattern, as a lambda's does once its argument is in its parameter; and
 * the filled template handed over in the match's place. Each step up to the
 * binding lights the pattern. A match that takes nothing ends on its verdicts.
 */
function fetchStates(states: PathState[], current: Atom, found: Successor, fetch: Fetch): void {
  const at = found.at;
  const patternAt: AtomPath = [...at, ...fetch.onto];
  const pattern = subtermAt(current, patternAt);
  if (fetch.verdicts.length > 0) {
    appendState(states, pathState(current, "reduce", `judge ${fetch.verdicts.length} candidates together`, {
      lit: [patternAt],
      verdicts: fetch.verdicts.map(one => ({ ...one, pattern: patternAt })),
    }));
  }
  const taken = fetch.taken;
  if (taken === null) return;
  if (fetch.verdicts.filter(one => one.kind === "taken").length > 1) {
    appendState(states, pathState(current, "branch", "fork the taken alternatives together", {
      fork: JSON.stringify(taken.atom), redex: at,
    }));
  }
  appendState(states, pathState(current, "substitute", `copy ${taken.atom.text} onto ${atomKey(pattern)}`, {
    lit: [patternAt],
    fetched: [{ atom: taken.atom, pattern: patternAt }],
  }));
  // A read lands its copy as its answer, which takes the form's place; the
  // walk goes on from there.
  if (fetch.template === null) {
    appendState(states, pathState(found.atom, "reduce", found.label, { lit: [patternAt], redex: at, promoted: null }));
    return;
  }
  const templateAt: AtomPath = [...at, ...fetch.template];
  const bound = replaceAt(current, patternAt, taken.bound);
  appendState(states, pathState(bound, "bind", `${taken.atom.text} matches the pattern`, { lit: [patternAt] }));
  let template = found.atom;
  for (const index of at) template = (template as Expression).items[index]!;
  const filled = replaceAt(bound, templateAt, template);
  const names = machineVariables(current)[1];
  // Each variable's first hole is the place in the pattern its value now
  // stands in, so its fills leave from there; the rest are the template's.
  const bindings = boundValues(analysis.sites(pattern, taken.bound), names, true).map((binding) => ({
    ...binding,
    path: [...patternAt, ...binding.path],
    ...(binding.at === undefined ? {} : { at: [...patternAt, ...binding.at] }),
  }));
  if (bindings.length > 0) {
    const holes = [...bindings, ...boundValues(analysis.sites(bound, filled), names, false)];
    appendState(states, pathState(bound, "substitute", "bind the pattern and propagate into the template", {
      bindings, holes,
    }));
    appendState(states, pathState(filled, "bind", "materialize the filled template"));
  }
  appendState(states, pathState(found.atom, "reduce", found.label, { redex: at, promoted: templateAt }));
}

/**
 * The walk of a query the engine answers nothing for, as far as the run says
 * where it fails: each step it takes while it has one way to go, and, where
 * it comes to a `match` that takes nothing, every atom the match tries and
 * refuses (`failedMatch`), which is where its answers end. Null where the
 * walk comes to more than one way on, or to none without such a match: a
 * walk to an answer is steered by the answer, and this one has none.
 */
export function failurePath(
  engine: MeTTa,
  space: Space,
  query: Atom,
  maxSteps: number,
  options: PathOptions = {},
): PathState[] | null {
  const closures = options.closures ?? new Closures();
  const lazyCache = new Map<string, ReadonlySet<number>>();
  const handover = handoverStep(engine, space, [], lazyCache, closures);
  // A form the engine reduces itself steps as it does on a walk to an
  // answer, save that a match taking nothing is a step here, the last.
  const failing: NativeStep = (form) => {
    const failed = failedMatch(engine, space, form, closures);
    return failed === null ? handover(form) : [failed];
  };
  const states = [pathState(query, "query", `evaluate ${atomKey(query)}`)];
  let current = query;
  while (states.length < maxSteps) {
    const candidates = visualSuccessors(engine, space, current, [], lazyCache, closures, failing);
    if (candidates.length !== 1) return null;
    const [found] = candidates as [Successor];
    rewriteStates(states, current, found);
    if (found.fetch?.taken === null) return states;
    current = found.atom;
  }
  return null;
}

/** Record superpose branches for which this space answers nothing. */
export function notePrunedBranches(
  engine: MeTTa,
  space: Space,
  current: Atom,
  pruned: PrunedCalls | null,
  key: string,
  iterations: number,
): void {
  if (
    pruned === null ||
    headName(current) !== "superpose" ||
    !(current instanceof Expression) ||
    current.items.length !== 2 ||
    !(current.items[1] instanceof Expression)
  ) {
    return;
  }
  for (let index = 0; index < current.items[1].items.length; index += 1) {
    const branch = current.items[1].items[index] as Atom;
    const statuses = engine.evalStatus(branch, space);
    if (
      statuses.length > 0 &&
      statuses.every((status) => status.status === "empty")
    ) {
      const occurrence = `${key}:${iterations}:${index}:${atomKey(branch)}`;
      if (!pruned.has(occurrence)) pruned.set(occurrence, branch);
    }
  }
}

function stepChildren(children: readonly ProofNode[]): DerivationStep[] {
  return children.filter((child): child is DerivationStep => child.kind === "step");
}

/** Options carried through one small-step walk. */
export interface WalkOptions {
  /** Nested derivation steps, consumed in the order they fire. */
  readonly remaining: DerivationStep[];
  readonly stack?: readonly string[];
  readonly key?: string;
  readonly pruned?: PrunedCalls | null;
  /** What each closure the engine answers is drawn as, shared by every walk of a program. */
  readonly closures: Closures;
  /**
   * Whether the answer is the only value the walked term has, which is when a
   * lambda the walk ends on may stand for the closure the answer holds at its
   * place. Asked only when the walk ends on a lambda the answer does not match.
   */
  readonly only: () => boolean;
}

/**
 * Step one term toward its authoritative answer, one visible rewrite at a time.
 *
 * Every path uses this walk. Without it, a call whose derivation omitted eager
 * argument evaluation made `(+ 2 (* 2 20))` jump straight to 42 instead of
 * showing `(+ 2 40)`. The bound counts states because one rewrite can emit four
 * frames and `combinePaths` budgets those frames, not loop iterations.
 */
export function walk(
  engine: MeTTa,
  space: Space,
  states: PathState[],
  initial: Atom,
  answer: Atom,
  maxSteps: number,
  options: WalkOptions,
): void {
  const remaining = options.remaining;
  const ancestry = options.stack ?? [];
  const key = options.key ?? "";
  const pruned = options.pruned ?? null;
  const closures = options.closures;
  const lazyCache = new Map<string, ReadonlySet<number>>();
  // The answer as the walk draws it, asked again each time because the table
  // grows while the walk meets lambdas.
  const target = (): Atom => closures.drawn(answer);
  const calls = (): Atom[] => remaining.map((child) => closures.drawn(child.call));
  let current = initial;
  let iterations = 0;
  // Whether the walk has reached the answer. It has when its term differs
  // from the answer only where it holds a lambda and the answer the closure
  // made from it, and it stops there: the answer is a value, and a tuple of
  // closures `collapse` answers is data, which reduced further would apply its
  // first lambda to the rest. That closure is drawn as the lambda when the
  // answer is the walked term's only value; with two, each lambda would match
  // both.
  const reached = (): boolean => {
    if (sameAtom(current, target())) return true;
    const aligned = standing(engine, space, current, answer, lazyCache, closures);
    if (aligned === null) return false;
    if (aligned.length > 0 && options.only()) closures.learn(aligned);
    return true;
  };
  while (!reached() && states.length < maxSteps) {
    iterations += 1;
    notePrunedBranches(engine, space, current, pruned, key, iterations);
    const next = remaining[0];
    const occurrence = next === undefined ? null : findPath(current, closures.drawn(next.call));
    // A form hands over the part it selects before any rule inside that part
    // fires, whatever the form is called (`waitsForHandover`): `superpose`
    // widens to `a` and `(next a)` before the latter reduces to `b`.
    if (occurrence !== null && waitsForHandover(engine, space, current, occurrence, lazyCache)) {
      const candidates = visualSuccessors(engine, space, current, calls(), lazyCache, closures);
      if (candidates.length > 0) {
        const chosen = chooseSuccessor(engine, space, candidates, remaining, answer, lazyCache, closures);
        rewriteStates(states, current, chosen);
        current = chosen.atom;
        continue;
      }
    }

    if (occurrence !== null && next !== undefined) {
      remaining.shift();
      const nested = stepStates(engine, space, next, maxSteps, {
        stack: [...ancestry, key],
        pruned,
        closures,
      });
      for (const childState of nested.slice(1)) {
        current = replaceAt(current, occurrence, childState.atom);
        appendState(
          states,
          pathState(current, childState.kind, childState.label, {
            bindings: childState.bindings.map((binding) => ({
              ...binding,
              path: [...occurrence, ...binding.path],
            })),
            carried: childState.carried.map((binding) => ({
              ...binding,
              path: [...occurrence, ...binding.path],
            })),
            // The holes are positions in the equation drawn BESIDE the term,
            // which travels up unchanged, so they are not prefixed.
            holes: childState.match === null ? childState.holes.map(hole => ({ ...hole, path: [...occurrence, ...hole.path] })) : childState.holes,
            moves: childState.moves.map(([from, to]) => [
              [...occurrence, ...from],
              [...occurrence, ...to],
            ]),
            // Where the rewrite happened, said in the enclosing term's own
            // coordinates. Every other path on this state is prefixed the same
            // way, and leaving this one out made a step inside a subterm
            // record no redex at all.
            redex: childState.redex === null ? null : [...occurrence, ...childState.redex],
            promoted:
              childState.promoted === null ? null : [...occurrence, ...childState.promoted],
            // An equation instance is drawn beside the enclosing term, so it
            // travels up unchanged rather than being substituted inside it.
            match: childState.match,
            lit: childState.lit.map(path => [...occurrence, ...path]),
            tried: childState.tried.map(([value, pattern]) => [[...occurrence, ...value], [...occurrence, ...pattern]]),
            fetched: childState.fetched.map(one => ({ ...one, pattern: [...occurrence, ...one.pattern] })),
            verdicts: childState.verdicts.map(one => ({ ...one, pattern: [...occurrence, ...one.pattern] })),
            fork: childState.fork,
            writes: childState.writes.map(([path, state]) => [[...occurrence, ...path], state]),
            aliases: childState.aliases,
          }),
        );
      }
      continue;
    }

    const candidates = visualSuccessors(
      engine,
      space,
      current,
      calls(),
      lazyCache,
      closures,
    );
    if (candidates.length === 0) break;
    const chosen = chooseSuccessor(engine, space, candidates, remaining, answer, lazyCache, closures);
    rewriteStates(states, current, chosen);
    current = chosen.atom;
  }
  // A walk the step bound cut, or one with no step left, may still end on the
  // answer with a lambda where the answer holds its closure. One that ends
  // short of it says what the engine carried into the answer, if anything.
  const short = !reached();
  const drawn = target();
  appendState(
    states,
    short
      ? answerState(engine, space, current, drawn, lazyCache, closures)
      : pathState(drawn, "answer", `answer ${atomKey(drawn)}`),
  );
}

/** How a path to one answer is walked and what it reports. */
export interface PathOptions {
  readonly pruned?: PrunedCalls | null;
  /** Where a walk a resource bound stopped says so, and is drawn to its answer. */
  readonly missing?: string[] | null;
  readonly closures?: Closures;
  /** Whether the answer is the only value the query has; see `WalkOptions.only`. */
  readonly only?: () => boolean;
}

/** One answer's path when the derivation channel supplied no proof. */
export function enginePath(
  engine: MeTTa,
  space: Space,
  query: Atom,
  answer: Atom,
  maxSteps: number,
  options: PathOptions = {},
): PathState[] {
  const missing = options.missing ?? null;
  const closures = options.closures ?? new Closures();
  const states = [pathState(query, "query", `evaluate ${atomKey(query)}`)];
  try {
    walk(engine, space, states, query, answer, maxSteps, {
      remaining: [],
      key: atomKey(query),
      pruned: options.pruned ?? null,
      closures,
      only: options.only ?? (() => false),
    });
  } catch (error) {
    if (!(error instanceof ResourceLimitError) || missing === null) throw error;
    missing.push(`walk: ${error.name}: ${error.message}`);
    const drawn = closures.drawn(answer);
    appendState(states, pathState(drawn, "answer", `answer ${atomKey(drawn)}`));
  }
  return states;
}

/** Options for expanding one derivation step. */
export interface StepStateOptions {
  readonly stack?: readonly string[];
  readonly pruned?: PrunedCalls | null;
  readonly closures?: Closures;
  /**
   * Whether the step's answer is the only value of its call. A nested step
   * asks the engine for its call's values the first time it needs to know.
   */
  readonly only?: () => boolean;
}

/** Whether a closed call has exactly one value, asked of the engine at most once. */
function onlyValue(engine: MeTTa, space: Space, call: Atom): () => boolean {
  let known: boolean | null = null;
  return () => {
    known ??= evalSuccessors(engine, space, call).length === 1;
    return known;
  };
}

/** Expand one derivation equation and then walk its bound body to the answer. */
export function stepStates(
  engine: MeTTa,
  space: Space,
  step: DerivationStep,
  maxSteps: number,
  options: StepStateOptions = {},
): PathState[] {
  const ancestry = options.stack ?? [];
  const pruned = options.pruned ?? null;
  const closures = options.closures ?? new Closures();
  const only = options.only ?? onlyValue(engine, space, step.call);
  // The derivation's atoms are the engine's, and a closure in one is drawn as
  // the lambda the walk met it as.
  const call = closures.drawn(step.call);
  const callKey = atomKey(call);
  if (ancestry.includes(callKey)) {
    // A call already being walked above is not walked again, so its answer is
    // a step the walk does not take, and says only what the engine carried.
    const drawn = closures.drawn(step.answer);
    return [
      pathState(call, "reduce", `evaluate ${callKey}`),
      answerState(engine, space, call, drawn, new Map(), closures),
    ];
  }

  const states = [pathState(call, "query", `evaluate ${callKey}`)];
  let equation = closures.drawn(step.equation);
  let parts = equationParts(equation);
  // An equation with a gap in its head fires as the engine fires it, through
  // its probe, never by the host alignment below, which fills a gap written in
  // the body unspliced (`contractions`). Without a probe it is walked from the
  // call, where the engine's own step answers it.
  if (parts !== null && analysis.holdsNamedGap(parts[0])) {
    const [display, names] = machineVariables(equation);
    const [rewrite] = analysis.probedRewrites(engine, call, [parts]);
    const fired = rewrite === undefined ? null : firedSuccessor(call, rewrite, display, names, "equation");
    if (fired !== null) rewriteStates(states, call, fired);
    walk(engine, space, states, fired === null ? call : fired.atom, step.answer, maxSteps, {
      remaining: stepChildren(step.children),
      stack: ancestry,
      key: callKey,
      pruned,
      closures,
      only,
    });
    return states;
  }
  let bindingResult: readonly [Bindings | null, boolean] =
    parts === null
      ? [null, false]
      : alignedBindings(engine, space, parts[0], call, closures);

  if (parts === null || bindingResult[0] === null) {
    walk(engine, space, states, call, step.answer, maxSteps, {
      remaining: stepChildren(step.children),
      stack: ancestry,
      key: callKey,
      pruned,
      closures,
      only,
    });
    return states;
  }

  let [lhs, rhs] = parts;
  let [bindings, positional] = bindingResult as readonly [Bindings, boolean];
  if (termVars(substitute(rhs, bindings)).length > 0) {
    // A real body may introduce variables in a binder. Repair only when the
    // stored equation proves that split machine names were aliases.
    const aliased = aliasedEquation(engine, space, equation);
    const aliasedParts = aliased === null ? null : equationParts(aliased);
    if (aliased !== null && aliasedParts !== null) {
      const aligned = alignedBindings(engine, space, aliasedParts[0], call, closures);
      if (aligned[0] !== null) {
        equation = aliased;
        [lhs, rhs] = aliasedParts;
        bindings = aligned[0];
        positional = aligned[1];
      }
    }
  }

  const [display, names] = machineVariables(equation);
  if (!(display instanceof Expression)) {
    throw new TypeError("selected equation did not remain an expression");
  }
  const boundBody = substitute(rhs, bindings);
  rewriteStates(
    states,
    call,
    successor(boundBody, {
      instance: display,
      bindings: positional
        ? boundValues(
            analysis.sites(lhs, substitute(lhs, bindings)),
            names,
            true,
          )
        : [],
      carried: boundValues(analysis.sites(rhs, boundBody), names, false),
      bound: substitute(equation, bindings),
      label: "reduce the bound equation to its body",
    }),
  );
  walk(engine, space, states, boundBody, step.answer, maxSteps, {
    remaining: stepChildren(step.children),
    stack: ancestry,
    key: callKey,
    pruned,
    closures,
    only,
  });
  return states;
}

/** One derivation proof as a visual path. */
export function proofPath(
  engine: MeTTa,
  space: Space,
  proof: Derivation,
  maxSteps: number,
  options: PathOptions = {},
): PathState[] | null {
  const missing = options.missing ?? null;
  const closures = options.closures ?? new Closures();
  const call = closures.drawn(proof.call);
  const boundary = [
    pathState(call, "query", `evaluate ${atomKey(call)}`),
  ];
  const root = proof.children.find(
    (child): child is DerivationStep =>
      child.kind === "step" && sameAtom(child.call, proof.call),
  );
  // A proof with no step for its own call explains NOTHING: it says the answer
  // is so and not how, which is the query and the answer with nothing between
  // them. Answering null rather than that pair lets the caller walk instead,
  // and the walk knows where the rewrite happened. TSMeTTa's derivation
  // hands back exactly this for `(match &self (the-answer $v) $v)` -- one child
  // of kind `fact` [measured 2026-09-26T22:45:34+10:00:
  // ai-tmp/comments-proof/ai-comments-claims.mjs T9].
  if (root === undefined) return null;
  try {
    return stepStates(engine, space, root, maxSteps, {
      pruned: options.pruned ?? null,
      closures,
      only: options.only ?? (() => false),
    });
  } catch (error) {
    if (!(error instanceof ResourceLimitError) || missing === null) throw error;
    missing.push(`proof: ${error.name}: ${error.message}`);
    const drawn = closures.drawn(proof.answer);
    return [...boundary, pathState(drawn, "answer", `answer ${atomKey(drawn)}`)];
  }
}

/** Pick the highest-priority event represented by simultaneously advanced paths. */
export function frameLabel(
  states: readonly PathState[],
  widened: boolean,
  final: boolean,
): readonly [FrameKind, string] {
  if (final) return ["answer", "completed answer frontier"];
  if (widened) return ["branch", `branch into ${states.length} alternatives`];
  const priority: readonly FrameKind[] = [
    "substitute",
    "bind",
    "rule",
    "reduce",
    "prune",
    "parallel",
    "answer",
    "query",
    "branch",
  ];
  for (const kind of priority) {
    const state = states.find((candidate) => candidate.kind === kind);
    if (state !== undefined) return [kind, state.label];
  }
  return ["reduce", "reduce the active expression"];
}

/** Refine existing classes; equality can split a class, never join two.
 * Time: O(P + A + H log H), P = paths, A = encoded atom and fork bytes,
 * H = resulting heads. Space: O(P + A).
 */
function refinePaths(groups: readonly (readonly number[])[], states: readonly PathState[]): number[][] {
  const refined: number[][] = [];
  for (const group of groups) {
    const split = new Map<string, number[]>();
    for (const index of group) {
      const state = states[index]!;
      const key = JSON.stringify([atomKey(state.atom), state.fork]);
      const members = split.get(key) ?? [];
      members.push(index);
      split.set(key, members);
    }
    refined.push(...split.values());
  }
  return refined.sort((a, b) => a[0]! - b[0]!);
}

/**
 * Advance all answer paths together, emitting one frame per visible change.
 *
 * A path exceeding the frame budget is cut but still ends at the engine's own
 * answer, with the reason in `missing`, where refusing the whole call would
 * lose the drawing of every call whose walk runs past the budget.
 */
export function combinePaths(
  query: Atom,
  answers: readonly Atom[],
  paths: readonly (readonly PathState[])[],
  maxSteps: number,
  missing: string[] | null = null,
  closures: Closures = new Closures(),
): ReductionFrame[] {
  for (const path of paths) {
    if (path.length === 0) throw new RangeError("a reduction path must not be empty");
  }
  const positions = paths.map(() => 0);
  let groups: number[][] = paths.length === 0 ? [] : [paths.map((_path, index) => index)];
  const frames: ReductionFrame[] = [
    frame([readable(query)], "query", `evaluate ${atomKey(query)}`),
  ];
  let exhausted = true;

  for (let iteration = 0; iteration < maxSteps; iteration += 1) {
    const complete = paths.every(
      (path, index) => (positions[index] as number) === path.length - 1,
    );
    if (complete) {
      exhausted = false;
      break;
    }
    const previous = frames.at(-1) as ReductionFrame;
    const previousCalls = previous.frontier.length - previous.matches.length;
    // Every path's state stands on the frontier, but only a path that took a
    // step this iteration says what happened in it. A path already at its
    // answer stays where it is, and what its last step did was drawn frames
    // ago: taking that again recorded its redex, moves, match and bindings in
    // every later frame (collapse's finished 1 "promoted" [1,0] at each step
    // after it settled).
    const advanced: PathState[] = [];
    const stepped = new Set<number>();
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index] as readonly PathState[];
      const position = positions[index] as number;
      if (position < path.length - 1) {
        positions[index] = position + 1;
        stepped.add(index);
      }
      advanced.push(path[positions[index] as number] as PathState);
    }
    const steps = advanced.filter((_, index) => stepped.has(index));

    const parents = new Map(groups.flatMap((members, head) => members.map(index => [index, head] as const)));
    const refined = refinePaths(groups, advanced);
    const calls = refined.map(members => readable(advanced[members[0]!]!.atom));
    const positionsOf = new Map(refined.flatMap((members, head) => members.map(index => [index, head] as const)));
    const children = new Map<number, number[]>();
    refined.forEach((members, head) => {
      const parent = parents.get(members[0]!)!;
      const siblings = children.get(parent) ?? [];
      siblings.push(head);
      children.set(parent, siblings);
    });
    const born: Born[] = [];
    for (const [from, siblings] of children) if (siblings.length > 1) {
      for (const head of siblings) born.push({ head, from, at: advanced[refined[head]![0]!]!.redex ?? [] });
    }
    groups = refined;
    // A class keeps the name of its first path, including across later splits.
    const names = groups.map(members => members[0] === 0 ? "" : String(members[0]));

    // One instance per (call, equation) pair, named after the lowest path using
    // it. Two equations for `(coin)` are distinct; two answers from one
    // superposed equation share the same visible instance.
    const matches: Match[] = [];
    const instances = new Map<number, Set<string>>();
    for (let pathIndex = 0; pathIndex < advanced.length; pathIndex += 1) {
      const state = advanced[pathIndex] as PathState;
      if (state.match === null || !stepped.has(pathIndex)) continue;
      const call = positionsOf.get(pathIndex)!;
      const equationKey = atomKey(state.match);
      let equations = instances.get(call);
      if (equations === undefined) {
        equations = new Set<string>();
        instances.set(call, equations);
      }
      if (equations.has(equationKey)) continue;
      equations.add(equationKey);
      matches.push({
        path: pathIndex,
        call,
        atom: readable(state.match),
        bindings: state.bindings,
        carried: state.carried,
        holes: state.holes,
      });
    }

    const frontier = [...calls, ...matches.map((match) => match.atom)];
    const sameFrontier =
      frontier.length === previous.frontier.length &&
      frontier.every(
        (atom, index) => atomKey(atom) === atomKey(previous.frontier[index] as Atom),
      );
    const locals = groups.flatMap(members => {
      const index = members.find(index => stepped.has(index) && advanced[index]!.match === null && advanced[index]!.bindings.length > 0);
      return index === undefined ? [] : [{ call: positionsOf.get(index)!, bindings: advanced[index]!.bindings, holes: advanced[index]!.holes }];
    });
    // A frame that changes no term still says something where it binds a
    // value, tries one against a pattern that refuses it, carries a copy out
    // of a space, lights a form, or writes or names a state.
    const says = born.length > 0 || steps.some((state) => state.verdicts.length > 0 || state.tried.length > 0 || state.fetched.length > 0 || state.lit.length > 0 ||
      state.writes.length > 0 || state.aliases.length > 0);
    if (sameFrontier && locals.length === 0 && !says && !matches.some((match) => match.bindings.length > 0)) continue;

    // The answers are reached where every path has ended on its answer; a
    // walk to failure (`failurePath`) ends on the refusals it failed at.
    const final = paths.every(
      (path, index) => (positions[index] as number) === path.length - 1 && path.at(-1)?.kind === "answer",
    );
    // Widening counts calls only. An equation arriving beside one call adds a
    // frontier head without branching the computation.
    const [kind, label] = frameLabel(steps, calls.length > previousCalls, final);
    const moves: (readonly [number, AtomPath, AtomPath])[] = [];
    // Where each advancing head was rewritten, which the walk knew and used to
    // throw away. It is what says which subterm became which without anything
    // downstream aligning two trees to work it out. Paths sharing a call took
    // the same step, and it is recorded once.
    const redexes: (readonly [number, AtomPath, AtomPath | null])[] = [];
    // What each step lights and what it tried and refused, read into the frame
    // before it under the head a move's is read under.
    const lit: (readonly [number, AtomPath])[] = [];
    const tried: (readonly [number, AtomPath, AtomPath])[] = [];
    const fetched: (readonly [number, StoredRef, AtomPath, number])[] = [];
    const verdicts: ReductionFrame["verdicts"][number][] = [];
    const writes: (readonly [number, AtomPath, string])[] = [];
    const aliases: (readonly [string, string])[] = [];
    const recorded = new Set<string>();
    const once = (record: readonly unknown[]): boolean => {
      const key = JSON.stringify(record);
      if (recorded.has(key)) return false;
      recorded.add(key);
      return true;
    };
    for (const [index, state] of advanced.entries()) {
      if (!stepped.has(index)) continue;
      const head = positionsOf.get(index);
      if (head === undefined) continue;
      for (const [from, to] of state.moves) if (once(["move", head, from, to])) moves.push([head, from, to]);
      if (state.redex !== null && once(["redex", head, state.redex, state.promoted])) redexes.push([head, state.redex, state.promoted]);
      for (const path of state.lit) if (once(["lit", head, path])) lit.push([head, path]);
      for (const [value, pattern] of state.tried) if (once(["tried", head, value, pattern])) tried.push([head, value, pattern]);
      for (const [value, into] of state.writes) if (once(["write", head, value, text(into)])) writes.push([head, value, text(into)]);
      for (const [token, named] of state.aliases) if (once(["alias", text(token), text(named)])) aliases.push([text(token), text(named)]);
      for (const verdict of state.verdicts) if (once(["verdict", head, verdict])) verdicts.push({ ...verdict, head });
    }
    // A copy a step carries onto a pattern and lays over it lands in the frame
    // after, in the head holding its own path's next term, where the pattern
    // stands bound: each path is one answer, so several copies taken at once
    // land in as many alternatives. That frame's heads are its paths' next
    // states, in path order, as this one's are.
    let after: Map<number, number> | null = null;
    const nextOf = (index: number): PathState => {
      const path = paths[index] as readonly PathState[];
      return path[Math.min((positions[index] as number) + 1, path.length - 1)] as PathState;
    };
    const lands = (index: number): number => {
      after ??= new Map(refinePaths(groups, paths.map((_path, other) => nextOf(other)))
        .flatMap((members, head) => members.map(path => [path, head] as const)));
      const head = after.get(index);
      if (head === undefined) throw new Error("a copy carried onto a pattern has no frame to land in");
      return head;
    };
    advanced.forEach((state, index) => {
      if (!stepped.has(index)) return;
      const head = positionsOf.get(index);
      if (head === undefined) return;
      for (const one of state.fetched) {
        const record = [head, one.atom, one.pattern, lands(index)] as const;
        if (once(["fetched", ...record])) fetched.push(record);
      }
    });
    frames.push(frame(frontier, kind, label, { names, matches, locals, moves, redexes, lit, tried, fetched, verdicts, born, writes, aliases }));
  }

  if (exhausted && missing !== null) {
    missing.push(stepsCut(maxSteps));
  }

  // Preserve answer occurrences rather than the unique call set. Duplicate
  // nondeterministic answers are still distinct completed outcomes. Each is
  // drawn as the walk drew it, a closure as its lambda.
  const finalFrontier = answers.map((answer) => readable(closures.drawn(answer)));
  const settled =
    finalFrontier.length > 0
      ? "completed answer frontier"
      : "completed with no answers";
  const last = frames.at(-1) as ReductionFrame;
  const alreadySettled =
    last.frontier.length === finalFrontier.length &&
    last.frontier.every(
      (atom, index) => atomKey(atom) === atomKey(finalFrontier[index] as Atom),
    );
  if (!alreadySettled) {
    // The answers as the engine counts them, where the paths end on each once:
    // an answer the frame before did not draw is another outcome, carried
    // from nothing the run records.
    frames.push(frame(finalFrontier, "answer", settled));
  } else if (last.kind !== "answer") {
    // The frame already draws the answers and is renamed for it, so it keeps
    // what the step into it did; rebuilt bare, the answer lost its redex.
    frames[frames.length - 1] = { ...last, kind: "answer", label: settled };
  }
  return frames;
}
