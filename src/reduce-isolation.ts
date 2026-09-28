/**
 * Purpose: keep a reduction's analysis from leaving anything behind in the
 *   engine it asks, while every channel runs in the program's own space. A
 *   channel runs inside TSMeTTa's speculative scope, where each job's writes
 *   are discarded, or between a photograph of every space and a restore of each
 *   one it changed, as the engine's effect plan of its call allows.
 * Assumes: `analysis.register` has installed the matcher before any scope
 *   opens, since a registration made inside one would be discarded with it;
 *   the engine's `atoms` command enumerates exactly the atoms a space owns;
 *   every job started inside `speculative()` runs in an engine snapshot whose
 *   writes are discarded [source: tsmetta@0.0.1-alpha.2 dist/space.d.ts line
 *   429-430, dist/metta.d.ts line 461-462].
 * Guarantees: a photographed space comes back holding the atoms it held, in
 *   the order it held them, and is never cleared; `&metta` gives back the
 *   declarations a walk made and keeps the facts it published; a space that
 *   inherits keeps its own front store and gains none of its parent's rows;
 *   the reader's custom classes come back in the order it tries them;
 *   restoration runs outside any inference budget; spaces a walk creates are
 *   released; derivation and trace results keep engine order.
 *   [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts]
 * Fails when: a walk under the photograph makes or changes a state cell, which
 *   stays made or changed, since a cell lives in no space and TSMeTTa has no
 *   snapshot spanning a walk's several calls: drawing
 *   `test/fixtures/programs/a-state-cell-that-is-written.metta` makes two
 *   cells where the program makes one [measured 2026-09-27T00:37:54+10:00: 2
 *   cells against 1, ai-tmp/ai-probe-isolation-statecount.mjs]. A
 *   photographed space cannot be put back, which is raised rather than drawn
 *   over, and so is a program that removed or replaced a reader class its host
 *   registered, which only the host can register again. `traceSync` refuses
 *   an atom without a lossless MeTTa source spelling. A registry the transport
 *   cannot list is reported in the notes `restored` is handed, since a space
 *   the photograph cannot see is one it cannot promise to put back.
 * Owns resources: each speculative and inference scope it opens, released in a
 *   `finally` path, and each space a photographed body creates, released when
 *   the body returns or throws [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a
 *   photograph puts every space back in the order it held, on success and on
 *   failure"].
 * Decides: a one-job channel runs in the scope unless its call may reach a host
 *   operation, and a walk only when its call is also planned below
 *   `writesState`; see `callIsolation` [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts
 *   "a walk the engine plans as writing nothing draws the same in snapshots as
 *   under a photograph"].
 */

import {
  EffectClass,
  Expression,
  G,
  MettaError,
  TransportError,
  alphaKey,
  derivationOf,
  effectRank,
  exprOf,
  sym,
  tokens,
  variable,
  type Atom,
  type Derivation,
  type EffectPlan,
  type MeTTa,
  type Space,
  type SpaceIdentity,
  type Sym,
  type Trace,
} from "tsmetta";
import { ANALYSIS_SPACE, readerTokens, register as registerAnalysis } from "./analysis.js";
import { storedAtoms } from "./engine.js";

const BUILTIN_SPACE = "&metta";

interface SpaceSnapshot {
  readonly identity: SpaceIdentity;
  readonly name: string;
  readonly atoms: readonly Atom[];
  /** Each atom's `alphaKey`, in the order the space holds them. */
  readonly keys: readonly string[];
}

/** A way to run a channel so that nothing it wrote is left in the engine. */
export type Isolation = <T>(body: () => T) => T;

/**
 * Whether a space belongs to the engine or this package rather than a program.
 *
 * Exported because a program WALK has to hide exactly this set twice: from the
 * drawing, where a box round `&metta` is a box round the language, and from the
 * check that asks whether a call's effects already happened, which is a
 * question about the program's spaces and not about the engine's or this
 * package's.
 */
export function isInfrastructure(name: string): boolean {
  // TSMeTTa's catalog stores package manifests, not program atoms.
  // [source: tsmetta@0.0.1-alpha.1 _runtime/engine/packages.pl:428-434]
  return name === BUILTIN_SPACE || name === "&catalogs" || name === ANALYSIS_SPACE;
}

