/**
 * Purpose: take a program off the canvas -- as a picture, PNG or SVG, as a GIF,
 *   or as a video of it playing -- at the size asked for, on the canvas's colour
 *   or on nothing.
 * Assumes: a browser with a canvas, the page serving the bundled faces where
 *   `servedFace` says and the video encoder beside it as `workspace-video.js`,
 *   and every frame drawn at one size, `drawing`, which is the view's own
 *   [source: src/workspace/run.ts `exportFrame`, `animationOf` and
 *   `scaledAnimation`, which draw every frame at the size they answer].
 * Guarantees: every export draws from the SAME drawings the canvas shows, so
 *   what is saved is what was on screen, and each is written at the size asked
 *   for rather than at whatever the canvas is zoomed to: a frame is drawn by
 *   the browser at that size from the vector drawing, never scaled up from a
 *   smaller raster. A frame drawn from a batch is the frame drawn alone
 *   [measured 2026-09-28T01:09:47+10:00: ai-tmp/probe-fonts/ai-probe-batch-real.mjs,
 *   every frame of the factorial and fold GIFs identical at 16 to 128 frames an
 *   image; measured 2026-09-29T22:17:21+10:00: ai-tmp/ai-export/ai-probe-drive.mjs,
 *   factorial's frames identical batched and alone at 898x450, 2158x1080 and
 *   4316x2160]. Its text is set in the bundled faces, which each image a batch
 *   of frames is drawn from carries [tested 2026-09-29T23:05:00+10:00:
 *   tools/workspace-typography.mjs and tools/workspace-export.mjs in Chrome
 *   154, which tools/workspace-page.mjs --check runs]. On
 *   `TRANSPARENT` nothing is drawn behind the drawing: a PNG and an SVG keep
 *   every pixel's alpha, a WebM its alpha channel, a GIF its one transparent
 *   colour. A video's frame n is the canvas at n/fps seconds, however long the
 *   frame took to draw.
 * Fails when: the browser cannot rasterize an SVG, cannot fetch a bundled face
 *   or the video encoder, cannot make a canvas the size asked for, or cannot
 *   encode the video asked for. Each says which, rather than saving an empty
 *   file, a smaller one, or one in a face the drawing did not ask for.
 * Owns resources: one canvas per export, and one batch of frames' image at a
 *   time; a cancelled video releases its encoder before the refusal returns.
 * Decides: the GIF is encoded by `raster.ts`'s own encoder, the one the command
 *   line writes with, and only the RASTERIZER differs -- resvg there, a canvas
 *   here. That is the seam `raster.ts` was written with, and it means the two
 *   sides cannot pace or quantize a GIF differently. `FRAMES_PER_IMAGE`, how
 *   many frames one image carries.
 */

import { FACES } from "../color.js";
import {
  encodeSvgAnimation,
  gifEncoder,
  type SvgAnimation,
  type SvgRasterizer,
} from "../raster.js";
import { embedFaces, faceDataUrl, servedFace } from "../typefaces.js";
import type { VideoPlan, VideoWriter } from "./video.js";

/** A size in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * The background that draws nothing, which is what the drawings themselves
 * are given to draw no plate [source 2026-10-01T01:23:19+10:00:
 * src/workspace/app/drawing.ts `paintProgram`, which draws every card on
 * "none"].
 */
export const TRANSPARENT = "none";

/** The bundled faces as `data:` URLs by file, once the page has fetched them. */
let fetchedFaces: Promise<ReadonlyMap<string, string>> | null = null;

/**
 * The bundled faces as the `data:` URLs an image carries them in, fetched once
 * from where the page serves them. An image of an SVG loads nothing from
 * outside itself but a `data:` URL [measured 2026-09-28T00:16:38+10:00:
 * ai-tmp/probe-fonts/ai-probe-blob-font.mjs, Chrome 153], so a face the page
 * has loaded is carried in again. A fetch that fails is refused by name and
 * tried afresh by the next export.
 */
