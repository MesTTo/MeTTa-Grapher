/**
 * Purpose: ask the ENGINE about the language it is running -- what one rewrite
 *   of a term does, what it knows each head as, and what its reader calls a
 *   literal -- and read every position the animation draws off its own answers.
 * Assumes: the runtime can register `unify-mod` from the `minimal_metta_lib`
 *   TSMeTTa ships, minimal MeTTa's own matcher, which takes all four
 *   arguments unevaluated. The questions themselves are
 *   `analysis.metta` and `analysis.pl`, and the defining rules `rules.metta`,
 *   which `./sources.js` bundles as text;
 *   what is here is the registering of them, one call per candidate, and the
 *   reading of the answers [tested 2026-09-27T09:39:47+10:00:
 *   test/analysis.test.ts, every rewrite question of which asks the matcher
 *   registered so].
 * Guarantees: the matching decision is the engine's, not the host's; an
 *   equation whose head the engine declines produces no rewrite; the term and
 *   the equation come back with their structure intact; and the space holding
 *   the program is neither read for the match nor written to, because the
 *   equations are handed in as literals. Registration reads no file, so a
 *   browser registers exactly what Node does [tested
 *   2026-09-27T09:39:47+10:00: test/analysis.test.ts "which equations apply,
 *   and what they bound", "an equation the engine declines produces no
 *   rewrite at all" and "a space handle comes back as the one the question
 *   carried"; source 2026-09-27T09:39:47+10:00: src/sources.ts, which holds
 *   the questions as text].
 *   A rewrite whose matched head is the call up to the spelling of variables
 *   comes back in the call's own variables, not the engine's `$_N`, and a
 *   probe answers only for a call that is an instance of the head [tested
 *   2026-09-28T10:35:03+10:00: test/rules.test.ts "a firing comes back in the
 *   call's own variables, a rule's own body variable as the rule writes it"
 *   and "the engine's equation matcher fires exactly one defining rule on
 *   each call a rule is for"].
 *   `matchedSites` reads a head against the call it matched, and a body
 *   against what an equation made of it, a written gap taking the run of
 *   siblings it took [tested 2026-09-28T10:35:03+10:00: test/rules.test.ts
 *   "matchedSites reads a gap as the run it took, and every other variable
 *   where it stands", 400 generated patterns].
 * Fails when: the runtime cannot register the matcher, the reader question or
 *   the step question, or a probe. The refusal names which, because a silently
 *   absent matcher would answer "nothing reduces" for every program [tested
 *   2026-09-27T09:39:47+10:00: test/analysis.test.ts "the refusal names the
 *   library rather than answering nothing reduces"]. A hole standing after a
 *   gap written in the middle of an expression, which only a program's own
 *   equation can write, is reported where its value stands in the instance,
 *   so the equation drawn beside the call has no node there and no value is
 *   routed into it.
 * Owns resources: one analysis space per engine, `&mettagrapher-analysis`,
 *   held for that engine's life [source 2026-09-27T09:39:47+10:00:
 *   src/analysis.ts `register`, which its `ready` set runs once per engine,
 *   opens `ANALYSIS_SPACE` to import the matcher and add the questions, and
 *   releases nothing], and in it one probe per equation it is asked to
 *   decide by the engine's own equation matcher, added once and kept for the
 *   engine's life, `probeTables` holding each one's index.
 * Decides: `unify-mod` rather than the host `unify` to say whether a stored
 *   equation applies to a call, with the equation's head as the pattern and the
 *   call as the data. It is not a one-way match. A variable in the call is
 *   bound where the head holds an atom, so `(f $x)` against the head `(f 1)`
 *   comes back matched as `(f 1)`, and refused where the head holds an
 *   expression, so `(f $y)` against `(f (g $a))` does not apply, where `unify`
 *   would bind it [tested 2026-09-27T00:15:12+10:00:
 *   ai-tmp/ai-analysis-probe-unifymod.mjs and ai-analysis-probe-matcher2.mjs].
 *   The matcher binds an atomic pattern with Prolog `=` and asks an expression
 *   pattern for a list [source 2026-09-27T00:15:54+10:00: tsmetta@0.0.1-alpha.2
 *   _runtime/lib/minimal_metta_lib/minimal_metta_lib.pl, `'unify-mod'` at
 *   lines 255-259 and `metta_mm_match/2` at lines 268-279].
 *   A head holding a named gap, `(:seg $x)`, which `unify-mod` reads as a
 *   two-item expression, and every defining rule, are decided by the engine's
 *   OWN equation matcher, which parses a gap written in a head and splices one
 *   written in a body [source: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/spaces/segment_matching.pl, metta_seq_head_match and
 *   metta_seq_instantiate]: each such equation `(= L R)` is added as
 *   `(= (mettagrapher-rule L) (quote (mettagrapher-step i L R)))` under
 *   `(-> Atom Atom)`, which passes the call as written, and answers as the step
 *   question does. `let` and `unify` evaluate their operands, and `unify`
 *   over quoted operands binds the call's own variables and ran one ask past its native
 *   stack [measured 2026-09-28T02:32:00+10:00: 2 GB stack limit,
 *   ai-tmp/wt-binding/ai-tmp/ai-rules/ai-unify-door.mjs].
 */

