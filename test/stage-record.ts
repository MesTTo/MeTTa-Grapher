/**
 * Purpose: run the stage pass over the cases in `fixtures/stage-cases.json` and
 *   report what it made of them, in one shape, so the test and the probe that
 *   compared this against the Python ask for exactly the same things.
 * Assumes: the caller hands in a booted engine, because a frame's frontier is
 *   named as source text; the cases were captured at the moment the Python's own
 *   `_stage` was called, so they are the frames the real pipeline produces.
 * Guarantees: the shape here is the shape of `fixtures/stage-expected.json`,
 *   which is what the Python answered.
 * [source: ai-tmp/port/stage_py.py, which spies on `anim._stage` to capture both
 *   sides of the same call; commit=c338a8c0bee4e88392d52a39892e88f0134e5331]
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import type { Frame } from "../src/frames.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
import { compareText } from "../src/python.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { stage } from "../src/stage.js";

export interface SemanticRecord {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly spaces: readonly (readonly [string, string])[];
  readonly turns: readonly (readonly [string, number])[];
}

export interface StageCase {
  readonly frames: readonly Frame[];
  readonly semantic: readonly SemanticRecord[];
  readonly bottomInset: number;
  /** The stage the Python's packer needed for this case, at the default effort. */
  readonly pythonStage: readonly [number, number];
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/stage-cases.json", import.meta.url), "utf8"),
) as Record<string, StageCase>;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/stage-expected.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

export function semanticOf(engine: MeTTa, record: SemanticRecord): ReductionFrame {
  return frame(
    record.frontier.map((source) => engine.parse(source)),
    record.kind,
    record.label,
    {
      focus: record.focus,
      slots: record.slots,
      spaces: record.spaces,
      turns: record.turns,
    },
  );
}

/** One case staged at one packing effort. */
export function stageAnswer(engine: MeTTa, each: StageCase, effort: number): unknown {
  const staged = stage(
    each.frames,
    each.semantic.map((record) => semanticOf(engine, record)),
    { bottomInset: each.bottomInset, effort },
  );
  return {
    frames: staged.frames.map((one) => ({
      nodes: one.nodes,
      edges: one.edges,
      regions: one.regions ?? [],
    })),
    holders: staged.holders.map((one) => Object.fromEntries(one)),
    stage: [...staged.stage],
  };
}

/** What survives the packer searching differently: where everything WENT. */
export function stageStructure(engine: MeTTa, each: StageCase): unknown {
  const staged = stage(
    each.frames,
    each.semantic.map((record) => semanticOf(engine, record)),
    { bottomInset: each.bottomInset, effort: DEFAULT_GRAPHER_SETTINGS.packEffort },
  );
  return {
    holders: staged.holders.map((one) => Object.fromEntries(one)),
    regions: staged.frames.map((one) =>
      (one.regions ?? []).map((region) => region.key).sort(compareText),
    ),
    nodes: staged.frames.map((one) => one.nodes.length),
  };
}

/** The stage this case needs at the default effort, which is what a packer
 *  decides and the two packers do not decide the same way. */
export function stageSize(engine: MeTTa, each: StageCase): readonly [number, number] {
  return stage(
    each.frames,
    each.semantic.map((record) => semanticOf(engine, record)),
    { bottomInset: each.bottomInset, effort: DEFAULT_GRAPHER_SETTINGS.packEffort },
  ).stage;
}

/**
 * Every answer, in the shape the frozen record is written in.
 *
 * Two sections, because the two are comparable to different depths. At effort
 * ZERO the packer returns its greedy placement on both sides and searches
 * nothing, so the whole pass is comparable to the last digit -- and it is
 * identical, which is what says this port is exact. At the default effort the
 * two packers search differently, because there is no CP-SAT for JavaScript, so
 * what is comparable is which box each form is in and which boxes are drawn.
 */
export function stageAnswers(engine: MeTTa): Record<string, unknown> {
  const exact: Record<string, unknown> = {};
  const structure: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES)) {
    exact[name] = stageAnswer(engine, each, 0);
    structure[name] = stageStructure(engine, each);
  }
  return { exact, structure };
}
