/**
 * Purpose: put every form of a run in the box it belongs to, with the call being
 *   reduced holding the middle, and say how big a stage that needed.
 * Assumes: a frame's nodes each name the cell they belong to, through `cell`,
 *   `slot`, or the part of the key before its first dot; a node with no parent
 *   is its form's root.
 * Guarantees: the whole run is arranged ONCE, so what must not change between
 *   turns does not: how the stage divides between the spaces, how much room each
 *   form reserves, and how far everything is scaled. Only positions move, and
 *   only as far as the call taking the middle makes them. Every frame comes back
 *   new; nothing here writes into what it was given. `hugged` draws every box
 *   inside the room it was allocated, covering the padded span of what it holds
 *   there [tested 2026-09-26T21:04:51+10:00: test/stage.test.ts "a box is drawn
 *   inside the room it was allocated, round everything it holds there"].
 * Decides: a form is measured at the biggest it gets during a call, and its ROOT
 *   is what holds still inside that, because a term grows out of its root and
 *   pinning anything else slides the whole form sideways as leaves appear.
 * [tested 2026-09-26T21:04:51+10:00: test/stage.test.ts]
 */

import { CANVAS_BG, lerpColor } from "./color.js";
import {
  Form,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  Step,
  arrange,
  beside,
  boxRound,
  type Arrangement,
  type RegionBox,
  type Size,
} from "./field.js";
import type { Frame, FrameEdge, FrameNode, Region as DrawnRegion } from "./frames.js";
import { NODE_H } from "./layout.js";
import type { ReductionFrame } from "./reduce-model.js";
import {
  activeSlots,
  compareCells,
  fanFrames,
  fannedCells,
  focusSlots,
  programRegions,
  regionOf,
  regionsOf,
} from "./regions.js";
import { DEFAULT_GRAPHER_SETTINGS } from "./settings.js";

/**
 * How far a static atom is faded. The banner this borrows from calls the same
 * thing `dim`: the field covers the canvas evenly and recedes, rather than being
 * cut away, so what matters is not buried under the graph.
 */
export const STATIC_DIM = 0.26;
/**
 * And how far a call still waiting its turn is faded. It brightens as its turn
 * approaches, so a program reads as something about to happen rather than a row
 * of equal things.
 */
export const PENDING_DIM = 0.72;
export const PENDING_STEP = 0.12;
/**
 * A call is a call, whether it is reducing now or waiting its turn: they are all
 * drawn the same size, and which one is live is said by its brightness and by
 * its holding the middle. Drawing a waiting call at 0.78 and growing it to 1.0
 * when its turn came resized it by 28%, which is big enough to notice and small
 * enough to read as a wobble rather than as an event.
 *
 * The atomspace IS smaller, because it is not a call. Only somewhat: scaling a
 * form scales the gaps between its nodes too, so shrinking it hard turns
 * readable structure into a smear, and at 0.45 two labels sat six pixels apart
 * and read as one word. It is the FADE that says it is context.
 */
export const CALL_SCALE = 1;
export const STATIC_SCALE = 0.62;

/**
 * How hard each kind of form seeks the middle of its space. The call being
 * reduced is the thing that is happening, so it takes the centre and pushes
 * everything else out of the way; a call whose turn is coming still wants it
 * more than a stored atom does.
 */
export const ACTIVE_PULL = 1;
export const PENDING_PULL = 0.45;
export const PENDING_PULL_STEP = 0.08;
export const STATIC_PULL = 0.12;

/** Every slot that is a CALL somewhere in the run. */
export function firingSlots(frames: readonly ReductionFrame[]): Set<string> {
  const fires = new Set<string>();
  for (const semantic of frames) {
    for (const [slot] of semantic.turns) fires.add(slot);
    for (const slot of activeSlots(semantic)) fires.add(slot);
  }
  return fires;
}

/**
 * How big each form is drawn.
 *
 * A call is a call. Which one is reducing is said by its brightness and by its
 * holding the middle of its space, not by its size, so nothing resizes when the
 * turn passes from one call to the next. What is smaller is the atomspace,
 * because it is not a call at all.
 */
