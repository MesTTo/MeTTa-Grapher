/**
 * Purpose: infer truthful small-step reduction paths from a completed engine
 *   run, then combine those paths into the frontiers an animation draws.
 * Assumes: `analysis.rewrites` is registered before rolled-back analysis and
 *   answers which stored equations the engine's matcher, `unify-mod`, accepted;
 *   `evalStatus` is synchronous and its status distinguishes a value, an empty
 *   branch, and an unreduced term.
 * Guarantees: evaluation candidates follow MeTTa's leftmost-innermost order;
 *   lazy arguments are never forced; every final frontier is reconciled with
 *   the authoritative answers; all term-depth walks use explicit stacks.
 * Fails when: the matcher bridge is unavailable, a resource limit interrupts
 *   analysis, or a derivation names an equation which cannot remain an
 *   expression. Ordinary engine refusal means no visual successor.
 * Decides: equation applicability comes from `analysis.rewrites`, never host
 *   matching. Host unification only aligns values and repairs equation names.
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
  Sym,
  Var,
  alphaEqual,
  exprOf,
  substitute,
  sym,
  variable,
  termVars,
  unifyTerms,
  type Bindings,
  type Derivation,
  type MeTTa,
  type ProofNode,
  type Space,
  type Step as DerivationStep,
} from "tsmetta";
import * as analysis from "./analysis.js";
import { atomKey, canonicalAtom } from "./canonical.js";
import { text } from "./engine.js";
import { heads } from "./model.js";
import {
  frame,
  pathState,
  stepsCut,
  type AtomPath,
  type FrameKind,
  type Match,
  type PathState,
  type ReductionFrame,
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
    ...options,
  };
}

/** Collected structurally pruned calls, keyed by their observed occurrence. */
export type PrunedCalls = Map<string, Atom>;

/** Whether an atom answers itself because it is already a value. */
export function isValue(atom: Atom): boolean {
  // A number, string, boolean or space handle is a value. A symbol or call is
  // a name, and answering itself means no reduction happened. `heads` is the
  // one predicate shared by both drawing lanes. This distinction keeps the
  // one-line `ch01/02-string.metta` visible rather than rejecting its subject.
  return !(atom instanceof Expression) && !heads(atom);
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
  // A substitution changes the semantic relation beside a stationary call,
  // even when the two atoms themselves have not changed.
  if (!unchanged || state.kind === "substitute") states.push(state);
}

/**
 * Give engine-generated variables stable readable names.
 *
 * This is a post-order explicit-stack rebuild, because a term is as deep as a
 * program makes it: a peano example builds terms 2,500 levels deep.
 */
export function machineVariables(atom: Atom): readonly [Atom, ReadonlyMap<string, string>] {
  const names = new Map<string, string>();
  const rebuilt = new Map<Atom, Atom>();
  const stack: [Atom, boolean][] = [[atom, false]];
  while (stack.length > 0) {
    const [current, expanded] = stack.pop() as [Atom, boolean];
    if (rebuilt.has(current)) continue;
    if (current instanceof Expression) {
      if (!expanded) {
        stack.push([current, true]);
        for (let index = current.items.length - 1; index >= 0; index -= 1) {
          stack.push([current.items[index] as Atom, false]);
        }
        continue;
      }
      rebuilt.set(
        current,
        exprOf(current.items.map((child) => rebuilt.get(child) as Atom)),
      );
      continue;
    }
    if (current instanceof Var && current.name.startsWith("_")) {
      let name = names.get(current.name);
      if (name === undefined) {
        const index = names.size;
        name = index < 26 ? String.fromCharCode(97 + index) : `v${index}`;
        names.set(current.name, name);
      }
      rebuilt.set(current, variable(name));
      continue;
    }
    rebuilt.set(current, current);
  }
  return [rebuilt.get(atom) as Atom, names];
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
 * What one subterm reduces to, or nothing when the engine declines it.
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
export function evalSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  lazyCache: Map<string, ReadonlySet<number>> = new Map(),
): Atom[] {
  if (openTerm(engine, space, atom, lazyCache)) return [];
  let rows;
  try {
    rows = engine.evalStatus(atom, space);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    if (error instanceof MettaError) return [];
    throw error;
  }
  return uniqueAtoms(
    // `value` alone, unlike `reduction.answersOf`, and deliberately. This asks
    // what a term reduces TO, and a `not-reducible` row is the term itself,
    // which the caller drops as a self-successor in any case.
    rows.filter((row) => row.status === "value").map((row) => answerAtom(row.answer)),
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

/** Which argument positions a head consumes unevaluated. */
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
      for (let index = 1; index < first.items.length - 1; index += 1) {
        const item = first.items[index] as Atom;
        if (text(item) === "Atom" || text(item) === "Expression") positions.add(index);
      }
    }
  }
  cache.set(key, positions);
  return positions;
}

