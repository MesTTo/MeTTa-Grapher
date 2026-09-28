/**
 * Purpose: draw atoms as the connected node graph, as one SVG, and flatten one
 *   reduction frontier to the keyed graph slots the animated lane draws.
 * Assumes: the graph has already been laid out, or is laid out again here when
 *   a directive or a reserved width changes a node's size [source
 *   2026-09-27T18:38:00+10:00: src/graph.ts `renderGraph` and `traceFrame`,
 *   which call `layout` again when a size or a reserved width is given].
 *   `traceFrame` assigns every node its full cell from `options.slots` or its
 *   head index, independently of the node key [tested 2026-09-28T23:13:51+10:00:
 *   test/cell-identity.test.ts, 100 generated stored atoms and the float,
 *   quoted @doc and lib_derived page regressions].
 * Guarantees: every coordinate written is finite; every label is escaped and
 *   XML-safe; the outline drawn for a role is the polygon `outline` in
 *   src/shapes.ts builds for it, which the animated lane samples; a node's
 *   text is set in its role's face, and everything else, a directive's label,
 *   a result and the page's own text, in the plain face [tested
 *   2026-09-28T02:10:00+10:00: test/typefaces.test.ts "every text the static
 *   drawing sets names a bundled face, and its page carries the face its title
 *   is in"].
 *   `traceFrame` builds a new frame each call and writes into nothing it was
 *   given, and marks `held` the line into every argument the frame's `held`
 *   names, and no other [tested 2026-09-27T18:38:33+10:00:
 *   test/held-edges.test.ts "is held exactly where its frame says a form holds
 *   that argument"].
 * Decides: the drawing's own stylesheet, and the padding around what it frames.
 * [tested 2026-09-26T23:16:32+10:00: test/graph-frames.test.ts]
 */

import { Expression, Grounded, float, type Atom } from "tsmetta";
import { slotOf } from "./cells.js";
import {
  ANSWER_COLOR,
  CANVAS_BG,
  DARK,
  PALETTE,
  PLAIN_FACE,
  ROLE_STYLES,
  colorFor,
  faceOf,
  heatColor,
  lerpColor,
  nodeRole,
  type NodeRole,
} from "./color.js";
import { numberOf, quoted, text as atomText } from "./engine.js";
import type { Frame, FrameEdge, FrameNode, Viewport } from "./frames.js";
import { NODE_H, displayText, layout, nodeWidth } from "./layout.js";
import { Graph, atomToGraph, type GraphNode, type NodeKind } from "./model.js";
import { composeAtom } from "./serialize.js";
import { fixedHalfEven } from "./rounding.js";
import { SHAPE_POINTS, labelX, outline, sampleShape } from "./shapes.js";
import { escapeAttr, escapeText } from "./svg.js";
import { faceAttributes, faceDeclarations } from "./typefaces.js";

