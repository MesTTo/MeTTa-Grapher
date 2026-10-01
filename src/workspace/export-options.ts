/**
 * Purpose: decide what an export will be before anything is drawn: the pixel
 *   size a picture, GIF or video is asked for, the moment of the run each
 *   video frame shows, and the reader's export choices as they are kept
 *   between visits.
 * Assumes: a run's paces are its steps in order, each with its morph's length,
 *   the live view's own paces, which no frame budget has squeezed [source:
 *   src/workspace/model.ts `Run.paces`, paced by src/gif.ts `stepPaces` with
 *   no max-frames for a view that draws on demand].
 * Guarantees: a video frame at time t shows what the run shows t after it
 *   starts: its opening for `holdMs`, then each step's morph at the fraction of
 *   its length that has passed and its settled state for `holdMs`, the last
 *   one `endHoldMs` longer; every frame lasts 1/fps of a second, so the video
 *   runs at one constant rate. A video's sides are even, as the 4:2:0 frames
 *   every browser encoder writes need. Stored choices are read back only as
 *   choices this module could have written [tested 2026-09-29T23:04:07+10:00:
 *   test/export-options.test.ts, 11 of 11 over generated drawings, paces and
 *   stored JSON].
 * Decides: the presets offered (1x to 4x for pictures and GIFs, 720p to 4K for
 *   video, a video's `p` being its short side as a player labels a video that
 *   is not 16:9), the frame rates (30 and 60), the speeds (half to twice the
 *   run's own), and the defaults a first export opens on.
 */

import type { Pace, TransitionSample } from "../gif.js";
import { RefusedPreference } from "./preferences.js";

export const EXPORT_KINDS = ["picture", "gif", "video"] as const;
/** What an export writes: one drawing, or the whole run as a GIF or a video. */
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const PICTURE_TYPES = ["png", "svg"] as const;
/** A picture as pixels, or as the drawing itself, which has no resolution to choose. */
export type PictureType = (typeof PICTURE_TYPES)[number];

export const VIDEO_ENCODINGS = ["mp4-h264", "webm-vp9", "mp4-av1"] as const;
/** A video's container and codec, together, since each pair is what a player either plays or does not. */
export type VideoEncoding = (typeof VIDEO_ENCODINGS)[number];

export const BACKDROPS = ["canvas", "transparent"] as const;
/** What is behind the drawing in the file: the canvas's colour, or nothing. */
export type Backdrop = (typeof BACKDROPS)[number];

export const FRAME_RATES = [30, 60] as const;
export type FrameRate = (typeof FRAME_RATES)[number];

export const QUALITIES = ["standard", "high", "maximum"] as const;
export type VideoQuality = (typeof QUALITIES)[number];

/** Seconds a video holds its last state beyond the run's own hold, which is a moment to read the answer. */
export const END_HOLDS = [0, 1, 2, 3] as const;
export type EndHold = (typeof END_HOLDS)[number];

/** How much faster than the run's own pace a video plays: 1 is the pace the canvas and a GIF play at. */
export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** The multiples of its drawing's size a picture or GIF is offered at. */
export const SCALES = [1, 2, 3, 4] as const;
/** The short sides a video is offered at: 720p, 1080p, 1440p and 4K. */
export const RESOLUTIONS = [720, 1080, 1440, 2160] as const;

/** The widest a custom size may be asked for; whether the browser can draw or encode it is asked of the browser. */
export const MAX_CUSTOM_WIDTH = 16384;

/** How big an export is asked to be: one of its kind's presets, or a width in pixels. */
export type SizeChoice = { readonly preset: number } | { readonly width: number };

/** Everything the export panel asks, as it is kept between visits. The lane is not kept: it follows the card. */
export interface ExportChoices {
  readonly kind: ExportKind;
  readonly backdrop: Backdrop;
  readonly sizes: Readonly<Record<ExportKind, SizeChoice>>;
  readonly pictureType: PictureType;
  readonly encoding: VideoEncoding;
  readonly fps: FrameRate;
  readonly quality: VideoQuality;
  readonly speed: Speed;
  readonly endHold: EndHold;
}

export const DEFAULT_CHOICES: ExportChoices = {
  kind: "video",
  backdrop: "canvas",
  sizes: { picture: { preset: 2 }, gif: { preset: 1 }, video: { preset: 1080 } },
  pictureType: "png",
  encoding: "mp4-h264",
  fps: 60,
  quality: "high",
  speed: 1,
  endHold: 1,
};

