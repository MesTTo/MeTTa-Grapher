/**
 * Purpose: point at a node in a settled drawing, and change what the program
 *   says there.
 * Assumes: the drawing on screen is a SETTLED state -- `model.editable` has
 *   said so -- so its nodes are where they came to rest and a point on screen
 *   names one of them.
 * Guarantees: a node is found by GEOMETRY rather than by anything written into
 *   the drawing, so nothing about the SVG has to change to make it clickable
 *   and the same arithmetic works for a drawing that came from a file.
 * Fails when: the pointer is not over a node, which answers null; and when an
 *   edit does not parse, which is the caller's to report.
 * Decides: an edit is expressed as SOURCE and reduced again, rather than
 *   patched into the frames. A reduction is what the frames mean, and the only
 *   thing that knows what the program does after a change is the engine.
 */

import type { Atom, MeTTa } from "metta-node";
import { text } from "../engine.js";
import { DEFAULT_STAGE } from "../frames.js";
import type { TraceNode } from "../graph.js";
import { replaceAt } from "../reduce-walk.js";
import { parseProgramTops } from "../serialize.js";
import type { Program, Run } from "./model.js";

/**
 * Where a point on screen falls in a drawing's own stage coordinates.
 *
 * The drawing is written with a `viewBox` and a width and height whose aspects
 * do NOT agree: the height is half the width by construction, and the stage is
 * whatever the layout needed. So the browser fits the viewBox inside the box
 * and centres what is left over, which is what `xMidYMid meet` means, and a
 * mapping that took the width alone was out by half the letterbox -- 38 pixels
 * on a 853-wide drawing, which is three nodes.
 *
 * One scale, the smaller of the two, and the slack split evenly. That is the
 * whole of the rule.
 */
export function inDrawing(
  stage: { readonly width: number; readonly height: number },
  rect: DOMRect,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  if (!(stage.width > 0) || !(stage.height > 0) || !(rect.width > 0) || !(rect.height > 0)) {
    return null;
  }
  const scale = Math.min(rect.width / stage.width, rect.height / stage.height);
  if (!(scale > 0)) return null;
  const slackX = (rect.width - stage.width * scale) / 2;
  const slackY = (rect.height - stage.height * scale) / 2;
  return {
    x: (clientX - rect.left - slackX) / scale,
    y: (clientY - rect.top - slackY) / scale,
  };
}

/**
 * A point on the page, in the drawing's own coordinates.
 *
 * One place, because it is the conversion that made the hit test miss by three
 * nodes: a drawing's `viewBox` and its width and height do not share an aspect,
 * so the browser fits the box and centres the slack, and `inDrawing` is what
 * accounts for that. A copy of it is a copy of that defect waiting to be fixed
 * once.
 */
function atFrame(
  run: Run,
  step: number,
  rect: DOMRect,
  clientX: number,
  clientY: number,
): { at: { x: number; y: number }; frame: Run["frames"][number] } | null {
  const frame = run.frames[step];
  if (frame === undefined) return null;
  const stage = inDrawing(frame.stage ?? DEFAULT_STAGE, rect, clientX, clientY);
  if (stage === null) return null;
  const viewport = frame.viewport;
  return {
    frame,
    at: {
      x: (stage.x - viewport.panX) / Math.max(1e-6, viewport.scale),
      y: (stage.y - viewport.panY) / Math.max(1e-6, viewport.scale),
    },
  };
}

/**
 * The node under a point, or null.
 *
 * The drawing's own camera is undone first: a frame is drawn inside a group
 * that pans and scales, so a point on screen is in stage units and a node is in
 * frame units.
 */
export function nodeAt(
  run: Run,
  step: number,
  rect: DOMRect,
  clientX: number,
  clientY: number,
): TraceNode | null {
  const found = atFrame(run, step, rect, clientX, clientY);
  if (found === null) return null;
  const { at, frame } = found;
  let best: TraceNode | null = null;
  let nearest = Infinity;
  for (const node of frame.nodes as readonly TraceNode[]) {
    if (node.at === undefined) continue;
    const half = Math.max(11, node.width / 2) * (node.scale ?? 1);
    const tall = 11 * (node.scale ?? 1);
    const dx = Math.abs(at.x - node.x);
    const dy = Math.abs(at.y - node.y);
    if (dx > half || dy > tall) continue;
    const distance = dx + dy;
    if (distance < nearest) {
      nearest = distance;
      best = node;
    }
  }
  return best;
}

/**
 * The nearest node to a point, however far away it is.
 *
 * `nodeAt` answers only when the point is INSIDE a node, which is what pointing
 * at one means. This answers which FORM the pointer is over: pressing on an
 * edge, or in the space a form occupies, is pressing on that form, and the
 * nearest node names its component. Bounded so a press in the empty half of a
 * drawing is not claimed by a form on the other side of it.
 */
