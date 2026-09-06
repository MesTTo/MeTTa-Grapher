/**
 * Purpose: run the block lane's animation over the cases in
 *   `fixtures/animation-cases.json` and report what it drew, in one shape, so
 *   the test and the probe that compared this against the Python ask for
 *   exactly the same things.
 * Assumes: the caller hands in a booted engine, because every term, answer and
 *   bound value in a case is named as source text; the cases were captured at
 *   the moment the Python's own `_block_animation` was called, so they are the
 *   frames and the pacing the real pipeline produces.
 * Guarantees: `animationAnswers` and `animationDigests` come from ONE call to
 *   `blockAnimation` per case, so the probe cannot compare something the test
 *   does not assert; the digest of a frame is the SHA-256 of its SVG in UTF-8,
 *   which is the same bytes the Python hashed.
 * [source: ai-tmp/port/animation_py.py, which spies on `raster._block_animation`
 *   to capture both sides of the same call; commit=d894278515bae60adeaf3f8d4b373fb5b60f06ba]
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import { activationGlow } from "../src/activation.js";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { blockAnimation, pacing, type BlockAnimation, type Pacing } from "../src/animation.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { ProgressCurve, SettleCurve } from "../src/motion.js";
import {
  frame,
  type Collected,
  type FrameKind,
  type Match,
  type Move,
  type ReductionFrame,
} from "../src/reduce-model.js";
import { DEFAULT_SUBSTITUTION_MOTION, type Binding, type SubstitutionMotion } from "../src/substitution.js";

/** One binding as the Python wrote it: name, the value's text, its position. */
export type BindingRecord = readonly [string, string, readonly number[]];

export interface CollectedRecord {
  readonly key: string;
  readonly atom: string;
  readonly lane: number;
  readonly lanes: number;
}

export interface MatchRecord {
  readonly path: number;
  readonly call: number;
  readonly atom: string;
  readonly bindings: readonly BindingRecord[];
  readonly carried: readonly BindingRecord[];
  readonly holes: readonly BindingRecord[];
}

export interface FrameRecord {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly collected: readonly CollectedRecord[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
  readonly matches: readonly MatchRecord[];
  readonly moves: readonly (readonly [number, readonly number[], readonly number[]])[];
}

export interface PacingRecord {
  readonly width: number;
  readonly perStep: number;
  readonly holdMs: number;
  readonly morphMs: number;
  readonly motion: Record<string, number>;
  readonly activation: { readonly expansion: number; readonly blur: number; readonly opacity: number };
  readonly progressCurve: readonly number[];
  readonly settleCurve: readonly number[];
  readonly cameraRelease: number;
  readonly minScale: number | null;
  readonly maxGrowth: number | null;
  readonly drift: number;
  readonly packEffort: number;
}

export interface AnimationCase {
  readonly frames: readonly FrameRecord[];
  readonly pacing: PacingRecord;
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/animation-cases.json", import.meta.url), "utf8"),
) as Record<string, AnimationCase>;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/animation-expected.json", import.meta.url), "utf8"),
) as Record<string, AnimationDigest>;

function bindingOf(engine: MeTTa, record: BindingRecord): Binding {
  return { name: record[0], value: engine.parse(record[1]), path: [...record[2]] };
}

function matchOf(engine: MeTTa, record: MatchRecord): Match {
  return {
    path: record.path,
    call: record.call,
    atom: engine.parse(record.atom),
    bindings: record.bindings.map((one) => bindingOf(engine, one)),
    carried: record.carried.map((one) => bindingOf(engine, one)),
    holes: record.holes.map((one) => bindingOf(engine, one)),
  };
}

function collectedOf(engine: MeTTa, record: CollectedRecord): Collected {
  return {
    key: record.key,
    atom: engine.parse(record.atom),
    lane: record.lane,
    lanes: record.lanes,
  };
}