export function frameScales(
  semantic: ReductionFrame,
  fires: ReadonlySet<string>,
): Map<string, number> {
  const scales = new Map<string, number>();
  for (const slot of semantic.slots ?? []) {
    const own = slot.split("~")[0] as string;
    scales.set(own, fires.has(own) ? CALL_SCALE : STATIC_SCALE);
  }
  return scales;
}

/** How hard each slot seeks the middle during one call. */
export function pullsFor(
  frames: readonly ReductionFrame[],
  segment: readonly number[],
  fires: ReadonlySet<string>,
): Map<string, number> {
  const semantic = frames[segment[0] as number] as ReductionFrame;
  const active = new Set<string>();
  for (const index of segment) {
    for (const slot of activeSlots(frames[index] as ReductionFrame)) active.add(slot);
  }
  const turns = new Map(semantic.turns);
  const pulls = new Map<string, number>();
  for (const cell of semantic.slots ?? []) {
    const slot = cell.split("~")[0] as string;
    if (active.has(slot)) {
      pulls.set(slot, ACTIVE_PULL);
    } else if (fires.has(slot)) {
      pulls.set(
        slot,
        Math.max(
          STATIC_PULL,
          PENDING_PULL - PENDING_PULL_STEP * Math.max(0, (turns.get(slot) ?? 1) - 1),
        ),
      );
    } else {
      pulls.set(slot, STATIC_PULL);
    }
  }
  return pulls;
}

/**
 * The frames grouped by which CALL they are about.
 *
 * A call is the unit that holds still: the picture is composed once for a call
 * and holds for as long as that call is reducing, and it is recomposed when the
 * next one takes over. That is the one moment the arrangement may move, because
 * it is the moment the picture is changing anyway.
 *
 * The beat where a call comes off the line into the belt has no active call of
 * its own. It belongs to the call that just finished, not to a segment of its
 * own: composing it separately made every call end on a frame arranged
 * differently from the one before it, so the whole picture shifted and shifted
 * back on the way past.
 *
 * A call that FANS OUT is composed separately from the same call before it
 * fanned, because those are two different pictures: one term, then a branch per
 * way it ran. Holding them in one arrangement reserves room for both at once.
 */
export function segments(frames: readonly ReductionFrame[]): number[][] {
  const shows = fanFrames(frames);
  const found: number[][] = [];
  let previous: string | null = null;
  frames.forEach((semantic, index) => {
    const active = [...activeSlots(semantic)].sort();
    const fanned = shows.has(index);
    const last = found[found.length - 1];
    if (active.length === 0 && last !== undefined) {
      last.push(index);
      return;
    }
    const shape = JSON.stringify([active, fanned]);
    if (previous === null || shape !== previous) {
      found.push([index]);
      previous = shape;
    } else {
      (found[found.length - 1] as number[]).push(index);
    }
  });
  return found;
}

/** One node's drawn box, at the size it is drawn. */
export function extentOf(
  node: FrameNode,
): readonly [number, number, number, number] {
  const half = (NODE_H * (node.scale ?? 1)) / 2;
  return [node.x - node.width / 2, node.x + node.width / 2, node.y - half, node.y + half];
}

/** Which form one node belongs to. */
export function cellOf(node: FrameNode): string {
  return node.cell || node.slot || (node.key.split(".")[0] as string);
}

/** What one call's frames hold, how big it gets, and where its roots sit. */
export interface Measured {
  readonly step: Step;
  readonly box: Map<string, Size>;
  readonly anchor: Map<string, Size>;
}

/**
 * A form is measured at the biggest it gets during the call, and the ROOT is
 * what holds still inside that.
 */
