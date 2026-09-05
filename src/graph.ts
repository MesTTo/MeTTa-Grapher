/**
 * Purpose: draw atoms as the connected node graph, as one SVG.
 * Assumes: the graph has already been laid out, or is laid out again here when
 *   a directive changes a node's size.
 * Guarantees: every coordinate written is finite; every label is escaped and
 *   XML-safe; the shape drawn for a role is the shape `shapes` samples for it.
 * Decides: the drawing's own stylesheet, and the padding around what it frames.
 */

import { Expression, Grounded, type Atom } from "metta-node";
import {
  CANVAS_BG,
  ROLE_STYLES,
  colorFor,
  heatColor,
  lerpColor,
  nodeRole,
  type NodeRole,
} from "./color.js";
import { text as atomText } from "./engine.js";
import { NODE_H, displayText, layout, nodeWidth } from "./layout.js";
import { Graph, atomToGraph, type GraphNode } from "./model.js";
import { composeAtom } from "./serialize.js";

const GRAPH_STYLE = `
.mg-svg { display: block; overflow: hidden; user-select: none;
  font-family: ui-monospace, monospace; }
.mg-edge { stroke-width: 1.6; }
.mg-node text { font-size: 12px; text-anchor: middle; dominant-baseline: central;
  pointer-events: none; }
.mg-node .box, .mg-node .var { vector-effect: non-scaling-stroke; }
.mg-sel { fill: none; stroke: #38bdf8; stroke-width: 1.5; }
.mg-sel.primary { stroke: #f59e0b; }
.mg-viz-hi { fill: none; stroke: #f2cc60; stroke-width: 2.5; }
.mg-viz-label { font-size: 11px; fill: #f2cc60; text-anchor: middle;
  dominant-baseline: central; }
.mg-result { font-size: 11px; fill: #9ca3af; }
.mg-result.error { fill: #f87171; }
`;

const PAGE_STYLE = `
html, body { min-height: 100%; }
body { margin: 0; padding: 24px; box-sizing: border-box; background: #0d1117;
  color: #e6edf3; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
h1 { margin: 0 0 16px; font-size: 1.1rem; font-weight: 600; }
.mg-frame { max-width: 100%; overflow: auto; }
.mg-frame > svg { max-width: 100%; height: auto; }
`;

const NAMED_COLORS: ReadonlyMap<string, string> = new Map([
  ["red", "#f85149"],
  ["green", "#3fb950"],
  ["blue", "#58a6ff"],
  ["yellow", "#f2cc60"],
  ["orange", "#ffa657"],
  ["purple", "#d2a8ff"],
  ["cyan", "#39c5cf"],
  ["pink", "#f778ba"],
  ["white", "#ffffff"],
  ["black", "#0d1117"],
  ["gray", "#8b949e"],
  ["grey", "#8b949e"],
]);

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/** What a directive says about one node. */
interface Overlay {
  color?: string;
  highlight?: boolean;
  label?: string;
  sizeScale?: number;
  focused?: boolean;
}

/** What all of a drawing's directives say. */
interface Directives {
  readonly overlays: Map<string, Overlay>;
  readonly focus: Set<string>;
  readonly background: string;
}

/** What the editor says about one drawing: what is picked, and what is labelled. */
export interface StaticState {
  readonly selection: ReadonlySet<string>;
  readonly primary: string | null;
  readonly labels: ReadonlyMap<string, readonly [string, boolean]>;
}

/**
 * A character XML can carry, or an escape for one it cannot.
 *
 * An engine answer can hold any byte a program put in it, and a lone control
 * character makes the whole document unparseable rather than ugly.
 */
function xmlVisible(value: string): string {
  let out = "";
  for (const character of value) {
    const point = character.codePointAt(0) as number;
    const valid =
      character === "\t" ||
      character === "\n" ||
      character === "\r" ||
      (point >= 0x20 && point <= 0xd7ff) ||
      (point >= 0xe000 && point <= 0xfffd) ||
      (point >= 0x10000 && point <= 0x10ffff);
    out += valid ? character : `\\u${point.toString(16).padStart(4, "0")}`;
  }
  return out;
}

