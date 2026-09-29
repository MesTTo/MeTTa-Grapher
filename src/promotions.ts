/**
 * Purpose: identify whole values recorded as moving from inside a redex into
 *   that redex's place, for both drawing lanes.
 * Guarantees: computed answers and cross-cell rule bodies are excluded; no
 *   spelling or drawn shape supplies correspondence [source
 *   2026-09-29T22:14:46+10:00: src/regions.ts stepCarries and
 *   docs/journal/2026-09-29-values-rise.md].
 */
import type { AtomPath, ReductionFrame } from "./reduce-model.js";
import { cellsOf, stepCarries } from "./regions.js";

export interface Promotion {
  readonly cell: string;
  readonly redex: AtomPath;
  readonly value: AtomPath;
}

/** Recorded whole carries into the redex, strictly from inside the same cell.
 * Time/space: the stepCarries traversal plus O(R + C d), R redexes, C carries,
 * d their path length. Callers also check their retained drawing identities.
 */
export function promotionsOf(before: ReductionFrame | undefined, after: ReductionFrame): Promotion[] {
  const cells = cellsOf(after), offset = after.focus?.[0] ?? 0;
  const redexes = new Set(after.redexes.map(([head, at]) => JSON.stringify([cells[offset + head], at])));
  return stepCarries(before, after).flatMap(([fromCell, from, cell, at, whole]) =>
    whole && fromCell === cell && from.length > at.length && at.every((part, i) => from[i] === part) &&
      redexes.has(JSON.stringify([cell, at])) ? [{ cell, redex: at, value: from }] : []);
}
