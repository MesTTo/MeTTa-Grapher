/**
 * Purpose: turn drawn frames into an animated GIF.
 * Assumes: every frame is the same size, which the stage guarantees, and the
 *   rasterizer answers exactly `width * height * 4` bytes of RGBA per frame,
 *   one raster for every frame it is handed.
 * Guarantees: the same frames encode to the same bytes every time; a frame that
 *   rasterizes to the wrong size is refused rather than written, because a GIF
 *   built from a short buffer is a corrupt file rather than a wrong picture, and
 *   so is a rasterizer that answers more or fewer rasters than frames.
 *   Node rasterization composites uncovered pixels over the requested background
 *   [tested 2026-09-28T02:10:00+10:00: test/raster.test.ts]. Node draws text in
 *   the bundled faces from fonts/, and in the system's fonts for a character
 *   they lack [tested 2026-09-28T02:10:00+10:00: test/raster.test.ts "resvg
 *   draws the bundled faces, and a system face for a character they lack"].
 *   On the background "none" every frame keeps one transparent colour, a pixel
 *   at most half covered being transparent, and each frame clears the one
 *   before it rather than drawing over it [tested 2026-09-29T23:04:07+10:00:
 *   test/raster.test.ts "a transparent GIF keeps its transparent pixels in
 *   every frame"].
 * Fails when: there are no frames, or the size is not a positive integer.
 * Owns resources: none held: resvg reads the face files each time it is made.
 * Decides: 128 colours by default. The palette is per frame, so a drawing that
 *   changes colour mid-run keeps both. A GIF has one bit of alpha, so a
 *   transparent frame's edges are hard: gifenc's own threshold, 127, decides
 *   which side of it a pixel falls.
 * [source: MeTTaScript packages/grapher/src/svg-gif.ts, the same encoder shape]
 */

import { FACES, PLAIN_FACE } from "./color.js";
import { faceFile } from "./fonts-node.js";

/** One self-contained animation frame, and how long it is shown. */
export interface SvgFrame {
  readonly svg: string;
  /** Milliseconds. */
  readonly delay: number;
}

/** Frames with one fixed output size and background. */
export interface SvgAnimation {
  readonly frames: readonly SvgFrame[];
  readonly width: number;
  readonly height: number;
  /** A colour, or "none" for a transparent file. */
  readonly background: string;
}

/**
 * Frames as `width * height * 4` bytes of RGBA each, in order.
 *
 * Supplied rather than imported, because this is the one part of encoding that
 * differs by platform: Node rasterizes with resvg, a browser draws into a
 * canvas. Everything else about a GIF is the same either side.
 *
 * Handed every frame at once, because a browser pays for the faces an SVG
 * image carries once per image and can draw many frames from one; each raster
 * is yielded as soon as it is drawn, so an encoder holds one at a time.
 */
export type SvgRasterizer = (
  svgs: readonly string[],
  width: number,
  height: number,
  background: string,
) => AsyncIterable<Uint8Array | Uint8ClampedArray>;

/** The part of `gifenc` this uses, named so a caller may supply its own. */
export interface GifEncoderLib {
  GIFEncoder(): {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options: { palette: number[][]; delay: number; transparent?: boolean; transparentIndex?: number },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { format?: "rgb565" | "rgba4444"; oneBitAlpha?: boolean | number },
  ): number[][];
  applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: number[][], format?: "rgb565" | "rgba4444"): Uint8Array;
}

/** The background a transparent file is drawn on: nothing, as the drawings themselves name it. */
const TRANSPARENT = "none";