/** Text content, escaped. */
function escapeText(value: string): string {
  return xmlVisible(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** An attribute value, escaped. */
function escapeAttr(value: string): string {
  return escapeText(value).replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
}

/**
 * Six decimals, rounded HALF TO EVEN.
 *
 * `toFixed` rounds half away from zero, and a tidy layout produces exact
 * halfway values constantly, because every coordinate is a dyadic rational: a
 * node centre of 1493.5390625 is written `1493.539063` by `toFixed` and
 * `1493.539062` by everything that rounds to even, which is what the Python
 * this was ported from does and what IEEE rounding does. It separated 104 of
 * 241 corpus programs' drawings [measured 2026-09-05].
 */
const SIX_PLACES = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 6,
  maximumFractionDigits: 6,
  roundingMode: "halfEven",
  useGrouping: false,
});

/**
 * A coordinate, written the shortest way that still says where it is.
 *
 * Whole numbers are written whole so the common case reads plainly, and
 * anything else is written to six decimals with the trailing zeros dropped.
 */
export function number(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`SVG coordinate must be finite, got ${value}`);
  }
  if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
  return SIX_PLACES.format(value).replace(/0+$/, "").replace(/\.$/, "");
}

function atomValueText(atom: Atom): string {
  return atom instanceof Grounded && typeof atom.value === "string"
    ? atom.value
    : atomText(atom);
}

function colorValue(atom: Atom, where: string): string {
  const source = atomValueText(atom);
  const named = NAMED_COLORS.get(source.toLowerCase());
  if (named !== undefined) return named;
  if (HEX_COLOR.test(source)) return source;
  throw new RangeError(
    `${where} color must be a named grapher color or a valid CSS hex color, got ${source}`,
  );
}

function finiteValue(atom: Atom, where: string): number {
  if (atom instanceof Grounded && typeof atom.value === "boolean") {
    throw new RangeError(`${where} must be a finite number, got ${atomText(atom)}`);
  }
  const value =
    atom instanceof Grounded ? Number(atom.value) : Number(atomText(atom));
  if (!Number.isFinite(value)) {
    throw new RangeError(`${where} must be a finite number, got ${atomText(atom)}`);
  }
  return value;
}

/**
 * Which nodes a directive's target names.
 *
 * By the atom the node COMPOSES to, so `(focus (fact 5))` reaches the whole
 * subtree rather than only a leaf that happens to spell it.
 */
function matches(graph: Graph, target: Atom): string[] {
  const found: string[] = [];
  const wanted = atomText(target);
  for (const node of graph.nodes.values()) {
    const candidate = composeAtom(graph, node.id);
    const retained =
      node.atom !== null && atomText(node.atom) === node.name ? node.atom : null;
    if (
      (retained !== null && atomText(retained) === wanted) ||
      (candidate !== null && atomText(candidate) === wanted)
    ) {
      found.push(node.id);
    }
  }
  return found;
}

/** Values spread across a range, or its middle when they are all the same. */
function normalize(
  values: readonly (readonly [string, number])[],
  lower: number,
  upper: number,
): [string, number][] {
  if (values.length === 0) return [];
  const numbers = values.map(([, value]) => value);
  const minimum = Math.min(...numbers);
  const span = Math.max(...numbers) - minimum;
  return values.map(([identity, value]) => [
    identity,
    span === 0 ? (lower + upper) / 2 : lower + ((value - minimum) / span) * (upper - lower),
  ]);
}

function mergeOverlay(
  overlays: Map<string, Overlay>,
  identity: string,
  changes: Overlay,
): void {
  overlays.set(identity, { ...(overlays.get(identity) ?? {}), ...changes });
}

const ARITY_TWO: ReadonlySet<string> = new Set(["highlight", "focus"]);
const DIRECTIVE_NAMES: ReadonlySet<string> = new Set([
  "color",
  "highlight",
  "focus",
  "label",
  "size",
  "shade",
]);

