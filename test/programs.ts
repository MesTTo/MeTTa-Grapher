/**
 * Purpose: the programs the drawing lanes are tested on, and the settled frames
 *   of those programs, or of any source, reduced live the way the workspace
 *   reduces a document.
 * Assumes: `fixtures/programs/` holds one program per `.metta` file, named for
 *   what it exercises.
 * Guarantees: for fixed external inputs, a program's settled frames depend on
 *   its source: each is reduced by `reduceWorkspace` in a freshly booted engine,
 *   so nothing another program wrote, and no counter it advanced, reaches it.
 *   The frames draw the same after that engine is disposed [measured
 *   2026-09-26T21:36:53+10:00: ai-tmp/ai-probe-dispose.mjs, byte-identical graph
 *   frames before and after dispose for four programs].
 * Owns resources: one engine per reduction, disposed however the reduction ends.
 */

import { readFileSync, readdirSync } from "node:fs";
import { byCodePoint } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { open } from "../src/engine.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";

const DIRECTORY = new URL("./fixtures/programs/", import.meta.url);

/** Every program, by its file's name without `.metta`. */
export const PROGRAMS: Readonly<Record<string, string>> = Object.fromEntries(
  readdirSync(DIRECTORY)
    .filter((file) => file.endsWith(".metta"))
    .sort(byCodePoint)
    .map((file) => [file.slice(0, -".metta".length), readFileSync(new URL(file, DIRECTORY), "utf8")]),
);

/**
 * One program's settled frames, in an engine of its own.
 *
 * The palette is taught from that engine first, as the workspace teaches it
 * before it draws (`src/workspace/service.ts`), so a head the engine calls an
 * operator is drawn as one.
 */
export async function settled(name: string): Promise<readonly ReductionFrame[]> {
  const source = PROGRAMS[name];
  if (source === undefined) throw new RangeError(`there is no program named ${name}`);
  return settledSource(source);
}

/** The settled frames of any source, reduced as `settled` reduces a named program. */
export async function settledSource(source: string): Promise<readonly ReductionFrame[]> {
  const engine = await open();
  try {
    learnHeads(engineHeads(engine));
    learnTokens(readerTokens(engine));
    return reduceWorkspace(engine, source);
  } finally {
    engine.dispose();
  }
}

/** Every named program's settled frames, reduced one after another. */
export async function settledAll(names: readonly string[]): Promise<Map<string, readonly ReductionFrame[]>> {
  const frames = new Map<string, readonly ReductionFrame[]>();
  for (const name of names) frames.set(name, await settled(name));
  return frames;
}
