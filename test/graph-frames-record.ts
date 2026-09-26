/**
 * Purpose: build the graph frames of each program the graph lane is recorded
 *   over, the way the workspace lays a run out, and run the two passes no
 *   program reaches over hand-written frame sets, in the shape of
 *   `fixtures/graph-frames-expected.json`.
 * Assumes: `programs.ts` reduces each program live, in an engine of its own;
 *   `fixtures/graph-frames-passes.json` holds the hand-written frame sets.
 * Guarantees: a run is laid out by `layoutOf` under the shipped settings with
 *   only the packing effort changed, so what is recorded is what the workspace
 *   draws at that effort.
 */

import { readFileSync } from "node:fs";
import type { Frame, Region } from "../src/frames.js";
import { anchored, fittedCameras } from "../src/graph-frames.js";
import type { TraceFrame, TraceNode } from "../src/graph.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, grapherSettings } from "../src/settings.js";
import { layoutOf } from "../src/workspace/run.js";
import type { Recorded } from "./fixture.js";
import { settledAll } from "./programs.js";

/** The programs in `fixtures/programs/` the graph lane is recorded over. */
export const DRAWN = [
  "one-call",
  "several-calls-and-a-stored-fact",
  "an-equation-firing",
  "a-recursive-call",
  "two-spaces",
  "a-fact-written-during-the-run",
  "a-state-cell-that-is-written",
  "a-superpose-that-fans-and-collects",
  "a-value-carried-through-two-rewrites",
] as const;

/**
 * The packing effort each section of the record builds every run at: none,
 * where the packer keeps its greedy placement, and the shipped one, where it
 * searches.
 */
export const EFFORTS = { greedy: 0, searched: DEFAULT_GRAPHER_SETTINGS.packEffort } as const;

/** One run's settled frames laid out as graph frames at one packing effort. */
export function graphFramesAnswer(frames: readonly ReductionFrame[], effort: number): Frame[] {
  return [...layoutOf(frames, grapherSettings({ packEffort: effort })).frames];
}

/** One node of a hand-written frame set: only what the two passes read. */
export interface PassNode {
  readonly key: string;
  readonly cell: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly scale: number;
  readonly active: boolean;
}

/** One hand-written frame set, and what the two passes are asked for it. */
export interface PassCase {
  readonly stage: readonly [number, number];
  readonly inset: number;
  readonly release: number | null;
  readonly holders: readonly Readonly<Record<string, string>>[];
  readonly frames: readonly {
    readonly nodes: readonly PassNode[];
    readonly regions: readonly Region[];
  }[];
}

export const PASSES = JSON.parse(
  readFileSync(new URL("./fixtures/graph-frames-passes.json", import.meta.url), "utf8"),
) as Record<string, PassCase>;

/**
 * A node with the seven fields the two passes read and nothing that matters.
 *
 * `anchored` reads the key, the cell, the width and the position; `fittedCameras`
 * reads the position, the width, the scale, the cell and whether the node is
 * active. Everything else a `TraceNode` carries is a colour or a label neither
 * pass looks at, so it is filled with one fixed value rather than written into
 * the fixture as noise.
 */
function passNode(node: PassNode): TraceNode {
  return {
    ...node,
    slot: node.cell,
    parent: null,
    at: [],
    leaf: true,
    name: node.key,
    kind: "symbol",
    role: "symbol",
    text: node.key,
    fill: "#454c5a",
    textColor: "#e6edf3",
    border: "#454c5a",
    borderOpacity: 0.3,
    hollow: false,
    control: false,
    label: "",
  };
}

/**
 * `anchored` then `fittedCameras` over one hand-written frame set.
 *
 * For the two branches no program here reaches: the camera framing the action
 * when the whole drawing cannot be read, and a form too wide for the box holding
 * it. Run in the order the builder runs them, so their composition is compared
 * as well as each on its own.
 */
export function passAnswer(each: PassCase): unknown {
  const frames: TraceFrame[] = each.frames.map((frame) => ({
    nodes: frame.nodes.map(passNode),
    edges: [],
    regions: frame.regions.map((region) => ({ ...region })),
    viewport: { scale: 1, panX: 0, panY: 0 },
  }));
  anchored(
    frames,
    each.holders.map((holder) => new Map(Object.entries(holder))),
  );
  fittedCameras(frames, each.stage, each.inset, each.release);
  return {
    nodes: frames.map((frame) => frame.nodes.map((node) => [node.key, node.x, node.y])),
    viewports: frames.map((frame) => frame.viewport),
  };
}

/** Every program built at every effort in `EFFORTS`, and every hand-written pass. */
export async function graphFramesAnswers(): Promise<Record<string, unknown>> {
  const settled = await settledAll(DRAWN);
  const answers: Record<string, unknown> = Object.fromEntries(
    Object.entries(EFFORTS).map(([section, effort]) => [
      section,
      Object.fromEntries([...settled].map(([name, frames]) => [name, graphFramesAnswer(frames, effort)])),
    ]),
  );
  const passes: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(PASSES)) passes[name] = passAnswer(each);
  return { ...answers, passes };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "graph-frames-expected.json": () => graphFramesAnswers(),
};
