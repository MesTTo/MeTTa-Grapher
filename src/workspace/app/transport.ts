/**
 * Purpose: each program's transport: its controls (back, play, on, speed, the
 *   lane and grain switches, the scrubber, share and remove), what they do to
 *   the program, and the reading of where it is.
 * Guarantees: programs have independent transports [tested
 *   2026-09-27T06:50:15+10:00: node tools/workspace-page.mjs --check, which
 *   runs tools/workspace-interactions.mjs, tools/workspace-transitions.mjs and
 *   tools/workspace-presentation.mjs]. Steps plays one recorded transition and
 *   stops, in either direction. A repeated press finishes the active step
 *   before replacing its destination. Frames, scrubbing and reduced-motion
 *   steps seek directly. Both lanes use the same clock and run samples [source
 *   2026-10-01T00:55:07+10:00: src/workspace/model.ts beginStep and
 *   advanceStep, `step` here and src/workspace/app/loop.ts `turn`].
 * Decides: the speed slider's span, from a tenth to four times the run's own
 *   pacing [source 2026-10-01T00:57:08+10:00: src/workspace/app/transport.ts
 *   `SPEEDS`].
 */

import { element } from "../dom.js";
import { icon } from "../icons.js";
import { drawingStep, beginStep, settled, stepDrawing, type Program } from "../model.js";
import { EXPORT_PANEL } from "../export-panel.js";
import type { Workbench } from "./workbench.js";

/** What the speed slider spans, as a multiple of the run's own pacing. */
const SPEEDS = [0.1, 4] as const;

