/**
 * Purpose: build each role's node outline from its two ends, and sample it at
 *   equal angles so two nodes of different outlines morph point against point.
 * Guarantees: the static drawing, the animation and the key draw every outline
 *   from `outline`, so they cannot drift apart [source
 *   2026-09-27T18:38:00+10:00: src/graph.ts `shapeOf`, `sampleShape` below,
 *   src/legend.ts `sample`]. Every outline holds its whole label, however
 *   long and at any scale, inside the box `outlineHalves` gives it
 *   [tested 2026-09-27T18:22:26+10:00: test/outlines.test.ts, 2,000
 *   generated roles, label lengths and scales], and the workspace's hit test
 *   measures a node by that box [tested 2026-09-27T06:50:15+10:00:
 *   test/workspace.test.ts "a node is found over its outline and not beside
 *   it, at any scale"].
 * [source: MeTTaScript packages/grapher/src/render.ts, sampling an outline at
 *   equal angles from its centre]
 */

import { ROLE_STYLES, nodeRole, type NodeRole } from "./color.js";
import { NODE_H, nodeWidth } from "./layout.js";
import type { GraphNode } from "./model.js";

/** A point on a node's outline, relative to the node's own centre. */
export type Point = readonly [number, number];

/** How many segments each rounded corner is drawn with. */
const CORNER_SEG = 6;

/**
 * How an outline's ends meet its flat top and bottom, in units at scale 1.
 *
 * An end is as tall as the node and no wider than the node's height makes it,
 * whatever the label, so a long label lengthens only the flat middle and a short
 * one still shows the end's shape. That is how Blockly's Zelos renderer draws a
 * hexagonal block, each point half the block's height wide however long its
 * text [source: RaspberryPiFoundation/blockly
 * packages/blockly/core/renderers/zelos/constants.ts `makeHexagonal`], and
 * what a diamond did not do: its sides ran to the label's ends, so
 * `get-metatype` flattened it to a sliver its own label overflowed. An
 * ellipse did the same more slowly, a name longer than nine cells reaching
 * past it at the label's corners.
 *
 * - `corner`: square ends, their corners rounded by `radius`; half the node's
 *   height rounds each end into a half disc.
 * - `oval`: each end is half an ellipse `reach` wide, so a node no wider than
 *   two ends is one whole ellipse.
 * - `chamfer`: square ends, their corners cut off at 45 degrees by `cut`.
 * - `point`: each end comes to a point at mid-height, `depth` beyond the flat.
 * - `notch`: a V `depth` deep is cut into each end, as a ribbon's is.
 * - `slant`: the ends lean, the top reaching `lean` further right than the
 *   bottom, so the outline is a parallelogram.
 *
 * Each depth leaves the label clear: the label is `PAD_X / 2` = 6 in from each
 * end and about 6 above and below the middle, and a point 9 deep crosses 6
 * above the middle 4.9 in from the end, a notch 5 deep reaches 5 in, a lean of 6
 * reaches 4.6 in at the label's corner, an oval 16 wide 2.6 in, and a cut of
 * 6 is above it.
 */
type End =
  | { readonly kind: "corner"; readonly radius: number }
  | { readonly kind: "oval"; readonly reach: number }
  | { readonly kind: "chamfer"; readonly cut: number }
  | { readonly kind: "point"; readonly depth: number }
  | { readonly kind: "notch"; readonly depth: number }
  | { readonly kind: "slant"; readonly lean: number };

/** Every outline a role can be drawn with, by the name `ROLE_STYLES` gives it. */
const OUTLINES: Readonly<Record<string, End>> = {
  oval: { kind: "oval", reach: 16 },
  pill: { kind: "corner", radius: NODE_H / 2 },
  rounded: { kind: "corner", radius: 5 },
  "rounded-tight": { kind: "corner", radius: 3 },
  square: { kind: "corner", radius: 0 },
  pointed: { kind: "point", depth: 9 },
  chamfered: { kind: "chamfer", cut: 6 },
  notched: { kind: "notch", depth: 5 },
  slanted: { kind: "slant", lean: 6 },
};

/**
 * The right end of an outline, from where it leaves the top to where it meets
 * the bottom. Every end reaches no further in than half the width, a notch no
 * further than a quarter, so the centre stays inside and every ray from it
 * leaves the outline once.
 */