/**
 * Whether a space is put back as this run found it.
 *
 * `&metta` is the engine's own space and is still photographed, because a
 * DECLARATION is an atom in it and a channel that runs
 * `!(add-atom &metta (dispatch-policy small NoMatchEnum NoMatchFail))` leaves
 * that row behind. The next channel then refuses with `does not fit its
 * declared kind ... remove the old row first`, and so does the caller's own
 * later run of the same call [tested 2026-09-27T00:48:32+10:00:
 * test/reduction.test.ts "a channel gives back an engine declaration and keeps
 * a published fact"].
 * The analysis space stays out: it belongs to this package, holds the matcher
 * the analysis reads through, and no program names it.
 */
function isPhotographed(name: string): boolean {
  return name !== ANALYSIS_SPACE;
}

/**
 * Every atom a space OWNS, without the rows it only reads through a parent.
 *
 * `(collapse (get-atoms &s))` is one crossing and is how the rest of this
 * library reads a space, but on a space declared `(inherits &parent)` it
 * answers the whole read chain: `&family-child` owns three atoms and collapses
 * to six. Restoring that view into the child would make the child OWN its
 * parent's rows, and deleting a row the child only reads removes nothing,
 * since a write never reaches an ancestor. `Space.size` counts the front store
 * in one crossing and the engine's own `atoms` command enumerates it, 3 each
 * for `&family-child` [measured 2026-09-26T23:34:31+10:00:
 * ai-tmp/comments-proof/ai-comments-port.mjs owned], so the collapsed list
 * stands when the two counts agree and the command is pulled atom by atom only
 * when they do not.
 */
function ownedAtoms(engine: MeTTa, space: Space): Atom[] {
  const collapsed = storedAtoms(engine, space.name);
  if (collapsed.length === space.size) return collapsed;
  const held: Atom[] = [];
  for (const event of engine.engine.start(["atoms", space.reference]).syncAll()) {
    if (event.kind !== "answer") {
      throw new TransportError(
        `reading ${space.name} produced a ${event.kind} event where an answer was expected`,
      );
    }
    held.push(event.atom);
  }
  return held;
}

function snapshot(engine: MeTTa, space: Space): SpaceSnapshot {
  const atoms = ownedAtoms(engine, space);
  return {
    identity: space.handle,
    name: space.name,
    atoms,
    keys: atoms.map(alphaKey),
  };
}

/**
 * Every space the engine will name, or null when it will not name them at all.
 *
 * Any symbol is a legal space name to the engine, because a space operation is
 * built as `Term =.. [Space, Rel|Args]`, and `ch04/04-01/07-add_atom_fun_space`
 * uses that: `(= (space) my_space_name)` and a write through it. The Node
 * binding this was written against carried a space as a `p` tag that requires
 * the `&` prefix, so its whole registry then refused with `the p tag carries an
 * ampersand-prefixed space name, not "my_space_name"` and nothing at all could
 * be listed [measured 2026-09-05, ai-tmp/port/barespace.mjs, on the binding of
 * that day]; TSMeTTa 0.0.1-alpha.2 lists such a space by its bare name
 * [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T14]. Where the registry
 * refuses, the caller's own spaces are still photographed by name, and the
 * reason reaches the caller's notes rather than being swallowed.
 */
function registeredSpaces(engine: MeTTa, notes?: string[]): Space[] | null {
  try {
    return engine.spaces().map((identity) => engine.space(identity));
  } catch (error) {
    if (!(error instanceof MettaError)) throw error;
    const note =
      `isolation: ${error.name}: ${error.message}, so only the caller's own ` +
      "spaces could be photographed and a write to any other is left standing";
    // Once per run: every walk of a call photographs, and the reason is the
    // same each time.
    if (notes !== undefined && !notes.includes(note)) notes.push(note);
    return null;
  }
}

/** What every space this run must put back is holding. */
function photograph(
  engine: MeTTa,
  required: readonly Space[] = [],
  notes?: string[],
): Map<string, SpaceSnapshot> {
  const held = new Map<string, SpaceSnapshot>();
  for (const space of registeredSpaces(engine, notes) ?? []) {
    if (isPhotographed(space.name)) held.set(space.name, snapshot(engine, space));
  }
  // `spaces()` is the engine registry rather than the surface's handle cache.
  // Include an explicit caller space even if it has not stored its first atom.
  for (const space of required) {
    if (isPhotographed(space.name) && !held.has(space.name)) {
      held.set(space.name, snapshot(engine, space));
    }
  }
  return held;
}

