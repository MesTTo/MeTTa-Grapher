/**
 * Purpose: say what each atom IS, give every role its drawing, and blend two
 *   colours perceptually.
 * Assumes: what a bare token is comes from the ENGINE's own reader classes,
 *   taught here by `learnTokens`, rather than from a pattern kept in this file;
 *   until something teaches it, no bare token reads as a literal by its text
 *   [source 2026-09-27T18:38:00+10:00: src/color.ts `learnTokens` and
 *   `literalRole`, which reads `engineTokens`, empty until taught].
 * Guarantees: one role-style table supplies fill, text, border, opacity and
 *   outline and face to every renderer, so a node cannot be drawn two ways; an
 *   operator, a control form, a binder and the parallel pair each have an
 *   outline no other role has [source
 *   2026-09-27T18:38:00+10:00: `ROLE_STYLES`, which src/shapes.ts `outline`,
 *   src/graph.ts `shapeOf` and `traceFrame` and src/legend.ts all read;
 *   tested 2026-09-27T18:35:27+10:00: test/legend.test.ts draws each role
 *   once from it].
 *   Every role has a face, bold exactly for a special form and italic exactly
 *   for a variable, and the seven kinds the palette names each have one no
 *   other kind has [tested 2026-09-28T02:10:00+10:00: test/typefaces.test.ts
 *   "every role is set in the face its three rules give it"].
 *   `displayGlyph` draws no two names alike: no glyph is another glyph, a name
 *   the table maps, or the spelling of a head the engine defines [tested
 *   2026-09-28T02:10:00+10:00: test/glyphs.test.ts "no two names are drawn
 *   alike, and every name mapped is one the engine defines"].
 * Decides: the palette, each role's outline and face, which names are drawn
 *   as operators, control, parallel, join and async, and in which notation
 *   [source 2026-09-27T18:38:00+10:00: src/color.ts `ROLE_STYLES` and the name
 *   sets `roleOf` reads].
 */

import { Expression, Grounded, Var, type Atom } from "tsmetta";
import type { ReaderClass } from "./analysis.js";
import { quoted, text as atomText } from "./engine.js";
import type { GraphNode } from "./model.js";
import { face, type Face, type Family } from "./typefaces.js";

/** What a node is, for drawing. */
export type NodeRole =
  | "variable"
  | "number"
  | "string"
  | "boolean"
  | "operator"
  | "control"
  | "binder"
  | "parallel"
  | "join"
  | "async"
  | "spaceref"
  | "at"
  | "paren"
  | "function"
  | "symbol";

/** Which of the two lanes a token is being drawn in. */
export type TokenSurface = "graph" | "blocks";

export const DARK = "#0d1117";
export const CANVAS_BG = "#1b1d23";
export const RUNNING_BG = "#141a2e";
export const ANSWER_COLOR = "#f85149";
/** The answer belt's well, drawn behind the answers a program has produced. */
export const TRAY_BORDER = "#3d444d";

/**
 * A head's name, and the notation mathematics writes it in.
 *
 * Only whole names, as Emacs composes only a whole symbol [source:
 * https://github.com/emacs-mirror/emacs/blob/bde4e21f3eec3cfdab5600b0987b4f590e3997c4/lisp/progmodes/prog-mode.el#L222-L234,
 * `prettify-symbols-default-compose-p`], so `and` is ∧ while `band` stays
 * itself. Every name is a head the engine defines, `analysis.engineHeads`,
 * but `->`, the arrow the engine's own types are written with, and every glyph
 * is one character every bundled face draws.
 *
 * `|->` is TSMeTTa's lambda, drawn as the λ it stands for, as lhs2TeX draws
 * Haskell's `\` and Emacs draws Lisp's `lambda` [source:
 * https://github.com/kosmikus/lhs2tex/blob/031efb894d4ded0151438b24faaa45c1d6dccd1e/lhs2TeX.fmt.lit#L308,
 * `%format \ = "\lambda "`; https://github.com/emacs-mirror/emacs/blob/bde4e21f3eec3cfdab5600b0987b4f590e3997c4/lisp/emacs-lisp/lisp-mode.el#L187].
 * `implies` is material implication, `(implies True False)` False and every
 * other pair True, drawn ⇒; `forall` answers whether its test holds of every
 * value its generator gives, drawn ∀; `empty` has no answer at all, the empty
 * set of answers, drawn ∅; and `sqrt-math` is the square root, drawn √
 * [source: node_modules/tsmetta/_runtime/engine/metta/operators.pl `implies/3`,
 * `empty/1` and `'sqrt-math'/2`, and translator/special_forms.pl
 * `translate_special_dl('forall', ...)`, tsmetta 0.0.1-alpha.2; the notation is
 * HTML's own named references &Implies;, &ForAll;, &emptyset; and &Sqrt;,
 * https://html.spec.whatwg.org/entities.json].
 *
 * Left as their names: `union`, `intersection` and `member`, each of which has a
 * twin over expressions (`union-atom`, `intersection-atom`, `is-member`) that
 * one glyph would draw alike; `subtraction`, whose ∖ no bundled face has; `==`,
 * because = is the spelling of MeTTa's own `=`; and `pow-math`, which
 * mathematics writes as a superscript rather than a sign.
 */
