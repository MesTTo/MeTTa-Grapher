/**
 * Purpose: what a press on the canvas does, from the press to its release or
 *   cancel: dragging a space, a graph or a set-aside fragment, panning the
 *   plane, clicking a program's node open for editing, or Alt-clicking a call's
 *   head to step over it; and the wheel's zoom.
 * Guarantees: only a graph root or space label of a program with a current run,
 *   or an aside root whose fragment its source still holds, moves what is
 *   drawn. Every other primary press on the canvas is on the plane: once it has
 *   travelled PICKED_UP screen pixels it pans by exactly the drag; released
 *   before that it is a click, which selects the program `pressedOn` names and
 *   opens the editor on the node under the release, or steps over the call the
 *   node heads under Alt, pausing that program;
 *   cancelled, it puts the plane back and is neither. Captured gestures pause
 *   their exact drawing and cannot overwrite a newer source revision [tested
 *   2026-09-27T06:50:15+10:00: node tools/workspace-page.mjs --check, which
 *   runs tools/workspace-interactions.mjs (checkPlanePresses and the drags from
 *   a child node, a block glyph, an aside fragment off its root and a stale
 *   graph root), tools/workspace-transitions.mjs and
 *   tools/workspace-presentation.mjs].
 * Owns resources: listeners on the canvas for presses and the wheel, one on the
 *   document for Escape and one on window that cancels a press on blur, all
 *   living with the tab [source 2026-10-01T00:53:42+10:00:
 *   src/workspace/app/input.ts `attach`].
 * Decides: `PICKED_UP`, the 4 screen pixels between a click and a drag [source:
 *   https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/options.ts#L299,
 *   dragDistanceSquared 16], and what sits on the plane rather than being part
 *   of it [source 2026-10-01T00:57:08+10:00: src/workspace/app/input.ts
 *   `CHROME`].
 */

import { drawingStep, editable, type Placement, type Run } from "../model.js";
import { isStateCell } from "../../regions.js";
import { slotOf } from "../../cells.js";
import { asides, type Aside } from "../transfer.js";
import { type Drawn, nodeAt, pressedAmong } from "../edit.js";
import type { TraceNode } from "../../graph.js";
import { frameAt } from "../run.js";
import type { SpaceOffset } from "../../space-placement.js";
import { centred } from "../spring.js";
import type { Workbench } from "./workbench.js";

/**
 * The one gesture the canvas holds. A `plane` press has no drag of its own:
 * it pans from `pan` once it has `moved`, and `on` is the program it selects
 * if it turns out to be a click.
 */
export type Gesture =
  | { kind: "plane"; pointer: number; from: Placement; pan: Placement; moved: boolean; on: string | null }
  | { kind: "space"; pointer: number; id: string; source: string; key: string; inverse: DOMMatrix; from: DOMPoint; offset: SpaceOffset }
  | { kind: "aside"; pointer: number; id: string; source: string; fragment: Aside; node: HTMLElement; from: Placement; at: Placement; moved: boolean }
  | { kind: "graph"; pointer: number; id: string; cell: string; path: readonly number[]; source: string; run: Run;
      inverse: DOMMatrix; from: DOMPoint; anchor: Placement; start: Placement; moved: boolean;
      previous: ReadonlyMap<string, SpaceOffset>; offset: SpaceOffset };

