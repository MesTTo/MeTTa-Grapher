/**
 * Purpose: ask the ENGINE about the language it is running -- what one rewrite
 *   of a term does, and what it knows each head as -- and read every position
 *   the animation draws off its own answers.
 * Assumes: the runtime can register `unify-mod` from PeTTa's
 *   `minimal_metta_lib`, which is minimal MeTTa's own one-way matcher and takes
 *   all four arguments unevaluated. The question itself is `analysis.metta`,
 *   beside this file; what is here is the loading of it, one call to it per
 *   candidate, and the reading of its answers.
 * Guarantees: the matching decision is the engine's, not the host's; an
 *   equation whose head the engine declines produces no rewrite; the term and
 *   the equation come back with their structure intact; and the space holding
 *   the program is neither read for the match nor written to, because the
 *   equations are handed in as literals.
 * Fails when: the runtime cannot register the matcher. The refusal names the
 *   library, because a silently absent matcher would answer "nothing reduces"
 *   for every program.
 * Owns resources: one analysis space per engine, `&pettagrapher-analysis`,
 *   held for that engine's life.
 * Decides: `unify-mod` rather than the host `unify`. The question a step asks
 *   is "does this stored equation apply to this call", which is ONE-WAY
 *   matching: an equation's head is the pattern and the call is the data.
 *   Two-way unification answers a different question and answers it wrongly
 *   here, because it will bind the CALL's variables to make a match the engine
 *   would never have fired.
 */

import { Expression, Var, exprOf, type Atom, type MeTTa } from "tsmetta";
import { text } from "./engine.js";
import { host } from "./host.js";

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
const PUSH_DIR = "pettagrapher_push_working_dir";
const POP_DIR = "pettagrapher_pop_working_dir";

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
 * The analysis space for one engine, with the matcher in it.
 *
 * Three things have to happen, and the order matters. The engine's filesystem
 * is VIRTUAL under swipl-wasm, so this package's own directory is mounted
 * before anything in it can be imported: an import of a host path does nothing
 * and reports nothing [2026-09-05]. Then `unify-mod` is registered from PeTTa's
 * own library. Then the question itself is added.
 *
 * The Prolog goes in through the MeTTa-level
 * `import_prolog_functions_from_file`, which reads it from a FILE, so a
 * platform that cannot hand the engine a file goes without it.
 */
