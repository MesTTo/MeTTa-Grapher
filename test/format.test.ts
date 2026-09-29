/**
 * Purpose: hold the copied formatter (src/workspace/format/) to its author's own
 *   tests and to the grapher's reader. The layout cases and properties are
 *   MesTTo/MeTTa-LSP's, ported from vitest to node:test, with meaning judged by
 *   TSMeTTa's reader where the originals asked MeTTaScript's [source:
 *   MesTTo/MeTTa-LSP 657a4eeeea0a29dffcecbae05d7f19c18eaee8a8,
 *   src/formatter/__tests__/doc.test.ts, formatMetta.test.ts,
 *   formatMetta.property.test.ts and src/__fixtures__/mettaProgramArb.ts,
 *   copied with the author's leave]; the parser's recovery cases, the guard in
 *   `formatSource`, and the catalog case are the grapher's.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import type { MeTTa } from "tsmetta";
import { canonicalAtom } from "../src/canonical.js";
import { open, text } from "../src/engine.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { parseCst, standardTokenizer } from "../src/workspace/format/cst.js";
import { concat, group, hardline, line, nest, render, softline, text as docText } from "../src/workspace/format/doc.js";
import { formatMetta } from "../src/workspace/format/formatMetta.js";
import { formatSource } from "../src/workspace/format/source.js";

let engine: MeTTa;
before(async () => { engine = await open(); });
after(() => engine.dispose());

/** The forms TSMeTTa reads from some source, each as its kind and canonical atom: what the program is. */
const program = (source: string): string[] => engine.forms(source).map((form) => `${form.kind} ${text(canonicalAtom(form.atom))}`);
const tk = standardTokenizer();
const parsesClean = (src: string): boolean => parseCst(src, tk).diagnostics.length === 0;

// Random MeTTa programs, MeTTa-LSP's generators [source: src/__fixtures__/mettaProgramArb.ts at 657a4ee].
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const SYMBOL_TAIL = `${LETTERS}0123456789-_`;
const symbolArb = fc
  .tuple(fc.constantFrom(...LETTERS.split("")), fc.array(fc.constantFrom(...SYMBOL_TAIL.split("")), { maxLength: 5 }))
  .map(([head, tail]) => head + tail.join(""));
const variableArb = symbolArb.map((name) => `$${name}`);
const numberArb = fc.integer({ min: -999, max: 9999 }).map(String);
const stringArb = fc.array(fc.constantFrom(...`${LETTERS} `.split("")), { maxLength: 6 }).map((chars) => `"${chars.join("")}"`);
function formArb(depth: number): fc.Arbitrary<string> {
  const leaf = fc.oneof(symbolArb, variableArb);
  if (depth <= 0) return leaf;
  return fc.oneof(leaf, fc.array(formArb(depth - 1), { maxLength: 4 }).map((items) => `(${items.join(" ")})`));
}
const programArb = fc.array(formArb(3), { maxLength: 5 }).map((forms) => forms.join("\n"));
const KNOWN_HEADS = ["=", "if", "and", "or", "let", "let*", "match", "chain", ":", "case", "+", "->"];
function richFormArb(depth: number): fc.Arbitrary<string> {
  const leaf = fc.oneof(symbolArb, variableArb, numberArb, stringArb);
  if (depth <= 0) return leaf;
  const list = fc.array(richFormArb(depth - 1), { maxLength: 4 }).map((items) => `(${items.join(" ")})`);
  const knownForm = fc
    .tuple(fc.constantFrom(...KNOWN_HEADS), fc.array(richFormArb(depth - 1), { minLength: 1, maxLength: 4 }))
    .map(([head, args]) => `(${head} ${args.join(" ")})`);
  return fc.oneof(leaf, list, knownForm);
}
const richProgramArb = fc.array(richFormArb(3), { maxLength: 5 }).map((forms) => forms.join("\n"));
const commentArb = fc.array(fc.constantFrom(...LETTERS.split("")), { minLength: 1, maxLength: 6 }).map((chars) => `; ${chars.join("")}`);
const commentedProgramArb = fc
  .array(fc.tuple(fc.option(commentArb, { nil: undefined }), richFormArb(3), fc.option(commentArb, { nil: undefined })), { maxLength: 5 })
  .map((entries) => entries
    .map(([lead, form, trail]) => `${lead === undefined ? "" : `${lead}\n`}${form}${trail === undefined ? "" : ` ${trail}`}`)
    .join("\n"));
const anyProgramArb = fc.oneof(programArb, richProgramArb, commentedProgramArb);

