/**
 * Purpose: resolve a run's bag events and draw the same verdict, witness and
 *   birth marks in both lanes and the key, including a rule instance's birth
 *   from its stored equation.
 * Guarantees: one sampled clock governs every member of a verdict or fork;
 *   motion is a function of the two frames, so seeking is repeatable. SVG
 *   reduced-motion styling removes shaking while retaining the marks
 *   [source 2026-09-29T00:12:20+10:00: `bagMotion`, `bagDefs` and `bagWrap`].
 *   Every silhouette, shadow, witness and lettering mask inherits its
 *   source ink's opacity. A faint source cannot produce an opaque projection
 *   [source 2026-09-29T22:51:49+10:00: `bagLayers`, `BagShape.opacity`].
 *   A firing copy shares the bag's lift and shadow, with one strength peak
 *   and exact resting endpoints [source 2026-09-29T18:41:54+10:00:
 *   `bagCopies`, `firingStrength` and `bagMotion`].
 *   The source holds halfway to active through lift and flight, then releases
 *   after arrival, independently of the copy's birth clock [source
 *   2026-09-29T23:44:00+10:00: `firingLights`, record `rule-firing-holds`].
 *   `bagLayers` measures the envelope alongside its SVG, including badges,
 *   shadows, numbered judgments and witnesses [tested
 *   2026-09-29T02:35:50+10:00: test/bag-camera.test.ts, 40 generated cases
 *   across five mark kinds, checked against resvg vector bounds and pixels].
 * Decides: check, broken equality and cross distinguish verdicts as well as
 *   colour; a shared hatch and a raised shadow distinguish newborn alternatives.
 */
import { ANSWER_COLOR, CANVAS_BG, PALETTE, PLAIN_FACE } from "./color.js";
import type { Bounds } from "./field.js";
import type { AtomPath, CandidateVerdict, ReductionFrame } from "./reduce-model.js";
import { cellsOf, instancesOf, storedCell } from "./regions.js";
import { escapeAttr, inkKey } from "./svg.js";
import { ADVANCE, faceAttributes } from "./typefaces.js";

export interface BagFrame {
  readonly verdicts: readonly { readonly cell: string; readonly kind: CandidateVerdict["kind"]; readonly witnesses: readonly AtomPath[]; readonly query?: number }[];
  readonly born: readonly { readonly cell: string; readonly from: string; readonly at: AtomPath }[];
  /** A rule copy is born and lands within this step; it is not a bag member. */
  readonly fired?: readonly { readonly cell: string; readonly from: string; readonly at: AtomPath }[];
  readonly queries?: readonly { readonly cell: string; readonly at: AtomPath; readonly query: number }[];
}

