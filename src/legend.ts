/**
 * Purpose: say what everything the two views draw means, as a key drawn with
 *   the drawing's own outlines, colours and writers: one SVG picture for the
 *   docs (`legendSvg`), and rows of a sample and its meaning for the
 *   workspace's help (`keyGroups`, `entrySvg`).
 * Guarantees: every role `ROLE_STYLES` names has one row, its node drawn by
 *   `nodeSvg` with the role's own outline, style and face; both kinds of line
 *   are drawn by `edgeSvg`; every region style by `regionsSvg`; a value on its
 *   way by `substitutionLayers`, the yellow a binding lights by
 *   `litBorderSvg`, the form a step rewrites through `glowFilter`, the answer
 *   belt by `traySvg`, and a block, a hole and a space's name by
 *   `boxesToPrimitives`, so the key shows exactly what a drawing shows; its
 *   captions are in the plain face; the answer is the same string on every
 *   call [tested 2026-09-28T14:43:15+10:00: test/legend.test.ts]. Verdicts,
 *   failure witnesses and births use `bagLayers`, shared with both lanes
 *   [source 2026-09-29T00:12:20+10:00: src/legend.ts `bagEntry`].
 */

import { G, expr, sym, variable, type Atom } from "tsmetta";
import { DEFAULT_ACTIVATION_GLOW } from "./activation.js";
import { SITE_SETTINGS, boxesToPrimitives, heldMarks, heldOutlines, pathKey, placeProgram, primitiveSvg } from "./blocks.js";
import { CANVAS_BG, PALETTE, PLAIN_FACE, REGION_STYLES, ROLE_STYLES, type NodeRole } from "./color.js";
import { edgeSvg, glowFilter, litBorderSvg, nodeSvg, regionsSvg, traySvg, type Placement } from "./frames.js";
import { CHAR_W, MIN_W, PAD_X, textUnits } from "./layout.js";
import { SHAPE_POINTS, pointsAttr, sampleShape } from "./shapes.js";
import { DEFAULT_SUBSTITUTION_MOTION, substitutionLayers } from "./substitution.js";
import { escapeText } from "./svg.js";
import { ruleLabel } from "./rule-label.js";
import { ADVANCE, faceAttributes } from "./typefaces.js";
import { bagDefs, bagLayers, type BagDrawing, type BagKind } from "./bag-drawing.js";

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

/**
 * Each box a drawing draws round what belongs together, by its style in
 * `REGION_STYLES`: the label it is drawn with and what it means.
 */
const REGIONS: Readonly<Record<string, readonly [label: string, meaning: string]>> = {
  rule: [ruleLabel(), "ρ: the rewrite rule applied here; a superscript counts repeated firings"],
  space: ["&self", "a space and the atoms stored in it"],
  state: ["&counter", "a state and the one value it holds, which a write replaces"],
  parallel: ["", "hyperpose's branches, running side by side"],
};

/** One thing the key shows: its sample, drawn with the drawing's own writers, and what it means. */
export interface KeyEntry {
  /** How wide the sample is; it is one row tall. */
  readonly width: number;
  /** The sample, drawn with its left edge at `left` and its middle on the row at `y`. */
  readonly draw: (left: number, y: number) => string;
  readonly meaning: string;
}

/** A heading and what the key shows under it. */
export interface KeyGroup {
  readonly heading: string;
  readonly entries: readonly KeyEntry[];
}

/** How tall a row of the key is, which every sample fits. */
const KEY_ROW = 32;

/** A node's width for a label, as a drawing sizes one. */
function widthOf(label: string): number {
  return Math.max(MIN_W, textUnits(label) * CHAR_W + PAD_X);
}