import {
  Expression,
  Grounded,
  ResourceLimitError,
  Sym,
  Var,
  alphaEqual,
  alphaKey,
  exprOf,
  mapTerm,
  substitute,
  sym,
  termVars,
  type Atom,
  type MeTTa,
} from "tsmetta";
import { text } from "./engine.js";
import { ANALYSIS_METTA, ANALYSIS_PL, RULES_METTA } from "./sources.js";

/** The space the matcher and the question are loaded into. */
export const ANALYSIS_SPACE = "&mettagrapher-analysis";

const MATCHER_LIBRARY = "minimal_metta_lib";
const MATCHER = "unify-mod";
const SURFACE_LIBRARY = "lib_reflect";
const STEP = "mettagrapher-step";
const ASK = "mettagrapher-fired";
const PROBE = "mettagrapher-rule";
const ORIGIN = "origin-of";
const GENERATED_ORIGIN = "specialization";
const TOKENS = "mettagrapher_reader_tokens";

/** The matcher could not be registered, so nothing may be said about a step. */
export class MatcherUnavailable extends Error {
  override readonly name = "MatcherUnavailable";
}

/**
 * One variable occurrence, what stands there in the filled term, and where
 * that is: for a gap, the list of the run it took, where the run starts, and
 * how many siblings it holds, none included. `at` is where the variable is
 * written in the pattern, present only where that is not `path`, which is
 * after a gap written in the middle of an expression.
 */
export type Site = readonly [
  variable: Var,
  value: Atom,
  path: readonly number[],
  run?: number | undefined,
  at?: readonly number[],
];

/**
 * Every variable occurrence in `pattern`, and what stands there in `filled`.
 *
 * A pattern nests: `(len (cons $h $t))` against `(len (cons 7 ()))` reports
 * `$h` at [1,1] and `$t` at [1,2], and a walk that only looked at the head's
 * own arguments would report neither. One routine reads both halves of a
 * rewrite: run over head and matched head it says where each value CAME FROM,
 * and over body and contractum where each value WENT.
 *
 * Positions are reported in document order, and a variable written twice is
 * reported at each of its places, because a value that lands in two holes
 * travels to two holes.
 *
 * A variable the filling left in place, the same variable at the same place,
 * is no site: nothing was bound there. `matchedSites` has no such case, since
 * a pattern and what it matched share no variable however they are spelled.
 */
export function sites(pattern: Atom, filled: Atom): Site[] {
  return alignedSites(pattern, filled, false);
}

/**
 * The variable a written gap child binds: null for the anonymous gap `...`,
 * and undefined for a child that is not a gap. Only a child is a gap, never the
 * term it is a child of [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/spaces/segment_matching.pl, metta_seq_surface_gap, and "The
 * ROOT of a side is never a gap"].
 */
function gapOf(child: Atom): Var | null | undefined {
  if (child instanceof Sym) return child.name === "..." ? null : undefined;
  if (child instanceof Expression && child.items.length === 2) {
    const [marker, named] = child.items as readonly [Atom, Atom];
    if (marker instanceof Sym && marker.name === ":seg" && named instanceof Var) return named;
  }
  return undefined;
}

/**
 * Every variable occurrence in `pattern`, what stands there in `filled`, and
 * where it stands in `filled`, when `filled` is the pattern as TSMeTTa matches
 * or instantiates it: a head against the call it matched, an equation's body
 * against the term the equation made of it.
 *
 * There a written gap takes a RUN of siblings, spliced into the expression
 * around it [source: segment_matching.pl, metta_seq_head_match and
 * metta_seq_instantiate], so an expression holding one gap aligns its other
 * children from both ends and the gap takes what lies between: `($h (:seg
 * $t))` against `(1 2 3)` reports `$h` at [0] and `$t` as `(2 3)`, the list
 * of its run, at [1] with a run of 2. A run of none reports `()` and 0 at
 * the place it would start. An expression holding two gaps or more is not
 * descended into, since the two shapes alone do not say where one run ends,
 * and neither is one whose shapes disagree. A binder's body is not such an
 * instance: TSMeTTa fills a `let` or `case` body's `(:seg $t)` with `(:seg (2
 * 3))` in place [measured 2026-09-28T02:27:26+10:00:
 * ai-tmp/wt-binding/ai-tmp/ai-rules/ai-gap-bodies.mjs], which `sites` reads.
 * After a gap a child stands at a different place in each term: `(f (:seg $a)
 * $b)` against `(f 1 2 3)` reports `$b`'s 3 at [3] and at [2] where `$b` is
 * written. A variable of the pattern spelled like one of the filled term is
 * still a site: the rule's `$x` and the call's own `$x` are two variables.
 * Time: O(n) over the pattern's n nodes.
 */
