/**
 * Purpose: print TypeScript reduction traces in the canonical JSON shape used
 *   by the Python oracle and the corpus comparator.
 * Assumes: `METTA_PATH` names the PeTTa checkout, or the task's reference
 *   checkout remains at its documented absolute path; fixed fixtures follow
 *   `test/fixtures/reduction.json`.
 * Guarantees: fixed cases each use a fresh engine; corpus forms keep source
 *   order, and every runnable form is applied once after its isolated trace so
 *   later forms observe its effects.
 * Fails when: more than one path is supplied, the path is not a `.metta` file,
 *   or the engine cannot read the source. Per-form engine refusals are records,
 *   not a truncated JSON stream.
 * Owns resources: every engine opened here is disposed in a `finally` path.
 */

import { readFileSync } from "node:fs";
import { isAbsolute, normalize, relative, resolve, sep } from "node:path";
import type { MeTTa } from "metta-node";
import { canonicalText } from "../src/canonical.js";
import { open } from "../src/engine.js";
import {
  reductionAtomText,
  reductionRecord,
  type ReductionFixtures,
  type ReductionRecord,
} from "../src/reduce-json.js";
import { reductionTrace } from "../src/reduction.js";

const ENGINE_ROOT =
  process.env["METTA_PATH"] ?? "/home/user/Dev/PyPeTTa1/PeTTa";

interface CorpusCallRecord {
  readonly formIndex: number;
  readonly queryIndex: number;
  readonly query: string;
  readonly reduction: ReductionRecord | null;
  readonly error: string | null;
  readonly runError: string | null;
}

interface CorpusRecord {
  readonly program: string;
  readonly calls: readonly CorpusCallRecord[];
  readonly loadError: string | null;
}

function readFixtures(): ReductionFixtures {
  return JSON.parse(
    readFileSync(new URL("../test/fixtures/reduction.json", import.meta.url), "utf8"),
  ) as ReductionFixtures;
}

function discardProgramOutput<T>(engine: MeTTa, body: () => T): T {
  try {
    return body();
  } finally {
    engine.drainOutput();
    engine.drainStderr();
  }
}

async function fixedRecords(): Promise<Record<string, ReductionRecord>> {
  const records: Record<string, ReductionRecord> = {};
  for (const fixture of readFixtures().cases) {
    const engine = await open(ENGINE_ROOT);
    try {
      records[fixture.name] = discardProgramOutput(engine, () => {
        if (fixture.program.length > 0) engine.run(fixture.program);
        return reductionRecord(
          reductionTrace(
            engine,
            engine.parse(fixture.query),
            fixture.options,
          ),
        );
      });
    } finally {
      engine.dispose();
    }
  }
  return records;
}

function errorText(error: unknown): string {
  if (error instanceof Error) {
    return canonicalText(`${error.name}: ${error.message}`);
  }
  return canonicalText(`Error: ${String(error)}`);
}

function slash(path: string): string {
  return path.split(sep).join("/");
}

function corpusName(supplied: string, absolute: string): string {
  const examples = resolve(ENGINE_ROOT, "examples");
  const beneath = relative(examples, absolute);
  if (
    beneath.length > 0 &&
    beneath !== ".." &&
    !beneath.startsWith(`..${sep}`) &&
    !isAbsolute(beneath)
  ) {
    return slash(beneath);
  }
  return slash(normalize(supplied));
}

async function corpusRecord(supplied: string): Promise<CorpusRecord> {
  const absolute = resolve(supplied);
  const source = readFileSync(absolute, "utf8");
  const engine = await open(ENGINE_ROOT);
  const calls: CorpusCallRecord[] = [];
  let loadError: string | null = null;
  try {
    let queryIndex = 0;
    const forms = engine.forms(source);
    for (let formIndex = 0; formIndex < forms.length; formIndex += 1) {
      const form = forms[formIndex];
      if (form === undefined) continue;
      if (form.kind !== "runnable") {
        try {
          discardProgramOutput(engine, () => engine.run(form.text));
        } catch (error) {
          // Recorded and carried on, which is what `program_reduction` does: a
          // form that refuses is answered beside the program rather than
          // ending it, and a whole chapter of PeTTa's corpus is about
          // refusals. Breaking here dropped every later call.
          loadError = loadError ?? errorText(error);
        }
        continue;
      }

      let reduction: ReductionRecord | null = null;
      let error: string | null = null;
      let runError: string | null = null;
      try {
        reduction = discardProgramOutput(engine, () =>
          reductionRecord(reductionTrace(engine, form.atom)),
        );
      } catch (caught) {
        error = errorText(caught);
      }

      try {
        discardProgramOutput(engine, () => engine.run(`!${form.text}`));
      } catch (caught) {
        runError = errorText(caught);
      }

      calls.push({
        formIndex,
        queryIndex,
        query: reductionAtomText(form.atom),
        reduction,
        error,
        runError,
      });
      queryIndex += 1;
      // No break. A program whose third check deliberately fails is still a
      // program whose eighth head is worth watching, and the Python keeps
      // going: stopping here left 17 corpus programs with fewer calls than the
      // oracle reports [measured 2026-09-05].
    }
  } finally {
    engine.dispose();
  }
  return { program: corpusName(supplied, absolute), calls, loadError };
}

async function main(arguments_: readonly string[]): Promise<void> {
  if (arguments_.length > 1) {
    throw new Error("usage: reduction.js [program.metta]");
  }
  const path = arguments_[0];
  if (path !== undefined && !path.endsWith(".metta")) {
    throw new Error("reduction probe expects one .metta program");
  }
  const output = path === undefined ? await fixedRecords() : await corpusRecord(path);
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

await main(process.argv.slice(2));
