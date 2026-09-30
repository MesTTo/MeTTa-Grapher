/**
 * Purpose: hold the graph lane to drawing a rewrite that rearranges its form as
 *   the rewrite does it, on the catalog's let* example: a `let*` replaced by the
 *   body of its defining rule, the `let` around a smaller `let*`, and a `let`
 *   handing its body back.
 * Assumes: the example's `let*` fires its defining rule and each `let` hands
 *   its body back, recorded by `ruleReplacements` and `ReductionFrame.redexes`
 *   [source 2026-09-29T18:21:24+10:00: src/regions.ts ruleReplacements and
 *   src/reduce-model.ts ReductionFrame.redexes].
 * Owns resources: one engine, disposed after the suite [source
 *   2026-09-27T17:29:20+10:00: test/rearranging.test.ts `before` and `after`].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Expression, type MeTTa } from "tsmetta";
import { open, text } from "../src/engine.js";
import { holderOf } from "../src/frames.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { cellsOf, ruleReplacements } from "../src/regions.js";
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

/** The first recorded transition satisfying the predicate, and its interior drawings. */
function step(select: (before: ReductionFrame, after: ReductionFrame) => boolean): { readonly index: number; readonly drawings: readonly number[] } {
  const index = semantic.findIndex((frame, at) => at > 0 && select(semantic[at - 1]!, frame));
  assert.ok(index > 0, `no recorded ${select.name} step`);
  const from = stepDrawing(run, index - 1);
  const to = stepDrawing(run, index);
  return { index, drawings: Array.from({ length: to - from - 1 }, (_, at) => from + 1 + at) };
}

// Native recording changed its descriptive label from "rule" to "equation".
// The geometry contract depends on the recorded operation, not that prose.
// [source 2026-09-29T18:21:24+10:00: src/record-analysis.ts:568]
const ruleBody = (before: ReductionFrame, after: ReductionFrame): boolean => ruleReplacements(before, after).length > 0;
const boundBody = (before: ReductionFrame, after: ReductionFrame): boolean =>
  before.kind === "bind" && after.kind === "reduce" && after.redexes.some(([, , promoted]) => promoted !== null);

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

describe("a rewrite that rearranges its form", () => {
  test("the let* is replaced by the body of the rule drawn beside it, the let around a smaller let*", () => {
    const { index } = step(ruleBody);
    const before = semantic[index - 1] as ReductionFrame;
    const replaced = ruleReplacements(before, semantic[index] as ReductionFrame);
    assert.equal(replaced.length, 1, JSON.stringify(replaced));
    const [[instance, call, path]] = replaced as [[string, string, readonly number[]]];
    const rule = before.frontier[cellsOf(before).indexOf(instance)];
    assert.ok(rule !== undefined && text(rule).startsWith("(= (let* "), `the rule beside the call is ${rule === undefined ? "missing" : text(rule)}`);
    assert.deepEqual(path, [], "the rule replaces the whole let*");
    const body = (rule as Expression).items[2];
    const became = (semantic[index] as ReductionFrame).frontier[cellsOf(semantic[index] as ReductionFrame).indexOf(call)];
    assert.ok(body instanceof Expression && became !== undefined, "the call has no term after the step");
    assert.equal(text(became), text(body), "the call became something other than the rule's body");
    assert.equal(text(body.items[0]!), "let");
  });

  test("a node a step gives a new parent keeps one line into it", () => {
    const { drawings } = step(ruleBody);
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
      ...step(ruleBody).drawings,
      ...step(boundBody).drawings,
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

  test("a box waits for ordinary removals and follows a recorded value promotion", () => {
    for (const select of [ruleBody, boundBody]) {
      const { index, drawings } = step(select);
      const before = run.frames[index - 1]!, after = run.frames[index]!;
      const leaving = before.nodes.filter(node => !after.nodes.some(one => one.key === node.key)).map(node => node.key);
      assert.ok(leaving.length > 0, "nothing leaves the hand-over");
      const opening = frameAt(run, stepDrawing(run, index - 1), DEFAULT_GRAPHER_SETTINGS).regions;
      let held = 0, moved = false;
      for (const drawing of drawings) {
        const frame = frameAt(run, drawing, DEFAULT_GRAPHER_SETTINGS);
        if (!frame.nodes.some(node => leaving.includes(node.key))) continue;
        held++;
        for (const region of frame.regions) {
          const was = opening.find(one => one.key === region.key);
          if (was === undefined) continue;
          const stationary = near(region.x, was.x) && near(region.width, was.width);
          if (!after.promotions?.length) assert.ok(stationary,
            `drawing ${drawing}: ${region.key} moved while ordinary removals left`);
          else moved ||= !stationary;
        }
        // The user's recorded-promotion rule moves the value and redex at
        // once. Its boxes follow that motion while containing whole nodes.
        for (const node of frame.nodes.filter(node => node.opacity === 1)) {
          const inAfter = after.nodes.find(one => one.key === node.key), inBefore = before.nodes.find(one => one.key === node.key);
          let owner = (inAfter && holderOf(after.containment, inAfter)) ?? (inBefore && holderOf(before.containment, inBefore));
          while (owner !== undefined) {
            const region = frame.regions.find(one => one.key === owner);
            assert.ok(region, `drawing ${drawing}: no box ${owner}`);
            assert.ok(node.points.every(([x, y]) => node.x + x >= region.x - 1e-6 && node.y + y >= region.y - 1e-6 &&
              node.x + x <= region.x + region.width + 1e-6 && node.y + y <= region.y + region.height + 1e-6),
            `drawing ${drawing}: whole node ${node.key} escapes ${owner}`);
            owner = after.containment?.parents[owner] ?? before.containment?.parents[owner];
          }
        }
      }
      assert.ok(held > 0, "no drawing shows a node leaving");
      if (after.promotions?.length) assert.ok(moved, "promotion geometry did not move its box");
    }
  });
});
