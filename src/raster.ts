/**
 * Purpose: turn drawn frames into an animated GIF.
 * Assumes: every frame is the same size, which the stage guarantees, and the
 *   rasterizer answers exactly `width * height * 4` bytes of RGBA.
 * Guarantees: the same frames encode to the same bytes every time; a frame that
 *   rasterizes to the wrong size is refused rather than written, because a GIF
 *   built from a short buffer is a corrupt file rather than a wrong picture.
 *   Node rasterization composites uncovered pixels over the requested background.
 *   [tested: test/raster.test.ts; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
 * Fails when: there are no frames, or the size is not a positive integer.
 * Decides: 128 colours by default. The palette is per frame, so a drawing that
 *   changes colour mid-run keeps both.
 * [source: MeTTaScript packages/grapher/src/svg-gif.ts, the same encoder shape]
 */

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
  readonly background: string;
}

/**
 * One SVG frame as `width * height * 4` bytes of RGBA.
 *
 * Supplied rather than imported, because this is the one part of encoding that
 * differs by platform: Node rasterizes with resvg, a browser draws into a
 * canvas. Everything else about a GIF is the same either side.
 */
export type SvgRasterizer = (
  svg: string,
  width: number,
  height: number,
  background: string,
) => Promise<Uint8Array | Uint8ClampedArray>;

/** The part of `gifenc` this uses, named so a caller may supply its own. */
export interface GifEncoderLib {
  GIFEncoder(): {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options: { palette: number[][]; delay: number },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number): number[][];
  applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: number[][]): Uint8Array;
}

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
  for (const frame of frames) {
    const rgba = await rasterize(frame.svg, width, height, background);
    // A short buffer would be written as a picture made of whatever followed it
    // in memory, so it is refused here rather than encoded.
    if (rgba.byteLength !== expected) {
      throw new RangeError(
        `the rasterizer returned ${rgba.byteLength} bytes for ${width}x${height}; ` +
          `expected ${expected}`,
      );
    }
    const palette = lib.quantize(rgba, maxColors);
    gif.writeFrame(lib.applyPalette(rgba, palette), width, height, {
      palette,
      delay: frame.delay,
    });
  }
  gif.finish();
  return gif.bytes();
}

/**
 * The Node rasterizer, on resvg.
 *
 * resvg rather than any other SVG renderer, because the Python this is being
 * ported from rasterizes with resvg too, so a pixel that differs between the
 * two is a real difference in the drawing rather than a different renderer's
 * idea of a curve.
 *
 * Its rendered image carries the RGBA directly, so nothing goes through PNG.
 */
export async function nodeSvgRasterizer(): Promise<SvgRasterizer> {
  const { Resvg } = await import("@resvg/resvg-js");
  return (svg, width, height, background) => {
    const rendered = new Resvg(svg, {
      fitTo: { mode: "width", value: width },
      // SVG viewBox letterboxing lies outside the SVG's own background rect.
      // Resvg 2.6.2's background option composites the whole output surface.
      background,
      font: { defaultFontFamily: "monospace", loadSystemFonts: true },
    }).render();
    if (rendered.width !== width || rendered.height !== height) {
      throw new RangeError(
        `resvg rendered ${rendered.width}x${rendered.height} for a ${width}x${height} frame`,
      );
    }
    return Promise.resolve(rendered.pixels);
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