export function measure(
  frames: readonly Frame[],
  semanticFrames: readonly ReductionFrame[],
  segment: readonly number[],
  fires: ReadonlySet<string>,
): Measured {
  const fan = fannedCells(semanticFrames);
  const box = new Map<string, Size>();
  const anchor = new Map<string, Size>();
  const largest = new Map<string, number>();
  for (const index of segment) {
    const frame = frames[index] as Frame;
    const spans = new Map<string, [number, number, number, number]>();
    const roots = new Map<string, Size>();
    for (const node of frame.nodes) {
      const cell = cellOf(node);
      const [left, right, top, bottom] = extentOf(node);
      const was = spans.get(cell);
      spans.set(
        cell,
        was === undefined
          ? [left, right, top, bottom]
          : [
              Math.min(was[0], left),
              Math.max(was[1], right),
              Math.min(was[2], top),
              Math.max(was[3], bottom),
            ],
      );
      if ((node.parent ?? null) === null) roots.set(cell, [node.x, node.y]);
    }
    for (const [cell, [left, right, top, bottom]] of spans) {
      const was = box.get(cell) ?? [0, 0];
      box.set(cell, [Math.max(was[0], right - left), Math.max(was[1], bottom - top)]);
      const area = (right - left) * (bottom - top);
      const root = roots.get(cell);
      if (area >= (largest.get(cell) ?? -1) && root !== undefined) {
        largest.set(cell, area);
        anchor.set(cell, [root[0] - left, root[1] - top]);
      }
    }
  }

  const first = semanticFrames[segment[0] as number] as ReductionFrame;
  const spaces = new Map(first.spaces);
  const pulls = pullsFor(semanticFrames, segment, fires);
  const active = new Set<string>();
  for (const index of segment) {
    for (const cell of focusSlots(semanticFrames[index] as ReductionFrame)) {
      if (box.has(cell)) active.add(cell);
    }
  }
  const forms = [...box.keys()]
    .sort(compareCells)
    .filter((cell) => anchor.has(cell))
    .map((cell) => {
      const size = box.get(cell) as Size;
      return new Form(
        cell,
        regionOf(cell, spaces, fan),
        size[0],
        size[1],
        pulls.get(cell.split("~")[0] as string) ?? STATIC_PULL,
      );
    });
  return { step: new Step(forms, active), box, anchor };
}

/**
 * Each box drawn round WHAT IT HOLDS this frame, inside the room it got.
 *
 * A container is its contents plus its padding, which is Fructure's idiom and
 * what the block lane already does; the allocation decides how much room a box
 * may take, not how much of it to draw. It is also what gives the camera
 * something to frame: boxes that fill the stage ARE the stage.
 *
 * Answers the boxes AND which one each cell is in, because the cell-to-box map
 * is a fact the step carries and nothing downstream can recover it: a box is
 * clipped to the room it was allocated, so a form that overflows its own
 * container is inside no box by geometry.
 */
