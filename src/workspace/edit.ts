/**
 * Purpose: point at a node of a drawing on screen, and change what the program
 *   says there -- what one atom is, or which calls the reader steps over.
 * Assumes: `model.editable` has said the program can be pointed at, and a
 *   `Drawn` pairs the drawing on screen, settled or part way through a step,
 *   with the settled state it is at or heading for [source
 *   2026-10-01T01:23:19+10:00: src/workspace/app/input.ts `editAt` asks
 *   `editable` before `viewOf`, which pairs `frameAt` at the cursor with
 *   `drawingStep`].
 * Guarantees: a node is found by GEOMETRY rather than by anything written into
 *   the drawing, so nothing about the SVG has to change to make it clickable
 *   and the same arithmetic works for a drawing that came from a file. A point
 *   is on a node when it is inside the box of the outline that node is drawn
 *   with, at any scale, and on the nearest of several
 *   [tested 2026-09-27T06:50:15+10:00: test/workspace.test.ts "a node is
 *   found over its outline and not beside it, at any scale"].
 *   `steppedOver` rewrites the program's own `(setting evaluation step-over)`
 *   line, before its first call, and leaves every other byte of the source
 *   where the reader wrote it, so a choice made by pressing a drawing is one
 *   the program carries and Share keeps
 *   [tested 2026-10-06T12:00:00+11:00: test/step-over.test.ts "writes the
 *   program's own line before its first call, and leaves the rest of the
 *   source alone"].
 * Fails when: the pointer is not over a node, which answers null; and when an
 *   edit does not parse, which is the caller's to report.
 * Decides: an edit is expressed as SOURCE and reduced again, rather than
 *   patched into the frames. A reduction is what the frames mean, and the only
 *   thing that knows what the program does after a change is the engine.
 */

import { Expression, Sym, type Atom, type MeTTa } from "tsmetta";
import { text } from "../engine.js";
import { DEFAULT_STAGE, type DrawnFrame } from "../frames.js";
import type { TraceNode } from "../graph.js";
import { functionNames } from "../graph-frames.js";
import { replaceAt } from "../reduce-walk.js";
import { parseProgramTops } from "../serialize.js";
import { headNames } from "../settings.js";
import { outlineHalves } from "../shapes.js";
import { locatedForms } from "./transfer.js";
import type { Nudge } from "./nudge.js";
import type { SourceProgram, Run } from "./model.js";

/**
 * A drawing on screen: what is drawn, what it means, where it sits, and where
 * the reader has put its nodes.
 *
 * `shown` and `run[step]` are two different things and both are needed. The
 * drawing between two settled states is INTERPOLATED -- its camera and every
 * node position are part way through the step -- so a pointer is over `shown`.
 * What a node under that pointer MEANS, its path inside its term and the cell
 * it belongs to, only the settled state says. Asking the settled state where a
 * node is aims at where it will be when the step finishes rather than where it
 * is; asking the drawing what a node is gets nothing, because a drawn placement
 * carries no path.
 *
 * The nudges are here because leaving them out was the defect: a node dragged
 * somewhere else went on answering presses at the position the layout had given
 * it, so it could not be picked up again or edited once moved.
 */
export interface Drawn {
  readonly run: Run;
  /** The settled state this drawing is at, or is heading for. */
  readonly step: number;
  /** The drawing actually on screen. */
  readonly shown: DrawnFrame;
  readonly rect: DOMRect;
  readonly nudges: ReadonlyMap<string, Nudge>;
}

/** How a drawing's own box is fitted into the box on screen. */
interface Fitting {
  /** Screen pixels to one stage unit. */
  readonly fit: number;
  readonly slackX: number;
  readonly slackY: number;
}

/**
 * The letterbox a drawing is shown in.
 *
 * The drawing is written with a `viewBox` and a width and height whose aspects
 * do NOT agree: the height is half the width by construction, and the stage is
 * whatever the layout needed. So the browser fits the viewBox inside the box
 * and centres what is left over, which is what `xMidYMid meet` means, and a
 * mapping that took the width alone was out by half the letterbox -- 38 pixels
 * on a 853-wide drawing, which is three nodes.
 *
 * One scale, the smaller of the two, and the slack split evenly. That is the
 * whole of the rule, and it is written once so that reading a point off the
 * screen and putting something back onto it cannot disagree about it.
 */