/** Resolve relative heads once, retaining the stored occurrence and parent. */
export function bagFrame(before: ReductionFrame | undefined, frame: ReductionFrame): BagFrame | undefined {
  const cells = cellsOf(frame), previous = before === undefined ? [] : cellsOf(before);
  const existed = new Set(previous);
  const fired = instancesOf(frame).flatMap(([cell, from]) =>
    !existed.has(cell) && existed.has(from) ? [{ cell, from, at: [] }] : []);
  if (frame.verdicts.length === 0 && frame.born.length === 0 && fired.length === 0) return undefined;
  const offset = frame.focus?.[0] ?? 0, was = before?.focus?.[0] ?? 0;
  const patternKey = (one: CandidateVerdict & { head: number }): string => JSON.stringify([one.head, one.pattern]);
  const patterns = [...new Map(frame.verdicts.map(one => [patternKey(one), one])).values()];
  const numbers = new Map(patterns.map((one, index) => [patternKey(one), index + 1]));
  return {
    ...(fired.length === 0 ? {} : { fired }),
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

/** The same geometry-copy operation serves alternatives and rule instances. */
export function bagCopies(frame: BagFrame | undefined): BagFrame["born"] {
  return [...(frame?.born ?? []), ...(frame?.fired ?? [])];
}

/** The copy's birth mark, with zero endpoints and one full-strength peak. */
export function firingStrength(amount: number): number {
  return amount <= 0 || amount >= 1 ? 0 : Math.sin(Math.PI * amount);
}

/** Lift at the source, then fly on a complete smoothstep. */
export function firingTravel(amount: number): number {
  const share = Math.max(0, Math.min(1, amount * 2 - 1));
  return share * share * (3 - 2 * share);
}

/**
 * A source holds halfway to the active palette while its copy lifts and flies.
 * Arrival is the firing step's endpoint, so release occupies the following
 * transition. Repeated firings keep a shared source held without a dip.
 * The 22:08 user ruling (`rule-firing-holds`) replaces the source's full flash;
 * the copy still uses firingStrength/firingTravel unchanged.
 * Time/space: O(F), firing records in the two endpoint frames.
 */
export function firingLights(before: BagFrame | undefined, after: BagFrame | undefined, amount: number): ReadonlyMap<string, number> {
  const was = new Set(before?.fired?.map(one => one.from));
  const now = new Set(after?.fired?.map(one => one.from));
  return new Map([...new Set([...was, ...now])].flatMap(cell => {
    const strength = .5 * (now.has(cell) ? was.has(cell) ? 1 : Math.min(1, amount * 2) : 1 - amount);
    return strength <= 0 ? [] : [[cell, strength] as const];
  }));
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
  readonly firing?: boolean;
}

const SHAKE = 0.14;
const GLOW_MARGIN = { x: .35, y: .5 };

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
      const shake = entering && one.kind !== "taken" ? SHAKE * Math.sin(6 * Math.PI * amount) * Math.sin(Math.PI * amount) : 0;
      keep({ ...one, strength, shake, lift: 0 });
    }
    for (const one of frame?.queries ?? []) keep({ ...one, kind: "query", strength, shake: 0, lift: 0, witnesses: [] });
    for (const one of frame?.born ?? []) keep({
      cell: one.cell, kind: "born", strength, lift: 0.32 * strength, shake: 0, witnesses: [],
    });
  };
  add(before, 1 - amount, false);
  add(after, amount, true);
  for (const one of after?.fired ?? []) keep({
    cell: one.cell, kind: "born", strength: firingStrength(amount), lift: 0,
    shake: 0, witnesses: [], firing: true,
  });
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
  /** A decoration is a projection of this ink, including its fade. */
  readonly opacity?: number;
}

export interface BagDrawing extends BagMotion {
  readonly shapes: readonly BagShape[];
  readonly unit: number;
  /** Opaque glyph/background pairs which the decorative hatch must not tint. */
  readonly lettering?: readonly { readonly key: string; readonly bounds: Bounds; readonly opacity: number }[];
}

const number = (n: number): string => n.toFixed(3);

