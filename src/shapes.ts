/**
 * Purpose: build each role's node outline from its two ends, and sample it at
 *   equal angles so two nodes of different outlines morph point against point;
 *   and find where a line or a curve joining two drawn outlines crosses each,
 *   so nothing drawn between two outlines is drawn inside either.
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
 *   `clipLine` and `clipQuadratic` give the part of a line or a curve between
 *   two outlines that lies outside both, its ends on their borders, for any
 *   outline every ray from its centre leaves once, which every outline built
 *   here is and every sampling of one keeps [tested
 *   2026-09-28T00:31:35+10:00: test/borders.test.ts "a line between two
 *   outlines" and "a curve between two outlines", 3,000 generated node
 *   outlines and blocks sampled about a glyph inside them].
 * [source: MeTTaScript packages/grapher/src/render.ts, sampling an outline at
 *   equal angles from its centre]
 */

import { ROLE_STYLES, nodeRole, type NodeRole } from "./color.js";
import { NODE_H, nodeWidth } from "./layout.js";
import type { GraphNode } from "./model.js";

/** A point on a node's outline, relative to the node's own centre. */
export type Point = readonly [number, number];

/**
 * How finely every drawn outline is sampled: a node's, a travelling token's,
 * a binding drawing's silhouette and the block a route ends on. One count, so
 * any two of them morph point for point.
 */
export const SHAPE_POINTS = 40;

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
export type End =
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
 * An outline by what builds it: the kind of its ends, how far it reaches
 * each way from its centre, the scale its ends are drawn at, and where its
 * centre stands from the point it is drawn about, which is nowhere for a node
 * and the block's centre from the glyph it holds for a block. A handful of
 * numbers where its points are forty, so a drawing that carries one to say
 * what a route to it ends on stays the size it was.
 */