function headName(atom: Atom): string | null {
  if (!(atom instanceof Expression)) return null;
  const head = atom.items[0];
  return head === undefined || head instanceof Expression ? null : head.text;
}

/**
 * The heads `&metta` gives a declared shape, read from the space itself.
 *
 * `(kind dispatch-policy symbol symbol term)` is what makes a second
 * `(dispatch-policy small NoMatchEnum NoMatchFail)` a refusal rather than a
 * second row; `kind` is itself kinded, and 49 heads carry one in a fresh
 * engine [measured 2026-09-26T23:34:31+10:00:
 * ai-tmp/comments-proof/ai-comments-port.mjs kinds].
 */
function declaredKinds(atoms: readonly Atom[]): Set<string> {
  const heads = new Set<string>();
  for (const atom of atoms) {
    if (!(atom instanceof Expression) || headName(atom) !== "kind") continue;
    const named = atom.items[1];
    if (named !== undefined && !(named instanceof Expression)) heads.add(named.text);
  }
  return heads;
}

function multiset(keys: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/**
 * Put back the engine's own space without emptying it.
 *
 * `&metta` is never drained. Its rows -- 770 in a fresh engine
 * [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T15] -- are the catalog, the
 * kinds, the algebras and every declaration the running program has made, and
 * taking them out to put them back would take the engine's vocabulary out
 * from under itself. The difference is small and, for a DECLARATION,
 * reversible: removing the one `(dispatch-policy small NoMatchEnum
 * NoMatchFail)` row a channel added restores the digest exactly and lets the
 * same declaration be made again [measured 2026-09-26T23:34:31+10:00:
 * ai-tmp/comments-proof/ai-comments-port.mjs declrestore].
 *
 * Only a declared kind is taken back, and that boundary is the engine's own.
 * A row whose head has a `(kind ...)` is validated, so a second one refuses and
 * a channel that left one behind breaks the caller's own next run. A row with
 * no kind is a published FACT, and removing one can be irreversible, because
 * the engine remembers having published it: it publishes a translator rule's
 * refusal once and checks its own register rather than `&metta` before
 * publishing again [source 2026-09-26T23:37:07+10:00: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator_rules.pl:826-832], so deleting
 * `(translator-rule-refusal strength "...")` and running the same refusing call
 * again leaves it gone for good [measured 2026-09-26T23:34:31+10:00:
 * ai-tmp/comments-proof/ai-comments-port.mjs refusalrow3]. A transaction would
 * restore that memory along with the row, but TSMeTTa's `Space.transaction`
 * runs a TERM atomically and takes no host callback
 * [source 2026-09-26T22:45:46+10:00: tsmetta@0.0.1-alpha.2 dist/space.d.ts
 * `Space.transaction`]. The walk gives the declaration back and keeps the
 * fact [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts
 * "a channel gives back an engine declaration and keeps a published fact"].
 *
 * Order is not put back here: a row given back goes to the end, and `&metta`
 * is read by head and kind, never drawn. `Space.delete` removes ONE unifying
 * occurrence rather than necessarily the atom handed to it, so the result is
 * checked: a space that came back holding something else is a corrupted engine
 * and is raised rather than drawn over.
 */
function restoreEngineSpace(engine: MeTTa, space: Space, before: SpaceSnapshot): void {
  const held = ownedAtoms(engine, space);
  const kinds = declaredKinds([...before.atoms, ...held]);
  const wanted = new Map<string, Atom[]>();
  before.atoms.forEach((atom, at) => {
    const key = before.keys[at] as string;
    const row = wanted.get(key);
    if (row === undefined) wanted.set(key, [atom]);
    else row.push(atom);
  });
  const surplus: Atom[] = [];
  const left: string[] = [];
  for (const atom of held) {
    const key = alphaKey(atom);
    const row = wanted.get(key);
    if (row !== undefined && row.length > 0) row.pop();
    else if (kinds.has(headName(atom) ?? "")) surplus.push(atom);
    else left.push(key);
  }
  const absent = [...wanted.values()].flat();
  if (surplus.length === 0 && absent.length === 0) return;
  for (const atom of surplus) space.delete(atom);
  if (absent.length > 0) space.add(...absent);

  const expected = multiset([...before.keys, ...left]);
  const actual = multiset(ownedAtoms(engine, space).map(alphaKey));
  const off = [...new Set([...expected.keys(), ...actual.keys()])].filter(
    (key) => actual.get(key) !== expected.get(key),
  ).length;
  if (off > 0) {
    throw new Error(
      `restoring ${space.name} by difference left ${String(off)} rows unaccounted for: ` +
        `${String(surplus.length)} removed, ${String(absent.length)} restored`,
    );
  }
}

/**
 * Give a program's space back the atoms it held, in the order it held them.
 *
 * Only what a walk changed is touched. The rows the space still shares with
 * its photograph from the start stay where they are, and what follows the
 * first difference is taken out and the photograph's rest added back.
 * `Space.add` appends, so a walk that only added leaves the photograph as a
 * prefix, and putting it back is one `delete` per row it added. Emptying the
 * space and adding every row back re-adds rows that never left, and adding is
 * not neutral: given back the 374 atoms of a space that imported
 * `lib_statistics`, the specializer stores 32 residue equations that the
 * import never stored
 * [measured 2026-09-27T00:04:37+10:00: ai-tmp/ai-probe-isolation-reseed.mjs].
 * Rows go one at a time and never through `Space.clear`, which also abolishes
 * the space's generated predicates and its answer tables
 * [source 2026-09-26T22:45:46+10:00: tsmetta@0.0.1-alpha.2
 * _runtime/engine/spaces/lifecycle.pl:2884-2895]. The order is put back too,
 * because the drawing reads a space in the order it holds its atoms.
 *
 * Neither primitive is exact, so the space is read again after each pass and
 * the pass repeats from the new first difference until the two agree.
 * `Space.delete` removes the first stored atom that UNIFIES with its argument:
 * deleting `(foo $x)` from a space holding `(foo 1)` removes `(foo 1)`
 * [measured 2026-09-26T23:39:29+10:00: ai-tmp/ai-probe-isolation-restore.mjs],
 * and the next pass finds that row missing and adds it back. An added
 * equation can make the engine store others, which the next pass finds past
 * the photograph and removes. A pass that brings the space back to an order it
 * has already been in would repeat forever, and is raised instead.
 *
 * Time: p passes, each one read of the n atoms the space owns plus one crossing
 * per row past the first difference; p is 1 for an unchanged space and
 * usually 2 otherwise. Space: the n keys of each order seen.
 */
function putBack(engine: MeTTa, space: Space, before: SpaceSnapshot): void {
  const seen = new Set<string>();
  for (;;) {
    const held = ownedAtoms(engine, space);
    const keys = held.map(alphaKey);
    let shared = 0;
    while (
      shared < keys.length &&
      shared < before.keys.length &&
      keys[shared] === before.keys[shared]
    ) {
      shared += 1;
    }
    if (shared === keys.length && shared === before.keys.length) return;
    const order = keys.join("\n");
    if (seen.has(order)) {
      throw new Error(
        `putting ${space.name} back cycled: it holds ${String(keys.length)} rows, ` +
          `agrees with its photograph of ${String(before.keys.length)} for the first ` +
          `${String(shared)}, and a pass returned it to an order it had already been in`,
      );
    }
    seen.add(order);
    for (const atom of held.slice(shared)) space.delete(atom);
    const rest = before.atoms.slice(shared);
    if (rest.length > 0) space.add(...rest);
  }
}

function restoreSnapshot(engine: MeTTa, before: SpaceSnapshot): void {
  const space = engine.space(before.identity);
  if (before.name === BUILTIN_SPACE) restoreEngineSpace(engine, space, before);
  else putBack(engine, space, before);
}

/** A class the reader holds beyond its shipped ones: a full-token pattern and what it builds. */
type CustomClass = readonly [pattern: string, constructor: Sym];

/** The reader's custom classes, in the order it tries them, newest first. */
function customClasses(engine: MeTTa): CustomClass[] {
  return readerTokens(engine)
    .filter(([, , origin]) => origin === "custom")
    .map(([pattern, constructor]): CustomClass => [pattern, constructor]);
}

function sameClass(left: CustomClass, right: CustomClass): boolean {
  return left[0] === right[0] && left[1].name === right[1].name;
}

function classesText(classes: readonly CustomClass[]): string {
  return classes.map(([pattern, constructor]) => `${pattern} ${constructor.name}`).join(", ");
}

/**
 * Give the reader back the classes it held.
 *
 * There is one reader per engine rather than per space
 * [source: tsmetta@0.0.1-alpha.2 dist/tokens.d.ts lines 16-18], so a class a
 * program registers outlives the program: in the workspace's one engine, after
 * a program ran `!(register-token! "[0-9]+" nat)`, the next program's
 * `!(+ 1 2)` read as `(+ (nat "1") (nat "2"))` and drew an `Error` where it
 * drew `3` [tested 2026-09-27T00:50:13+10:00: test/reduction.test.ts "a program's reader class
 * does not outlive it in the workspace's one engine"]. The engine's own
 * builtins put a class back the way a program sets one, `unregister-token!`
 * and `register-token!`, which reach the same mapping a host's registration
 * does [source: tsmetta@0.0.1-alpha.2 _runtime/engine/metta.pl lines 261-263].
 * `tsmetta/tokens` cannot: it lists and forgets only its host's classes, and
 * `unregisterToken` answers `false` for a program's and leaves it in place
 * [measured 2026-09-26T23:47:12+10:00: ai-tmp/ai-probe-isolation-tokendoc.mjs].
 *
 * The reader tries its custom classes newest first, and `register-token!` puts
 * a class at the front, so the order is put back from the first difference,
 * as a space's is: the classes the reader holds ahead of the longest tail it
 * still shares with its photograph are taken out, and the photograph's
 * classes ahead of that tail are registered again, last first, so each lands
 * in front of the one after it.
 *
 * A class the HOST registered builds whatever the host's function answers, and
 * `register-token!` can only name a symbol, so one that a program removed or
 * replaced is raised rather than put back as something else
 * [measured 2026-09-27T00:17:23+10:00: ai-tmp/ai-probe-isolation-hostclass.mjs,
 * where a program's `unregister-token!` removes a host's class and
 * `register-token!` replaces one]. The host's own list names exactly its
 * patterns, and is read only then.
 */
function restoreReaderClasses(engine: MeTTa, before: readonly CustomClass[]): void {
  const held = customClasses(engine);
  const matches = (from: readonly CustomClass[], at: number, to: readonly CustomClass[]): boolean =>
    sameClass(from[from.length - 1 - at] as CustomClass, to[to.length - 1 - at] as CustomClass);
  let tail = 0;
  while (tail < held.length && tail < before.length && matches(held, tail, before)) {
    tail += 1;
  }
  if (tail === held.length && tail === before.length) return;
  const lost = before.slice(0, before.length - tail);
  if (lost.length > 0) {
    // The tokens door takes the engine underneath, as its own documentation
    // writes it [source: tsmetta@0.0.1-alpha.2 dist/tokens.d.ts line 32].
    const hosts = tokens(engine.engine);
    const hostLost = lost.filter(([pattern]) => hosts.has(pattern));
    if (hostLost.length > 0) {
      throw new Error(
        `a program removed or replaced the reader class ${classesText(hostLost)} that ` +
          "its host registered, which only the host can register again",
      );
    }
  }
  for (const [pattern] of held.slice(0, held.length - tail)) {
    engine.evalStatus(exprOf([sym("unregister-token!"), G(pattern)]));
  }
  for (const [pattern, constructor] of [...lost].reverse()) {
    engine.evalStatus(exprOf([sym("register-token!"), G(pattern), constructor]));
  }
  const after = customClasses(engine);
  if (
    after.length !== before.length ||
    after.some((one, at) => !sameClass(one, before[at] as CustomClass))
  ) {
    throw new Error(
      `putting the reader's classes back left [${classesText(after)}] where it held ` +
        `[${classesText(before)}]`,
    );
  }
}

function throwCleanupErrors(errors: readonly unknown[], message: string): void {
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, message);
}

