/**
 * Purpose: take a program off the canvas -- as a picture, as a GIF, or as a
 *   video of it playing.
 * Assumes: a browser with a canvas, and for video a `MediaRecorder`, which is
 *   the only one of the three that is not everywhere.
 * Guarantees: every export draws from the SAME drawings the canvas shows, so
 *   what is saved is what was on screen, and each is written at the size the
 *   run was laid out at rather than at whatever the canvas is zoomed to.
 * Fails when: the browser cannot rasterize an SVG, or has no `MediaRecorder`.
 *   Each says which, rather than saving an empty file.
 * Decides: the GIF is encoded by `raster.ts`'s own encoder, the one the command
 *   line writes with, and only the RASTERIZER differs -- resvg there, a canvas
 *   here. That is the seam `raster.ts` was written with, and it means the two
 *   sides cannot pace or quantize a GIF differently.
 */

import { CANVAS_BG } from "../color.js";
import {
  encodeSvgAnimation,
  gifEncoder,
  type SvgAnimation,
  type SvgRasterizer,
} from "../raster.js";

/**
 * An SVG drawn into a canvas, as the bytes a GIF frame is made of.
 *
 * Through a data URL and an `Image` rather than through the DOM: an image is
 * rendered in isolation, so nothing on the page can change what is written,
 * and it is the only way to get an SVG onto a canvas at all.
 *
 * The document has no external font, so the one face the drawings ask for
 * (`ui-monospace, monospace`) resolves to the reader's own, which is what the
 * canvas shows too.
 */
export function canvasRasterizer(): SvgRasterizer {
  return async (svg, width, height, background) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("this browser has no 2d canvas to rasterize into");
    const image = new Image(width, height);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("the browser could not read this drawing"));
      image.src = url;
    });
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  };
}

/** One drawing, as a PNG. */
export async function pictureOf(
  svg: string,
  width: number,
  height: number,
  background = CANVAS_BG,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("this browser has no 2d canvas to draw into");
  const image = new Image(width, height);
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("the browser could not read this drawing"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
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
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("this browser has no 2d canvas to record from");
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
  recorder.start();
  const rasterize = canvasRasterizer();
  for (const [at, frame] of frames.entries()) {
    const rgba = await rasterize(frame.svg, width, height, background);
    context.putImageData(
      new ImageData(new Uint8ClampedArray(rgba), width, height),
      0,
      0,
    );
    // One frame per drawing, held for as long as the drawing is held: the
    // recorder takes what it is given, so the pacing is written by asking for
    // the frame and then waiting the delay.
    track.requestFrame();
    onProgress?.(at + 1, frames.length);
    await new Promise((resolve) => setTimeout(resolve, Math.max(1, frame.delay)));
  }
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