/** What a drawing's directives say, resolved against the graph they are about. */
function readDirectives(graph: Graph, values: readonly Atom[] | null): Directives {
  const overlays = new Map<string, Overlay>();
  const focus = new Set<string>();
  let background = CANVAS_BG;
  if (values === null) return { overlays, focus, background };
  const sizes: [string, number][] = [];
  const shades: [string, number][] = [];

  values.forEach((directive, index) => {
    const where = `directives[${index}]`;
    if (!(directive instanceof Expression) || directive.items.length === 0) {
      throw new RangeError(`${where} must be a visualization directive expression`);
    }
    const items = directive.items;
    const name = atomText(items[0] as Atom);
    if (name === "background") {
      if (items.length !== 2) {
        throw new RangeError(`${where} must have the form (background COLOR)`);
      }
      background = colorValue(items[1] as Atom, where);
      return;
    }
    if (!DIRECTIVE_NAMES.has(name)) {
      throw new RangeError(`${where} uses unsupported visualization directive ${name}`);
    }
    const arity = ARITY_TWO.has(name) ? 2 : 3;
    if (items.length !== arity) {
      const signature =
        arity === 2
          ? `(${name} TARGET)`
          : `(${name} TARGET ${name === "color" ? "COLOR" : "VALUE"})`;
      throw new RangeError(`${where} must have the form ${signature}`);
    }
    const targets = matches(graph, items[1] as Atom);
    if (targets.length === 0) {
      throw new RangeError(
        `${where} target ${atomText(items[1] as Atom)} matched no graph node`,
      );
    }
    if (name === "color") {
      const color = colorValue(items[2] as Atom, where);
      for (const identity of targets) mergeOverlay(overlays, identity, { color });
    } else if (name === "highlight") {
      for (const identity of targets) mergeOverlay(overlays, identity, { highlight: true });
    } else if (name === "focus") {
      for (const identity of targets) {
        focus.add(identity);
        mergeOverlay(overlays, identity, { focused: true });
      }
    } else if (name === "label") {
      const label = atomValueText(items[2] as Atom);
      for (const identity of targets) mergeOverlay(overlays, identity, { label });
    } else if (name === "size") {
      const value = finiteValue(items[2] as Atom, where);
      for (const identity of targets) sizes.push([identity, value]);
    } else {
      const value = finiteValue(items[2] as Atom, where);
      for (const identity of targets) shades.push([identity, value]);
    }
  });

  for (const [identity, scale] of normalize(sizes, 0.8, 2)) {
    mergeOverlay(overlays, identity, { sizeScale: scale });
  }
  for (const [identity, amount] of normalize(shades, 0, 1)) {
    mergeOverlay(overlays, identity, { color: heatColor(amount) });
  }
  return { overlays, focus, background };
}

/** One edge, drawn as eight pieces that blend from one node's colour to the other's. */
function blendEdge(
  first: GraphNode,
  second: GraphNode,
  firstColor: string,
  secondColor: string,
): string[] {
  const segments = 8;
  const between = (left: number, right: number, amount: number): number =>
    left + (right - left) * amount;
  const pieces: string[] = [];
  for (let index = 0; index < segments; index += 1) {
    const start = index / segments;
    const end = (index + 1) / segments;
    pieces.push(
      '<line class="mg-edge" ' +
        `x1="${number(between(first.x, second.x, start))}" ` +
        `y1="${number(between(first.y, second.y, start))}" ` +
        `x2="${number(between(first.x, second.x, end))}" ` +
        `y2="${number(between(first.y, second.y, end))}" ` +
        `stroke="${lerpColor(firstColor, secondColor, (index + 0.5) / segments)}"/>`,
    );
  }
  return pieces;
}