const GRAPH_STYLE = `
.mg-svg { display: block; overflow: hidden; user-select: none;
  ${faceDeclarations(PLAIN_FACE)} }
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
  color: #e6edf3; ${faceDeclarations(PLAIN_FACE)} }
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
 * A coordinate, written the shortest way that still says where it is: six
 * decimals of its exact value, a tie going to the even digit, trailing zeros
 * dropped, by `fixedHalfEven`, the rule the block lane writes its two by. A
 * tidy layout's coordinates are dyadic rationals, so ties are constant: a node
 * centre of 1493.5390625 is `1493.539062`, where `toFixed` writes
 * `1493.539063`.
 */
export function number(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`SVG coordinate must be finite, got ${quoted(float(value))}`);
  }
  return fixedHalfEven(value, 6);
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
    `${where} color must be a named grapher color or a valid CSS hex color, ` +
      `got ${quoted(source)}`,
  );
}

/**
 * The number a directive names, as the MeTTa reader read it.
 *
 * A directive's arguments are atoms the engine's reader already made, so a size
 * written `12` or `1.5e3` arrives as a number atom, and anything else, a symbol
 * such as `0x10` or `1_000`, a string or a boolean, is refused.
 */
function finiteValue(atom: Atom, where: string): number {
  const value = numberOf(atom);
  if (value === null || !Number.isFinite(value)) {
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
/** The directives a drawing reads per node; `background` is read beside them. */
export const DIRECTIVE_NAMES: ReadonlySet<string> = new Set([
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
      throw new RangeError(
        `${where} uses unsupported visualization directive ${quoted(name)}`,
      );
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
  const role = nodeRole(node);
  const style = ROLE_STYLES[role as NodeRole] ?? ROLE_STYLES.symbol;
  const border =
    `stroke="${fill}" stroke-opacity="${number(style.borderOpacity)}" ` +
    'stroke-width="1.6"';
  const points = outline(role, width).map(([x, y]) => `${number(x)},${number(y)}`).join(" ");
  // A variable is drawn hollow, its colour on its outline and its label.
  const paint = role === "variable" ? 'class="var"' : `class="box" fill="${fill}"`;
  return `<polygon ${paint} points="${points}" ${border}/>`;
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
    const across = labelX(sampleShape(nodeRole(node), widthForNode, SHAPE_POINTS));
    parts.push(
      `<text x="${number(across)}" y="0" fill="${base.text}" ${faceAttributes(faceOf(nodeRole(node)))}>` +
        `${escapeText(displayText(node))}</text>`,
    );
    if (overlay.label !== undefined) {
      parts.push(
        `<text class="mg-viz-label" x="0" y="-21" ${faceAttributes(PLAIN_FACE)}>` +
          `${escapeText(overlay.label)}</text>`,
      );
    }
    const result = state.labels.get(node.id);
    if (result !== undefined && result[0] !== "") {
      parts.push(
        `<text class="${result[1] ? "mg-result error" : "mg-result"}" x="0" y="24" ${faceAttributes(PLAIN_FACE)}>` +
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

/**
 * One node as a trace frame states it.
 *
 * Every trace node carries its cell, source slot and path independently of its
 * key. Its atom kind selects the graph glyph.
 */
export interface TraceNode extends FrameNode {
  readonly cell: string;
  readonly slot: string;
  readonly at: readonly number[];
  readonly kind: NodeKind;
}

/** One frontier flattened to keyed graph slots, before any pass moves it. */
export interface TraceFrame extends Frame {
  readonly nodes: readonly TraceNode[];
}

/** How one frontier is measured, named, and marked. */
export interface TraceFrameOptions {
  /** Whether the heads in focus have settled, so they are drawn as the answer. */
  readonly answer: boolean;
  /** Whether the heads in focus are the call that is reducing. */
  readonly active: boolean;
  /**
   * A width per path key to lay the frame out with instead of the node's own
   * measured width, so a frame whose neighbour differs only in a leaf's text
   * places every node where that neighbour will place it.
   */
  readonly reserved?: ReadonlyMap<string, number> | null;
  /**
   * The heads this frame is ABOUT, as `[offset, count]`, and only those are
   * drawn as active or as the answer. A frame that holds a whole program holds
   * calls that are not reducing, and labelling all of them "answer" said three
   * unrelated calls had just answered. Omitting it means every head is the
   * call, which is what a bare term is.
   */
  readonly focus?: readonly [number, number] | null;
  /**
   * A name per head instead of a number by position, so a call that finishes
   * and leaves the program does not rename the calls after it.
   */
  readonly slots?: readonly string[] | null;
  /**
   * A size per head. A form is laid out AT its size rather than laid out full
   * size and shrunk, because shrinking a layout shrinks the gaps in it too: at
   * 0.45 two labels sat six pixels apart and read as one word. The nodes get
   * smaller and the spacing between them does not.
   */
  readonly scales?: ReadonlyMap<string, number> | null;
  /** Every name the program writes an equation for, drawn as a function. */
  readonly functions?: Iterable<string>;
  /**
   * Every argument a form takes as written, as `[head, path]`, the head counted
   * from the first head in focus (`ReductionFrame.held`); the line into each
   * is drawn held.
   */
  readonly held?: readonly (readonly [number, readonly number[]])[];
}

/** An Atom states its own `kind`; a list of them does not. */
function isAtom(value: unknown): value is Atom {
  return typeof (value as { kind?: unknown } | null | undefined)?.kind === "string";
}

/**
 * The camera that frames the whole drawing, in the stage's own coordinates.
 *
 * Measured at the width and scale each node is drawn with, so a node a size
 * directive or a reserved slot widened is inside the frame.
 */
function fitViewport(
  graph: Graph,
  widths: ReadonlyMap<string, number>,
  scales: ReadonlyMap<string, number>,
): Viewport {
  if (graph.nodes.size === 0) return { scale: 1, panX: 400, panY: 220 };
  let minimumX = Infinity;
  let maximumX = -Infinity;
  let minimumY = Infinity;
  let maximumY = -Infinity;
  for (const node of graph.nodes.values()) {
    const half = (widths.get(node.id) as number) / 2;
    const halfHeight = (NODE_H * (scales.get(node.id) as number)) / 2;
    minimumX = Math.min(minimumX, node.x - half);
    maximumX = Math.max(maximumX, node.x + half);
    minimumY = Math.min(minimumY, node.y - halfHeight);
    maximumY = Math.max(maximumY, node.y + halfHeight);
  }
  const scale = Math.min(
    1.5,
    704 / (maximumX - minimumX),
    344 / (maximumY - minimumY),
  );
  return {
    scale,
    panX: (800 - (minimumX + maximumX) * scale) / 2,
    panY: (440 - (minimumY + maximumY) * scale) / 2,
  };
}

/**
 * Flatten one reduction frontier to keyed graph slots.
 *
 * Every node states the top-level form it belongs to, so no pass downstream may
 * pair a node of one form with a node of another however alike they look, and
 * states its parent rather than leaving it to be read off the key: a key is an
 * identity that survives a rewrite, so it stops describing where the node sits
 * the moment a subtree is lifted out of another.
 */
export function traceFrame(
  frontier: Atom | Iterable<Atom>,
  options: TraceFrameOptions,
): TraceFrame {
  const atoms = isAtom(frontier) ? [frontier] : [...frontier];
  for (const atom of atoms) {
    if (!isAtom(atom)) throw new TypeError("trace frontier must contain metta Atoms");
  }
  if (atoms.length === 0) {
    // A program whose every call has come off the line. There is nothing left to
    // draw above the belt, and saying so is the point of the frame.
    return { nodes: [], edges: [], viewport: { scale: 1, panX: 0, panY: 0 } };
  }
  const graph = atomToGraph(atoms);
  const keys = graph.pathKeys(options.slots ?? undefined);
  const keyOf = (id: string): string => keys.get(id) as string;
  const headOf = new Map<string, string>();
  const cellFor = new Map<string, string>();
  for (const [index, head] of graph.heads().entries()) {
    const cell = options.slots?.[index] ?? `h${index}`;
    // Depth as DATA: a term is as deep as the program makes it.
    const pending = [head.id];
    while (pending.length > 0) {
      const nodeId = pending.pop() as string;
      headOf.set(nodeId, head.id);
      cellFor.set(nodeId, cell);
      pending.push(...graph.childrenOf(nodeId));
    }
  }
  const scales = options.scales ?? null;
  const scaleOf = new Map<string, number>();
  for (const [nodeId, cell] of cellFor) {
    scaleOf.set(
      nodeId,
      scales === null ? 1 : (scales.get(slotOf(cell)) ?? 1),
    );
  }
  const reserved = options.reserved ?? null;
  const widths = new Map<string, number>();
  for (const node of graph.nodes.values()) {
    const own = nodeWidth(node);
    widths.set(
      node.id,
      (scaleOf.get(node.id) as number) *
        (reserved === null ? own : (reserved.get(keyOf(node.id)) ?? own)),
    );
  }
  if (reserved !== null || scales !== null) {
    // `layout` spends a width only on a leaf, and `scaleOf` is where a width
    // that is not the node's own already enters it, so the reserved slot rides
    // the same hook the size directive does.
    layout(graph, { scaleOf: (node) => (widths.get(node.id) as number) / nodeWidth(node) });
  }
  let heads = graph.heads();
  const focus = options.focus ?? null;
  if (focus !== null) {
    const [offset, count] = focus;
    if (offset < 0 || offset > heads.length || count < 0 || count > heads.length - offset) {
      throw new RangeError(
        `focus (${offset}, ${count}) does not name heads of a ${heads.length}-head frontier`,
      );
    }
    heads = heads.slice(offset, offset + count);
  }
  const marked = new Set(heads.map((head) => head.id));
  const answerHeads = options.answer ? marked : new Set<string>();
  const activeHeads = options.active ? marked : new Set<string>();
  const parents = new Map<string, string>();
  for (const parent of graph.nodes.values()) {
    for (const childId of graph.childrenOf(parent.id)) parents.set(childId, keyOf(parent.id));
  }
  const named = new Set(options.functions ?? []);
  const nodes: TraceNode[] = [];
  for (const node of graph.nodes.values()) {
    let color = colorFor(node);
    let role = nodeRole(node);
    // A name the program writes equations for is a function, which is a thing it
    // can DO rather than a thing it holds. Only a plain symbol is reclassified:
    // an operator or a control form is already drawn as what it is, and the
    // engine's own names do not become functions because a program happens to
    // define one.
    if (role === "symbol" && named.has(node.name)) {
      role = "function";
      color = PALETTE.function;
    }
    const style = ROLE_STYLES[role as NodeRole] ?? ROLE_STYLES.symbol;
    const isAnswer = answerHeads.has(node.id);
    const cell = cellFor.get(node.id)!;
    nodes.push({
      key: keyOf(node.id),
      // Which top-level form this node belongs to. Two forms of a program are
      // independent, so nothing downstream may pair a node of one with a node of
      // another, whatever they look like.
      slot: slotOf(cell),
      // Which HEAD it belongs to, which is finer: one hyperpose call fans into
      // several heads that share its slot, and they are placed separately
      // because they are separate things on screen. For everything else this is
      // the slot.
      cell,
      parent: parents.get(node.id) ?? null,
      at: [...node.at],
      scale: scaleOf.get(node.id) as number,
      leaf: graph.childrenOf(node.id).length === 0,
      x: node.x,
      y: node.y,
      name: node.name,
      kind: node.kind,
      role,
      width: widths.get(node.id) as number,
      text: displayText(node),
      fill: isAnswer ? ANSWER_COLOR : color.fill,
      textColor: isAnswer ? DARK : color.text,
      border: isAnswer ? ANSWER_COLOR : style.border,
      borderOpacity: style.borderOpacity,
      hollow: role === "variable",
      active: activeHeads.has(node.id),
      control: role === "control" || role === "parallel" || role === "async",
      label: isAnswer ? "answer" : "",
    });
  }
  const edges: FrameEdge[] = [];
  // The colour a node is DRAWN, looked up rather than worked out again. The
  // edge used to ask `colorFor`, which reads a node's role off the atom alone
  // and so knows nothing about the two decisions the loop above makes: a plain
  // symbol the program writes equations for is a FUNCTION, and a node holding
  // an answer is the answer colour. Both were therefore invisible in the lines:
  // `fact` is drawn purple and every line leaving it was drawn the grey of a
  // plain symbol, so the blend along the line said the wrong thing about both
  // of its ends [reported 2026-09-06, `fact`].
  const drawn = new Map(nodes.map((node) => [node.key, node.fill] as const));
  // Which head each node's term is in, counted as `held` counts heads, so an
  // argument is found by its head and its path in that head's term.
  const first = focus?.[0] ?? 0;
  const headAt = new Map(graph.heads().map((head, index) => [head.id, index - first] as const));
  const held = new Set((options.held ?? []).map(([head, path]) => `${head}|${path.join(",")}`));
  for (const parent of graph.nodes.values()) {
    const parentKey = keyOf(parent.id);
    const parentColor = drawn.get(parentKey) ?? colorFor(parent).fill;
    for (const childId of graph.childrenOf(parent.id)) {
      const child = graph.nodes.get(childId) as GraphNode;
      const childKey = keyOf(child.id);
      const holds = held.has(`${headAt.get(headOf.get(child.id) as string)}|${child.at.join(",")}`);
      edges.push({
        key: `${parentKey}>${childKey}`,
        a: parentKey,
        b: childKey,
        colorA: parentColor,
        colorB: drawn.get(childKey) ?? colorFor(child).fill,
        ...(holds ? { held: true } : {}),
      });
    }
  }
  return { nodes, edges, viewport: fitViewport(graph, widths, scaleOf) };
}