function facesAsData(): Promise<ReadonlyMap<string, string>> {
  fetchedFaces ??= Promise.all(
    FACES.map(async (face) => {
      const response = await fetch(new URL(servedFace(face), document.baseURI));
      if (!response.ok) {
        throw new Error(`the page could not fetch the face ${face.file}: ${response.status}`);
      }
      return [face.file, faceDataUrl(new Uint8Array(await response.arrayBuffer()))] as const;
    }),
  ).then(
    (pairs) => new Map(pairs),
    (error: unknown) => {
      fetchedFaces = null;
      throw error;
    },
  );
  return fetchedFaces;
}

/**
 * How many frames one image carries.
 *
 * An image pays once for the faces it carries, and a frame cut from it costs
 * its own drawing on top, so a frame costs about C/B + c for B frames to an
 * image. Over every frame of the catalog's factorial and fold GIFs, graph and
 * side by side, a frame took 98 to 207 ms drawn alone, 8.6 to 16.5 at 32 to an
 * image, 7.3 to 14.9 at 64 and 7.2 to 13.8 at 128, every frame identical to
 * its own drawing alone at every size [measured 2026-09-28T01:09:47+10:00:
 * ai-tmp/probe-fonts/ai-probe-batch-real.mjs, Chrome 153]. At 64 a frame is
 * within a tenth of what 128 gives, while an image of those frames, 47 to 70
 * KiB each, holds at most 4.4 MiB of them beside its faces. Drawn at 4316 by
 * 2160, 16 and 64 to an image both cost 19.9 ms a frame against 140 alone
 * [measured 2026-09-29T22:17:21+10:00: ai-tmp/ai-export/ai-probe-drive.mjs,
 * Chrome 154], so the same batch serves a video at any size offered.
 */
const FRAMES_PER_IMAGE = 64;

/** An SVG document as an image, once it has loaded. */
async function imageOf(svg: string): Promise<HTMLImageElement> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("the browser could not read this drawing"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  return image;
}

/**
 * A drawing `drawing` big, as a document `output` big: the drawing's own
 * document nested whole, which keeps its view box and ids, in a viewport the
 * output's size. The browser draws a nested viewport's content at the
 * viewport's size, so a larger output is drawn sharper, not stretched.
 * Stretched to fill rather than letterboxed, since a video's sides are
 * rounded to even and would otherwise leave a hairline of background.
 */
function sized(svg: string, drawing: Size, output: Size, y = 0): string {
  return (
    `<svg y="${y}" width="${output.width}" height="${output.height}" ` +
    `viewBox="0 0 ${drawing.width} ${drawing.height}" preserveAspectRatio="none">${svg}</svg>`
  );
}

/**
 * Frames stacked one under the next in one document that carries the faces
 * they are set in, each at the output's size.
 *
 * An id is document-wide, so frames sharing one document need their ids apart,
 * as `graphFrameSvg` says of any page holding several drawings; every frame of
 * an animation names its own [source: src/workspace/run.ts `animationOf`].
 */
function stacked(
  frames: readonly string[],
  drawing: Size,
  output: Size,
  faces: ReadonlyMap<string, string>,
): string {
  const tall = output.height * frames.length;
  const document =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}" height="${tall}" viewBox="0 0 ${output.width} ${tall}">` +
    frames.map((svg, at) => sized(svg, drawing, output, at * output.height)).join("") +
    "</svg>";
  return embedFaces(document, FACES, (face) => faces.get(face.file) as string);
}

/** A canvas of this size and its 2d context, or the reason there is none. */
function surface(size: Size, purpose: string, readBack = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d", { willReadFrequently: readBack });
  if (context === null) throw new Error(`this browser has no 2d canvas to ${purpose}`);
  return [canvas, context];
}