export const GLYPHS: ReadonlyMap<string, string> = new Map([
  ["*", "×"],
  ["-", "−"],
  ["/", "÷"],
  ["%", "mod"],
  [">=", "≥"],
  ["<=", "≤"],
  ["!=", "≠"],
  ["->", "→"],
  ["=", "≡"],
  ["and", "∧"],
  ["or", "∨"],
  ["not", "¬"],
  ["xor", "⊕"],
  ["superpose", "∪"],
  ["hyperpose", "∥"],
  ["|->", "λ"],
  ["implies", "⇒"],
  ["forall", "∀"],
  ["empty", "∅"],
  ["sqrt-math", "√"],
]);

const OPERATORS: ReadonlySet<string> = new Set([
  "=", ":", "->", "==", "!=", "!", "+", "-", "*", "/", "%", "<", ">", ">=",
  "<=", "and", "or", "not", "xor",
]);

const CONTROL: ReadonlySet<string> = new Set([
  "if", "case", "cond", "match", "switch", "unify", "empty",
  "quote", "sealed", "once", "cut", "prog1", "progn", "transaction",
  "atomically", "with-lock", "with_mutex", "timeout",
]);

const PARALLEL: ReadonlySet<string> = new Set([
  "hyperpose", "par-map", "par-filter", "par-forall", "par-any", "race",
]);

/**
 * The forms that bind a pattern and then hand over a body. `|->` is one: the
 * engine calls it a special form, as it calls `let` one, and applying it binds
 * its parameters to the arguments exactly as `let` binds its pattern, which is
 * how the walk draws the application [measured 2026-09-27T23:54:27+10:00:
 * ai-tmp/ai-probe-heads.mjs lists `|->` and `let` among the engine's 61 special
 * forms; source: src/reduce-walk.ts `binderPlaces`, which applies
 * `((|-> Params Body) Args...)` as `let` with the parameters for the pattern].
 */
const BINDERS: ReadonlySet<string> = new Set(["let", "let*", "chain", "|->"]);

const JOIN: ReadonlySet<string> = new Set(["collapse"]);

const ASYNC: ReadonlySet<string> = new Set([
  "spawn", "after", "await", "cancel", "settled?", "channel", "send", "recv",
  "pool", "submit",
]);

const BOOLEANS: ReadonlySet<string> = new Set(["True", "False"]);

/**
 * One reader class as this host matches it: the pattern, or null where this
 * host cannot compile it, and the literal role a token it matches reads as, or
 * null where the token is not a literal.
 */
interface TokenClass {
  readonly pattern: RegExp | null;
  readonly role: NodeRole | null;
}

/**
 * What the engine's own READER calls a literal, in the order it tries its
 * classes, filled by `learnTokens` and empty until something teaches it.
 */
let engineTokens: readonly TokenClass[] = [];

/**
 * What each SHIPPED constructor is drawn as. The shipped `number` and `string`
 * classes build the number and the string a token spells. A custom class,
 * whatever its constructor is called, builds something else: the expression
 * `(constructor "token")` for a program's, and whatever the host's function
 * answers for a host's, which the palette cannot see. So its token falls
 * through to the ordinary head lookup.
 */
const TOKEN_ROLES: ReadonlyMap<string, NodeRole> = new Map([
  ["number", "number"],
  ["string", "string"],
] as const);

