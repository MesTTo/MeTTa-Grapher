/**
 * Purpose: fit both drawing lanes with one camera rule over their measured spans.
 * Assumes: calls partition the spans in playback order; actions use the same
 *   coordinates as the spans [source 2026-09-29T17:35:00+10:00:
 *   src/stage.ts segments and src/graph-frames.ts fittedCameras].
 * Guarantees: each call keeps its union's scale unless it needs semantic focus;
 *   empty turns retain the preceding camera. Pan minimises travel within the
 *   intervals that keep the drawing visible [source 2026-09-29T17:35:00+10:00:
 *   extracted from graph-frames.ts at 87f1064, using src/taut.ts tautString].
 * Decides: FOCUS_BELOW retains the graph lane's threshold for framing the action
 *   [source 2026-09-29T18:04:09+10:00: src/graph-frames.ts at 87f1064].
 */
import { CAMERA_RELEASE, MAX_ZOOM, released } from "./field.js";
import type { Viewport } from "./frames.js";
import { tautString } from "./taut.js";

/** Horizontal and vertical intervals: left, right, top, bottom. */
export type CameraSpan = readonly [number, number, number, number];

/** Below this scale the graph lane frames the rewrite and its matching rule. */
export const FOCUS_BELOW = 0.6;

export function widened(span: CameraSpan | null, edges: CameraSpan): CameraSpan {
  return span === null ? edges : [Math.min(span[0], edges[0]), Math.max(span[1], edges[1]),
    Math.min(span[2], edges[2]), Math.max(span[3], edges[3])];
}

function fitting(span: CameraSpan, usable: readonly [number, number]): number {
  return Math.min(MAX_ZOOM, usable[0] / Math.max(1e-6, span[1] - span[0]),
    usable[1] / Math.max(1e-6, span[3] - span[2]));
}

/**
 * Fit call unions, ease between calls, and move only as far as visibility needs.
 * Time: O(F + C) plus tautString, O(F squared) worst case, F spans and C call
 *   indices. Space: O(F).
 * The camera window follows Keren, Scroll Back, GDC 2015, as implemented in
 * graph-frames.ts at 87f1064; tautString solves the feasible centre intervals.
 */
export function fittedViews(
  drawn: readonly (CameraSpan | null)[],
  actions: readonly (CameraSpan | null)[],
  size: readonly [number, number],
  inset: number,
  release = CAMERA_RELEASE,
  calls: readonly (readonly number[])[] = [drawn.map((_span, index) => index)],
): Viewport[] {
  const usable: [number, number] = [Math.max(1, size[0]), Math.max(1, size[1] - inset)];
  const spans: (CameraSpan | null)[] = drawn.map(() => null);
  const fits = drawn.map(() => MAX_ZOOM);
  const framed: (CameraSpan | null)[] = drawn.map(() => null);
  for (const call of calls) {
    let whole: CameraSpan | null = null;
    for (const index of call) {
      const own = drawn[index]!;
      if (own !== null) whole = widened(whole, own);
    }
    for (const index of call) framed[index] = whole;
  }
  let held: CameraSpan | null = null;
  drawn.forEach((own, index) => {
    if (own === null) return;
    let span = own;
    let fit = fitting(framed[index] as CameraSpan, usable);
    if (fit < FOCUS_BELOW) {
      const wanted: CameraSpan | null = actions[index] ?? held;
      if (wanted !== null) { held = wanted; span = wanted; }
      fit = fitting(span, usable);
    }
    spans[index] = span;
    fits[index] = fit;
  });
  const scales = released(fits, release);
  const centres: [number, number][] = drawn.map(() => [0, 0]);
  for (let start = 0; start < drawn.length; start += 1) {
    if (spans[start] === null) continue;
    let end = start;
    while (end + 1 < drawn.length && spans[end + 1] !== null) end += 1;
    const run = spans.slice(start, end + 1) as CameraSpan[];
    let whole: CameraSpan | null = null;
    for (const span of run) whole = widened(whole, span);
    for (const axis of [0, 1] as const) {
      const lows: number[] = [], highs: number[] = [];
      run.forEach((span, at) => {
        const low = span[2 * axis]!, high = span[2 * axis + 1]!;
        const half = usable[axis] / 2 / scales[start + at]!;
        if (high - half >= low + half) {
          lows.push((low + high) / 2);
          highs.push((low + high) / 2);
        } else { lows.push(high - half); highs.push(low + half); }
      });
      const rest = (whole![2 * axis]! + whole![2 * axis + 1]!) / 2;
      tautString(lows, highs, rest).forEach((centre, at) => { centres[start + at]![axis] = centre; });
    }
    start = end;
  }
  let kept: Viewport = { scale: 1, panX: 0, panY: 0 };
  return spans.map((span, index) => {
    if (span !== null) {
      const scale = scales[index]!, [x, y] = centres[index]!;
      kept = { scale, panX: usable[0] / 2 - scale * x, panY: usable[1] / 2 - scale * y };
    }
    return kept;
  });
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
