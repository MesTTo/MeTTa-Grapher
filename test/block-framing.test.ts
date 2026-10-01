/**
 * Purpose: compare the block lane's one camera with the graph lane's on equal
 *   drawn rooms, including changing contents and empty terminal turns.
 * Assumes: generated symbols need no engine; frame supplies the semantic defaults
 *   [source 2026-09-29T17:43:00+10:00: src/reduce-model.ts frame].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Sym } from "tsmetta";
import { blockStage } from "../src/animation.js";
import { wholeCamera } from "../src/graph-frames.js";
import { frame } from "../src/reduce-model.js";
import type { Frame } from "../src/frames.js";

test("blocks frame the whole run as the graph does when both lanes need the same room", () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 2, maxLength: 12 }), sizes => {
    const frames = sizes.map(size => frame([new Sym("x".repeat(size))], "reduce", "one call", { slots: ["h0"] }));
    frames.push(frame([], "answer", "empty"));
    const block = blockStage(frames);
    const size = [block.staged.stage[2], block.staged.stage[3]] as const;
    // Feed the graph adapter the same drawn region, including the block border.
    // It has no nodes because the region already encloses this generated form.
    const graph = block.records.map(record => ({ nodes: [], edges: [],
      regions: record.regions.map(region => ({ ...region, x: region.x - 1, y: region.y - 1,
        width: region.width + 2, height: region.height + 2 })),
      viewport: { scale: 1, panX: 0, panY: 0 } } as unknown as Frame));
    const whole = wholeCamera(graph, size, 0);
    assert.ok(Math.abs(size[0] / block.whole.width - whole.scale) < 1e-10);
  }), { seed: 290929, numRuns: 100 });
});

test("an empty terminal turn does not enlarge the whole block room", () => {
  const content = frame([new Sym("x")], "reduce", "one form", { slots: ["h0"] });
  assert.deepEqual(blockStage([content, frame([], "answer", "empty")]).whole, blockStage([content]).whole);
});
