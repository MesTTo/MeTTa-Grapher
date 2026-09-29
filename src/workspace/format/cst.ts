// SPDX-FileCopyrightText: 2026 MesTTo
// SPDX-License-Identifier: MIT
//
/**
 * Purpose: read MeTTa source into the recovering concrete syntax tree the
 *   copied formatter (`./formatMetta.ts`) lays out: every node's syntactic kind
 *   and source span, an expression's children, a top-level `!`, the comments,
 *   and a diagnostic for each thing the reader could not close.
 * Assumes: the lexical rules are MeTTaScript's, the reader the formatter was
 *   written against. This file is its `cst.ts` with the helpers it imports from
 *   `parser.ts` and the number and constant rules of `standardTokenizer`,
 *   copied, with one change: a node carries its kind where the original built
 *   the atom it reads as, since the formatter reads kinds, spans and text and
 *   never an atom [source: MesTTo/MeTTaScript
 *   5252e560329d6c8268e581386d7544847748a288, packages/core/src/cst.ts,
 *   parser.ts (isWordBodyDelim, isBangQueryPrefixAt, readStringAt, MAX_DEPTH),
 *   runner.ts standardTokenizer and builtins.ts GROUNDED_CONSTANTS; copied with
 *   the author's leave, 2026-09-29].
 * Guarantees: `parseCst` never throws. On source it can read whole it reports
 *   no diagnostic, and every node's span is where its text stands; an unclosed
 *   `(`, an unexpected `)`, an unterminated string and nesting past MAX_DEPTH
 *   each become a diagnostic and a best-effort tree [tested 2026-09-29T21:31:02+10:00:
 *   test/format.test.ts, 33 of 33].
 * Decides: MAX_DEPTH, the nesting past which an expression is refused, is
 *   MeTTaScript's 4096, so the reader and the formatter agree on it.
 */

export interface Span {
  readonly start: number;
  readonly end: number;
}

/** What a node is, as the reader decides it: a `$` word is a variable, a numeric literal or constant a number. */
export type CstNodeKind = "expr" | "symbol" | "variable" | "string" | "number";

/** One node: its kind, its source range and, for an expression, its children and brackets. */
export interface SpannedNode {
  readonly kind: CstNodeKind;
  readonly span: Span;
  readonly children?: readonly SpannedNode[];
  readonly bang?: boolean;
  readonly bangSpan?: Span;
  readonly open?: Span;
  readonly close?: Span;
}

/** A `;` line comment's source range. */
export interface CstComment {
  readonly span: Span;
}

/** A place the reader could not read whole, with a stable code. */
export interface CstDiagnostic {
  readonly span: Span;
  readonly code: string;
  readonly message: string;
}

/** The whole parse: top-level nodes, the comments, and any recovery diagnostics. */
export interface Cst {
  readonly nodes: readonly SpannedNode[];
  readonly comments: readonly CstComment[];
  readonly diagnostics: readonly CstDiagnostic[];
}

/** The reader's word rules: which words read as numbers. */
export interface Tokenizer {
  readonly numeric: (word: string) => boolean;
}

const MAX_DEPTH = 4096;
/** MeTTaScript's standard tokenizer's integer, decimal and scientific literals, and its grounded constants. */
const NUMERIC = [/^[+-]?\d+$/, /^[+-]?\d+\.\d+$/, /^[+-]?\d+(\.\d+)?[eE][-+]?\d+$/, /^PI$/, /^EXP$/];

/** The tokenizer the formatter reads with. */
export function standardTokenizer(): Tokenizer {
  return { numeric: (word) => NUMERIC.some((pattern) => pattern.test(word)) };
}

const isWs = (c: string): boolean => /\s/.test(c);

/** Whether `c` ends a word that has read `word` so far. */
const isWordBodyDelim = (c: string, word: string): boolean => {
  if (c === "(" || c === ")" || isWs(c)) return true;
  if (c === ";") return !word.startsWith("$");
  if (c === '"') return word.length === 0;
  return false;
};

/** A top-level `!` is a query only as the exact `!` token; `!foo` is a symbol. */
function isBangQueryPrefixAt(s: string, pos: number): boolean {
  if (s[pos] !== "!") return false;
  const next = s[pos + 1];
  return next === undefined || next === "(" || next === ";" || isWs(next);
}

