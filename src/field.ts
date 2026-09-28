/**
 * Purpose: the stage both lanes draw on and the scale policies they share: the
 *   nominal stage and how far it may grow, the gap kept between forms, the
 *   padding and label room a box draws round what it holds (`boxRound`, `box`,
 *   `hugged`), the tree a run's boxes form (`Region`), how far a drawing may be
 *   magnified (`MAX_ZOOM`, `magnified`), and how fast a camera may zoom back in
 *   (`released`).
 * Guarantees: `released` answers the largest sequence at or below every fit
 *   whose neighbours differ by at most the release factor, so it pulls out at
 *   once and eases in [source: src/field.ts `released`, a forward and then a
 *   backward pass taking each value's minimum with its neighbour times the
 *   release]. `Region.walk` visits a tree outermost first without recursion
 *   [source: src/field.ts `walkRegionTree`, an explicit stack].
 * Fails when: one region object appears twice in a tree, which `walk` refuses
 *   by name rather than visiting it twice [source: src/field.ts
 *   `walkRegionTree`, the TypeError naming the repeated region].
 * Decides: FORM_GAP, REGION_PAD, REGION_LABEL, REGION_MIN, MIN_SCALE,
 *   MAX_STAGE_GROWTH, STAGE_WIDTH and STAGE_HEIGHT, MAX_ZOOM and CAMERA_RELEASE
 *   [source: src/field.ts, each declared once here and imported wherever it is
 *   read].
 */

export type Bounds = [number, number, number, number];

/** Clearance between forms. */
export const FORM_GAP = 26;
export const REGION_PAD = 18;
/** Room at the top of a region for its label. */
export const REGION_LABEL = 22;

/**
 * The box drawn round these edges: REGION_PAD clear of them on every side,
 * and the label's height more above.
 */
export function boxRound(edges: readonly [number, number, number, number]): Bounds {
  return [
    edges[0] - REGION_PAD,
    edges[1] - REGION_PAD - REGION_LABEL,
    edges[2] + REGION_PAD,
    edges[3] + REGION_PAD,
  ];
}

/** A smaller drawn region is a smudge rather than a readable box. */
export const REGION_MIN = 90;

/** Text is never deliberately drawn below its designed size. */
export const MIN_SCALE = 1;
/** A drawing may grow to four nominal stages before growth is capped. */
export const MAX_STAGE_GROWTH = 4;
export const STAGE_WIDTH = 800;
export const STAGE_HEIGHT = 440;
/** One small remaining atom must not expand to fill the canvas. */
export const MAX_ZOOM = 2;

/** Instant zoom-out with a six percent per-turn zoom-in release. */
export const CAMERA_RELEASE = 1.06;

/** Ordered tree walk shared by public iteration and whole-forest consumers. */
function *walkRegionTree(roots: readonly Region[]): IterableIterator<Region> {
  const stack = [...roots].reverse();
  const seen = new Set<Region>();
  while (stack.length > 0) {
    const region = stack.pop() as Region;
    if (seen.has(region)) {
      throw new TypeError(`region ${region.key} is repeated; regions must form a tree`);
    }
    seen.add(region);
    yield region;
    for (let index = region.children.length - 1; index >= 0; index -= 1) {
      stack.push(region.children[index] as Region);
    }
  }
}

/** One box drawn tightly around the things it holds. */
export function hugged(
  room: Bounds,
  held: readonly Bounds[],
  pad: number,
  label: number,
): Bounds {
  if (held.length === 0) return [...room];
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const edges of held) {
    left = Math.min(left, edges[0]);
    top = Math.min(top, edges[1]);
    right = Math.max(right, edges[2]);
    bottom = Math.max(bottom, edges[3]);
  }
  return [
    Math.max(room[0], left - pad),
    Math.max(room[1], top - pad - label),
    Math.min(room[2], right + pad),
    Math.min(room[3], bottom + pad),
  ];
}

/** Instant zoom-out and eased zoom-in, run in both directions. */
export function released(fits: readonly number[], release: number): number[] {
  const eased = [...fits];
  for (let index = 1; index < eased.length; index += 1) {
    eased[index] = Math.min(eased[index] as number, (eased[index - 1] as number) * release);
  }
  for (let index = eased.length - 2; index >= 0; index -= 1) {
    eased[index] = Math.min(eased[index] as number, (eased[index + 1] as number) * release);
  }
  return eased;
}

/** One region box and the boxes nested inside it. */
export class Region {
  readonly key: string;
  readonly label: string;
  readonly style: string;
  readonly split: boolean;
  readonly children: readonly Region[];

  constructor(
    key: string,
    label: string,
    style = "space",
    split = false,
    children: readonly Region[] = [],
  ) {
    this.key = key;
    this.label = label;
    this.style = style;
    this.split = split;
    this.children = children;
  }

  /** This region and its descendants, outermost first, without recursion. */
  *walk(): IterableIterator<Region> {
    yield* walkRegionTree([this]);
  }
}

/**
 * Whether a box of this style is a store a program keeps what it made in, a
 * space or a state: a box of its own on the stage, drawing its own outline and
 * name, which a reader can move. A rule's box and a hyperpose's stand inside
 * the space of the call they belong to.
 */
export function isStore(style: string): boolean {
  return style === "space" || style === "state";
}

/** A renderer-ready region rectangle. */
export interface RegionBox {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  style: string;
}

/**
 * How many times the stage grows so the smallest zoom still draws a node at
 * `minScale`: 1 when every zoom reaches it, else the shortfall, capped at
 * `maxGrowth`.
 */
export function magnified(
  zooms: ReadonlyMap<string, number>,
  minScale = MIN_SCALE,
  maxGrowth = MAX_STAGE_GROWTH,
): number {
  let smallest = minScale;
  if (zooms.size > 0) smallest = Math.min(...zooms.values());
  if (minScale <= 0 || smallest <= 0 || smallest >= minScale) return 1;
  return Math.max(1, Math.min(maxGrowth, minScale / smallest));
}

export function box(key: string, rect: Bounds, label: string, style: string): RegionBox {
  return {
    key,
    x: rect[0] + REGION_PAD / 2,
    y: rect[1] + REGION_PAD / 2,
    width: Math.max(REGION_MIN, rect[2] - rect[0] - REGION_PAD),
    height: Math.max(REGION_MIN, rect[3] - rect[1] - REGION_PAD),
    label,
    style,
  };
}