export function matchedSites(pattern: Atom, filled: Atom): Site[] {
  return alignedSites(pattern, filled, true);
}

/**
 * The variable a written `(cons X $t)` takes the rest of a list in, where the
 * term filling it reads it so: TSMeTTa compiles a written cons head to the
 * list cell `[X|$t]` [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/specializer.pl, "a written `(cons $x $xs)` head is
 * represented as the Prolog list cell `[$x|$xs]`"], which matches any
 * expression of one item or more, X its first and `$t` the run of the rest,
 * so its `cons` is written and stands nowhere in what it matched. A filled
 * term still reading `(cons a b)` is the construction not yet evaluated, a
 * body not yet reduced, and is read place for place; a tail that is not a
 * variable is refused, as two gaps in one expression are.
 */
function consTail(pattern: Expression, filled: Expression): Var | undefined {
  const [head, , tail] = pattern.items;
  if (pattern.items.length !== 3 || !(head instanceof Sym) || head.name !== "cons" || !(tail instanceof Var)) return undefined;
  const first = filled.items[0];
  const kept = filled.items.length === 3 && first instanceof Sym && first.name === "cons";
  return kept || filled.items.length === 0 ? undefined : tail;
}

/**
 * `sites` and `matchedSites` as one walk, `splicing` saying whether a written
 * gap takes the run of siblings it matched (an instance, `matchedSites`) or
 * stands in place (a binder's body, `sites`), which also decides whether a
 * variable the filling left in place is a site. A cons cell takes the rest of
 * its list as a run either way (`consTail`).
 * Time: O(n) over the pattern's n nodes.
 */
function alignedSites(pattern: Atom, filled: Atom, splicing: boolean): Site[] {
  const found: Site[] = [];
  // Each entry aligns two terms, at their place in the filled term and in the
  // pattern, or with a run is a gap's own site, emitted when its turn comes so
  // that sites stay in document order.
  const stack: (readonly [Atom, Atom, readonly number[], readonly number[], number?])[] = [[pattern, filled, [], []]];
  while (stack.length > 0) {
    const [left, right, path, at, run] = stack.pop() as readonly [Atom, Atom, readonly number[], readonly number[], number?];
    if (left instanceof Var) {
      if (!splicing && right instanceof Var && right.name === left.name) continue;
      const moved = at.length !== path.length || at.some((step, depth) => step !== path[depth]);
      found.push(moved ? [left, right, path, run, at] : run === undefined ? [left, right, path] : [left, right, path, run]);
      continue;
    }
    // Shapes that stopped agreeing are not descended into. The two terms are
    // the same term before and after a substitution, so they agree by
    // construction; refusing rather than guessing is what keeps a position a
    // fact when they do not.
    if (!(left instanceof Expression) || !(right instanceof Expression)) continue;
    const tail = consTail(left, right);
    if (tail !== undefined) {
      // The tail pushed first, so the head's sites come before it.
      stack.push([tail, exprOf(right.items.slice(1)), [...path, 1], [...at, 2], right.items.length - 1]);
      stack.push([left.items[1] as Atom, right.items[0] as Atom, [...path, 0], [...at, 1]]);
      continue;
    }
    const gaps = splicing ? left.items.flatMap((child, index) => (gapOf(child) === undefined ? [] : [index])) : [];
    if (gaps.length > 1) continue;
    const gap = gaps[0] ?? -1;
    const taken = right.items.length - left.items.length + (gap < 0 ? 0 : 1);
    if (gap < 0 ? taken !== 0 : taken < 0) continue;
    for (let index = left.items.length - 1; index >= 0; index -= 1) {
      const child = left.items[index] as Atom;
      if (index === gap) {
        const named = gapOf(child);
        if (named) stack.push([named, exprOf(right.items.slice(gap, gap + taken)), [...path, gap], [...at, gap], taken]);
        continue;
      }
      const standing = gap < 0 || index < gap ? index : index + taken - 1;
      stack.push([child, right.items[standing] as Atom, [...path, standing], [...at, index]]);
    }
  }
  return found;
}

/**
 * One equation applied to one call, as the engine matched it.
 *
 * `lhs`/`rhs` are the equation AS STORED, so they still carry the variables.
 * `matched`/`contractum` are the same two terms after the engine bound them.
 * Holding both is what makes a position a fact: the variable at a path in
 * `lhs` took whatever stands at that same path in `matched`, and no search for
 * a node carrying the same text is involved.
 */
