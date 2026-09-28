/**
 * Purpose: preserve stored-cell identity when atom text contains key separators,
 *   through graph construction, staging and the workspace's two drawing lanes.
 * Owns resources: each runtime regression owns an engine, disposed in finally
 *   [source 2026-09-29T08:04:09+10:00: test/cell-identity.test.ts].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { exprOf, G, sym } from "tsmetta";
import { slotOf } from "../src/cells.js";
import { structuralPath } from "../src/blocks.js";
import { open, text } from "../src/engine.js";
import { traceFrame } from "../src/graph.js";
import { frame } from "../src/reduce-model.js";
import { cellsOf, regionOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf, stage } from "../src/stage.js";
import { blocksOf, restoreRun } from "../src/workspace/run.js";
import { engineService } from "../src/workspace/service.js";

test("atom punctuation never becomes a cell boundary or a call's branch mark", () => {
  const punctuation = fc.array(fc.constantFrom(".", "~m0", "#", ">", ",", "[", "]", "%", ":", "\"", "\\", "α"), { maxLength: 14 });
  fc.assert(fc.property(punctuation, pieces => {
    const atom = exprOf([sym("fact"), G(`a.b~m0#>[,]%:${pieces.join("")}`)]);
    const cell = `s1:${text(atom)}`;
    const semantic = frame([atom, sym("next")], "query", "identity", {
      slots: [cell, "h0"], focus: [1, 1], spaces: [[cell, "&data"], ["h0", "&self"]],
    });
    const drawn = traceFrame(semantic.frontier, { slots: semantic.slots, answer: false, active: true, focus: semantic.focus });
    const stored = drawn.nodes.filter(node => node.cell === cell);
    assert.deepEqual(stored.map(node => node.at), [[], [1]]);
    assert.ok(stored.every(node => node.slot === cell && cellOf(node) === cell));
    assert.equal(slotOf(cell), cell);
    assert.equal(regionOf(cell, new Map(semantic.spaces), new Set()), "space:&data");
    const placed = stage([drawn], [semantic], {});
    assert.equal(placed.holders[0]!.get(cell), "space:&data");
    // Node identity is free to change after a rewrite; containment is not.
    const rekeyed = { ...stored[1]!, key: "unrelated.key~m2#>[,]" };
    assert.equal(cellOf(rekeyed), cell);
  }), { seed: 2829, numRuns: 100 });
  assert.equal(slotOf("h12~m0"), "h12");
  assert.equal(slotOf("v:&state~m0.1"), "v:&state~m0.1");
});

test("a semantic node without structured ownership is refused instead of parsing its key", () => {
  const node = traceFrame(sym("x"), { answer: false, active: true }).nodes[0]!;
  const { cell, slot, ...unnamed } = node;
  assert.throws(() => cellOf(unnamed), /has no cell or slot/);
  assert.equal(cellOf({ ...unnamed, slot }), cell);
});

for (const [name, source] of [
  ["float in a stored fact", "(pi 3.14)\n!(match &self (pi $x) $x)\n"],
  ["periods in an @doc string", '(@doc once (@desc "The first answer of an expression, and no more. Derived here as ..."))\n!(match &self (@doc once $doc) $doc)\n'],
  ["imported lib_derived @doc strings", "!(import! &self (library lib_derived))\n"],
] as const) {
  test(`the page lays out ${name} in both lanes`, async () => {
    const engine = await open();
    try {
      const result = await engineService(engine).reduce(source);
      const run = restoreRun(result.layout);
      const blocks = blocksOf(run, settings);
      let dotted = 0;
      run.frames.forEach((drawing, index) => {
        const cells = new Set(cellsOf(run.semantic[index]!));
        for (const node of drawing.nodes) {
          assert.ok(cells.has(cellOf(node)), `${name}: ${node.key}`);
          if (cellOf(node).includes(".")) dotted += 1;
        }
        for (const primitive of blocks.primitives[index]!) {
          const path = structuralPath(primitive.key);
          if (path !== null) assert.ok(cells.has(path[0]!), `${name}: ${primitive.key}`);
        }
      });
      assert.ok(dotted > 0, "the dotted atom was drawn");
    } finally { engine.dispose(); }
  });
}
