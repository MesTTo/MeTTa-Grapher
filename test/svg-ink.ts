/**
 * Purpose: inspect every SVG paint operation, independently of either renderer.
 * Guarantees: effective opacity includes every ancestor group, local opacity,
 *   and the fill/stroke channel. Subpixel stroke width and line length
 *   account for paint with vanishing coverage. Definition paint is read in its referenced
 *   context, including mask holes and pattern strokes [source
 *   2026-09-29T22:15:12+10:00: SVG 2, Rendering Model, sections 3.2 and 3.6.1,
 *   https://www.w3.org/TR/2018/CR-SVG2-20181004/render.html].
 * Owns resources: one XML DOM per sample, discarded after its paint is read.
 */
import assert from "node:assert/strict";
import { DOMParser, type Element } from "@xmldom/xmldom";

export interface SvgInk {
  readonly key: string;
  readonly opacity: number;
  readonly tag: string;
  readonly element: Element;
}

const GRAPHICS = new Set(["path", "polygon", "polyline", "rect", "circle", "ellipse", "line", "text"]);
const DEFINITIONS = new Set(["defs", "pattern", "mask", "filter", "clipPath", "style", "title", "desc"]);

/**
 * Every element of some markup, a whole drawing or a fragment of one, in
 * document order, which is the order SVG paints it in [source:
 * https://www.w3.org/TR/SVG2/render.html#PaintersModel], so a check reads an
 * attribute by name whatever order a renderer writes them in.
 * Time: O(M), M the markup's length.
 */
export function painted(markup: string): Element[] {
  const document = new DOMParser({ onError: (level, message) => { throw new Error(`${level}: ${message}`); } })
    .parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, "image/svg+xml");
  return Array.from(document.getElementsByTagName("*"));
}

