// Purpose: verify every example in both views and write the engine-derived coverage table.
// Assumes: npm run build has compiled this checkout; an optional candidate JSON file adds its unselected programs to the audit.
// Guarantees: clean witnesses match native answers, cross the worker codec and draw both views without diagnostics.
// Owns resources: fresh native and drawing engines per program, plus a catalog reader, all disposed on every outcome.
// [source 2026-09-29T00:28:03+10:00: engineService.reduce, pack/unpack, MeTTa.load, restoreRun and publicOperations]
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open } from "../build/src/engine.js";
import { atomKey } from "../build/src/canonical.js";
import { publicOperations, sourceHeads } from "../build/src/example-coverage.js";
import { engineService } from "../build/src/workspace/service.js";
import { pack, unpack } from "../build/src/workspace/codec.js";
import { restoreRun, drawingOf, blockAt, drawingSize } from "../build/src/workspace/run.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../build/src/settings.js";
import { readExamples, digest } from "./examples.mjs";
import { PENDING_EXAMPLES, exampleTodo, pendingReason } from "../build/test/catalog-pending.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const input = process.argv[2];
const shipped = readExamples(root);
const shippedIds = new Set(shipped.map(({ id }) => id));
const blocked = readExamples(root, "examples/blocked");
const included = new Set([...shipped, ...blocked].map(({ id }) => id));
const candidates = input === undefined ? [] : JSON.parse(readFileSync(input, "utf8")).chosen;
const examples = [...shipped, ...blocked, ...candidates.filter(({ id }) => !included.has(id))];
const omissions = JSON.parse(readFileSync(join(root, "examples/omissions.json"), "utf8"));
const reader = await open();
const rows = [];
try {
  const operations = await publicOperations(reader);
  for (const example of examples) {
    const id = example.id ?? example.path;
    const row = { id, shipped: shippedIds.has(id), blocked: example.blocked, source: example.source, sha256: digest(example.source),
      operations: [...sourceHeads(reader, example.source)].filter((name) => operations.includes(name)),
      diagnostics: [], drawings: {}, pending: PENDING_EXAMPLES.filter((one) => one.id === id).map(pendingReason) };
    const engine = await open();
    try {
      const native = await open();
      try { row.nativeAnswers = native.load(example.source).flatMap(({ answers }) => answers.map(atomKey)); }
      finally { native.dispose(); }
      const local = await engineService(engine).reduce(example.source);
      row.diagnostics = [...local.diagnostics];
      const reduced = unpack(structuredClone(pack(local)));
      row.drawnAnswers = reduced.layout.semantic.at(-1).collected.map(({ atom }) => atomKey(atom));
      const run = restoreRun(reduced.layout);
      row.frames = run.count;
      for (const view of ["graph", "blocks"]) {
        const size = drawingSize(run, view, settings);
        assert.ok(Number.isFinite(size.width) && Number.isFinite(size.height), `${id}: finite ${view} dimensions`);
        const samples = [...new Set([0, Math.floor((run.count - 1) / 2), run.count - 1])];
        for (const at of samples) {
          const svg = view === "graph" ? drawingOf(run, at, settings, id) : blockAt(run, at, settings);
          assert.match(svg, /<svg/);
          assert.doesNotMatch(svg, /\b(?:x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|viewBox|d|points|transform|opacity|stroke-width)="[^"]*(?:NaN|Infinity)/);
        }
        row.drawings[view] = { ...size, samples };
      }
      assert.deepEqual(row.drawnAnswers.toSorted(), row.nativeAnswers.toSorted(), `${id}: answers differ from native MeTTa.load`);
    } catch (error) { row.error = String(error); }
    finally { engine.dispose(); }
    row.sampledOk = row.error === undefined && row.diagnostics.length === 0;
    row.ok = row.sampledOk && row.pending.length === 0;
    row.rational = row.blocked !== undefined && row.error?.includes("portable wire has no spelling for the rational") === true;
    row.unexpected = (row.error !== undefined && !row.rational &&
      !(row.error.includes("answers differ from native MeTTa.load") && exampleTodo(id, "answers"))) ||
      (row.diagnostics.length > 0 && !exampleTodo(id, "diagnostics"));
    rows.push(row);
    const verdict = row.unexpected ? "FAIL" : row.rational ? "BLOCKED" : row.ok ? "PASS" : "TODO";
    console.log(`${verdict} ${id}${row.ok ? ` (${row.frames} frames)` : `: ${[row.error, ...row.diagnostics, ...row.pending].filter(Boolean).join("; ")}`}`);
  }
  const escape = (value) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
  const waitingOn = (row) => row.rational
    ? "Blocked on TSMeTTa rational wire spelling"
    : [...new Set(PENDING_EXAMPLES.filter((one) => one.id === row.id).map(({ owner }) => `Waiting on ${owner}`))].join("; ") || null;
  const missing = [];
  const table = operations.map((operation) => {
    const witnesses = rows.filter((row) => row.shipped && row.operations.includes(operation));
    const good = witnesses.filter((row) => row.ok);
    const omission = omissions.find((one) => one.operations.includes(operation));
    if (good.length === 0 && omission === undefined) missing.push(operation);
    const blockers = [...new Set(witnesses.map(waitingOn).filter(Boolean))];
    const status = omission?.reason ?? (good.length > 0 ? "Graph and Blocks verified" :
      `${blockers.join("; ") || "Not yet drawable"}; repro below`);
    return `| \`${escape(operation)}\` | ${(good.length > 0 ? good : witnesses).map(({ id }) => `[${escape(id)}](../examples/${id}.metta)`).join(", ") || "—"} | ${escape(status)} |`;
  });
  const failures = rows.filter((row) => !row.ok);
  const staleExclusions = rows.filter((row) => row.blocked !== undefined && waitingOn(row) !== "Blocked on TSMeTTa rational wire spelling");
  const unexpected = rows.filter((row) => row.unexpected);
  const pending = rows.filter((row) => row.pending.length > 0);
  const uncovered = operations.filter((operation) => !rows.some((row) => row.shipped && row.operations.includes(operation)) &&
    !omissions.some((one) => one.operations.includes(operation)));
  const report = [`# MeTTa standard-library example coverage`, "",
    `Engine-derived universe: ${operations.length} PUBLIC operations from a fresh TSMeTTa catalog.`,
    `${operations.length - omissions.reduce((sum, one) => sum + one.operations.length, 0)} browser operations required; ${shipped.length} browser examples and ${rows.length - shipped.length} excluded or unselected candidates checked; ${unexpected.length} unexpected drawing failures, ${pending.length} candidates waiting on routed fixes, ${blocked.length} rational exclusions, ${staleExclusions.length} stale exclusions; ${uncovered.length} required operations have no selected witness and ${missing.length} have no clean shipped drawing witness.`, "",
    "Coverage counts expression-head occurrences read by TSMeTTa, including bodies and unevaluated arguments. Each clean witness agrees with fresh native MeTTa.load answers, reduces without diagnostics, survives the worker codec through pack, structuredClone and unpack, and exports the first, middle and last animation frame in both Graph and Blocks. Programs with routed full-gate regressions remain pending even when these samples pass. The exact assertions continue as named node:test TODOs in test/catalog-pending.ts. Answer comparison uses atomKey to remove engine variable counters while preserving binding structure. Optional Library Pack imports are distinct from the boot-loaded public language; INTERNAL names are excluded. See examples/README.md for the scope and provenance.", "",
    "| Operation | Shipped witness | Verification or omission |", "|---|---|---|", ...table, "", "## Drawing failures and reproductions", "",
    ...[...failures, ...staleExclusions.filter((row) => row.ok)].flatMap((row) => [`### ${row.id}${row.shipped ? "" : row.blocked ? " (excluded from browser catalog)" : " (unselected candidate)"}`, "",
      ...(row.blocked === undefined ? [] : [row.blocked, ""]),
      ...(staleExclusions.includes(row) ? ["Stale exclusion: re-check this candidate for the browser catalog.", ""] : []),
      ...(waitingOn(row) ? [`${waitingOn(row)}.`, ""] : []),
      ...[row.error, ...row.diagnostics, ...row.pending].filter(Boolean).map((message) => `- ${escape(message)}`), "", "```metta", row.source.trim(), "```", ""]),
  ].join("\n");
  mkdirSync(join(root, "ai-tmp"), { recursive: true });
  writeFileSync(join(root, "ai-tmp/ai-stdlib-drawings.json"), JSON.stringify({ input: input ?? "examples/index.json", operations, rows, missing }, null, 2) + "\n");
  writeFileSync(join(root, "ai-tmp/ai-stdlib-coverage.md"), report + "\n");
  if (unexpected.length > 0 || staleExclusions.length > 0 || uncovered.length > 0) process.exitCode = 1;
} finally { reader.dispose(); }