/** Release every space the body created, including parents after their children. */
function releaseNewSpaces(
  engine: MeTTa,
  before: ReadonlyMap<string, SpaceSnapshot>,
): void {
  // A registry the transport cannot name lists nothing, so there is nothing to
  // release; `photograph` has already put that in the caller's notes.
  let pending = (registeredSpaces(engine) ?? [])
    .filter((space) => !isInfrastructure(space.name) && !before.has(space.name))
    .reverse();
  let lastErrors = new Map<string, unknown>();
  while (pending.length > 0) {
    const retry: Space[] = [];
    const errors = new Map<string, unknown>();
    for (const space of pending) {
      try {
        space.release();
      } catch (error) {
        retry.push(space);
        errors.set(space.name, error);
      }
    }
    if (retry.length === pending.length) {
      lastErrors = errors;
      break;
    }
    pending = retry;
    lastErrors = errors;
  }
  throwCleanupErrors(
    pending.map((space) => lastErrors.get(space.name)),
    "could not release spaces created by an isolated reduction channel",
  );
}

/**
 * Put the reader, then every photographed space, back, and release every new
 * program-owned space.
 *
 * The reader goes first because reading a space back parses its question, and
 * a class the body left could read that question as something else.
 */
function develop(
  engine: MeTTa,
  before: ReadonlyMap<string, SpaceSnapshot>,
  classes: readonly CustomClass[],
): void {
  const errors: unknown[] = [];
  try {
    restoreReaderClasses(engine, classes);
  } catch (error) {
    errors.push(error);
  }
  try {
    releaseNewSpaces(engine, before);
  } catch (error) {
    errors.push(error);
  }
  for (const held of before.values()) {
    try {
      restoreSnapshot(engine, held);
    } catch (error) {
      errors.push(error);
    }
  }
  throwCleanupErrors(errors, "could not restore the engine after a reduction channel");
}

