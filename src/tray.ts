/**
 * Purpose: decide what the answer belt shows at one frame, where it sits, and
 *   what has scrolled off it.
 * Assumes: an answer's lane is the order its completion was OBSERVED in, and
 *   `Collected.lanes` is how many ways its call ran; the trace carries no branch
 *   identity, so the belt does not claim one.
 * Guarantees: every lane shares one window, so the belt scrolls as one belt; an
 *   answer whose lane is not drawn moves to the last lane that is rather than
 *   being lost; and the belt never takes more of the stage than its budget.
 *   An answer is drawn as a node would draw it, each name in its notation, and
 *   carries its role, so the belt sets it in its role's face [tested
 *   2026-09-28T02:10:00+10:00: test/glyphs.test.ts "the belt draws an answer
 *   as its nodes draw it, in the answer's role"].
 * Fails when: an answer names a lane that is not a whole number of at least 0.
 *   A negative lane read as an index from the end would put the answer on the
 *   last track drawn, which is not where it came off.
 * Decides: the belt's share of the stage, and that a lane is SQUEEZED before any
 *   lane is dropped, because a shorter lane says the same thing in smaller type.
 * [tested 2026-09-26T23:16:32+10:00: test/tray.test.ts]
 */

import { canonicalAtom } from "./canonical.js";
import { atomRole } from "./color.js";
import { STAGE_HEIGHT, STAGE_WIDTH } from "./field.js";
import { CHAR_W, MIN_W, PAD_X, drawnText, textUnits } from "./layout.js";
import type { Collected } from "./reduce-model.js";

export const TRAY_MARGIN = 12;
export const TRAY_LANE_HEIGHT = 30;
export const TRAY_PADDING = 7;
export const TRAY_GAP = 7;
export const TRAY_ITEM_HEIGHT = 22;
/**
 * The most of the stage the belt's whole band may take, margins included.
 *
 * One lane is 15.5% of it, which is what a sequential program costs and is fine;
 * a six-way hyperpose at the full lane height wants 49.5%, which is half the
 * picture given to the answers rather than to the program that produced them. At
 * 0.36 every hyperpose up to six ways still shows every lane.
 */
export const TRAY_BUDGET = 0.36;
/**
 * A lane may be squeezed to here before lanes start being hidden instead. This
 * is where the answer text, which shrinks with its lane, reaches 8 point: five
 * readable lanes say more than six unreadable ones.
 */
export const TRAY_LANE_MIN = 23;
/** How much shorter an item is than the lane holding it. */
export const TRAY_LANE_INSET = TRAY_LANE_HEIGHT - TRAY_ITEM_HEIGHT;
/**
 * The answer text at the full lane height. It scales WITH the item rather than
 * being inset by a fixed amount, because a fixed inset collapses: at a 12 unit
 * item it left 2 point type.
 */
export const TRAY_TEXT_SIZE = 12;

/** One answer drawn on the belt. */
export interface TrayItem {
  readonly key: string;
  readonly text: string;
  /** What the answer is, which picks the face its text is set in. */
  readonly role: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly lane?: number;
  readonly originX?: number;
  readonly originY?: number;
  readonly opacity?: number;
}

/** The answer belt. */
export interface Tray {
  readonly opacity?: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lanes: number;
  readonly laneHeight: number;
  readonly itemHeight: number;
  readonly hidden: number;
  readonly hiddenLanes?: number;
  readonly total?: number;
  readonly note?: string;
  readonly fontSize?: number;
  readonly items: readonly TrayItem[];
}

/** The text a belt item draws: the answer as its nodes draw it, shortened as a label is. */
export function trayLabel(item: Collected): string {
  return drawnText(canonicalAtom(item.atom));
}

/** Measure a belt item the way a node is measured, so the two agree. */
export function trayItemWidth(label: string): number {
  return Math.max(MIN_W, textUnits(label) * CHAR_W + PAD_X);
}

export function trayHeight(lanes: number, laneHeight: number = TRAY_LANE_HEIGHT): number {
  return 2 * TRAY_PADDING + lanes * laneHeight;
}

/**
 * How many lanes are drawn, how tall each is, and how many are left out.
 *
 * A wide parallel call must not spend the whole picture on its own answers. The
 * lanes are squeezed first, because a shorter lane says the same thing in
 * smaller type; only when they would be shorter than their own text are the
 * extra ones dropped, with a note, exactly as the belt already drops items that
 * have scrolled off the back of it.
 *
 * `band` is the room for the belt AND its margins, so this is the knob that
 * decides the belt's share of the stage rather than a knob that has to be
 * converted into one.
 */
export function trayLanes(
  lanes: number,
  band: number,
): readonly [number, number, number, number] {
  const room = Math.max(TRAY_LANE_MIN, band - 2 * TRAY_MARGIN - 2 * TRAY_PADDING);
  if (lanes * TRAY_LANE_HEIGHT <= room) {
    return [lanes, TRAY_LANE_HEIGHT, TRAY_ITEM_HEIGHT, 0];
  }
  const squeezed = room / lanes;
  if (squeezed >= TRAY_LANE_MIN) {
    return [lanes, squeezed, squeezed - TRAY_LANE_INSET, 0];
  }
  const shown = Math.max(1, Math.floor(room / TRAY_LANE_MIN));
  return [shown, TRAY_LANE_MIN, TRAY_LANE_MIN - TRAY_LANE_INSET, lanes - shown];
}

