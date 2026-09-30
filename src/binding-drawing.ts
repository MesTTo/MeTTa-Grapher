/** Purpose: capture an actual value drawing for binding highlights and transfers.
 * Guarantees: text metrics and subtree geometry come from the rendered frame,
 *   and a node's text keeps its role, so it is set in the face it was drawn in.
 *   A graph drawing's lines run from border to border of the nodes they join,
 *   as the frame's own edges do, so a drawing outlined in yellow crosses no
 *   node's face; and every drawing carries its root's silhouette sampled about
 *   its origin, which is what a route to or from it ends on [tested
 *   2026-09-28T00:31:35+10:00: test/borders.test.ts "a route" and "every
 *   drawing of the catalog"].
 *   A span that is a run of siblings, what a rest pattern takes, is drawn as
 *   its siblings together, each placed under the run by its index there, so a
 *   run and the list it projects to key their items alike, and it is outlined
 *   by the pill round all of them [tested 2026-09-28T10:35:03+10:00:
 *   test/rules.test.ts "a run travels as its siblings together, in both
 *   lanes, and lands as all of them"].
 * Assumes: callers supply the engine's cell and child-index path, and do not
 *   mutate a primitive array or its keys after passing it to a drawing query
 *   [source 2026-09-29T06:45:08+10:00: src/animation.ts: blockPlan,
 *   landedPrimitives and blockDrawingAt replace arrays rather than editing them].
 * Owns resources: a WeakMap retains each path index only while its primitive
 *   array is reachable; no engine or global key cache is retained.
 * [source 2026-09-29T08:20:07+10:00: src/binding-drawing.ts:primitiveIndexes]
 */
import { SITE_SETTINGS, glyphBacking, makePrimitive, pill, roundedRectPath, type Primitive } from "./blocks.js";
import type { Frame, FrameNode } from "./frames.js";
import { NODE_FONT } from "./layout.js";
import {
  SHAPE_POINTS,
  boxSilhouette,
  clipLine,
  labelX,
  nodeSilhouette,
  sampleShape,
  type Point,
  type Silhouette,
} from "./shapes.js";

export interface BindingDrawing {
  readonly x: number;
  readonly y: number;
  readonly ink: readonly Primitive[];
  /**
   * The outer edge of what the root is drawn as, about the origin: the root
   * node's outline in the graph lane, and in the block lane the block round
   * the value, or the pill a bare value would have as a hole. Null where the
   * block has no box to say it by.
   */
  readonly outline: Silhouette | null;
}

export function beneath(path: readonly (string | number)[], root: readonly (string | number)[]): boolean {
  return path.length >= root.length && root.every((part, index) => String(part) === String(path[index]));
}

/**
 * The paths a span covers: the subterm at `path`, or, with a `run`, that many
 * siblings from it, which is what a rest pattern takes; none for a run of
 * none, and none for a run with no parent to stand in.
 * Time: O(r) over the run's r siblings.
 */
export function spanPaths(path: readonly number[], run?: number): (readonly number[])[] {
  if (run === undefined) return [path];
  const first = path.at(-1);
  if (first === undefined) return [];
  return Array.from({ length: run }, (_unused, index) => [...path.slice(0, -1), first + index]);
}

/** Whether a path lies at or under any path a span covers. */
export function beneathSpan(path: readonly (string | number)[], prefix: readonly (string | number)[], root: readonly number[], run?: number): boolean {
  return spanPaths(root, run).some((one) => beneath(path, [...prefix, ...one]));
}

/**
 * Where a path under a span stands in the span's own drawing: under one
 * subterm, below its root; under a run, its sibling's index in the run and
 * then below that sibling, as the list the run projects to places its items.
 */
function spanRelative(at: readonly number[], path: readonly number[], run?: number): readonly number[] {
  if (run === undefined) return at.slice(path.length);
  return [(at[path.length - 1] as number) - (path.at(-1) as number), ...at.slice(path.length)];
}

/**
 * The rounded rectangle a block's path draws, about a point inside it given in
 * the path's own coordinates, as the glyph the block holds is: what a route to
 * or from that glyph ends on. The rectangle round the rows of a backing of
 * several, which holds every row. Null for a path that says no box.
 */
export function blockSilhouette(box: Primitive, aboutX: number, aboutY: number): Silhouette | null {
  if (box.w <= 0 || box.h <= 0) return null;
  return boxSilhouette(box.w, box.h, box.radius, box.tx + box.w / 2 - aboutX, box.ty + box.h / 2 - aboutY);
}

interface IndexedPrimitive {
  readonly primitive: Primitive;
  readonly at: readonly number[];
  readonly order: number;
}

interface PrimitiveBranch {
  readonly children: Map<string, PrimitiveBranch>;
  readonly under: IndexedPrimitive[];
  readonly own: IndexedPrimitive[];
}

const primitiveIndexes = new WeakMap<readonly Primitive[], PrimitiveBranch>();