/**
 * What the ENGINE calls each head it knows, filled by `learnHeads` and empty
 * until something teaches it.
 *
 * The sets above are a VISUAL taxonomy finer than the engine's -- `collapse` is
 * a join and `hyperpose` is parallel where the engine says only that both are
 * special forms -- so they are consulted first and this catches what they do
 * not name. Without it 43 of the engine's 61 special forms would be drawn as
 * plain symbols, `superpose` and `eval` and `catch` among them [measured
 * 2026-09-26T22:45:34+10:00: ai-tmp/comments-proof/ai-comments-claims.mjs T3].
 */
const engineRoles = new Map<string, NodeRole>();

/**
 * The engine's own inline flags, as this host spells them.
 *
 * The reader writes Prolog regular expressions, and its STRING class opens with
 * `(?s)` -- dot matches a newline -- which JavaScript takes only as a flag on
 * the expression [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T2, `(?s)^".*"$` from the
 * engine's own reader]. Compiling the class whole therefore threw, and the
 * catch below dropped it without a word, so a quoted string answered `symbol`
 * here where the engine reads a string.
 *
 * Translated rather than special-cased, and a flag with no equivalent here is
 * still refused rather than guessed at.
 */
const INLINE_FLAGS = /^\(\?([a-z]+)\)/;
const TRANSLATABLE = new Set(["s", "i", "m", "u"]);

/** One class as the engine wrote it, as a pattern this host can match with. */
function readerPattern(pattern: string): RegExp | null {
  let body = pattern;
  let flags = "u";
  const inline = INLINE_FLAGS.exec(body);
  if (inline !== null) {
    const asked = [...(inline[1] as string)];
    if (!asked.every((flag) => TRANSLATABLE.has(flag))) return null;
    for (const flag of asked) if (!flags.includes(flag)) flags += flag;
    body = body.slice((inline[0] as string).length);
  }
  try {
    return new RegExp(`^(?:${body})$`, flags);
  } catch {
    return null;
  }
}

/**
 * Take the engine's own reader classes for what a literal looks like.
 *
 * The classes come as `readerTokens` answers them, in the order the reader
 * tries them, and a token is read by the FIRST whose pattern matches it whole:
 * a program's class shadows a shipped one wherever both match, as it does in
 * the reader, and `1.0e-9` is a number and `42.` a symbol
 * [tested 2026-09-27T00:06:57+10:00: test/analysis.test.ts "the palette reads
 * a token as the engine's reader does, a program's classes included"].
 *
 * A class this host cannot compile, even after translating its inline flags,
 * is kept as one it cannot match: which tokens it takes from the classes after
 * it cannot be said, so a token that reaches it is read as no literal rather
 * than guessed at.
 */
export function learnTokens(classes: Iterable<ReaderClass>): void {
  const learned: TokenClass[] = [];
  for (const [pattern, constructor, origin] of classes) {
    learned.push({
      pattern: readerPattern(pattern),
      role: origin === "shipped" ? TOKEN_ROLES.get(constructor.name) ?? null : null,
    });
  }
  engineTokens = learned;
}

/** The literal role the reader's classes give a token, or null for none. */
function literalRole(name: string): NodeRole | null {
  for (const { pattern, role } of engineTokens) {
    if (pattern === null) return null;
    if (pattern.test(name)) return role;
  }
  return null;
}

/** Take the engine's own answer for what each head it knows is. */
export function learnHeads(heads: Iterable<readonly [string, string]>): void {
  engineRoles.clear();
  for (const [name, role] of heads) {
    if (Object.hasOwn(ROLE_STYLES, role)) engineRoles.set(name, role as NodeRole);
  }
}

/** A node's fill and text colours. */
export interface NodeColor {
  readonly fill: string;
  readonly text: string;
}

/** Every visual decision attached to one role. */
export interface NodeStyle extends NodeColor {
  readonly border: string;
  readonly borderOpacity: number;
  readonly shape: string;
  /** The face the role's text is set in. */
  readonly face: Face;
}

function style(
  fill: string,
  text: string,
  border: string,
  borderOpacity: number,
  shape: string,
): Omit<NodeStyle, "face"> {
  return { fill, text, border, borderOpacity, shape };
}

