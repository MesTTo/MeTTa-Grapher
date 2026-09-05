/**
 * Purpose: walk every program in `fixtures/program-cases.json` and report what
 *   the walk made of it, in one shape, so the test and the probe that compared
 *   this against the Python ask for exactly the same things.
 * Assumes: each case gets an ENGINE of its own, because `bind!` and `new-space`
 *   register names for the whole surface and the field draws every space a run
 *   can see; the Python oracle runs one process per case for the same reason.
 * Guarantees: the shape here is the shape of `fixtures/program-expected.json`,
 *   which is what the Python answered for the same programs.
 * Owns resources: one engine per case, disposed however the case ends.
 * [source: ai-tmp/port/program_py.py, which writes the same document from
 *   `pettagrapher/anim.py`; commit=b3a16c331043c09c2d490155a1191abe49699ae5]
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import { canonicalText } from "../src/canonical.js";
import { open } from "../src/engine.js";
import {
  programReduction,
  type ProgramBounds,
  type ProgramOptions,
  type ProgramRun,
} from "../src/program.js";
import {
  reductionAtomText,
  reductionFrameRecord,
  type ReductionFrameRecord,
} from "../src/reduce-json.js";
import { settingsFromSpace } from "../src/settings.js";

/** The space every case is walked in, as `ai-tmp/port/program_py.py` names it. */
export const PROGRAM_SPACE = "&pg-program";

/** One program and what the walk is asked for it. */
export interface ProgramCase {
  readonly source: string;
  readonly head?: number;
  readonly maxSteps?: number;
  readonly showPruned?: boolean;
  readonly maxEvents?: number;
  readonly maxInferences?: number;
  readonly configuration?: string;
  /** Whether the four bounds are re-read from the configuration space. */
  readonly bounds?: boolean;
}

/** What one walk answered. */
export interface ProgramRunRecord {
  readonly frames: readonly ReductionFrameRecord[];
  readonly answers: readonly string[];
  readonly refusals: readonly string[];
  readonly complete: boolean;
}

/** Or the one refusal that stopped it before it answered anything. */
export interface ProgramRefusalRecord {
  readonly refused: string;
}

export type ProgramRecord = ProgramRunRecord | ProgramRefusalRecord;

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/program-cases.json", import.meta.url), "utf8"),
) as Record<string, ProgramCase>;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/program-expected.json", import.meta.url), "utf8"),
) as Record<string, ProgramRecord>;

// The host spellings that are not differences in what a run did, as
// `ai-tmp/port/normalise.py` lists them and as the reduction lane's comparison
// already normalises them. A refusal's exception CLASS is the one that reaches
// this layer: pymetta raises `ValueError` where this port raises `RangeError`,
// with the same sentence after it. The other four are here because a refusal
// carries whatever the engine said, and the engine says the same thing in two
// spellings: its mount point, its own Prolog variable numbers, pymetta's extra
// classifier clause, and the sentence each binding writes when the SAME
// inference bound stops the same walk. The bound itself is kept, so a different
// bound is still a difference.
const CLASS = /\b[A-Z][A-Za-z]*(?:Error|Failure|Interrupted|Exception)\b/g;
const ROOT = /\/home\/user\/Dev\/PyPeTTa1\/PeTTa|\/metta(?=\/)/g;
const PROLOG_VARIABLE = /\b_\d+\b/g;
const CLASSIFIER = /; the assertion classifier failed:[^"]*/g;
const INFERENCE_BOUND =
  /the (\d+) inference limit was reached|metta: the evaluation passed its (\d+) inference bound and was stopped \(inference_limit\)(?:\s*\nrunning [^\n]*)?/g;

/** One refusal with every normalised host spelling replaced. */
export function settle(value: string): string {
  return value
    .replace(CLASS, "<refusal>")
    .replace(ROOT, "<engine>")
    .replace(PROLOG_VARIABLE, "_N")
    .replace(CLASSIFIER, "")
    .replace(INFERENCE_BOUND, (_whole, limit: string | undefined, bound: string | undefined) =>
      `the ${limit ?? bound ?? ""} inference bound stopped it`,
    );
}

/** What one case asks the walk for, with the bounds resolver it asked for. */
export function optionsOf(engine: MeTTa, each: ProgramCase): ProgramOptions {
  const configuration = each.configuration;
  return {
    ...(each.head === undefined ? {} : { head: each.head }),
    ...(each.maxSteps === undefined ? {} : { maxSteps: each.maxSteps }),
    ...(each.showPruned === undefined ? {} : { showPruned: each.showPruned }),
    ...(each.maxEvents === undefined ? {} : { maxEvents: each.maxEvents }),
    ...(each.maxInferences === undefined ? {} : { maxInferences: each.maxInferences }),
    ...(configuration === undefined ? {} : { configuration }),
    // Exactly what `server._play` and `raster._reduction_frames` pass in the
    // Python: the caller's own settings resolver, run again between calls, so a
    // program that writes its own trace policy configures the calls that follow
    // the line that wrote it.
    ...(each.bounds !== true
      ? {}
      : {
          bounds: (): ProgramBounds => {
            const resolved = settingsFromSpace(engine, configuration);
            return {
              maxSteps: resolved.maxSteps,
              showPruned: resolved.showPruned,
              maxEvents: resolved.maxEvents,
              maxInferences: resolved.maxInferences,
            };
          },
        }),
  };
}

/** One case walked, in an engine the caller owns. */
export function programRun(engine: MeTTa, each: ProgramCase): ProgramRun {
  return programReduction(
    engine,
    engine.space(PROGRAM_SPACE),
    each.source,
    optionsOf(engine, each),
  );
}

/** One walk as text and numbers, atoms spelled MeTTa's way. */
export function runRecord(run: ProgramRun): ProgramRunRecord {
  return {
    frames: run.frames.map(reductionFrameRecord),
    answers: run.answers.map(reductionAtomText),
    refusals: run.refusals.map((one) => settle(canonicalText(one))),
    complete: run.complete,
  };
}

/** The refusal that stopped a walk, spelled the way the Python spells one. */
export function refusalRecord(error: unknown): ProgramRefusalRecord {
  const named = error instanceof Error ? error : new Error(String(error));
  return { refused: settle(canonicalText(`${named.name}: ${named.message}`)) };
}

/** One case, in an engine of its own, walked or refused. */
export async function programAnswer(each: ProgramCase): Promise<ProgramRecord> {
  const engine = await open();
  try {
    return runRecord(programRun(engine, each));
  } catch (error) {
    // A walk that refuses is an ANSWER here: the Python raises for a program
    // with no call and for one whose every call refuses, and both are cases.
    // Anything the walk did not mean to say is still a failure, so only the two
    // classes it refuses with are caught.
    if (!(error instanceof RangeError) && !(error instanceof TypeError)) throw error;
    return refusalRecord(error);
  } finally {
    engine.dispose();
  }
}

/** Every answer, in the shape the frozen record is written in. */
export async function programAnswers(): Promise<Record<string, ProgramRecord>> {
  const answers: Record<string, ProgramRecord> = {};
  for (const [name, each] of Object.entries(CASES)) {
    answers[name] = await programAnswer(each);
  }
  return answers;
}
