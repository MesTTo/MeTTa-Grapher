/**
 * Purpose: fit the one camera both drawing lanes draw a run through, over the
 *   spans every turn draws.
 * Guarantees: `wholeView` frames the union of every nonempty turn's span in
 *   the room the stage leaves above its band, centred, at the scale that fits
 *   it and at most `MAX_ZOOM`; an empty turn adds nothing to it [source
 *   2026-10-01T18:39:54+10:00: src/camera.ts wholeView].
 */
import { MAX_ZOOM } from "./field.js";
import type { Viewport } from "./frames.js";

/** Horizontal and vertical intervals: left, right, top, bottom. */
export type CameraSpan = readonly [number, number, number, number];

export function widened(span: CameraSpan | null, edges: CameraSpan): CameraSpan {
  return span === null ? edges : [Math.min(span[0], edges[0]), Math.max(span[1], edges[1]),
    Math.min(span[2], edges[2]), Math.max(span[3], edges[3])];
}

function fitting(span: CameraSpan, usable: readonly [number, number]): number {
  return Math.min(MAX_ZOOM, usable[0] / Math.max(1e-6, span[1] - span[0]),
    usable[1] / Math.max(1e-6, span[3] - span[2]));
}

/** One camera for the union of every nonempty turn. Time: O(F). Space: O(1). */
export function wholeView(spans: readonly (CameraSpan | null)[], size: readonly [number, number], inset: number): Viewport {
  let span: CameraSpan | null = null;
  for (const own of spans) if (own !== null) span = widened(span, own);
  if (span === null) return { scale: 1, panX: 0, panY: 0 };
  const usable: [number, number] = [Math.max(1, size[0]), Math.max(1, size[1] - inset)];
  const scale = fitting(span, usable), [left, right, top, bottom] = span;
  return { scale, panX: (usable[0] - (right - left) * scale) / 2 - left * scale,
    panY: (usable[1] - (bottom - top) * scale) / 2 - top * scale };
}