function withCleanup<T>(body: () => T, cleanup: () => void): T {
  let value: T | undefined;
  let failed = false;
  let bodyError: unknown;
  try {
    value = body();
  } catch (error) {
    failed = true;
    bodyError = error;
  }
  try {
    cleanup();
  } catch (cleanupError) {
    if (failed) {
      throw new AggregateError(
        [bodyError, cleanupError],
        "a reduction channel and its state restoration both failed",
      );
    }
    throw cleanupError;
  }
  if (failed) throw bodyError;
  return value as T;
}

/**
 * Run a body of several engine jobs, then put every space and the reader back
 * as they were.
 *
 * For a walk over a call that writes, and for a whole program the workspace
 * runs: in both, a later job has to see what an earlier one wrote, and nothing
 * TSMeTTa offers spans several host calls. Its speculative scope discards each
 * job's writes separately [source: tsmetta@0.0.1-alpha.2 dist/space.d.ts line
 * 429-430], a transaction runs one TERM [dist/space.d.ts line 426], and a world
 * journals removals until commit [dist/metta.d.ts lines 472-476], so a later
 * step inside one would still see an atom an earlier step removed.
 */
export function restored<T>(
  engine: MeTTa,
  working: Space,
  body: () => T,
  notes?: string[],
): T {
  registerAnalysis(engine);
  if (working.name === BUILTIN_SPACE || working.name === ANALYSIS_SPACE) {
    throw new Error(`refusing to run a reduction channel in infrastructure space ${working.name}`);
  }
  const before = photograph(engine, [working], notes);
  const classes = customClasses(engine);
  return withCleanup(body, () => develop(engine, before, classes));
}

