/**
 * Purpose: the camera: zooming, centring, framing a program or everything,
 *   easing between views along one path, who holds the camera, laying the cards
 *   out in rows and opening room around a dragged one, and the guide's hold on
 *   the view.
 * Guarantees: the plane holds still while a page loads: an example is laid out
 *   in the room its run was recorded taking before it runs, so its arrival
 *   moves nothing, and until the reader takes the camera it frames the selected
 *   program where that card is drawn, so a card never jumps on screen; no two
 *   cards overlap while the examples arrive. A press on a program's row, its
 *   name or its code, eases the camera until the program's whole graph fills
 *   the canvas, zooming in or out, whoever has the camera; a press on the row's
 *   buttons or transport operates the program and brings its graph into view by
 *   the least move, none when the graph is wholly on screen and a pan at the
 *   reader's zoom when it fits there. Every move of the camera zooms and pans
 *   along one path (`zoomPath`), as far along it as the clock says (`moveShare`
 *   of the time since the move began), so a page that draws fewer frames shows
 *   the same move at fewer moments [tested 2026-09-29T23:10:40+10:00: node
 *   tools/workspace-page.mjs --check, gate recorded-run-page-211 on 26bc688, a
 *   row press on its planned path at every turn; before that, gates
 *   camera-clock-1 on 047bb53 and carry-uniform-camera-committed on e4b97a6;
 *   app.ts mutants cutting to the end, easing linearly or easing a display
 *   frame a turn fail at the first turn, 2817.5, 70.6 and 4.3 px off]. A
 *   completed press, drag or pan on the canvas hands the camera to the reader;
 *   a cancelled one leaves it where it was [tested 2026-09-28T22:26:43+10:00:
 *   node tools/workspace-page.mjs --check on ee520a2, tools/workspace-load.mjs
 *   at 2560 by 1440, a press on p8's row framing it whole and, zoomed out, one
 *   on p7's zooming in from 0.501 to 1.521, and the empty-state recovery in
 *   tools/workspace-presentation.mjs].
 * Owns resources: three capture listeners on the workspace's root, which let go
 *   of the guide's camera on a press, wheel or key outside the guide, living
 *   with the tab [source 2026-10-01T00:53:42+10:00: src/workspace/app/camera.ts
 *   `stopGuideCamera` and `attach`].
 * Decides: how far the plane zooms, from 0.08 to 4 [source
 *   2026-10-01T00:57:08+10:00: src/workspace/app/camera.ts `MIN_SCALE` and
 *   `MAX_SCALE`].
 */

import { GAP, apart, organised, rowWidth, type Boxed } from "../pack.js";
import { moveShare, zoomPath, type View } from "../zoom-path.js";
import type { Workbench, Card } from "./workbench.js";

/** How far a workspace may be zoomed, either way. */
const MIN_SCALE = 0.08;
const MAX_SCALE = 4;

/**
 * A move of the camera made for the reader, eased from `from` to a view asked
 * for again each frame, which is nothing once what it was going to is gone:
 * a motion onto a program the reader then removed ends there.
 */
interface Motion { readonly from: View; readonly to: () => View | null; elapsed: number; readonly holds: boolean }

/**
 * Who moves the camera, in one place. Until the reader takes it (`touched`),
 * the plane frames the selected program where its card is DRAWN, every
 * frame, so a card sliding to a new place carries the camera with it and
 * never moves on screen: framing where a card was going instead made it jump
 * away by the whole of a rearrangement and spring back, 2,590 px when the
 * let* example learnt its size on a 2560 by 1440 page. Scroll anchoring keeps
 * the node a reader is looking at still in the same way
 * [source: https://drafts.csswg.org/css-scroll-anchoring/, "scroll
 * anchoring aims to minimize the visible shift"]. Anything that changes what
 * is framed eases into it rather than cutting (`ease`), and the guide's
 * motion holds its view until the guide lets it go. A motion waits while a
 * gesture is held, so a cancelled press finds it where it was. A reader who
 * asks for a program from the side panel gets it framed whole whoever has
 * the camera (`visit`), and keeps the camera if they had it.
 */