/**
 * Which Monaspace family sets a role: what the name belongs to.
 *
 * The engine's machinery, what it computes and the forms that decide what it
 * evaluates, is Krypton, the family Monaspace gives the machine's own voice;
 * the binding structure, a variable and the form that binds it, is Radon, the
 * handwriting Monaspace gives what is tentative, as a hole is until its value
 * arrives; literal data is Xenon, the slab serif of the typewriter class WEB,
 * lhs2TeX and Fortress set a program's literals in; the program's own
 * definitions are Argon, the one family Monaspace gives no voice, for the one
 * kind a person defines; and a name nothing gives meaning to, like every
 * caption that is not an atom, is Neon, the family Monaspace sets the rest of
 * the code in [source: https://monaspace.githubnext.com, "What if tentative
 * ideas looked handwritten?" in Radon, "the voice of Copilot" in Krypton, "the
 * rest of the code is set in a more traditional monospace font";
 * https://mmix.cs.hm.edu/doc/cwebman.pdf, `\.` "typewriter type for strings";
 * https://github.com/kosmikus/lhs2tex/blob/031efb894d4ded0151438b24faaa45c1d6dccd1e/lhs2TeX.fmt.lit#L296,
 * `%subst string` in `\ttfamily`; the Fortress 1.0 specification section
 * 4.16.4, string literals in monospace]. Typed over every role, so a role with
 * no family does not compile.
 */
const FAMILY: Readonly<Record<NodeRole, Family>> = {
  operator: "Krypton",
  control: "Krypton",
  parallel: "Krypton",
  join: "Krypton",
  async: "Krypton",
  variable: "Radon",
  binder: "Radon",
  number: "Xenon",
  string: "Xenon",
  boolean: "Xenon",
  function: "Argon",
  symbol: "Neon",
  spaceref: "Neon",
  at: "Neon",
  paren: "Neon",
};

/**
 * The special forms, the names the language itself reserves, set bold as a
 * reserved word is [source: https://mmix.cs.hm.edu/doc/cwebman.pdf, `\&`
 * "boldface type for reserved words"; https://github.com/kosmikus/lhs2tex/blob/031efb894d4ded0151438b24faaa45c1d6dccd1e/lhs2TeX.fmt.lit#L292,
 * `%subst keyword a = "\mathbf{" a "}"`; A. Sale, "Pascal stylistics and
 * reserved words", Software: Practice and Experience 9(10), 1979,
 * https://doi.org/10.1002/spe.4380091004].
 */
const RESERVED: ReadonlySet<NodeRole> = new Set<NodeRole>([
  "control", "binder", "parallel", "join", "async",
]);

/**
 * The face a role is set in: its family, bold for a special form, italic for a
 * variable and for nothing else, as every program typography gives a variable
 * [source: https://mmix.cs.hm.edu/doc/cwebman.pdf, `\\` "italic type for
 * identifiers"; lhs2TeX.fmt.lit's `\Varid` in `\mathit`; the Fortress 1.0
 * specification section 4.16.3, "simple variables are usually italic"; A. Marcus
 * and R. Baecker, "On the Graphic Design of Program Text", Graphics Interface
 * '82, pp. 303-311, https://escholarship.org/uc/item/5pg2h27n, "Variables
 * appear as italic"].
 */
function roleFace(role: NodeRole): Face {
  return face(FAMILY[role], RESERVED.has(role), role === "variable");
}

/** Each role's style with the face its role gives it. */
function faced(
  rows: Readonly<Record<NodeRole, Omit<NodeStyle, "face">>>,
): Readonly<Record<NodeRole, NodeStyle>> {
  return Object.fromEntries(
    Object.entries(rows).map(([role, row]) => [role, { ...row, face: roleFace(role as NodeRole) }]),
  ) as Record<NodeRole, NodeStyle>;
}

/**
 * What each role is drawn as.
 *
 * An operator, a control form, a binder and the parallel pair each have an
 * outline no other role has, so the outline says what kind of head it is
 * without its colour: an operator the engine computes is chamfered, a control
 * form that decides what is evaluated is pointed, a binder is notched as a
 * name tag is, and the fan and the gathering of parallel answers lean, the
 * pair sharing one outline as `collapse` and `hyperpose` share a colour. A
 * function keeps a symbol's outline, being the name it is, and an async head
 * a value's pill; their colours tell them apart. A diamond was both the operator's
 * and the control form's, and a hexagon was the list's, the parallel form's
 * and `collapse`'s, so only colour told them apart; a notation that gives one
 * symbol to two constructs leaves the reader to tell them apart by something
 * else [source: D. Moody, "The Physics of Notations", IEEE Transactions on
 * Software Engineering, 2009, https://doi.org/10.1109/TSE.2009.67, the
 * principle of semiotic clarity].
 * A space is bowed, bent in on the right and bowed out on the left, as a
 * flowchart draws stored data, since a space is where a program's atoms are
 * stored and matched; it was a symbol's rounded box, told from one only by
 * sharing a variable's orange.
 * A list is square, as a bracket is. The outlines are drawn in
 * `src/shapes.ts`, whose ends are sized by the node's height so a long name
 * such as `get-metatype` lengthens only the flat middle.
 */
