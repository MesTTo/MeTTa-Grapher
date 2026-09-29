/**
 * Purpose: take a program off the canvas -- as a picture, as a GIF, or as a
 *   video of it playing.
 * Assumes: a browser with a canvas, the page serving the bundled faces where
 *   `servedFace` says, every frame of an animation drawn at the animation's own
 *   size, and for video a `MediaRecorder`, which is the only one of the three
 *   that is not everywhere [source: src/workspace/run.ts `animationOf` and
 *   `scaledAnimation`, which draw every frame at the size they answer].
 * Guarantees: every export draws from the SAME drawings the canvas shows, so
 *   what is saved depicts what was on screen. Output dimensions come from the
 *   run's natural size and the export's raster budget, independent of canvas
 *   zoom [source 2026-09-29T18:04:09+10:00: src/workspace/run.ts exportSize]. Its
 *   text is set in the bundled faces, which each image a batch of frames is
 *   drawn from carries, and a frame drawn from a batch is the frame drawn alone
 *   [measured 2026-09-28T01:09:47+10:00: ai-tmp/probe-fonts/ai-probe-batch-real.mjs,
 *   every frame of the factorial and fold GIFs, graph and side by side,
 *   identical at 16 to 128 frames an image; tested 2026-09-28T02:10:00+10:00:
 *   tools/workspace-typography.mjs, run by tools/workspace-page.mjs --check]. A
 *   video asks for each frame at the moment its pace says, however long a
 *   frame took to draw, so it runs as long as the animation.
 * Fails when: the browser cannot rasterize an SVG, cannot fetch a bundled face,
 *   or has no `MediaRecorder`. Each says which, rather than saving an empty
 *   file or one in a face the drawing did not ask for.
 * Decides: the GIF is encoded by `raster.ts`'s own encoder, the one the command
 *   line writes with, and only the RASTERIZER differs -- resvg there, a canvas
 *   here. That is the seam `raster.ts` was written with, and it means the two
 *   sides cannot pace or quantize a GIF differently. `FRAMES_PER_IMAGE`, how
 *   many frames one image carries.
 */

import { CANVAS_BG, FACES } from "../color.js";
import {
  encodeSvgAnimation,
  gifEncoder,
  type SvgAnimation,
  type SvgRasterizer,
} from "../raster.js";
import { embedFaces, faceDataUrl, servedFace } from "../typefaces.js";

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
 * KiB each, holds at most 4.4 MiB of them beside its faces.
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
 * Frames stacked one under the next in one document that carries the faces
 * they are set in. Each frame's own document goes in whole, which keeps its view
 * box and clips it to its own place.
 *
 * An id is document-wide, so frames sharing one document need their ids apart,
 * as `graphFrameSvg` says of any page holding several drawings; every frame of
 * an animation names its own [source: src/workspace/run.ts `animationOf`].
 */
function stacked(
  frames: readonly string[],
  width: number,
  height: number,
  faces: ReadonlyMap<string, string>,
): string {
  const tall = height * frames.length;
  const document =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${tall}" viewBox="0 0 ${width} ${tall}">` +
    frames.map((svg, at) => `<g transform="translate(0 ${at * height})">${svg}</g>`).join("") +
    "</svg>";
  return embedFaces(document, FACES, (face) => faces.get(face.file) as string);
}

/**
 * Frames drawn into a canvas, as the bytes a GIF frame is made of.
 *
 * Through a data URL and an `Image` rather than through the DOM: an image is
 * rendered in isolation, so nothing on the page can change what is written,
 * and it is the only way to get an SVG onto a canvas at all. `FRAMES_PER_IMAGE`
 * frames share one image, each cut out at its own offset.
 */
export function canvasRasterizer(): SvgRasterizer {
  return async function* rasterize(svgs, width, height, background) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("this browser has no 2d canvas to rasterize into");
    const faces = await facesAsData();
    for (let from = 0; from < svgs.length; from += FRAMES_PER_IMAGE) {
      const batch = svgs.slice(from, from + FRAMES_PER_IMAGE);
      const image = await imageOf(stacked(batch, width, height, faces));
      for (let at = 0; at < batch.length; at += 1) {
        context.fillStyle = background;
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, at * height, width, height, 0, 0, width, height);
        yield context.getImageData(0, 0, width, height).data;
      }
    }
  };
}

/** A canvas of this size and its 2d context, or the reason there is none. */
function surface(width: number, height: number, purpose: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error(`this browser has no 2d canvas to ${purpose}`);
  return [canvas, context];
}

/** One drawing, as a PNG, drawn by the rasterizer every export draws with. */
export async function pictureOf(
  svg: string,
  width: number,
  height: number,
  background = CANVAS_BG,
): Promise<Blob> {
  const [canvas, context] = surface(width, height, "draw into");
  for await (const rgba of canvasRasterizer()([svg], width, height, background)) {
    context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error("the browser would not encode this picture"));
      else resolve(blob);
    }, "image/png");
  });
}

/** A whole run, as a GIF, written by the same encoder the command line uses. */
export async function gifOf(animation: SvgAnimation): Promise<Blob> {
  const bytes = await encodeSvgAnimation(animation, canvasRasterizer(), await gifEncoder());
  return new Blob([bytes as BlobPart], { type: "image/gif" });
}

/**
 * A whole run, as a video.
 *
 * Recorded from a canvas the frames are drawn into at their own pacing, which
 * is what `MediaRecorder` is for: there is no way to hand it a list of frames
 * and their delays. The result is WebM, which is what every browser that has a
 * recorder can write.
 *
 * Each frame is asked for at the moment the paces before it add up to, not a
 * delay after the one before was drawn, so a frame that took longer to draw,
 * as the first of each image does, makes that frame late rather than the whole
 * video longer.
 */
export async function videoOf(
  animation: SvgAnimation,
  onProgress?: (drawn: number, of: number) => void,
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("this browser has no MediaRecorder, so it cannot write a video");
  }
  const { frames, width, height, background } = animation;
  if (frames.length === 0) throw new RangeError("no frames to record");
  const [canvas, context] = surface(width, height, "record from");
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) parts.push(event.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(parts, { type: "video/webm" }));
  });
  const until = (moment: number): Promise<unknown> =>
    new Promise((resolve) => setTimeout(resolve, Math.max(0, moment - performance.now())));
  recorder.start();
  let due = performance.now();
  let at = 0;
  for await (const rgba of canvasRasterizer()(frames.map((frame) => frame.svg), width, height, background)) {
    context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    await until(due);
    // One frame per drawing, held for as long as the drawing is held: the
    // recorder takes what it is given, so the pacing is written by asking for
    // the frame at its moment.
    track.requestFrame();
    due += Math.max(1, (frames[at] as (typeof frames)[number]).delay);
    at += 1;
    onProgress?.(at, frames.length);
  }
  // The last frame is held for its own pace before the recording ends.
  await until(due);
  recorder.stop();
  return done;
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
