/**
 * Purpose: hold a node where a reader put it, and let the nodes around it
 *   follow.
 * Assumes: a drawn frame's edge endpoints sit exactly on the nodes they join,
 *   which is how they are built.
 * Guarantees: a nudge moves a node, the text and outline that belong to it, and
 *   only the edge ends that were on it. A frame with no nudges comes back
 *   unchanged, by identity, so nothing pays for a program nobody has moved.
 * Fails when: never. A nudge for a key the frame does not draw is ignored,
 *   which is what happens on the frames of a run where that node is not there.
 * Decides: a nudge is kept against the node's KEY and applied to every frame
 *   that draws it, rather than to one drawing. Moving a node is a reader saying
 *   where that thing belongs, and it would be a strange answer if the run put
 *   it back on the next frame.
 */

import type { DrawnEdge, DrawnFrame, Frame } from "../frames.js";

/** How far a node has been moved from where the layout put it. */
export interface Nudge {
  readonly dx: number;
  readonly dy: number;
}

/** How close an edge end has to be to a node to be counted as on it. */
const ON_IT = 0.5;

/** The same frame with every nudge applied. */
export function nudged(
  frame: DrawnFrame,
  nudges: ReadonlyMap<string, Nudge>,
): DrawnFrame {
  if (nudges.size === 0) return frame;
  const moved: { x: number; y: number; dx: number; dy: number }[] = [];
  const nodes = frame.nodes.map((node) => {
    const nudge = nudges.get(node.key);
    if (nudge === undefined) return node;
    moved.push({ x: node.x, y: node.y, dx: nudge.dx, dy: nudge.dy });
    return { ...node, x: node.x + nudge.dx, y: node.y + nudge.dy };
  });
  if (moved.length === 0) return frame;
  const shift = (x: number, y: number): [number, number] => {
    for (const one of moved) {
      if (Math.abs(x - one.x) <= ON_IT && Math.abs(y - one.y) <= ON_IT) {
        return [x + one.dx, y + one.dy];
      }
    }
    return [x, y];
  };
  const edges: DrawnEdge[] = frame.edges.map((edge) => {
    const [x1, y1] = shift(edge.x1, edge.y1);
    const [x2, y2] = shift(edge.x2, edge.y2);
    if (x1 === edge.x1 && y1 === edge.y1 && x2 === edge.x2 && y2 === edge.y2) return edge;
    return { ...edge, x1, y1, x2, y2 };
  });
  return { ...frame, nodes, edges };
}

/**
 * The nodes an edge joins to this one.
 *
 * Read off the SETTLED frame rather than the drawing, because an edge in a
 * drawing is two points and a settled frame's edge says which two nodes it is.
 */
export function neighbours(frame: Frame, key: string): string[] {
  const found: string[] = [];
  for (const edge of frame.edges) {
    if (edge.a === key) found.push(edge.b);
    else if (edge.b === key) found.push(edge.a);
  }
  return found;
}