/** Time/space: O(E + R), elements and referenced paint operations. */
export function svgInk(svg: string): SvgInk[] {
  const document = new DOMParser({ onError: (level, message) => { throw new Error(`${level}: ${message}`); } })
    .parseFromString(svg, "image/svg+xml");
  // xmldom 0.9.12 getElementById traverses the tree on each lookup. Index
  // definitions once so R pattern/mask references cost E + R, not E * R.
  const ids = new Map<string, Element>();
  const elements = document.getElementsByTagName("*");
  for (let i = 0; i < elements.length; i++) {
    const element = elements.item(i)!;
    if (element.hasAttribute("id")) ids.set(element.getAttribute("id")!, element);
  }
  const result: SvgInk[] = [];
  const strengths = new WeakMap<Element, number>();
  const strengthOf = (element: Element): number => {
    const held = strengths.get(element);
    if (held !== undefined) return held;
    let strength = GRAPHICS.has(element.tagName) ? 1 : 0;
    for (let child = element.firstChild; child !== null; child = child.nextSibling)
      if (child.nodeType === 1 && !DEFINITIONS.has((child as Element).tagName)) strength = Math.max(strength, strengthOf(child as Element));
    strength *= Number(element.getAttribute("opacity") ?? 1);
    strengths.set(element, strength);
    return strength;
  };
  const visit = (element: Element, parent: string, scope: string, opacity: number, inherited: Record<string, string>, references: Set<string>): void => {
    const named = element.getAttribute("data-ink");
    const key = named === null ? parent : `${scope}/${named}`;
    const within = named === null ? scope : key;
    const style = { ...inherited };
    for (const name of ["fill", "stroke", "fill-opacity", "stroke-opacity", "stroke-width", "visibility"])
      if (element.hasAttribute(name)) style[name] = element.getAttribute(name)!;
    const strength = opacity * Number(element.getAttribute("opacity") ?? 1);
    if (element.getAttribute("display") === "none" || style.visibility === "hidden") return;
    if (GRAPHICS.has(element.tagName)) {
      for (const channel of ["fill", "stroke"] as const) {
        const color = style[channel] ?? (channel === "fill" ? "black" : "none");
        if (color === "none" || (element.tagName === "line" && channel === "fill")) continue;
        if (channel === "stroke" && Number(style["stroke-width"] ?? 1) === 0) continue;
        // A stroke collapsing to zero width or length has zero coverage even
        // with opaque paint. Include that continuous limit; disappearance at
        // a nonzero opacity and nonzero extent still fails the same oracle.
        const thickness = channel === "stroke" ? Math.min(1, Number(style["stroke-width"] ?? 1)) : 1;
        const length = element.tagName === "line" ? Math.min(1, Math.hypot(
          Number(element.getAttribute("x2") ?? 0) - Number(element.getAttribute("x1") ?? 0),
          Number(element.getAttribute("y2") ?? 0) - Number(element.getAttribute("y1") ?? 0))) : 1;
        const alpha = strength * Number(style[`${channel}-opacity`] ?? 1) * thickness * length;
        const reference = /^url\(#(.+)\)$/.exec(color)?.[1];
        if (reference !== undefined) {
          assert.ok(!references.has(reference), `recursive paint reference ${reference}`);
          const target = ids.get(reference);
          assert.ok(target !== undefined, `missing paint reference ${reference}`);
          children(target, `${key}/${channel}/pattern`, `${key}/${channel}/pattern`, alpha, {}, new Set([...references, reference]));
        } else result.push({ key: `${key}/${channel}`, opacity: alpha, tag: element.tagName, element });
      }
    }
    const mask = /^url\(#(.+)\)$/.exec(element.getAttribute("mask") ?? "")?.[1];
    if (mask !== undefined) {
      const target = ids.get(mask);
      assert.ok(target !== undefined, `missing mask ${mask}`);
      // A mask is observed through the paint using it. White is its identity
      // background, not emitted ink; black holes inherit the masked paint's
      // strength, so removing a mask over already invisible ink is harmless.
      const count = result.length;
      children(target, `${key}/mask`, `${key}/mask`, strength * strengthOf(element) / (Number(element.getAttribute("opacity") ?? 1) || 1), {}, references);
      for (let i = result.length - 1; i >= count; i--)
        if (result[i]!.element.getAttribute("fill") === "white") result.splice(i, 1);
    }
    children(element, key, within, strength, style, references);
  };
  const children = (element: Element, key: string, scope: string, opacity: number, style: Record<string, string>, references: Set<string>): void => {
    const counts = new Map<string, number>();
    for (let child = element.firstChild; child !== null; child = child.nextSibling) {
      if (child.nodeType !== 1) continue;
      const el = child as Element;
      if (DEFINITIONS.has(el.tagName)) continue;
      // Only unnamed furniture uses a DOM position. Dynamic scene objects carry
      // their recorded identity, never a nearest neighbour or a text match.
      const kind = el.getAttribute("class") ?? el.tagName;
      const ordinal = counts.get(kind) ?? 0;
      counts.set(kind, ordinal + 1);
      visit(el, `${key}/${kind}:${ordinal}`, scope, opacity, style, references);
    }
  };
  visit(document.documentElement!, "svg", "", 1, {}, new Set());
  return result;
}

/** Sum separately drawn layers of one recorded paint identity. */
export function inkOpacities(svg: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const ink of svgInk(svg)) result.set(ink.key, (result.get(ink.key) ?? 0) + ink.opacity);
  return result;
}

/**
 * Find jumps rather than treating a small but legitimate fade as a cut.
 * Bisect an appearance/disappearance until it meets zero at SVG precision.
 * For paint present on both sides, refine a change which does not contract
 * when its time interval halves. A continuous ramp contracts; a jump keeps
 * its nonzero size. Sampling the midpoint also sees transient paint whose
 * endpoints are both absent. Only the caller's recorded copy relation may
 * discharge a remaining jump.
 * Time: O(P D log(1/e)), P paint operations, D sampled intervals, e time
 * precision, in the worst case. Samples are shared across all suspect keys.
 */
export function opacityCuts(
  at: (amount: number) => ReadonlyMap<string, number>,
  a: number, before: ReadonlyMap<string, number>,
  b: number, after: ReadonlyMap<string, number>,
  accounted: (key: string, amount: number, before: number, after: number) => boolean = () => false,
): string[] {
  // SVG opacity is serialized to three decimals. Four nested paint weights
  // can contribute four rounding errors; this tolerance covers that error,
  // not a fixed fraction of the strength of the thing disappearing.
  const precision = .004;
  const found: string[] = [];
  const refine = (a: number, before: ReadonlyMap<string, number>, b: number, after: ReadonlyMap<string, number>, keys?: readonly string[]): void => {
    const mid = (a + b) / 2, middle = at(mid);
    const names = keys ?? [...new Set([...before.keys(), ...middle.keys(), ...after.keys()])];
    const suspects = names.filter(key => {
      const values = [before.get(key) ?? 0, middle.get(key) ?? 0, after.get(key) ?? 0];
      return Math.max(...values) - Math.min(...values) > precision;
    });
    if (suspects.length === 0) return;
    if (b - a < 1e-8) {
      for (const key of suspects) {
        const x = before.get(key) ?? 0, y = after.get(key) ?? 0;
        if (!accounted(key, (a + b) / 2, x, y)) found.push(`${key} jumps ${x.toFixed(6)} -> ${y.toFixed(6)} near ${((a + b) / 2).toFixed(9)}`);
      }
      return;
    }
    const left: string[] = [], right: string[] = [];
    for (const key of suspects) {
      const x = before.get(key) ?? 0, y = after.get(key) ?? 0, m = middle.get(key) ?? 0;
      const total = Math.abs(y - x);
      const needs = (u: number, v: number): boolean => Math.abs(u - v) > precision &&
        (Math.min(u, v) <= precision || Math.abs(u - v) > total * .75 + precision);
      if (needs(x, m)) left.push(key);
      if (needs(m, y)) right.push(key);
    }
    if (left.length) refine(a, before, mid, middle, left);
    if (right.length) refine(mid, middle, b, after, right);
  };
  refine(a, before, b, after);
  return found;
}
