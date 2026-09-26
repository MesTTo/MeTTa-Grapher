/**
 * Purpose: ask the ENGINE about the language it is running -- what one rewrite
 *   of a term does, what it knows each head as, and what its reader calls a
 *   literal -- and read every position the animation draws off its own answers.
 * Assumes: the runtime can register `unify-mod` from the `minimal_metta_lib`
 *   TSMeTTa ships, minimal MeTTa's own matcher, which takes all four
 *   arguments unevaluated. The questions themselves are
 *   `analysis.metta` and `analysis.pl`, which `./sources.js` bundles as text;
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
 * Fails when: the runtime cannot register the matcher, the reader question or
 *   the step question. The refusal names which, because a silently absent
 *   matcher would answer "nothing reduces" for every program [tested
 *   2026-09-27T09:39:47+10:00: test/analysis.test.ts "the refusal names the
 *   library rather than answering nothing reduces"].
 * Owns resources: one analysis space per engine, `&pettagrapher-analysis`,
 *   held for that engine's life [source 2026-09-27T09:39:47+10:00:
 *   src/analysis.ts `register`, which its `ready` set runs once per engine,
 *   opens `ANALYSIS_SPACE` to import the matcher and add the questions, and
 *   releases nothing].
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
 */

import { Expression, Grounded, ResourceLimitError, Sym, Var, exprOf, mapTerm, type Atom, type MeTTa } from "tsmetta";
import { text } from "./engine.js";
import { ANALYSIS_METTA, ANALYSIS_PL } from "./sources.js";

/** The space the matcher and the question are loaded into. */
export const ANALYSIS_SPACE = "&pettagrapher-analysis";

const MATCHER_LIBRARY = "minimal_metta_lib";
const MATCHER = "unify-mod";
const SURFACE_LIBRARY = "lib_reflect";
const STEP = "pettagrapher-step";
const ASK = "pettagrapher-fired";
const ORIGIN = "origin-of";
const GENERATED_ORIGIN = "specialization";
const TOKENS = "pettagrapher_reader_tokens";

/** The matcher could not be registered, so nothing may be said about a step. */
export class MatcherUnavailable extends Error {
  override readonly name = "MatcherUnavailable";
}

/** One variable occurrence, what stands there, and where that is. */
export type Site = readonly [Var, Atom, readonly number[]];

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
 */
export function sites(pattern: Atom, filled: Atom): Site[] {
  const found: Site[] = [];
  const stack: [Atom, Atom, readonly number[]][] = [[pattern, filled, []]];
  while (stack.length > 0) {
    const [left, right, path] = stack.pop() as [Atom, Atom, readonly number[]];
    if (left instanceof Var) {
      found.push([left, right, path]);
      continue;
    }
    // Shapes that stopped agreeing are not descended into. The two terms are
    // the same term before and after a substitution, so they agree by
    // construction; refusing rather than guessing is what keeps a position a
    // fact when they do not.
    if (
      left instanceof Expression &&
      right instanceof Expression &&
      left.items.length === right.items.length
    ) {
      for (let index = left.items.length - 1; index >= 0; index -= 1) {
        stack.push([
          left.items[index] as Atom,
          right.items[index] as Atom,
          [...path, index],
        ]);
      }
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
  return sites(rewrite.lhs, rewrite.matched);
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
  return sites(rewrite.rhs, rewrite.contractum);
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
        `pettagrapher registers ${what}, and this runtime could not: ` +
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
  ready.add(engine);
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
      `pettagrapher reads the engine's own head surface from ` +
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
      `pettagrapher reads what a literal looks like from the engine's own ` +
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
 * `&pettagrapher-analysis` where the equation carries `&self`, and
 * `(= (children-of $p) (match &self (parent $p $c) $c))` would come back
 * addressing pettagrapher's own space: the picture would say so, and the walk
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
      `pettagrapher asked ${MATCHER} which equations apply to ${text(call)} ` +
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
    found.push(rewrite);
  }
  return found;
}
