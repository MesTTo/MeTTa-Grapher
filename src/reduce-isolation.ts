/**
 * Purpose: run synchronous reduction-analysis channels over a private program
 *   space, then put every caller-owned engine space back as it was found.
 * Assumes: analysis.register can install the engine-facing matcher before a
 *   photograph is taken; reduction channels are synchronous; the engine's
 *   `atoms` command enumerates exactly the atoms a space owns.
 * Guarantees: caller-owned spaces are restored atom by atom and are never
 *   cleared; a space that inherits keeps its own front store and gains none of
 *   its parent's rows; restoration runs outside any inference budget; spaces a
 *   callback creates are released; `&self` and the base handle in copied terms
 *   are rebound to the scratch that executes them; the engine's tracer is
 *   disarmed when a trace returns; and solve, derivation, and trace results
 *   retain engine order.
 * Fails when: a space this run photographed cannot be restored, or when
 *   `traceSync` receives an atom without a lossless MeTTa source spelling. A
 *   registry the transport cannot name is reported to the caller instead, in
 *   the notes `isolated` hands its body.
 * Owns resources: cleared, reusable `&pettagrapher-scratch-*` spaces for each
 *   live MeTTa surface. The engine releases them when it is disposed.
 * Guarded by: JavaScript run-to-completion. A scratch name is removed from its
 *   engine-local free list before user code can re-enter this module.
 * Decides: every evidence channel uses photograph-and-restore isolation. This
 *   analysis callback makes several synchronous host calls. TSMeTTa's
 *   speculative scope wraps individual jobs, not this whole callback.
 */

import {
  Expression,
  MettaError,
  TransportError,
  WireError,
  alphaKey,
  derivationOf,
  exprOf,
  sym,
  termVars,
  type Atom,
  type Derivation,
  type MeTTa,
  type Row,
  type Space,
  type SpaceIdentity,
  type Trace,
} from "tsmetta";
import { ANALYSIS_SPACE, register as registerAnalysis } from "./analysis.js";
import { storedAtoms } from "./engine.js";

const BUILTIN_SPACE = "&metta";
const SCRATCH_PREFIX = "&pettagrapher-scratch-";

interface SpaceSnapshot {
  readonly identity: SpaceIdentity;
  readonly name: string;
  readonly digest: string | null;
  readonly atoms: readonly Atom[];
}

interface ScratchPool {
  made: number;
  readonly free: string[];
}

const scratchPools = new WeakMap<MeTTa, ScratchPool>();

function poolFor(engine: MeTTa): ScratchPool {
  let pool = scratchPools.get(engine);
  if (pool === undefined) {
    pool = { made: 0, free: [] };
    scratchPools.set(engine, pool);
  }
  return pool;
}

function takeScratch(engine: MeTTa): string {
  const pool = poolFor(engine);
  const free = pool.free.pop();
  if (free !== undefined) return free;
  pool.made += 1;
  return `${SCRATCH_PREFIX}${String(pool.made)}`;
}

function giveScratch(engine: MeTTa, name: string): void {
  poolFor(engine).free.push(name);
}

function isScratch(name: string): boolean {
  return name.startsWith(SCRATCH_PREFIX);
}

/**
 * Whether a space belongs to the engine or this module rather than a program.
 *
 * Exported because a program WALK has to hide exactly this set twice: from the
 * drawing, where a box round `&metta` is a box round the language, and from the
 * check that asks whether a call's effects already happened, where a scratch
 * this module minted mid-call would read as the program having written.
 */
export function isInfrastructure(name: string): boolean {
  // TSMeTTa's catalog stores package manifests, not program atoms.
  // [source: tsmetta@0.0.1-alpha.1 _runtime/engine/packages.pl:428-434]
  return name === BUILTIN_SPACE || name === "&catalogs" || name === ANALYSIS_SPACE || isScratch(name);
}

/**
 * Whether a space is put back as this run found it.
 *
 * `&metta` is the engine's own space and is still photographed, because a
 * DECLARATION is an atom in it and a channel that runs
 * `!(add-atom &metta (dispatch-policy small NoMatchEnum NoMatchFail))` leaves
 * that row behind. The next channel then refuses with `does not fit its
 * declared kind ... remove the old row first`, and so does the caller's own
 * later run of the same call: 8 corpus programs, and their real runs refused
 * where Python's did not [measured 2026-09-05, ai-tmp/port/runerrs.py].
 * Python does not exclude it either; its rolled-back transaction covers it.
 * This module's own scratch and its analysis space stay out, because it owns
 * them and puts them back itself.
 */
