/**
 * Purpose: run synchronous reduction-analysis channels over a private program
 *   space, then put every caller-owned engine space back as it was found.
 * Assumes: analysis.register can install the engine-facing matcher before a
 *   photograph is taken; reduction channels are synchronous; `storedAtoms`
 *   reads only atoms owned by the named space rather than inherited atoms.
 * Guarantees: caller-owned spaces are restored atom by atom and are never
 *   cleared; spaces a callback creates are released; `&self` and the base
 *   handle in copied terms are rebound to the scratch that executes them; and
 *   solve, derivation, and trace results retain engine order.
 * Fails when: a registered space cannot be enumerated or restored, or when
 *   `traceSync` receives an atom without a lossless MeTTa source spelling.
 * Owns resources: cleared, reusable `&pettagrapher-scratch-*` spaces for each
 *   live MeTTa surface. The engine releases them when it is disposed.
 * Guarded by: JavaScript run-to-completion. A scratch name is removed from its
 *   engine-local free list before user code can re-enter this module.
 * Decides: every evidence channel uses photograph-and-restore isolation. This
 *   wasm engine has no concurrency capability or `effect_plan`, so guessing a
 *   different isolation mode from a head's spelling would claim knowledge the
 *   engine did not provide.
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
} from "metta-node";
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

/** Whether a space belongs to the engine or this module rather than a program. */
function isInfrastructure(name: string): boolean {
  return name === BUILTIN_SPACE || name === ANALYSIS_SPACE || isScratch(name);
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

function snapshot(engine: MeTTa, space: Space): SpaceSnapshot {
  return {
    identity: space.handle,
    name: space.name,
    digest: digestOrNull(space),
    atoms: storedAtoms(engine, space.name),
  };
}

/** What every caller-owned registered space is holding. */
function photograph(
  engine: MeTTa,
  required: readonly Space[] = [],
): Map<string, SpaceSnapshot> {
  const held = new Map<string, SpaceSnapshot>();
  for (const identity of engine.spaces()) {
    const space = engine.space(identity);
    if (!isInfrastructure(space.name)) held.set(space.name, snapshot(engine, space));
  }
  // `spaces()` is the engine registry rather than the surface's handle cache.
  // Include an explicit caller space even if it has not stored its first atom.
  for (const space of required) {
    if (!isInfrastructure(space.name) && !held.has(space.name)) {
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
  return sameAtoms(storedAtoms(engine, space.name), before.atoms);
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
 */
export function emptied(engine: MeTTa, space: Space): void {
  for (;;) {
    const held = storedAtoms(engine, space.name);
    if (held.length === 0) return;
    for (const atom of held) space.delete(atom);
    const left = storedAtoms(engine, space.name);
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

function restoreSnapshot(engine: MeTTa, before: SpaceSnapshot): void {
  const space = engine.space(before.identity);
  if (!unchanged(engine, space, before)) reseed(engine, space, before.atoms);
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
  let pending = [...engine.spaces()]
    .map((identity) => engine.space(identity))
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
 * metta-node rewrites `&self` only while reading SOURCE. Passing an already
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
  body: (scratch: Space) => T,
): T {
  registerAnalysis(engine);
  if (isScratch(base.name)) return body(base);

  const before = photograph(engine, [base]);
  const held = before.get(base.name)?.atoms ?? storedAtoms(engine, base.name);
  const name = takeScratch(engine);
  const scratch = engine.space(name);
  return withCleanup(
    () => {
      rebuildScratch(scratch, held.map((atom) => rehome(atom, base, scratch)));
      return body(scratch);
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
  const scratchAtoms = isScratch(working.name) ? storedAtoms(engine, working.name) : null;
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
 * is itself reduced on the way out. This mirrors metta-node's public async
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
 * command and `derivationOf` is metta-node's public tree decoder. A positive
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
 * metta-node exposes tracing only for SOURCE, so the atom must be rendered and
 * read again. A live host reference and any other atom without a lossless
 * source spelling cannot cross this door; its caller must record that trace as
 * unavailable rather than invent events. Returning the engine's Trace object
 * directly preserves `stopped` and `truncated` on its array of events.
 */
export function traceSync(
  engine: MeTTa,
  space: Space,
  query: Atom,
  maxEvents = 10_000,
): Trace {
  return engine.trace(`!${engine.text(query)}`, { space, maxEvents });
}
