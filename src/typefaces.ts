/**
 * Purpose: say what a typeface is to a drawing: the face a role is set in, the
 *   cell every bundled face shares, the SVG attributes that name a face, and
 *   the @font-face rules that load faces into a page or a standalone SVG.
 * Assumes: the faces are Monaspace v1.400's static OTFs in fonts/, unmodified
 *   from the release's monaspace-static-v1.400.zip (tag v1.400, commit
 *   f31794b6e9e65698a062262e2f826f679dcb7070), each named `Monaspace <Family>`
 *   with the cut, Regular, Bold or Italic, in its subfamily [tested
 *   2026-09-28T02:10:00+10:00: test/typefaces.test.ts "every bundled face is
 *   the family, weight and style its file is named for"].
 * Guarantees: every glyph of every bundled face advances `ADVANCE` ems, so a
 *   cell is one width whichever face draws it [tested 2026-09-28T02:10:00+10:00:
 *   test/typefaces.test.ts "every glyph of every bundled face advances ADVANCE
 *   ems"]; `faceAttributes` and `faceDeclarations` are the one writer each of
 *   a face as SVG attributes and as CSS, both from `faceProperties`, so
 *   `facesIn` finds exactly the faces a drawing or page of this package names
 *   [tested 2026-09-28T02:10:00+10:00: test/typefaces.test.ts "a standalone
 *   drawing carries exactly the faces it names"].
 * Decides: the fallback after a bundled family, `ui-monospace, monospace`,
 *   which draws a character the bundled face lacks in the reader's own
 *   monospace, as every drawing was drawn before the faces were bundled.
 * Guarded by: nothing needed: `CUTS` only grows, and a module's state is one
 *   thread's.
 */

/**
 * One of Monaspace's five families. They are metrics-compatible, so any of them
 * can set any cell of a line [source: https://github.com/githubnext/monaspace/blob/f31794b6e9e65698a062262e2f826f679dcb7070/README.md,
 * "five variable axis typefaces ... all metrics-compatible with one another,
 * allowing you to mix and match them"].
 */
export type Family = "Neon" | "Argon" | "Xenon" | "Radon" | "Krypton";

/** One bundled cut: the family, weight and style CSS and SVG name it by, and its file. */
export interface Face {
  readonly family: string;
  readonly weight: 400 | 700;
  readonly style: "normal" | "italic";
  readonly file: string;
}

/** Every cut asked for so far, one value each, by file. */
const CUTS = new Map<string, Face>();

/**
 * The cut of a family that is bold or italic as asked. The file follows
 * Monaspace's own naming, `MonaspaceRadon-BoldItalic.otf`, so a cut and its
 * file cannot disagree, and a cut is one value however often it is asked for,
 * so two roles set in one cut hold the same face.
 */
export function face(family: Family, bold: boolean, italic: boolean): Face {
  const cut = bold ? (italic ? "BoldItalic" : "Bold") : italic ? "Italic" : "Regular";
  const file = `Monaspace${family}-${cut}.otf`;
  const known = CUTS.get(file);
  if (known !== undefined) return known;
  const made: Face = {
    family: `Monaspace ${family}`,
    weight: bold ? 700 : 400,
    style: italic ? "italic" : "normal",
    file,
  };
  CUTS.set(file, made);
  return made;
}

/**
 * How far every glyph of every bundled face advances, in ems: 1240 of 2000
 * units, in every family, weight and italic. A label of `n` cells drawn at size
 * `s` is `n * s * ADVANCE` wide in whichever face draws it [measured
 * 2026-09-28T00:37:33+10:00: ai-tmp/ai-probe-names.mjs, every glyph of the seven
 * files; tested 2026-09-28T02:10:00+10:00: test/typefaces.test.ts].
 */
export const ADVANCE = 1240 / 2000;

/** The families a face falls back to for a character it has no glyph for. */
const FALLBACK = "ui-monospace, monospace";

/**
 * Where a page serves a bundled face, relative to itself: fonts/ beside it, as
 * the build copies the directory.
 */
export function servedFace(chosen: Face): string {
  return `fonts/${chosen.file}`;
}

/** A face as a CSS font-family list, the bundled family first. */
export function fontStack(chosen: Face): string {
  return `'${chosen.family}', ${FALLBACK}`;
}

/**
 * A face as the properties that select it, each named as its SVG presentation
 * attribute and its CSS property both are, so a drawing's text, a page's
 * element and an element's style say a face the one way.
 */
export function faceProperties(
  chosen: Face,
): Readonly<Record<"font-family" | "font-weight" | "font-style", string>> {
  return {
    "font-family": fontStack(chosen),
    "font-weight": String(chosen.weight),
    "font-style": chosen.style,
  };
}

/**
 * A face as the SVG presentation attributes that select it. Every text a
 * drawing sets is named through here and nowhere else, which is what lets
 * `facesIn` read the faces a drawing uses back off its text.
 */
export function faceAttributes(chosen: Face): string {
  return Object.entries(faceProperties(chosen))
    .map(([name, value]) => `${name}="${value}"`)
    .join(" ");
}

/**
 * A face as the CSS declarations that select it, for a style sheet that sets
 * a whole drawing's or page's text in it. Written here and nowhere else, so
 * `facesIn` reads the face back off the sheet.
 */
export function faceDeclarations(chosen: Face): string {
  return Object.entries(faceProperties(chosen))
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ");
}

/**
 * The faces, among `faces`, that a drawing or page written by this package
 * names, on a text or in a style sheet.
 */
export function facesIn(svg: string, faces: readonly Face[]): Face[] {
  return faces.filter((each) => svg.includes(faceAttributes(each)) || svg.includes(faceDeclarations(each)));
}

/**
 * @font-face rules loading each face from wherever `source` says: a URL a page
 * can fetch, or a `data:` URL for a document that has to carry its own faces.
 * The family, weight and style are the ones `faceAttributes` asks for, so a
 * rule is matched by exactly the text set in its face.
 */
export function fontFaceRules(faces: readonly Face[], source: (chosen: Face) => string): string {
  return faces
    .map(
      (each) =>
        `@font-face{font-family:"${each.family}";font-weight:${each.weight};` +
        `font-style:${each.style};src:url(${source(each)}) format("opentype")}`,
    )
    .join("");
}

/** A face's bytes as the `data:` URL a document carries it in. */
export function faceDataUrl(bytes: Uint8Array): string {
  let binary = "";
  // In slices, because spreading a whole font into one call overflows the
  // argument limit of a JavaScript engine.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return `data:font/otf;base64,${btoa(binary)}`;
}

/**
 * An SVG document written by this package, carrying the faces it names.
 *
 * An SVG shown as an image, drawn into a canvas or opened as a file loads
 * nothing from outside itself but `data:` URLs [measured
 * 2026-09-28T00:16:38+10:00: ai-tmp/probe-fonts/ai-probe-blob-font.mjs, Chrome
 * 153: a data: face loads, a blob: or http: one falls back], so the faces go in
 * as a style element right after the root element opens. The root's attribute
 * values are escaped, so its first `>` is where it ends.
 */
export function embedFaces(
  svg: string,
  faces: readonly Face[],
  dataUrl: (chosen: Face) => string,
): string {
  const used = facesIn(svg, faces);
  if (used.length === 0) return svg;
  const opened = svg.indexOf("<svg");
  if (opened < 0) throw new RangeError("embedFaces needs an SVG document");
  const end = svg.indexOf(">", opened) + 1;
  return `${svg.slice(0, end)}<style>${fontFaceRules(used, dataUrl)}</style>${svg.slice(end)}`;
}
