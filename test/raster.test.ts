/**
 * Purpose: verify that raster output preserves the caller's background and SVG
 *   paint, draws text in the bundled faces, and draws a character they lack in
 *   a face of the system's; and that a GIF on no background keeps a
 *   transparent colour in every frame and clears between frames.
 * [tested 2026-09-28T02:10:00+10:00: npm test]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import omggif from "omggif";
import { ROLE_STYLES } from "../src/color.js";
import { encodeGif, nodeSvgRasterizer } from "../src/raster.js";
import { faceAttributes } from "../src/typefaces.js";

/** One SVG as the RGBA its one raster is. */
async function rasterOf(svg: string, width: number, height: number, background: string): Promise<Uint8Array> {
  const rasterize = await nodeSvgRasterizer();
  const rasters: (Uint8Array | Uint8ClampedArray)[] = [];
  for await (const raster of rasterize([svg], width, height, background)) rasters.push(raster);
  assert.equal(rasters.length, 1, "one raster for one frame");
  return Uint8Array.from(rasters[0] as Uint8Array);
}

test("unpainted pixels and viewBox letterboxing keep the requested background", async () => {
  await fc.assert(fc.asyncProperty(
    fc.tuple(...Array.from({ length: 3 }, () => fc.integer({ min: 0, max: 255 }))),
    async (rgb) => {
      const background = `rgb(${rgb.join(",")})`;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="2" viewBox="0 0 2 2"><rect width="1" height="2" fill="red"/></svg>';
      const pixels = await rasterOf(svg, 4, 2, background);
      const pixel = (x: number) => [...pixels.slice(x * 4, x * 4 + 4)];
      assert.deepEqual(pixel(0), [...rgb, 255], "letterbox");
      assert.deepEqual(pixel(1), [255, 0, 0, 255], "SVG paint");
      assert.deepEqual(pixel(2), [...rgb, 255], "unpainted SVG area");
      assert.deepEqual(pixel(3), [...rgb, 255], "letterbox");
    },
  ), { numRuns: 32 });
});

test("resvg draws the bundled faces, and a system face for a character they lack", async () => {
  const drawn = (attributes: string, said: string) =>
    rasterOf(
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40">' +
        `<text x="8" y="28" font-size="24" fill="#ffffff" ${attributes}>${said}</text></svg>`,
      160, 40, "#000000",
    );
  const variable = faceAttributes(ROLE_STYLES.variable.face);
  const plain = 'font-family="monospace" font-weight="400" font-style="normal"';
  const blank = await drawn(variable, "");
  const inFace = await drawn(variable, "(λ $x)");
  const inSystem = await drawn(plain, "(λ $x)");
  assert.notDeepEqual(inFace, blank, "the bundled face drew nothing");
  assert.notDeepEqual(inFace, inSystem, "the text was drawn in the system's monospace, not the bundled face");
  // No bundled face has 漢, so resvg falls back to a system face for it.
  assert.notDeepEqual(await drawn(variable, "漢"), blank, "a character the faces lack was dropped");
});

test("a transparent GIF keeps its transparent pixels in every frame", async () => {
  // A square that moves: where it is, opaque; everywhere else, nothing, in
  // each frame, and each frame cleared before the next so none shows through.
  const square = (x: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="4"><rect x="${x}" width="4" height="4" fill="#79c0ff"/></svg>`;
  const bytes = await encodeGif({ frames: [{ svg: square(0), delay: 100 }, { svg: square(4), delay: 100 }], width: 8, height: 4, background: "none" });
  const reader = new omggif.GifReader(bytes);
  assert.equal(reader.numFrames(), 2);
  for (const [at, [inside, outside]] of [[0, [1, 6]], [1, [6, 1]]] as const) {
    const info = reader.frameInfo(at);
    assert.notEqual(info.transparent_index, null, `frame ${at} has a transparent colour`);
    assert.equal(info.disposal, 2, `frame ${at} is cleared before the next`);
    const pixels = new Uint8Array(8 * 4 * 4);
    reader.decodeAndBlitFrameRGBA(at, pixels);
    assert.equal(pixels[inside * 4 + 3], 255, `frame ${at} draws its square`);
    assert.equal(pixels[outside * 4 + 3], 0, `frame ${at} is transparent beside its square`);
  }
  // On a colour, nothing is transparent.
  const opaque = new omggif.GifReader(await encodeGif({ frames: [{ svg: square(0), delay: 100 }], width: 8, height: 4, background: "#1b1d23" }));
  assert.equal(opaque.frameInfo(0).transparent_index, null);
});
