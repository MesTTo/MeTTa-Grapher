/**
 * Purpose: run the stage pass over the cases in `fixtures/stage-cases.json` and
 *   report what it made of them, in the shape of `fixtures/stage-expected.json`.
 * Assumes: the caller hands in a booted engine, because a frame's frontier is
 *   named as source text. The cases were captured from the Python pipeline at
 *   its call into the stage pass, inside a reduction where no public entry
 *   produces them, so they are unit inputs; the capture ran every program in
 *   one engine, so `a conditional` also holds the `(kv key 7)` the program
 *   before it stored in `&store`.
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "tsmetta";
import type { Frame } from "../src/frames.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { stage } from "../src/stage.js";
import type { Recorded } from "./fixture.js";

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
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/stage-cases.json", import.meta.url), "utf8"),
) as Record<string, StageCase>;

/**
 * The packing efforts every case is staged at: none, where the packer keeps
 * its greedy placement, and the default, where it searches.
 */
export const EFFORTS = { greedy: 0, searched: DEFAULT_GRAPHER_SETTINGS.packEffort } as const;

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

/** Every case staged at every effort in `EFFORTS`, one section per effort. */
export function stageAnswers(engine: MeTTa): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(EFFORTS).map(([section, effort]) => [
      section,
      Object.fromEntries(
        Object.entries(CASES).map(([name, each]) => [name, stageAnswer(engine, each, effort)]),
      ),
    ]),
  );
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "stage-expected.json": (engine) => stageAnswers(engine),
};