/** Encode frames with a caller-supplied rasterizer and encoder. */
export async function encodeSvgAnimation(
  animation: SvgAnimation,
  rasterize: SvgRasterizer,
  lib: GifEncoderLib,
  maxColors = 128,
): Promise<Uint8Array> {
  const { frames, width, height, background } = animation;
  if (frames.length === 0) throw new RangeError("no SVG frames to encode");
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) {
    throw new RangeError(`invalid GIF dimensions: ${width}x${height}`);
  }
  if (!Number.isInteger(maxColors) || maxColors < 2 || maxColors > 256) {
    throw new RangeError(`maxColors must be an integer from 2 to 256, got ${maxColors}`);
  }
  const expected = width * height * 4;
  const gif = lib.GIFEncoder();
  const transparent = background === TRANSPARENT;
  let at = 0;
  for await (const rgba of rasterize(frames.map((frame) => frame.svg), width, height, background)) {
    const frame = frames[at];
    if (frame === undefined) {
      throw new RangeError(`the rasterizer answered more than the ${frames.length} frames it was handed`);
    }
    at += 1;
    // A short buffer would be written as a picture made of whatever followed it
    // in memory, so it is refused here rather than encoded.
    if (rgba.byteLength !== expected) {
      throw new RangeError(
        `the rasterizer returned ${rgba.byteLength} bytes for ${width}x${height}; ` +
          `expected ${expected}`,
      );
    }
    if (!transparent) {
      const palette = lib.quantize(rgba, maxColors);
      gif.writeFrame(lib.applyPalette(rgba, palette), width, height, {
        palette,
        delay: frame.delay,
      });
      continue;
    }
    // With alpha in the palette, every colour is either opaque or clear, and
    // the clear one is the frame's transparent index. gifenc clears the frame
    // before the next whenever a frame is transparent, so a clear pixel shows
    // what is behind the file, not the frame before [source: gifenc 1.0.3
    // src/index.js writeGraphicControlExt, "force clear if using transparent
    // color"].
    const palette = lib.quantize(rgba, maxColors, { format: "rgba4444", oneBitAlpha: true });
    const clear = palette.findIndex((colour) => colour[3] === 0);
    gif.writeFrame(lib.applyPalette(rgba, palette, "rgba4444"), width, height, {
      palette,
      delay: frame.delay,
      transparent: clear >= 0,
      transparentIndex: Math.max(0, clear),
    });
  }
  if (at !== frames.length) {
    throw new RangeError(`the rasterizer answered ${at} of the ${frames.length} frames it was handed`);
  }
  gif.finish();
  return gif.bytes();
}

/**
 * The Node rasterizer, on resvg.
 *
 * Its rendered image carries the RGBA directly, so nothing goes through PNG. It
 * is given the bundled faces' files, which resvg matches by the family, weight
 * and style a text asks for, and loads the system's fonts too, which resvg
 * falls back to for a character the bundled face has no glyph for.
 */
export async function nodeSvgRasterizer(): Promise<SvgRasterizer> {
  const { Resvg } = await import("@resvg/resvg-js");
  const fontFiles = FACES.map((face) => faceFile(face));
  return async function* rasterize(svgs, width, height, background) {
    for (const svg of svgs) {
      const rendered = new Resvg(svg, {
        fitTo: { mode: "width", value: width },
        // SVG viewBox letterboxing lies outside the SVG's own background rect.
        // Resvg 2.6.2's background option composites the whole output surface.
        // Nothing is composited behind a transparent file.
        ...(background === TRANSPARENT ? {} : { background }),
        font: { fontFiles, loadSystemFonts: true, defaultFontFamily: PLAIN_FACE.family },
      }).render();
      if (rendered.width !== width || rendered.height !== height) {
        throw new RangeError(
          `resvg rendered ${rendered.width}x${rendered.height} for a ${width}x${height} frame`,
        );
      }
      yield rendered.pixels;
    }
  };
}

/** The `gifenc` encoder, loaded on demand. */
export async function gifEncoder(): Promise<GifEncoderLib> {
  const loaded = (await import("gifenc")) as unknown as {
    default?: Partial<GifEncoderLib>;
  } & Partial<GifEncoderLib>;
  // Its published shape is a default export whose properties are the three
  // functions, and a named export where a bundler unwrapped it.
  const lib = (loaded.default ?? loaded) as Partial<GifEncoderLib>;
  if (
    typeof lib.GIFEncoder !== "function" ||
    typeof lib.quantize !== "function" ||
    typeof lib.applyPalette !== "function"
  ) {
    throw new Error("gifenc did not expose GIFEncoder, quantize and applyPalette");
  }
  return lib as GifEncoderLib;
}

/** Frames encoded as GIF89a bytes, in Node. */
export async function encodeGif(
  animation: SvgAnimation,
  maxColors = 128,
): Promise<Uint8Array> {
  const [rasterize, lib] = await Promise.all([nodeSvgRasterizer(), gifEncoder()]);
  return encodeSvgAnimation(animation, rasterize, lib, maxColors);
}