export interface Rewrite {
  /**
   * Which candidate this was, so a caller pairs it with the equation it handed
   * in rather than with the one at the same place in some other list.
   */
  readonly index: number;
  readonly lhs: Atom;
  readonly rhs: Atom;
  readonly matched: Atom;
  readonly contractum: Atom;
}

/** Every variable of the head, its value, and where that value SAT. */
export function bindingsOf(rewrite: Rewrite): Site[] {
  return matchedSites(rewrite.lhs, rewrite.matched);
}

/**
 * Every variable of the body, its value, and where that value GOES.
 *
 * The body is where a value keeps travelling: `(= (f1 $a $b) (f2 $a ...))`
 * leaves `$a`'s value standing inside the next call before that call is matched
 * at all, so the step after binds it from a position this step chose. That is
 * what makes two steps one propagation rather than two appearances of the same
 * text.
 */
export function carriedOf(rewrite: Rewrite): Site[] {
  return matchedSites(rewrite.rhs, rewrite.contractum);
}

/**
 * Every answer to one term, synchronously, and what the engine did to produce
 * each.
 *
 * `evalStatus` is the door that takes an ATOM, answers all of them, and is not
 * async, which is what this layer needs: `eval` and `ask` are streaming doors
 * and iterating one synchronously walks the yield protocol rather than the
 * answers.
 *
 * The status is the engine SAYING what happened. `value` is an answer, `empty`
 * is a candidate the matcher declined, and `not-reducible` is the term handed
 * back unreduced, so the last two are told apart by the engine rather than by
 * the shape of what came back.
 */
function statuses(engine: MeTTa, term: Atom, space: string) {
  return engine.evalStatus(term, engine.space(space));
}

/** Just the answers, dropping a declined candidate and an unreduced term. */
function answers(engine: MeTTa, term: Atom, space: string): Atom[] {
  return statuses(engine, term, space)
    .filter((row) => row.status === "value")
    .map((row) => row.answer);
}

/** The engines whose analysis space is already standing. */
const ready = new WeakSet<MeTTa>();

/**
 * The analysis space for one engine, with the matcher and both questions in it.
 *
 * Three registrations, each from text rather than from a file: `unify-mod` from
 * TSMeTTa's own `minimal_metta_lib`; `analysis.pl`'s reader question through
 * `MeTTa.registerProlog({ source })`, the door TSMeTTa takes in Node and in a
 * browser alike [tested 2026-09-27T00:10:45+10:00:
 * ai-tmp/ai-analysis-chromium-worker.mjs, in Chromium, in the workspace's own
 * worker and in a module Web Worker]; and `analysis.metta`'s step question,
 * added as atoms. The text is what `tools/bundle-sources.mjs` wrote from those
 * two files at build time.
 */
export function register(engine: MeTTa): void {
  if (ready.has(engine)) return;
  const install = (what: string, action: () => void): void => {
    try {
      action();
    } catch (error) {
      throw new MatcherUnavailable(
        `MeTTaGrapher registers ${what}, and this runtime could not: ` +
          `${(error as Error).name}: ${(error as Error).message}`,
      );
    }
  };
  // Named rather than `&self`. Opening a space does not make it the ambient
  // one, so `(import! &self ...)` here imported into WHATEVER space was
  // ambient: the library's atoms landed in the program being drawn and
  // appeared on the canvas beside its own forms.
  // The package manifest owns its backing path and the Atom declaration.
  // [source: tsmetta@0.0.1-alpha.1 _runtime/lib/minimal_metta_lib/pkg.metta]
  install(`${MATCHER} from TSMeTTa's ${MATCHER_LIBRARY}`, () => {
    answers(engine, engine.parse(`(import! ${ANALYSIS_SPACE} (library ${MATCHER_LIBRARY}))`), ANALYSIS_SPACE);
  });
  install(`analysis.pl's ${TOKENS}`, () => {
    engine.registerProlog({ source: ANALYSIS_PL }, [TOKENS]);
  });
  // Added rather than run: `analysis.metta` carries no `&self`, so there is
  // no equation whose home has to be the space it fires in.
  install("analysis.metta's step question", () => {
    engine.space(ANALYSIS_SPACE).add(...engine.forms(ANALYSIS_METTA).map((form) => form.atom));
  });
  // The probe head passes its one argument as written, the call it is asked
  // about; the defining rules are the first probes, in the order rules.metta
  // writes them.
  install("rules.metta's defining rules", () => {
    engine.space(ANALYSIS_SPACE).add(engine.parse(`(: ${PROBE} (-> Atom Atom))`));
    const table: ProbeTable = { equations: [], index: new Map() };
    probeTables.set(engine, table);
    addProbes(engine, table, definingRules(engine));
  });
  ready.add(engine);
}

/** The equations the engine's own equation matcher is asked about, by the index each one's probe answers with. */
interface ProbeTable {
  readonly equations: (readonly [lhs: Atom, rhs: Atom])[];
  readonly index: Map<string, number>;
}

