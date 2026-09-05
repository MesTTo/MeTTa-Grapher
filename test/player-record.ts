/**
 * Purpose: replay a captured reduction the way a player does, and say what it
 *   drew, so the same replay can be driven through this package's own modules
 *   or through the browser bundle.
 * Assumes: `fixtures/player-cases.json` holds the frames
 *   `reduction_graph_frames` produced and the pacing the run chose, and
 *   `player-expected.json` what the Python drew for them.
 * Guarantees: the loop here is `raster._graph_animation`'s loop after the
 *   frames are built -- the first frame drawn against itself, then every
 *   transition sample between consecutive frames on the progress and settle
 *   laws -- so a difference is a difference in the DRAWING and not in the
 *   pacing.
 * Decides: the drawing functions arrive as an argument rather than by import,
 *   because the point of the exercise is to run the ones inside the bundle.
 * [source: pettagrapher/raster.py `_graph_animation`, lines 821-851;
 *   commit=150ad661e0b813b7bbd253806d41b782b31f806d]
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** One captured run: what a player is handed, and how fast it plays it. */
export interface PlayerCase {
  readonly source: string;
  readonly frames: readonly unknown[];
  readonly perStep: number;
  readonly holdMs: number;
  readonly morphMs: number;
  readonly width: number;
  readonly height: number;
  readonly durations: readonly number[];
}

/** What the Python drew: one digest per drawing, and three whole ones. */
export interface PlayerExpectation {
  readonly digests: readonly string[];
  readonly anchors: Readonly<Record<string, string>>;
}

/** The drawing surface a replay needs, from wherever it is being taken. */
export interface Drawing {
  prepareFrame(frame: unknown): unknown;
  interpolate(
    first: unknown,
    second: unknown,
    amount: number,
    motion: unknown,
    travel: number,
  ): unknown;
  graphFrameSvg(
    frame: unknown,
    width: number,
    height: number,
    background: string | undefined,
    motion: unknown,
    activation: unknown,
  ): string;
  transitionSamples(
    frameCount: number,
    perStep: number,
    holdMs: number,
    morphMs: number,
  ): Iterable<{ index: number; amount: number; duration: number }>;
  DEFAULT_PROGRESS_CURVE: { at(amount: number): number };
  DEFAULT_SETTLE_CURVE: { at(amount: number): number };
  DEFAULT_SUBSTITUTION_MOTION: unknown;
  DEFAULT_ACTIVATION_GLOW: unknown;
}

const read = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8"));

export const CASES = read("./fixtures/player-cases.json") as Record<string, PlayerCase>;
export const EXPECTED = read("./fixtures/player-expected.json") as Record<
  string,
  PlayerExpectation
>;

/**
 * FNV-1a over the UTF-8 BYTES, with the byte length in front.
 *
 * Bytes rather than characters because the two languages count characters
 * differently -- Python's `len` is code points, `String.length` is UTF-16
 * units -- and a drawing can hold a glyph above the BMP. Written again in
 * `ai-tmp/port/player_py.py` and inside the page, which carries no imports.
 */
export function digest(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let value = 0x811c9dc5;
  for (const byte of bytes) {
    value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  }
  return `${bytes.length}:${value.toString(16).padStart(8, "0")}`;
}

/** Every drawing of one run, in order, as `_graph_animation` produces them. */
export function playerDrawings(one: PlayerCase, from: Drawing): string[] {
  const prepared = one.frames.map((frame) => from.prepareFrame(frame));
  const motion = from.DEFAULT_SUBSTITUTION_MOTION;
  const activation = from.DEFAULT_ACTIVATION_GLOW;
  const draw = (frame: unknown): string =>
    from.graphFrameSvg(frame, one.width, one.height, undefined, motion, activation);
  // The first drawing is the opening frame settled against itself, which is
  // what holds it on screen before anything moves.
  const drawings = [draw(from.interpolate(prepared[0], prepared[0], 1, motion, 1))];
  for (const { index, amount } of from.transitionSamples(
    prepared.length,
    one.perStep,
    one.holdMs,
    one.morphMs,
  )) {
    drawings.push(
      draw(
        from.interpolate(
          prepared[index - 1],
          prepared[index],
          from.DEFAULT_PROGRESS_CURVE.at(amount),
          motion,
          from.DEFAULT_SETTLE_CURVE.at(amount),
        ),
      ),
    );
  }
  return drawings;
}