/** One node's outline, as the element its role is drawn with. */
function shapeOf(node: GraphNode, width: number, fill: string): string {
  const halfWidth = width / 2;
  const halfHeight = NODE_H / 2;
  const style = ROLE_STYLES[nodeRole(node) as NodeRole] ?? ROLE_STYLES.symbol;
  const border =
    `stroke="${fill}" stroke-opacity="${number(style.borderOpacity)}" ` +
    'stroke-width="1.6"';
  if (style.shape === "diamond") {
    const points =
      `0,${number(-halfHeight)} ${number(halfWidth)},0 ` +
      `0,${number(halfHeight)} ${number(-halfWidth)},0`;
    return `<polygon class="box" points="${points}" fill="${fill}" ${border}/>`;
  }
  if (style.shape === "hexagon") {
    const points = [
      `${number(-halfWidth + 6)},${number(-halfHeight)}`,
      `${number(halfWidth - 6)},${number(-halfHeight)}`,
      `${number(halfWidth)},0`,
      `${number(halfWidth - 6)},${number(halfHeight)}`,
      `${number(-halfWidth + 6)},${number(halfHeight)}`,
      `${number(-halfWidth)},0`,
    ].join(" ");
    return `<polygon class="box" points="${points}" fill="${fill}" ${border}/>`;
  }
  if (style.shape === "ellipse") {
    return (
      '<ellipse class="var" cx="0" cy="0" ' +
      `rx="${number(halfWidth)}" ry="${number(halfHeight)}" ${border}/>`
    );
  }
  const radius = style.shape === "pill" ? halfHeight : style.shape === "rounded-tight" ? 3 : 5;
  return (
    `<rect class="box" x="${number(-halfWidth)}" y="${number(-halfHeight)}" ` +
    `width="${number(width)}" height="${NODE_H}" rx="${number(radius)}" ` +
    `fill="${fill}" ${border}/>`
  );
}

/** What the drawing has to cover: everything, or only what is focused. */
function bounds(
  graph: Graph,
  overlays: ReadonlyMap<string, Overlay>,
  focus: ReadonlySet<string>,
): [number, number, number, number] {
  const nodes =
    focus.size > 0
      ? [...focus].map((identity) => graph.nodes.get(identity) as GraphNode)
      : [...graph.nodes.values()];
  if (nodes.length === 0) return [0, 0, 96, 96];
  if (focus.size > 0) {
    const minimumX = Math.min(...nodes.map((node) => node.x)) - 80;
    const maximumX = Math.max(...nodes.map((node) => node.x)) + 80;
    const minimumY = Math.min(...nodes.map((node) => node.y)) - 60;
    const maximumY = Math.max(...nodes.map((node) => node.y)) + 60;
    return [minimumX, minimumY, maximumX - minimumX, maximumY - minimumY];
  }
  let minimumX = Infinity;
  let minimumY = Infinity;
  let maximumX = -Infinity;
  let maximumY = -Infinity;
  for (const node of nodes) {
    const scale = overlays.get(node.id)?.sizeScale ?? 1;
    const halfWidth = (nodeWidth(node) * scale) / 2;
    const halfHeight = (NODE_H * scale) / 2;
    minimumX = Math.min(minimumX, node.x - halfWidth);
    maximumX = Math.max(maximumX, node.x + halfWidth);
    minimumY = Math.min(minimumY, node.y - halfHeight);
    maximumY = Math.max(maximumY, node.y + halfHeight);
  }
  const padding = 36;
  return [
    minimumX - padding,
    minimumY - padding,
    maximumX - minimumX + padding * 2,
    maximumY - minimumY + padding * 2,
  ];
}