export interface Silhouette {
  readonly end: End;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** One role's outline at a width and a scale, about the node's centre. */
export function nodeSilhouette(role: string, width: number, scale = 1): Silhouette {
  const style = ROLE_STYLES[role as NodeRole] ?? ROLE_STYLES.symbol;
  const end = OUTLINES[style.shape];
  if (end === undefined) throw new RangeError(`no outline is called ${style.shape}`);
  return { end, ...outlineHalves(width, scale), scale, x: 0, y: 0 };
}

/**
 * A rectangle `width` by `height` whose centre stands at `(x, y)`, its
 * corners rounded by `radius`, which is clamped to half the shorter side as a
 * block's backing clamps it, so a box no taller than twice its radius is a
 * stadium.
 */
export function boxSilhouette(width: number, height: number, radius: number, x = 0, y = 0): Silhouette {
  return { end: { kind: "corner", radius }, halfWidth: width / 2, halfHeight: height / 2, scale: 1, x, y };
}

/**
 * A silhouette as the polygon it builds, about the point it is drawn about.
 *
 * The left end is the right end turned half a turn about the centre, which is
 * its mirror image for every end but `slant`, where it is what makes the
 * outline a parallelogram.
 * Time: O(CORNER_SEG) points.
 */
export function silhouettePolygon(silhouette: Silhouette): Point[] {
  const right = rightEnd(silhouette.end, silhouette.halfWidth, silhouette.halfHeight, silhouette.scale);
  const { x, y } = silhouette;
  return [...right, ...right.map(([px, py]): Point => [-px, -py])].map(([px, py]): Point => [px + x, py + y]);
}

/**
 * A silhouette sampled at `SHAPE_POINTS` even angles about the point it is
 * drawn about, which is what a drawing's outline and the line reaching it are
 * drawn from.
 */
export function silhouettePoints(silhouette: Silhouette): Point[] {
  return sampleOutline(silhouettePolygon(silhouette), SHAPE_POINTS);
}

/** One role's outline, as the polygon every drawing of it samples. Time: O(CORNER_SEG) points. */
export function outline(role: string, width: number, scale = 1): Point[] {
  return silhouettePolygon(nodeSilhouette(role, width, scale));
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
 * Where a ray from the centre, heading along `(towardX, towardY)`, leaves a
 * polygon, relative to the centre, trying every side. The centre itself where
 * the heading is no direction or the polygon has no side the ray meets, as a
 * node drawn at no size has none. What an outline is sampled by.
 * Time: O(k) for an outline of k points.
 */
function raycast(polygon: readonly Point[], towardX: number, towardY: number): Point {
  const length = Math.hypot(towardX, towardY);
  if (length === 0) return [0, 0];
  const directionX = towardX / length;
  const directionY = towardY / length;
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

/**
 * Where a ray from the centre, heading along `(towardX, towardY)`, leaves an
 * outline sampled at even angles about that centre, as `sampleOutline` samples
 * it: on the side joining the two samples either side of the heading, found
 * from the heading's angle where `raycast` tries every side. Each sample lies
 * on the ray at its own angle, and so does any blend of two outlines sampled
 * alike, as a node morphing between two is drawn, so between two neighbouring
 * angles the outline's border is the side joining their samples.
 * Time: O(1).
 */
function rim(points: readonly Point[], towardX: number, towardY: number): Point {
  const count = points.length;
  const length = Math.hypot(towardX, towardY);
  if (count === 0 || length === 0) return [0, 0];
  const turn = Math.atan2(towardY, towardX);
  const index = Math.floor(((turn < 0 ? turn + 2 * Math.PI : turn) * count) / (2 * Math.PI)) % count;
  const [firstX, firstY] = points[index] as Point;
  const [secondX, secondY] = points[(index + 1) % count] as Point;
  const directionX = towardX / length;
  const directionY = towardY / length;
  const edgeX = secondX - firstX;
  const edgeY = secondY - firstY;
  const determinant = edgeX * directionY - directionX * edgeY;
  // A side lying along the ray has only its far end on the border.
  if (Math.abs(determinant) < 1e-12) {
    return Math.hypot(firstX, firstY) >= Math.hypot(secondX, secondY) ? [firstX, firstY] : [secondX, secondY];
  }
  const distance = (edgeX * firstY - edgeY * firstX) / determinant;
  return [distance * directionX, distance * directionY];
}

/**
 * Whether a point, given relative to a sampled outline's centre, lies inside
 * it: no further from the centre than the outline is in its direction. The
 * centre is inside every outline.
 * Time: O(1).
 */
function within(points: readonly Point[], x: number, y: number): boolean {
  const [edgeX, edgeY] = rim(points, x, y);
  return x * x + y * y <= edgeX * edgeX + edgeY * edgeY + 1e-9;
}

/**
 * An outline where it is drawn: its centre, and its points sampled at even
 * angles about that centre, as `sampleOutline` samples them and every node,
 * token and drawing is drawn from.
 */
export interface Outlined {
  readonly x: number;
  readonly y: number;
  readonly points: readonly Point[];
}

/**
 * The straight line from one outline's centre to another's, cut to the part
 * outside both, as `[x1, y1, x2, y2]`, or null where the two overlap along it
 * and nothing of it is outside either.
 *
 * An edge ends on the border of each node it joins rather than at its centre,
 * which is how Graphviz draws one unless told not to [source:
 * https://graphviz.org/docs/attrs/headclip/, "If true, the head of an edge is
 * clipped to the boundary of the head node", default true, and `tailclip` the
 * same for its tail] and how Cytoscape.js finds an edge's end,
 * where the line from the centre meets the node's polygon [source:
 * cytoscape/cytoscape.js src/math.mjs `polygonIntersectLine`]. Drawn to the
 * centres, a line showed through every node drawn without a fill, and any
 * line drawn over the nodes crossed their faces [reported 2026-09-27].
 * Time: O(1).
 */
export function clipLine(from: Outlined, to: Outlined): readonly [number, number, number, number] | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  const [leaveX, leaveY] = rim(from.points, dx, dy);
  const [reachX, reachY] = rim(to.points, -dx, -dy);
  const x1 = from.x + leaveX;
  const y1 = from.y + leaveY;
  const x2 = to.x + reachX;
  const y2 = to.y + reachY;
  // Where the outlines overlap along the line, its two ends have passed each other.
  if ((x2 - x1) * dx + (y2 - y1) * dy <= 0) return null;
  return [x1, y1, x2, y2];
}

/** A quadratic curve by its two ends and its control point. */
export interface Quadratic {
  readonly start: Point;
  readonly control: Point;
  readonly end: Point;
}

/** How close two parameters' points come before a cut stops halving, in drawing units. */
const CUT_TOLERANCE = 0.05;

/**
 * How far apart the points a curve is first scanned at lie, in drawing units:
 * a crossing is bracketed between two of them before it is halved, so a curve
 * that grazes an outline twice is cut where it leaves for the last time and
 * enters for the first, and only a graze narrower than this goes unseen.
 */
const SCAN_STEP = 2;

/**
 * The quadratic curve from `from`'s centre through `control` to `to`'s centre,
 * cut to the part outside both outlines, or null where they overlap along it.
 *
 * Each end is found as Graphviz clips a spline to a node, by halving the
 * curve's parameter between a point inside the outline and a point outside
 * until the two are closer than a tolerance [source: graphviz
 * lib/common/splines.c `bezier_clip`, which stops at half a point; this stops
 * at `CUT_TOLERANCE`, since a node here is 22 units tall and is drawn up to
 * several times that]. `bezier_clip` halves the whole curve and so assumes it
 * crosses the outline once; a glyph near the edge of its block puts the point
 * the curve starts from near the outline, where a route leaving at a shallow
 * angle crosses it twice, so the crossing is first bracketed by scanning the
 * curve every `SCAN_STEP`: the last point inside `from` and the first inside
 * `to`. The part kept is the curve between the two cuts, rewritten as a
 * quadratic of its own by blossoming, so it is drawn as the same curve and not
 * an approximation of it [source: the blossom of a quadratic, f(t0, t1) =
 * (1-t0)(1-t1)P0 + ((1-t0)t1 + t0(1-t1))C + t0 t1 P2, Ramshaw, "Blossoms are
 * polar forms", 1989].
 *
 * Time: O(L / SCAN_STEP + log(SCAN_STEP / CUT_TOLERANCE)) for a curve at most
 * L long, each point's test against an outline being O(1).
 */
export function clipQuadratic(from: Outlined, control: Point, to: Outlined): Quadratic | null {
  const [controlX, controlY] = control;
  const at = (t: number): Point => {
    const rest = 1 - t;
    return [
      rest * rest * from.x + 2 * rest * t * controlX + t * t * to.x,
      rest * rest * from.y + 2 * rest * t * controlY + t * t * to.y,
    ];
  };
  const inside = (outlined: Outlined, [x, y]: Point): boolean =>
    within(outlined.points, x - outlined.x, y - outlined.y);
  /** The parameter where the curve crosses `outlined`, `inner` inside it and `outer` outside. */
  const cut = (outlined: Outlined, inner: number, outer: number): number => {
    for (let step = 0; step < 64; step += 1) {
      const [innerX, innerY] = at(inner);
      const [outerX, outerY] = at(outer);
      if (Math.hypot(outerX - innerX, outerY - innerY) <= CUT_TOLERANCE) break;
      const middle = (inner + outer) / 2;
      if (inside(outlined, at(middle))) inner = middle;
      else outer = middle;
    }
    return outer;
  };
  // The control polygon is at least as long as the curve.
  const reach =
    Math.hypot(controlX - from.x, controlY - from.y) + Math.hypot(to.x - controlX, to.y - controlY);
  const samples = Math.max(8, Math.ceil(reach / SCAN_STEP));
  let leaving = 0;
  let entering = samples;
  for (let sample = 0; sample <= samples; sample += 1) {
    const point = at(sample / samples);
    if (sample < entering && inside(to, point)) entering = sample;
    if (inside(from, point)) leaving = sample;
  }
  if (leaving >= entering) return null;
  const first = cut(from, leaving / samples, (leaving + 1) / samples);
  const last = cut(to, entering / samples, (entering - 1) / samples);
  if (last <= first) return null;
  const blossom = (u: number, v: number): Point => {
    const both = (1 - u) * (1 - v);
    const one = (1 - u) * v + u * (1 - v);
    const neither = u * v;
    return [
      both * from.x + one * controlX + neither * to.x,
      both * from.y + one * controlY + neither * to.y,
    ];
  };
  return { start: at(first), control: blossom(first, last), end: at(last) };
}

/**
 * An outline sampled at `count` evenly spaced angles about the point its
 * coordinates are given from, which has to lie inside it where the outline
 * is not one every ray from that point leaves once. Two outlines sampled
 * alike morph point for point.
 * Time: O(count * k) for an outline of k points.
 */
export function sampleOutline(polygon: readonly Point[], count: number): Point[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError("shape point count must be a positive integer");
  }
  return Array.from({ length: count }, (_unused, index) => {
    const angle = (2 * Math.PI * index) / count;
    return raycast(polygon, Math.cos(angle), Math.sin(angle));
  });
}

/** One role and width sampled at evenly spaced angles. */
export function sampleShape(
  role: string,
  width: number,
  count: number,
  scale = 1,
): Point[] {
  return sampleOutline(outline(role, width, scale), count);
}

/** One graph node's boundary, sampled at evenly spaced angles. */
export function shapePoints(node: GraphNode, count: number): Point[] {
  return sampleShape(nodeRole(node), nodeWidth(node), count);
}

/** Sampled points as an SVG polygon attribute. */
export function pointsAttr(points: readonly Point[]): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}
