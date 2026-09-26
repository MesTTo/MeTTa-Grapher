/**
 * Purpose: give graph nodes the tidy-tree geometry, from fixed-width text
 *   measurement.
 * Assumes: text is drawn in a monospace face at `CHAR_W` units per UTF-16 unit.
 * Guarantees: a node reserves its OWN width, so a node wider than the subtree
 *   under it never hangs over what sits beside it; no walk recurses, so a term
 *   is as deep as the program makes it. `textUnits` is the one way this package
 *   counts text, so a node, a block and a value travelling between them reserve
 *   the same room for the same text.
 * Decides: `MAX_TEXT`, the widest a single label is drawn.
 */

import { displayGlyph } from "./color.js";
import type { Graph, GraphNode, ScaleOf } from "./model.js";

/** How tall one node is. */
export const NODE_H = 22;
/** How wide one UTF-16 unit of label is. */
export const CHAR_W = 7;
/** Label padding, both sides together. */
export const PAD_X = 12;
/** The narrowest a node is drawn. */
export const MIN_W = 24;

/**
 * The widest a single node is drawn, in UTF-16 units.
 *
 * A node holding a long string is not read as text at that width, it is read
 * as a horizontal line, and it sets the scale for everything else: PeTTa's
 * examples hold an atom of 1,319 UTF-16 units, which is a node 9,245 units wide
 * against an 800-unit stage, so a whole program is drawn at a tenth of its size
 * to fit one label nobody can read anyway. 48 units is 348, under half the
 * stage, and 99% of the corpus's atoms are 23 units or fewer, so it shortens
 * 73 of 27,302 of them [measured 2026-09-26T23:08:49+10:00: p50 3, p90 10,
 * p99 23, max 1,319 over the leaf atoms TSMeTTa's reader makes of the PeTTa
 * v0.8.0 examples, nothing run;
 * command=`node ai-tmp/comments-proof/ai-comments-corpus.mjs`].
 */
export const MAX_TEXT = 48;

/** The vertical distance from one level to the next. */
export const ROW = NODE_H + 26;
/** The horizontal gap between two nodes on a level. */
export const GAP = 14;
/** The gap between two whole head trees. */
export const HEAD_GAP = 3 * NODE_H;

/**
 * The exact text drawn inside a node.
 *
 * Shortened in the MIDDLE when it does not fit, so a quoted string keeps both
 * of its quotes and a long name keeps the head that says what it is and the
 * tail that ends it. Nothing is lost: the whole text stays on the node record
 * as `name`, which is what the editor writes back out.
 *
 * This is the one place the drawn text is decided, and `nodeWidth` measures
 * what it returns, so the box always fits the label.
 */
export function displayText(node: GraphNode): string {
  if (node.kind === "list") return "( )";
  if (node.kind === "dot") return "•";
  if (node.name === "") return "?";
  return shorten(displayGlyph(node.name));
}

/**
 * Text measured the way the width formula measures it, in UTF-16 units.
 *
 * Which is what `String.length` counts, and what MeTTaLingo's grapher sizes a
 * node by, so the two draw a node of the same text at the same width. An
 * astral glyph such as `\u{1d518}` counts two.
 * [source 2026-09-26T21:19:52+10:00: https://github.com/MesTTo/MeTTaScript/blob/264b84125941f467b41b8d202703d2279b1dc182/packages/grapher/src/measure.ts#L25-L28]
 */
export function textUnits(text: string): number {
  return text.length;
}

/**
 * The leading characters of `characters` that fit in `budget` UTF-16 units,
 * whole code points only, so a surrogate pair is never cut in half.
 */
export function fitting(characters: Iterable<string>, budget: number): string[] {
  const kept: string[] = [];
  let used = 0;
  for (const character of characters) {
    const cost = textUnits(character);
    if (used + cost > budget) break;
    kept.push(character);
    used += cost;
  }
  return kept;
}

/**
 * Text cut to `limit` units wide, elided in the MIDDLE.
 *
 * Budgeted in UTF-16 units rather than characters, because that is what the
 * width is measured in: counting characters instead would leave 48 astral
 * characters measuring 96 units and drawing a 684-unit node, which is the very
 * thing the limit exists to prevent. Slicing is still by code point, so a
 * surrogate pair is never cut in half.
 *
 * Two thirds head and one third tail: the head says what the atom is and the
 * tail carries its closing delimiter, so a quoted string still reads as one.
 *
 * Shared by the nodes and the answer belt because they are measured by the same
 * formula and have to agree; a belt item is dropped when the belt is full, but
 * the last one cannot be dropped, so without this one long answer draws
 * straight off the end of the belt.
 */
