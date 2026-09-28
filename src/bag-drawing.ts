/**
 * Purpose: resolve a run's bag events and draw the same verdict, witness and
 *   birth marks in both lanes and the key.
 * Guarantees: one sampled clock governs every member of a verdict or fork;
 *   motion is a function of the two frames, so seeking is repeatable. SVG
 *   reduced-motion styling removes shaking while retaining the marks
 *   [source 2026-09-29T00:12:20+10:00: `bagMotion`, `bagDefs` and `bagWrap`].
 * Decides: check, broken equality and cross distinguish verdicts as well as
 *   colour; a shared hatch and a raised shadow distinguish newborn alternatives.
 */
import { ANSWER_COLOR, CANVAS_BG, PALETTE, PLAIN_FACE } from "./color.js";
import type { Bounds } from "./field.js";
import type { AtomPath, CandidateVerdict, ReductionFrame } from "./reduce-model.js";
import { cellsOf, storedCell } from "./regions.js";
import { escapeAttr } from "./svg.js";
import { faceAttributes } from "./typefaces.js";

export interface BagFrame {
  readonly verdicts: readonly { readonly cell: string; readonly kind: CandidateVerdict["kind"]; readonly witnesses: readonly AtomPath[]; readonly query?: number }[];
  readonly born: readonly { readonly cell: string; readonly from: string; readonly at: AtomPath }[];
  readonly queries?: readonly { readonly cell: string; readonly at: AtomPath; readonly query: number }[];
}

/** Resolve relative heads once, retaining the stored occurrence and parent. */
export function bagFrame(before: ReductionFrame | undefined, frame: ReductionFrame): BagFrame | undefined {
  if (frame.verdicts.length === 0 && frame.born.length === 0) return undefined;
  const cells = cellsOf(frame), previous = before === undefined ? [] : cellsOf(before);
  const offset = frame.focus?.[0] ?? 0, was = before?.focus?.[0] ?? 0;
  const patternKey = (one: CandidateVerdict & { head: number }): string => JSON.stringify([one.head, one.pattern]);
  const patterns = [...new Map(frame.verdicts.map(one => [patternKey(one), one])).values()];
  const numbers = new Map(patterns.map((one, index) => [patternKey(one), index + 1]));
  return {
    verdicts: frame.verdicts.flatMap(one => {
      const cell = storedCell(frame, one.atom);
      return cell === null ? [] : [{ cell, kind: one.kind, witnesses: one.witnesses,
        ...(patterns.length > 1 ? { query: numbers.get(patternKey(one))! } : {}) }];
    }),
    born: frame.born.map(one => {
      const cell = cells[offset + one.head], from = previous[was + one.from];
      if (cell === undefined || from === undefined) throw new RangeError("a bag birth must name its child and preceding parent");
      return { cell, from, at: one.at };
    }),
    ...(patterns.length > 1 ? { queries: patterns.map(one => {
      const cell = cells[offset + one.head];
      if (cell === undefined) throw new RangeError("a match verdict must name its query head");
      return { cell, at: one.pattern, query: numbers.get(patternKey(one))! };
    }) } : {}),
  };
}

export type BagKind = CandidateVerdict["kind"] | "born" | "query";
export const BAG_COLORS: Readonly<Record<BagKind, string>> = {
  taken: PALETTE.paren.fill,
  near: PALETTE.control.fill,
  refused: ANSWER_COLOR,
  born: PALETTE.parallel.fill,
  query: PALETTE.symbol.text,
};

export interface BagMotion {
  readonly cell: string;
  readonly kind: BagKind;
  readonly strength: number;
  /** In glyph-height units: scale is supplied by each lane's geometry. */
  readonly lift: number;
  readonly shake: number;
  readonly witnesses: readonly AtomPath[];
  readonly query?: number;
  readonly at?: AtomPath;
  readonly ordinal?: number;
  readonly siblings?: number;
}

