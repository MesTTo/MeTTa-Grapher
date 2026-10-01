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

// A gap written in the middle of a pattern takes a run of siblings, and a
// sibling written after it binds the element after the run. Paired by raw
// path instead, the hole after the gap carried on as the element at its own
// written index, a letter of the run, and the run's letters landed on it: the
// tour's palindrome read \`( l v l )\` at drawing 902 where it binds l e v e l.
test("a gap in the middle of a pattern hands its last hole to the element after the run, for runs of any length", async () => {
  const program = fc.oneof(
    fc.tuple(fc.integer({ min: 1, max: 12 }), fc.array(fc.integer({ min: 1, max: 12 }), { maxLength: 4 }), fc.integer({ min: 1, max: 12 }))
      .map(([head, run, tail]) => ({
        last: "l".repeat(tail),
        source: `(= (mid ($a (:seg $v) $b)) (pair $a $v $b))
          !(mid (${["f".repeat(head), ...run.map((size, index) => `${"r".repeat(size)}${index}`), "l".repeat(tail)].join(" ")}))`,
      })),
    fc.array(fc.integer({ min: 1, max: 6 }), { minLength: 1, maxLength: 3 }).chain((half) => fc.boolean().map((odd) => {
      const names = half.map((size, index) => `${"p".repeat(size)}${index}`);
      const word = [...names, ...(odd ? ["m"] : []), ...[...names].reverse()];
      return {
        last: word.at(-1)!,
        source: `(= (pal ()) done)\n(= (pal ($x)) done)\n(= (pal ($x (:seg $middle) $x)) (pal $middle))\n!(pal (${word.join(" ")}))`,
      };
    })),
  );
  await fc.assert(fc.asyncProperty(program, async ({ source, last }) => {
    const reduced = runOf(await settledSource(source), DEFAULT_GRAPHER_SETTINGS);
    // The gap the step binds, which the bind consumes; a stored copy of the
    // rule keeps its own.
    const bound = (at: number) => reduced.frames[at - 1]!.nodes.find((node) => node.text === ":seg" &&
      !reduced.frames[at]!.nodes.some((one) => one.key === node.key));
    const index = reduced.frames.findIndex((_frame, at) => at > 0 && reduced.semantic[at]!.kind === "bind" && bound(at) !== undefined);
    assert.ok(index > 0, `${source}: the gap's rule binds`);
    const before = reduced.frames[index - 1]!, after = reduced.frames[index]!;
    const gap = bound(index)!;
    const list = gap.at!.slice(0, -1);
    const children = before.nodes.filter((node) => node.cell === gap.cell && node.at!.length === list.length + 1 &&
      node.at!.slice(0, -1).join() === list.join());
    const lastHole = children.reduce((one, other) => other.at!.at(-1)! > one.at!.at(-1)! ? other : one);
    const carried = after.nodes.find((node) => node.key === lastHole.key);
    assert.equal(carried?.text, last, `${source}: the hole after the gap, ${lastHole.key}, carries on as ${carried?.text}`);
  }), { seed: 20261001, numRuns: 20 });
});
