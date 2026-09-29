/**
 * Purpose: encode frames drawn into a canvas as an MP4 or WebM file, frame by
 *   frame at exact timestamps, and say beforehand whether this browser can.
 * Assumes: a browser with WebCodecs. This module is bundled on its own,
 *   `workspace-video.js`, and loaded only when a video is asked about, so the
 *   page does not carry the muxer until then [source: tools/bundle-workspace.mjs,
 *   the video build].
 * Guarantees: frame n is stamped n/fps seconds and lasts 1/fps, so the file
 *   runs at one constant rate however long a frame took to draw; `writable`
 *   answers what the encoder would do at that size, since both ask Mediabunny
 *   with the same codec, size and quality; a transparent video keeps its alpha,
 *   written beside each frame as WebM carries it [measured
 *   2026-09-29T22:17:21+10:00: ai-tmp/ai-export/ai-probe-drive.mjs, a VP9 WebM
 *   whose decoded corner reads back [0,0,0,0], H.264 at 2158x1080 and
 *   4316x2160, AV1 at 2158x1080, each read back at its size, frame count and
 *   duration].
 * Fails when: the browser cannot encode the codec at the size, which
 *   `writable` answers false for and `openVideo` refuses by name.
 * Owns resources: one Mediabunny output per `openVideo`, released by `finish`
 *   or `cancel`; the caller owns the canvas.
 * Decides: which Mediabunny quality each level asks for. At a quality level
 *   rather than a bitrate, Mediabunny encodes each codec that has one at a
 *   constant quantizer, so a still drawing costs little and motion what it
 *   needs [source: mediabunny 1.61.0 src/encode.ts Quality._toVideoRateControl].
 *   The codecs follow canvas-record's choices, AVC for MP4 and VP9 for WebM, the
 *   only container of the two that carries alpha [source: dmnsgn/canvas-record
 *   6.0.0 src/encoders/WebCodecsEncoder.js, MIT].
 */

import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  canEncodeVideo,
  type VideoCodec,
} from "mediabunny";
import { containerOf, keepsAlpha, type VideoEncoding, type VideoQuality } from "./export-options.js";

/** What a video is asked to be. */
export interface VideoPlan {
  readonly encoding: VideoEncoding;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly quality: VideoQuality;
  readonly transparent: boolean;
}

/** A video being written from a canvas, a frame at a time. */
export interface VideoWriter {
  /** Take what the canvas shows now as frame `index`. Resolves once the encoder can take another. */
  add(index: number): Promise<void>;
  /** The whole file, once every frame is in. */
  finish(): Promise<Blob>;
  /** Abandon the file. */
  cancel(): Promise<void>;
}

const CODECS: Readonly<Record<VideoEncoding, VideoCodec>> = {
  "mp4-h264": "avc",
  "webm-vp9": "vp9",
  "mp4-av1": "av1",
};

const LEVELS: Readonly<Record<VideoQuality, "medium" | "high" | "very-high">> = {
  standard: "medium",
  high: "high",
  maximum: "very-high",
};

/** The reason a plan cannot be written, or null when it can. */
function refusal(plan: VideoPlan): string | null {
  if (plan.transparent && !keepsAlpha(plan.encoding)) return `${containerOf(plan.encoding).extension.toUpperCase()} cannot carry transparency`;
  if (!Number.isInteger(plan.width) || !Number.isInteger(plan.height) || plan.width % 2 !== 0 || plan.height % 2 !== 0) {
    return `a video's sides must be even whole numbers, not ${plan.width} by ${plan.height}`;
  }
  return null;
}

/** Whether this browser can write the plan. */
export async function writable(plan: VideoPlan): Promise<boolean> {
  if (refusal(plan) !== null || typeof VideoEncoder === "undefined") return false;
  return canEncodeVideo(CODECS[plan.encoding], {
    width: plan.width,
    height: plan.height,
    quality: new Quality(LEVELS[plan.quality]),
    alpha: plan.transparent ? "keep" : "discard",
  });
}

/** Start writing a video from what `canvas` shows, refusing a plan this browser cannot write. */
export async function openVideo(plan: VideoPlan, canvas: HTMLCanvasElement | OffscreenCanvas): Promise<VideoWriter> {
  const refused = refusal(plan);
  if (refused !== null) throw new RangeError(refused);
  if (typeof VideoEncoder === "undefined") throw new Error("this browser has no WebCodecs video encoder, so it cannot write a video");
  if (!(await writable(plan))) {
    throw new RangeError(`this browser cannot encode ${plan.encoding} at ${plan.width} × ${plan.height}`);
  }
  const container = containerOf(plan.encoding);
  const output = new Output({
    // The index at the front, so a player can start before it has the whole file.
    format: container.extension === "mp4" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, {
    codec: CODECS[plan.encoding],
    quality: new Quality(LEVELS[plan.quality]),
    alpha: plan.transparent ? "keep" : "discard",
    latencyMode: "quality",
  });
  output.addVideoTrack(source, { frameRate: plan.fps });
  await output.start();
  return {
    add: (index) => source.add(index / plan.fps, 1 / plan.fps),
    async finish() {
      await output.finalize();
      const buffer = output.target.buffer;
      if (buffer === null) throw new Error("the video encoder finished without writing a file");
      return new Blob([buffer], { type: container.mime });
    },
    cancel: () => output.cancel(),
  };
}
