/**
 * Purpose: give graph nodes the tidy-tree geometry, from fixed-width text
 *   measurement.
 * Assumes: text is drawn in the bundled faces at `NODE_FONT`, whose every glyph
 *   advances `ADVANCE` ems, so a cell is `CHAR_W` units, where a grapheme
 *   cluster takes one cell, a wide East Asian character or an emoji two, and a
 *   mark or a zero-width character none [source 2026-09-27T11:04:16+10:00:
 *   string-width 8.3.0 index.js, the rule it measures a monospace terminal by;
 *   tested 2026-09-28T02:10:00+10:00: test/typefaces.test.ts "every glyph of
 *   every bundled face advances ADVANCE ems"].
 * Guarantees: a node reserves its OWN width, so a node wider than the subtree
 *   under it never hangs over what sits beside it; no walk recurses, so a term
 *   is as deep as the program makes it. `textUnits` is the one way this package
 *   counts text, so a node, a block and a value travelling between them reserve
 *   the same room for the same text, and nothing shortened is cut inside a
 *   grapheme cluster [tested 2026-09-27T11:19:08+10:00: test/pure.test.ts
 *   "shortened text fits its limit in cells, keeps a head and a tail of whole
 *   clusters, and fills its room", 2,000 generated labels, and
 *   test/animation.test.ts "a travelling value is measured in the cells its
 *   block is"].
 *   `displayText` and `drawnText` are the text a node and a whole atom are drawn
 *   as: each name in the notation `displayGlyph` gives it, shortened, and a
 *   node is measured by exactly that text [tested 2026-09-28T02:10:00+10:00:
 *   test/glyphs.test.ts "|-> is drawn as λ in both lanes and measured by the
 *   text it draws"].
 * Decides: `MAX_TEXT`, the widest in cells a single label is drawn [source
 *   2026-09-27T11:25:47+10:00: every label a lane or the belt draws goes
 *   through `shorten` at its default limit, in src/layout.ts `displayText`,
 *   src/blocks.ts, src/tray.ts and src/substitution.ts].
 */

import stringWidth from "string-width";
import { Sym, type Atom } from "tsmetta";
import { displayGlyph } from "./color.js";
import { spelledText } from "./engine.js";
import type { Graph, GraphNode, ScaleOf } from "./model.js";
import { ADVANCE } from "./typefaces.js";

/** How tall one node is. */
export const NODE_H = 22;
/** The size a node's label is drawn at. */
export const NODE_FONT = 12;

/**
 * The rhythm a part its form takes as written is drawn in, in both lanes: a
 * dot `HELD_DOT` long every `HELD_PERIOD`, in the units the drawing is drawn
 * in, along the line into the part in the graph lane (`edgeSvg` in
 * src/frames.ts) and round its room in the block lane (`heldOutlines` in
 * src/blocks.ts). Part way to held, a line's dashes are longer and its gaps
 * shorter, closing to solid at 0, so a line a step changes eases between the
 * two rather than switching. A dot is shorter than the line is wide, 1.6, so
 * it reads as a dot beside the binding routes' dashes (src/substitution.ts, 3
 * on 2.5).
 */
export const HELD_PERIOD = 4.5;
export const HELD_DOT = 1.4;
/**
 * How wide one cell of label is: what a glyph of the bundled faces advances at
 * the size a label is drawn, 7.44. It was 7 while the face was whichever
 * monospace the reader had, about 7.2 wide, so a long label ran up to its box's
 * edge; the parity with MeTTaLingo's grapher that kept it at 7 was dropped by
 * the user on 2026-09-27.
 */
export const CHAR_W = NODE_FONT * ADVANCE;
/** Label padding, both sides together. */
export const PAD_X = 12;
/** The narrowest a node is drawn. */
export const MIN_W = 24;

/**
 * The widest a single node is drawn, in cells.
 *
 * A node holding a long string is not read as text at that width, it is read
 * as a horizontal line, and it sets the scale for everything else: PeTTa's
 * examples hold an atom of 1,319 cells, which is a node 9,245 units wide
 * against an 800-unit stage, so a whole program is drawn at a tenth of its size
 * to fit one label nobody can read anyway. 48 cells is 348 units, under half
 * the stage, and 99% of the corpus's atoms are 23 cells or fewer, so it
 * shortens 73 of 27,302 of them [measured 2026-09-27T11:16:10+10:00: p50 3, p90 10,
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
 * The exact text drawn for a whole atom, a belt's answer or a value on its way
 * into a hole: the engine's own spelling with each symbol in it in the notation
 * a node draws it in, so `(|-> ($x) (* $x 2))` reads `(λ ($x) (× $x 2))`, and
 * shortened as a node's label is. A string, a number or a variable is spelled
 * as it is, so `"and"` stays a string.
 */
export function drawnText(atom: Atom): string {
  return shorten(spelledText(atom, (leaf, spelled) => (leaf instanceof Sym ? displayGlyph(spelled) : spelled)));
}

/**
 * Text measured in the cells a monospace face draws it in: `abc` takes three,
 * `漢字` four, `👍` two, `e` with a combining acute one, and an astral letter
 * such as `\u{1d518}` one, where counting UTF-16 units gave it two and a
 * wide character one. Counting cells replaced counting what `String.length`
 * counts, which MeTTaGrapher did only to draw a node as wide as MeTTaLingo's
 * grapher does, a parity it no longer keeps.
 *
 * An escape sequence is counted as it is drawn, its ESC nothing and the rest
 * as the text it is, where `string-width` would drop the sequence as a
 * terminal does.
 * Time: O(n) in the text's length.
 */
export function textUnits(text: string): number {
  return stringWidth(text, { countAnsiEscapeCodes: true });
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * The text's grapheme clusters, each what a reader sees as one character: `e`
 * and a combining acute are one, and so are the three people and two joiners
 * of `👨‍👩‍👧`. Unicode's extended grapheme clusters [source: UAX #29], which
 * `string-width` measures by too.
 */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

/**
 * The leading clusters of `clusters` that fit in `budget` cells, whole
 * clusters only, so no character is ever cut in two.
 */
export function fitting(clusters: Iterable<string>, budget: number): string[] {
  const kept: string[] = [];
  let used = 0;
  for (const cluster of clusters) {
    const cost = textUnits(cluster);
    if (used + cost > budget) break;
    kept.push(cluster);
    used += cost;
  }
  return kept;
}

/**
 * Text cut to `limit` cells wide, elided in the MIDDLE.
 *
 * Budgeted in cells rather than characters, because that is what the width is
 * measured in: counting characters instead would leave 48 wide characters
 * measuring 96 cells and drawing a 684-unit node, which is the very thing the
 * limit exists to prevent. Slicing is by grapheme cluster, so no character is
 * cut in two.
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
  const clusters = graphemes(text);
  const ends = [clusters, [...clusters].reverse()].map((side, at) => fitting(side, budgets[at] as number));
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