const probeTables = new WeakMap<MeTTa, ProbeTable>();
const rulesOf = new WeakMap<MeTTa, readonly (readonly [Atom, Atom])[]>();

/** The two sides of an equation, or null for any other atom. */
function sidesOf(atom: Atom): readonly [Atom, Atom] | null {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return null;
  const [head, lhs, rhs] = atom.items as readonly [Atom, Atom, Atom];
  return head instanceof Sym && head.name === "=" ? [lhs, rhs] : null;
}

/**
 * Every defining rule of `rules.metta`, as it is written, in the order it
 * writes them: the MeTTa definition of each native form that has one.
 */
export function definingRules(engine: MeTTa): readonly (readonly [Atom, Atom])[] {
  let found = rulesOf.get(engine);
  if (found === undefined) {
    found = engine.forms(RULES_METTA).flatMap((form) => {
      const sides = sidesOf(form.atom);
      return sides === null ? [] : [sides];
    });
    rulesOf.set(engine, found);
  }
  return found;
}

/** Whether an equation's head holds a named gap anywhere, which `unify-mod` cannot read. */
export function holdsNamedGap(lhs: Atom): boolean {
  const pending: Atom[] = [lhs];
  while (pending.length > 0) {
    const current = pending.pop() as Atom;
    if (!(current instanceof Expression)) continue;
    for (const child of current.items) {
      if (gapOf(child) instanceof Var) return true;
      pending.push(child);
    }
  }
  return false;
}

/** The key an equation's probe is found by, whatever its variables are called. */
function probeKey(lhs: Atom, rhs: Atom): string {
  return alphaKey(exprOf([sym("="), lhs, rhs]));
}

/**
 * Add a probe for each equation that has none. A probe is written from the
 * equation, never beside it: its head is the equation's head under
 * `mettagrapher-rule`, and its body quotes the step question's answer, the
 * head and body as the engine instantiates them, a written gap in either
 * spliced to the run it took.
 */
function addProbes(engine: MeTTa, table: ProbeTable, equations: readonly (readonly [Atom, Atom])[]): void {
  const fresh: (readonly [string, Atom, Atom])[] = [];
  for (const [lhs, rhs] of equations) {
    const key = probeKey(lhs, rhs);
    if (!table.index.has(key) && !fresh.some(([seen]) => seen === key)) fresh.push([key, lhs, rhs]);
  }
  if (fresh.length === 0) return;
  const first = table.equations.length;
  engine.space(ANALYSIS_SPACE).add(
    ...fresh.map(([, lhs, rhs], offset) =>
      exprOf([
        sym("="),
        exprOf([sym(PROBE), lhs]),
        exprOf([sym("quote"), exprOf([sym(STEP), engine.parse(String(first + offset)), lhs, rhs])]),
      ]),
    ),
  );
  for (const [key, lhs, rhs] of fresh) {
    table.index.set(key, table.equations.length);
    table.equations.push([lhs, rhs]);
  }
}

/**
 * Give each of these equations a probe the engine's own equation matcher
 * answers, once per engine. The probe table records which equations are
 * already installed in the analysis space.
 */
export function probeEquations(engine: MeTTa, equations: readonly (readonly [Atom, Atom])[]): void {
  register(engine);
  const table = probeTables.get(engine) as ProbeTable;
  try {
    addProbes(engine, table, equations);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    throw new MatcherUnavailable(
      `MeTTaGrapher gives an equation with a gap in its head a probe in ${ANALYSIS_SPACE}, ` +
        `and this runtime could not add one: ${(error as Error).name}: ${(error as Error).message}`,
    );
  }
}

/**
 * The rewrite in the call's own variables, where its matched head is the call
 * up to their spelling: the engine answers in variables of its own naming, so
 * `(map-atom (1 2) $y (+ $y 1))` came back `(map-atom (1 2) $_3 (+ $_3 1))`
 * [measured 2026-09-28T01:52:21+10:00:
 * ai-tmp/wt-binding/ai-tmp/ai-rules/ai-seg-match.mjs], and a body built from
 * it would be drawn with its variables renamed. Each engine variable is the
 * call's variable at the same place, which alpha-equality makes one name
 * each way. A variable the body holds and the head does not comes back as a
 * fresh one of the engine's, and takes the name the equation writes it with
 * where the call holds no variable of that name, so foldl-atom's `(let $next
 * ($f $acc $head) ...)` is drawn with its `$next`.
 */
