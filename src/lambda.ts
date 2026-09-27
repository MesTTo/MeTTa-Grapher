/**
 * Purpose: say whether an atom is a lambda form, `(|-> Params Body)`, the one
 *   test the walk, the closure table and the drawings share.
 * Assumes: TSMeTTa writes a lambda with the head `|->`, its parameters and its
 *   body [source 2026-09-28T01:19:59+10:00: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/translator/special_forms.pl line 970,
 *   `translate_special_dl('|->', [Args, Body0], ...)`].
 * Guarantees: nothing here reaches the engine or a Node API, so the browser
 *   bundle may import it [source 2026-09-28T01:19:59+10:00:
 *   tools/bundle-browser.mjs, which refuses to write a bundle whose inputs a
 *   browser cannot hold].
 */

import { Expression, Sym, type Atom } from "tsmetta";

/** Whether an atom is a lambda form, `(|-> Params Body)`. */
export function isLambda(atom: Atom): atom is Expression {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return false;
  const head = atom.items[0];
  return head instanceof Sym && head.name === "|->";
}