/** Time/space: O(V + B), verdicts and births in the two frames. */
export function bagMotion(before: BagFrame | undefined, after: BagFrame | undefined, amount: number): BagMotion[] {
  const found = new Map<string, BagMotion>();
  const keep = (one: BagMotion): void => {
    const key = JSON.stringify([one.cell, one.kind, one.query, one.at]);
    const previous = found.get(key);
    const strength = (previous?.strength ?? 0) + one.strength;
    found.set(key, { ...one, strength, lift: one.kind === "born" ? 0.32 * strength : 0 });
  };
  const add = (frame: BagFrame | undefined, strength: number, entering: boolean): void => {
    for (const one of frame?.verdicts ?? []) {
      const shake = entering && one.kind !== "taken" ? 0.14 * Math.sin(6 * Math.PI * amount) * Math.sin(Math.PI * amount) : 0;
      keep({ ...one, strength, shake, lift: 0 });
    }
    for (const one of frame?.queries ?? []) keep({ ...one, kind: "query", strength, shake: 0, lift: 0, witnesses: [] });
    for (const one of frame?.born ?? []) keep({
      cell: one.cell, kind: "born", strength, lift: 0.32 * strength, shake: 0, witnesses: [],
    });
  };
  add(before, 1 - amount, false);
  add(after, amount, true);
  const visible = [...found.values()].filter(one => one.strength > 0);
  const cells = new Map<string, { shake: number; lift: number; queries: Map<number | undefined, number> }>();
  for (const one of visible) {
    const cell = cells.get(one.cell) ?? { shake: 0, lift: 0, queries: new Map<number | undefined, number>() };
    if (Math.abs(one.shake) > Math.abs(cell.shake)) cell.shake = one.shake;
    cell.lift = Math.max(cell.lift, one.lift);
    if (one.kind !== "born" && one.kind !== "query" && !cell.queries.has(one.query)) cell.queries.set(one.query, cell.queries.size);
    cells.set(one.cell, cell);
  }
  return visible.map(one => {
    const cell = cells.get(one.cell)!;
    return { ...one, shake: cell.shake, lift: cell.lift,
      ...(cell.queries.size > 1 && one.kind !== "query" ? { ordinal: cell.queries.get(one.query)!, siblings: cell.queries.size } : {}) };
  });
}

/** A lane's actual silhouette and location in its atom, in stage coordinates. */
export interface BagShape {
  readonly key: string;
  readonly path: string;
  readonly x: number;
  readonly y: number;
  readonly bounds: Bounds;
  readonly at: AtomPath;
  /** Nested block backings locate witnesses; only the outer backing wears a hatch. */
  readonly surface: boolean;
}

export interface BagDrawing extends BagMotion {
  readonly shapes: readonly BagShape[];
  readonly unit: number;
}

const number = (n: number): string => n.toFixed(3);

/** A common hatch, with SVG transforms preserved in flat exports. */
export function bagDefs(prefix = ""): string {
  return `<pattern id="${escapeAttr(prefix)}mg-bag-hatch" width="7" height="7" patternUnits="userSpaceOnUse">` +
    `<path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" fill="none" stroke="${BAG_COLORS.born}" stroke-width="1.35"/></pattern>` +
    `<filter id="${escapeAttr(prefix)}mg-bag-glow" x="-35%" y="-50%" width="170%" height="200%"><feGaussianBlur stdDeviation="1.5"/></filter>` +
    `<style>@media (prefers-reduced-motion: reduce) { .mg-verdict-shake { transform: none; } }</style>`;
}

/** All ink of a candidate shares this transform, including edges and witnesses. */
export function bagWrap(body: string, drawing: BagDrawing | undefined): string {
  if (drawing === undefined || drawing.shake === 0) return body;
  return `<g class="mg-verdict-shake" data-cell="${escapeAttr(drawing.cell)}" transform="translate(${number(drawing.shake * drawing.unit)} 0)">${body}</g>`;
}

/** The same three marks accompany their colours in the scene and the key. */
export function verdictMark(kind: BagKind): string {
  if (kind === "taken") return "M-3 0L-1 2L3 -2";
  if (kind === "near") return "M-3 -1L3 -1M-3 2L3 2M2 -4L-2 4";
  if (kind === "refused") return "M-2.7 -2.7L2.7 2.7M2.7 -2.7L-2.7 2.7";
  if (kind === "query") return "";
  return "M-3 -2L1 -2L1 2L-3 2ZM-1 -4L3 -4L3 0";
}