function inCallVariables(rewrite: Rewrite, call: Atom): Rewrite {
  if (!alphaEqual(rewrite.matched, call)) return rewrite;
  const names: Record<string, Atom> = Object.create(null) as Record<string, Atom>;
  for (const [variable, standing] of sites(rewrite.matched, call)) names[variable.name] = standing;
  const head = new Set(termVars(rewrite.lhs).map((one) => one.name));
  const taken = new Set(termVars(call).map((one) => one.name));
  for (const [variable, standing] of matchedSites(rewrite.rhs, rewrite.contractum)) {
    if (head.has(variable.name) || taken.has(variable.name) || !(standing instanceof Var)) continue;
    if (Object.hasOwn(names, standing.name)) continue;
    names[standing.name] = variable;
    taken.add(variable.name);
  }
  return { ...rewrite, matched: call, contractum: substitute(rewrite.contractum, names) };
}

/**
 * Which of these equations the engine's own equation matcher fires on this
 * call, each through its probe, as `rewrites` answers for `unify-mod`.
 *
 * An equation with no probe is not asked, so it fires nothing here, and a
 * probe of an equation outside the candidates, one another program's space
 * holds, answers for nothing. A firing counts only where the call is an
 * instance of the head, its matched head the call up to the spelling of
 * variables: a probe unifies its head with the call, and a head holding `()`
 * where the call holds a variable would otherwise bind the call.
 */
export function probedRewrites(
  engine: MeTTa,
  call: Atom,
  equations: readonly (readonly [Atom, Atom])[],
): Rewrite[] {
  if (equations.length === 0) return [];
  register(engine);
  const table = probeTables.get(engine) as ProbeTable;
  const candidates = new Map<number, number>();
  equations.forEach(([lhs, rhs], candidate) => {
    const at = table.index.get(probeKey(lhs, rhs));
    if (at !== undefined && !candidates.has(at)) candidates.set(at, candidate);
  });
  if (candidates.size === 0) return [];
  let rows;
  try {
    rows = statuses(engine, exprOf([sym(PROBE), call]), ANALYSIS_SPACE);
  } catch (error) {
    if (error instanceof ResourceLimitError) throw error;
    throw new MatcherUnavailable(
      `MeTTaGrapher asked the engine's equation matcher which equations apply to ${text(call)} ` +
        `and the engine refused: ${(error as Error).name}: ${(error as Error).message}`,
    );
  }
  const found: Rewrite[] = [];
  for (const row of rows) {
    if (row.status !== "value") continue;
    const answer =
      row.answer instanceof Expression && row.answer.items.length === 2 && text(row.answer.items[0] as Atom) === "quote"
        ? (row.answer.items[1] as Atom)
        : row.answer;
    const rewrite = read(answer, call, table.equations);
    if (rewrite === null) {
      throw new MatcherUnavailable(
        `${PROBE} answered ${row.text} in ${ANALYSIS_SPACE}, which is not a ${STEP} record, ` +
          `when asked about ${text(call)}.`,
      );
    }
    const candidate = candidates.get(rewrite.index);
    if (candidate === undefined || !alphaEqual(rewrite.matched, call)) continue;
    found.push({ ...inCallVariables(rewrite, call), index: candidate });
  }
  return found;
}

/**
 * What the engine calls every head it knows, in the drawing's own words.
 *
 * A head the TRANSLATOR gives meaning to is a control form; a registered
 * function is an operation. That is the engine's own division, read from
 * `lib_reflect` rather than kept as a list here, and it is coarser than the
 * drawing's taxonomy on purpose: `collapse` is drawn as the join it is and
 * `hyperpose` as the parallel it is, both of which the engine calls only a
 * special form, so `color`'s own sets are consulted first and this answers for
 * what they do not name.
 */
export function engineHeads(engine: MeTTa): Map<string, string> {
  register(engine);
  const names = (query: string): string[] => {
    const first = answers(engine, engine.parse(query), ANALYSIS_SPACE)[0];
    return first instanceof Expression ? first.items.map((item) => text(item)) : [];
  };
  try {
    answers(
      engine,
      engine.parse(`(import! ${ANALYSIS_SPACE} (library ${SURFACE_LIBRARY}))`),
      ANALYSIS_SPACE,
    );
    const heads = new Map<string, string>();
    for (const name of names("(collapse (builtins))")) heads.set(name, "operator");
    for (const name of names("(collapse (special-forms))")) heads.set(name, "control");
    return heads;
  } catch (error) {
    throw new MatcherUnavailable(
      `MeTTaGrapher reads the engine's own head surface from ` +
        `${SURFACE_LIBRARY}, and this runtime could not answer it: ` +
        `${(error as Error).name}: ${(error as Error).message}`,
    );
  }
}

/**
 * Whether the engine ships a reader class, or something registered it since:
 * a program with `register-token!`, or a host through `tsmetta/tokens`.
 */
export type ReaderOrigin = "shipped" | "custom";