function isPhotographed(name: string): boolean {
  return name !== ANALYSIS_SPACE && !isScratch(name);
}

function digestOrNull(space: Space): string | null {
  try {
    return space.digest();
  } catch {
    // A live host object has no cross-process digest. Its atoms are still a
    // complete photograph and are restored below.
    return null;
  }
}

/**
 * Every atom a space OWNS, without the rows it only reads through a parent.
 *
 * `(collapse (get-atoms &s))` is one crossing and is how the rest of this
 * library reads a space, but on a space declared `(inherits &parent)` it
 * answers the whole read chain: `&family-child` owns three atoms and collapses
 * to six [measured 2026-09-05, ai-tmp/port/owned.mjs]. Restoring that view into
 * the child would make the child OWN its parent's rows, and draining it cannot
 * remove them at all, which is what `emptying &family-child left 3 of 3 atoms`
 * was. `Space.size` counts the front store in one crossing and the engine's own
 * `atoms` command enumerates it, so the collapsed list stands when the two
 * counts agree and the command is pulled atom by atom only when they do not.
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
  return {
    identity: space.handle,
    name: space.name,
    digest: digestOrNull(space),
    atoms: ownedAtoms(engine, space),
  };
}

/**
 * Every space the engine will name, or null when it will not name them at all.
 *
 * Any symbol is a legal space name to the engine, because a space operation is
 * built as `Term =.. [Space, Rel|Args]`, and `ch04/04-01/07-add_atom_fun_space`
 * uses that: `(= (space) my_space_name)` and a write through it. The Node wire
 * carries a space as a `p` tag that requires the `&` prefix, so the whole
 * registry then refuses with `the p tag carries an ampersand-prefixed space
 * name, not "my_space_name"` and nothing at all can be listed
 * [measured 2026-09-05, ai-tmp/port/barespace.mjs]. Python's `_photograph`
 * degrades the same way, catching `MettaError` from `space_names` and
 * photographing nothing; here the caller's own spaces are still photographed
 * by name, and the reason reaches the Reduction's `missing` rather than being
 * swallowed.
 */