export function shorten(text: string, limit: number = MAX_TEXT): string {
  if (textUnits(text) <= limit) return text;
  const head = Math.floor(((limit - 1) * 2) / 3);
  const budgets = [head, limit - 1 - head] as const;
  const points = [...text];
  const ends = [points, [...points].reverse()].map((characters, side) => fitting(characters, budgets[side] as number));
  const tail = (ends[1] as string[]).slice().reverse().join("");
  return `${(ends[0] as string[]).join("")}…${tail}`;
}

/** One node measured with the fixed-width formula. */
export function nodeWidth(node: GraphNode): number {
  return Math.max(MIN_W, textUnits(displayText(node)) * CHAR_W + PAD_X);
}

/** Where a layout starts, and how a node that is drawn small is measured. */
export interface LayoutOptions {
  originX?: number;
  originY?: number;
  scaleOf?: ScaleOf;
}

/** Place graph heads as packed top-down tidy trees. */
export function layout(graph: Graph, options: LayoutOptions = {}): void {
  const originX = options.originX ?? 0;
  const originY = options.originY ?? 0;
  if (!Number.isFinite(originX) || !Number.isFinite(originY)) {
    throw new TypeError("layout origins must be finite numbers");
  }
  const scaleOf = options.scaleOf ?? (() => 1);
  const visited = new Set<string>();
  const placed: string[] = [];
  let cursor = originX;

  const measure = (node: GraphNode): number => {
    const scale = scaleOf(node);
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new RangeError(`scale for node ${node.id} must be a positive number`);
    }
    return nodeWidth(node) * scale;
  };

  /**
   * One head and everything under it, depth as DATA.
   *
   * A post-order walk: a node's own place is the middle of where its children
   * ended up, so the children are done first and each hands its position back.
   * Carried on an explicit stack rather than the interpreter's, because a term
   * is as deep as a program makes it and `ch12` builds 2,500 nested `S`.
   */
  const place = (headId: string): void => {
    interface Frame {
      id: string;
      depth: number;
      /** Whether this node's children are already on the stack. */
      expanded: boolean;
      /** Where the cursor stood when its children started. */
      opening: number;
      /** How many nodes had been placed before its children started. */
      before: number;
      /** Where its children ended up. */
      positions: number[];
      /** The list this node reports its own place to. */
      report: number[];
    }
    const roots: number[] = [];
    const stack: Frame[] = [
      { id: headId, depth: 0, expanded: false, opening: 0, before: 0, positions: [], report: roots },
    ];
    while (stack.length > 0) {
      const frame = stack[stack.length - 1] as Frame;
      const node = graph.nodes.get(frame.id);
      if (node === undefined) {
        frame.report.push(cursor);
        stack.pop();
        continue;
      }
      if (!frame.expanded) {
        if (visited.has(frame.id)) {
          frame.report.push(node.x);
          stack.pop();
          continue;
        }
        visited.add(frame.id);
        placed.push(frame.id);
        node.y = originY + frame.depth * ROW;
        const children = graph.childrenOf(frame.id);
        if (children.length === 0) {
          const width = measure(node);
          node.x = cursor + width / 2;
          cursor += width + GAP;
          frame.report.push(node.x);
          stack.pop();
          continue;
        }
        frame.expanded = true;
        frame.opening = cursor;
        frame.before = placed.length;
        for (let at = children.length - 1; at >= 0; at -= 1) {
          stack.push({
            id: children[at] as string,
            depth: frame.depth + 1,
            expanded: false,
            opening: 0,
            before: 0,
            positions: [],
            report: frame.positions,
          });
        }
        continue;
      }
      node.x = (Math.min(...frame.positions) + Math.max(...frame.positions)) / 2;
      // A node WIDER than the subtree under it still needs its own room. The
      // centre of a narrow subtree left `descendants-of` hanging over whatever
      // sat beside it, which is the contour a tidy tree is supposed to keep:
      // the subtree is nudged right until the label clears the space already
      // spoken for, and the cursor is advanced past its right edge.
      const width = measure(node);
      const overhang = frame.opening - (node.x - width / 2);
      if (overhang > 0) {
        for (const moved of placed.slice(frame.before)) {
          (graph.nodes.get(moved) as GraphNode).x += overhang;
        }
        node.x += overhang;
        cursor += overhang;
      }
      cursor = Math.max(cursor, node.x + width / 2 + GAP);
      frame.report.push(node.x);
      stack.pop();
    }
  };

  for (const head of graph.heads()) {
    place(head.id);
    cursor += HEAD_GAP;
  }
}