export function hugged(
  boxes: readonly RegionBox[],
  step: Step,
  nodes: readonly FrameNode[],
): readonly [DrawnRegion[], Map<string, string>] {
  const records = boxes.map((record) => ({ ...record }));
  if (records.length === 0) return [records, new Map()];
  const keys = new Set(records.map((record) => record.key));
  // A split region draws one record per pane, keyed `region/cell`.
  const holder = new Map<string, string>();
  for (const form of step.forms) {
    const pane = `${form.region}/${form.cell}`;
    holder.set(form.cell, keys.has(pane) ? pane : form.region);
  }
  const span = new Map<string, [number, number, number, number]>();
  for (const node of nodes) {
    const key = holder.get(cellOf(node));
    if (key === undefined || !keys.has(key)) continue;
    const [left, right, top, bottom] = extentOf(node);
    const was = span.get(key);
    span.set(
      key,
      was === undefined
        ? [left, right, top, bottom]
        : [
            Math.min(was[0], left),
            Math.max(was[1], right),
            Math.min(was[2], top),
            Math.max(was[3], bottom),
          ],
    );
  }
  const empty = new Set<string>();
  // Innermost first, so a box that holds another box holds it at the size it
  // ended up rather than at the room it was allocated.
  const order = [...records].sort(
    (left, right) => left.width * left.height - right.width * right.height,
  );
  const rooms = new Map<string, [number, number, number, number]>(
    records.map((record) => [
      record.key,
      [record.x, record.y, record.x + record.width, record.y + record.height],
    ]),
  );
  for (const record of order) {
    const room = rooms.get(record.key) as [number, number, number, number];
    let held = span.get(record.key) ?? null;
    for (const other of order) {
      const inner = rooms.get(other.key) as [number, number, number, number];
      if (
        other.key === record.key ||
        !(
          room[0] <= inner[0] &&
          room[1] <= inner[1] &&
          inner[2] <= room[2] &&
          inner[3] <= room[3]
        )
      ) {
        continue;
      }
      const edges: [number, number, number, number] = [
        other.x,
        other.x + other.width,
        other.y,
        other.y + other.height,
      ];
      held =
        held === null
          ? edges
          : [
              Math.min(held[0], edges[0]),
              Math.max(held[1], edges[1]),
              Math.min(held[2], edges[2]),
              Math.max(held[3], edges[3]),
            ];
    }
    if (held === null) {
      // A box holding NOTHING this frame is not drawn. Leaving it at the room it
      // was allocated draws an empty outline the size of its whole allocation,
      // which is the useless space this hugging exists to remove.
      empty.add(record.key);
      continue;
    }
    // Every edge is clamped into the room, so contents that overflow it are cut
    // at its side, and contents lying wholly beyond it leave a box of no width
    // or height on its nearest edge rather than one drawn outside it.
    const round = boxRound([held[0], held[2], held[1], held[3]]);
    const left = Math.min(room[2], Math.max(room[0], round[0]));
    const top = Math.min(room[3], Math.max(room[1], round[1]));
    const right = Math.max(left, Math.min(room[2], round[2]));
    const bottom = Math.max(top, Math.min(room[3], round[3]));
    record.x = left;
    record.y = top;
    record.width = right - left;
    record.height = bottom - top;
    rooms.set(record.key, [left, top, right, bottom]);
  }
  const drawn = records.filter((record) => !empty.has(record.key));
  const placed = new Map<string, string>();
  for (const [cell, key] of holder) {
    if (keys.has(key) && !empty.has(key)) placed.set(cell, key);
  }
  return [drawn, placed];
}

/** One call's frames, moved to where the arrangement put them. */
function applied(
  frames: readonly Frame[],
  segment: readonly number[],
  measured: Measured,
  placed: Arrangement,
  parents: ReadonlyMap<string, string>,
): Map<number, { frame: Frame; holders: Map<string, string> }> {
  const { step, box, anchor } = measured;
  // Beside the call, before anything is drawn from these centres. Every position
  // downstream is derived from them -- the nodes, the box each region is hugged
  // to, the ends of every substitution arc, and what the camera frames -- so
  // moving the centre moves the whole picture of the equation with it and
  // nothing else has to be told.
  beside(placed, box, new Map(step.forms.map((form) => [form.cell, form.region])), parents);
  const zoomOf = new Map(
    step.forms.map((form) => [form.cell, placed.zooms.get(form.region) ?? 1]),
  );
  const made = new Map<number, { frame: Frame; holders: Map<string, string> }>();
  for (const index of segment) {
    const frame = frames[index] as Frame;
    const roots = new Map<string, Size>();
    for (const node of frame.nodes) {
      if ((node.parent ?? null) === null) roots.set(cellOf(node), [node.x, node.y]);
    }
    const nodes = frame.nodes.map((node) => {
      const cell = cellOf(node);
      const centre = placed.centres.get(cell);
      const root = roots.get(cell);
      const span = box.get(cell);
      const offset = anchor.get(cell);
      if (
        centre === undefined ||
        root === undefined ||
        span === undefined ||
        offset === undefined
      ) {
        // A node whose cell was not measured is left where the layout put it
        // rather than taking the drawing down with it. This cannot happen while
        // a call names its heads consistently, and a naming that did not aborted
        // a whole render for one misplaced node.
        return node;
      }
      const zoom = zoomOf.get(cell) ?? 1;
      // Where this form's root goes: the top-left of the room reserved for it,
      // plus the root's own place inside that room.
      const rootX = centre[0] - (span[0] * zoom) / 2 + offset[0] * zoom;
      const rootY = centre[1] - (span[1] * zoom) / 2 + offset[1] * zoom;
      return {
        ...node,
        x: rootX + (node.x - root[0]) * zoom,
        y: rootY + (node.y - root[1]) * zoom,
        width: node.width * zoom,
        scale: (node.scale ?? 1) * zoom,
      };
    });
    const [regions, holders] = hugged(placed.boxes, step, nodes);
    made.set(index, { frame: { ...frame, nodes, regions }, holders });
  }
  return made;
}