/**
 * Run a body whose engine jobs each have their writes discarded.
 *
 * Every job started inside TSMeTTa's speculative scope runs in a snapshot of
 * the engine that is thrown away when the job ends. An atom it added, a space
 * it bound, a state cell it changed, an `&metta` row and the specializer's
 * residues are all gone afterwards, and the job ran in the program's own
 * space, against what the program imported
 * [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a single-job channel leaves no write
 * behind and sees what the program imported"]. It isolates a channel that is
 * one job: the answers, the trace, the derivation, a branch's status. Jobs
 * inside it do not see each other's writes, and a host operation cannot answer
 * inside it; `callIsolation` decides which channels can use it.
 */
export function speculated<T>(engine: MeTTa, body: () => T): T {
  registerAnalysis(engine);
  const scope = engine.speculative();
  try {
    return body();
  } finally {
    scope.release();
  }
}

/**
 * The engine's own plan of a call's effects, or null when it gives none.
 *
 * `Space.effectPlan` answers the strongest effect class any operation the call
 * can reach has, and each operation with its own class, without running it
 * [source: tsmetta@0.0.1-alpha.2 dist/space.d.ts lines 87-91 and 431-432]. The
 * five classes are ranked, weakest first: `pureStructural`, `readOnlyLookup`,
 * `nondeterministicReadOnly`, `writesState`, `oracleIO` [source:
 * dist/vocabularies.d.ts lines 202-211 and 568-574].
 */
