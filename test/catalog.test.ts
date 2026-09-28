/**
 * Purpose: run the teaching examples through the workspace and both renderers.
 * Owns resources: one disposed engine; reduceWorkspace restores each program.
 * [tested 2026-09-28T13:01:33+10:00: node --test build/test/catalog.test.js, 118 of 118]
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { open, text } from "../src/engine.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG, CHAPTERS } from "../src/workspace/catalog.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, drawingOf, drawingSize, runOf } from "../src/workspace/run.js";
import { CASES } from "./catalog-record.js";
import { readFixture } from "./fixture.js";

const expected = readFixture<Record<string, string[]>>("catalog-answers.json");
const cases = CASES;
const showcase = readFixture<Record<string, string[]>>("showcase-answers.json");

test("the browser catalog is exactly the executable example folder", () => {
  const folder = new URL("../../examples/", import.meta.url);
  assert.deepEqual(readdirSync(folder).filter((file) => file.endsWith(".metta")).sort(), CATALOG.map(({ id }) => `${id}.metta`).sort());
  for (const example of CATALOG) assert.equal(example.source, readFileSync(new URL(`${example.id}.metta`, folder), "utf8"));
  const index = JSON.parse(readFileSync(new URL("index.json", folder), "utf8"));
  // An example's boxes come from examples/boxes.json, held by test/example-boxes.test.ts.
  assert.deepEqual(CATALOG.map(({ source: _source, boxes: _boxes, ...metadata }) => metadata), index);
});

test("every catalog example answers as advertised and draws in both views", async (t) => {
  assert.equal(new Set(CATALOG.map((example) => example.id)).size, CATALOG.length);
  assert.deepEqual(new Set(CATALOG.map((example) => example.topic)), new Set(Object.keys(CHAPTERS)));
  const engine = await open();
  const historicalKinds = new Set<string>(), visibleKinds = new Set<string>();
  try {
    // Reversed second pass detects named-space or definition leaks between loads.
    for (const examples of [cases, [...cases].reverse(), CATALOG]) {
      for (const example of examples) await t.test(example.id, () => {
        const frames = reduceWorkspace(engine, example.source, (refusals) => assert.deepEqual(refusals, [], example.id));
        for (const frame of frames) (examples === CATALOG ? visibleKinds : historicalKinds).add(frame.kind);
        assert.deepEqual(frames.at(-1)!.collected.map(({ atom }) => text(atom)).sort(), [...(examples === CATALOG ? showcase : expected)[example.id]!].sort());
        const run = runOf(frames, DEFAULT_GRAPHER_SETTINGS);
        for (const index of [0, Math.floor((run.count - 1) / 2), run.count - 1]) {
          for (const view of ["graph", "blocks"] as const) {
            const drawing = view === "graph" ? drawingOf(run, index, DEFAULT_GRAPHER_SETTINGS, example.id) : blockAt(run, index, DEFAULT_GRAPHER_SETTINGS);
            const size = drawingSize(run, view, DEFAULT_GRAPHER_SETTINGS);
            assert.match(drawing, /<svg/);
            assert.ok(drawing.includes(`width="${size.width}"`) && drawing.includes(`height="${size.height}"`), "exports use their renderer's dimensions");
            assert.doesNotMatch(drawing, /NaN|Infinity/);
          }
        }
      });
    }
    for (const kind of historicalKinds) assert.ok(visibleKinds.has(kind), `the compact catalog still demonstrates ${kind}`);
  } finally { engine.dispose(); }
});
