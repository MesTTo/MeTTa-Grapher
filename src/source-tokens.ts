/**
 * Purpose: split displayed MeTTa text into words, strings, comments and brackets.
 * Guarantees: tokens reproduce every character in order, including incomplete
 * strings; each traversal owns its regular-expression cursor.
 * [source 2026-09-29T13:45:16+10:00: src/source-tokens.ts:sourceTokens;
 * f6efccd:src/workspace/syntax.ts:TOKEN, the existing display lexer]
 */
export interface SourceToken {
  readonly text: string;
  readonly kind: "word" | "string" | "comment" | "bracket" | "space";
}

// The editor's MeTTaLSP-derived pattern: comments consume their line and quoted
// strings consume escaped quotes before a word or bracket can be considered.
// This is display tokenisation; TSMeTTa remains the program and type reader.
// [source 2026-09-29T13:45:16+10:00: f6efccd:src/workspace/syntax.ts:TOKEN]
const TOKEN =
  /(?<comment>;[^\n]*)|(?<string>"(?:\\.|[^"\\])*"?)|(?<word>[^\s()[\]{}";]+)|(?<bracket>[()[\]{}])/gu;

/** Time: Θ(L) for L source characters. Space: one yielded token and its text. */
export function* sourceTokens(source: string): Generator<SourceToken> {
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    if (match.index > last) yield { text: source.slice(last, match.index), kind: "space" };
    const groups = match.groups!;
    const kind = groups["comment"] !== undefined ? "comment"
      : groups["string"] !== undefined ? "string"
      : groups["bracket"] !== undefined ? "bracket" : "word";
    yield { text: match[0], kind };
    last = match.index + match[0].length;
  }
  if (last < source.length) yield { text: source.slice(last), kind: "space" };
}