export const ROLE_STYLES: Readonly<Record<NodeRole, NodeStyle>> = faced({
  variable: style("#ffa657", "#ffa657", "#ffa657", 1, "oval"),
  spaceref: style("#ffa657", DARK, "#ffa657", 0.3, "bowed"),
  at: style("#d2a8ff", DARK, "#d2a8ff", 0.3, "rounded"),
  number: style("#79c0ff", DARK, "#79c0ff", 0.3, "pill"),
  string: style("#a5d6ff", DARK, "#a5d6ff", 0.3, "pill"),
  boolean: style("#39c5cf", DARK, "#39c5cf", 0.3, "rounded-tight"),
  operator: style("#ff7b72", DARK, "#ff7b72", 0.3, "chamfered"),
  control: style("#f2cc60", DARK, "#f2cc60", 0.3, "pointed"),
  binder: style("#f2cc60", DARK, "#f2cc60", 0.3, "notched"),
  parallel: style("#39c5cf", DARK, "#39c5cf", 0.3, "slanted"),
  // `collapse` gathers what `hyperpose` fans out, so the two are drawn as the
  // pair they are. A `bar` used to be its shape, which is a shape with no room
  // for a label: `collapse` was drawn 8 units tall with its name at font-size 9
  // spilling out of both ends.
  join: style("#39c5cf", DARK, "#39c5cf", 0.3, "slanted"),
  async: style("#d2a8ff", DARK, "#d2a8ff", 0.3, "pill"),
  paren: style("#7ee787", DARK, "#7ee787", 0.3, "square"),
  // A name the program writes equations for. It is a symbol in every other way
  // and keeps a symbol's shape, so only the colour says that this one is a
  // thing the program can DO rather than a thing it holds. Purple because the
  // two purples already here, `at` and `async`, are both about reaching
  // something rather than storing it.
  function: style("#a371f7", DARK, "#a371f7", 0.3, "rounded"),
  symbol: style("#454c5a", "#e6edf3", "#454c5a", 0.3, "rounded"),
});

/**
 * The face everything that is not an atom is set in: a caption, a label, a
 * note, a list's brackets. The face of a name nothing gives meaning to.
 */
export const PLAIN_FACE: Face = ROLE_STYLES.symbol.face;

/** Every face a drawing sets text in, once each: the files fonts/ bundles. */
export const FACES: readonly Face[] = [...new Set(Object.values(ROLE_STYLES).map((each) => each.face))];

/**
 * The face a drawn role is set in. A role a drawing names that the palette does
 * not, a list or a dot, is set as a symbol is, as its style is.
 */
export function faceOf(role: string): Face {
  return Object.hasOwn(ROLE_STYLES, role) ? ROLE_STYLES[role as NodeRole].face : PLAIN_FACE;
}

export const PALETTE: Readonly<Record<NodeRole, NodeColor>> = Object.fromEntries(
  Object.entries(ROLE_STYLES).map(([role, each]) => [
    role,
    { fill: each.fill, text: each.text },
  ]),
) as Record<NodeRole, NodeColor>;

/** The palette foreground used when a role is drawn on a block. */
export function semanticGlyphColor(role: NodeRole): string {
  const each = ROLE_STYLES[role];
  return role === "symbol" ? each.text : each.fill;
}

/** One role's text treatment, for a graph node or a block glyph. */
export function semanticTokenTextColor(role: NodeRole, surface: TokenSurface): string {
  if (surface === "graph") return ROLE_STYLES[role].text;
  if (surface === "blocks") return semanticGlyphColor(role);
  throw new RangeError(`unknown token surface ${quoted(surface)}`);
}

/** One role's whole drawing, as a record a renderer can read. */
export interface RoleRecord extends NodeStyle {
  readonly glyphColor: string;
}

