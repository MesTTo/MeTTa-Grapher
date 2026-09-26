/**
 * Purpose: draw the block lane's animation of each program it is recorded over,
 *   the way the workspace draws a run, and report what it drew in the shape of
 *   `fixtures/animation-expected.json`.
 * Assumes: `programs.ts` reduces each program live, in an engine of its own.
 * Guarantees: a run is drawn at `blockPacing`, the pacing `blocksOf` gives the
 *   workspace, under the settings the caller names, so what is recorded is the
 *   file the workspace writes of a run in the block lane, whose moments the
 *   canvas draws at its own pace; the digest of a frame is the SHA-256 of its
 *   SVG in UTF-8.
 */

import { createHash } from "node:crypto";
import { blockAnimation, type BlockAnimation } from "../src/animation.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../src/settings.js";
import { blockPacing, runOf } from "../src/workspace/run.js";
import type { Recorded } from "./fixture.js";
import { settledAll } from "./programs.js";

/** The programs in `fixtures/programs/` the block lane is recorded over. */
export const DRAWN = [
  "one-call",
  "several-calls-and-a-stored-fact",
  "an-equation-firing",
  "a-recursive-call",
  "two-spaces",
  "answers-filling-the-belt",
  "answers-so-long-the-stage-grows",
  "a-belt-that-has-to-hide-answers",
  "a-program-that-has-to-be-magnified",
  "a-conditional",
  "an-astral-symbol-bound-into-an-equation",
  "a-program-whose-belt-is-never-drawn",
] as const;

/** One run's settled frames, drawn by the block lane under these settings. */
export function animate(
  frames: readonly ReductionFrame[],
  settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
): BlockAnimation {
  return blockAnimation(frames, blockPacing(runOf(frames, settings), settings));
}

/** What one animation is, in the shape the record is written in. */
export interface AnimationDigest {
  readonly durations: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly count: number;
  readonly digests: readonly string[];
  /** Three whole frames, by index: the settled opening, the middle, the end. */
  readonly whole: Record<string, string>;
}

/**
 * The same animation, small enough for the repository to keep.
 *
 * A SHA-256 per frame pins the same thing a stored SVG would -- a frame that
 * differs by one character has a different digest -- and three whole frames are
 * kept so a digest that does not match can be read as a picture.
 */
export function digestOf(drawn: BlockAnimation): AnimationDigest {
  const middle = Math.floor(drawn.frames.length / 2);
  const last = drawn.frames.length - 1;
  return {
    durations: drawn.durations,
    width: drawn.width,
    height: drawn.height,
    count: drawn.frames.length,
    digests: drawn.frames.map((svg) =>
      createHash("sha256").update(svg, "utf8").digest("hex"),
    ),
    whole: {
      "0": drawn.frames[0] as string,
      [String(middle)]: drawn.frames[middle] as string,
      [String(last)]: drawn.frames[last] as string,
    },
  };
}

/** Every program's animation, in the shape the record is written in. */
export async function animationDigests(): Promise<Record<string, AnimationDigest>> {
  const answers: Record<string, AnimationDigest> = {};
  for (const [name, frames] of await settledAll(DRAWN)) answers[name] = digestOf(animate(frames));
  return answers;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "animation-expected.json": () => animationDigests(),
};