function registeredSpaces(engine: MeTTa, notes?: string[]): Space[] | null {
  try {
    return engine.spaces().map((identity) => engine.space(identity));
  } catch (error) {
    if (!(error instanceof MettaError)) throw error;
    notes?.push(
      `isolation: ${error.name}: ${error.message}, so only the caller's own ` +
        "spaces could be photographed and a write to any other is left standing",
    );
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

function sameAtoms(first: readonly Atom[], second: readonly Atom[]): boolean {
  if (first.length !== second.length) return false;
  return first.every((atom, index) => alphaKey(atom) === alphaKey(second[index] as Atom));
}

function unchanged(engine: MeTTa, space: Space, before: SpaceSnapshot): boolean {
  if (before.digest !== null) {
    const after = digestOrNull(space);
    if (after !== null) return after === before.digest;
  }
  return sameAtoms(ownedAtoms(engine, space), before.atoms);
}

/**
 * Remove every atom without destroying the space's compiled module.
 *
 * `Space.clear` also removes generated predicates, deferred functions,
 * translation state, and answer tables. Removing atoms individually preserved
 * both engine builtins and Python-backed definitions where clearing `&self`
 * broke them for the rest of the process [measured 2026-09-02,
 * ai-tmp/probe_empty_by_remove.py and ai-tmp/probe_define_survives.py].
 * Removal chooses one unifying occurrence rather than necessarily the object
 * handed to it, but a complete drain does not need to choose which occurrence
 * goes first [measured 2026-09-01].
 *
 * What is drained is what the space OWNS. A write never reaches an ancestor, so
 * a child asked to give up rows it only reads would never finish.
 */
export function emptied(engine: MeTTa, space: Space): void {
  for (;;) {
    const held = ownedAtoms(engine, space);
    if (held.length === 0) return;
    for (const atom of held) space.delete(atom);
    const left = ownedAtoms(engine, space);
    if (left.length >= held.length) {
      throw new Error(
        `emptying ${space.name} left ${String(left.length)} of ${String(held.length)} atoms`,
      );
    }
  }
}

function reseed(engine: MeTTa, space: Space, atoms: readonly Atom[]): void {
  emptied(engine, space);
  if (atoms.length > 0) space.add(...atoms);
}

function rebuildScratch(space: Space, atoms: readonly Atom[]): void {
  if (!isScratch(space.name)) {
    throw new Error(`refusing to clear caller-owned space ${space.name}`);
  }
  space.clear();
  if (atoms.length > 0) space.add(...atoms);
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
 * second row; `kind` is itself kinded, and 38 heads carry one in a fresh
 * engine [measured 2026-09-05, ai-tmp/port/kinds.mjs].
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

function multiset(atoms: readonly Atom[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const atom of atoms) {
    const key = alphaKey(atom);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Put back the engine's own space without emptying it.
 *
 * `&metta` is never drained. Its 380 rows are the catalog, the kinds, the
 * algebras and every declaration the running program has made, and clearing it
 * to re-store it would take the engine's vocabulary out from under itself. The
 * difference is small and, for a DECLARATION, reversible: removing the one
 * `(dispatch-policy small NoMatchEnum NoMatchFail)` row a channel added
 * restores the digest exactly and lets the same declaration be made again
 * [measured 2026-09-05, ai-tmp/port/declrestore.mjs].
 *
 * Only a declared kind is taken back, and that boundary is the engine's own.
 * A row whose head has a `(kind ...)` is validated, so a second one refuses and
 * a channel that left one behind breaks the caller's own next run: 8 corpus
 * programs whose real runs refused where Python's did not
 * [measured 2026-09-05, ai-tmp/port/runerrs.py]. A row with no kind is a
 * published FACT, and removing one can be irreversible, because the engine
 * remembers having published it: deleting
 * `(translator-rule-refusal strength "...")` and running the same refusing call
 * again leaves it gone for good [measured 2026-09-05,
 * ai-tmp/port/refusalrow3.mjs]. Python needs no such distinction; its
 * rolled-back transaction restores the engine's memory along with the row, and
 * TSMeTTa has no door that rolls back a host callback.
 *
 * `Space.delete` removes ONE unifying occurrence rather than necessarily the
 * atom handed to it, so the result is checked: a space that came back holding
 * something else is a corrupted engine and is raised rather than drawn over.
 */
function restoreEngineSpace(engine: MeTTa, space: Space, before: SpaceSnapshot): void {
  const held = ownedAtoms(engine, space);
  const kinds = declaredKinds([...before.atoms, ...held]);
  const wanted = new Map<string, Atom[]>();
  for (const atom of before.atoms) {
    const key = alphaKey(atom);
    const row = wanted.get(key);
    if (row === undefined) wanted.set(key, [atom]);
    else row.push(atom);
  }
  const surplus: Atom[] = [];
  const left: Atom[] = [];
  for (const atom of held) {
    const row = wanted.get(alphaKey(atom));
    if (row !== undefined && row.length > 0) row.pop();
    else if (kinds.has(headName(atom) ?? "")) surplus.push(atom);
    else left.push(atom);
  }
  for (const atom of surplus) space.delete(atom);
  const absent = [...wanted.values()].flat();
  if (absent.length > 0) space.add(...absent);

  const expected = multiset([...before.atoms, ...left]);
  const actual = multiset(ownedAtoms(engine, space));
  const off = [...expected].filter(([key, count]) => actual.get(key) !== count).length;
  if (off > 0) {
    throw new Error(
      `restoring ${space.name} by difference left ${String(off)} rows unaccounted for: ` +
        `${String(surplus.length)} removed, ${String(absent.length)} restored`,
    );
  }
}

function restoreSnapshot(engine: MeTTa, before: SpaceSnapshot): void {
  const space = engine.space(before.identity);
  if (unchanged(engine, space, before)) return;
  if (before.name === BUILTIN_SPACE) restoreEngineSpace(engine, space, before);
  else reseed(engine, space, before.atoms);
}

function throwCleanupErrors(errors: readonly unknown[], message: string): void {
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, message);
}

/** Release every callback-created space, including parents after their children. */
function releaseNewSpaces(
  engine: MeTTa,
  before: ReadonlyMap<string, SpaceSnapshot>,
): void {
  // A registry the transport cannot name lists nothing, so there is nothing to
  // release; `photograph` has already reported that on the Reduction.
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

/** Restore all photographed spaces and remove every new program-owned space. */
function develop(engine: MeTTa, before: ReadonlyMap<string, SpaceSnapshot>): void {
  const errors: unknown[] = [];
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
 * Replace the ambient and original program handles with an isolated scratch.
 *
 * TSMeTTa rewrites `&self` only while reading SOURCE. Passing an already
 * built atom to `evalStatus(term, namedSpace)` left `&self` naming the engine
 * root, while `runStatus(source, namedSpace)` rewrote it to that named space
 * [measured 2026-09-05; command=`node ai-tmp/ai-probe-node-context-details.mjs`].
 * The explicit stack keeps term depth as data, as the other atom walks do.
 */
export function rehome(atom: Atom, base: Space, scratch: Space): Atom {
  const rebuilt = new Map<Atom, Atom>();
  const work: [Atom, boolean][] = [[atom, false]];
  while (work.length > 0) {
    const [current, expanded] = work.pop() as [Atom, boolean];
    if (rebuilt.has(current)) continue;
    if (
      current === base.handle ||
      (current.kind === "space" && current.text === "&self")
    ) {
      rebuilt.set(current, scratch.handle);
      continue;
    }
    if (current instanceof Expression) {
      if (!expanded) {
        work.push([current, true]);
        for (let index = current.items.length - 1; index >= 0; index -= 1) {
          work.push([current.items[index] as Atom, false]);
        }
        continue;
      }
      rebuilt.set(
        current,
        exprOf(current.items.map((item) => rebuilt.get(item) as Atom)),
      );
      continue;
    }
    rebuilt.set(current, current);
  }
  return rebuilt.get(atom) as Atom;
}

/**
 * Run a whole program against a copied space and restore every named side
 * effect before returning.
 *
 * A child overlay was rejected because it cannot remove an inherited atom.
 * Copying the atoms into the execution context preserves additions and
 * removals alike [measured 2026-09-02, ai-tmp/probe_inherits.py]. The scratch
 * is cleared rather than drained because this module owns its entire compiled
 * state; caller spaces always take the atom-wise path above. Analysis is
 * registered before the photograph because a rollback is engine-wide.
 */
export function isolated<T>(
  engine: MeTTa,
  base: Space,
  body: (scratch: Space, unphotographed: readonly string[]) => T,
): T {
  registerAnalysis(engine);
  if (isScratch(base.name)) return body(base, []);

  // What the photograph could not cover reaches the body, because a space this
  // run cannot see is a space it cannot promise to put back.
  const notes: string[] = [];
  const before = photograph(engine, [base], notes);
  const held = before.get(base.name)?.atoms ?? ownedAtoms(engine, base);
  const name = takeScratch(engine);
  const scratch = engine.space(name);
  return withCleanup(
    () => {
      rebuildScratch(scratch, held.map((atom) => rehome(atom, base, scratch)));
      return body(scratch, notes);
    },
    () => {
      const errors: unknown[] = [];
      try {
        rebuildScratch(scratch, []);
      } catch (error) {
        errors.push(error);
      }
      try {
        develop(engine, before);
      } catch (error) {
        errors.push(error);
      }
      giveScratch(engine, name);
      throwCleanupErrors(errors, "could not close an isolated reduction run");
    },
  );
}

/**
 * Run one evidence channel and restore all space content in a `finally` path.
 *
 * A transaction cannot accept the host callback used here, and a world only
 * journals reads made through its own async match door. The same isolation is
 * therefore used for every channel; there is no syntax-derived approximation
 * of Python's unavailable `effect_plan` decision.
 */
export function restored<T>(engine: MeTTa, working: Space, body: () => T): T {
  registerAnalysis(engine);
  if (working.name === BUILTIN_SPACE || working.name === ANALYSIS_SPACE) {
    throw new Error(`refusing to run a reduction channel in infrastructure space ${working.name}`);
  }
  const before = photograph(engine, [working]);
  const scratchAtoms = isScratch(working.name) ? ownedAtoms(engine, working) : null;
  return withCleanup(body, () => {
    const errors: unknown[] = [];
    if (scratchAtoms !== null) {
      try {
        rebuildScratch(working, scratchAtoms);
      } catch (error) {
        errors.push(error);
      }
    }
    try {
      develop(engine, before);
    } catch (error) {
      errors.push(error);
    }
    throwCleanupErrors(errors, "could not restore a reduction evidence channel");
  });
}

/**
 * The synchronous form of `Space.solve`, preserving its engine-side binder.
 *
 * The `quote` is an evaluation barrier. Without it a tuple-shaped binding row
 * is itself reduced on the way out. This mirrors TSMeTTa's public async
 * implementation rather than replacing the engine's flat-tail matching with
 * host unification.
 */
export function solveSync(
  engine: MeTTa,
  space: Space,
  pattern: Atom,
  subject: Atom,
): Row[] {
  const left = termVars(pattern);
  const leftNames = new Set(left.map((variable) => variable.name));
  const columns = [
    ...left,
    ...termVars(subject).filter((variable) => !leftNames.has(variable.name)),
  ];
  if (columns.length === 0) {
    throw new MettaError("solve needs at least one variable in its pattern or its subject");
  }
  const query = exprOf([
    sym("let"),
    pattern,
    subject,
    exprOf([sym("quote"), exprOf(columns)]),
  ]);
  const found: Row[] = [];
  for (const row of engine.evalStatus(query, space)) {
    if (row.status !== "value") continue;
    const answer = row.answer;
    if (!(answer instanceof Expression)) {
      throw new WireError(`a binding row came back as ${answer.text}, which is not a tuple`);
    }
    if (answer.items.length !== columns.length) {
      throw new WireError(
        `a binding row came back with ${String(answer.items.length)} columns where ` +
          `the pattern has ${String(columns.length)}`,
      );
    }
    const bindings: Row = {};
    columns.forEach((variable, index) => {
      bindings[variable.name] = answer.items[index] as Atom;
    });
    found.push(bindings);
  }
  return found;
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

// The tracer's own teardown, made tolerant of a wrapper it can no longer take
// off. `tracer.pl` ends a session by unwrapping every predicate it wrapped and
// then retracting its state, and `metta_trace_unwrap/1` catches an ERROR but
// not a failure: `unwrap_predicate/2` fails for a predicate the traced program
// abolished, `maplist/2` stops there, and `retractall(metta_trace_session)`
// never runs. Every later trace in the process then refuses with
// `metta_trace_source/3: No permission to trace evaluation 'nested'`, so a
// program whose second call removed its own equations lost the trace detail of
// every call after it. Measured on
// `ch04/04-01/06-spaces_removeallatoms.metta`, where `!(remove-all-atoms
// &self)` leaves 12 wrappers and the session armed; the same program under
// pymetta ends with `session=no wrapped=0`
// [measured 2026-09-05, ai-tmp/port/trace-leak8.mjs and
// ai-tmp/port/trace_leak_py2.py]. Unwrapping first and then calling the
// engine's own `metta_trace_end` leaves the state to the engine and only adds
// the tolerance; it is idempotent and costs one crossing on a clean engine
// [measured 2026-09-05, ai-tmp/port/disarm.mjs].
// [source: engine/tracer.pl:108 metta_trace_unwrap/1 and :275
// metta_trace_end_unlocked/0, in the PeTTa checkout at METTA_PATH;
// commit=8f853f992a4c732eca39de34ff0a3dfe161508dd of that repository]
const TRACER_TEARDOWN =
  "ignore(( forall(catch(tracer:metta_trace_wrapped(T), _, fail), " +
  "ignore(catch(unwrap_predicate(T, metta_tracer), _, true))), " +
  "catch(retractall(tracer:metta_trace_wrapped(_)), _, true), " +
  "catch(tracer:metta_trace_end, _, true) ))";

/**
 * Trace one already-built query synchronously in the supplied space.
 *
 * TSMeTTa exposes tracing only for SOURCE, so the atom must be rendered and
 * read again. A live host reference and any other atom without a lossless
 * source spelling cannot cross this door; its caller must record that trace as
 * unavailable rather than invent events. Returning the engine's Trace object
 * directly preserves `stopped` and `truncated` on its array of events.
 *
 * The tracer is put back whatever the trace did, because the engine's own
 * teardown can leave it armed; see `TRACER_TEARDOWN`.
 */
export function traceSync(
  engine: MeTTa,
  space: Space,
  query: Atom,
  maxEvents = 10_000,
): Trace {
  try {
    return engine.trace(`!${engine.text(query)}`, { space, maxEvents });
  } finally {
    engine.engine.once(TRACER_TEARDOWN);
  }
}

/**
 * Run one analysis channel under the engine's inference budget.
 *
 * The budget belongs to the CHANNEL and not to the restoration that follows
 * it. Putting the whole analysis inside one scope charged the restoration to
 * it as well, and a restoration is engine work in its own right: clearing a
 * scratch holding the fingertree library costs more than the 2,000,000
 * inferences the analysis is allowed, and clearing a 40-atom space costs more
 * than 1,000 [measured 2026-09-05, ai-tmp/port/clearcost.mjs]. So the scratch
 * rebuild raised `InferenceLimitError`, `withCleanup` bundled that with
 * whatever the channel had said, and a call that should have lost one
 * channel's detail lost the whole call: 33 of them over the corpus
 * [measured 2026-09-05, ai-tmp/port/cleanup-why2.mjs and
 * ai-tmp/port/fidelity.py]. Each job started inside the scope gets the whole
 * count, which is what the engine's `inferences` scope means.
 */
export function bounded<T>(engine: MeTTa, inferences: number, body: () => T): T {
  const scope = engine.limits({ inferences });
  try {
    return body();
  } finally {
    scope.release();
  }
}
