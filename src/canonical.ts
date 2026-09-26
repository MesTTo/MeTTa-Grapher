/**
 * Purpose: take the engine's process-local numbering off a variable it named
 *   itself, while leaving every variable an author wrote alone.
 * Assumes: a variable the engine named spells `$_` followed by digits, and one
 *   an author wrote does not.
 * Guarantees: the same term renders the same way twice, in one process or two.
 */

import { Expression, Var, exprOf, variable, type Atom } from "tsmetta";
import { text } from "./engine.js";

const ENGINE_VARIABLE = /^_\d+$/;
const ENGINE_VARIABLE_TEXT = /\$_\d+/g;

/**
 * Whether this term holds a variable the ENGINE numbered.
 *
 * One pass that allocates nothing, so the common case -- a term with no machine
 * variable in it -- costs a walk rather than a rebuild. Rebuilding regardless
 * would allocate one node per node of every term drawn, and a term is as big as
 * a program makes it: a peano example's terms reach 2,500 deep.
 */
function engineNamed(atom: Atom): boolean {
  const stack: Atom[] = [atom];
  while (stack.length > 0) {
    const current = stack.pop() as Atom;
    if (current instanceof Expression) stack.push(...current.items);
    else if (current instanceof Var && ENGINE_VARIABLE.test(current.name)) return true;
  }
  return false;
}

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
 * Depth as DATA, because a term is as deep as a program makes it.
 */
export function canonicalAtom(atom: Atom): Atom {
  // Nothing to rename, so the atom IS its own canonical form.
  if (!engineNamed(atom)) return atom;
  const names = new Map<string, string>();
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
      rebuilt.set(
        current,
        exprOf(current.items.map((child) => rebuilt.get(child) as Atom)),
      );
    } else if (current instanceof Var && ENGINE_VARIABLE.test(current.name)) {
      let name = names.get(current.name);
      if (name === undefined) {
        name = `_${names.size}`;
        names.set(current.name, name);
      }
      rebuilt.set(current, variable(name));
    } else {
      rebuilt.set(current, current);
    }
  }
  return rebuilt.get(atom) as Atom;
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