/**
 * One class the engine's reader turns a token into an atom by.
 *
 * `pattern` is the full-token regular expression as the engine holds it, in
 * its own PCRE syntax. `constructor` is the symbol the engine answers for what
 * the class builds: `number` or `string` for a shipped class; for a program's
 * class, the symbol it gave `register-token!`, which builds the expression
 * `(constructor "token")`; for a host's, the key `tsmetta/tokens` keeps the
 * host's function under, `token:` and the pattern
 * [tested 2026-09-26T23:55:15+10:00: ai-tmp/ai-analysis-probe-class-kinds.mjs].
 */
export type ReaderClass = readonly [pattern: string, constructor: Sym, origin: ReaderOrigin];

/**
 * Every class the engine's reader resolves a token by, in the order it tries
 * them: the custom classes newest first, then the shipped ones. The reader
 * takes the FIRST class whose pattern matches the whole token, so the order is
 * part of the answer: a program's class shadows a shipped one wherever both
 * match [tested 2026-09-27T00:06:57+10:00: test/analysis.test.ts "the
 * engine's reader classes come back in the order the reader tries them"].
 *
 * A pattern arrives as a symbol for a shipped class and as the string a
 * program or host registered for a custom one; both are read as the text they
 * hold, never as their printed form, whose escapes would double a backslash.
 */
export function readerTokens(engine: MeTTa): ReaderClass[] {
  register(engine);
  let listed: Atom | undefined;
  try {
    listed = answers(engine, engine.parse(`(${TOKENS})`), ANALYSIS_SPACE)[0];
  } catch (error) {
    throw new MatcherUnavailable(
      `MeTTaGrapher reads what a literal looks like from the engine's own ` +
        `reader classes, and this runtime could not answer it: ` +
        `${(error as Error).name}: ${(error as Error).message}`,
    );
  }
  if (!(listed instanceof Expression)) {
    throw new MatcherUnavailable(
      `${TOKENS} answered ${listed === undefined ? "nothing" : text(listed)}, ` +
        `which is not a list of reader classes`,
    );
  }
  return listed.items.map((row) => readerClass(row));
}

/** One row of the reader question's answer, or a refusal naming it. */
function readerClass(row: Atom): ReaderClass {
  if (row instanceof Expression && row.items.length === 3) {
    const [pattern, constructor, origin] = row.items as readonly [Atom, Atom, Atom];
    const held =
      pattern instanceof Sym
        ? pattern.name
        : pattern instanceof Grounded && typeof pattern.value === "string"
          ? pattern.value
          : null;
    const from = origin instanceof Sym ? origin.name : null;
    if (held !== null && constructor instanceof Sym && (from === "shipped" || from === "custom")) {
      return [held, constructor, from];
    }
  }
  throw new MatcherUnavailable(
    `${TOKENS} answered ${text(row)}, which is not (pattern constructor origin)`,
  );
}

/**
 * Which of these names the ENGINE defined, rather than the program.
 *
 * Evaluating a higher-order call makes the specializer compile a dedicated
 * equation for it and store it under a generated name. It is real content -- it
 * saves and it digests -- and it is not something the program says.
 *
 * `lib_reflect` answers it: `(origin-of <name>)` is `(specialization
 * <function>)` for one the engine wrote and `(equation <module>)` for one the
 * program wrote.
 */
export function generated(engine: MeTTa, names: Iterable<string>): Set<string> {
  const made = new Set<string>();
  try {
    register(engine);
  } catch {
    return made;
  }
  for (const name of names) {
    let found: Atom[];
    try {
      found = answers(engine, engine.parse(`(${ORIGIN} ${name})`), ANALYSIS_SPACE);
    } catch {
      continue;
    }
    const wrote = found.some(
      (answer) =>
        answer instanceof Expression &&
        answer.items.length > 0 &&
        text(answer.items[0] as Atom) === GENERATED_ORIGIN,
    );
    if (wrote) made.add(name);
  }
  return made;
}

/** One term's atoms, itself first, in child order. */
function walk(atom: Atom): Atom[] {
  const collected = [atom];
  for (let index = 0; index < collected.length; index += 1) {
    const held = collected[index] as Atom;
    if (held instanceof Expression) collected.push(...held.items);
  }
  return collected;
}

/** The `&self` handle the question carried, if it carried one. */
function homeOf(...atoms: readonly Atom[]): Atom | null {
  for (const atom of atoms) {
    for (const held of walk(atom)) {
      if (held.kind === "space" && text(held) === "&self") return held;
    }
  }
  return null;
}