/**
 * Prefix lookup follows the component trie used by Mnemonist TrieMap.set/get
 * [source 2026-09-29T06:45:08+10:00:
 * https://github.com/Yomguithereal/mnemonist/blob/b92dfa0e61e0032cdcb3718b5a05f46ab41c71d7/trie-map.js].
 * Each prefix also holds its descendants in input order: traversing child maps
 * instead would reorder overlapping ink and lose duplicate primitives.
 * Time and space: O(C + L), C decoded key characters, L path components in the
 * snapshot. A primitive is parsed once and referenced once per ancestor.
 */
function primitiveIndex(primitives: readonly Primitive[]): PrimitiveBranch {
  const existing = primitiveIndexes.get(primitives);
  if (existing !== undefined) return existing;
  const root: PrimitiveBranch = { children: new Map(), under: [], own: [] };
  for (const [order, primitive] of primitives.entries()) {
    const path = primitive.at;
    if (path === null) continue;
    const entry: IndexedPrimitive = { primitive, at: path.slice(1).map(Number), order };
    let node = root;
    for (const component of path) {
      let child = node.children.get(component);
      if (child === undefined) {
        child = { children: new Map(), under: [], own: [] };
        node.children.set(component, child);
      }
      child.under.push(entry);
      node = child;
    }
    node.own.push(entry);
  }
  primitiveIndexes.set(primitives, root);
  return root;
}

/**
 * One span of a graph drawing, as the ink a binding carries: every node under
 * it and every line between two of them, placed from its root node, or for a
 * run from the middle of the box round its sibling roots, which the pill that
 * outlines the run is drawn about.
 * Capturing the rendered source geometry follows Transform.begin
 * [source: https://github.com/ManimCommunity/manim/blob/0e0b14bceabfc8136ea4855fd34ecb51e2fd8d9a/manim/animation/transform.py#L193-L206].
 * Time: O(N + E), space: O(subtree ink), for one frame snapshot.
 */
export function graphBindingDrawing(frame: Frame, cell: string, path: readonly number[], run?: number): BindingDrawing | null {
  const roots = spanPaths(path, run);
  const nodes = frame.nodes.filter(node => node.cell === cell && roots.some((one) => beneath(node.at ?? [], one)));
  const tops = roots.map((one) => nodes.find(node => node.at?.length === one.length && beneath(node.at ?? [], one)));
  if (tops.length === 0 || tops.some((top) => top === undefined)) return null;
  const heads = tops as FrameNode[];
  const outlineOf = (node: FrameNode): Point[] => sampleShape(node.role, node.width, SHAPE_POINTS, node.scale ?? 1);
  let root: { readonly x: number; readonly y: number };
  let outline: Silhouette;
  if (run === undefined) {
    const [only] = heads as [FrameNode];
    root = only;
    outline = nodeSilhouette(only.role, only.width, only.scale ?? 1);
  } else {
    const points = heads.flatMap((node) => outlineOf(node).map(([px, py]): Point => [px + node.x, py + node.y]));
    const left = Math.min(...points.map(([px]) => px)), right = Math.max(...points.map(([px]) => px));
    const top = Math.min(...points.map(([, py]) => py)), bottom = Math.max(...points.map(([, py]) => py));
    root = { x: (left + right) / 2, y: (top + bottom) / 2 };
    outline = boxSilhouette(right - left, bottom - top, (bottom - top) / 2);
  }
  const ink: Primitive[] = [];
  const byKey = new Map(nodes.map(node => [node.key, node]));
  for (const edge of frame.edges) {
    const a = byKey.get(edge.a), b = byKey.get(edge.b);
    if (!a || !b) continue;
    const ends = clipLine(
      { x: a.x - root.x, y: a.y - root.y, points: outlineOf(a) },
      { x: b.x - root.x, y: b.y - root.y, points: outlineOf(b) },
    );
    if (ends === null) continue;
    const key = `e:${spanRelative(b.at!, path, run).join(".")}`;
    ink.push(makePrimitive({ kind: "path", key, identity: key,
      path: `M ${ends[0]} ${ends[1]} L ${ends[2]} ${ends[3]}`,
      fill: "none", stroke: b.fill, strokeWidth: 1.6 }));
  }
  for (const node of nodes) {
    const key = spanRelative(node.at!, path, run).join("."), x = node.x - root.x, y = node.y - root.y;
    const points = outlineOf(node);
    ink.push(makePrimitive({ kind: "path", key: `b:${key}`, identity: `b:${key}`, tx: x, ty: y,
      path: points.map(([px, py], i) => `${i ? "L" : "M"} ${px} ${py}`).join(" ") + " Z",
      fill: node.hollow ? "none" : node.fill, stroke: node.border, strokeWidth: 1.6 }));
    ink.push(makePrimitive({ kind: "text", key: `t:${key}`, identity: `t:${key}`, x: x + labelX(points), y,
      text: node.text, size: NODE_FONT * (node.scale ?? 1), fill: node.textColor, role: node.role }));
  }
  return { x: root.x, y: root.y, ink, outline };
}

