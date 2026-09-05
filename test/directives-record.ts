/**
 * Purpose: draw every visual directive in `fixtures/directive-cases.json` and
 *   say what came out, in one shape, so the test and the probe ask for exactly
 *   the same things.
 * Assumes: a booted engine, because each directive is named as MeTTa source.
 * Guarantees: the shape here is the shape of `fixtures/directive-expected.json`,
 *   which is what the Python answered.
 */

import { readFileSync } from "node:fs";
import type { Atom, MeTTa } from "metta-node";
import { graphSvg } from "../src/graph.js";
import { parseProgramTops } from "../src/serialize.js";

export interface Cases {
  readonly program: string;
  readonly directives: readonly string[];
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

export const CASES = read("./fixtures/directive-cases.json") as Cases;
export const EXPECTED = read("./fixtures/directive-expected.json") as Record<
  string,
  { error: string | null; svg?: string }
>;

/** What each directive draws, or the message it was refused with. */
export function directiveAnswers(
  engine: MeTTa,
  atoms: readonly Atom[],
): Record<string, { error: string | null; svg?: string }> {
  const out: Record<string, { error: string | null; svg?: string }> = {};
  for (const source of CASES.directives) {
    const directive = parseProgramTops(engine, source)[0];
    try {
      if (directive === undefined) throw new RangeError("no directive in that source");
      out[source] = { error: null, svg: graphSvg(atoms, { directives: [directive.atom] }) };
    } catch (error) {
      out[source] = { error: (error as Error).message };
    }
  }
  return out;
}

/** The program every directive is drawn against, parsed. */
export function directiveProgram(engine: MeTTa): Atom[] {
  return parseProgramTops(engine, CASES.program).map((form) => form.atom);
}