/**
 * One node sunk toward the canvas, so it recedes rather than vanishing.
 *
 * The fade is folded into the node's OWN colours rather than carried as a
 * separate opacity, because every placement either renderer builds already reads
 * these, and a fade that only one of them applied would put a dim atomspace in
 * the browser and a bright one in the GIF. The border's own opacity is scaled
 * too, or a receded node keeps a full-strength outline.
 */
function faded(node: FrameNode, strength: number): FrameNode {
  return {
    ...node,
    fill: lerpColor(CANVAS_BG, node.fill, strength),
    border: lerpColor(CANVAS_BG, node.border, strength),
    textColor: lerpColor(CANVAS_BG, node.textColor, strength),
    borderOpacity: node.borderOpacity * strength,
  };
}

/** Everything that is not the call being reduced, sunk toward the canvas. */
export function receded(
  frames: readonly Frame[],
  semanticFrames: readonly ReductionFrame[],
  fires: ReadonlySet<string>,
): Frame[] {
  return frames.map((frame, index) => {
    const semantic = semanticFrames[index] as ReductionFrame;
    const turns = new Map(semantic.turns);
    const strengths = new Map<string, number>();
    for (const node of frame.nodes) {
      const slot = node.slot ?? "";
      if (!fires.has(slot)) {
        strengths.set(slot, STATIC_DIM);
      } else if ((turns.get(slot) ?? 0) > 0) {
        strengths.set(
          slot,
          Math.max(STATIC_DIM, PENDING_DIM - PENDING_STEP * ((turns.get(slot) as number) - 1)),
        );
      }
    }
    const nodes = frame.nodes.map((node) => {
      const strength = strengths.get(node.slot ?? "");
      return strength === undefined ? node : faded(node, strength);
    });
    // An edge recedes with the nodes it joins, or a faded atom keeps bright
    // wires and reads as something half drawn rather than something behind.
    const byKey = new Map(nodes.map((node) => [node.key, node]));
    const edges: FrameEdge[] = frame.edges.map((edge) => {
      const parent = byKey.get(edge.a);
      const strength =
        parent === undefined ? undefined : strengths.get(parent.slot ?? "");
      if (strength === undefined) return edge;
      return {
        ...edge,
        colorA: lerpColor(CANVAS_BG, edge.colorA, strength),
        colorB: lerpColor(CANVAS_BG, edge.colorB, strength),
      };
    });
    return { ...frame, nodes, edges };
  });
}

/** How a run is staged. */
export interface StageOptions {
  readonly bottomInset?: number;
  readonly minScale?: number;
  readonly maxGrowth?: number;
  readonly drift?: number;
  readonly effort?: number;
}

/** A whole run, arranged. */
export interface StagedRun {
  readonly frames: Frame[];
  /** Per frame, which box each cell is drawn in. */
  readonly holders: Map<string, string>[];
  /** The stage the arrangement needed, which is the nominal one unless it had
   *  to be magnified to keep a node readable. */
  readonly stage: readonly [number, number];
}

