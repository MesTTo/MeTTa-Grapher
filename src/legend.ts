/**
 * Purpose: draw the key to the graph view, what each outline and each kind of
 *   line means, with the drawing's own outlines, colours and writers.
 * Guarantees: every role `ROLE_STYLES` names has a row, its node drawn by
 *   `nodeSvg` with the role's own outline, style and face, and both kinds of
 *   line are drawn by `edgeSvg`, so the key shows exactly what a drawing
 *   shows; its captions are in the plain face; the answer is the same string
 *   on every call [tested 2026-09-28T02:10:00+10:00: test/legend.test.ts].
 */

import { CANVAS_BG, PALETTE, PLAIN_FACE, ROLE_STYLES, type NodeRole } from "./color.js";
import { edgeSvg, nodeSvg, type Placement } from "./frames.js";
import { CHAR_W, MIN_W, PAD_X, textUnits } from "./layout.js";
import { SHAPE_POINTS, sampleShape } from "./shapes.js";
import { escapeText } from "./svg.js";
import { faceAttributes } from "./typefaces.js";

/**
 * What each role is, once: the column it is listed in, a label it is drawn
 * with, and what it means. Typed over every role, so a role with no row does
 * not compile.
 */
const MEANING: Readonly<Record<NodeRole, readonly [column: 0 | 1, label: string, meaning: string]>> = {
  operator: [0, "car-atom", "an operation the engine computes"],
  control: [0, "if", "a form that decides what is evaluated"],
  binder: [0, "let", "binds a pattern, then hands over its body"],
  parallel: [0, "hyperpose", "runs alternatives side by side"],
  join: [0, "collapse", "gathers alternatives into a list"],
  async: [0, "spawn", "starts work that answers later"],
  function: [0, "fact", "a name the program writes equations for"],
  symbol: [1, "pair", "a name nothing rewrites"],
  paren: [1, "( )", "a list whose first item is not a head"],
  number: [1, "42", "a number"],
  string: [1, '"hi"', "a string"],
  boolean: [1, "True", "a truth value"],
  variable: [1, "$x", "a hole a binding fills"],
  spaceref: [1, "&self", "a space, where atoms are stored"],
  at: [1, "@doc", "a name beginning with @"],
};

/** The two kinds of line, as `edgeSvg` draws them with no hold and full hold. */
const LINES: readonly (readonly [held: number, meaning: string])[] = [
  [0, "an argument evaluated before its form acts"],
  [1, "an argument its form takes as written"],
];

const COLUMN = 440;
const ROW = 32;
const TOP = 34;
const LEFT = 16;
const TEXT = "#c9d1d9";
const HEADING = "#8b949e";

/** One role's node, placed with its left edge at `left`. */
function sample(role: NodeRole, label: string, left: number, y: number): Placement {
  const width = Math.max(MIN_W, textUnits(label) * CHAR_W + PAD_X);
  const style = ROLE_STYLES[role];
  const hollow = role === "variable";
  return {
    key: role,
    x: left + width / 2,
    y,
    opacity: 1,
    points: sampleShape(role, width, SHAPE_POINTS),
    scale: 1,
    fill: PALETTE[role].fill,
    fillOpacity: hollow ? 0 : 1,
    border: style.border,
    borderOpacity: style.borderOpacity,
    role,
    texts: [{ text: label, color: PALETTE[role].text, opacity: 1 }],
    active: false,
    control: false,
    label: "",
    labelOpacity: 0,
  };
}

/** A caption beside a sample, or a column's heading. */
function caption(text: string, x: number, y: number, color: string): string {
  return `<text x="${x}" y="${y}" font-size="12" fill="${color}" ${faceAttributes(PLAIN_FACE)} dominant-baseline="central">${escapeText(text)}</text>`;
}

/**
 * The key, as one SVG document.
 * Time: O(R) in the roles, a node each, and two lines.
 */
export function legendSvg(): string {
  const counts = [0, 0];
  const parts: string[] = [
    caption("What a head does", LEFT, TOP / 2, HEADING),
    caption("What an atom is", LEFT + COLUMN, TOP / 2, HEADING),
  ];
  for (const [role, [column, label, meaning]] of Object.entries(MEANING) as [NodeRole, (typeof MEANING)[NodeRole]][]) {
    const count = counts[column]!;
    counts[column] = count + 1;
    const y = TOP + ROW * count + ROW / 2;
    const left = LEFT + COLUMN * column;
    parts.push(nodeSvg(sample(role, label, left, y)));
    parts.push(caption(meaning, left + 110, y, TEXT));
  }
  const below = TOP + ROW * Math.max(...counts) + ROW / 2;
  parts.push(caption("What a line means", LEFT, below, HEADING));
  LINES.forEach(([held, meaning], index) => {
    const y = below + ROW * (index + 1);
    const from = ROLE_STYLES.control.fill;
    const into = PALETTE.number.fill;
    parts.push(edgeSvg({ into: "", colorA: from, colorB: into, x1: LEFT, y1: y, x2: LEFT + 90, y2: y, opacity: 1, held }));
    parts.push(caption(meaning, LEFT + 110, y, TEXT));
  });
  const width = LEFT * 2 + COLUMN * 2;
  const height = below + ROW * (LINES.length + 1);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${CANVAS_BG}"/>` +
    parts.join("") +
    "</svg>\n"
  );
}