/** Binder forms as `[pattern, value, body]` argument positions. */
const BINDERS = new Map<string, readonly [number, number, number]>([
  ["let", [1, 2, 3]],
  // `chain` is `let` with pattern and value exchanged: the engine translates it
  // through `let`'s own clause and reads its pattern from the second argument
  // [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/special_forms.pl
  // lines 832-833, `translate_special_dl(chain, Args, ...) :-
  // translate_let_dl(Args, ...)`, explained at lines 790-794, "CHAIN IS LET";
  // and line 1806, `lambda_binder_form([chain, _, Pattern, _], Pattern)`].
  ["chain", [2, 1, 3]],
]);

/** Restate a child successor as a successor of its enclosing expression. */
function inside(found: Successor, atom: Expression, index: number): Successor {
  const items = [...atom.items];
  items[index] = found.atom;
  return {
    ...found,
    atom: exprOf(items),
    at: [index, ...found.at],
    promoted: found.promoted === null ? null : [index, ...found.promoted],
    bindings: found.bindings.map((binding) => ({
      ...binding,
      path: [index, ...binding.path],
    })),
    carried: found.carried.map((binding) => ({
      ...binding,
      path: [index, ...binding.path],
    })),
  };
}

function emptyBindings(): Record<string, Atom> {
  return Object.create(null) as Record<string, Atom>;
}

/**
 * What the engine's own binder makes of a pattern and a settled subject.
 *
 * `Space.solve` is an asynchronous ask door, but its implementation is the
 * ordinary term `(let Pattern Subject (quote (Variables...)))`. Asking that
 * same atom through synchronous `evalStatus` preserves every solution and the
 * variable-column order. This also retains the engine's list matching, where
 * `(cons $h $t)` binds against the flat tuple `(1 2 3)`.
 */
export function engineBindings(
  engine: MeTTa,
  space: Space,
  pattern: Atom,
  subject: Atom,
): Bindings[] {
  const variables = termVars(pattern);
  if (variables.length === 0 || termVars(subject).length > 0) return [];
  const query = exprOf([
    sym("let"),
    pattern,
    subject,
    exprOf([sym("quote"), exprOf(variables)]),
  ]);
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
): Bindings | null {
  const stack: StructuralFrame[] = [structuralFrame(pattern, subject)];
  let returned: Bindings | null | undefined;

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
        returned = engineBindings(engine, space, current.pattern, current.subject)[0] ?? null;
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
        returned = engineBindings(engine, space, current.pattern, current.subject)[0] ?? null;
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
): readonly [Bindings | null, boolean] {
  const direct = unifyTerms(pattern, subject);
  if (direct !== undefined) return [direct, true];
  return [structuralBindings(engine, space, pattern, subject), false];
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
    holes = lhs.items.slice(1).map((_item, index) => variable(`pettagrapher-argument-${index}`));
    shape = exprOf([head, ...holes]);
  } else {
    head = lhs;
    holes = [];
    shape = lhs;
  }
  const body = variable("pettagrapher-body");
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
 * every occurrence.
 */