function fitting(
  stage: { readonly width: number; readonly height: number },
  rect: { readonly width: number; readonly height: number },
): Fitting | null {
  if (!(stage.width > 0) || !(stage.height > 0) || !(rect.width > 0) || !(rect.height > 0)) {
    return null;
  }
  const fit = Math.min(rect.width / stage.width, rect.height / stage.height);
  if (!(fit > 0)) return null;
  return {
    fit,
    slackX: (rect.width - stage.width * fit) / 2,
    slackY: (rect.height - stage.height * fit) / 2,
  };
}

/** Where a point on screen falls in a drawing's own stage coordinates. */
export function inDrawing(
  stage: { readonly width: number; readonly height: number },
  rect: DOMRect,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  const fitted = fitting(stage, rect);
  if (fitted === null) return null;
  return {
    x: (clientX - rect.left - fitted.slackX) / fitted.fit,
    y: (clientY - rect.top - fitted.slackY) / fitted.fit,
  };
}

/** A point on the page, in the drawing's own coordinates. */
function atFrame(drawn: Drawn, clientX: number, clientY: number): { x: number; y: number } | null {
  const stage = inDrawing(drawn.shown.stage ?? DEFAULT_STAGE, drawn.rect, clientX, clientY);
  if (stage === null) return null;
  const viewport = drawn.shown.viewport;
  return {
    x: (stage.x - viewport.panX) / Math.max(1e-6, viewport.scale),
    y: (stage.y - viewport.panY) / Math.max(1e-6, viewport.scale),
  };
}

/** Where a point in a frame's own coordinates lands on the page, and at what size. */
export interface OnScreen {
  /** In client coordinates, the same ones a pointer event reports. */
  readonly x: number;
  readonly y: number;
  /**
   * Screen pixels to one frame unit.
   *
   * Both the drawing's camera and the letterbox, so something drawn beside a
   * node at this scale is the size that node is on screen at this zoom.
   */
  readonly scale: number;
}

/**
 * The inverse of `atFrame`: a node's own position, back on the page.
 *
 * What an editor placed ON a node needs. It reads the same letterbox and the
 * same camera as the hit test, in the other direction, so the two cannot land
 * in different places.
 */
export function onScreen(
  drawn: Drawn,
  at: { readonly x: number; readonly y: number },
): OnScreen | null {
  const fitted = fitting(drawn.shown.stage ?? DEFAULT_STAGE, drawn.rect);
  if (fitted === null) return null;
  const viewport = drawn.shown.viewport;
  const zoom = Math.max(1e-6, viewport.scale);
  return {
    x: drawn.rect.left + fitted.slackX + (at.x * zoom + viewport.panX) * fitted.fit,
    y: drawn.rect.top + fitted.slackY + (at.y * zoom + viewport.panY) * fitted.fit,
    scale: fitted.fit * zoom,
  };
}

/**
 * Where a node is DRAWN: where this drawing puts it, plus where the reader
 * moved it to. `nudged` applies the same offset when the frame is painted.
 */
export function drawnAt(node: { readonly key: string }, drawn: Drawn): { x: number; y: number } | null {
  const placed = drawn.shown.nodes.find((one) => one.key === node.key);
  if (placed === undefined) return null;
  const nudge = drawn.nudges.get(node.key);
  if (nudge === undefined) return { x: placed.x, y: placed.y };
  return { x: placed.x + nudge.dx, y: placed.y + nudge.dy };
}

/**
 * Every node of the settled state, at the place the drawing puts it.
 *
 * The pair is what a hit test needs: identity and path from the settled state,
 * position from the drawing. A node the drawing does not show -- one that has
 * already left -- is not something to point at.
 */
