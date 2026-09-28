/**
 * Purpose: take the engine's process-local numbering off a variable it named
 *   itself, while leaving every variable an author wrote alone.
 * Assumes: an engine variable spells `$_` followed by digits, or the recorder's
 *   private `$_recorded` followed by digits, and one
 *   an author wrote does not [tested 2026-09-27T09:39:47+10:00:
 *   test/canonical.test.ts "the same program reads the same whatever the
 *   engine has counted", where TSMeTTa names a form's `$_` with digits].
 * Guarantees: the same term renders the same way twice, in one process or two
 *   [tested 2026-09-27T09:39:47+10:00: test/canonical.test.ts "canonicalAtom
 *   reads the same whatever numbers the engine gave its variables", 1,000
 *   generated terms].
 */

import { termVars, type Atom } from "tsmetta";
import { renameVariables } from "tsmetta/matching";
import { text } from "./engine.js";

const ENGINE_VARIABLE = /^_(?:recorded)?\d+$/;
const ENGINE_VARIABLE_TEXT = /\$_(?:recorded)?\d+/g;

/**
 * The same term with engine-named variables renumbered by first appearance.
 *
 * The engine numbers them from a counter that runs for the life of the process,
 * so the same form's `$_` reads `$_1` in a fresh engine and `$_62` once twenty
 * other forms have been read [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T4]. Neither number means
 * anything; what means something is which occurrences are the same variable,
 * and that is what first-appearance order keeps.
 *
 * TSMeTTa renames and rebuilds: `termVars` says whether the term holds an
 * engine-named variable at all, so a term with none is its own canonical form
 * and nothing is rebuilt, and `renameVariables` asks for each name in the order
 * the variables appear, which is the order they are numbered in. Both walk
 * without recursing, so a term is as deep as a program makes it; on a chain
 * 200,000 deep this takes 62 ms where the grapher's own rebuild took 123, and
 * on 5,000 generated terms, anonymous and underscored variables among them,
 * the two agree [measured 2026-09-27T09:38:03+10:00:
 * ai-tmp/ai-probe-renamers.mjs, against the rebuild's last build, 95f6354].
 * Time: O(N), N the term's nodes counted at every place they stand.
 */
export function canonicalAtom(atom: Atom): Atom {
  if (!termVars(atom).some((one) => ENGINE_VARIABLE.test(one.name))) return atom;
  const names = new Map<string, string>();
  return renameVariables(atom, (name) => {
    if (!ENGINE_VARIABLE.test(name)) return name;
    let renamed = names.get(name);
    if (renamed === undefined) {
      renamed = `_${names.size}`;
      names.set(name, renamed);
    }
    return renamed;
  });
}

/** The same, for a variable the engine named inside diagnostic text. */
export function canonicalText(text: string): string {
  const names = new Map<string, string>();
  return text.replace(ENGINE_VARIABLE_TEXT, (original) => {
    let name = names.get(original);
    if (name === undefined) {
      name = `$_${names.size}`;
      names.set(original, name);
    }
    return name;
  });
}

/**
 * One atom's stable text, with the engine's own variable numbering taken off.
 *
 * The identity two terms are compared by everywhere: `$_123` and `$_456` are
 * the same variable written twice, so a term holding one has to render the same
 * way in one process as in another before anything can ask whether two terms
 * are the same term.
 */
export function atomKey(atom: Atom): string {
  return text(canonicalAtom(atom));
}