function rightEnd(end: End, halfWidth: number, halfHeight: number, scale: number): Point[] {
  if (end.kind === "corner") {
    const radius = Math.min(end.radius * scale, halfWidth, halfHeight);
    if (radius === 0) return [[halfWidth, -halfHeight], [halfWidth, halfHeight]];
    const points: Point[] = [];
    for (const [centreY, start] of [[-halfHeight + radius, -Math.PI / 2], [halfHeight - radius, 0]] as const) {
      for (let index = 0; index <= CORNER_SEG; index += 1) {
        const angle = start + (index / CORNER_SEG) * (Math.PI / 2);
        points.push([halfWidth - radius + radius * Math.cos(angle), centreY + radius * Math.sin(angle)]);
      }
    }
    return points;
  }
  if (end.kind === "oval") {
    const reach = Math.min(end.reach * scale, halfWidth);
    return Array.from({ length: 2 * CORNER_SEG + 1 }, (_unused, index): Point => {
      const angle = -Math.PI / 2 + (index / (2 * CORNER_SEG)) * Math.PI;
      return [halfWidth - reach + reach * Math.cos(angle), halfHeight * Math.sin(angle)];
    });
  }
  if (end.kind === "chamfer") {
    const cut = Math.min(end.cut * scale, halfWidth, halfHeight);
    return [[halfWidth - cut, -halfHeight], [halfWidth, -halfHeight + cut], [halfWidth, halfHeight - cut], [halfWidth - cut, halfHeight]];
  }
  if (end.kind === "point") {
    const depth = Math.min(end.depth * scale, halfWidth);
    return [[halfWidth - depth, -halfHeight], [halfWidth, 0], [halfWidth - depth, halfHeight]];
  }
  if (end.kind === "notch") {
    const depth = Math.min(end.depth * scale, halfWidth / 2);
    return [[halfWidth, -halfHeight], [halfWidth - depth, 0], [halfWidth, halfHeight]];
  }
  const lean = Math.min(end.lean * scale, halfWidth);
  return [[halfWidth, -halfHeight], [halfWidth - lean, halfHeight]];
}

/**
 * One role's outline, as the polygon every drawing of it samples.
 *
 * The left end is the right end turned half a turn about the centre, which is
 * its mirror image for every end but `slant`, where it is what makes the
 * outline a parallelogram.
 * Time: O(CORNER_SEG) points.
 */
export function outline(role: string, width: number, scale = 1): Point[] {
  const { halfWidth, halfHeight } = outlineHalves(width, scale);
  const style = ROLE_STYLES[role as NodeRole] ?? ROLE_STYLES.symbol;
  const end = OUTLINES[style.shape];
  if (end === undefined) throw new RangeError(`no outline is called ${style.shape}`);
  const right = rightEnd(end, halfWidth, halfHeight, scale);
  return [...right, ...right.map(([x, y]): Point => [-x, -y])];
}

/**
 * How far a node's outline reaches from its centre, which is the box every
 * role's outline fills.
 *
 * `width` is the width the node is drawn at, its scale already in it: a layout
 * spends a scaled node's own width times its scale. `scale` sizes the rest, so
 * a form drawn smaller than another is smaller in both directions.
 */
export function outlineHalves(width: number, scale = 1): { readonly halfWidth: number; readonly halfHeight: number } {
  return { halfWidth: width / 2, halfHeight: (scale * NODE_H) / 2 };
}

/** Where a ray from the centre at `angle` leaves the outline. */
function raycast(polygon: readonly Point[], angle: number): Point {
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  let best = Infinity;
  let hit: Point = [0, 0];
  for (let index = 0; index < polygon.length; index += 1) {
    const first = polygon[index] as Point;
    const second = polygon[(index + 1) % polygon.length] as Point;
    const edgeX = second[0] - first[0];
    const edgeY = second[1] - first[1];
    const determinant = edgeX * directionY - directionX * edgeY;
    if (Math.abs(determinant) < 1e-9) continue;
    const distance = (edgeX * first[1] - edgeY * first[0]) / determinant;
    const position = (directionX * first[1] - directionY * first[0]) / determinant;
    if (distance > 0 && position >= -1e-6 && position <= 1 + 1e-6 && distance < best) {
      best = distance;
      hit = [distance * directionX, distance * directionY];
    }
  }
  return hit;
}

/** One role and width sampled at evenly spaced angles. */
export function sampleShape(
  role: string,
  width: number,
  count: number,
  scale = 1,
): Point[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError("shape point count must be a positive integer");
  }
  const polygon = outline(role, width, scale);
  return Array.from({ length: count }, (_unused, index) =>
    raycast(polygon, (2 * Math.PI * index) / count),
  );
}

/** One graph node's boundary, sampled at evenly spaced angles. */
export function shapePoints(node: GraphNode, count: number): Point[] {
  return sampleShape(nodeRole(node), nodeWidth(node), count);
}

/** Sampled points as an SVG polygon attribute. */
export function pointsAttr(points: readonly Point[]): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}
