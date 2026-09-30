// Purpose: say whether recording a program leaves its answers as the engine gives them, and what
//   each run of it costs: the engine's own run, the recorded run and the drawn run of the same
//   source, one JSON row each, then one row comparing every answer group the recording gives with
//   the engine's.
// Usage: node tools/record-time.mjs <checkout> <program.metta>...
// Assumes: <checkout>/build holds compiled modules (npm run build).
// Guarantees: each run is a child process of its own, so the peak resident memory a row names,
//   maxRSS in KiB, is that run's alone. The recorded run is recordProgram's at its default budget,
//   the max-events a call's analysis reads by default; the drawn run is the workspace's own,
//   reduceProgram, under the bounds the program's settings give. The recorded row names the rows
//   the record kept and the rows its per-form budget left out (`elided`); the drawn row names the
//   frames drawn and the refusals reported. The comparison row lists each group answered differently,
//   answers spelled with engine-named variables numbered by first appearance (canonicalAtom), and
//   the process exits 1 when a group differs or a run fails.
// Fails when: a program cannot be read. A run that throws or whose process dies is reported in its
//   row, with its message, rather than thrown.
// Owns resources: one engine per child process, disposed on every outcome.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RUNS = ["native", "recorded", "drawn"];
const [first, ...rest] = process.argv.slice(2);

if (first === "--run") {
  const [run, checkout, program] = rest;
  const fromBuild = (path) => import(pathToFileURL(resolve(checkout, "build", path)).href);
  const [{ open, text }, { canonicalAtom }] = await Promise.all([fromBuild("src/engine.js"), fromBuild("src/canonical.js")]);
  const spelled = (atom) => text(canonicalAtom(atom));
  const source = readFileSync(program, "utf8");
  const engine = await open();
  const started = performance.now();
  let row;
  try {
    if (run === "native") {
      const groups = engine.runStatus(source, engine.self)
        .map((group) => group.filter((one) => one.status !== "empty").map((one) => spelled(one.answer)));
      row = { groups };
    } else if (run === "recorded") {
      const { recordProgram } = await fromBuild("src/record-program.js");
      const recorded = recordProgram(engine, engine.self, source);
      const elided = recorded.events.reduce((sum, event) => sum + (event.kind === "elided" ? event.count : 0), 0);
      row = {
        groups: recorded.forms.filter((form) => form.entry.group !== null)
          .map((form) => form.failure === null ? form.answers.map(spelled) : { failure: form.failure }),
        kept: recorded.events.filter((event) => event.kind !== "elided").length,
        elided,
        failure: recorded.failure,
      };
    } else {
      const { reduceProgram } = await fromBuild("src/workspace/reduce.js");
      let refusals = [];
      const reduced = reduceProgram(engine, source, (reported) => { refusals = [...reported]; });
      row = { frames: reduced.frames.length, refusals };
    }
  } catch (error) {
    row = { error: String(error?.stack ?? error) };
  } finally {
    engine.dispose();
  }
  const ms = Math.round(performance.now() - started);
  process.stdout.write(JSON.stringify({ ms, maxRSS: process.resourceUsage().maxRSS, ...row }));
} else {
  let failed = false;
  for (const program of rest) {
    const rows = {};
    for (const run of RUNS) {
      try {
        rows[run] = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--run", run, first, program],
          { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "inherit"] }));
      } catch (error) {
        rows[run] = { error: `the ${run} run's process ended with status ${error.status}: ${String(error.message).slice(0, 400)}` };
      }
      const { groups, ...shown } = rows[run];
      if (shown.error !== undefined || shown.failure) failed = true;
      console.log(JSON.stringify({ program, run, ...shown, ...(groups === undefined ? {} : { groups: groups.length }) }));
    }
    const expected = rows.native.groups ?? [], got = rows.recorded.groups ?? [];
    const differing = [];
    for (let index = 0; index < Math.max(expected.length, got.length); index++) {
      if (JSON.stringify(expected[index]) !== JSON.stringify(got[index])) {
        differing.push({ group: index, native: JSON.stringify(expected[index]).slice(0, 200), recorded: JSON.stringify(got[index]).slice(0, 200) });
      }
    }
    if (differing.length > 0) failed = true;
    console.log(JSON.stringify({ program, alike: Math.max(expected.length, got.length) - differing.length, groups: Math.max(expected.length, got.length), differing }));
  }
  process.exitCode = failed ? 1 : 0;
}
