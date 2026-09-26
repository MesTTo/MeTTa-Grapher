/**
 * Purpose: build each role's node outline and sample it at equal angles, so two
 *   nodes of different shapes can be morphed point against point.
 * Guarantees: the static drawing and the animation sample through this one
 *   function, so their outlines cannot drift apart.
 *   `outlineHalves` is the box of every outline, and the workspace's hit test
 *   measures a node by it [tested 2026-09-27T06:50:15+10:00:
 *   test/workspace.test.ts "a node is found over its outline and not beside
 *   it, at any scale"].
 * [source: MeTTaScript packages/grapher/src/render.ts]
 */

import { ROLE_STYLES, nodeRole, type NodeRole } from "./color.js";
import { NODE_H, nodeWidth } from "./layout.js";
import type { GraphNode } from "./model.js";

/** A point on a node's outline, relative to the node's own centre. */
export type Point = readonly [number, number];

/** How many segments each rounded corner is drawn with. */
const CORNER_SEG = 6;

function ellipse(halfWidth: number, halfHeight: number): Point[] {
  return Array.from({ length: 24 }, (_unused, index) => [
    halfWidth * Math.cos((2 * Math.PI * index) / 24),
    halfHeight * Math.sin((2 * Math.PI * index) / 24),
  ] as const);
}

function roundedRect(halfWidth: number, halfHeight: number, radius: number): Point[] {
  const bounded = Math.min(radius, halfWidth, halfHeight);
  const corners = [
    [halfWidth - bounded, halfHeight - bounded, 0],
    [-(halfWidth - bounded), halfHeight - bounded, Math.PI / 2],
    [-(halfWidth - bounded), -(halfHeight - bounded), Math.PI],
    [halfWidth - bounded, -(halfHeight - bounded), (3 * Math.PI) / 2],
  ] as const;
  const points: Point[] = [];
  for (const [centreX, centreY, start] of corners) {
    for (let index = 0; index <= CORNER_SEG; index += 1) {
      const angle = start + (index / CORNER_SEG) * (Math.PI / 2);
      points.push([
        centreX + bounded * Math.cos(angle),
        centreY + bounded * Math.sin(angle),
      ] as const);
    }
  }
  return points;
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

/**
 * One role's outline.
 */
function shapePolygon(role: string, width: number, scale = 1): Point[] {
  const { halfWidth, halfHeight } = outlineHalves(width, scale);
  const style = ROLE_STYLES[role as NodeRole] ?? ROLE_STYLES.symbol;
  if (style.shape === "diamond") {
    return [
      [0, -halfHeight],
      [halfWidth, 0],
      [0, halfHeight],
      [-halfWidth, 0],
    ];
  }
  if (style.shape === "hexagon") {
    return [
      [-halfWidth + 6 * scale, -halfHeight],
      [halfWidth - 6 * scale, -halfHeight],
      [halfWidth, 0],
      [halfWidth - 6 * scale, halfHeight],
      [-halfWidth + 6 * scale, halfHeight],
      [-halfWidth, 0],
    ];
  }
  if (style.shape === "pill") return roundedRect(halfWidth, halfHeight, halfHeight);
  if (style.shape === "ellipse") return ellipse(halfWidth, halfHeight);
  if (style.shape === "rounded-tight") return roundedRect(halfWidth, halfHeight, 3 * scale);
  return roundedRect(halfWidth, halfHeight, 5 * scale);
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
  const polygon = shapePolygon(role, width, scale);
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
