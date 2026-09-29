/**
 * Purpose: lay a program's source out with the author's formatter while TSMeTTa
 *   stays the judge of what the source means.
 * Assumes: `formatMetta` changes only the whitespace between tokens and moves
 *   comments; it reads the source with MeTTaScript's lexical rules (./cst.ts),
 *   which the engine's own reader could read differently at an edge.
 * Guarantees: `formatSource` answers the formatted source only when the
 *   engine's reader (`MeTTa.forms`) reads the same forms from it, each of the
 *   same kind and the same atom once the variables the engine named itself are
 *   renumbered (`canonicalAtom`), in the same order, and answers the source
 *   unchanged otherwise, including when the engine's reader refuses either
 *   (`ERR_METTA_ENGINE`, as `parseLeaf` in src/serialize.ts reads it) [tested
 *   2026-09-29T21:31:02+10:00: test/format.test.ts, 33 of 33].
 * Fails when: any other error rises from the engine, which is rethrown rather
 *   than hidden behind an unformatted source; and a layout moving a comment
 *   where the engine reads code is not caught here, since forms never see
 *   comments, but by the formatter's own comment tests.
 */
import type { MeTTa } from "tsmetta";
import { canonicalAtom } from "../../canonical.js";
import { text } from "../../engine.js";
import { formatMetta } from "./formatMetta.js";

/**
 * The forms the engine reads from some source: each one's kind and atom, in
 * order. The reader numbers each anonymous `$_` from a counter that runs on
 * across reads, so the atom is taken as `canonicalAtom` gives it, the author's
 * variables untouched [measured 2026-09-29T21:26:35+10:00: test/format.test.ts,
 * a catalog lesson's `$_2` read again as `$_1`].
 */
function program(engine: MeTTa, source: string): string[] {
  return engine.forms(source).map((form) => `${form.kind} ${text(canonicalAtom(form.atom))}`);
}

/**
 * The source laid out by `layout`, or the source itself when the engine reads a
 * different program from the laid-out text or cannot read it at all.
 *
 * Time: two engine reads of the source, each linear in its length.
 */
export function formatSource(engine: MeTTa, source: string, layout: (source: string) => string = formatMetta): string {
  const formatted = layout(source);
  if (formatted === source) return source;
  let before: string[], after: string[];
  try {
    before = program(engine, source);
    after = program(engine, formatted);
  } catch (error) {
    // Only a source the reader could not read. Anything else is this package
    // being wrong, and answering the source unformatted would say nothing.
    if ((error as { code?: string }).code !== "ERR_METTA_ENGINE") throw error;
    return source;
  }
  return before.length === after.length && before.every((form, index) => form === after[index]) ? formatted : source;
}
