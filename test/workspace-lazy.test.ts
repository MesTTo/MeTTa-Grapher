/** Purpose: verify demand-driven geometry and immutable translated outlines.
 * [tested: node --test build/test/workspace-lazy.test.js; commit=43fa2a8b8e1c473a765edcd3d30863f2da93925f]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { lazyMap } from "../src/workspace/lazy.js";
import { framePreparer, prepareFrame, preparePositionedFrame } from "../src/frames.js";
import { traceFrame } from "../src/graph.js";
import { open } from "../src/engine.js";

test("outline reuse preserves preparation and Array.map callback behavior", async () => {
  const engine = await open();
  try {
    const frame = traceFrame([engine.parse("(+ 2 2)")], { active: false, answer: false });
    const prepare = framePreparer();
    const first = prepare(frame);
    const moved = { ...frame, nodes: frame.nodes.map((node) => ({ ...node, x: node.x + 31, y: node.y - 17 })) };
    assert.deepEqual([frame, moved].map(prepareFrame), [first, prepare(moved)]);
    const translated = preparePositionedFrame(moved, first);
    assert.deepEqual(translated, prepareFrame(moved));
    translated.slots.forEach((slot, index) => assert.equal(slot.points, first.slots[index]!.points));
  } finally { engine.dispose(); }
});

test("lazy frames match eager mapping for arbitrary access order and evaluate once", () => {
  fc.assert(fc.property(fc.array(fc.integer()), fc.array(fc.nat()), (values, order) => {
    const calls = new Map<number, number>();
    const actual = lazyMap(values, (value, index) => {
      calls.set(index, (calls.get(index) ?? 0) + 1);
      return value + index;
    });
    assert.equal(calls.size, 0);
    const expected = values.map((value, index) => value + index);
    if (values.length > 0) for (const next of order) assert.equal(actual[next % values.length], expected[next % values.length]);
    assert.deepEqual([...actual], expected);
    assert.deepEqual(actual.map((x) => x), expected);
    assert.ok([...calls.values()].every((count) => count === 1));
  }), { numRuns: 100, seed: 821 });
});

test("a failed frame computation remains retryable", () => {
  let attempts = 0;
  const values = lazyMap([1], () => { if (++attempts === 1) throw new Error("failure"); return 3; });
  assert.throws(() => values[0], /failure/);
  assert.equal(values[0], 3);
  assert.equal(values[0], 3);
  assert.equal(attempts, 2);
});
