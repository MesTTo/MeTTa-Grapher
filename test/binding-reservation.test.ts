/**
 * Purpose: keep the written and bound shapes disjoint while a segment binding lands.
 * Owns resources: settledSource disposes each generated program's engine.
 * [source 2026-09-29T05:29:59+10:00: test/programs.ts: settledSource]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { extentOf } from "../src/stage.js";
import { runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

test("binding reservations hold both shapes, including a segment taking no siblings", async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: 1, max: 45 }), fc.integer({ min: 1, max: 45 }),
    fc.array(fc.integer({ min: 1, max: 45 }), { maxLength: 5 }),
    async (first, second, tail) => {
      const names = [first, second, ...tail].map((size, index) => `${"x".repeat(size)}${index}`);
      const source = `(= (pick ($a $b (:seg $tail))) (pair $a $b $tail))
        !(pick (${names[0]} (boxed ${names[1]}) ${names.slice(2).join(" ")}))`;
      const run = runOf(await settledSource(source), DEFAULT_GRAPHER_SETTINGS);
      let bindings = 0;
      for (const [index, frame] of run.frames.entries()) {
        if (run.semantic[index]!.kind !== "substitute") continue;
        bindings++;
        for (let a = 0; a < frame.nodes.length; a++) for (let b = a + 1; b < frame.nodes.length; b++) {
          const left = frame.nodes[a]!, right = frame.nodes[b]!;
          if (left.cell !== right.cell) continue;
          const [lx, rx, ly, ry] = extentOf(left), [l2, r2, t2, b2] = extentOf(right);
          assert.ok(rx <= l2 + 1e-6 || r2 <= lx + 1e-6 || ry <= t2 + 1e-6 || b2 <= ly + 1e-6,
            `${source}: frame ${index} overlaps ${left.text} and ${right.text}`);
        }
      }
      assert.ok(bindings > 0, "the generated rule binds its arguments");
    }), { seed: 290929, numRuns: 30, examples: [[12, 3, []]] });
});