export function createCamera(ctx: Workbench) {
  /**
   * Zoom about a point, which stays under it.
   *
   * The one piece of arithmetic the wheel and the buttons share: whatever is
   * under the given point before the zoom is under it after, which is what
   * makes zooming feel like moving toward something rather than resizing
   * everything about the middle.
   */
  function zoomTo(wanted: number, at: { x: number; y: number }): void {
    if (ctx.gesture !== null) return;
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, wanted));
    const ratio = scale / ctx.workspace.scale;
    ctx.workspace.pan = {
      x: at.x - (at.x - ctx.workspace.pan.x) * ratio,
      y: at.y - (at.y - ctx.workspace.pan.y) * ratio,
    };
    ctx.workspace.scale = scale;
    ctx.drawing.paintWorld();
  }

  /** A press of the zoom buttons, about the middle of what is on screen. */
  function zoomBy(factor: number): void {
    take();
    const rect = ctx.canvas.getBoundingClientRect();
    zoomTo(ctx.workspace.scale * factor, { x: rect.width / 2, y: rect.height / 2 });
  }

  function centre(id: string): void {
    if (ctx.gesture !== null) return;
    const one = ctx.programs.find(id).program;
    const rect = ctx.canvas.getBoundingClientRect();
    ctx.workspace.pan = {
      x: rect.width / 2 - one.at.x * ctx.workspace.scale,
      y: rect.height / 2 - one.at.y * ctx.workspace.scale,
    };
    ctx.drawing.paintWorld();
  }

  /** Every program in view at once, where each is going: the explicit overview. */
  function frameAll(): void {
    if (!ctx.active || ctx.gesture !== null) return;
    if (ctx.workspace.programs.length === 0) return;
    const boxes = ctx.workspace.programs.map((one) => ({ one, box: ctx.programs.boxOf(one) }));
    const left = Math.min(...boxes.map(({ one, box }) => one.at.x - box.width / 2));
    const right = Math.max(...boxes.map(({ one, box }) => one.at.x + box.width / 2));
    const top = Math.min(...boxes.map(({ one, box }) => one.at.y - box.height / 2));
    const bottom = Math.max(...boxes.map(({ one, box }) => one.at.y + box.height / 2));
    const rect = ctx.canvas.getBoundingClientRect();
    const scale = Math.max(
      MIN_SCALE,
      Math.min(MAX_SCALE, Math.min(rect.width / (right - left + GAP * 2), rect.height / (bottom - top + GAP * 2))),
    );
    ctx.workspace.scale = scale;
    ctx.workspace.pan = {
      x: rect.width / 2 - ((left + right) / 2) * scale,
      y: rect.height / 2 - ((top + bottom) / 2) * scale,
    };
    ctx.drawing.paintWorld();
  }

  let motion: Motion | null = null;

  /** The card the plane frames by itself right now, or nothing when something else has the camera. */
  function framesItself(): Card | null {
    if (!ctx.active || ctx.touched || motion !== null || ctx.gesture !== null || ctx.workspace.selected === null) return null;
    return ctx.cards.get(ctx.workspace.selected) ?? null;
  }

  /** The reader has the camera now: nothing moves it but them. */
  function take(): void {
    ctx.touched = true;
    motion = null;
  }

  function current(): View {
    return { x: ctx.workspace.pan.x, y: ctx.workspace.pan.y, scale: ctx.workspace.scale };
  }

  /** Put the camera at a view, drawing the plane only when it moved. */
  function look(view: View): void {
    if (view.x === ctx.workspace.pan.x && view.y === ctx.workspace.pan.y && view.scale === ctx.workspace.scale) return;
    ctx.workspace.pan = { x: view.x, y: view.y };
    ctx.workspace.scale = view.scale;
    ctx.drawing.paintWorld();
  }

  /** The zoom at which a box, with the gap round it, fills the canvas. */
  function fitting(box: { readonly width: number; readonly height: number }): number {
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE,
      Math.min(ctx.room.width / (box.width + GAP * 2), ctx.room.height / (box.height + GAP * 2))));
  }

  /** The view that frames a program where its card is drawn now: the plane's own camera. */
  function framing(card: Card): View {
    const scale = fitting(ctx.programs.boxOf(card.program));
    return { scale, x: ctx.room.width / 2 - card.lag.x.value * scale, y: ctx.room.height / 2 - card.lag.y.value * scale };
  }

  /** The framing of a program by its id, asked each frame of a motion, and nothing once it is gone. */
  function framed(id: string): View | null {
    const card = ctx.cards.get(id);
    return card === undefined ? null : framing(card);
  }

  /**
   * The least move from `from` that shows a program's whole graph, keeping the
   * zoom unless the graph cannot fit at it, which is how a list scrolls a row
   * into view [source: https://drafts.csswg.org/cssom-view/#scroll-an-element-into-view,
   * the "nearest" alignment] and how a camera window moves only as far as the
   * target crosses its edge (Keren, "Scroll Back", GDC 2015).
   */
  function nearest(card: Card, from: View): View {
    const box = ctx.programs.boxOf(card.program);
    if (fitting(box) < from.scale) return framing(card);
    const shift = (pan: number, centre: number, size: number, extent: number): number => {
      const low = pan + (centre - size / 2) * from.scale - GAP * from.scale;
      const high = pan + (centre + size / 2) * from.scale + GAP * from.scale;
      return low < 0 ? pan - low : high > extent ? pan - (high - extent) : pan;
    };
    return { scale: from.scale,
      x: shift(from.x, card.lag.x.value, box.width, ctx.room.width),
      y: shift(from.y, card.lag.y.value, box.height, ctx.room.height) };
  }

  /**
   * Ease the camera from where it is to `to`, over the morph duration, or go
   * straight there when the reader has asked for reduced motion. Answers the
   * motion, so whoever started it can tell whether it is still theirs.
   */
  function ease(to: () => View | null, holds = false): Motion {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const made: Motion = { from: current(), to, elapsed: reduced ? Infinity : 0, holds };
    motion = made;
    const there = reduced ? to() : null;
    if (there !== null) look(there);
    ctx.loop.wake();
    return made;
  }

  /** The guide or a gesture let go of the camera: a plane framing itself eases back to its program. */
  function letGo(): void {
    motion = null;
    const card = framesItself();
    if (card !== null) ease(() => framed(card.program.id));
    else ctx.loop.wake();
  }

  /** The camera stops where it is: a workspace put away. */
  function stopMotion(): void {
    motion = null;
  }

  /**
   * The camera's share of a frame: the motion in hand goes on unless a gesture
   * holds it, and a plane framing its program by itself frames it where its
   * card is now drawn. Answers whether the camera is still moving.
   */
  function moveCamera(elapsed: number): boolean {
    let busy = false;
    if (motion !== null && ctx.gesture === null) {
      motion.elapsed += elapsed;
      const eased = moveShare(motion.elapsed, ctx.law.morphMs);
      const to = motion.to();
      if (to === null) motion = null;
      else {
        // Rebuilt each frame, since `to` follows a card that may still be moving.
        look(zoomPath(motion.from, to, ctx.room)(eased));
        if (eased < 1) busy = true;
        else if (!motion.holds) motion = null;
      }
    }
    const itself = framesItself();
    if (itself !== null) look(framing(itself));
    return busy;
  }

  /** A program changed size: a plane framing it by itself eases to its new framing rather than cutting to it. */
  function resized(id: string): void {
    if (framesItself()?.program.id === id) ease(() => framed(id));
  }

  /**
   * Frame a program's whole graph for a reader who asked for that program:
   * its row, an example chosen or a file opened. The camera eases until the
   * graph fills the canvas, zooming in as readily as out, and is left where
   * it lands; a reader who had the camera keeps it, so the plane does not
   * start arranging or following by itself again. A program already framed
   * does not move.
   */
  function visit(id: string): void {
    const card = ctx.cards.get(id);
    if (card === undefined || !ctx.active || ctx.gesture !== null) return;
    const from = current();
    const to = framing(card);
    if (to.x === from.x && to.y === from.y && to.scale === from.scale) return;
    ease(() => framed(id));
  }

  /**
   * Bring a program's graph into view for a reader working it from its row's
   * buttons or transport. A plane framing the selected program already went
   * there when it was selected; a reader who has the camera gets the least pan
   * that shows the whole graph, and none when it is on screen already.
   */
  function reveal(id: string): void {
    const card = ctx.cards.get(id);
    if (card === undefined || !ctx.touched || !ctx.active || ctx.gesture !== null) return;
    const from = current();
    const to = nearest(card, from);
    if (to.x === from.x && to.y === from.y && to.scale === from.scale) return;
    ease(() => {
      const now = ctx.cards.get(id);
      return now === undefined ? null : nearest(now, from);
    });
  }

  /** Reveal the guide's live target in the canvas area clear of its dialog. */
  function revealGuideTarget(target: Element, avoid: DOMRect): () => void {
    if (!ctx.world.contains(target)) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return () => {};
    }
    const canvasBox = ctx.canvas.getBoundingClientRect(), box = target.getBoundingClientRect();
    const strips = [
      [canvasBox.left, canvasBox.top, Math.min(avoid.left, canvasBox.right), canvasBox.bottom],
      [canvasBox.left, canvasBox.top, canvasBox.right, Math.min(avoid.top, canvasBox.bottom)],
      [Math.max(avoid.right, canvasBox.left), canvasBox.top, canvasBox.right, canvasBox.bottom],
      [canvasBox.left, Math.max(avoid.bottom, canvasBox.top), canvasBox.right, canvasBox.bottom],
    ].filter(([l, t, r, b]) => r! > l! && b! > t!);
    const free = strips.sort((a, b) => (b[2]! - b[0]!) * (b[3]! - b[1]!) - (a[2]! - a[0]!) * (a[3]! - a[1]!))[0]
      ?? [canvasBox.left, canvasBox.top, canvasBox.right, canvasBox.bottom];
    const x = (box.left + box.right) / 2 - canvasBox.left, y = (box.top + box.bottom) / 2 - canvasBox.top;
    const factor = Math.min(Math.max(1, 26 / Math.max(1, box.height)),
      (free[2]! - free[0]!) / Math.max(1, box.width + 32), (free[3]! - free[1]!) / Math.max(1, box.height + 32));
    const to = { scale: ctx.workspace.scale * factor,
      x: (free[0]! + free[2]!) / 2 - canvasBox.left - (x - ctx.workspace.pan.x) * factor,
      y: (free[1]! + free[3]!) / 2 - canvasBox.top - (y - ctx.workspace.pan.y) * factor };
    const held = ease(() => to, true);
    return () => { if (motion === held) letGo(); };
  }

  // A press, wheel or key anywhere but the guide lets go of the camera the
  // guide is holding.
  const stopGuideCamera = (event: Event): void => {
    if (motion?.holds && !(event.target as Element).closest(".ws-guide")) letGo();
  };

  /** How wide a row of programs is, for a plane holding this many. */
  function rowRoom(count: number): number {
    // Reuse ResizeObserver's measurement rather than flush layout after each add.
    // [source: https://github.com/wilsonpage/fastdom/blob/01524d7b90785fcac5a75bb9f149e14b9e5246c3/fastdom.js#L185-L202]
    const aspect = ctx.room.height > 0 ? ctx.room.width / ctx.room.height : 16 / 9;
    return rowWidth(count, ctx.programs.boxOf(null), aspect);
  }

  /**
   * Pack every program as `organised` does, and send each card there.
   *
   * A card that has never been drawn goes there at once, since nobody has seen
   * it anywhere to move from, so the examples a page opens with are already
   * where they will stay; a card on screen glides on its spring.
   */
  function organise(): void {
    if (ctx.gesture !== null) return;
    const boxes: Boxed[] = ctx.workspace.programs.map((one) => ({ id: one.id, ...ctx.programs.boxOf(one) }));
    const room = rowRoom(boxes.length);
    for (const placed of organised(boxes, room)) {
      const card = ctx.cards.get(placed.id);
      if (card === undefined) continue;
      card.program.at = { x: placed.x, y: placed.y };
      if (card.shown === -1) {
        card.lag.x.value = placed.x;
        card.lag.x.velocity = 0;
        card.lag.y.value = placed.y;
        card.lag.y.velocity = 0;
        ctx.drawing.drawCardAt(card, placed.x, placed.y);
      }
    }
    ctx.loop.wake();
  }

  /** Open the canvas around whatever is being dragged, without pushing back. */
  function separate(pinned: string | null): void {
    if (ctx.gesture !== null && "id" in ctx.gesture) pinned = ctx.gesture.id;
    const boxes = ctx.workspace.programs.map((one) => ({
      id: one.id,
      ...ctx.programs.boxOf(one),
      x: one.at.x,
      y: one.at.y,
    }));
    for (const placed of apart(boxes, pinned)) {
      const one = ctx.workspace.programs.find((each) => each.id === placed.id);
      if (one !== undefined) one.at = { x: placed.x, y: placed.y };
    }
  }

  /**
   * The part's share of putting the workspace together: start() runs it once every part is made, in the order
   * the parts attach, which is the order their statements must run in.
   */
  function attach(): void {
    ctx.root.addEventListener("pointerdown", stopGuideCamera, { capture: true });
    ctx.root.addEventListener("wheel", stopGuideCamera, { capture: true, passive: true });
    ctx.root.addEventListener("keydown", stopGuideCamera, { capture: true });
  }

  return {
    zoomTo,
    zoomBy,
    centre,
    frameAll,
    framesItself,
    take,
    look,
    framing,
    framed,
    ease,
    stopMotion,
    moveCamera,
    resized,
    visit,
    reveal,
    revealGuideTarget,
    rowRoom,
    organise,
    separate,
    attach,
  };
}

/** What the camera part offers the others. */
export type Camera = ReturnType<typeof createCamera>;