function renderGraph(graph: Graph, directives: Directives, state: StaticState): string {
  const { overlays } = directives;
  if ([...overlays.values()].some((overlay) => overlay.sizeScale !== undefined)) {
    layout(graph, { scaleOf: (node) => overlays.get(node.id)?.sizeScale ?? 1 });
  }
  const [viewX, viewY, viewWidth, viewHeight] = bounds(graph, overlays, directives.focus);
  const width = Math.max(1, Math.ceil(viewWidth));
  const height = Math.max(1, Math.ceil(viewHeight));
  const parts: string[] = [
    '<svg class="mg-svg" xmlns="http://www.w3.org/2000/svg" ',
    `width="${width}" height="${height}" `,
    `viewBox="${number(viewX)} ${number(viewY)} ${number(viewWidth)} ${number(viewHeight)}" `,
    `data-background="${directives.background}">`,
    `<style>${GRAPH_STYLE}</style>`,
    `<rect class="mg-canvas" x="${number(viewX)}" y="${number(viewY)}" ` +
      `width="${number(viewWidth)}" height="${number(viewHeight)}" ` +
      `fill="${directives.background}"/>`,
    '<g class="mg-edges">',
  ];
  for (const parent of graph.nodes.values()) {
    const parentFill = colorFor(parent).fill;
    for (const childId of graph.childrenOf(parent.id)) {
      const child = graph.nodes.get(childId) as GraphNode;
      parts.push(...blendEdge(parent, child, parentFill, colorFor(child).fill));
    }
  }
  parts.push('</g><g class="mg-nodes">');
  for (const node of graph.nodes.values()) {
    const overlay = overlays.get(node.id) ?? {};
    const widthForNode = nodeWidth(node);
    const base = colorFor(node);
    let transform = `translate(${number(node.x)} ${number(node.y)})`;
    if (overlay.sizeScale !== undefined) transform += ` scale(${overlay.sizeScale.toFixed(3)})`;
    const focused = overlay.focused === true ? ' data-focused="true"' : "";
    parts.push(
      `<g class="mg-node" data-id="${escapeAttr(node.id)}" data-name="${escapeAttr(node.name)}"` +
        `${focused} transform="${transform}">`,
    );
    if (state.selection.has(node.id)) {
      const selectionClass = node.id === state.primary ? "mg-sel primary" : "mg-sel";
      parts.push(
        `<rect class="${selectionClass}" x="${number(-widthForNode / 2 - 3)}" y="-14" ` +
          `width="${widthForNode + 6}" height="28" rx="7"/>`,
      );
    }
    if (overlay.highlight === true) {
      parts.push(
        `<rect class="mg-viz-hi" x="${number(-widthForNode / 2 - 5)}" y="-16" ` +
          `width="${widthForNode + 10}" height="32" rx="9"/>`,
      );
    }
    parts.push(shapeOf(node, widthForNode, overlay.color ?? base.fill));
    parts.push(`<text x="0" y="0" fill="${base.text}">${escapeText(displayText(node))}</text>`);
    if (overlay.label !== undefined) {
      parts.push(`<text class="mg-viz-label" x="0" y="-21">${escapeText(overlay.label)}</text>`);
    }
    const result = state.labels.get(node.id);
    if (result !== undefined && result[0] !== "") {
      parts.push(
        `<text class="${result[1] ? "mg-result error" : "mg-result"}" x="0" y="24">` +
          `${escapeText(result[0])}</text>`,
      );
    }
    parts.push("</g>");
  }
  parts.push("</g></svg>");
  return parts.join("");
}

/** Nothing picked and nothing labelled, which is what a plain drawing shows. */
export const PLAIN: StaticState = {
  selection: new Set(),
  primary: null,
  labels: new Map(),
};

/**
 * Atoms drawn as the connected node graph.
 *
 * `directives` accepts atoms such as `(color if red)`, `(highlight if)`,
 * `(focus (fact 5))` and `(size $n 4)`.
 */
export function graphSvg(
  atoms: Iterable<Atom>,
  options: { directives?: readonly Atom[]; state?: StaticState } = {},
): string {
  const graph = atomToGraph(atoms);
  return renderGraph(
    graph,
    readDirectives(graph, options.directives ?? null),
    options.state ?? PLAIN,
  );
}

/** Atoms drawn as one self-contained dark HTML page. */
export function graphPage(
  atoms: Iterable<Atom>,
  title = "graph",
  options: { directives?: readonly Atom[]; state?: StaticState } = {},
): string {
  const svg = graphSvg(atoms, options);
  return (
    '<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n' +
    `<title>${escapeText(title)}</title>\n<style>${PAGE_STYLE}</style>\n` +
    "</head>\n<body>\n" +
    `<h1>${escapeText(title)}</h1>\n<div class="mg-frame">${svg}</div>\n` +
    "</body>\n</html>\n"
  );
}