export function formAt(
  run: Run,
  step: number,
  rect: DOMRect,
  clientX: number,
  clientY: number,
  reach = 90,
): TraceNode | null {
  const found = atFrame(run, step, rect, clientX, clientY);
  if (found === null) return null;
  const { at, frame } = found;
  let best: TraceNode | null = null;
  let nearest = reach;
  for (const node of frame.nodes as readonly TraceNode[]) {
    if (node.at === undefined) continue;
    const away = Math.hypot(at.x - node.x, at.y - node.y);
    if (away < nearest) {
      nearest = away;
      best = node;
    }
  }
  return best;
}

/** A program's tops, split into what it defines and what it asks. */
export interface Split {
  readonly definitions: readonly Atom[];
  readonly calls: readonly Atom[];
}

export function split(engine: MeTTa, source: string): Split {
  const tops = parseProgramTops(engine, source);
  return {
    definitions: tops.filter((form) => !form.bang).map((form) => form.atom),
    calls: tops.filter((form) => form.bang).map((form) => form.atom),
  };
}

/** Those tops, written back as a program. */
export function sourceOf(definitions: readonly Atom[], calls: readonly Atom[]): string {
  return [...definitions.map((atom) => text(atom)), ...calls.map((atom) => `!${text(atom)}`)].join(
    "\n",
  );
}

/**
 * The program a node's new text makes, and where the reduction has to pick up.
 *
 * At the OPENING state the frontier is the program's own calls, so an edit
 * there is an edit to the program and it runs from the start. At any later
 * settled state the frontier is what the reduction had reached, so the edit
 * asks a different question from that point: the definitions still hold, the
 * calls are what the reduction was working on, and everything before the edit
 * already happened and is kept.
 */
export interface Edited {
  /** The program to reduce, as source. */
  readonly source: string;
  /** How many settled states of the old run are kept in front of it. */
  readonly keep: number;
  /** Whether this is the program itself, so its source is replaced too. */
  readonly whole: boolean;
}

export function edited(
  engine: MeTTa,
  program: Program,
  step: number,
  node: TraceNode,
  said: string,
): Edited {
  const run = program.run;
  if (run === null) throw new RangeError("this program has not run");
  const semantic = run.semantic[step];
  if (semantic === undefined) throw new RangeError(`this run has no step ${step}`);
  const written = parseProgramTops(engine, said);
  const only = written[0];
  if (written.length !== 1 || only === undefined || only.bang) {
    throw new RangeError(`${said} is not one atom`);
  }
  const { definitions } = split(engine, program.source);
  // Which term of the frontier the node belongs to, and where inside it.
  const cell = node.cell ?? node.slot ?? "";
  const which = Math.max(0, cellIndex(semantic, cell));
  const terms = [...semantic.frontier];
  const target = terms[which];
  if (target === undefined) throw new RangeError(`this state has no term ${which}`);
  // A frontier at a later state holds two kinds of thing: the terms being
  // reduced, and the equation INSTANCES drawn beside them to show what matched.
  // Only the first kind is a question to ask again. Asking an instance is
  // asking the engine to run an equation, which is what
  // `(= (twice $a) (* 2 $a))` as a call means, and it answers with a refusal
  // about running `*` backwards.
  const asked = calls(semantic, terms);
  if (which >= asked.length) {
    throw new RangeError(
      "that node is part of the equation that matched, not of the call. Change " +
        "the equation in the program's source and the whole run follows.",
    );
  }
  const carried = [...asked];
  carried[which] = replaceAt(target, [...node.at], only.atom);
  return {
    source: sourceOf(definitions, carried),
    keep: step,
    whole: step === 0,
  };
}

/**
 * Which frontier term a cell names.
 *
 * A frame names its heads through `slots` when it has them and numbers them
 * `h0`, `h1` otherwise, which is what `regions.cellsOf` reads; the index is the
 * position in that list, and the frontier is in the same order.
 */
function cellIndex(semantic: { readonly slots: readonly string[] | null }, cell: string): number {
  const slots = semantic.slots ?? [];
  const named = slots.indexOf(cell);
  if (named >= 0) return named;
  const numbered = /^h(\d+)$/.exec(cell);
  return numbered === null ? 0 : Number(numbered[1]);
}

/**
 * The frontier's terms that are CALLS, without the equation instances.
 *
 * A match is drawn as a cell of its own beside the call it fired on, and those
 * cells are the last ones inside the focus, in `matches` order. Everything
 * before them is what the reduction is actually working on.
 * [source: pettagrapher/anim.py `binding_groups`, which names the same cells
 *   the same way; commit=b3a16c331043c09c2d490155a1191abe49699ae5]
 */
function calls(
  semantic: { readonly focus: readonly [number, number] | null; readonly matches: readonly unknown[] },
  terms: readonly Atom[],
): readonly Atom[] {
  if (semantic.matches.length === 0) return terms;
  const [offset, count] = semantic.focus ?? [0, terms.length];
  const first = offset + count - semantic.matches.length;
  return terms.slice(0, Math.max(0, first));
}
