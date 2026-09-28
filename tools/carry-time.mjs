// Purpose: measure subtree-carry selection as a stored value and its cell key grow.
// Guarantees: the receipt checks the full carry and hashes it for build comparison.
// [source 2026-09-29T06:56:32+10:00: src/regions.ts: stepCarries and sameSubtrees]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { exprOf, sym } from "tsmetta";

const build = resolve(process.argv[2] ?? "build");
const [{ frame }, { stepCarries }] = await Promise.all([
  import(pathToFileURL(resolve(build, "src/reduce-model.js")).href),
  import(pathToFileURL(resolve(build, "src/regions.js")).href),
]);
for (const count of [64, 256, 1024, 4096]) {
  const value = exprOf(Array.from({ length: count }, (_, index) => sym(`value-${index}`)));
  const stored = `s0:${value}`;
  const before = frame([exprOf([sym("store"), value])], "reduce", "before", { slots: ["h"], focus: [0, 1] });
  const after = frame([sym("done"), value], "reduce", "after", { slots: ["h", stored], focus: [0, 1] });
  const samples = [];
  let carries;
  for (let repeat = 0; repeat < 3; repeat++) {
    const start = performance.now();
    carries = stepCarries(before, after);
    samples.push(performance.now() - start);
    assert.deepEqual(carries, [["h", [1], stored, [], true]]);
  }
  console.log(JSON.stringify({ count, cellCharacters: stored.length, samples,
    medianMs: samples.toSorted((a, b) => a - b)[1],
    digest: createHash("sha256").update(JSON.stringify(carries)).digest("hex") }));
}
