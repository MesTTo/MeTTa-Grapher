/**
 * Purpose: bound explanatory frames while retaining the actual final answers.
 * Guarantees: a final frame placed after a cut carries no transition metadata
 * referring to a removed predecessor.
 * [source 2026-09-29T02:45:21+10:00: fdea86e src/reduce-trace.ts
 * withinBudget/settledBehind]
 */
import { stepsCut, type ReductionFrame } from "./reduce-model.js";

/** Time and space: O(min(F,B)), F frames and B explanatory steps retained. */
export function withinBudget(frames: readonly ReductionFrame[], maxSteps: number, missing?: string[]): ReductionFrame[] {
  if (frames.length <= maxSteps + 1) return [...frames];
  missing?.push(stepsCut(maxSteps));
  const last = frames.at(-1);
  if (last?.kind !== "answer") return frames.slice(0, maxSteps + 1);
  return [...frames.slice(0, maxSteps), {
    ...last, matches: [], locals: [], moves: [], redexes: [], lit: [], tried: [],
    fetched: [], verdicts: [], born: [], writes: [], aliases: [],
  }];
}