/**
 * Put every form in the box it belongs to, with the active call centred.
 *
 * A program's data and definitions are the space its calls run in. Nothing
 * rewrites them, so they must not move while a call reduces, and they are not
 * what to look at, so they must not hold the middle either: a stored fact
 * sitting in the centre of the frame took the attention of a step that never
 * touched it. They are therefore drawn inside the box of the space they live in,
 * faded the way the field behind a diagram is faded rather than cut away, and
 * pushed out of the middle by the call that is reducing.
 *
 * The whole run is handed to `arrange` at once rather than a turn at a time,
 * because what must not change between turns is decided from all of them.
 */
export function stage(
  frames: readonly Frame[],
  semanticFrames: readonly ReductionFrame[],
  options: StageOptions = {},
): StagedRun {
  if (frames.length !== semanticFrames.length) {
    throw new RangeError(
      `stage was given ${frames.length} frames and ${semanticFrames.length} of what they mean`,
    );
  }
  const fires = firingSlots(semanticFrames);
  const available = Math.max(120, STAGE_HEIGHT - (options.bottomInset ?? 0));
  const grouped = segments(semanticFrames);
  const measured = grouped.map((segment) =>
    measure(frames, semanticFrames, segment, fires),
  );
  if (!measured.some(({ step }) => step.forms.length > 0)) {
    return {
      frames: frames.map((frame) => ({ ...frame })),
      holders: frames.map(() => new Map<string, string>()),
      stage: [STAGE_WIDTH, STAGE_HEIGHT],
    };
  }
  const spaces = new Map<string, string>();
  grouped.forEach((segment, at) => {
    const own = new Map((semanticFrames[segment[0] as number] as ReductionFrame).spaces);
    for (const form of (measured[at] as Measured).step.forms) {
      if (!form.region.startsWith("parallel:")) continue;
      spaces.set(
        form.region,
        `space:${own.get(form.cell.split("~")[0] as string) ?? "&self"}`,
      );
    }
  });
  const keys = new Set<string>();
  for (const { step } of measured) for (const form of step.forms) keys.add(form.region);
  const placements = arrange(
    measured.map(({ step }) => step),
    regionsOf(keys, spaces),
    {
      width: STAGE_WIDTH,
      height: available,
      ...(options.minScale === undefined ? {} : { minScale: options.minScale }),
      ...(options.maxGrowth === undefined ? {} : { maxGrowth: options.maxGrowth }),
      drift: options.drift ?? DEFAULT_GRAPHER_SETTINGS.drift,
      effort: options.effort ?? DEFAULT_GRAPHER_SETTINGS.packEffort,
    },
  );
  const moved = new Map<number, { frame: Frame; holders: Map<string, string> }>();
  // The boxes as they are DRAWN: a rule's and a hyperpose's inside the space of
  // the call they belong to. The tree `arrange` allocates rooms by stands a
  // rule's box on the stage, since `beside` seats it afterwards; the one the
  // drawing hugs and keeps clear is this one.
  const drawnParents = new Map<string, string>();
  for (const root of programRegions(semanticFrames).regions) {
    for (const region of root.walk()) {
      for (const child of region.children) drawnParents.set(child.key, region.key);
    }
  }
  grouped.forEach((segment, at) => {
    for (const [index, made] of applied(
      frames,
      segment,
      measured[at] as Measured,
      placements[at] as Arrangement,
      drawnParents,
    )) {
      moved.set(index, made);
    }
  });
  const placed = frames.map(
    (frame, index) => moved.get(index)?.frame ?? { ...frame },
  );
  const holders = frames.map(
    (_frame, index) => moved.get(index)?.holders ?? new Map<string, string>(),
  );
  // Reported as the whole stage rather than the part the graph got, so
  // everything drawn on it -- the belt included -- is magnified by the same one
  // number.
  const growth =
    placements.length > 0 ? (placements[0] as Arrangement).stage[0] / STAGE_WIDTH : 1;
  return {
    frames: receded(placed, semanticFrames, fires),
    holders,
    stage: [STAGE_WIDTH * growth, STAGE_HEIGHT * growth],
  };
}
