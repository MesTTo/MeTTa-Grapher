/**
 * Purpose: lay out each program a player is tested on the way the workspace
 *   lays out a run, and replay it the way a player does, saying what it drew,
 *   so the same replay can be driven through this package's own modules or
 *   through the browser bundle.
 * Assumes: `programs.ts` reduces each program live, in an engine of its own;
 *   `fixtures/player-frames.json` is what `playerCases` answered when
 *   `npm run record` last ran, which is what a browser, having no engine, plays.
 * Guarantees: the loop here is a player's loop once the frames are built: the
 *   first frame drawn settled against itself, then every transition sample
 *   between consecutive frames on the progress and settle laws, as
 *   `transitionSamples` in `src/animation.ts` gives them, so a difference is a
 *   difference in the DRAWING and not in the pacing.
 * Decides: `playerDrawings` takes the drawing functions as an argument, because
 *   the browser test runs the ones inside the bundle; `playerExpectations`
 *   records with this package's own modules, which the bundle must match.
 */

import {
  DEFAULT_ACTIVATION_GLOW,
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  DEFAULT_SUBSTITUTION_MOTION,
  graphFrameSvg,
  interpolate,
  prepareFrame,
  transitionSamples,
} from "../src/browser.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { layoutOf } from "../src/workspace/run.js";
import { readFixture, type Recorded } from "./fixture.js";
import { settledAll } from "./programs.js";

/** The programs in `fixtures/programs/` a player is recorded playing. */
export const PLAYED = ["a-recursive-call", "an-equation-firing", "two-spaces"] as const;

/** One laid-out run: what a player is handed, and how fast it plays it. */
export interface PlayerCase {
  readonly frames: readonly unknown[];
  /** How each transition is drawn, as `stepPaces` paced it. */
  readonly paces: readonly { readonly drawings: number; readonly morphMs: number }[];
  readonly holdMs: number;
  readonly width: number;
  readonly height: number;
  readonly durations: readonly number[];
}

/** What a run draws: one digest per drawing, and three whole ones. */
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
    paces: readonly { readonly drawings: number; readonly morphMs: number }[],
    holdMs: number,
  ): Iterable<{ index: number; amount: number; duration: number }>;
  DEFAULT_PROGRESS_CURVE: { at(amount: number): number };
  DEFAULT_SETTLE_CURVE: { at(amount: number): number };
  DEFAULT_SUBSTITUTION_MOTION: unknown;
  DEFAULT_ACTIVATION_GLOW: unknown;
}

/** One run's settled frames laid out under the shipped settings, as a player is handed them. */
export function playerCase(frames: readonly ReductionFrame[]): PlayerCase {
  const laid = layoutOf(frames, DEFAULT_GRAPHER_SETTINGS);
  return {
    frames: laid.frames,
    paces: laid.paces,
    holdMs: DEFAULT_GRAPHER_SETTINGS.holdMs,
    width: laid.width,
    height: laid.height,
    durations: laid.durations,
  };
}

/** Every played program, laid out. */
export async function playerCases(): Promise<Record<string, PlayerCase>> {
  const cases: Record<string, PlayerCase> = {};
  for (const [name, frames] of await settledAll(PLAYED)) cases[name] = playerCase(frames);
  return cases;
}

/**
 * The laid-out runs as `npm run record` last wrote them, which a browser plays.
 * Read when asked, because the recorder imports this module before it has
 * written the file.
 */
export function recordedCases(): Record<string, PlayerCase> {
  return readFixture<Record<string, PlayerCase>>("player-frames.json");
}

/**
 * FNV-1a over the UTF-8 BYTES, with the byte length in front.
 *
 * Written again inside the page `tools/browser-page.mjs` builds, which carries
 * no imports.
 */
export function digest(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let value = 0x811c9dc5;
  for (const byte of bytes) {
    value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  }
  return `${bytes.length}:${value.toString(16).padStart(8, "0")}`;
}

/**
 * Every drawing of one run, in order: the opening frame settled against
 * itself, then each transition's samples.
 */
export function playerDrawings(one: PlayerCase, from: Drawing): string[] {
  const prepared = one.frames.map((frame) => from.prepareFrame(frame));
  const motion = from.DEFAULT_SUBSTITUTION_MOTION;
  const activation = from.DEFAULT_ACTIVATION_GLOW;
  const draw = (frame: unknown): string =>
    from.graphFrameSvg(frame, one.width, one.height, undefined, motion, activation);
  // The first drawing is the opening frame settled against itself, which is
  // what holds it on screen before anything moves.
  const drawings = [draw(from.interpolate(prepared[0], prepared[0], 1, motion, 1))];
  for (const { index, amount } of from.transitionSamples(one.paces, one.holdMs)) {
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

/**
 * What every run draws with this package's own modules: a digest per drawing,
 * and the opening, middle and last drawings whole.
 */
export function playerExpectations(
  cases: Readonly<Record<string, PlayerCase>>,
): Record<string, PlayerExpectation> {
  const drawing = {
    prepareFrame,
    interpolate,
    graphFrameSvg,
    transitionSamples,
    DEFAULT_PROGRESS_CURVE,
    DEFAULT_SETTLE_CURVE,
    DEFAULT_SUBSTITUTION_MOTION,
    DEFAULT_ACTIVATION_GLOW,
  } as unknown as Drawing;
  const answers: Record<string, PlayerExpectation> = {};
  for (const [name, one] of Object.entries(cases)) {
    const drawings = playerDrawings(one, drawing);
    const anchors: Record<string, string> = {};
    for (const at of [0, Math.floor(drawings.length / 2), drawings.length - 1]) {
      anchors[String(at)] = drawings[at] as string;
    }
    answers[name] = { digests: drawings.map(digest), anchors };
  }
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "player-frames.json": () => playerCases(),
  "player-expected.json": async () => playerExpectations(await playerCases()),
};
