/**
 * Purpose: the commands `mettagrapher` runs: trace, draw, animate, present and
 *   index MeTTa programs from a terminal. src/cli.ts starts them.
 * Assumes: the locked TSMeTTa dependency includes its runtime.
 * Guarantees: every command writes to a named file or to standard output and
 *   nothing else; a program that refuses says why and the exit status says so
 *   too; an SVG or a page carries the faces its text is set in, so it draws in
 *   them wherever it is opened; an option is taken only by the commands
 *   `TAKES` names for it and refused by name elsewhere; a reader that stops
 *   reading early, as `head` does, ends the command quietly. [tested
 *   2026-10-01T11:57:13+10:00: test/cli.test.ts]
 * Fails when: the command or an option is unknown or given to a command that
 *   does not take it, or a file it was given is not there.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { open, text } from "./engine.js";
import { standalone } from "./fonts-node.js";
import { graphPage, graphSvg } from "./graph.js";
import { deckOf, deckPage } from "./present-deck.js";
import { renderReductionGif } from "./reduction-gif.js";
import { programForms } from "./serialize.js";
import { scan, summary } from "./corpus.js";
import { OUTPUT_VIEWS, type OutputView } from "./settings.js";
import { trace } from "./trace.js";

const USAGE = `mettagrapher <command> [arguments]

  trace <program.metta>            what the engine did, one line per step
  svg <program.metta> [out.svg]    the program drawn, as one SVG
  page <program.metta> [out.html]  the same, as a self-contained page
  gif <program.metta> [out.gif] [--view ${OUTPUT_VIEWS.join("|")}]
                                   the reduction, animated; the view is the
                                   program's own (setting output view) unless named
  present <program.metta>... [--view ${OUTPUT_VIEWS.join("|")}] [--title text] [--out deck.html]
                                   one page that steps through each program's
                                   reduction a press at a time, a slide a program,
                                   in any browser with no server; ? on it lists its keys
  index <directory>                every program under it, and its heads

The engine uses the runtime shipped by the installed TSMeTTa package.`;

/** What may be asked for, checked before anything is asked OF it. */
const COMMANDS: ReadonlySet<string> = new Set(["trace", "svg", "page", "gif", "present", "index"]);

/** The options each command takes; an option given to any other command is refused by name. */
const TAKES: Readonly<Record<string, readonly ("view" | "out" | "title")[]>> = {
  gif: ["view"],
  present: ["view", "out", "title"],
};

async function main(argv: readonly string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: [...argv],
    options: {
      view: { type: "string" },
      out: { type: "string", short: "o" },
      title: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
    allowPositionals: true,
  });
  const [command, first, second] = positionals;
  if (command === undefined || values.help === true) {
    process.stdout.write(`${USAGE}\n`);
    return command === undefined ? 2 : 0;
  }
  // Named as unknown before it is asked for an argument it would never use.
  if (!COMMANDS.has(command)) throw new Error(`unknown command ${command}`);
  for (const option of ["view", "out", "title"] as const) {
    if (values[option] === undefined || (TAKES[command] ?? []).includes(option)) continue;
    const takers = Object.keys(TAKES).filter((one) => TAKES[one]!.includes(option));
    throw new Error(`--${option} is an option of ${takers.join(" and ")} alone`);
  }
  if (values.view !== undefined && !(OUTPUT_VIEWS as readonly string[]).includes(values.view)) {
    throw new Error(`--view must be one of ${OUTPUT_VIEWS.join(", ")}, got ${values.view}`);
  }
  if (command === "index") {
    if (first === undefined) throw new Error("index wants a directory");
    const engine = await open();
    try {
      for (const example of await scan(engine, first)) {
        const record = summary(example);
        const heads = Number(record["heads"]);
        process.stdout.write(
          `${String(record["slug"]).padEnd(64)} ${String(heads).padStart(3)} ${heads === 1 ? "head" : "heads"}` +
            `${record["refusal"] === null ? "" : `  ${String(record["refusal"])}`}\n`,
        );
      }
    } finally {
      engine.dispose();
    }
    return 0;
  }
  if (command === "present") {
    const paths = positionals.slice(1);
    if (paths.length === 0) throw new Error("present wants a program");
    const deck = await deckOf(
      paths.map((path) => ({ name: basename(path, ".metta"), source: readFileSync(path, "utf8") })),
      { ...(values.view === undefined ? {} : { view: values.view as OutputView }), ...(values.title === undefined ? {} : { title: values.title }) },
    );
    const page = await deckPage(deck);
    if (values.out === undefined) process.stdout.write(page);
    else writeFileSync(values.out, page);
    return 0;
  }
  if (first === undefined) throw new Error(`${command} wants a program`);
  const source = readFileSync(first, "utf8");
  if (command === "gif") {
    const view = values.view as OutputView | undefined;
    const bytes = await renderReductionGif(source, view === undefined ? {} : { view });
    if (second === undefined) process.stdout.write(bytes);
    else writeFileSync(second, bytes);
    return 0;
  }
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
      if (recorded.stopped !== null) {
        process.stderr.write(`the record left out ${recorded.stopped}; (setting evaluation max-events) keeps more\n`);
      }
      for (const refusal of recorded.refusals) process.stderr.write(`${refusal}\n`);
      return recorded.refusals.length === 0 ? 0 : 1;
    }
    const atoms = programForms(engine, source).map((form) => form.atom);
    const drawn = standalone(command === "svg" ? graphSvg(atoms) : graphPage(atoms, first));
    if (second === undefined) process.stdout.write(`${drawn}\n`);
    else writeFileSync(second, drawn);
    return 0;
  } finally {
    engine.dispose();
  }
}

// A reader that stops early, as `| head` does, closes the pipe, and the next
// write fails with EPIPE. The command ends there, as a Unix filter does, rather
// than with a stack: epipebomb's filter, which exits on EPIPE and hands any
// other error on (https://github.com/mhart/epipebomb/blob/v1.0.0/epipebomb.js).
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EPIPE") throw error;
  process.exit();
});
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
