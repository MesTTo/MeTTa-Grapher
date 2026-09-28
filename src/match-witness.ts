/**
 * Purpose: locate structural clashes and repeated-variable occurrences after
 *   the engine has decided a match's verdict.
 * Guarantees: `apart` removes variable equalities across every occurrence;
 *   witnesses never decide whether unification succeeds [source
 *   2026-09-28T22:42:59+10:00: src/reduce-walk.ts `readMatch`].
 */
import { Expression, Var, mapTerm, variable, type Atom } from "tsmetta";
import { atomKey } from "./canonical.js";
import type { AtomPath } from "./reduce-model.js";

/** Rename each occurrence independently, including repeated interned subterms.
 * Time and space: O(n), n = occurrences in both trees.
 */
export function apart(atoms: readonly Atom[]): Atom[] {
  let serial = 0;
  // TSMeTTa 0.0.1-alpha.2 mapTerm visits occurrences, without interning a
  // transformation's result by its input node (dist/atom.js mapTerm).
  return atoms.map(atom => mapTerm(atom, leaf => leaf instanceof Var ? variable(`bagOccurrence${serial++}`) : leaf));
}

/** First constant or shape clash, in document order; variables decide nothing.
 * Time: O(n), n = shared tree occurrences. Space: O(n) pending paths.
 */
export function clash(pattern: Atom, atom: Atom): AtomPath[] {
  const pending: { pattern: Atom; atom: Atom; path: AtomPath }[] = [{ pattern, atom, path: [] }];
  while (pending.length > 0) {
    const one = pending.pop()!;
    if (one.pattern instanceof Var || one.atom instanceof Var) continue;
    if (one.pattern instanceof Expression && one.atom instanceof Expression && one.pattern.items.length === one.atom.items.length) {
      for (let i = one.pattern.items.length - 1; i >= 0; i -= 1) {
        pending.push({ pattern: one.pattern.items[i]!, atom: one.atom.items[i]!, path: [...one.path, i] });
      }
    } else if (atomKey(one.pattern) !== atomKey(one.atom)) return [one.path];
  }
  return [];
}

/** All occurrences tied by a repeated variable on either side of a near miss.
 * Time and space: O(n + p), n = tree occurrences, p = emitted path indices.
 */
export function ties(atoms: readonly Atom[]): AtomPath[] {
  const paths = new Map<string, AtomPath>();
  for (const atom of atoms) {
    const variables = new Map<string, AtomPath[]>();
    const pending: { atom: Atom; path: AtomPath }[] = [{ atom, path: [] }];
    while (pending.length > 0) {
      const one = pending.pop()!;
      if (one.atom instanceof Var) {
        const group = variables.get(one.atom.name) ?? [];
        group.push(one.path);
        variables.set(one.atom.name, group);
      } else if (one.atom instanceof Expression) {
        for (let i = one.atom.items.length - 1; i >= 0; i -= 1) pending.push({ atom: one.atom.items[i]!, path: [...one.path, i] });
      }
    }
    for (const group of variables.values()) if (group.length > 1) {
      for (const path of group) paths.set(path.join(), path);
    }
  }
  return [...paths.values()];
}
