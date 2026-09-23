/**
 * Purpose: run the teaching examples through the workspace and both renderers.
 * Owns resources: one disposed engine; reduceWorkspace restores each program.
 * [tested: node --test build/test/catalog.test.js; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { open, text } from "../src/engine.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG, CHAPTERS } from "../src/workspace/catalog.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, drawingOf, drawingSize, runOf } from "../src/workspace/run.js";

const expected = JSON.parse(readFileSync(new URL("./fixtures/catalog-answers.json", import.meta.url), "utf8")) as Record<string, string[]>;

test("every catalog example answers as advertised and draws in both views", async (t) => {
  assert.equal(new Set(CATALOG.map((example) => example.id)).size, CATALOG.length);
  assert.deepEqual(new Set(CATALOG.map((example) => example.topic)), new Set(Object.keys(CHAPTERS)));
  const engine = await open();
  try {
    // Reversed second pass detects named-space or definition leaks between loads.
    for (const examples of [CATALOG, [...CATALOG].reverse()]) {
      for (const example of examples) await t.test(example.id, () => {
        const frames = reduceWorkspace(engine, example.source, (refusals) => assert.deepEqual(refusals, [], example.id));
        assert.deepEqual(frames.at(-1)!.collected.map(({ atom }) => text(atom)).sort(), [...expected[example.id]!].sort());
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
  } finally { engine.dispose(); }
});