/**
 * Whether this browser can draw into a canvas this big. A browser past its
 * canvas limit hands out a context that draws nothing, so a pixel is drawn at
 * the far corner and read back through a one-pixel canvas, and both canvases
 * are emptied after, which is what releases Safari's canvas memory [source:
 * jhildenbiddle/canvas-size 8d9428ca2edee7f2644dbf8a3d98914e6a0e8e90
 * src/canvas-test.js `canvasTest`, MIT].
 */
export function canvasHolds(size: Size): boolean {
  const test = document.createElement("canvas");
  const crop = document.createElement("canvas");
  test.width = size.width;
  test.height = size.height;
  crop.width = 1;
  crop.height = 1;
  const drawn = test.getContext("2d");
  const read = crop.getContext("2d", { willReadFrequently: true });
  let holds = false;
  if (drawn !== null && read !== null) {
    drawn.fillRect(size.width - 1, size.height - 1, 1, 1);
    read.drawImage(test, size.width - 1, size.height - 1, 1, 1, 0, 0, 1, 1);
    holds = read.getImageData(0, 0, 1, 1).data[3] !== 0;
  }
  for (const canvas of [test, crop]) {
    canvas.width = 0;
    canvas.height = 0;
  }
  return holds;
}

/** Refuse a size this browser cannot draw, by its size. */
function holding(size: Size): void {
  if (!canvasHolds(size)) {
    throw new RangeError(`this browser cannot draw a picture ${size.width} × ${size.height} pixels; choose a smaller size`);
  }
}

/**
 * Frames drawn into `context` one after another, each `drawing` big drawn at
 * `output` size on `background`, yielding each frame's index once it is on
 * the canvas.
 *
 * Takes any iterable, so a video's frames are made as they are needed and at
 * most one image's worth are held. Through a data URL and an `Image` rather
 * than through the DOM: an image is rendered in isolation, so nothing on the
 * page can change what is written, and it is the only way to get an SVG onto a
 * canvas at all.
 *
 * Time: one image per `FRAMES_PER_IMAGE` frames, and one draw per frame.
 */
async function* drawInto(
  context: CanvasRenderingContext2D,
  frames: Iterable<string>,
  drawing: Size,
  output: Size,
  background: string,
): AsyncGenerator<number> {
  const faces = await facesAsData();
  const next = frames[Symbol.iterator]();
  let index = 0;
  for (;;) {
    const batch: string[] = [];
    for (let taken = next.next(); ; taken = next.next()) {
      if (taken.done === true) break;
      batch.push(taken.value);
      if (batch.length === FRAMES_PER_IMAGE) break;
    }
    if (batch.length === 0) return;
    const image = await imageOf(stacked(batch, drawing, output, faces));
    for (let at = 0; at < batch.length; at += 1) {
      // Cleared first, or a transparent frame would keep the one before it.
      context.clearRect(0, 0, output.width, output.height);
      if (background !== TRANSPARENT) {
        context.fillStyle = background;
        context.fillRect(0, 0, output.width, output.height);
      }
      context.drawImage(image, 0, at * output.height, output.width, output.height, 0, 0, output.width, output.height);
      yield index;
      index += 1;
    }
  }
}

/**
 * Frames drawn into a canvas, as the bytes a GIF frame is made of: the
 * rasterizer `raster.ts` encodes a GIF through, each frame drawn at the size
 * the animation already is.
 */
export function canvasRasterizer(): SvgRasterizer {
  return async function* rasterize(svgs, width, height, background) {
    const size = { width, height };
    holding(size);
    const [, context] = surface(size, "rasterize into", true);
    for await (const _ of drawInto(context, svgs, size, size, background)) {
      yield context.getImageData(0, 0, width, height).data;
    }
  };
}

/** One drawing, `drawing` big, as a PNG `output` big, drawn by the rasterizer every export draws with. */
export async function pictureOf(svg: string, drawing: Size, output: Size, background: string): Promise<Blob> {
  holding(output);
  const [canvas, context] = surface(output, "draw into");
  for await (const _ of drawInto(context, [svg], drawing, output, background)) {
    // One frame, drawn where the picture is taken from.
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error(`the browser would not encode a ${output.width} × ${output.height} picture`));
      else resolve(blob);
    }, "image/png");
  });
}