/** One role's node as a drawing draws it, its left edge at `left`, sampled as every drawn node is. */
function sample(role: NodeRole, label: string, left: number, y: number): Placement {
  const width = widthOf(label);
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

function roleEntry(role: NodeRole): KeyEntry {
  const [, label, meaning] = MEANING[role];
  return { width: widthOf(label), draw: (left, y) => nodeSvg(sample(role, label, left, y)), meaning };
}

/** How long a line or a box sample is. */
const SPAN = 90;

function lineEntry([held, meaning]: readonly [number, string]): KeyEntry {
  return {
    width: SPAN,
    draw: (left, y) => edgeSvg({
      into: "", colorA: ROLE_STYLES.control.fill, colorB: PALETTE.number.fill,
      x1: left, y1: y, x2: left + SPAN, y2: y, opacity: 1, held,
    }),
    meaning,
  };
}

function regionEntry(style: string): KeyEntry {
  const row = REGIONS[style];
  if (row === undefined) throw new RangeError(`the key has no row for the region style ${style}`);
  const [label, meaning] = row;
  return {
    width: SPAN,
    draw: (left, y) => regionsSvg([{ key: `key-${style}`, style, x: left, y: y - 12, width: SPAN, height: 24, label }]),
    meaning,
  };
}

/** The verdict and hatch samples use the same silhouettes and marks as a frame. */
function bagEntry(kind: BagKind, meaning: string): KeyEntry {
  return { width: SPAN, meaning, draw: (left, y) => {
    const words = kind === "near" ? ["a", "b"] : [kind === "born" ? "match" : "a"];
    const nodes = words.map((word, index) => {
      const node = sample("symbol", word, left + 12 + index * 38, y);
      return { ...node, scale: 0.6, x: left + 20 + index * 38, y: y - (kind === "born" ? 5 : 0),
        points: node.points.map(([x, y]) => [x * 0.6, y * 0.6] as const) };
    });
    const bag: BagDrawing = { cell: `key-${kind}`, kind, strength: 1, lift: kind === "born" ? 0.32 : 0, shake: 0,
      ...(kind === "query" ? { query: 1, at: [1] } : {}),
      unit: 28 * 0.6, witnesses: kind === "near" ? [[1], [2]] : kind === "refused" ? [[1]] : [],
      shapes: nodes.map((node, index) => ({ key: `${kind}-${index}`, at: [index + 1], surface: true,
        path: `M${node.points.map(([x, y]) => `${x} ${y}`).join("L")}Z`, x: node.x, y: node.y,
        bounds: [node.x - widthOf(words[index]!) * 0.3, node.y - 8.4, node.x + widthOf(words[index]!) * 0.3, node.y + 8.4] })) };
    const layers = bagLayers([bag], `key-${kind}-`);
    return `<defs>${bagDefs(`key-${kind}-`)}</defs>${layers.under}${nodes.map(nodeSvg).join("")}${layers.over}`;
  } };
}

/** From a value's left edge to the right edge of the hole it is carried to. */
const ROUTE = 116;

/** A value read from where it stands and carried halfway to the hole it fills, as a binding draws it. */
const route: KeyEntry = {
  width: ROUTE,
  draw: (left, y) => {
    const value = sample("number", "5", left, y);
    const hole = sample("variable", "$x", left + ROUTE - widthOf("$x"), y);
    const { lines, values } = substitutionLayers([{
      reveal: 1, prepare: 1, variable: "$x", value: "5",
      originX: value.x, originY: y, targetX: hole.x, targetY: y,
      targetKey: "", sourceKey: "", originWidth: widthOf("5"), targetWidth: widthOf("$x"),
      bend: 10, fill: PALETTE.number.fill, textColor: PALETTE.number.text,
      progress: 0.5, opacity: 1, tokenOpacity: 1, targetOpacity: 0, sourceHighlight: 0,
      role: "number", scale: 1, shape: null,
    }]);
    return nodeSvg(value) + nodeSvg(hole) + lines + values;
  },
  meaning: "a value on its way to the hole it fills",
};

/** The yellow a binding lights round what it reads and where the value lands. */
const lit: KeyEntry = {
  width: widthOf("5"),
  draw: (left, y) => {
    const node = sample("number", "5", left, y);
    return nodeSvg(node) + litBorderSvg(node, 1, DEFAULT_SUBSTITUTION_MOTION.targetStrokeWidth);
  },
  meaning: "where a binding reads a value, and where it lands",
};

/** The glow of the form a step rewrites: its silhouette in its own colour, through the drawing's filter. */
const glow: KeyEntry = {
  width: widthOf("fact"),
  draw: (left, y) => {
    const node = sample("function", "fact", left, y);
    const id = "mg-key-glow";
    return `<defs>${glowFilter(id, DEFAULT_ACTIVATION_GLOW)}</defs>` +
      `<polygon points="${pointsAttr(node.points)}" transform="translate(${node.x.toFixed(3)} ${node.y.toFixed(3)})" ` +
      `fill="${node.fill}" opacity="${DEFAULT_ACTIVATION_GLOW.opacity}" filter="url(#${id})"/>` +
      nodeSvg(node);
  },
  meaning: "the form this step rewrites",
};

/** The answer belt holding two answers. */
const belt: KeyEntry = {
  width: SPAN,
  draw: (left, y) => traySvg({
    x: left, y: y - 12, width: SPAN, height: 24, lanes: 1, laneHeight: 24, itemHeight: 16, hidden: 0, fontSize: 11,
    items: [
      { key: "a", text: "6", role: "number", x: left + 18, y, width: 22 },
      { key: "b", text: "True", role: "boolean", x: left + 55, y, width: 40 },
    ],
  }, CANVAS_BG),
  meaning: "the answers so far, in the order they came",
};

/** One atom drawn as the block view draws it, with the block view's own layout and writers. */
function blockEntry(atom: Atom, meaning: string, held: readonly (readonly number[])[] = []): KeyEntry {
  const boxes = placeProgram([atom], SITE_SETTINGS);
  const [box] = boxes;
  if (box === undefined) throw new RangeError("a block sample drew no block");
  const cell = box.path[0] ?? "";
  const primitives = boxesToPrimitives(boxes, SITE_SETTINGS);
  const marks = heldMarks(primitives, new Set(held.map((path) => pathKey([cell, ...path]))));
  const drawn = primitiveSvg(heldOutlines(primitives, null, marks, 1, 1));
  return {
    width: box.w,
    draw: (left, y) => `<g transform="translate(${(left - box.x).toFixed(3)} ${(y - box.y - box.h / 2).toFixed(3)})">${drawn}</g>`,
    meaning,
  };
}

/**
 * Everything the key shows, by heading: each role's node, each kind of line,
 * the marks a step draws and the boxes round what belongs together, and what
 * the block view draws that the graph view does not.
 * Time: O(R + M) in the roles and the marks, a sample each.
 */
export function keyGroups(): KeyGroup[] {
  const roles = (column: 0 | 1): KeyEntry[] =>
    (Object.keys(MEANING) as NodeRole[]).filter((role) => MEANING[role][0] === column).map(roleEntry);
  return [
    { heading: "What a head does", entries: roles(0) },
    { heading: "What an atom is", entries: roles(1) },
    { heading: "What a line means", entries: LINES.map(lineEntry) },
    { heading: "Alternatives move together", entries: [
      bagEntry("taken", "taken: the pattern accepts this atom"),
      bagEntry("near", "near miss: tied places cannot share one value"),
      bagEntry("refused", "refused: the marked part does not fit"),
      bagEntry("born", "hatched and raised: a new copy, alternatives born together"),
      bagEntry("query", "numbers pair simultaneous patterns and verdicts"),
    ] },
    { heading: "What else a drawing shows", entries: [route, lit, glow, ...Object.keys(REGION_STYLES).map(regionEntry), belt] },
    {
      heading: "In the block view",
      entries: [
        blockEntry(expr(sym("+"), G(1n), G(2n)), "an expression: its head, then each argument"),
        blockEntry(variable("x"), "a value shrinks evenly into its hole, then regains its size after reflow"),
        blockEntry(sym("&self"), "a space's name"),
        blockEntry(
          expr(sym("let"), variable("x"), G(1n), expr(sym("+"), variable("x"), G(1n))),
          "dotted round what a form takes as written, its pattern and body here",
          [[1], [3]],
        ),
      ],
    },
  ];
}

/** How far past its width a sample may reach, for a glow or a bend to spill into. */
const BLEED = 6;

/** One entry's sample as a picture of its own, one row tall. */
export function entrySvg(entry: KeyEntry): string {
  const width = entry.width + 2 * BLEED;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${KEY_ROW}" ` +
    `viewBox="0 0 ${width} ${KEY_ROW}">${entry.draw(BLEED, KEY_ROW / 2)}</svg>`;
}

const MARGIN = 16;
const GUTTER = 40;
const GAP = 20;
const CAPTION = 12;
const TEXT = "#c9d1d9";
const HEADING = "#8b949e";

/** A caption beside a sample, or a group's heading. */
function caption(text: string, x: number, y: number, color: string): string {
  return `<text x="${x}" y="${y}" font-size="${CAPTION}" fill="${color}" ${faceAttributes(PLAIN_FACE)} dominant-baseline="central">${escapeText(text)}</text>`;
}

/**
 * The key, as one SVG document: the groups in two columns, each placed in the
 * shorter so far, each heading on a row of its own above what it names, a
 * column's captions starting past its widest sample.
 * Time: O(R + M) in the roles and the marks.
 */
export function legendSvg(): string {
  const groups = keyGroups();
  const columns: KeyGroup[][] = [[], []];
  const rows = [0, 0];
  for (const group of groups) {
    const column = rows[0]! <= rows[1]! ? 0 : 1;
    columns[column]!.push(group);
    rows[column]! += group.entries.length + 1.5;
  }
  const parts: string[] = [];
  let left = MARGIN;
  let bottom = 0;
  for (const column of columns) {
    const samples = Math.max(...column.flatMap((group) => group.entries.map((entry) => entry.width)));
    const words = Math.max(...column.flatMap((group) => [group.heading, ...group.entries.map((entry) => entry.meaning)].map((text) => text.length)));
    let y = MARGIN;
    for (const group of column) {
      parts.push(caption(group.heading, left, y + KEY_ROW / 2, HEADING));
      y += KEY_ROW;
      for (const entry of group.entries) {
        const middle = y + KEY_ROW / 2;
        parts.push(entry.draw(left, middle), caption(entry.meaning, left + samples + GAP, middle, TEXT));
        y += KEY_ROW;
      }
      y += KEY_ROW / 2;
    }
    bottom = Math.max(bottom, y);
    left += samples + GAP + words * CAPTION * ADVANCE + GUTTER;
  }
  const width = Math.ceil(left - GUTTER + MARGIN);
  const height = Math.ceil(bottom + MARGIN);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${CANVAS_BG}"/>` +
    parts.join("") +
    "</svg>\n"
  );
}