describe("doc pretty-printer engine", () => {
  test("renders a flat group on one line when it fits", () => {
    const doc = group(concat([docText("(f"), nest(2, concat([line, docText("a"), line, docText("b")])), docText(")")]));
    assert.equal(render(doc, 80), "(f a b)");
  });
  test("breaks a group that does not fit, indenting with nest", () => {
    const doc = group(concat([docText("(f"), nest(2, concat([line, docText("aaaa"), line, docText("bbbb")])), docText(")")]));
    assert.equal(render(doc, 8), "(f\n  aaaa\n  bbbb)");
  });
  test("glues a softline without a space when flat", () => {
    assert.equal(render(group(concat([docText("("), softline, docText("x"), docText(")")])), 80), "(x)");
  });
  test("forces the group open at a hardline", () => {
    assert.equal(render(group(concat([docText("a"), hardline, docText("b")])), 80), "a\nb");
  });
  test("breaks the outer group while an inner group still fits", () => {
    const inner = group(concat([docText("(g"), nest(2, concat([line, docText("y")])), docText(")")]));
    const doc = group(concat([docText("(f"), nest(2, concat([line, inner])), docText(")")]));
    assert.equal(render(doc, 8), "(f\n  (g y))");
  });
});

describe("formatMetta layout", () => {
  const fmt = (src: string, width = 80): string => formatMetta(src, { width }).trimEnd();
  test("keeps a short form on one line and normalizes inner spacing", () => {
    assert.equal(fmt("(:   greet    (-> String String))"), "(: greet (-> String String))");
  });
  test("aligns a def body under the pattern", () => {
    assert.equal(fmt("(= (factorial $n) (if (== $n 0) 1 (* $n (factorial (- $n 1)))))", 50),
      "(= (factorial $n)\n   (if (== $n 0) 1 (* $n (factorial (- $n 1)))))");
  });
  test("aligns if branches under the condition (symmetric form)", () => {
    assert.equal(fmt("(= (fib $N) (if (< $N 2) $N (+ (fib (- $N 1)) (fib (- $N 2)))))", 40),
      ["(= (fib $N)", "   (if (< $N 2)", "       $N", "       (+ (fib (- $N 1)) (fib (- $N 2)))))"].join("\n"));
  });
  test("fills a run of simple atoms into a width-sized grid", () => {
    assert.equal(fmt("(A B C D E F G H)", 6), "(A B C\n D E F\n G H)");
  });
  test("fills an overflowing all-atom call into a grid rather than one per line", () => {
    assert.equal(fmt("(process aaaaaaaaaa bbbbbbbbbb cccccccccc dddddddddd)", 30), "(process aaaaaaaaaa bbbbbbbbbb\n cccccccccc dddddddddd)");
  });
  test("preserves the author's rows for 2-D data like a board", () => {
    const messy = "((1 3 g r)   (2 3 g n) (3 3 g b)\n  (1 2 g p) (2 2 g p) (3 2 g p)\n (1 1 s r) (2 1 s n) (3 1 s b))";
    assert.equal(fmt(messy, 80), ["((1 3 g r) (2 3 g n) (3 3 g b)", " (1 2 g p) (2 2 g p) (3 2 g p)", " (1 1 s r) (2 1 s n) (3 1 s b))"].join("\n"));
  });
  test("formats the reference minimal-MeTTa switch definition idiomatically", () => {
    const src = "(= (switch $atom $cases) (function (chain (decons-atom $cases) $list (chain (eval (switch-internal $atom $list)) $res (unify $res NotReducible (return Empty) (return $res))))))";
    assert.equal(fmt(src, 80), [
      "(= (switch $atom $cases)",
      "   (function",
      "     (chain (decons-atom $cases) $list",
      "       (chain (eval (switch-internal $atom $list)) $res",
      "         (unify $res NotReducible (return Empty) (return $res))))))",
    ].join("\n"));
  });
  test("collapses multiple blank lines between top-level forms to one", () => {
    assert.equal(fmt("(: a Type)\n\n\n(: b Type)"), "(: a Type)\n\n(: b Type)");
  });
  test("keeps a leading comment on its own line above the form", () => {
    assert.equal(fmt("; header\n(: a Type)"), "; header\n(: a Type)");
  });
  test("keeps a leading comment above a banged form, not stranded on the ! line", () => {
    const out = fmt(";; Explanation of the query.\n!(assertEqualToResult expr expected)");
    assert.equal(out, ";; Explanation of the query.\n!(assertEqualToResult expr expected)");
    assert.ok(!out.includes("!;;"));
    assert.equal(fmt(out), out);
  });
  test("keeps a trailing comment after a form that still fits on one line", () => {
    assert.equal(fmt("(: a Type)   ; a note"), "(: a Type) ; a note");
  });
  test("keeps a trailing comment attached and wraps the grid after it", () => {
    assert.equal(fmt("(foo x ; note\n  y)"), "(foo x ; note\n y)");
  });
  test("preserves a comment between two forms without inventing a blank line", () => {
    assert.equal(fmt("(: a Type)\n; between\n(: b Type)"), "(: a Type)\n; between\n(: b Type)");
  });
  test("keeps a trailing comment at the end of the document", () => {
    assert.equal(fmt("(: a Type)\n; the end"), "(: a Type)\n; the end");
  });
  test("keeps an arg's leading comment on its own line and stays idempotent", () => {
    const once = fmt("(: BCI (->\n;; Premises\n$x\n$y))");
    assert.ok(!once.includes("(-> ;; Premises"));
    assert.ok(once.includes(";; Premises"));
    assert.equal(fmt(once), once);
  });
  test("treats a config-declared align form like a built-in symmetric form", () => {
    assert.equal(formatMetta("(my-op aaaaaaaaaa bbbbbbbbbb cccccccccc)", { width: 20, alignForms: ["my-op"] }).trimEnd(),
      "(my-op aaaaaaaaaa\n       bbbbbbbbbb\n       cccccccccc)");
  });
  test("treats a config-declared block form as keeping N setup args on the head line", () => {
    assert.equal(formatMetta("(with-scope $env aaaaaaaaaa bbbbbbbbbb cccccccccc)", { width: 24, headLineArgs: { "with-scope": 1 } }).trimEnd(),
      ["(with-scope $env", "  aaaaaaaaaa", "  bbbbbbbbbb", "  cccccccccc)"].join("\n"));
  });
  test("aligns the def body, then blocks the general forms below it", () => {
    const src = '(= (skill-list $skills) (div (@ (style style-container)) (input (@ (style (merge ui/input (background-color (hsl 200 80 80)))) (value $state) (placeholder "empty")))))';
    assert.equal(fmt(src, 80), [
      "(= (skill-list $skills)",
      "   (div",
      "     (@ (style style-container))",
      "     (input",
      "       (@",
      "         (style (merge ui/input (background-color (hsl 200 80 80))))",
      "         (value $state)",
      '         (placeholder "empty")))))',
    ].join("\n"));
  });
});