/**
 * One drawing as an SVG file that stands alone: the drawing itself, which has
 * no resolution, opening at `output` size and carrying the faces it is set in
 * as `data:` URLs, so it looks the same wherever it is opened.
 */
export async function vectorOf(svg: string, drawing: Size, output: Size): Promise<Blob> {
  const faces = await facesAsData();
  const document = embedFaces(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}" height="${output.height}" ` +
      `viewBox="0 0 ${output.width} ${output.height}">${sized(svg, drawing, output)}</svg>`,
    FACES,
    (face) => faces.get(face.file) as string,
  );
  return new Blob([document], { type: "image/svg+xml;charset=utf-8" });
}

/**
 * A whole run, as a GIF, written by the same encoder the command line uses.
 * `onProgress` hears after every frame is drawn; an aborted `signal` stops at
 * the next frame.
 */
export async function gifOf(
  animation: SvgAnimation,
  onProgress?: (drawn: number, of: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const rasterize = canvasRasterizer();
  const counted: SvgRasterizer = async function* (svgs, width, height, background) {
    let drawn = 0;
    for await (const rgba of rasterize(svgs, width, height, background)) {
      signal?.throwIfAborted();
      yield rgba;
      drawn += 1;
      onProgress?.(drawn, svgs.length);
    }
  };
  const bytes = await encodeSvgAnimation(animation, counted, await gifEncoder());
  return new Blob([bytes as BlobPart], { type: "image/gif" });
}

/** A video's frames: how many, each one's own size, what is behind them, and the frames themselves, made as they are asked for. */
export interface VideoFrames {
  readonly count: number;
  readonly drawing: Size;
  readonly background: string;
  readonly frames: Iterable<string>;
}

/** The video encoder, loaded the first time a video is asked about. */
let encoder: Promise<typeof import("./video.js")> | null = null;

/**
 * The video encoder module, bundled apart as `workspace-video.js` so the page
 * carries the muxer only once a video is asked about. A load that fails is
 * refused by name and tried afresh next time.
 */
export function videoEncoder(): Promise<typeof import("./video.js")> {
  const url = new URL("workspace-video.js", document.baseURI).href;
  encoder ??= (import(url) as Promise<typeof import("./video.js")>).catch((error: unknown) => {
    encoder = null;
    throw new Error(`the page could not load its video encoder: ${(error as Error).message}`);
  });
  return encoder;
}

/**
 * A whole run, as a video: each frame drawn into a canvas the video's size,
 * then taken by the encoder at its own timestamp. `onProgress` hears after
 * every frame; an aborted `signal` stops the drawing at the next frame and
 * releases the encoder before the refusal returns.
 *
 * Time: F frame draws and encodes for F frames; the encoder paces the drawing,
 * so at most its queue of frames is waiting at once.
 */
export async function videoOf(
  video: VideoFrames,
  plan: VideoPlan,
  onProgress?: (drawn: number, of: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted();
  const { openVideo } = await videoEncoder();
  const [canvas, context] = surface(plan, "record from");
  const writer: VideoWriter = await openVideo(plan, canvas);
  try {
    for await (const at of drawInto(context, video.frames, video.drawing, plan, video.background)) {
      signal?.throwIfAborted();
      await writer.add(at);
      onProgress?.(at + 1, video.count);
    }
    signal?.throwIfAborted();
    return await writer.finish();
  } catch (error) {
    await writer.cancel();
    throw error;
  }
}

/** Put a file in front of the reader. */
export function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Revoked on the next turn of the loop, once the click has been taken.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A name a file can have, from a program's own. */
export function fileName(name: string, extension: string): string {
  const stem = name.trim().replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${stem === "" ? "program" : stem}.${extension}`;
}
