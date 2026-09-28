/**
 * Purpose: derive the example coverage obligation from TSMeTTa's public language surface.
 * Assumes: the caller supplies a fresh engine, before importing optional packages or registering operations.
 * [source 2026-09-29T01:04:43+10:00: test/example-coverage.test.ts opens its engine before publicOperations]
 * Guarantees: publicOperations reads PUBLIC visibility rows from MeTTa.catalog; sourceHeads
 *   reads expression heads from the engine's reader, so comments and strings cannot claim coverage.
 * [source 2026-09-28T22:54:51+10:00: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/spaces/catalog.pl metta_publish_builtin_visibility]
 * Decides: the boot-loaded public vocabulary is the standard-library obligation;
 *   optional Library Pack packages are separate imports, and INTERNAL operations are implementation details.
 * [source 2026-09-29T01:04:43+10:00: examples/README.md coverage scope and publicOperations visibility filter]
 */
import { Expression, Sym, byCodePoint, type Atom, type MeTTa } from "tsmetta";

/** Registered builtins, prelude operations and translator forms, as the engine publishes them. */
export async function publicOperations(engine: MeTTa): Promise<string[]> {
  const names = new Set<string>();
  for (const atom of await engine.catalog.atoms()) {
    if (atom instanceof Expression && String(atom.items[0]) === "visibility" &&
        String(atom.items[2]) === "PUBLIC") names.add(String(atom.items[1]));
  }
  if (names.size === 0) throw new Error("TSMeTTa published no PUBLIC operations");
  return [...names].sort(byCodePoint);
}

/** Syntactic operation occurrences, including bodies and unevaluated arguments, but never prose. */
export function sourceHeads(engine: MeTTa, source: string): Set<string> {
  const pending: Atom[] = engine.forms(source).map(({ atom }) => atom);
  const names = new Set<string>();
  // Time: Θ(N) atom visits. Space: O(N), N = number of atoms the reader returns.
  while (pending.length > 0) {
    const atom = pending.pop()!;
    if (!(atom instanceof Expression)) continue;
    const head = atom.items[0];
    if (head instanceof Sym) names.add(String(head));
    for (const child of atom.items) pending.push(child);
  }
  return names;
}

export interface CoverCandidate {
  readonly id: string;
  readonly operations: ReadonlySet<string>;
  readonly cost: number;
}

/** Missing witnesses, in engine order. Time: O(E+U), E = candidate occurrences, U = operations. */
export function uncoveredOperations(operations: Iterable<string>, candidates: readonly Pick<CoverCandidate, "operations">[]): string[] {
  const covered = new Set(candidates.flatMap((one) => [...one.operations]));
  return [...operations].filter((operation) => !covered.has(operation));
}

/**
 * Weighted greedy set cover, with stable identifiers breaking equal ratios.
 * A corpus input covers its observed features just as afl-cmin's trace covers tuples:
 * https://github.com/google/AFL/blob/61037103ae3722c8060ff7082994836a794f978e/afl-cmin#L347-L368
 * This returns a cover, not a claim of a minimum-cardinality solution.
 * Time: O(P²U). Space: O(P+U), P = candidates, U = required operations.
 */
export function coverOperations<T extends CoverCandidate>(operations: Iterable<string>, candidates: readonly T[]): {
  readonly selected: readonly T[];
  readonly missing: readonly string[];
} {
  const missing = new Set(operations), remaining = new Set(candidates), selected: T[] = [];
  for (const one of candidates) {
    if (!(one.cost > 0) || !Number.isFinite(one.cost)) throw new RangeError(`${one.id}: cover cost must be finite and positive`);
  }
  while (missing.size > 0) {
    let best: T | undefined, gain = 0;
    for (const candidate of remaining) {
      let added = 0;
      for (const operation of missing) if (candidate.operations.has(operation)) added++;
      if (added > 0 && (best === undefined || added * best.cost > gain * candidate.cost ||
          (added * best.cost === gain * candidate.cost && byCodePoint(candidate.id, best.id) < 0))) {
        best = candidate; gain = added;
      }
    }
    if (best === undefined) break;
    remaining.delete(best); selected.push(best);
    for (const operation of best.operations) missing.delete(operation);
  }
  return { selected, missing: [...missing].sort(byCodePoint) };
}
