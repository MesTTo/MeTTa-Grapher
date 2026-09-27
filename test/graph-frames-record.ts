/**
 * Purpose: build the graph frames of each program the graph lane is recorded
 *   over, the way the workspace lays a run out, and run the export camera over
 *   the hand-written frame sets no program reaches, in the shape of
 *   `fixtures/graph-frames-expected.json`.
 * Assumes: `programs.ts` reduces each program live, in an engine of its own;
 *   `fixtures/graph-frames-passes.json` holds the hand-written frame sets
 *   [source: test/programs.ts `settledAll`, which opens and disposes an engine
 *   per program].
 * Guarantees: a run is laid out by `layoutOf` under the shipped settings, so
 *   what is recorded is what the workspace draws [source:
 *   test/graph-frames-record.ts `graphFramesAnswer`, which passes no settings].
 */

import { readFileSync } from "node:fs";
import type { Frame, Region } from "../src/frames.js";
import { fittedCameras } from "../src/graph-frames.js";
import type { TraceFrame, TraceNode } from "../src/graph.js";
import type { ReductionFrame } from "../src/reduce-model.js";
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

/** One run's settled frames laid out as graph frames. */
export function graphFramesAnswer(frames: readonly ReductionFrame[]): Frame[] {
  return [...layoutOf(frames).frames];
}

/** One node of a hand-written frame set: only what the camera reads. */
export interface PassNode {
  readonly key: string;
  readonly cell: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly scale: number;
  readonly active: boolean;
}

/** One hand-written frame set, and the room the camera is asked to frame it in. */
export interface PassCase {
  readonly stage: readonly [number, number];
  readonly inset: number;
  readonly release: number | null;
  readonly frames: readonly {
    readonly nodes: readonly PassNode[];
    readonly regions: readonly Region[];
  }[];
}

export const PASSES = JSON.parse(
  readFileSync(new URL("./fixtures/graph-frames-passes.json", import.meta.url), "utf8"),
) as Record<string, PassCase>;

/**
 * A node with the fields the camera reads and nothing that matters.
 *
 * `fittedCameras` reads the position, the width, the scale, the cell and
 * whether the node is active. Everything else a `TraceNode` carries is a colour
 * or a label it does not look at, so it is filled with one fixed value rather
 * than written into the fixture as noise.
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
 * `fittedCameras` over one hand-written frame set.
 *
 * For the branch no program here reaches: the camera framing the action when
 * the whole drawing cannot be read.
 */
export function passAnswer(each: PassCase): unknown {
  const frames: TraceFrame[] = each.frames.map((frame) => ({
    nodes: frame.nodes.map(passNode),
    edges: [],
    regions: frame.regions.map((region) => ({ ...region })),
    viewport: { scale: 1, panX: 0, panY: 0 },
  }));
  fittedCameras(frames, each.stage, each.inset, each.release);
  return {
    nodes: frames.map((frame) => frame.nodes.map((node) => [node.key, node.x, node.y])),
    viewports: frames.map((frame) => frame.viewport),
  };
}

/** Every program built, and every hand-written pass. */
export async function graphFramesAnswers(): Promise<Record<string, unknown>> {
  const settled = await settledAll(DRAWN);
  const runs = Object.fromEntries([...settled].map(([name, frames]) => [name, graphFramesAnswer(frames)]));
  const passes: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(PASSES)) passes[name] = passAnswer(each);
  return { runs, passes };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "graph-frames-expected.json": () => graphFramesAnswers(),
};
