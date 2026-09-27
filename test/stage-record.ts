/**
 * Purpose: run the stage pass over the cases in `fixtures/stage-cases.json` and
 *   report what it made of them, in the shape of `fixtures/stage-expected.json`.
 * Assumes: the caller hands in a booted engine, because a frame's frontier is
 *   named as source text [source: test/stage-record.ts `semanticOf`, which
 *   parses each frontier in it]. The cases were captured from the Python pipeline at
 *   its call into the stage pass, inside a reduction where no public entry
 *   produces them, so they are unit inputs; the capture ran every program in
 *   one engine, so `a conditional` also holds the `(kv key 7)` the program
 *   before it stored in `&store`.
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "tsmetta";
import type { Frame } from "../src/frames.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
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

/** One case staged. */
export function stageAnswer(engine: MeTTa, each: StageCase): unknown {
  const staged = stage(
    each.frames,
    each.semantic.map((record) => semanticOf(engine, record)),
    { bottomInset: each.bottomInset },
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

/** Every case staged, by name. */
export function stageAnswers(engine: MeTTa): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(CASES).map(([name, each]) => [name, stageAnswer(engine, each)]),
  );
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "stage-expected.json": (engine) => stageAnswers(engine),
};
