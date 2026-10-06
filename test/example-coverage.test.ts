/** Purpose: fail when the engine gains a public operation without a shipped example or an explicit host omission.
 * Owns resources: each test disposes its engine, including when an assertion fails.
 * [source 2026-09-29T01:04:43+10:00: test/example-coverage.test.ts engine.dispose in each finally]
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { coverOperations, publicOperations, sourceHeads, uncoveredOperations } from "../src/example-coverage.js";
import { CATALOG, README_GIFS } from "../src/workspace/catalog.js";
import { OPENING } from "../src/workspace/examples.js";
import { engineService } from "../src/workspace/service.js";
import { pack, unpack } from "../src/workspace/codec.js";

test("every public standard-library operation has an example or a named host omission", async () => {
  const engine = await open();
  try {
    const operations = await publicOperations(engine);
    const omissions = JSON.parse(readFileSync(new URL("../../examples/omissions.json", import.meta.url), "utf8")) as { operations: string[]; reason: string; capability?: string }[];
    const excluded = new Set<string>();
    for (const group of omissions) {
      assert.ok(group.reason.trim().length > 0);
      if (group.capability !== undefined) assert.ok(engine.refusals.some(({ capability }) => capability === group.capability), `the engine now provides ${group.capability}: revisit the omission`);
      for (const name of group.operations) {
        assert.ok(operations.includes(name), `stale omission: ${name}`);
        assert.ok(!excluded.has(name), `duplicate omission: ${name}`);
        excluded.add(name);
      }
    }
    const candidates = CATALOG.map(({ id, source }) => ({ id, cost: 1, operations: sourceHeads(engine, source) }));
    const required = operations.filter((name) => !excluded.has(name));
    assert.deepEqual(uncoveredOperations(required, candidates), [], "public operations without a shipped example");
    // Delete all witnesses for each operation. The guard must then name that operation.
    for (const name of required) {
      assert.ok(uncoveredOperations(required, candidates.filter((one) => !one.operations.has(name))).includes(name), name);
    }
  } finally { engine.dispose(); }
});

test("comments and string contents cannot stand in for an operation", async () => {
  const engine = await open();
  try {
    assert.deepEqual([...sourceHeads(engine, '; (+ 1 2)\n!(repr "(match &self $x $x)")')], ["repr"]);
    assert.ok(sourceHeads(engine, '(= (double $x) (* 2 $x))\n!(double 3)').has("*"));
  } finally { engine.dispose(); }
});

test("set cover preserves every available feature for arbitrary overlapping candidate sets", () => {
  fc.assert(fc.property(fc.array(fc.uniqueArray(fc.nat(24))), (sets) => {
    const universe = Array.from({ length: 25 }, (_, i) => String(i));
    const candidates = sets.map((set, i) => ({ id: String(i), cost: i + 1, operations: new Set(set.map(String)) }));
    const { selected, missing } = coverOperations(universe, candidates);
    const available = new Set(candidates.flatMap(({ operations }) => [...operations]));
    const covered = new Set(selected.flatMap(({ operations }) => [...operations]));
    assert.deepEqual(covered, available);
    assert.deepEqual(new Set(missing), new Set(universe.filter((one) => !available.has(one))));
    assert.equal(new Set(selected).size, selected.length);
    assert.deepEqual(coverOperations(universe, [...candidates].reverse()), { selected, missing }, "input order cannot choose a different cover");
  }), { numRuns: 500, seed: 2829 });
  for (const cost of [0, -1, Infinity, NaN]) {
    assert.throws(() => coverOperations(["+"], [{ id: "invalid", cost, operations: new Set(["+"]) }]), /positive/);
  }
});

test("opening and README selections stay proper subsets of the browsable catalog", () => {
  assert.ok(OPENING.length > 0 && OPENING.length < CATALOG.length);
  assert.deepEqual(OPENING, CATALOG.filter(({ opening }) => opening).map(({ title, source }) => [title, source]));
  const demos = CATALOG.filter((lesson) => README_GIFS.some(({ id }) => id === lesson.id));
  assert.ok(demos.length > 0 && demos.length < CATALOG.length);
});

test("excluded rational lessons still require an unavailable worker wire spelling", async (t) => {
  const directory = new URL("../../examples/blocked/", import.meta.url);
  const blocked = JSON.parse(readFileSync(new URL("index.json", directory), "utf8")) as { id: string; blocked: string }[];
  for (const example of blocked) await t.test(example.id, async () => {
    assert.ok(example.blocked.trim().length > 0);
    assert.ok(!CATALOG.some(({ id }) => id === example.id), "blocked lessons stay outside the browser catalog");
    const engine = await open();
    try {
      const source = readFileSync(new URL(`${example.id}.metta`, directory), "utf8");
      await assert.rejects(async () => {
        unpack(structuredClone(pack(await engineService(engine).reduce(source))));
      }, /portable wire has no spelling for the rational/, "reconsider this exclusion when the actual worker path changes");
    } finally { engine.dispose(); }
  });
});