export function effectsOf(space: Space, call: Atom): EffectPlan | null {
  try {
    return space.effectPlan(call);
  } catch (error) {
    if (!(error instanceof MettaError)) throw error;
    return null;
  }
}

/**
 * Every operation the host answers, by name.
 *
 * Registering a host operation stores one `(effect Name Class)` row in
 * `&metta`, whatever class its host declares, and a fresh engine, an imported
 * library and a lowered `define` store none
 * [measured 2026-09-27T00:28:10+10:00: ai-tmp/ai-probe-isolation-effectrows.mjs]
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/metta/effects.pl lines
 * 635-642, "Registration normally owns one raw (effect Name Class) atom"]. A
 * program can store one for a function of its own, declaring its effect, and
 * that only keeps more calls out of the scope.
 */
function hostOperations(engine: MeTTa): Set<string> {
  const name = variable("mettagrapher-operation");
  const rows = engine.evalStatus(
    exprOf([
      sym("match"),
      engine.space(BUILTIN_SPACE).handle,
      exprOf([sym("effect"), name, variable("mettagrapher-class")]),
      name,
    ]),
  );
  return new Set(rows.filter((row) => row.status === "value").map((row) => row.answer.text));
}

/** How the channels of one call run, so that nothing they wrote is left behind. */
export interface CallIsolation {
  /** A channel that is one engine job: the answers, the trace, the derivation, a branch's status. */
  readonly job: Isolation;
  /** A walk, which is one job after another over the call's subterms. */
  readonly walk: Isolation;
}

/**
 * The lightest isolation that is sound for each kind of channel of one call.
 *
 * The speculative scope costs 0.07 ms a job, where a photograph reads every
 * space before and after [measured 2026-09-26T23:56:39+10:00:
 * ai-tmp/ai-probe-isolation-costs.mjs], and it is the more faithful of the two:
 * it discards a state cell a job changed and the engine's own state beside the
 * spaces, which a photograph does not see. Two things about a call keep a
 * channel out of it:
 *
 *   - a call that may reach a host operation. One cannot answer inside the
 *     scope, because `engine_yield/1` cannot unwind through the snapshot
 *     [source: tsmetta@0.0.1-alpha.2 dist/metta.d.ts lines 478-487,
 *     `speculate`] [measured 2026-09-27T00:11:05+10:00:
 *     ai-tmp/ai-probe-isolation-hostop.mjs], and it refuses with the engine's
 *     generic `ERR_METTA_ENGINE`, which nothing can tell from another failure
 *     [measured 2026-09-27T00:13:12+10:00: ai-tmp/ai-probe-isolation-hostop2.mjs].
 *     So when the engine has host operations, a call whose plan names one, or
 *     is `oracleIO` (where a dynamic head and an operation declared with no
 *     class land [source: dist/integrate.d.ts lines 79-80]), runs every channel
 *     under the photograph, as does a call the engine will not plan. An engine
 *     with none has nothing the scope cannot run.
 *   - a walk over a call that may write. A walk evaluates one subterm after
 *     another with separate jobs, and the scope discards each job's writes, so
 *     `(let $_ (add-atom &self (seen 1)) (match &self (seen $x) $x))` would
 *     walk to a `match` that finds nothing. A call planned `writesState` or
 *     above walks under the photograph; its one-job channels share nothing
 *     between steps and stay in the scope.
 *
 * | the call                                  | one job     | walk        |
 * |-------------------------------------------|-------------|-------------|
 * | planned below `writesState`               | scope       | scope       |
 * | planned `writesState` or `oracleIO`       | scope       | photograph  |
 * | may reach a host operation, or no plan    | photograph  | photograph  |
 *
 * The plan errs towards writing: `match` is classed `writesState` and a
 * dynamic head `oracleIO`, which only sends more walks to the photograph. It
 * misses one write: `(f3 + 1)` is `pureStructural` while running it stores the
 * specializer's two residue equations in the calling space
 * [measured 2026-09-26T23:56:09+10:00: ai-tmp/ai-probe-survey-effectplan.mjs,
 * the one call of the 42 in the catalog and the test programs classed pure
 * that changed a digest]. A residue is the engine caching what it compiled,
 * not something a later step reads, and the scope discards it, so the
 * program's space holds only what its own run puts there. Decided once per
 * call, since every channel of a call runs inside that call's reduction.
 */
