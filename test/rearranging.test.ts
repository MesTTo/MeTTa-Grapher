/**
 * Purpose: hold the graph lane to drawing a rewrite that rearranges its form as
 *   the rewrite does it, on the catalog's let* example: a `let*` turning into
 *   the `let` around a smaller `let*`, and a `let` handing its body back.
 * Assumes: the example expands its `let*` one binding at a time and hands each
 *   `let`'s body back, in steps labelled as `src/reduce-walk.ts` labels them
 *   [source 2026-09-27T17:21:10+10:00: src/reduce-walk.ts `letStarExpansion`
 *   and `rewriteStates`, "expand one binding into a let" and "hand the body
 *   what the pattern bound"].
 * Owns resources: one engine, disposed after the suite [source
 *   2026-09-27T17:29:20+10:00: test/rearranging.test.ts `before` and `after`].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import type { Placement } from "../src/frames.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { OPENING } from "../src/workspace/examples.js";
import { stepDrawing, type Run } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { frameAt, runOf } from "../src/workspace/run.js";

let engine: MeTTa;
let semantic: readonly ReductionFrame[];
let run: Run;

before(async () => {
  engine = await open();
  const source = (OPENING.find(([title]) => title.startsWith("Sequential and pattern")) as readonly [string, string])[1];
  semantic = reduceWorkspace(engine, source, () => {});
  run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
});

after(() => {
  engine.dispose();
});

/** The first step with this label, and the drawings strictly inside it. */
function step(label: string): { readonly index: number; readonly drawings: readonly number[] } {
  const index = semantic.findIndex((frame) => frame.label === label);
  assert.ok(index > 0, `no step is labelled ${label}`);
  const from = stepDrawing(run, index - 1);
  const to = stepDrawing(run, index);
  return { index, drawings: Array.from({ length: to - from - 1 }, (_, at) => from + 1 + at) };
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

describe("a rewrite that rearranges its form", () => {
  test("the let* a step expands is the let it becomes, drawn whole in place while its name changes", () => {
    const { index, drawings } = step("expand one binding into a let");
    const root = (run.frames[index - 1]!.nodes).find((node) => node.cell === "h0" && node.at?.length === 0);
    assert.ok(root !== undefined, "the let* has no root node");
    const key = root.key;
    const becomes = run.frames[index]!.nodes.find((node) => node.key === key);
    assert.ok(becomes !== undefined && becomes.at?.length === 0, `the let* went to ${JSON.stringify(becomes?.at)}, not the root`);
    assert.equal(becomes.text, "let");
    for (const drawing of drawings) {
      const node: Placement | undefined = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS).nodes.find((one) => one.key === key);
      assert.ok(node !== undefined && node.opacity > 0.99, `drawing ${drawing}: the form is drawn at ${node?.opacity ?? "nothing"}`);
    }
  });

  test("a node a step gives a new parent keeps one line into it", () => {
    const { drawings } = step("expand one binding into a let");
    for (const drawing of drawings) {
      const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      for (const node of frame.nodes) {
        const lines = frame.edges.filter((edge) => edge.into === node.key);
        assert.ok(lines.length <= 1, `drawing ${drawing}: ${lines.length} lines into ${node.key}`);
      }
    }
  });

  test("the glow of the form a step rewrites is drawn where its nodes are, and only while they are drawn", () => {
    const drawings = [
      ...step("expand one binding into a let").drawings,
      ...step("hand the body what the pattern bound").drawings,
    ];
    let seen = 0;
    for (const drawing of drawings) {
      const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      for (const shape of frame.redex?.shapes ?? []) {
        seen += 1;
        assert.ok(frame.nodes.some((node) => near(node.x, shape.x) && near(node.y, shape.y)),
          `drawing ${drawing}: a silhouette at (${shape.x}, ${shape.y}) has no node there`);
      }
    }
    assert.ok(seen > 0, "neither step drew a glow");
  });

  test("a box keeps its extent while what leaves it goes", () => {
    // Removals, then bounds: the `let`, its pattern and its value leave the
    // box they stood in before the box refits to the body handed back.
    const { index, drawings } = step("hand the body what the pattern bound");
    const leaving = run.frames[index - 1]!.nodes
      .filter((node) => !run.frames[index]!.nodes.some((one) => one.key === node.key))
      .map((node) => node.key);
    assert.ok(leaving.length > 0, "nothing leaves the hand-over");
    const opening = frameAt(run, stepDrawing(run, index - 1), DEFAULT_GRAPHER_SETTINGS).regions;
    let held = 0;
    for (const drawing of drawings) {
      const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
      if (!frame.nodes.some((node) => leaving.includes(node.key))) continue;
      held += 1;
      for (const region of frame.regions) {
        const was = opening.find((one) => one.key === region.key);
        if (was === undefined) continue;
        assert.ok(near(region.x, was.x) && near(region.width, was.width),
          `drawing ${drawing}: ${region.key} moved from ${was.x}+${was.width} to ${region.x}+${region.width} while its nodes left`);
      }
    }
    assert.ok(held > 0, "no drawing shows a node leaving");
  });
});