/** The role contract, for a renderer that is handed it rather than importing it. */
export function roleStyleRecords(editorAliases = false): Record<string, RoleRecord> {
  const styles: Record<string, RoleRecord> = {};
  for (const [role, each] of Object.entries(ROLE_STYLES)) {
    styles[role] = { ...each, glyphColor: semanticGlyphColor(role as NodeRole) };
  }
  if (editorAliases) {
    styles["list"] = { ...(styles["paren"] as RoleRecord) };
    styles["dot"] = {
      fill: "#6e7681",
      text: "#e6edf3",
      border: "#6e7681",
      borderOpacity: 0.3,
      shape: "rounded",
      face: PLAIN_FACE,
      glyphColor: (styles["symbol"] as RoleRecord).glyphColor,
    };
  }
  return styles;
}

/**
 * How one enclosure around a group of forms is drawn.
 *
 * A region is not an atom. It is the boundary of something a form BELONGS to,
 * the space it lives in or the parallel call it is a branch of, so it is drawn
 * as an outline behind the forms rather than as a shape among them.
 */
export interface RegionStyle {
  readonly stroke: string;
  /**
   * Dash pattern, empty for a solid line. A space is dashed because its
   * boundary is a membership, not an edge of the drawing.
   */
  readonly dash: string;
  /** How far the outline is drawn, against a canvas-coloured background. */
  readonly opacity: number;
  readonly label: string;
  readonly labelOpacity: number;
  /** Corner radius, and 0 for a region drawn as a single horizontal line. */
  readonly radius: number;
}

export const REGION_STYLES: Readonly<Record<string, RegionStyle>> = {
  // An atomspace. Everything inside it is stored in, or addressed to, that one
  // space, and a program that binds a second space gets a second box.
  space: { stroke: "#6e7681", dash: "6 5", opacity: 0.55, label: "#8b949e", labelOpacity: 0.85, radius: 12 },
  // A state, `new-state`'s, holding the one value it was last written. SOLID,
  // where a space's box is dashed: a space's edge is a membership of the atoms
  // stored in it, and a state's is the edge of the one value it holds, which a
  // write replaces in place. In the orange its name is drawn in, as a space's
  // name is (`spaceref`), since the name is what the program reads and writes
  // it by.
  state: { stroke: "#ffa657", dash: "", opacity: 0.6, label: "#ffa657", labelOpacity: 0.9, radius: 10 },
  // One hyperpose call's branches, which run at the same time and are drawn as
  // one line across the box for exactly that reason.
  parallel: { stroke: "#39c5cf", dash: "4 4", opacity: 0.6, label: "#39c5cf", labelOpacity: 0.9, radius: 12 },
  // The equation being applied to the call beside it. SOLID, where the other
  // two are dashed: a space and a fan are memberships, and this is the one
  // thing on screen that is not part of the program's own data, it is the rule
  // firing. A rule drawn in its own frame beside the graph it rewrites is how
  // graph-rewriting tools draw one.
  // [source: Ehrig, Ermel, Golas and Hermann, "Graph and Model
  //  Transformation", Springer 2015, chapter 2: a rule is drawn as its own
  //  framed diagram beside the host graph it is matched into]
  rule: { stroke: "#7ee787", dash: "", opacity: 0.7, label: "#7ee787", labelOpacity: 0.9, radius: 10 },
};

/** The region contract, for a renderer that is handed it rather than importing it. */
export function regionStyleRecords(): Record<string, RegionStyle> {
  return Object.fromEntries(
    Object.entries(REGION_STYLES).map(([name, style]) => [name, { ...style }]),
  );
}

/** A head's name replaced with the notation it is drawn in, and any other name as itself. */
export function displayGlyph(name: string): string {
  return GLYPHS.get(name) ?? name;
}

/** Classify a source-rendered atom by its text. */
export function roleOf(name: string): NodeRole {
  if (name.startsWith("$")) return "variable";
  if (name.startsWith("&")) return "spaceref";
  if (name.startsWith("@")) return "at";
  const literal = literalRole(name);
  if (literal !== null) return literal;
  if (BOOLEANS.has(name)) return "boolean";
  if (OPERATORS.has(name)) return "operator";
  if (CONTROL.has(name)) return "control";
  if (BINDERS.has(name)) return "binder";
  if (PARALLEL.has(name)) return "parallel";
  if (JOIN.has(name)) return "join";
  if (ASYNC.has(name)) return "async";
  return engineRoles.get(name) ?? "symbol";
}

