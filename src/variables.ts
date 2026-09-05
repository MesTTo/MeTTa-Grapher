/**
 * Purpose: chain the repeated occurrences of one variable within one head, so a
 *   drawing can show that they are the same variable.
 * Assumes: a variable node is a symbol whose name begins with `$`, and a node's
 *   head is the parentless node above it.
 * Guarantees: occurrences are chained in the order they are DRAWN, left to right
 *   and then top to bottom, so the net a reader follows runs the way the eye
 *   does; a variable occurring once is not linked to anything.
 * Decides: occurrences are grouped by head as well as by name, because two heads
 *   that both write `$x` are writing two different variables.
 * [source: pettagrapher/variables.py, the Python this was ported from;
 *   commit=65a9fc32472b90a44867369a7cb0d0f704604f61]
 * [tested: build/test/viewport.test.js; commit=65a9fc32472b90a44867369a7cb0d0f704604f61]
 */

import type { Graph, GraphNode } from "./model.js";

/** Every repeated variable occurrence chained to the next one across. */
export function variableLinks(graph: Graph): (readonly [string, string])[] {
  const groups = new Map<string, string[]>();
  for (const node of graph.nodes.values()) {
    if (node.kind !== "symbol" || !node.name.startsWith("$")) continue;
    const heads = graph.findHeads(node.id);
    const head = heads[0];
    if (head === undefined) continue;
    // The head's identity and the variable's name TOGETHER, so two heads that
    // both write `$x` stay two variables. Written as JSON because that is
    // injective for any pair of strings, where joining on a separator is only
    // injective while no id can hold the separator.
    const key = JSON.stringify([head.id, node.name]);
    const held = groups.get(key);
    if (held === undefined) groups.set(key, [node.id]);
    else held.push(node.id);
  }
  const links: (readonly [string, string])[] = [];
  for (const identities of groups.values()) {
    if (identities.length < 2) continue;
    const nodes = identities
      .map((identity) => graph.nodes.get(identity) as GraphNode)
      .sort((left, right) => left.x - right.x || left.y - right.y);
    for (let at = 1; at < nodes.length; at += 1) {
      links.push([(nodes[at - 1] as GraphNode).id, (nodes[at] as GraphNode).id]);
    }
  }
  return links;
}
