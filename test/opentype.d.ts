/**
 * Purpose: the shape of the part of `opentype.js` the tests read a face with,
 *   which ships no types.
 * Assumes: opentype.js 2.0.0, whose default export carries `parse`; a font's
 *   names are kept per platform, the cmap as `glyphIndexMap` from code point
 *   to glyph index, and OS/2's weight class and selection flags as numbers
 *   [source 2026-09-28T00:54:43+10:00: node_modules/opentype.js/dist/opentype.mjs,
 *   read through ai-tmp/ai-probe-names.mjs on fonts/].
 */

declare module "opentype.js" {
  export interface Glyph {
    readonly advanceWidth: number | undefined;
  }
  export type NameRecord = Readonly<Record<string, string>>;
  export interface Font {
    readonly unitsPerEm: number;
    readonly glyphs: { readonly length: number; get(index: number): Glyph };
    readonly names: {
      readonly windows: {
        readonly fontFamily: NameRecord;
        readonly fontSubfamily: NameRecord;
      };
    };
    readonly tables: {
      readonly os2: { readonly usWeightClass: number; readonly fsSelection: number };
      readonly cmap: { readonly glyphIndexMap: Readonly<Record<number, number>> };
    };
    getAdvanceWidth(text: string, fontSize: number): number;
  }
  export function parse(buffer: ArrayBuffer): Font;
  const opentype: { parse: typeof parse };
  export default opentype;
}