/**
 * One span of a block drawing, as the ink a binding carries: every backing
 * and glyph under it, in the order they were drawn, placed from its first
 * glyph.
 *
 * A value that is a bare leaf has a glyph and no backing, so nothing would
 * outline it: its silhouette is the pill it would have as a hole, one unit
 * wider than the glyph as a hole is, filled with the glyph's role background
 * so its colour stays legible while crossing other holes. A run has no
 * backing of its own either, so it is outlined by the pill round its
 * siblings' rooms, from the first one's left edge to the last one's right.
 * After one index build per snapshot, time: O(r*d + k) for a subtree, or
 * O(r*d + k + p log p) to merge r sibling spans in drawing order; d is path
 * depth, p returned primitives and k their output key components and fields.
 * Space per query: O(k + r*d).
 */
export function blockBindingDrawing(primitives: readonly Primitive[], cell: string, path: readonly number[], run?: number): BindingDrawing | null {
  const spans = spanPaths(path, run);
  if (spans.length === 0) return null;
  const index = primitiveIndex(primitives);
  const roots = spans.map((one) => {
    let node = index.children.get(cell);
    for (const part of one) node = node?.children.get(String(part));
    return node;
  });
  const under = roots.length === 1 ? roots[0]?.under ?? [] :
    roots.flatMap((node) => node?.under ?? []).sort((a, b) => a.order - b.order);
  const inside = under.filter(({ primitive }) => primitive.kind !== "hit");
  const root = inside.find(({ primitive }) => primitive.kind === "text")?.primitive;
  if (!root) return null;
  const ink: Primitive[] = inside.map(({ primitive: p, at }) => {
    // Every component of a block key past its cell is a child index.
    const key = `${p.kind}:${spanRelative(at, path, run).join(".")}`;
    // A relative key names no structural path, so the copy carries none.
    return { ...p, key, identity: key, at: null, dataPath: null,
      x: p.x - root.x, y: p.y - root.y, tx: p.tx - root.x, ty: p.ty - root.y };
  });
  const scale = root.size / SITE_SETTINGS.fontSize;
  const unit = SITE_SETTINGS.unitWidth * scale * (root.textScaleX ?? 1);
  // Each root's own room: its backing, or the room the layout gave a bare leaf.
  const rooms = roots.flatMap((node): [number, number, number, number][] => {
    const own = node?.own ?? [];
    const box = own.find(({ primitive }) => primitive.kind === "path")?.primitive;
    if (box !== undefined) return [[box.tx, box.ty, box.tx + box.w, box.ty + box.h]];
    const hit = own.find(({ primitive }) => primitive.kind === "hit")?.primitive;
    return hit === undefined ? [] : [[hit.x - unit / 2, hit.y, hit.x + hit.w + unit / 2, hit.y + hit.h]];
  });
  if (run !== undefined && rooms.length > 0) {
    const left = Math.min(...rooms.map(([x]) => x)), right = Math.max(...rooms.map(([, , x]) => x));
    const top = Math.min(...rooms.map(([, y]) => y)), bottom = Math.max(...rooms.map(([, , , y]) => y));
    // One line of siblings is outlined as a hole of their width is; siblings
    // standing on several rows by the box round every row, its corners a
    // line's.
    const line = pill(top, right - left, bottom - top, scale);
    const { path: outline, ty, height } = bottom - top > line.height
      ? { path: roundedRectPath(right - left, bottom - top, line.height / 2), ty: top, height: bottom - top }
      : line;
    ink.unshift(makePrimitive({ kind: "path", key: "path:", identity: "path:", path: outline,
      tx: left - root.x, ty: ty - root.y, w: right - left, h: height, radius: line.height / 2,
      fill: "none", stroke: "none" }));
  }
  const hit = under.find(({ primitive, at }) => primitive.kind === "hit" && at.length === path.length)?.primitive;
  if (run === undefined && hit !== undefined && !inside.some(({ primitive }) => primitive.kind === "path")) {
    const { path, ty, height } = pill(hit.y, hit.w + unit, hit.h, scale);
    ink.unshift(makePrimitive({ kind: "path", key: "path:", identity: "path:", path,
      tx: hit.x - unit / 2 - root.x, ty: ty - root.y, w: hit.w + unit, h: height, radius: height / 2,
      fill: glyphBacking(root), stroke: "none" }));
    for (let i = 1; i < ink.length; i++) if (ink[i]!.kind === "text") ink[i] = { ...ink[i]!, backing: glyphBacking(root) };
  }
  // The outermost path is the root's own block, or the pill just added, both
  // keyed by the empty path under the root; the glyph the drawing is placed
  // from lies inside it, so the silhouette can be sampled about the glyph.
  const silhouette = ink.find(p => p.key === "path:");
  return { x: root.x, y: root.y, ink, outline: silhouette === undefined ? null : blockSilhouette(silhouette, 0, 0) };
}
