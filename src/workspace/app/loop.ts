/**
 * Purpose: the workspace's life and clock: `setActive`, which puts the
 *   workspace away and brings it back, and the one animation loop, which each
 *   frame advances every playing program, eases pulled nodes back, springs the
 *   cards to their places and moves the camera, and stops when nothing moves.
 * Owns resources: the animation frame it requests while anything moves;
 *   `setActive` cancels it, stops measuring the canvas, ends the press held and
 *   stops every program while the workspace's panel is detached [source
 *   2026-10-01T00:52:27+10:00: src/workspace/app/loop.ts `setActive`, `wake`
 *   and `turn`].
 * Decides: one animation loop for the whole workspace rather than a timer per
 *   program. A timer each drifts against the others and keeps waking a tab that
 *   has nothing moving in it [source 2026-10-01T00:55:07+10:00:
 *   src/workspace/app/loop.ts `wake` and `turn`, which request the one frame
 *   every program advances in].
 */

import { advancePlayback, advanceStep } from "../model.js";
import { charge } from "../cost.js";
import type { Workbench } from "./workbench.js";

/** The loop part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createLoop(ctx: Workbench) {
  let last: number;
  let running = false;
  let animation = 0;

  /** Cancel interactions before changing pages, preserving each page's camera.
   * [source: https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/editor/Editor.ts#L4988-L5006]
   */
  function setActive(wanted: boolean): void {
    if (ctx.active === wanted) return;
    ctx.activation++;
    if (!wanted) {
      ctx.camera.stopMotion();
      if (ctx.gesture !== null) {
        const pointerId = ctx.gesture.pointer;
        ctx.input.release(new PointerEvent("pointercancel", { pointerId }));
        if (ctx.canvas.hasPointerCapture(pointerId)) ctx.canvas.releasePointerCapture(pointerId);
      }
      for (const cancel of ctx.cancelInputs) cancel();
      ctx.editing.closeEditor();
      for (const dialog of ctx.root.querySelectorAll<HTMLDialogElement>("dialog")) dialog.close();
      for (const card of ctx.cards.values()) {
        card.program.playing = false;
        ctx.sidebar.paintEntry(card.program.id);
        ctx.drawing.paintProgram(card.program.id);
      }
      ctx.shell.stopMeasuring();
      cancelAnimationFrame(animation);
      running = false;
    }
    ctx.active = wanted;
    if (ctx.active) {
      ctx.shell.measure();
      ctx.drawing.paintWorld();
      void ctx.programs.drain();
      wake();
    }
  }

  /**
   * Start the loop, if it is not already going.
   *
   * The loop STOPS when nothing is moving. A canvas with nothing playing on it
   * should not be waking the tab sixty times a second, and a page that never
   * settles is a page a screenshot never catches.
   */
  function wake(): void {
    if (running || !ctx.active) return;
    running = true;
    last = performance.now();
    animation = requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    // A frame's timestamp is when that frame BEGAN, which can be before the
    // moment `wake` read the clock, so the elapsed time is clamped forward
    // rather than allowed to run backwards into the springs.
    const elapsed = Math.max(0, now - last);
    last = now;
    charge(ctx.spent.stepped, () => turn(elapsed));
  }

  /** `App.step`: advance everything by `ms`, as a frame of the loop would. */
  function advance(ms: number): boolean {
    const elapsed = Math.max(0, ms);
    last += elapsed;
    // Keep the supplied delta: adding it to a large clock then subtracting
    // loses low bits, enough to put an exact sample boundary one frame back.
    return charge(ctx.spent.stepped, () => turn(elapsed));
  }

  function turn(elapsed: number): boolean {
    if (!ctx.active) return false;
    const seconds = elapsed / 1000;
    let busy = false;
    for (const card of ctx.cards.values()) {
      const one = card.program;
      const returning = one.playing || card.returning?.automatic ? card.returning : null;
      if (returning !== null) {
        // Smoothstep has zero velocity at both ends. Use the animation's
        // morph duration and speed, holding its cursor until placement settles.
        returning.elapsed += elapsed * one.speed;
        const t = Math.min(1, returning.elapsed / Math.max(1, ctx.law.morphMs));
        const remaining = 1 - t * t * (3 - 2 * t);
        card.nudges.clear();
        card.cells.clear();
        if (t < 1) {
          for (const [key, offset] of returning.nudges) card.nudges.set(key, { dx: offset.dx * remaining, dy: offset.dy * remaining });
          for (const [key, offset] of returning.cells) card.cells.set(key, { x: offset.x * remaining, y: offset.y * remaining });
        } else card.returning = null;
        card.placed = null;
        card.moved += 1;
        busy = true;
        if (ctx.drawing.onScreenNow(card, ctx.room)) ctx.drawing.paintProgram(one.id);
      } else if (one.playing && one.run !== null) {
        if (card.stepping === null) {
          const next = advancePlayback(one.run, one.cursor, card.held, elapsed, one.speed, ctx.law.loop);
          one.cursor = next.cursor;
          card.held = next.held;
          if (next.ended) {
            one.playing = false;
            ctx.sidebar.paintEntry(one.id);
          }
        } else {
          const next = advanceStep(card.stepping, elapsed, one.speed, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
          one.cursor = next.cursor;
          card.stepping = next.motion;
          one.playing = next.motion !== null;
          if (!one.playing) ctx.sidebar.paintEntry(one.id);
        }
        if (one.playing) busy = true;
        // The clock ran; the drawing only happens where it can be seen.
        if (ctx.drawing.onScreenNow(card, ctx.room)) ctx.drawing.paintProgram(one.id);
        ctx.transport.paintWhere(one.id);
        // Semantic focus: the canvas follows the one program that asked for it,
        // so a run that grows past the edge stays in view. Only one can, which
        // is why the lock is exclusive.
        if (one.locked) ctx.camera.centre(one.id);
      }
      if (ctx.drawing.place(card, seconds)) busy = true;
    }
    // The camera moves after the cards, so framing a card reads where it was
    // drawn this frame and the card holds still on screen.
    if (ctx.camera.moveCamera(elapsed)) busy = true;
    running = busy;
    if (busy) animation = requestAnimationFrame(tick);
    return busy;
  }

  /**
   * The part's share of putting the workspace together: start() runs it once every part is made, in the order
   * the parts attach, which is the order their statements must run in.
   */
  function attach(): void {
    last = performance.now();

    ctx.drawing.paintWorld();
  }

  return { setActive, wake, advance, attach };
}

/** What the loop part offers the others. */
export type Loop = ReturnType<typeof createLoop>;
