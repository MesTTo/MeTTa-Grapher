/**
 * Purpose: the shape of `omggif`'s reader, which ships no types.
 * Assumes: omggif 1.0.10, a CommonJS module whose exports carry `GifReader`; a
 *   frame's `delay` is the GIF's own, in hundredths of a second; its
 *   `transparent_index` is null when the frame has no transparent colour, and
 *   `decodeAndBlitFrameRGBA` leaves a transparent pixel as it found it.
 * [source: node_modules/omggif/omggif.js, GifReader at line 366, the delay read
 *   at line 439, transparent_index at lines 440 to 441 and 500,
 *   decodeAndBlitFrameRGBA at line 596, omggif 1.0.10]
 */

declare module "omggif" {
  export interface GifFrameInfo {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly delay: number;
    readonly disposal: number;
    readonly transparent_index: number | null;
  }
  export class GifReader {
    constructor(bytes: Uint8Array);
    readonly width: number;
    readonly height: number;
    numFrames(): number;
    frameInfo(index: number): GifFrameInfo;
    decodeAndBlitFrameRGBA(index: number, pixels: Uint8Array | Uint8ClampedArray): void;
  }
  const omggif: { GifReader: typeof GifReader };
  export default omggif;
}