export function frameOf(engine: MeTTa, record: FrameRecord): ReductionFrame {
  return frame(
    record.frontier.map((source) => engine.parse(source)),
    record.kind,
    record.label,
    {
      focus: record.focus,
      slots: record.slots,
      collected: record.collected.map((one) => collectedOf(engine, one)),
      turns: record.turns,
      spaces: record.spaces,
      matches: record.matches.map((one) => matchOf(engine, one)),
      moves: record.moves.map(
        ([head, from, to]) => [head, [...from], [...to]] as Move,
      ),
    },
  );
}

/**
 * The recorded motion, checked against the one this port knows.
 *
 * Named field by field rather than cast, because a policy field added on one
 * side and not the other would otherwise be read as a default and the two would
 * draw different pictures while comparing equal.
 */
function motionOf(record: Record<string, number>): SubstitutionMotion {
  const known = Object.keys(DEFAULT_SUBSTITUTION_MOTION).sort();
  const given = Object.keys(record).sort();
  if (known.join(",") !== given.join(",")) {
    throw new RangeError(
      `the recorded motion names [${given.join(", ")}] where this one names ` +
        `[${known.join(", ")}]`,
    );
  }
  return record as unknown as SubstitutionMotion;
}

export function pacingOf(record: PacingRecord): Pacing {
  return pacing({
    width: record.width,
    perStep: record.perStep,
    holdMs: record.holdMs,
    morphMs: record.morphMs,
    motion: motionOf(record.motion),
    activation: activationGlow(
      record.activation.expansion,
      record.activation.blur,
      record.activation.opacity,
    ),
    progressCurve: new ProgressCurve(record.progressCurve),
    settleCurve: new SettleCurve(record.settleCurve),
    cameraRelease: record.cameraRelease,
    minScale: record.minScale,
    maxGrowth: record.maxGrowth,
    drift: record.drift,
    packEffort: record.packEffort,
  });
}

/**
 * Take the engine's own answer for what each head and each literal is.
 *
 * The Python reads this once per runtime, in `analysis.prepare`, before any
 * program is drawn, so the palette is TAUGHT by the time a block is coloured. A
 * replay that skips it draws `bind!`, `add-atom` and `superpose` as plain
 * symbols where the run drew them as operators, which is 311 of the 2,026
 * frames across these cases.
 *
 * Cheap enough to do per case: the whole twelve-case probe takes under two
 * seconds with it.
 */
export function teachPalette(engine: MeTTa): void {
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
}

/**
 * What a case may be re-paced with, which is what the two policy questions the
 * comparison asks need: does the lane obey the camera release, and does the
 * packing effort reach it at all. `ai-tmp/port/animation_py.py` takes the same
 * two as `--camera-release` and `--pack-effort`.
 */
export interface Repacing {
  readonly cameraRelease?: number;
  readonly packEffort?: number;
}

/** One case animated, with the pacing the real pipeline gave it. */
export function animate(
  engine: MeTTa,
  each: AnimationCase,
  repaced: Repacing = {},
): BlockAnimation {
  teachPalette(engine);
  return blockAnimation(
    each.frames.map((record) => frameOf(engine, record)),
    pacing({ ...pacingOf(each.pacing), ...repaced }),
  );
}

/** The SVG of every frame, which is what the comparison reads to the letter. */
export function animationAnswers(
  engine: MeTTa,
  repaced: Repacing = {},
): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES)) {
    const drawn = animate(engine, each, repaced);
    answers[name] = {
      durations: drawn.durations,
      width: drawn.width,
      height: drawn.height,
      frames: drawn.frames,
    };
  }
  return answers;
}

/** What one animation is, in the shape the frozen record is written in. */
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

/** Every case, in the shape the frozen record is written in. */
export function animationDigests(engine: MeTTa): Record<string, AnimationDigest> {
  const answers: Record<string, AnimationDigest> = {};
  for (const [name, each] of Object.entries(CASES)) {
    answers[name] = digestOf(animate(engine, each));
  }
  return answers;
}