/** Where a `"` string starting at `start` ends, and whether a closing quote was found. */
function readStringAt(s: string, start: number): { end: number; terminated: boolean } {
  let pos = start + 1;
  while (pos < s.length && s[pos] !== '"') pos += s[pos] === "\\" && pos + 1 < s.length ? 2 : 1;
  const terminated = pos < s.length;
  return { end: terminated ? pos + 1 : pos, terminated };
}

function leafKind(word: string, tk: Tokenizer): CstNodeKind {
  if (word.startsWith("$")) return "variable";
  return tk.numeric(word) ? "number" : "symbol";
}

interface Frame {
  readonly openSpan: Span;
  readonly nodes: SpannedNode[];
}

/**
 * Parse a whole program into a recovering syntax tree. Never throws.
 *
 * Time: O(n) in the source's length, one pass with a stack as deep as the nesting.
 */
export function parseCst(src: string, tk: Tokenizer): Cst {
  const nodes: SpannedNode[] = [];
  const comments: CstComment[] = [];
  const diagnostics: CstDiagnostic[] = [];
  const stack: Frame[] = [];
  let bang: Span | null = null;
  let pos = 0;

  const emit = (node: SpannedNode): void => {
    const top = stack[stack.length - 1];
    if (top !== undefined) {
      top.nodes.push(node);
      return;
    }
    if (bang !== null) {
      nodes.push({ ...node, bang: true, bangSpan: bang });
      bang = null;
    } else {
      nodes.push(node);
    }
  };

  while (pos < src.length) {
    const ch = src[pos]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      pos++;
      continue;
    }
    if (ch === ";") {
      const start = pos;
      while (pos < src.length && src[pos] !== "\n") pos++;
      comments.push({ span: { start, end: pos } });
      continue;
    }
    if (ch === "(") {
      if (stack.length >= MAX_DEPTH) {
        diagnostics.push({ span: { start: pos, end: pos + 1 }, code: "syntax.nestingTooDeep", message: "MeTTa expression nesting too deep." });
        pos++;
        continue;
      }
      stack.push({ openSpan: { start: pos, end: pos + 1 }, nodes: [] });
      pos++;
      continue;
    }
    if (ch === ")") {
      const frame = stack.pop();
      if (frame === undefined) {
        diagnostics.push({ span: { start: pos, end: pos + 1 }, code: "syntax.unexpectedClose", message: "Unexpected closing delimiter ')'." });
        pos++;
        continue;
      }
      const close = { start: pos, end: pos + 1 };
      pos++;
      emit({ kind: "expr", span: { start: frame.openSpan.start, end: close.end }, children: frame.nodes, open: frame.openSpan, close });
      continue;
    }
    if (ch === '"') {
      const start = pos;
      const { end, terminated } = readStringAt(src, pos);
      pos = end;
      if (!terminated) diagnostics.push({ span: { start, end }, code: "syntax.unterminatedString", message: "Unterminated string literal." });
      emit({ kind: "string", span: { start, end } });
      continue;
    }
    // A top-level `!` prefixes the next form as a query; inside an expression it is a word character.
    if (ch === "!" && stack.length === 0 && bang === null && isBangQueryPrefixAt(src, pos)) {
      bang = { start: pos, end: pos + 1 };
      pos++;
      continue;
    }
    const start = pos;
    let word = "";
    while (pos < src.length && !isWordBodyDelim(src[pos]!, word)) {
      word += src[pos]!;
      pos++;
    }
    if (word.length === 0) {
      pos++;
      continue;
    }
    emit({ kind: leafKind(word, tk), span: { start, end: pos } });
  }

  // Close every still-open expression at the end, innermost first, each landing in its parent.
  while (stack.length > 0) {
    const frame = stack.pop()!;
    diagnostics.push({ span: frame.openSpan, code: "syntax.unclosedDelimiter", message: "Unclosed delimiter '('." });
    emit({ kind: "expr", span: { start: frame.openSpan.start, end: src.length }, children: frame.nodes, open: frame.openSpan });
  }
  // A dangling top-level `!` reads as an empty word, as MeTTaScript's plain reader reads it.
  if (bang !== null) nodes.push({ kind: "symbol", span: { start: bang.start, end: bang.end }, bang: true, bangSpan: bang });

  return { nodes, comments, diagnostics };
}
