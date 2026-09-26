/** Purpose: capture an actual value drawing for binding highlights and transfers.
 * Guarantees: text metrics and subtree geometry come from the rendered frame.
 * Assumes: callers supply the engine's cell and child-index path.
 * [source: https://github.com/ManimCommunity/manim/blob/0e0b14bceabfc8136ea4855fd34ecb51e2fd8d9a/manim/animation/transform.py#L193-L206, Transform.begin at that commit]
 */
import { SITE_SETTINGS, makePrimitive, pill, structuralPath, type Primitive } from "./blocks.js";
import type { Frame } from "./frames.js";
import { sampleShape } from "./shapes.js";

export interface BindingDrawing {
  readonly x: number;
  readonly y: number;
  readonly ink: readonly Primitive[];
}

export function beneath(path: readonly (string | number)[], root: readonly (string | number)[]): boolean {
  return path.length >= root.length && root.every((part, index) => String(part) === String(path[index]));
}

/** Time: O(N + E), space: O(subtree ink), for one frame snapshot. */
export function graphBindingDrawing(frame: Frame, cell: string, path: readonly number[]): BindingDrawing | null {
  const nodes = frame.nodes.filter(node => node.cell === cell && beneath(node.at ?? [], path));
  const root = nodes.find(node => node.at?.length === path.length);
  if (!root) return null;
  const ink: Primitive[] = [];
  const byKey = new Map(nodes.map(node => [node.key, node]));
  for (const edge of frame.edges) {
    const a = byKey.get(edge.a), b = byKey.get(edge.b);
    if (!a || !b) continue;
    const key = `e:${b.at!.slice(path.length).join(".")}`;
    ink.push(makePrimitive({ kind: "path", key, identity: key,
      path: `M ${a.x - root.x} ${a.y - root.y} L ${b.x - root.x} ${b.y - root.y}`,
      fill: "none", stroke: b.fill, strokeWidth: 1.6 }));
  }
  for (const node of nodes) {
    const key = node.at!.slice(path.length).join("."), x = node.x - root.x, y = node.y - root.y;
    const points = sampleShape(node.role, node.width, 40, node.scale ?? 1);
    ink.push(makePrimitive({ kind: "path", key: `b:${key}`, identity: `b:${key}`, tx: x, ty: y,
      path: points.map(([px, py], i) => `${i ? "L" : "M"} ${px} ${py}`).join(" ") + " Z",
      fill: node.hollow ? "none" : node.fill, stroke: node.border, strokeWidth: 1.6 }));
    ink.push(makePrimitive({ kind: "text", key: `t:${key}`, identity: `t:${key}`, x, y,
      text: node.text, size: 12 * (node.scale ?? 1), fill: node.textColor }));
  }
  return { x: root.x, y: root.y, ink };
}

/**
 * One subtree of a block drawing, as the ink a binding carries: every backing
 * and glyph under it, in the order they were drawn, placed from its first
 * glyph.
 *
 * A value that is a bare leaf has a glyph and no backing, so nothing would
 * outline it: its silhouette is the pill it would have as a hole, one unit
 * wider than the glyph as a hole is, drawn without fill or stroke so the value
 * travels as its glyph alone and only the outline pass shows it.
 */
export function blockBindingDrawing(primitives: readonly Primitive[], cell: string, path: readonly number[]): BindingDrawing | null {
  const prefix = [cell, ...path];
  const under = primitives.filter(p => beneath(structuralPath(p.key) ?? [], prefix));
  const inside = under.filter(p => p.kind !== "hit");
  const root = inside.find(p => p.kind === "text");
  if (!root) return null;
  const ink: Primitive[] = inside.map(p => {
    const key = `${p.kind}:${structuralPath(p.key)!.slice(prefix.length).join(".")}`;
    return { ...p, key, identity: key, dataPath: null,
      x: p.x - root.x, y: p.y - root.y, tx: p.tx - root.x, ty: p.ty - root.y };
  });
  const hit = under.find(p => p.kind === "hit" && (structuralPath(p.key) ?? []).length === prefix.length);
  if (hit !== undefined && !inside.some(p => p.kind === "path")) {
    const scale = root.size / SITE_SETTINGS.fontSize;
    const unit = SITE_SETTINGS.unitWidth * scale;
    const { path, ty } = pill(hit.y, hit.w + unit, hit.h, scale);
    ink.unshift(makePrimitive({ kind: "path", key: "path:", identity: "path:", path,
      tx: hit.x - unit / 2 - root.x, ty: ty - root.y, fill: "none", stroke: "none" }));
  }
  return { x: root.x, y: root.y, ink };
}
