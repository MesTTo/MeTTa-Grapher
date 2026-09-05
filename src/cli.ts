/**
 * Purpose: run what is ported from a terminal.
 * Assumes: a MeTTa Kernel checkout, through `METTA_PATH` or beside the
 *   installed `metta-node`.
 * Guarantees: every command writes to a named file or to standard output and
 *   nothing else; a program that refuses says why and the exit status says so
 *   too.
 * Fails when: the command is unknown, or a file it was given is not there.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { open, text, trace } from "./engine.js";
import { graphPage, graphSvg } from "./graph.js";
import { programForms } from "./serialize.js";
import { scan, summary } from "./corpus.js";

const USAGE = `pettagrapher <command> [arguments]

  trace <program.metta>            what the engine did, one line per step
  svg <program.metta> [out.svg]    the program drawn, as one SVG
  page <program.metta> [out.html]  the same, as a self-contained page
  index <directory>                every program under it, and its heads

The engine is found through METTA_PATH, or beside the installed metta-node.`;

/** What may be asked for, checked before anything is asked OF it. */
const COMMANDS: ReadonlySet<string> = new Set(["trace", "svg", "page", "index"]);

async function main(argv: readonly string[]): Promise<number> {
  const [command, first, second] = argv;
  if (command === undefined || command === "--help" || command === "-h") {
    process.stdout.write(`${USAGE}\n`);
    return command === undefined ? 2 : 0;
  }
  // Named as unknown before it is asked for an argument it would never use.
  if (!COMMANDS.has(command)) throw new Error(`unknown command ${command}`);
  if (command === "index") {
    if (first === undefined) throw new Error("index wants a directory");
    const engine = await open();
    try {
      for (const example of await scan(engine, first)) {
        const record = summary(example);
        process.stdout.write(
          `${String(record["slug"]).padEnd(64)} ${String(record["heads"]).padStart(3)} heads` +
            `${record["refusal"] === null ? "" : `  ${String(record["refusal"])}`}\n`,
        );
      }
    } finally {
      engine.dispose();
    }
    return 0;
  }
  if (first === undefined) throw new Error(`${command} wants a program`);
  const source = readFileSync(first, "utf8");
  const engine = await open();
  try {
    if (command === "trace") {
      const recorded = trace(engine, source);
      for (const step of recorded.steps) {
        process.stdout.write(
          `d${step.depth} ${step.kind} ${step.term}` +
            `${step.answer === undefined ? "" : ` -> ${step.answer}`}\n`,
        );
      }
      if (recorded.truncated) {
        process.stderr.write(`stopped early at ${String(recorded.stopped)}\n`);
      }
      return 0;
    }
    const atoms = programForms(engine, source).map((form) => form.atom);
    const drawn = command === "svg" ? graphSvg(atoms) : graphPage(atoms, first);
    if (second === undefined) process.stdout.write(`${drawn}\n`);
    else writeFileSync(second, drawn);
    return 0;
  } finally {
    engine.dispose();
  }
}

// The engine's own text for an atom is what a refusal names, so an error is
// reported as written rather than as a stack.
main(process.argv.slice(2)).then(
  (status) => {
    process.exitCode = status;
  },
  (error: unknown) => {
    process.stderr.write(`${text(error instanceof Error ? error.message : error)}\n`);
    process.exitCode = 1;
  },
);
