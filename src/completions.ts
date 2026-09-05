/**
 * Purpose: rank what a name being typed in the editor could become, from
 *   MeTTa's common forms, the graph on screen, and the symbols a space holds.
 * Assumes: a space is asked through the engine's ordinary reading door rather
 *   than through anything hidden.
 * Guarantees: an exact match ranks above a prefix, a prefix above a substring,
 *   and a substring above a subsequence; ties go to the shorter name and then
 *   to the alphabet, so the same prefix answers the same list every time.
 */

import { Expression, Sym, type Atom, type MeTTa } from "metta-node";
import { storedAtoms, text } from "./engine.js";

/** The forms a MeTTa program reaches for most, offered before anything else. */
export const STDLIB: readonly string[] = [
  "if", "case", "let", "let*", "match", "superpose", "collapse", "empty",
  "unify", "quote", "sealed", "car-atom", "cdr-atom", "cons-atom",
  "decons-atom", "get-type", "get-metatype", "assertEqual",
  "assertAlphaEqual", "add-atom", "remove-atom", "bind!", "new-space", "&self",
  "+", "-", "*", "/", "%", "==", "!=", "<", ">", "<=", ">=", "and", "or", "not",
];

/** Every symbol named anywhere inside one atom. */
function atomSymbols(atom: Atom): Set<string> {
  const names = new Set<string>();
  const stack: Atom[] = [atom];
  while (stack.length > 0) {
    const current = stack.pop() as Atom;
    if (current instanceof Sym) names.add(text(current));
    else if (current instanceof Expression) {
      for (let at = current.items.length - 1; at >= 0; at -= 1) {
        stack.push(current.items[at] as Atom);
      }
    }
  }
  return names;
}

/** Every symbol the atoms of one space name. */
export function knownSymbols(engine: MeTTa, space: string): Set<string> {
  const names = new Set<string>();
  for (const atom of storedAtoms(engine, space)) {
    for (const name of atomSymbols(atom)) names.add(name);
  }
  return names;
}

/** Whether every character of `query` appears in `name`, in order. */
function isSubsequence(query: string, name: string): boolean {
  let position = 0;
  for (const character of name) {
    if (position < query.length && character === query[position]) position += 1;
  }
  return position === query.length;
}

function matchScore(name: string, query: string): number {
  if (name === query) return 100;
  if (name.startsWith(query)) return 80;
  if (name.includes(query)) return 50;
  return isSubsequence(query, name) ? 20 : 0;
}

/** What a caller may offer beyond the standard forms. */
export interface CompletionSource {
  /** Names the caller already knows, such as the ones the graph is holding. */
  names?: Iterable<string>;
  /** A space to read the stored symbols out of. */
  space?: { engine: MeTTa; name: string };
  limit?: number;
}

/** Exact, then prefix, then substring, then subsequence matches. */
export function completionsFor(prefix: string, source: CompletionSource = {}): string[] {
  const limit = source.limit ?? 9;
  if (!Number.isInteger(limit) || limit < 0) {
    throw new RangeError("completion limit must be a non-negative integer");
  }
  const query = prefix.toLowerCase();
  if (query === "" || limit === 0) return [];
  const pool = new Set(STDLIB);
  for (const name of source.names ?? []) pool.add(name);
  if (source.space !== undefined) {
    for (const name of knownSymbols(source.space.engine, source.space.name)) {
      pool.add(name);
    }
  }
  return [...pool]
    .map((candidate) => [candidate, matchScore(candidate.toLowerCase(), query)] as const)
    .filter(([, score]) => score > 0)
    .sort(
      ([leftName, leftScore], [rightName, rightScore]) =>
        rightScore - leftScore ||
        leftName.length - rightName.length ||
        (leftName < rightName ? -1 : leftName > rightName ? 1 : 0),
    )
    .slice(0, limit)
    .map(([candidate]) => candidate);
}