export function callIsolation(
  engine: MeTTa,
  space: Space,
  call: Atom,
  notes?: string[],
): CallIsolation {
  const plan = effectsOf(space, call);
  const hosts = hostOperations(engine);
  const reachesHost =
    plan === null ||
    (hosts.size > 0 &&
      (effectRank(plan.effect) >= effectRank(EffectClass.oracleIO) ||
        plan.operations.some(([name]) => hosts.has(name))));
  const writes = plan === null || effectRank(plan.effect) >= effectRank(EffectClass.writesState);
  const scope: Isolation = (body) => speculated(engine, body);
  const photographed: Isolation = (body) => restored(engine, space, body, notes);
  return {
    job: reachesHost ? photographed : scope,
    walk: reachesHost || writes ? photographed : scope,
  };
}

/**
 * Every derivation synchronously, through the command used by Space.derivation.
 *
 * The streaming door is async, but the raw job's `syncAll` exhausts the same
 * command and `derivationOf` is TSMeTTa's public tree decoder. A positive
 * depth emits truncated proof nodes; -1 leaves the proof depth unbounded.
 */
export function deriveSync(
  engine: MeTTa,
  space: Space,
  target: Atom,
  depth = -1,
): Derivation[] {
  const events = engine.engine
    .start(["derivation", space.reference, engine.engine.encodeAtom(target), depth])
    .syncAll();
  const proofs: Derivation[] = [];
  for (const event of events) {
    if (event.kind !== "answer") {
      throw new TransportError(
        `derivation produced a ${event.kind} event where an answer was expected`,
      );
    }
    proofs.push(derivationOf(event.atom));
  }
  return proofs;
}

/**
 * Trace one already-built query synchronously in the supplied space.
 *
 * TSMeTTa exposes tracing only for SOURCE, so the atom must be rendered and
 * read again. A live host reference and any other atom without a lossless
 * source spelling cannot cross this door; its caller must record that trace as
 * unavailable rather than invent events. Returning the engine's Trace object
 * directly preserves `stopped` and `truncated` on its array of events.
 *
 * A traced call that abolishes a predicate the tracer wrapped leaves later
 * traces working on TSMeTTa 0.0.1-alpha.2, whose teardown ignores an unwrap
 * that fails [source 2026-09-26T22:45:46+10:00: tsmetta@0.0.1-alpha.2
 * _runtime/engine/tracer.pl:242-243] [measured 2026-09-26T23:55:47+10:00:
 * ai-tmp/ai-probe-survey-tracer-leak.mjs] [tested 2026-09-27T00:48:32+10:00:
 * test/reduction.test.ts "a call that removes its own equations leaves the
 * engine's tracer usable"].
 */
export function traceSync(
  engine: MeTTa,
  space: Space,
  query: Atom,
  maxEvents = 10_000,
): Trace {
  return engine.trace(`!${engine.text(query)}`, { space, maxEvents });
}

/**
 * Run one analysis channel under the engine's inference budget.
 *
 * The budget belongs to the CHANNEL and not to the restoration that follows
 * it. Putting the whole analysis inside one scope charged the restoration to
 * it as well, and a restoration is engine work in its own right: clearing a
 * 40-atom space costs more than 1,000 inferences
 * [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts
 * "the analysis inference budget is never charged to the restoration"], and
 * more than 10,000 [measured 2026-09-26T23:34:31+10:00:
 * ai-tmp/comments-proof/ai-comments-port.mjs clearcost]. A restoration refused
 * that way was bundled by `withCleanup` with whatever the channel had said,
 * and a call that should have lost one channel's detail lost the whole call.
 * Each job started inside the scope gets the whole count, which is what the
 * engine's `inferences` scope means.
 */
export function bounded<T>(engine: MeTTa, inferences: number, body: () => T): T {
  const scope = engine.limits({ inferences });
  try {
    return body();
  } finally {
    scope.release();
  }
}
