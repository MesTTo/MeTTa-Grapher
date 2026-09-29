/**
 * Purpose: interpolate the native block renderer's closed contours even when
 *   their line and cubic segment counts differ.
 * Assumes: one absolute M/L/C/Z contour, as src/blocks.ts pathOf and spacePath
 *   emit [source 2026-09-29T22:14:46+10:00: src/blocks.ts pathOf and spacePath].
 * Guarantees: subdivision preserves each endpoint curve, and sampling has no
 *   mutable timeline state [source 2026-09-29T22:14:46+10:00: de Casteljau in
 *   https://github.com/pbeshai/d3-interpolate-path/blob/293005eccefffaeff7b132a7c49ebd6f5e187c0f/src/split.js].
 * Fails when: a path uses another grammar or an empty contour; RangeError
 *   exposes a renderer contract violation instead of snapping the shape
 *   [source 2026-09-29T22:14:46+10:00: src/morph-path.ts curves].
 */
import type { Point } from "./shapes.js";
type Curve = readonly [Point, Point, Point, Point];
const TOKEN = /[MLCZ]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const line = (a: Point, b: Point): Curve => [a, mix(a, b, 1 / 3), mix(a, b, 2 / 3), b];

/** Read only the grammar the native generators own; line elevation is exact. */
function curves(path: string): Curve[] {
  const tokens = path.match(TOKEN) ?? [];
  if (path.replace(TOKEN, "").trim() !== "" || tokens[0] !== "M" || tokens.at(-1) !== "Z") {
    throw new RangeError("block contour must be one closed absolute M/L/C/Z path");
  }
  let at = 1;
  const point = (): Point => {
    const p: Point = [Number(tokens[at++]), Number(tokens[at++])];
    if (!p.every(Number.isFinite)) throw new RangeError("block contour has an incomplete coordinate pair");
    return p;
  };
  const first = point();
  let from = first;
  const result: Curve[] = [];
  while (at < tokens.length - 1) {
    const command = tokens[at++];
    let curve: Curve;
    if (command === "L") curve = line(from, point());
    else if (command === "C") curve = [from, point(), point(), point()];
    else throw new RangeError(`unsupported block contour command ${command}`);
    result.push(curve); from = curve[3];
  }
  if (from[0] !== first[0] || from[1] !== first[1]) result.push(line(from, first));
  if (result.length === 0 || at !== tokens.length - 1) throw new RangeError("block contour has no complete segments");
  // Both generators wind clockwise. Start at the leftmost of their top
  // vertices so a multirow backing and a pill agree on the contour seam.
  let start = 0;
  for (let i = 1; i < result.length; i++) {
    const a = result[i]![0], b = result[start]![0];
    if (a[1] < b[1] || a[1] === b[1] && a[0] < b[0]) start = i;
  }
  return [...result.slice(start), ...result.slice(0, start)];
}

/** Split cubic control polygons without approximating their curve. */
function split(curve: Curve, t: number): readonly [Curve, Curve] {
  const [a, b, c, d] = curve;
  const ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t);
  const abc = mix(ab, bc, t), bcd = mix(bc, cd, t), middle = mix(abc, bcd, t);
  return [[a, ab, abc, middle], [middle, bcd, cd, d]];
}

/** Distribute target segments over the original ones, retaining every join.
 * The extend/split construction follows d3-interpolate-path at the pinned
 * revision above. Time/space: O(n), n the requested segment count.
 */
function extended(source: readonly Curve[], count: number): Curve[] {
  return source.flatMap((curve, i) => {
    const parts = Math.ceil((i + 1) * count / source.length) - Math.ceil(i * count / source.length);
    const output: Curve[] = [];
    let rest = curve;
    for (let left = parts; left > 1; left--) {
      const divided = split(rest, 1 / left);
      output.push(divided[0]); rest = divided[1];
    }
    output.push(rest);
    return output;
  });
}

/** Time/space: O(a + b) control points for the two native contours. */
export function morphPath(before: string, after: string, amount: number): string {
  if (amount === 0) return before;
  if (amount === 1) return after;
  const from = curves(before), to = curves(after), count = Math.max(from.length, to.length);
  const first = extended(from, count), second = extended(to, count);
  const start = mix(first[0]![0], second[0]![0], amount);
  return `M ${start.join(" ")}` + first.map((curve, i) =>
    " C " + curve.slice(1).map((point, j) => mix(point, second[i]![j + 1]!, amount).join(" ")).join(" ")).join("") + " Z";
}