/** The transport part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createTransport(ctx: Workbench) {
  function transport(id: string): HTMLElement {
    const card = ctx.programs.find(id);
    const one = card.program;
    const run = one.run;

    const back = ctx.shell.pressable("step-back", "Back one", () => step(id, -1));
    const play = ctx.shell.pressable(
      one.playing ? "pause" : "play",
      one.playing ? "Pause" : "Play",
      () => toggle(id),
      "ws-play",
      17,
    );
    const forward = ctx.shell.pressable("step-forward", "On one", () => step(id, 1));

    const speed = element("input", {
      type: "range",
      class: "ws-speed",
      "aria-label": "Playback speed",
      min: String(SPEEDS[0]),
      max: String(SPEEDS[1]),
      step: "0.05",
      value: String(one.speed),
    });
    const reading = element("span", { class: "ws-reading" }, [`${Math.round(one.speed * 100)}%`]);
    speed.addEventListener("input", () => {
      one.speed = Number(speed.value);
      reading.replaceChildren(`${Math.round(one.speed * 100)}%`);
    });

    const lanes = element("div", { class: "ws-grains" });
    for (const lane of ["graph", "blocks"] as const) {
      const button = element(
        "button",
        {
          type: "button",
          class: `ws-grain${one.view === lane ? " ws-on" : ""}`,
          title: lane === "graph" ? "Draw it as a graph" : "Draw it as nested blocks",
          "aria-pressed": String(one.view === lane),
        },
        [lane === "graph" ? "Graph" : "Blocks"],
      );
      button.addEventListener("click", () => {
        if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) return;
        one.view = lane;
        ctx.sidebar.paintEntry(id);
        ctx.drawing.paintProgram(id);
        // The other lane is another size, and a plane still arranging itself
        // makes room for it rather than letting it grow over its neighbours.
        if (ctx.active && !ctx.touched) {
          ctx.camera.organise();
          ctx.camera.resized(id);
        }
      });
      lanes.append(button);
    }

    const grains = element("div", { class: "ws-grains" });
    for (const grain of ["step", "frame"] as const) {
      const button = element(
        "button",
        {
          type: "button",
          class: `ws-grain${one.grain === grain ? " ws-on" : ""}`,
          "aria-pressed": String(one.grain === grain),
          title:
            grain === "step"
              ? "Play one transition at a time, forwards or backwards"
              : "One drawing at a time, including the ones in flight",
        },
        [grain === "step" ? "Steps" : "Frames"],
      );
      button.addEventListener("click", () => {
        if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) return;
        if (card.stepping !== null) {
          card.stepping = null;
          one.playing = false;
        }
        one.grain = grain;
        // Changing the inspection grain ends a one-step clock. Returning to
        // Steps seeks its current destination; the next press animates again.
        if (grain === "step" && one.run !== null && !settled(one.run, one.cursor)) {
          one.cursor = stepDrawing(one.run, drawingStep(one.run, one.cursor));
        }
        ctx.sidebar.paintEntry(id);
        ctx.drawing.paintProgram(id);
      });
      grains.append(button);
    }

    const scrub = element("input", {
      type: "range",
      class: "ws-scrub",
      "aria-label": "Animation position",
      min: "0",
      max: String(run === null ? 0 : positions(one) - 1),
      step: "1",
      value: String(run === null ? 0 : position(one)),
    });
    scrub.addEventListener("input", () => {
      if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) return;
      if (one.run === null) return;
      one.playing = false;
      card.stepping = null;
      card.held = 0;
      one.cursor =
        one.grain === "frame"
          ? Number(scrub.value)
          : stepDrawing(one.run, Number(scrub.value));
      ctx.drawing.paintProgram(id);
      paintWhere(id);
    });

    const where = element("span", { class: "ws-where" }, [reads(one)]);

    // The browser opens and closes the panel for this button, and never takes
    // the button's own press for a press elsewhere; the press tells the panel
    // which card it is opening for first.
    const opened = ctx.sharing.openFor() === id;
    const share = element("button", {
      type: "button",
      class: `ws-share${opened ? " ws-export-anchor" : ""}`,
      title: "Export or save this program",
      "aria-label": "Share",
      "aria-haspopup": "dialog",
      "aria-expanded": String(opened),
      popovertarget: EXPORT_PANEL,
      "data-share": id,
    }, [icon("share-2", 18)]);
    const job = ctx.sharing.job(id);
    if (job !== null) {
      share.classList.add("ws-exporting");
      share.style.setProperty("--done", String(job.total === 0 ? 0 : job.done / job.total));
    }
    share.addEventListener("click", () => ctx.sharing.pressed(id));
    const discard = ctx.shell.pressable("trash", "Remove program", () => remove(id));

    return element("div", { class: "ws-transport" }, [
      element("div", { class: "ws-buttons" }, [back, play, forward, speed, reading]),
      element("div", { class: "ws-scrubline" }, [grains, scrub, where]),
      element("div", { class: "ws-scrubline" }, [lanes, share, discard]),
    ]);
  }

  /** How many places the transport can be at, in this grain. */
  function positions(one: Program): number {
    const run = one.run;
    if (run === null) return 1;
    return one.grain === "frame" ? run.count : run.semantic.length;
  }

  /** Where the transport is, in this grain. */
  function position(one: Program): number {
    const run = one.run;
    if (run === null) return 0;
    return one.grain === "frame" ? one.cursor : drawingStep(run, one.cursor);
  }

  function reads(one: Program): string {
    if (one.run === null) return one.error === null ? "…" : "error";
    return `${position(one) + 1} / ${positions(one)}`;
  }

  function paintWhere(id: string): void {
    const card = ctx.programs.find(id);
    // A seek can stop playback without rebuilding the slider being dragged.
    const play = card.entry.querySelector<HTMLButtonElement>(".ws-play");
    const label = card.program.playing ? "Pause" : "Play";
    if (play !== null && play.getAttribute("aria-label") !== label) {
      play.title = label;
      play.setAttribute("aria-label", label);
      play.replaceChildren(icon(card.program.playing ? "pause" : "play", 17));
    }
    const said = reads(card.program);
    // Each written only when it changes: the loop calls this every frame of a
    // playing program, and in the step grain a position lasts a whole step.
    const where = card.entry.querySelector(".ws-where");
    if (where !== null && where.textContent !== said) where.textContent = said;
    // A closed row that is going says where it has got to in the line that
    // otherwise holds its source.
    const peek = card.entry.querySelector(".ws-peek");
    if (peek !== null && card.program.playing && peek.textContent !== said) peek.textContent = said;
    const scrub = card.entry.querySelector<HTMLInputElement>(".ws-scrub");
    if (scrub !== null) {
      const max = String(positions(card.program) - 1), value = String(position(card.program));
      if (scrub.max !== max) scrub.max = max;
      if (scrub.value !== value) scrub.value = value;
    }
  }

  function step(id: string, by: -1 | 1): void {
    if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) return;
    const card = ctx.programs.find(id);
    const one = card.program;
    if (one.run === null) return;
    card.returning = null;
    const next = beginStep(one, by, card.stepping, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    one.cursor = next.cursor;
    card.stepping = next.motion;
    card.held = 0;
    one.playing = next.motion !== null;
    if (one.playing) ctx.loop.wake();
    ctx.sidebar.paintEntry(id);
    ctx.drawing.paintProgram(id);
  }

  function toggle(id: string): void {
    if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === id) return;
    const card = ctx.programs.find(id);
    const one = card.program;
    if (one.run === null) {
      ctx.programs.ensureRun(id);
      return;
    }
    one.playing = !one.playing;
    card.stepping = null;
    if (one.playing) {
      card.returning = card.nudges.size === 0 && card.cells.size === 0 ? null :
        { elapsed: 0, automatic: false, nudges: new Map(card.nudges), cells: new Map(card.cells) };
      if (card.returning === null && one.cursor >= one.run.count - 1) one.cursor = 0;
    }
    card.held = 0;
    if (one.playing) ctx.loop.wake();
    ctx.sidebar.paintEntry(id);
    ctx.drawing.paintProgram(id);
  }

  /**
   * Stop a program where it is, as Pause does, without rebuilding the row the
   * reader is typing in: a step in flight finishes at its destination, and the
   * play button says Play again through `paintWhere`.
   */
  function halt(id: string): void {
    const card = ctx.cards.get(id);
    if (card === undefined) return;
    const one = card.program;
    if (!one.playing && card.stepping === null) return;
    if (card.stepping !== null) one.cursor = card.stepping.to;
    one.playing = false;
    card.stepping = null;
    card.held = 0;
    ctx.drawing.paintProgram(id);
    paintWhere(id);
  }

  /** Take a program off the plane and out of the sidebar. */
  function remove(id: string): void {
    const card = ctx.cards.get(id);
    if (card === undefined) return;
    if (ctx.sharing.openFor() === id) ctx.sharing.close();
    card.node.remove();
    card.entry.remove();
    for (const fragment of ctx.world.querySelectorAll<HTMLElement>(".ws-fragment")) {
      if (fragment.dataset["program"] === id) fragment.remove();
    }
    ctx.input.forget(id);
    ctx.cards.delete(id);
    ctx.workspace.programs = ctx.workspace.programs.filter((one) => one.id !== id);
    ctx.sidebar.numberEntries();
    ctx.empty.hidden = ctx.workspace.programs.length !== 0;
    if (ctx.workspace.selected === id) ctx.workspace.selected = null;
    // The plane closes over the gap rather than leaving a hole where it was.
    ctx.camera.separate(null);
    ctx.loop.wake();
  }

  return { transport, reads, paintWhere, halt };
}

/** What the transport part offers the others. */
export type Transport = ReturnType<typeof createTransport>;