/** The presets a kind of export offers. */
export function presetsOf(kind: ExportKind): readonly number[] {
  return kind === "video" ? RESOLUTIONS : SCALES;
}

/** Whether an encoding's container can carry an alpha channel: WebM can, as side data beside each frame; MP4 cannot. */
export function keepsAlpha(encoding: VideoEncoding): boolean {
  return encoding === "webm-vp9";
}

/** The file extension and MIME type an encoding writes. */
export function containerOf(encoding: VideoEncoding): { readonly extension: "mp4" | "webm"; readonly mime: string } {
  return encoding === "webm-vp9" ? { extension: "webm", mime: "video/webm" } : { extension: "mp4", mime: "video/mp4" };
}

/** Even, as 4:2:0 frames need: H.264, VP9 and AV1 as browsers encode them halve the chroma planes in both directions. */
function even(value: number): number {
  return Math.max(2, 2 * Math.round(value / 2));
}

/** A size in pixels, and the multiple of the drawing's own size it is. */
export interface PixelSize {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

/**
 * The size an export is asked for, from its drawing's own size.
 *
 * A picture or GIF preset multiplies the drawing; a video preset is the short
 * side, so a wide run at 1080p is 1080 pixels tall and a tall one 1080 wide,
 * which is how a player names a video that is not 16:9. A width scales the
 * drawing to it. A video's sides are then made even.
 */
export function outputSize(kind: ExportKind, drawing: { readonly width: number; readonly height: number }, size: SizeChoice): PixelSize {
  const scale = "width" in size
    ? size.width / drawing.width
    : kind === "video" ? size.preset / Math.min(drawing.width, drawing.height) : size.preset;
  if (kind === "video") {
    return { width: even(drawing.width * scale), height: even(drawing.height * scale), scale };
  }
  const [width, height] = scaledSize(drawing.width, drawing.height, scale);
  return { width, height, scale };
}

/**
 * A drawing's size at `scale`, rounded to whole pixels and at least one on
 * each side: what a picture and a GIF are made at, and what `scaledAnimation`
 * in src/workspace/run.ts draws an animation at.
 */
export function scaledSize(width: number, height: number, scale: number): readonly [number, number] {
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/** A preset's name as the panel shows it: `2x`, or `1080p` and `4K`. */
export function presetName(kind: ExportKind, preset: number): string {
  if (kind !== "video") return `${preset}×`;
  return preset === 2160 ? "4K" : `${preset}p`;
}

/** How long a run of these paces plays, in milliseconds: its opening hold, then each step's morph and the hold after it, and `endHoldMs` more. */
export function runLength(paces: readonly Pace[], holdMs: number, endHoldMs: number): number {
  return holdMs + paces.reduce((sum, pace) => sum + pace.morphMs + holdMs, 0) + endHoldMs;
}

/**
 * How long a video of these paces lasts, in milliseconds, and how many frames
 * it has at `fps`: one for every 1/fps of the run, and never so few that the
 * last frame falls before the last morph has ended, so a video always ends on
 * the run's final state however short its holds.
 */
export function videoLength(
  paces: readonly Pace[],
  holdMs: number,
  endHoldMs: number,
  fps: number,
): { readonly durationMs: number; readonly frames: number } {
  const durationMs = runLength(paces, holdMs, endHoldMs);
  // The first frame at or after the last morph's end, which has to be in the video.
  const settled = paces.length === 0 ? 0 : Math.ceil(((durationMs - holdMs - endHoldMs) * fps) / 1000);
  return { durationMs, frames: Math.max(1, Math.ceil((durationMs * fps) / 1000), settled + 1) };
}

/** Paces played `speed` times as fast: each morph shortened, the drawings each step has unchanged. */
export function atSpeed(paces: readonly Pace[], speed: number): Pace[] {
  if (!(speed > 0) || !Number.isFinite(speed)) throw new RangeError(`a speed must be a positive number, got ${speed}`);
  return paces.map((pace) => ({ drawings: pace.drawings, morphMs: pace.morphMs / speed }));
}

/**
 * The sample every frame of a video shows, in order, at `fps` frames a second.
 *
 * Frame n shows the run n/fps seconds after it starts. Inside a step's morph
 * that is the fraction of the morph that has passed, so a morph is drawn at
 * as many evenly spaced moments as the frame rate gives it rather than the
 * frames a GIF's budget allows; a frame falling exactly on a step's start
 * shows the settled state before it. `null` is the run's opening.
 *
 * Time: O(F + T) for F frames and T steps, one pass over both.
 */
export function* videoSamples(
  paces: readonly Pace[],
  holdMs: number,
  endHoldMs: number,
  fps: number,
): Generator<TransitionSample | null> {
  if (!(fps > 0) || !Number.isFinite(fps)) throw new RangeError(`a video's frame rate must be a positive number, got ${fps}`);
  const { frames } = videoLength(paces, holdMs, endHoldMs, fps);
  const duration = 1000 / fps;
  // Where each step's morph starts; the step's settled hold follows its morph.
  let step = 0;
  let start = holdMs;
  for (let frame = 0; frame < frames; frame += 1) {
    const at = (frame * 1000) / fps;
    while (step < paces.length && at >= start + (paces[step] as Pace).morphMs + holdMs) {
      start += (paces[step] as Pace).morphMs + holdMs;
      step += 1;
    }
    if (step >= paces.length) {
      yield paces.length === 0 ? null : { index: paces.length, amount: 1, duration };
      continue;
    }
    const morph = (paces[step] as Pace).morphMs;
    if (at <= start) {
      yield step === 0 ? null : { index: step, amount: 1, duration };
    } else if (at < start + morph) {
      yield { index: step + 1, amount: (at - start) / morph, duration };
    } else {
      yield { index: step + 1, amount: 1, duration };
    }
  }
}

// ----------------------------------------------------------- stored choices

function one<T extends string | number>(name: string, value: unknown, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) {
    throw new RefusedPreference(`${name} was ${JSON.stringify(value)}, not one of ${allowed.join(", ")}`);
  }
  return value as T;
}

function sizeChoice(kind: ExportKind, value: unknown): SizeChoice {
  if (typeof value !== "object" || value === null) throw new RefusedPreference(`the ${kind} size was not an object`);
  const said = value as Record<string, unknown>;
  if ("preset" in said) return { preset: one(`the ${kind} preset`, said["preset"], presetsOf(kind)) };
  const width = said["width"];
  if (typeof width === "number" && Number.isInteger(width) && width >= 2 && width <= MAX_CUSTOM_WIDTH) return { width };
  throw new RefusedPreference(`the ${kind} size was neither a preset nor a whole width from 2 to ${MAX_CUSTOM_WIDTH}`);
}

/**
 * Stored choices read back. A choice that is missing takes its default, so
 * choices kept before a new one existed still read; a choice that is present
 * but is not one this module offers refuses the whole, naming it.
 */
export function decodeChoices(stored: unknown): ExportChoices {
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) {
    throw new RefusedPreference("the export choices were not an object");
  }
  const said = stored as Record<string, unknown>;
  const pick = <K extends keyof ExportChoices>(key: K, read: (value: unknown) => ExportChoices[K]): ExportChoices[K] =>
    key in said ? read(said[key]) : DEFAULT_CHOICES[key];
  return {
    kind: pick("kind", (value) => one("the export kind", value, EXPORT_KINDS)),
    backdrop: pick("backdrop", (value) => one("the background", value, BACKDROPS)),
    sizes: pick("sizes", (value) => {
      if (typeof value !== "object" || value === null) throw new RefusedPreference("the sizes were not an object");
      const sizes = value as Record<string, unknown>;
      return Object.fromEntries(EXPORT_KINDS.map((kind) => [
        kind,
        kind in sizes ? sizeChoice(kind, sizes[kind]) : DEFAULT_CHOICES.sizes[kind],
      ])) as Record<ExportKind, SizeChoice>;
    }),
    pictureType: pick("pictureType", (value) => one("the picture type", value, PICTURE_TYPES)),
    encoding: pick("encoding", (value) => one("the video encoding", value, VIDEO_ENCODINGS)),
    fps: pick("fps", (value) => one("the frame rate", value, FRAME_RATES)),
    quality: pick("quality", (value) => one("the quality", value, QUALITIES)),
    speed: pick("speed", (value) => one("the speed", value, SPEEDS)),
    endHold: pick("endHold", (value) => one("the final hold", value, END_HOLDS)),
  };
}