function pointable(
  drawn: Drawn,
): { node: TraceNode; x: number; y: number }[] {
  const frame = drawn.run.frames[drawn.step];
  if (frame === undefined) return [];
  const where = new Map(drawn.shown.nodes.map((one) => [one.key, one] as const));
  const found: { node: TraceNode; x: number; y: number }[] = [];
  for (const node of frame.nodes as readonly TraceNode[]) {
    if (node.at === undefined) continue;
    const placed = where.get(node.key);
    if (placed === undefined) continue;
    const nudge = drawn.nudges.get(node.key);
    found.push({
      node,
      x: placed.x + (nudge?.dx ?? 0),
      y: placed.y + (nudge?.dy ?? 0),
    });
  }
  return found;
}

/**
 * The node under a point, or null.
 *
 * The drawing's own camera is undone first: a frame is drawn inside a group
 * that pans and scales, so a point on screen is in stage units and a node is in
 * frame units. A node is under the point when the point is inside the box of
 * its outline. That box used to scale the width again, which already carries
 * the node's scale, so on a drawing magnified 1.47 times a click 23 units
 * beside a node opened its editor [found 2026-09-27 by
 * tools/workspace-interactions.mjs checkPlanePresses].
 */
export function nodeAt(drawn: Drawn, clientX: number, clientY: number): TraceNode | null {
  const at = atFrame(drawn, clientX, clientY);
  if (at === null) return null;
  let best: TraceNode | null = null;
  let nearest = Infinity;
  for (const { node, x, y } of pointable(drawn)) {
    const { halfWidth, halfHeight } = outlineHalves(node.width, node.scale ?? 1);
    const dx = Math.abs(at.x - x);
    const dy = Math.abs(at.y - y);
    if (dx > halfWidth || dy > halfHeight) continue;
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
  drawn: Drawn,
  clientX: number,
  clientY: number,
  reach = 90,
): TraceNode | null {
  return nearestForm(drawn, clientX, clientY, reach)?.node ?? null;
}

/**
 * Which of several drawings a press is on, or null for the plane.
 *
 * The drawing whose nearest node is nearest, within the reach that says a press
 * inside ONE drawing is over a form at all -- so a press the same distance from
 * everything is a press on the grid. Drawings paint outside their own boxes and
 * over each other, so the box a point falls in says nothing about what the
 * reader is aiming at: routing by the topmost box picked up the neighbour, and
 * routing by the nearest node at any distance picked up a drawing when the
 * reader was aiming at the grid two hundred pixels from it [both reported
 * 2026-09-06].
 */
export function pressedAmong<T>(
  drawings: readonly { readonly id: T; readonly view: Drawn }[],
  clientX: number,
  clientY: number,
  reach = 90,
): T | null {
  let best: T | null = null;
  let nearest = reach;
  for (const { id, view } of drawings) {
    // Bounded by the best so far, so only a strictly nearer node takes over.
    const found = nearestForm(view, clientX, clientY, nearest);
    if (found !== null) {
      nearest = found.away;
      best = id;
    }
  }
  return best;
}

/** That node, and how far away it is, for a caller choosing between drawings. */
export function nearestForm(
  drawn: Drawn,
  clientX: number,
  clientY: number,
  reach = 90,
): { node: TraceNode; away: number } | null {
  const at = atFrame(drawn, clientX, clientY);
  if (at === null) return null;
  let best: TraceNode | null = null;
  let nearest = reach;
  for (const { node, x, y } of pointable(drawn)) {
    const away = Math.hypot(at.x - x, at.y - y);
    if (away < nearest) {
      nearest = away;
      best = node;
    }
  }
  return best === null ? null : { node: best, away: nearest };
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
  program: SourceProgram,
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
 * [source 2026-09-26T23:28:42+10:00: src/regions.ts `bindingGroups`,
 *   which names the same cells the same way]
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

/** A program with one call's head added to, or taken out of, the heads it steps over. */
export interface Stepped {
  /** The program to reduce, as source. */
  readonly source: string;
  /** The head that was pressed, as the drawing spells it. */
  readonly head: string;
  /** Every head the program now steps over, in the order its own line names them. */
  readonly over: readonly string[];
  /** Whether that head is one of them, so a caller can say what the press did. */
  readonly stepping: boolean;
}

/**
 * The heads one `!(add-atom &mettagrapher (= (setting evaluation step-over)
 * LIST))` names, or null for any other atom.
 *
 * The equation is read as the program wrote it, not as the engine evaluates it,
 * because a press edits that line rather than asking what it answered: a line
 * the reader cannot see changed would lose its choice the moment the program is
 * shared. A list written `(quote (foo bar))` names the same heads, and keeps
 * them when the press writes the line back as strings
 * [source 2026-10-06T12:00:00+11:00: docs/settings.md, `evaluation step-over`].
 */
function stepOverLine(atom: Atom): readonly string[] | null {
  if (!(atom instanceof Expression)) return null;
  const [add, space, setting] = atom.items;
  if (!(add instanceof Sym) || text(add) !== "add-atom") return null;
  if (!(space instanceof Sym) || text(space) !== "&mettagrapher") return null;
  if (!(setting instanceof Expression)) return null;
  const [equals, path, value] = setting.items;
  if (!(equals instanceof Sym) || text(equals) !== "=") return null;
  if (!(path instanceof Expression) || text(path) !== "(setting evaluation step-over)") return null;
  const quoted = value instanceof Expression && value.items.length === 2 &&
    value.items[0] instanceof Sym && text(value.items[0]) === "quote" ? value.items[1] : value;
  return quoted === undefined ? null : headNames(quoted);
}

/**
 * The program with the head of the call `node` is the head of stepped over, or
 * stepped into again.
 *
 * The choice lives in the program's own `(setting evaluation step-over)` line,
 * because a drawing that only knew it would lose it when the program is
 * shared, and a reader cannot see what a picture keeps to itself. The line
 * stands before the program's first call, since a setting governs the calls
 * after it and anywhere later would leave the calls before it stepped into.
 *
 * Fails when the node is not the head of a call -- of an equation drawn beside
 * one, or of a value -- which is the caller's to report.
 */
export function steppedOver(engine: MeTTa, program: SourceProgram, step: number, node: TraceNode): Stepped {
  const run = program.run;
  if (run === null) throw new RangeError("this program has not run");
  const semantic = run.semantic[step];
  if (semantic === undefined) throw new RangeError(`this run has no step ${step}`);
  const which = Math.max(0, cellIndex(semantic, node.cell ?? node.slot ?? ""));
  const target = semantic.frontier[which];
  if (target === undefined) throw new RangeError(`this state has no term ${which}`);
  if (which >= calls(semantic, semantic.frontier).length) {
    throw new RangeError("that node is part of the equation that matched, not of the call. A call is stepped over by its head");
  }
  const head = target instanceof Expression ? target.items[0] : undefined;
  // A call is drawn as its head, at the root of its term, with its arguments
  // under it: the node at [0] of anything else is a value's or an equation's
  // own part, which is not a call to step over.
  if (!(head instanceof Sym) || node.at?.length !== 0) {
    throw new RangeError(`a call is stepped over by its head, and ${node.text} is not one`);
  }
  const name = text(head);
  if (!functionNames(run.semantic).has(name)) {
    throw new RangeError(`${name} is not a head the program writes equations for: its calls already answer in one step`);
  }
  const forms = locatedForms(engine, program.source);
  const lines = forms.flatMap((form) => {
    const names = form.bang ? stepOverLine(form.atom) : null;
    return names === null ? [] : [{ form, names }];
  });
  const written = [...new Set(lines.flatMap((line) => line.names))];
  const stepping = !written.includes(name);
  const over = stepping ? [...written, name] : written.filter((one) => one !== name);
  const line = `!(add-atom &mettagrapher (= (setting evaluation step-over) (${over.map((one) => JSON.stringify(one)).join(" ")})))`;
  if (lines.length > 0) {
    // A program that already writes the line keeps it where it wrote it; a
    // second line would have been refused where it ran, which is the program's
    // to fix rather than this press's to hide.
    const first = lines[0]!.form;
    return { source: `${program.source.slice(0, first.start)}${line}${program.source.slice(first.end)}`, head: name, over, stepping };
  }
  const at = forms.find((form) => form.bang)?.start ?? program.source.length;
  const before = program.source.slice(0, at);
  const separator = before === "" || before.endsWith("\n") ? "" : "\n";
  return { source: `${before}${separator}${line}\n${program.source.slice(at)}`, head: name, over, stepping };
}
