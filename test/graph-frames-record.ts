/**
 * Purpose: build the graph frames of each program the graph lane is recorded
 *   over, the way the workspace lays a run out, in the shape of
 *   `fixtures/graph-frames-expected.json`.
 * Assumes: `programs.ts` reduces each program live, in an engine of its own
 *   [source: test/programs.ts `settledAll`, which opens and disposes an engine
 *   per program].
 * Guarantees: a run is laid out by `layoutOf` under the shipped settings, so
 *   what is recorded is what the workspace draws [source:
 *   test/graph-frames-record.ts `graphFramesAnswer`, which passes no settings].
 */

import type { Frame } from "../src/frames.js";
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

/** Every program built. */
export async function graphFramesAnswers(): Promise<Record<string, unknown>> {
  const settled = await settledAll(DRAWN);
  return { runs: Object.fromEntries([...settled].map(([name, frames]) => [name, graphFramesAnswer(frames)])) };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "graph-frames-expected.json": () => graphFramesAnswers(),
};