/** Classify an atom by the type the engine retained for it. */
export function atomRole(atom: Atom): NodeRole {
  if (atom instanceof Var) return "variable";
  if (atom instanceof Expression) return "paren";
  if (atom.kind === "space") return roleOf(atomText(atom));
  if (atom instanceof Grounded) {
    const value = atom.value;
    if (typeof value === "boolean") return "boolean";
    if (typeof value === "string") return "string";
    if (typeof value === "number" || typeof value === "bigint") return "number";
    return "symbol";
  }
  if (atom.kind === "symbol") {
    const textual = roleOf(atomText(atom));
    return textual === "number" || textual === "string" || textual === "boolean"
      ? "symbol"
      : textual;
  }
  return "symbol";
}

/**
 * The roles that make an atom a VALUE rather than a name for something.
 * `model.heads` decides the same question from the atom's own type.
 */
export const LITERAL_ROLES: ReadonlySet<NodeRole> = new Set<NodeRole>([
  "number",
  "string",
  "boolean",
]);

/** The shape role of one graph node. */
export function nodeRole(node: GraphNode): string {
  if (node.kind !== "symbol") return node.kind;
  const atom =
    node.atom !== null && atomText(node.atom) === node.name ? node.atom : null;
  return atom !== null ? atomRole(atom) : roleOf(node.name);
}

/** The fill and text colours for one graph node. */
export function colorFor(node: GraphNode): NodeColor {
  if (node.kind === "list") return PALETTE.paren;
  if (node.kind === "dot") return { fill: "#6e7681", text: "#e6edf3" };
  return PALETTE[nodeRole(node) as NodeRole];
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  return channel <= 0.0031308
    ? 12.92 * channel
    : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function cubeRoot(value: number): number {
  return Math.sign(value) * Math.abs(value) ** (1 / 3);
}

const HEX = /^#([0-9a-fA-F]{6})$/;

function hexToOklab(value: string): [number, number, number] | null {
  const match = HEX.exec(value);
  if (match === null) return null;
  const packed = Number.parseInt(match[1] as string, 16);
  const red = srgbToLinear(((packed >> 16) & 255) / 255);
  const green = srgbToLinear(((packed >> 8) & 255) / 255);
  const blue = srgbToLinear((packed & 255) / 255);
  const light = cubeRoot(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = cubeRoot(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = cubeRoot(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * light + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * light - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * light + 0.7827717662 * medium - 0.808675766 * short,
  ];
}

function oklabToHex(color: readonly [number, number, number]): string {
  const [lightness, aAxis, bAxis] = color;
  const light = (lightness + 0.3963377774 * aAxis + 0.2158037573 * bAxis) ** 3;
  const medium = (lightness - 0.1055613458 * aAxis - 0.0638541728 * bAxis) ** 3;
  const short = (lightness - 0.0894841775 * aAxis - 1.291485548 * bAxis) ** 3;
  const channels = [
    linearToSrgb(4.0767416621 * light - 3.3077115913 * medium + 0.2309699292 * short),
    linearToSrgb(-1.2684380046 * light + 2.6097574011 * medium - 0.3413193965 * short),
    linearToSrgb(-0.0041960863 * light - 0.7034186147 * medium + 1.707614701 * short),
  ];
  return `#${channels
    .map((value) =>
      Math.max(0, Math.min(255, Math.floor(value * 255 + 0.5)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Blend two six-digit hex colours at an amount, in OKLab. */
export function lerpColor(first: string, second: string, amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError("lerpColor amount must be a finite number");
  }
  const left = hexToOklab(first);
  const right = hexToOklab(second);
  if (left === null || right === null) {
    throw new RangeError("lerpColor colours must use #rrggbb syntax");
  }
  return oklabToHex([
    left[0] + (right[0] - left[0]) * amount,
    left[1] + (right[1] - left[1]) * amount,
    left[2] + (right[2] - left[2]) * amount,
  ]);
}

/** A number on the green-yellow-red ramp. */
export function heatColor(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError("heatColor amount must be a finite number");
  }
  const value = Math.max(0, Math.min(1, amount));
  return value < 0.5
    ? lerpColor("#3fb950", "#f2cc60", value * 2)
    : lerpColor("#f2cc60", "#f85149", (value - 0.5) * 2);
}