describe("formatMetta properties", () => {
  test("TSMeTTa reads the same program before and after (format changes layout, not meaning)", () => {
    fc.assert(fc.property(anyProgramArb, (src) => {
      assert.ok(parsesClean(src));
      assert.deepEqual(program(formatMetta(src)), program(src));
    }), { numRuns: 500, seed: 0x5eed });
  });
  test("is idempotent: format(format(x)) === format(x)", () => {
    fc.assert(fc.property(anyProgramArb, (src) => {
      const once = formatMetta(src);
      assert.equal(formatMetta(once), once);
    }), { numRuns: 1000, seed: 0x5eed });
  });
  test("never turns clean source into a syntax error", () => {
    fc.assert(fc.property(anyProgramArb, (src) => {
      assert.ok(parsesClean(src));
      assert.ok(parsesClean(formatMetta(src)));
    }), { numRuns: 1000, seed: 0x5eed });
  });
  test("never throws on arbitrary text", () => {
    fc.assert(fc.property(fc.string(), (src) => { formatMetta(src); }), { numRuns: 500, seed: 0x5eed });
  });
});

describe("the recovering parser", () => {
  const codes = (src: string): string[] => parseCst(src, tk).diagnostics.map((one) => one.code);
  test("reads whole source with no diagnostic, and every leaf's span is its text", () => {
    const src = '!(= (f $x "a b") (+ 1 2.5e3)) ; note';
    const cst = parseCst(src, tk);
    assert.deepEqual(cst.diagnostics, []);
    const [top] = cst.nodes;
    assert.equal(top?.bang, true);
    const leaves = (node: NonNullable<typeof top>): string[] =>
      node.children === undefined ? [src.slice(node.span.start, node.span.end)] : node.children.flatMap(leaves);
    assert.deepEqual(leaves(top!), ["=", "f", "$x", '"a b"', "+", "1", "2.5e3"]);
    assert.deepEqual(cst.comments.map((one) => src.slice(one.span.start, one.span.end)), ["; note"]);
  });
  test("names each thing it cannot read and still answers a tree", () => {
    assert.deepEqual(codes("(f (g"), ["syntax.unclosedDelimiter", "syntax.unclosedDelimiter"]);
    assert.deepEqual(codes("(f))"), ["syntax.unexpectedClose"]);
    assert.deepEqual(codes('(f "a'), ["syntax.unterminatedString", "syntax.unclosedDelimiter"]);
  });
  test("leaves broken source exactly as it is", () => {
    for (const src of ["(f (g", "(f))", '(f "a']) assert.equal(formatMetta(src), src);
  });
});

describe("formatting a program's source", () => {
  test("answers the layout when the engine reads the same program from it", () => {
    const src = "(=   (f $x)\n\n\n   (g $x))\n!(f 1)";
    assert.equal(formatSource(engine, src), formatMetta(src));
    assert.notEqual(formatMetta(src), src);
  });
  test("answers the source unchanged when a layout would change what it reads as", () => {
    const src = "(= (f $x) (g $x))\n!(f 1)";
    assert.equal(formatSource(engine, src, (source) => source.replace("(g $x)", "(h $x)")), src);
    assert.equal(formatSource(engine, src, (source) => source.replace("!(f 1)", "")), src);
  });
  test("every catalog example formats to the same program", () => {
    for (const example of CATALOG) {
      assert.deepEqual(program(formatMetta(example.source)), program(example.source), example.id);
    }
  });
});
