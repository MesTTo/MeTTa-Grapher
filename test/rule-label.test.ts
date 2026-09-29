/**
 * Purpose: preserve firing counts while both lanes and their exports name
 *   rewrite rules with rho and superscript decimal counts.
 * Owns resources: settledSource owns and disposes each program's native engine.
 *   [source 2026-09-29T18:12:36+10:00: test/programs.ts settledSource finally].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { firings } from "../src/regions.js";
import { ruleLabel } from "../src/rule-label.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { keyGroups } from "../src/legend.js";
import { stepDrawing } from "../src/workspace/model.js";
import { blockAt, blocksOf, drawingOf, exportDrawing, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

test("rho counts all decimal digits and leaves a single firing unnumbered", () => {
  assert.equal(ruleLabel(), "ρ");
  assert.equal(ruleLabel(3), "ρ³");
  fc.assert(fc.property(fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }), (count) => {
    const label = ruleLabel(count);
    assert.equal(label[0], "ρ");
    assert.equal(Number(label.slice(1).normalize("NFKC")), count);
    assert.match(label, /^ρ[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u);
  }), { numRuns: 1000, seed: 290929 });
});

for (const [name, source, expected] of [
  ["one firing", "(= (twice $x) (+ $x $x))\n!(twice 21)", ["ρ"]],
  ["repeated firings", "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)", ["ρ¹", "ρ²", "ρ³", "ρ⁴"]],
] as const) {
  test(`${name}: both lanes and exported drawings keep firings()'s count`, async () => {
    const settings = DEFAULT_GRAPHER_SETTINGS;
    const run = runOf(await settledSource(source), settings);
    for (const regions of [run.frames.map((frame) => frame.regions ?? []), blocksOf(run, settings).regions]) {
      const counts = firings(regions);
      const labels = new Set<string>();
      regions.forEach((turn, index) => {
        for (const region of turn) if (region.style === "rule") {
          assert.equal(region.label, ruleLabel(counts[index]!.get(region.key)));
          labels.add(region.label!);
        }
      });
      assert.deepEqual([...labels], expected);
    }
    const found = new Set<string>();
    for (let step = 0; step < run.semantic.length; step++) {
      const drawing = stepDrawing(run, step);
      for (const svg of [drawingOf(run, drawing, settings, "rho"), blockAt(run, drawing, settings),
        exportDrawing(run, drawing, "side-by-side", settings)]) {
        assert.doesNotMatch(svg, />rule(?: \d+)?<\/text>/);
        for (const match of svg.matchAll(/>(ρ[⁰¹²³⁴⁵⁶⁷⁸⁹]*)<\/text>/gu)) found.add(match[1]!);
      }
    }
    assert.deepEqual([...found], expected);
  });
}

test("the key explains rho and its firing count", () => {
  const entry = keyGroups().flatMap((group) => group.entries).find((entry) => entry.meaning.startsWith("ρ:"));
  assert.ok(entry);
  assert.match(entry.meaning, /rewrite rule.*superscript.*repeated firings/);
  assert.match(entry.draw(0, 16), />ρ<\/text>/);
});
