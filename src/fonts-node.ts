/**
 * Purpose: find the bundled faces on this machine, as the files resvg loads
 *   and as the `data:` URLs a document that has to stand alone carries, and
 *   outline a drawing's text in them.
 * Assumes: Node, and fonts/ at the package's root, two directories above this
 *   module's build/src, which is where the package keeps it.
 * Guarantees: `standalone` gives an SVG document, or a page holding one, the
 *   faces its text names and no others, so it draws in them wherever it is
 *   opened [tested 2026-09-28T02:10:00+10:00: test/typefaces.test.ts "a
 *   standalone drawing carries exactly the faces it names"].
 *   `outlined` gives a drawing whose every text is paths in the face it was set
 *   in, which draws the same with no font at all [tested
 *   2026-09-28T02:10:00+10:00: test/legend.test.ts].
 * Fails when: a face's file is missing, which throws naming the path rather
 *   than letting the document fall back to another face.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FACES, PLAIN_FACE } from "./color.js";
import { embedFaces, faceDataUrl, type Face } from "./typefaces.js";

/** Where a bundled face's file is. */
export function faceFile(face: Face): string {
  return fileURLToPath(new URL(`../../fonts/${face.file}`, import.meta.url));
}

/** A bundled face as the `data:` URL a document carries it in. */
export function faceData(face: Face): string {
  return faceDataUrl(readFileSync(faceFile(face)));
}

/** A drawing, or a page holding one, carrying the faces it names. */
export function standalone(svg: string): string {
  return embedFaces(svg, FACES, faceData);
}

/**
 * A drawing with every text outlined, as paths, in the face it is set in, by
 * resvg's own tree: an image that draws the same wherever it is shown, with no
 * font at all, which is what a README's image has to be, since GitHub shows an
 * SVG as an image and an image loads no font from outside itself. Only the
 * bundled faces are loaded, so what it draws does not depend on the machine.
 */
export async function outlined(svg: string): Promise<string> {
  const { Resvg } = await import("@resvg/resvg-js");
  return new Resvg(svg, {
    font: { fontFiles: FACES.map((face) => faceFile(face)), loadSystemFonts: false, defaultFontFamily: PLAIN_FACE.family },
  }).toString();
}