/**
 * The answer with `&self` put back where the question asked it.
 *
 * `&self` is a SPACE HANDLE whose name is the space it is rendered in, not a
 * symbol, so an answer built in the analysis space carries
 * `&mettagrapher-analysis` where the equation carries `&self`, and
 * `(= (children-of $p) (match &self (parent $p $c) $c))` would come back
 * addressing MeTTaGrapher's own space: the picture would say so, and the walk
 * would go on to ask that space a question only the program's space can
 * answer. Put back, the handle is `&self` again
 * [tested 2026-09-26T22:50:45+10:00: test/analysis.test.ts "a space handle
 *   comes back as the one the question carried"].
 *
 * The handle put back is the one the question CARRIED rather than one
 * constructed here, so what the answer says is what the program wrote. A
 * question with no `&self` in it cannot come back with one, because the matcher
 * only ever copies from its inputs.
 *
 * TSMeTTa's `mapTerm` rebuilds the answer leaf by leaf without recursing,
 * because an answer is as deep as the term it is about; it agrees with the
 * grapher's own rebuild on 5,000 generated terms holding both handles
 * [measured 2026-09-27T09:38:03+10:00: ai-tmp/ai-probe-renamers.mjs, against
 * the rebuild's last build, 95f6354].
 */
function atHome(atom: Atom, home: Atom | null): Atom {
  if (home === null) return atom;
  return mapTerm(atom, (leaf) => (leaf.kind === "space" && text(leaf) === ANALYSIS_SPACE ? home : leaf));
}

/** One answer, checked against the candidates that were asked about. */
function read(
  answer: Atom,
  call: Atom,
  equations: readonly (readonly [Atom, Atom])[],
): Rewrite | null {
  if (!(answer instanceof Expression) || answer.items.length !== 4) return null;
  if (text(answer.items[0] as Atom) !== STEP) return null;
  const index = Number(text(answer.items[1] as Atom));
  if (!Number.isInteger(index) || index < 0 || index >= equations.length) return null;
  const [lhs, rhs] = equations[index] as readonly [Atom, Atom];
  // The CALL as well as the equation: `(remove-all-atoms &self)` carries the
  // handle in its argument, and the equation that takes it has a variable
  // there, so harvesting from the equation alone found nothing to put back.
  const home = homeOf(call, lhs, rhs);
  return {
    index,
    lhs,
    rhs,
    matched: atHome(answer.items[2] as Atom, home),
    contractum: atHome(answer.items[3] as Atom, home),
  };
}

/**
 * Which of these equations the engine's matcher applies to this call.
 *
 * One engine call for the whole candidate set. The alternatives are superposed
 * rather than asked one at a time because a host-driven crossing costs about
 * five times an engine-driven one, and a step with five candidates would
 * otherwise pay five re-entries.
 *
 * Each arm carries its own index, so the answer names the candidate it came
 * from and the caller pairs it with the equation it holds. Nothing is matched
 * by text and nothing is matched by position in the answer list, because the
 * engine answers only the arms that fired.
 */
export function rewrites(
  engine: MeTTa,
  call: Atom,
  equations: readonly (readonly [Atom, Atom])[],
): Rewrite[] {
  if (equations.length === 0) return [];
  register(engine);
  const arms = equations.map(([lhs, rhs], index) =>
    exprOf([engine.parse(ASK), engine.parse(String(index)), call, lhs, rhs]),
  );
  const query = exprOf([engine.parse("superpose"), exprOf(arms)]);
  let rows;
  try {
    rows = statuses(engine, query, ANALYSIS_SPACE);
  } catch (error) {
    // A bound the caller set, not a matcher that is missing: the walk asking
    // this records a resource limit as detail it could not draw, and wrapping
    // it refused the whole call instead ((fact 3) under 1,600 inferences).
    if (error instanceof ResourceLimitError) throw error;
    throw new MatcherUnavailable(
      `MeTTaGrapher asked ${MATCHER} which equations apply to ${text(call)} ` +
        `and the engine refused: ${(error as Error).name}: ${(error as Error).message}`,
    );
  }
  // The matcher did not run. `unify-mod` answers a step record or nothing, and
  // the term coming back unreduced is what happens when the declaration
  // carrying its Atom mask is not in the analysis space. Reporting "nothing
  // reduces" there would draw every program as a single jump to its answer,
  // which is the failure this whole channel exists to prevent.
  const stuck = rows.find((row) => row.status === "not-reducible");
  if (stuck !== undefined) {
    throw new MatcherUnavailable(
      `${MATCHER} did not reduce in ${ANALYSIS_SPACE}: asked about ` +
        `${text(call)} and the engine handed back ${stuck.text}. The matcher is ` +
        `registered by analysis.register, which must run before any rolled-back ` +
        `transaction, because a rollback is engine-wide and takes the ` +
        `declaration with it.`,
    );
  }
  const found: Rewrite[] = [];
  for (const row of rows) {
    if (row.status !== "value") continue;
    const rewrite = read(row.answer, call, equations);
    // A `value` row that is not a step record is the matcher answering
    // something this does not understand, which is the same failure.
    if (rewrite === null) {
      throw new MatcherUnavailable(
        `${MATCHER} answered ${row.text} in ${ANALYSIS_SPACE}, which is not a ` +
          `${STEP} record, when asked about ${text(call)}.`,
      );
    }
    found.push(inCallVariables(rewrite, call));
  }
  return found;
}
