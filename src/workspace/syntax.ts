/**
 * Purpose: split MeTTa source into the pieces a reader sees as one thing, and
 *   say what each piece IS, so the text of a program can be coloured the way
 *   the drawing of it is.
 * Guarantees: every character of the source comes back exactly once, in order,
 *   so joining the pieces reproduces the source. A piece is never empty.
 * [tested 2026-09-29T13:49:11+10:00: test/workspace.test.ts
 *   "the pieces put the source back together, whatever it says"]
 * Decides: what a name IS comes from `roleOf`, the same answer the drawing
 *   uses, so `if` is the yellow it is drawn in and `+` is the red, and a name
 *   the program writes equations for is a function exactly as the picture draws
 *   it. Only the shapes a role cannot describe are decided here: a comment, and
 *   the brackets that hold a form together, which carry their nesting depth so
 *   a reader can see the layers.
 * [source 2026-09-29T13:45:16+10:00: src/source-tokens.ts:sourceTokens;
 *   src/color.ts:roleOf; src/workspace/syntax.ts:pieces]
 */

import { roleOf, type NodeRole } from "../color.js";
import { sourceTokens, type SourceToken } from "../source-tokens.js";

/** What a piece of source is. A role, or one of the two the palette has no name for. */
export type Ink = NodeRole | "comment" | "bracket";

/** One run of source, and what it is. */
export interface Piece {
  readonly text: string;
  readonly ink: Ink;
  /**
   * How deeply nested this piece is, counting from zero at the top level.
   *
   * A bracket's own depth is the depth of what it encloses, so an opening and
   * its closing partner carry the same number and can be drawn the same
   * colour. That is what makes a rainbow readable: the pair is the thing being
   * matched, not the character.
   */
  readonly depth: number;
}

/**
 * Source, split into what it is made of.
 *
 * Whitespace comes back as its own piece rather than being dropped, because the
 * caller is painting the source and a program's shape is most of how it reads.
 */
export function pieces(source: string, functions: ReadonlySet<string> = new Set()): Piece[] {
  const found: Piece[] = [];
  let depth = 0;
  for (const token of sourceTokens(source)) {
    const { text } = token;
    const ink = inkOf(token, functions);
    // A closing bracket belongs to the level it closes, not to the one outside
    // it, so a pair carries one number and is drawn one colour.
    if (ink === "bracket" && ")]}".includes(text)) depth = Math.max(0, depth - 1);
    found.push({ text, ink, depth });
    if (ink === "bracket" && "([{".includes(text)) depth += 1;
  }
  return found;
}

/**
 * What one matched piece is.
 *
 * A word asks `roleOf`, which reads the engine's own head surface and its
 * reader's own idea of a literal. Everything it cannot place is a symbol, and a
 * symbol is what the palette draws a name as.
 */
function inkOf(
  { kind, text }: SourceToken,
  functions: ReadonlySet<string>,
): Ink {
  if (kind === "space") return "symbol";
  if (kind !== "word") return kind;
  const role = roleOf(text);
  // A name the program writes equations for is a FUNCTION, which is a thing it
  // can DO rather than a thing it holds. `graph.ts` decides the same way for
  // the same reason, and without it `fact` read as a plain grey symbol in the
  // text while it was drawn purple in the picture [reported 2026-09-06].
  return role === "symbol" && functions.has(text) ? "function" : role;
}