export function boundValues(
  foundSites: readonly analysis.Site[],
  readableNames: ReadonlyMap<string, string>,
  firstOnly: boolean,
): Binding[] {
  const held: Binding[] = [];
  const seen = new Set<string>();
  for (const [variable, value, path] of foundSites) {
    if (value instanceof Var && value.name === variable.name) continue;
    const name = readableNames.get(variable.name) ?? variable.name;
    if (firstOnly) {
      if (seen.has(name)) continue;
      seen.add(name);
    }
    held.push({ name, value: canonicalAtom(value), path });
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
 */
export function contractions(engine: MeTTa, space: Space, atom: Atom): Successor[] {
  if (
    termVars(atom).length > 0 ||
    !(atom instanceof Expression) ||
    atom.items.length === 0
  ) {
    return [];
  }
  const candidates: (readonly [Atom, readonly [Atom, Atom]])[] = [];
  for (const equation of equationCandidates(engine, space, atom)) {
    const parts = equationParts(equation);
    if (parts !== null) candidates.push([equation, parts]);
  }

  const fired = (
    readableEquation: Atom,
    matched: Atom,
    contractum: Atom,
    bindings: readonly Binding[],
    carried: readonly Binding[],
  ): Successor | null => {
    if (sameAtom(contractum, atom)) return null;
    return successor(contractum, {
      instance: readableEquation,
      bindings,
      carried,
      bound: exprOf([sym("="), matched, contractum]),
      label: "reduce the bound equation to its body",
    });
  };

  const successors: Successor[] = [];
  for (const rewrite of analysis.rewrites(
    engine,
    atom,
    candidates.map((candidate) => candidate[1]),
  )) {
    const candidate = candidates[rewrite.index];
    if (candidate === undefined) {
      throw new RangeError(`rewrite names absent equation candidate ${rewrite.index}`);
    }
    const [equation] = candidate;
    const [display, names] = machineVariables(equation);
    const found = fired(
      display,
      rewrite.matched,
      rewrite.contractum,
      boundValues(analysis.bindingsOf(rewrite), names, true),
      boundValues(analysis.carriedOf(rewrite), names, false),
    );
    if (found !== null) successors.push(found);
  }
  if (successors.length > 0) return successors;

  for (const [equation, [lhs, rhs]] of candidates) {
    const [bindings, positional] = alignedBindings(engine, space, lhs, atom);
    if (bindings === null) continue;
    const matched = substitute(lhs, bindings);
    const contractum = substitute(rhs, bindings);
    const [display, names] = machineVariables(equation);
    const found = fired(
      display,
      matched,
      contractum,
      positional ? boundValues(analysis.sites(lhs, matched), names, true) : [],
      boundValues(analysis.sites(rhs, contractum), names, false),
    );
    if (found !== null) successors.push(found);
  }
  return successors;
}

/** Expand one `let*` pair into the nested `let` the engine compiles. */
export function letStarExpansion(atom: Expression): Atom | null {
  // [source 2026-09-26T22:45:46+10:00:
  // https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/engine/translator/runtime.pl#L19-L20]
  // One pair per step keeps each of three bindings visible rather than jumping
  // directly to the final body.
  if (atom.items.length !== 3 || !(atom.items[1] instanceof Expression)) return null;
  const pairs = atom.items[1].items;
  const body = atom.items[2] as Atom;
  if (pairs.length === 0) return body;
  const first = pairs[0];
  if (!(first instanceof Expression) || first.items.length !== 2) return null;
  const rest = exprOf([
    atom.items[0] as Atom,
    exprOf(pairs.slice(1)),
    body,
  ]);
  return exprOf([
    sym("let"),
    first.items[0] as Atom,
    first.items[1] as Atom,
    rest,
  ]);
}

/** The single visible bind-and-handover step of `let`, `let*`, or `chain`. */
export function binderSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Expression,
  lazyCache: Map<string, ReadonlySet<number>>,
): Successor[] {
  const name = headName(atom);
  if (name === "let*") {
    const expansion = letStarExpansion(atom);
    return expansion === null
      ? []
      : [successor(expansion, { label: "expand one binding into a let" })];
  }
  const places = BINDERS.get(name ?? "");
  if (places === undefined || atom.items.length !== 4) return [];
  const pattern = atom.items[places[0]] as Atom;
  const value = atom.items[places[1]] as Atom;
  const body = atom.items[places[2]] as Atom;
  if (
    termVars(pattern).length === 0 ||
    openTerm(engine, space, value, lazyCache)
  ) {
    return [];
  }
  const [display, names] = machineVariables(pattern);
  const positional = unifyTerms(pattern, value);
  const successors: Successor[] = [];
  for (const bindings of engineBindings(engine, space, pattern, value)) {
    const agrees =
      positional !== undefined &&
      Object.entries(bindings).every(
        ([variable, bound]) =>
          Object.hasOwn(positional, variable) &&
          sameAtom(positional[variable] as Atom, bound),
      );
    const filled = substitute(body, bindings);
    const held = agrees
      ? boundValues(
          analysis.sites(pattern, substitute(pattern, bindings)),
          names,
          true,
        ).map((binding) => ({
          ...binding,
          path: [places[1], ...binding.path],
        }))
      : [];
    successors.push(
      successor(filled, {
        instance: display,
        bindings: held,
        // The landing positions are a fact about the body even when the engine's
        // list binder cannot name an origin position in the flat subject.
        carried: boundValues(analysis.sites(body, filled), names, false),
        bound: substitute(pattern, bindings),
        label: "hand the body what the pattern bound",
        subject: "pattern",
      }),
    );
  }
  return successors;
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
    const lazy = lazyPositions(engine, space, current.items[0] as Atom, lazyCache);
    if (lazy.size === 0) return true;
    for (let index = current.items.length - 1; index >= 0; index -= 1) {
      if (!lazy.has(index)) stack.push(current.items[index] as Atom);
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
 * One visible rewrite, in leftmost-innermost order, with what performed it.
 *
 * This is MeTTaScript's `reduceStep`: eager arguments are tried from the left,
 * positions declared `Atom` or `Expression` are skipped, then the whole term
 * is rewritten [source: MeTTaScript/packages/grapher/src/reduce.ts reduceStep].
 * The interpreter below carries its own call frames, so nesting depth remains
 * data rather than consuming the JavaScript stack.
 */
export function visualSuccessors(
  engine: MeTTa,
  space: Space,
  atom: Atom,
  protectedCalls: readonly Atom[],
  lazyCache: Map<string, ReadonlySet<number>>,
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
      if (!(current.atom instanceof Expression) || current.atom.items.length === 0) {
        stack.pop();
        returned = evalSuccessors(engine, space, current.atom, lazyCache).map((item) =>
          successor(item),
        );
        continue;
      }
      const items = current.atom.items;
      const name = headName(current.atom);
      const fan = items[1];
      if (name === "superpose" && items.length === 2 && fan instanceof Expression) {
        stack.pop();
        returned = uniqueAtoms(fan.items).map((branch) =>
          successor(branch, {
            label: "select the active branch",
            // Which branch of the fan this is, in the whole form's own
            // coordinates: the branches live under `superpose`'s one argument.
            promoted: [1, fan.items.indexOf(branch)],
          }),
        );
        continue;
      }
      if (name === "if" || name === "if*") {
        if (items.length >= 4) {
          const condition = items[1] as Atom;
          const conditionText = text(condition).toLowerCase();
          if (conditionText === "true" || conditionText === "false") {
            stack.pop();
            const taken = conditionText === "true" ? 2 : 3;
            returned = [
              successor(items[taken] as Atom, {
                promoted: [taken],
                label: "select the active branch",
              }),
            ];
            continue;
          }
          // The condition is probed before the general eager-child loop.
          // When it cannot reduce, the ordinary loop considers it again.
          current.phase = "children";
          current.nextIndex = 1;
          current.waitingIndex = 1;
          stack.push(visualFrame(condition));
          continue;
        }
      }
      current.phase = "children";
      current.nextIndex = 1;
    }

    const expression = current.atom as Expression;
    if (current.lazy === null) {
      current.lazy = lazyPositions(engine, space, expression.items[0] as Atom, lazyCache);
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

    const binder = binderSuccessors(engine, space, expression, lazyCache);
    if (binder.length > 0) {
      stack.pop();
      returned = binder;
      continue;
    }
    const contracted = contractions(engine, space, expression);
    if (contracted.length > 0) {
      stack.pop();
      returned = contracted;
      continue;
    }
    stack.pop();
    returned = evalSuccessors(engine, space, expression, lazyCache).map((item) =>
      successor(item),
    );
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
): Successor {
  if (candidates.length === 0) {
    throw new RangeError("cannot choose from an empty successor set");
  }
  if (candidates.length === 1) return candidates[0] as Successor;
  const wanted = remaining[0]?.call;
  if (wanted !== undefined) {
    for (const candidate of candidates) {
      if (findPath(candidate.atom, wanted) !== null) return candidate;
    }
  }
  for (const candidate of candidates) {
    if (sameAtom(candidate.atom, answer)) return candidate;
  }
  // This last resort evaluates alternatives to completion, which is why a
  // single candidate is answered at the top and never reaches it.
  for (const candidate of candidates) {
    if (
      evalSuccessors(engine, space, candidate.atom).some((result) =>
        sameAtom(result, answer),
      )
    ) {
      return candidate;
    }
  }
  return candidates[0] as Successor;
}

/** Add the visible rule, substitution, binding, and firing states of a rewrite. */
export function rewriteStates(
  states: PathState[],
  current: Atom,
  found: Successor,
): void {
  // Every hole of the equation this rewrite fills, in the order it is written.
  // The equation and its filled copy are the same term, so walking one against
  // the other says where each value LANDS -- which the drawing used to look for
  // by matching a node's text against the variable's name, and so found in
  // painting order rather than from the top down.
  const holes =
    found.instance === null || found.bound === null
      ? []
      : boundValues(analysis.sites(found.instance, found.bound), new Map(), false);
  if (found.instance !== null) {
    appendState(
      states,
      pathState(current, "rule", `match against ${atomKey(found.instance)}`, {
        match: found.instance,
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
      if (binding.name === carried.name) moves.push([binding.path, carried.path]);
    }
  }
  appendState(
    states,
    pathState(
      found.atom,
      found.instance === null ? "reduce" : "rule",
      found.label,
      // `at` is where the walk found the rewrite, prefixed by `inside` on the
      // way back up. Recording it is the difference between a drawing knowing
      // which subterm became which and having to align two trees to guess.
      { moves, redex: found.at, promoted: found.promoted },
    ),
  );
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
  const lazyCache = new Map<string, ReadonlySet<number>>();
  let current = initial;
  let iterations = 0;
  while (!sameAtom(current, answer) && states.length < maxSteps) {
    iterations += 1;
    // A control form selects its lazy branch before any nested rule inside that
    // branch fires. `superpose` therefore widens to `a` and `(next a)` before
    // the latter reduces to `b`.
    const name = headName(current);
    if (name === "superpose" || name === "if" || name === "if*") {
      notePrunedBranches(engine, space, current, pruned, key, iterations);
      const candidates = visualSuccessors(
        engine,
        space,
        current,
        remaining.map((child) => child.call),
        lazyCache,
      );
      if (candidates.length > 0) {
        const chosen = chooseSuccessor(engine, space, candidates, remaining, answer);
        rewriteStates(states, current, chosen);
        current = chosen.atom;
        continue;
      }
    }

    const next = remaining[0];
    const occurrence = next === undefined ? null : findPath(current, next.call);
    if (occurrence !== null && next !== undefined) {
      remaining.shift();
      const nested = stepStates(engine, space, next, maxSteps, {
        stack: [...ancestry, key],
        pruned,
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
            holes: childState.holes,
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
          }),
        );
      }
      continue;
    }

    const candidates = visualSuccessors(
      engine,
      space,
      current,
      remaining.map((child) => child.call),
      lazyCache,
    );
    if (candidates.length === 0) break;
    const chosen = chooseSuccessor(engine, space, candidates, remaining, answer);
    rewriteStates(states, current, chosen);
    current = chosen.atom;
  }
  appendState(states, pathState(answer, "answer", `answer ${atomKey(answer)}`));
}

/** One answer's path when the derivation channel supplied no proof. */
export function enginePath(
  engine: MeTTa,
  space: Space,
  query: Atom,
  answer: Atom,
  maxSteps: number,
  pruned: PrunedCalls | null = null,
  missing: string[] | null = null,
): PathState[] {
  const states = [pathState(query, "query", `evaluate ${atomKey(query)}`)];
  try {
    walk(engine, space, states, query, answer, maxSteps, {
      remaining: [],
      key: atomKey(query),
      pruned,
    });
  } catch (error) {
    if (!(error instanceof ResourceLimitError) || missing === null) throw error;
    missing.push(`walk: ${error.name}: ${error.message}`);
    appendState(states, pathState(answer, "answer", `answer ${atomKey(answer)}`));
  }
  return states;
}

/** Options for expanding one derivation step. */
export interface StepStateOptions {
  readonly stack?: readonly string[];
  readonly pruned?: PrunedCalls | null;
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
  const callKey = atomKey(step.call);
  if (ancestry.includes(callKey)) {
    return [
      pathState(step.call, "reduce", `evaluate ${atomKey(step.call)}`),
      pathState(step.answer, "answer", `answer ${atomKey(step.answer)}`),
    ];
  }

  const states = [pathState(step.call, "query", `evaluate ${atomKey(step.call)}`)];
  let equation = step.equation;
  let parts = equationParts(equation);
  let bindingResult: readonly [Bindings | null, boolean] =
    parts === null
      ? [null, false]
      : alignedBindings(engine, space, parts[0], step.call);

  if (parts === null || bindingResult[0] === null) {
    walk(engine, space, states, step.call, step.answer, maxSteps, {
      remaining: stepChildren(step.children),
      stack: ancestry,
      key: callKey,
      pruned,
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
      const aligned = alignedBindings(engine, space, aliasedParts[0], step.call);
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
    step.call,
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
  });
  return states;
}

/** One derivation proof as a visual path. */
export function proofPath(
  engine: MeTTa,
  space: Space,
  proof: Derivation,
  maxSteps: number,
  pruned: PrunedCalls | null = null,
  missing: string[] | null = null,
): PathState[] | null {
  const boundary = [
    pathState(proof.call, "query", `evaluate ${atomKey(proof.call)}`),
    pathState(proof.answer, "answer", `answer ${atomKey(proof.answer)}`),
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
    return stepStates(engine, space, root, maxSteps, { pruned });
  } catch (error) {
    if (!(error instanceof ResourceLimitError) || missing === null) throw error;
    missing.push(`proof: ${error.name}: ${error.message}`);
    return boundary;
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
): ReductionFrame[] {
  for (const path of paths) {
    if (path.length === 0) throw new RangeError("a reduction path must not be empty");
  }
  const positions = paths.map(() => 0);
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
    const advanced: PathState[] = [];
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index] as readonly PathState[];
      let position = positions[index] as number;
      if (position < path.length - 1) position += 1;
      positions[index] = position;
      advanced.push(path[position] as PathState);
    }

    const calls = uniqueAtoms(advanced.map((state) => readable(state.atom)));
    const positionsOf = new Map<string, number>();
    calls.forEach((call, index) => positionsOf.set(atomKey(call), index));

    // One instance per (call, equation) pair, named after the lowest path using
    // it. Two equations for `(coin)` are distinct; two answers from one
    // superposed equation share the same visible instance.
    const matches: Match[] = [];
    const instances = new Map<string, Set<string>>();
    for (let pathIndex = 0; pathIndex < advanced.length; pathIndex += 1) {
      const state = advanced[pathIndex] as PathState;
      if (state.match === null) continue;
      const callKey = atomKey(state.atom);
      const equationKey = atomKey(state.match);
      let equations = instances.get(callKey);
      if (equations === undefined) {
        equations = new Set<string>();
        instances.set(callKey, equations);
      }
      if (equations.has(equationKey)) continue;
      equations.add(equationKey);
      const call = positionsOf.get(callKey);
      if (call === undefined) {
        throw new Error("a matched call is absent from its own frontier");
      }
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
    if (sameFrontier && !matches.some((match) => match.bindings.length > 0)) continue;

    const final = paths.every(
      (path, index) => (positions[index] as number) === path.length - 1,
    );
    // Widening counts calls only. An equation arriving beside one call adds a
    // frontier head without branching the computation.
    const [kind, label] = frameLabel(advanced, calls.length > previousCalls, final);
    const moves: (readonly [number, AtomPath, AtomPath])[] = [];
    // Where each advancing head was rewritten, which the walk knew and used to
    // throw away. It is what says which subterm became which without anything
    // downstream aligning two trees to work it out.
    const redexes: (readonly [number, AtomPath, AtomPath | null])[] = [];
    for (const state of advanced) {
      const head = positionsOf.get(atomKey(state.atom));
      if (head === undefined) continue;
      for (const [from, to] of state.moves) moves.push([head, from, to]);
      if (state.redex !== null) redexes.push([head, state.redex, state.promoted]);
    }
    frames.push(frame(frontier, kind, label, { matches, moves, redexes }));
  }

  if (exhausted && missing !== null) {
    missing.push(stepsCut(maxSteps));
  }

  // Preserve answer occurrences rather than the unique call set. Duplicate
  // nondeterministic answers are still distinct completed outcomes.
  const finalFrontier = answers.map(readable);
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
    frames.push(frame(finalFrontier, "answer", settled));
  } else if (last.kind !== "answer") {
    frames[frames.length - 1] = frame(last.frontier, "answer", settled);
  }
  return frames;
}