/** Time: O(S + W*S) for silhouettes and witness paths; output is O(S + W). */
export function bagLayers(drawings: readonly BagDrawing[], prefix = ""): { under: string; over: string } {
  const under: string[] = [], over: string[] = [];
  for (const one of drawings) {
    if (one.shapes.length === 0) continue;
    const color = BAG_COLORS[one.kind], scale = one.unit / 28;
    const surfaces = one.kind === "query"
      ? one.shapes.filter(shape => shape.at.join() === (one.at ?? []).join())
      : one.shapes.filter(shape => shape.surface);
    if (surfaces.length === 0) continue;
    const outline = (shape: BagShape, attributes: string, dx = 0, dy = 0): string => {
      const path = `<path d="${escapeAttr(shape.path)}" transform="translate(${number(shape.x + dx)} ${number(shape.y + dy)})" ${attributes}/>`;
      if (one.siblings === undefined) return path;
      // Nested viewports clip in both Chrome and resvg. Normalized pathLength
      // dashes do not survive resvg 2.6.2 [tested 2026-09-29T00:23:22+10:00:
      // test/bag-drawing.test.ts, "opposite judgments retain separate colours"]
      // so the portions use the same viewport clipping as side-by-side export.
      const [left, top, right, bottom] = shape.bounds, ordinal = one.ordinal ?? 0;
      const pad = 4 * scale, width = (right - left) / one.siblings;
      const x = left + ordinal * width - (ordinal === 0 ? pad : 0);
      const clippedWidth = width + (ordinal === 0 ? pad : 0) + (ordinal + 1 === one.siblings ? pad : 0);
      const y = top - pad, height = bottom - top + pad * 2;
      return `<svg class="mg-verdict-segment" x="${number(x)}" y="${number(y)}" width="${number(clippedWidth)}" height="${number(height)}" viewBox="${number(x)} ${number(y)} ${number(clippedWidth)} ${number(height)}" overflow="hidden">${path}</svg>`;
    };
    if (one.kind === "born") {
      under.push(`<g class="mg-bag-shadow" pointer-events="none" opacity="${number(0.32 * one.strength)}">` +
        surfaces.map(shape => outline(shape, 'fill="#000000"', 2 * scale, one.lift * one.unit + 3 * scale)).join("") + "</g>");
    } else if (one.kind !== "query") {
      under.push(bagWrap(`<g class="mg-verdict-glow" pointer-events="none" opacity="${number(0.55 * one.strength)}" filter="url(#${escapeAttr(prefix)}mg-bag-glow)">` +
        surfaces.map(shape => outline(shape, `fill="none" stroke="${color}" stroke-width="${number(4 * scale)}"`)).join("") + "</g>", one));
    }
    const ink: string[] = [
      `<g class="mg-bag-${one.kind}" pointer-events="none" data-cell="${escapeAttr(one.cell)}"${one.query === undefined ? "" : ` data-query="${one.query}"`} data-strength="${number(one.strength)}" opacity="${number(one.strength)}">`,
      `<title>${one.kind === "query" ? `Pattern ${one.query}` : one.kind === "near" ? "Near miss: repeated-variable constraint" : one.kind === "born" ? "Alternative born with its siblings" : one.kind === "taken" ? "Taken by the pattern" : "Refused at the marked part"}</title>`,
    ];
    for (const shape of one.kind === "query" ? [] : surfaces) {
      ink.push(outline(shape, `fill="${one.kind === "born" ? `url(#${escapeAttr(prefix)}mg-bag-hatch)` : "none"}" ` +
        `fill-opacity="0.42" stroke="${color}" stroke-width="${number(1.8 * scale)}" stroke-linejoin="round"`));
    }
    const left = Math.min(...surfaces.map(shape => shape.bounds[0]));
    const top = Math.min(...surfaces.map(shape => shape.bounds[1]));
    const badgeX = left + (one.siblings === undefined ? -5 : 20 * (one.ordinal ?? 0)) * scale;
    const badgeY = top + (one.siblings === undefined ? 3 : -8) * scale;
    ink.push(`<g class="mg-verdict-mark" transform="translate(${number(badgeX)} ${number(badgeY)}) scale(${number(scale)})">` +
      `<circle r="6" fill="${CANVAS_BG}" stroke="${color}" stroke-width="1.4"/>` +
      (one.kind === "query" ? "" : `<path d="${verdictMark(one.kind)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`) +
      (one.query === undefined ? "" : `<text x="${one.kind === "query" ? 0 : 9}" y="0" fill="${color}" font-size="9" text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${one.query}</text>`) + "</g>");
    const witnesses = one.witnesses.flatMap(at => {
      const equal = (path: AtomPath): BagShape | undefined => one.shapes.find(shape => shape.at.join() === path.join());
      // The graph lane folds a symbolic head (child zero) into its expression.
      const shape = equal(at) ?? (at.at(-1) === 0 ? equal(at.slice(0, -1)) : undefined);
      return shape === undefined ? [] : [{ shape, at }];
    });
    const points: [number, number][] = [];
    for (const { shape, at } of witnesses) {
      const [left, , right, bottom] = shape.bounds;
      const x = (left + right) / 2, y = bottom + 3 * scale;
      points.push([x, y]);
      ink.push(`<g class="mg-match-witness" data-path="${at.join(".")}" stroke="${color}" fill="none" stroke-width="${number(2 * scale)}">` +
        `<path d="M${number(left)} ${number(y)}H${number(right)}"/>` +
        (one.kind === "refused" ? `<path d="M${number(x - 3 * scale)} ${number(y + 2 * scale)}l${number(6 * scale)} ${number(6 * scale)}m0 ${number(-6 * scale)}l${number(-6 * scale)} ${number(6 * scale)}"/>` :
          `<circle cx="${number(x)}" cy="${number(y)}" r="${number(2.5 * scale)}" fill="${CANVAS_BG}"/>`) + "</g>");
    }
    if (one.kind === "near") for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1]!, [a, b] = points[i]!;
      const below = Math.max(y, b) + 8 * scale;
      ink.push(`<path class="mg-match-tie" d="M${number(x)} ${number(y)}C${number(x)} ${number(below)} ${number(a)} ${number(below)} ${number(a)} ${number(b)}" ` +
        `fill="none" stroke="${color}" stroke-width="${number(1.4 * scale)}" stroke-dasharray="${number(3 * scale)} ${number(2 * scale)}"/>`);
    }
    ink.push("</g>");
    over.push(bagWrap(ink.join(""), one));
  }
  return { under: under.join(""), over: over.join("") };
}