export function register(engine: MeTTa): void {
  if (ready.has(engine)) return;
  try {
    // The one call that knows what platform this is. In Node it mounts this
    // package's directory; in a browser it writes the two sources into the
    // wasm filesystem. Either way the engine can then read them.
    const installed = host().install(engine);
    const run = (source: string): void => {
      answers(engine, engine.parse(source), ANALYSIS_SPACE);
    };
    // Named rather than `&self`. Opening a space does not make it the ambient
    // one, so `(import! &self ...)` here imported into WHATEVER space was
    // ambient: the library's atoms landed in the program being drawn and
    // appeared on the canvas beside its own forms.
    // The package manifest owns its backing path and the Atom declaration.
    // [source: tsmetta@0.0.1-alpha.1 _runtime/lib/minimal_metta_lib/pkg.metta]
    run(`(import! ${ANALYSIS_SPACE} (library ${MATCHER_LIBRARY}))`);
    // Only where a platform can hand the engine a FILE. A browser cannot, and
    // says so with a null directory; the three predicates below are then simply
    // absent, which `readerTokens` and `relativeTo` both allow for.
    if (installed.directory !== null) {
      run(
        `(import_prolog_functions_from_file ${installed.directory}analysis.pl ` +
          `(${TOKENS} ${PUSH_DIR} ${POP_DIR}))`,
      );
    }
    // Added rather than run: `analysis.metta` carries no `&self`, so there is
    // no equation whose home has to be the space it fires in.
    engine
      .space(ANALYSIS_SPACE)
      .add(...engine.forms(installed.question).map((form) => form.atom));
  } catch (error) {
    throw new MatcherUnavailable(
      `pettagrapher reads a rewrite with ${MATCHER} from PeTTa's ` +
        `${MATCHER_LIBRARY}, and this runtime could not register it: ` +
        `${(error as Error).name}: ${(error as Error).message}`,
    );
  }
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
 * What the engine's READER calls a literal, as (pattern, constructor).
 *
 * A token class is a full-token regular expression, and the shipped number and
 * string rows are declared in the same registry a program writes to with
 * `register-token!`, so asking answers for both, and a literal is drawn as the
 * reader reads it: `1.0e-9` is a number and `42.` a symbol
 * [tested 2026-09-26T22:50:45+10:00: test/analysis.test.ts "every class the
 *   engine gives is one this host can match with"].
 */
export function readerTokens(engine: MeTTa): [string, string][] {
  register(engine);
  // Absent rather than broken where the platform could not install the Prolog.
  // A literal then reads as whatever the drawing's own fallback makes of it,
  // which is what it read as before the engine was asked at all.
  if (host().install(engine).directory === null) return [];
  let first: Atom | undefined;
  try {
    first = answers(engine, engine.parse(`(${TOKENS})`), ANALYSIS_SPACE)[0];
  } catch (error) {
    throw new MatcherUnavailable(
      `pettagrapher reads what a literal looks like from the engine's own ` +
        `reader classes, and this runtime could not answer it: ` +
        `${(error as Error).name}: ${(error as Error).message}`,
    );
  }
  if (!(first instanceof Expression)) return [];
  const rows: [string, string][] = [];
  for (const row of first.items) {
    if (!(row instanceof Expression) || row.items.length !== 2) continue;
    let pattern = text(row.items[0] as Atom);
    const constructor = text(row.items[1] as Atom);
    // A custom class arrives as the STRING a program registered, quotes and
    // all; a shipped one is a bare symbol.
    if (pattern.length > 1 && pattern.startsWith('"') && pattern.endsWith('"')) {
      pattern = pattern.slice(1, -1);
    }
    rows.push([pattern, constructor]);
  }
  return rows;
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

/**
 * Run `body` with the program's own relative imports resolved against ITS
 * directory.
 *
 * A program reaches pettagrapher as source text, and text has no directory, so
 * `!(import! &self 03-fibsmart)` resolves against wherever the renderer was
 * started rather than beside the program that wrote it.
 *
 * `null` is a program with no file behind it, which is what the editor holds,
 * and the engine's own default is then the right answer and is left alone.
 *
 * Known issue: on TSMeTTa 0.0.1-alpha.2 the base is never set. The engine
 * compiles `working_dir/1` as a static context reader
 * [source 2026-09-26T22:45:46+10:00: tsmetta@0.0.1-alpha.2
 * _runtime/engine/filereader.pl:521], so the push `analysis.pl` defines raises
 * a permission error, the catch below falls back, and a relative import
 * refuses exactly as it does without this [tested 2026-09-26T22:45:45+10:00:
 * ai-tmp/comments-proof/ai-comments-relative.mjs].
 */
export function relativeTo<T>(engine: MeTTa, directory: string | null, body: () => T): T {
  if (directory === null) return body();
  try {
    register(engine);
    // The base is set by a predicate `analysis.pl` defines, so a platform that
    // could not install it resolves relative imports where it resolved them
    // before this existed.
    if (host().install(engine).directory === null) return body();
    answers(engine, engine.parse(`(${PUSH_DIR} "${directory}")`), ANALYSIS_SPACE);
  } catch {
    // The base could not be set, so relative imports resolve where they
    // resolved before this existed. That costs those imports and nothing else,
    // and the import's own refusal is what reports it.
    return body();
  }
  try {
    return body();
  } finally {
    try {
      answers(engine, engine.parse(`(${POP_DIR})`), ANALYSIS_SPACE);
    } catch {
      // Nothing to do about a base that will not pop; the next push replaces it.
    }
  }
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
 * Depth as DATA, because an answer is as deep as the term it is about.
 */
function atHome(atom: Atom, home: Atom | null): Atom {
  if (home === null) return atom;
  const rebuilt = new Map<Atom, Atom>();
  const stack: [Atom, boolean][] = [[atom, false]];
  while (stack.length > 0) {
    const [current, expanded] = stack.pop() as [Atom, boolean];
    if (rebuilt.has(current)) continue;
    if (current instanceof Expression) {
      if (!expanded) {
        stack.push([current, true]);
        for (let at = current.items.length - 1; at >= 0; at -= 1) {
          stack.push([current.items[at] as Atom, false]);
        }
        continue;
      }
      rebuilt.set(current, exprOf(current.items.map((item) => rebuilt.get(item) as Atom)));
      continue;
    }
    rebuilt.set(
      current,
      current.kind === "space" && text(current) === ANALYSIS_SPACE ? home : current,
    );
  }
  return rebuilt.get(atom) as Atom;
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