/**
 * The belt grown with the stage it is drawn on.
 *
 * The belt is measured before the graph is packed, because the graph is fitted
 * into what the belt leaves. When the drawing then has to be magnified to keep a
 * node readable, the belt is magnified with it rather than staying the size it
 * was measured at on a stage that is no longer that size.
 */
export function magnifiedTray(tray: Tray, growth: number): Tray {
  return {
    ...tray,
    x: tray.x * growth,
    y: tray.y * growth,
    width: tray.width * growth,
    height: tray.height * growth,
    laneHeight: tray.laneHeight * growth,
    itemHeight: tray.itemHeight * growth,
    ...(tray.fontSize === undefined ? {} : { fontSize: tray.fontSize * growth }),
    items: tray.items.map((item) => ({
      ...item,
      x: item.x * growth,
      y: item.y * growth,
      width: item.width * growth,
    })),
  };
}

/** What the belt says about the answers and tracks it is not showing. */
export function trayNote(items: number, lanes: number): string {
  const said: string[] = [];
  if (items > 0) said.push(`+${items} earlier`);
  if (lanes > 0) said.push(`+${lanes} lane${lanes === 1 ? "" : "s"}`);
  return said.join(", ");
}

/** Where the belt is drawn, and how wide a window it shows. */
export interface TrayOptions {
  readonly x?: number;
  readonly bottom?: number;
  readonly width?: number;
  readonly band?: number;
}

/**
 * The belt at one frame: what fits, where it sits, and what scrolled off.
 *
 * The window is sized by the VIEWPORT rather than by the answer count, so a
 * program that answers a bajillion times shows the most recent answers that fit
 * and says how many are behind them. Filling from the newest backwards is what
 * makes it a belt: work comes off the line at the right and the oldest falls off
 * the left.
 */
export function trayView(
  collected: readonly Collected[],
  options: TrayOptions = {},
): Tray | null {
  if (collected.length === 0) return null;
  for (const item of collected) {
    // A lane is a position on the belt, so it is refused rather than clamped:
    // `min(lane, lanes - 1)` with an index read from the END would land a lane
    // of -1 quietly on the last track drawn, and there is no last track for an
    // answer that says it came off track -1.
    if (!Number.isInteger(item.lane) || item.lane < 0) {
      throw new RangeError(
        `a belt lane must be a whole number of at least 0, got ${item.lane}`,
      );
    }
  }
  const x = options.x ?? TRAY_MARGIN;
  const bottom = options.bottom ?? STAGE_HEIGHT - TRAY_MARGIN;
  const width = options.width ?? STAGE_WIDTH - 2 * TRAY_MARGIN;
  const band = options.band ?? TRAY_BUDGET * STAGE_HEIGHT;

  // As many lanes as have actually produced. A parallel call that collapses to
  // one answer ran three ways above the belt but put one thing on it, and
  // reserving three empty tracks for that is a taller belt saying less.
  let produced = 0;
  for (const item of collected) produced = Math.max(produced, item.lane);
  const [lanes, laneHeight, itemHeight, hiddenLanes] = trayLanes(produced + 1, band);
  const height = trayHeight(lanes, laneHeight);
  const inner = width - 2 * TRAY_PADDING;
  const rows: Collected[][] = Array.from({ length: lanes }, () => []);
  for (const item of collected) {
    // A lane that is not drawn puts its answers on the last one that is, so an
    // answer is never lost, only its track.
    (rows[Math.min(item.lane, lanes - 1)] as Collected[]).push(item);
  }

  // Every lane shares one window, so the belt scrolls as one belt: the widest
  // lane decides how far back the window reaches.
  const fits = (depth: number): boolean => {
    for (const row of rows) {
      let used = 0;
      for (const item of depth > 0 ? row.slice(row.length - depth) : []) {
        used += trayItemWidth(trayLabel(item)) + TRAY_GAP;
      }
      if (used - TRAY_GAP > inner) return false;
    }
    return true;
  };

  let depth = 0;
  for (const row of rows) depth = Math.max(depth, row.length);
  while (depth > 1 && !fits(depth)) depth -= 1;

  const items: TrayItem[] = [];
  const top = bottom - height;
  let hidden = 0;
  rows.forEach((row, lane) => {
    const shown = depth > 0 ? row.slice(row.length - depth) : [];
    hidden += row.length - shown.length;
    let cursor = x + TRAY_PADDING;
    const centre = top + TRAY_PADDING + lane * laneHeight + laneHeight / 2;
    for (const item of shown) {
      const label = trayLabel(item);
      const itemWidth = trayItemWidth(label);
      items.push({
        key: item.key,
        text: label,
        role: atomRole(item.atom),
        x: cursor + itemWidth / 2,
        y: centre,
        width: itemWidth,
        lane,
      });
      cursor += itemWidth + TRAY_GAP;
    }
  });
  return {
    x,
    y: top,
    width,
    height,
    lanes,
    laneHeight,
    itemHeight,
    // The text shrinks with its lane rather than being clipped by it.
    fontSize: (TRAY_TEXT_SIZE * itemHeight) / TRAY_ITEM_HEIGHT,
    items,
    hidden,
    hiddenLanes,
    // Composed once, so the two renderers cannot word it differently.
    note: trayNote(hidden, hiddenLanes),
    total: collected.length,
  };
}