/** The input part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createInput(ctx: Workbench) {
  /**
   * Screen pixels separating a click from a drag: the same 4 that tldraw's
   * dragDistanceSquared of 16 asks for
   * [source: https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/options.ts#L299].
   */
  const PICKED_UP = 4;

  function viewOf(id: string, rect: DOMRect): Drawn | null {
    const card = ctx.programs.find(id);
    const one = card.program;
    if (one.run === null) return null;
    return {
      run: one.run,
      step: drawingStep(one.run, one.cursor),
      shown: frameAt(ctx.drawing.visibleRun(card)!, one.cursor, ctx.law),
      rect,
      nudges: card.nudges,
    };
  }

  /**
   * Keep the pointer aimed at the canvas for the rest of the gesture.
   *
   * Best effort. A pointer the browser does not have an active record of --
   * a synthetic one, or an input it does not track -- refuses to be captured,
   * and losing the capture costs events outside the canvas rather than the
   * whole drag. It is not worth ending a gesture over.
   */
  function capture(event: PointerEvent, on: HTMLElement = ctx.canvas): void {
    try {
      on.setPointerCapture(event.pointerId);
    } catch {
      // The gesture goes on without it.
    }
  }

  /** What sits ON the plane rather than being part of it. */
  const CHROME = ".ws-tools, .ws-unshelve, .ws-notices, .ws-node-editor, .ws-empty";

  /**
   * Which program a click is on, or null for the plane.
   *
   * Only a click: a press anywhere but a handle pans once it travels, whatever
   * this names.
   *
   * Not the topmost element under the pointer. A drawing paints OUTSIDE its own
   * box -- the SVG is `overflow: visible`, which is what lets a form spill past
   * the card holding it -- so a program's faint edge lies over its neighbour
   * and took the press: a reader aiming at one graph picked up another
   * [reported 2026-09-06]. Every visible drawing is asked how far its nearest
   * node is and `pressedAmong` decides, within the reach `formAt` uses inside
   * one drawing: the first version of this asked at ANY distance, so a press
   * on the grid near a card dragged the card instead of panning [reported
   * 2026-09-06]. A program with nothing drawn yet is its card, and its card is
   * what a press inside it is on.
   */
  function pressedOn(clientX: number, clientY: number): HTMLElement | null {
    const drawn: { id: HTMLElement; view: Drawn }[] = [];
    let blank: HTMLElement | null = null;
    for (const holder of ctx.world.querySelectorAll<HTMLElement>(".ws-graph")) {
      const id = holder.dataset["id"];
      const card = id === undefined ? undefined : ctx.cards.get(id);
      if (id === undefined || card === undefined || !card.program.visible) continue;
      const rect = holder.getBoundingClientRect();
      const view = viewOf(id, rect);
      if (view !== null) {
        drawn.push({ id: holder, view });
      } else if (
        blank === null &&
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        blank = holder;
      }
    }
    return pressedAmong(drawn, clientX, clientY) ?? blank;
  }

  /**
   * Do something to the node of an editable graph under a point, stopping its
   * program there. Nothing happens when no such node is under it.
   */
  function nodeAtPress(id: string, clientX: number, clientY: number, act: (id: string, view: Drawn, node: TraceNode) => void): void {
    const card = ctx.programs.find(id);
    const one = card.program;
    const view = editable(one) && one.view === "graph" ? viewOf(id, card.node.getBoundingClientRect()) : null;
    const node = view === null ? null : nodeAt(view, clientX, clientY);
    if (view === null || node === null) return;
    one.playing = false;
    card.returning = null;
    ctx.sidebar.paintEntry(id);
    act(id, view, node);
  }

  /** Open the node of an editable graph under a point for editing, stopping its program there. */
  function editAt(id: string, clientX: number, clientY: number): void {
    nodeAtPress(id, clientX, clientY, (which, view, node) => ctx.editing.openEditor(which, view, node));
  }

  /**
   * Step over, or back into, the call whose head is under a point, which is
   * what a press with Alt asks for: the program says which heads it steps over,
   * and the drawing follows from what it says.
   */
  function stepOverAt(id: string, clientX: number, clientY: number): void {
    nodeAtPress(id, clientX, clientY, (which, _view, node) => { void ctx.editing.stepOver(which, node); });
  }

  /**
   * What a press starts. A space label or graph root of a program with a
   * current run starts that drag, and so does an aside root whose fragment the
   * source still holds; every other press is on the plane, including one on
   * those same things when they cannot start now.
   *
   * A press on the plane does not know yet whether it is a click or a pan, and
   * it does not have to. Deciding at the press was the defect: a press that
   * `pressedOn` claimed for a drawing started nothing, so a drag from anywhere
   * within a drawing's reach left the plane where it was, and during playback
   * that dead zone moved with the nodes [reported 2026-09-27]. It is decided by
   * distance, as tldraw's hand tool decides it: Pointing waits until the
   * pointer has travelled 4 screen pixels, and Dragging then pans by the whole
   * displacement from the press
   * [source: https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/tldraw/src/lib/tools/HandTool/childStates/Pointing.ts#L15-L27,
   *   https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/tldraw/src/lib/tools/HandTool/childStates/Dragging.ts#L43-L51,
   *   https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/editor/Editor.ts#L11332-L11345].
   * d3-zoom's clickDistance draws the same line between a click and a drag
   * [source: https://github.com/d3/d3-zoom/blob/debbe3d76d86ea96965ed4cc61beb6bdf7238156/src/zoom.js#L285-L301].
   */
  function pressed(event: PointerEvent, target: HTMLElement): Gesture {
    const pointer = event.pointerId;
    const plane = (on: string | null): Gesture =>
      ({ kind: "plane", pointer, from: { x: event.clientX, y: event.clientY }, pan: ctx.workspace.pan, moved: false, on });
    const aside = target.closest<HTMLElement>(".ws-fragment");
    if (aside !== null) {
      const id = aside.dataset["program"]!;
      const source = ctx.programs.find(id).program.source;
      const fragment = target.closest(".ws-fragment-root") === null ? undefined :
        asides(source).find((one) => one.id === aside.dataset["fragment"]);
      if (fragment === undefined) return plane(null);
      ctx.sidebar.select(id);
      return { kind: "aside", pointer, id, source, fragment, node: aside,
        from: ctx.transfers.worldPoint(event.clientX, event.clientY), at: fragment, moved: false };
    }
    const handle = target.closest<SVGGraphicsElement>(".ws-space-handle, .ws-graph-root");
    if (handle !== null) {
      const id = handle.closest<HTMLElement>(".ws-graph")!.dataset["id"]!;
      const card = ctx.programs.find(id);
      const run = card.program.stale ? null : card.program.run;
      const matrix = run === null ? null : (handle.parentElement as unknown as SVGGElement).getScreenCTM();
      if (run === null || matrix === null) return plane(null);
      const inverse = matrix.inverse();
      const from = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
      ctx.sidebar.select(id);
      card.program.playing = false;
      card.returning = null;
      card.held = 0;
      ctx.sidebar.paintEntry(id);
      if (handle.classList.contains("ws-space-handle")) {
        const key = handle.dataset["space"]!;
        return { kind: "space", pointer, id, source: card.program.source, key, inverse, from,
          offset: card.spaces.get(key) ?? { x: 0, y: 0 } };
      }
      const cell = handle.dataset["cell"]!;
      const point = new DOMPoint(Number(handle.dataset["x"]), Number(handle.dataset["y"])).matrixTransform(matrix);
      return { kind: "graph", pointer, id, cell,
        path: JSON.parse(handle.dataset["path"]!), source: card.program.source, run,
        inverse, from, anchor: ctx.transfers.worldPoint(point.x, point.y), start: ctx.transfers.worldPoint(event.clientX, event.clientY),
        moved: false, previous: new Map(card.cells), offset: card.cells.get(cell) ?? { x: 0, y: 0 } };
    }
    const holder = target.closest(".mg-node, .blk-glyph, .blk-hit")?.closest<HTMLElement>(".ws-graph") ?? pressedOn(event.clientX, event.clientY);
    return plane(holder?.dataset["id"] ?? null);
  }

  function release(event: PointerEvent): void {
    const held = ctx.gesture;
    if (held === null || held.pointer !== event.pointerId) return;
    ctx.gesture = null;
    ctx.canvas.style.cursor = "";
    const cancelled = event.type !== "pointerup";
    // A press that became a click, a drag or a pan hands the camera to the
    // reader; a cancelled one leaves it with whoever had it, and a motion that
    // waited for the press carries on.
    if (!cancelled) ctx.camera.take();
    else ctx.loop.wake();
    if (held.kind === "plane") {
      if (cancelled) {
        // Neither a click nor a pan: the plane goes back to where the press found it.
        if (held.moved) {
          ctx.workspace.pan = held.pan;
          ctx.drawing.paintWorld();
        }
      } else if (!held.moved && held.on !== null && ctx.cards.has(held.on)) {
        // A click, read at the release: the program stops here, so the node is
        // the one in the drawing the editor opens over.
        ctx.sidebar.select(held.on);
        if (event.altKey) stepOverAt(held.on, event.clientX, event.clientY);
        else editAt(held.on, event.clientX, event.clientY);
      }
      return;
    }
    const card = ctx.cards.get(held.id);
    if (card === undefined) return;
    if (card.program.source !== held.source) return;
    if (held.kind === "aside") {
      if (!cancelled && held.moved) void ctx.transfers.transferGraph(held.id, held.fragment, ctx.transfers.dropAt(held.at), held.at);
      else held.node.style.transform = centred(held.fragment.x, held.fragment.y);
    } else if (held.kind === "space") {
      if (cancelled) ctx.drawing.moveSpace(card, held.key, held.offset);
    } else {
      if (card.program.run !== held.run) return;
      const restore = () => {
        card.cells.clear();
        for (const [key, value] of held.previous) card.cells.set(key, value);
        card.placed = null;
        card.moved += 1;
        ctx.drawing.paintProgram(held.id);
      };
      if (cancelled) { restore(); return; }
      if (!held.moved) {
        if (event.altKey) stepOverAt(held.id, event.clientX, event.clientY);
        else editAt(held.id, event.clientX, event.clientY);
        return;
      }
      // A state's value stays in its state, which holds nothing else to set
      // it among: it goes back, and the state is moved by its grip.
      if (isStateCell(held.cell)) { restore(); return; }
      const point = ctx.transfers.worldPoint(event.clientX, event.clientY);
      const anchor = { x: held.anchor.x + point.x - held.start.x, y: held.anchor.y + point.y - held.start.y };
      const target = ctx.transfers.dropAt(anchor);
      const semantic = held.run.semantic[drawingStep(held.run, card.program.cursor)]!;
      const owner = new Map(semantic.spaces).get(slotOf(held.cell)) ?? "&self";
      if (target === null || target.id !== held.id || target.space !== owner) {
        void ctx.transfers.transferGraph(held.id, held.cell, target, anchor, new Map(card.nudges), held.path, restore);
      }
    }
  }

  /** A program leaving the plane takes the gesture holding it, and nothing is put back. */
  function forget(id: string): void {
    if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) ctx.gesture = null;
  }

  /**
   * The part's share of putting the workspace together: start() runs it once every part is made, in the order
   * the parts attach, which is the order their statements must run in.
   */
  function attach(): void {
    ctx.gesture = null;

    ctx.canvas.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest(CHROME) !== null || event.button !== 0 || ctx.gesture !== null) return;
      event.preventDefault();
      ctx.gesture = pressed(event, target);
      capture(event);
    });

    ctx.canvas.addEventListener("pointermove", (event) => {
      const held = ctx.gesture;
      if (held === null || held.pointer !== event.pointerId) return;
      if (held.kind === "plane") {
        const x = event.clientX - held.from.x;
        const y = event.clientY - held.from.y;
        held.moved ||= Math.hypot(x, y) >= PICKED_UP;
        if (!held.moved) return;
        ctx.workspace.pan = { x: held.pan.x + x, y: held.pan.y + y };
        ctx.drawing.paintWorld();
      } else if (held.kind === "aside") {
        if (ctx.cards.get(held.id)?.program.source !== held.source) { ctx.gesture = null; return; }
        const at = ctx.transfers.worldPoint(event.clientX, event.clientY);
        held.at = { x: held.fragment.x + at.x - held.from.x, y: held.fragment.y + at.y - held.from.y };
        held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * ctx.workspace.scale >= PICKED_UP;
        held.node.style.transform = centred(held.at.x, held.at.y);
      } else {
        const card = ctx.cards.get(held.id);
        if (card === undefined) { ctx.gesture = null; return; }
        if (card.program.source !== held.source) { ctx.gesture = null; return; }
        const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(held.inverse);
        if (held.kind === "space") {
          ctx.drawing.moveSpace(card, held.key, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
        } else {
          if (card.program.run !== held.run) { ctx.gesture = null; return; }
          held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * ctx.workspace.scale >= PICKED_UP;
          if (!held.moved) return;
          card.cells.set(held.cell, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
          card.placed = null;
          card.moved += 1;
          ctx.drawing.paintProgram(held.id);
        }
      }
    });

    ctx.canvas.addEventListener("pointerup", release);
    ctx.canvas.addEventListener("pointercancel", release);
    ctx.canvas.addEventListener("lostpointercapture", release);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && ctx.gesture !== null) {
        release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
        event.preventDefault();
      }
    });
    window.addEventListener("blur", () => {
      if (ctx.gesture !== null) release(new PointerEvent("pointercancel", { pointerId: ctx.gesture.pointer }));
    });

    ctx.canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        if (ctx.gesture !== null) return;
        ctx.camera.take();
        const rect = ctx.canvas.getBoundingClientRect();
        ctx.camera.zoomTo(ctx.workspace.scale * Math.exp(-event.deltaY / 420), {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
      },
      { passive: false },
    );
  }

  return { capture, release, forget, attach };
}

/** What the input part offers the others. */
export type Input = ReturnType<typeof createInput>;