/** A common hatch, with SVG transforms preserved in flat exports. */
export function bagDefs(prefix = ""): string {
  return `<pattern id="${escapeAttr(prefix)}mg-bag-hatch" width="7" height="7" patternUnits="userSpaceOnUse">` +
    `<path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" fill="none" stroke="${BAG_COLORS.born}" stroke-width="1.35"/></pattern>` +
    `<filter id="${escapeAttr(prefix)}mg-bag-glow" x="${-GLOW_MARGIN.x * 100}%" y="${-GLOW_MARGIN.y * 100}%" width="${(1 + 2 * GLOW_MARGIN.x) * 100}%" height="${(1 + 2 * GLOW_MARGIN.y) * 100}%"><feGaussianBlur stdDeviation="1.5"/></filter>` +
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

/**
 * Draw marks and measure their envelope together, so camera framing includes
 * the badge, shadow and witnesses as well as the atom. The envelope reserves
 * a refusal's full shake, allowing a fixed camera to contain the whole motion.
 * Time: O(S + W*S) for silhouettes and witness paths; output is O(S + W).
 */
export function bagLayers(drawings: readonly BagDrawing[], prefix = ""): { under: string; over: string; bounds: Bounds | null } {
  const under: string[] = [], over: string[] = [];
  let bounds: Bounds | null = null;
  let masks = 0;
  for (const one of drawings) {
    if (one.shapes.length === 0) continue;
    const color = BAG_COLORS[one.kind], scale = one.unit / 28;
    const surfaces = one.kind === "query"
      ? one.shapes.filter(shape => shape.at.join() === (one.at ?? []).join())
      : one.shapes.filter(shape => shape.surface);
    if (surfaces.length === 0) continue;
    const weight = surfaces.reduce((sum, shape) => sum + (shape.opacity ?? 1), 0);
    if (weight === 0) continue;
    // A disappearing silhouette must not drag a badge until a visibility
    // threshold and then release it. An opacity-weighted anchor contracts
    // continuously; opaque silhouettes still contribute their full bounds.
    const anchor = [0, 1, 2, 3].map(i => surfaces.reduce((sum, shape) => sum + shape.bounds[i]! * (shape.opacity ?? 1), 0) / weight);
    const edge = (i: number, min: boolean): number => (min ? Math.min : Math.max)(...surfaces.map(shape =>
      anchor[i]! + (shape.bounds[i]! - anchor[i]!) * (shape.opacity ?? 1)));
    const [left, top, right, bottom] = [edge(0, true), edge(1, true), edge(2, false), edge(3, false)] as const;
    const presence = Math.max(...surfaces.map(shape => shape.opacity ?? 1));
    const shake = Math.max(Math.abs(one.shake), one.kind === "near" || one.kind === "refused" ? SHAKE : 0) * one.unit;
    const include = ([left, top, right, bottom]: Bounds, pad = 0): void => {
      const next: Bounds = [left - pad - shake, top - pad, right + pad + shake, bottom + pad];
      bounds = bounds === null ? next : [Math.min(bounds[0], next[0]), Math.min(bounds[1], next[1]),
        Math.max(bounds[2], next[2]), Math.max(bounds[3], next[3])];
    };
    const outline = (shape: BagShape, attributes: string, dx = 0, dy = 0): string => {
      include([shape.bounds[0] + dx, shape.bounds[1] + dy, shape.bounds[2] + dx, shape.bounds[3] + dy], 2 * scale);
      const path = `<path ${inkKey("shape", shape.key)} d="${escapeAttr(shape.path)}" transform="translate(${number(shape.x + dx)} ${number(shape.y + dy)})" opacity="${number(shape.opacity ?? 1)}" ${attributes}/>`;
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
      under.push(`<g class="mg-bag-shadow" ${inkKey("bag", one.cell, one.kind, one.query ?? "", "shadow")} pointer-events="none" opacity="${number(0.32 * one.strength)}">` +
        surfaces.map(shape => outline(shape, 'fill="#000000"', 2 * scale, one.lift * one.unit + 3 * scale)).join("") + "</g>");
    } else if (one.kind !== "query") {
      const x = (right - left) * GLOW_MARGIN.x, y = (bottom - top) * GLOW_MARGIN.y;
      include([left - x, top - y, right + x, bottom + y], 2 * scale);
      under.push(bagWrap(`<g class="mg-verdict-glow" ${inkKey("bag", one.cell, one.kind, one.query ?? "", "glow")} pointer-events="none" opacity="${number(0.55 * one.strength)}" filter="url(#${escapeAttr(prefix)}mg-bag-glow)">` +
        surfaces.map(shape => outline(shape, `fill="none" stroke="${color}" stroke-width="${number(4 * scale)}"`)).join("") + "</g>", one));
    }
    const ink: string[] = [
      `<g class="mg-bag-${one.kind}" ${inkKey("bag", one.cell, one.kind, one.query ?? "", "marks")} pointer-events="none" data-cell="${escapeAttr(one.cell)}"${one.query === undefined ? "" : ` data-query="${one.query}"`} data-strength="${number(one.strength)}" opacity="${number(one.strength)}">`,
      `<title>${one.firing ? "Rule instance born from its stored equation" : one.kind === "query" ? `Pattern ${one.query}` : one.kind === "near" ? "Near miss: repeated-variable constraint" : one.kind === "born" ? "Alternative born with its siblings" : one.kind === "taken" ? "Taken by the pattern" : "Refused at the marked part"}</title>`,
    ];
    // A luminance mask excludes the lettering's complete background pair,
    // leaving source-over hatch pixels everywhere else. Black masks to zero,
    // white to one; stage coordinates are shared with the protected glyphs.
    // [source 2026-09-29T18:51:00+10:00:
    // https://www.w3.org/TR/css-masking-1/#MaskElement and #the-mask-type]
    const protect = one.kind === "born" && (one.lettering?.length ?? 0) > 0;
    if (protect) {
      const id = `${prefix}mg-bag-lettering-${masks++}`, pad = 4 * scale;
      const area = `x="${left - pad}" y="${top - pad}" width="${right - left + 2 * pad}" height="${bottom - top + 2 * pad}"`;
      ink.push(`<defs><mask id="${escapeAttr(id)}" maskUnits="userSpaceOnUse" mask-type="luminance" ${area}>` +
        `<rect ${area} fill="white"/>` + one.lettering!.map(({ key, bounds: [x, y, r, b], opacity }) =>
          `<rect ${inkKey("lettering", key)} x="${x}" y="${y}" width="${r - x}" height="${b - y}" fill="black" opacity="${number(opacity)}"/>`).join("") +
        `</mask></defs><g mask="url(#${escapeAttr(id)})">`);
    }
    for (const shape of one.kind === "query" ? [] : surfaces) {
      ink.push(outline(shape, `fill="${one.kind === "born" ? `url(#${escapeAttr(prefix)}mg-bag-hatch)` : "none"}" ` +
        `fill-opacity="0.42" stroke="${color}" stroke-width="${number(1.8 * scale)}" stroke-linejoin="round"`));
    }
    if (protect) ink.push("</g>");
    const badgeX = left + (one.siblings === undefined ? -5 : 20 * (one.ordinal ?? 0)) * scale;
    const badgeY = top + (one.siblings === undefined ? 3 : -8) * scale;
    const radius = 6, stroke = 1.4, reach = (radius + stroke / 2) * scale;
    include([badgeX - reach, badgeY - reach, badgeX + reach, badgeY + reach]);
    if (one.query !== undefined) {
      const x = badgeX + (one.kind === "query" ? 0 : 9) * scale;
      const halfWidth = String(one.query).length * 9 * ADVANCE * scale / 2;
      include([x - halfWidth, badgeY - 9 * scale, x + halfWidth, badgeY + 9 * scale]);
    }
    ink.push(`<g class="mg-verdict-mark" ${inkKey("badge")} opacity="${number(presence)}" transform="translate(${number(badgeX)} ${number(badgeY)}) scale(${number(scale)})">` +
      `<circle r="${radius}" fill="${CANVAS_BG}" stroke="${color}" stroke-width="${stroke}"/>` +
      (one.kind === "query" ? "" : `<path d="${verdictMark(one.kind)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`) +
      (one.query === undefined ? "" : `<text x="${one.kind === "query" ? 0 : 9}" y="0" fill="${color}" font-size="9" text-anchor="middle" dominant-baseline="central" ${faceAttributes(PLAIN_FACE)}>${one.query}</text>`) + "</g>");
    const witnesses = one.witnesses.flatMap(at => {
      const equal = (path: AtomPath): BagShape | undefined => one.shapes.find(shape => shape.at.join() === path.join());
      // The graph lane folds a symbolic head (child zero) into its expression.
      const shape = equal(at) ?? (at.at(-1) === 0 ? equal(at.slice(0, -1)) : undefined);
      return shape === undefined ? [] : [{ shape, at }];
    });
    const points: [number, number, number][] = [];
    for (const { shape, at } of witnesses) {
      const [left, , right, bottom] = shape.bounds;
      const x = (left + right) / 2, y = bottom + 3 * scale;
      points.push([x, y, shape.opacity ?? 1]);
      include([left, y, right, y], scale);
      include(one.kind === "refused" ? [x - 3 * scale, y + 2 * scale, x + 3 * scale, y + 8 * scale] :
        [x - 2.5 * scale, y - 2.5 * scale, x + 2.5 * scale, y + 2.5 * scale], scale);
      ink.push(`<g class="mg-match-witness" data-path="${at.join(".")}" ${inkKey("witness", at.join("."))} opacity="${number(shape.opacity ?? 1)}" stroke="${color}" fill="none" stroke-width="${number(2 * scale)}">` +
        `<path d="M${number(left)} ${number(y)}H${number(right)}"/>` +
        (one.kind === "refused" ? `<path d="M${number(x - 3 * scale)} ${number(y + 2 * scale)}l${number(6 * scale)} ${number(6 * scale)}m0 ${number(-6 * scale)}l${number(-6 * scale)} ${number(6 * scale)}"/>` :
          `<circle cx="${number(x)}" cy="${number(y)}" r="${number(2.5 * scale)}" fill="${CANVAS_BG}"/>`) + "</g>");
    }
    if (one.kind === "near") for (let i = 1; i < points.length; i++) {
      const [x, y, previous] = points[i - 1]!, [a, b, next] = points[i]!;
      const below = Math.max(y, b) + 8 * scale;
      include([Math.min(x, a), Math.min(y, b), Math.max(x, a), below], .7 * scale);
      ink.push(`<path class="mg-match-tie" ${inkKey("tie", i)} opacity="${number(Math.min(previous, next))}" d="M${number(x)} ${number(y)}C${number(x)} ${number(below)} ${number(a)} ${number(below)} ${number(a)} ${number(b)}" ` +
        `fill="none" stroke="${color}" stroke-width="${number(1.4 * scale)}" stroke-dasharray="${number(3 * scale)} ${number(2 * scale)}"/>`);
    }
    ink.push("</g>");
    over.push(bagWrap(ink.join(""), one));
  }
  return { under: under.join(""), over: over.join(""), bounds };
}
