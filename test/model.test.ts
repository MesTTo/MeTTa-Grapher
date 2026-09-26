/**
 * Purpose: hold the graph model's refusals to naming what they refuse.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { Graph } from "../src/model.js";

test("a node placed or moved off the finite plane is refused by the axis and value", () => {
  // A value is spelled as MeTTa writes it, as every refusal here spells one.
  const graph = new Graph();
  assert.throws(() => graph.add("a", { x: Number.NaN }), /^TypeError: node x must be a finite number, got NaN$/);
  assert.throws(() => graph.add("a", { y: Number.POSITIVE_INFINITY }), /^TypeError: node y must be a finite number, got inf$/);
  const node = graph.add("a", { x: 1, y: 2 });
  assert.throws(() => graph.move(node.id, 3, Number.NEGATIVE_INFINITY), /^TypeError: node y must be a finite number, got -inf$/);
  assert.deepEqual([node.x, node.y], [1, 2]);
});
