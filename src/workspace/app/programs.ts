/**
 * Purpose: each program's life on the plane: adding it (its card, its row and a
 *   place where nothing else is), queueing its reduction, draining the queue
 *   through the bench, the selected program first and then those on or near the
 *   screen, and taking its run in; and the engine's readiness, which every
 *   program waits on once.
 * Guarantees: the engine's boot is waited for once however many programs ask in
 *   the same tick, and forgotten when it fails [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app/programs.ts `engineReady`].
 * Fails when: a reduction cannot produce a run: its row is marked and an error
 *   notice explains why. Refusals in a drawn run remain inline [source
 *   2026-10-01T00:52:27+10:00: src/workspace/app/programs.ts `runNow`, which
 *   calls `notice(..., "error")`, and src/workspace/app/sidebar.ts
 *   `paintEntry`, which sets the row's `ws-failed` class].
 * Guarded by: one thread; `draining` keeps a second drain from starting while
 *   one waits on the engine, and a run whose card or source changed while it
 *   was being reduced is dropped [source 2026-10-01T00:53:42+10:00:
 *   src/workspace/app/programs.ts `drain` and `runNow`].
 * Decides: one recording at a time until the workspace shows a run, then as
 *   many as the bench can hold [measured 2026-09-30T11:48:47+10:00:
 *   docs/journal/2026-09-30-a-pool-of-workers.md, every opening program in by a
 *   median 11381 ms against 14985 ms]; `NEARBY`, the 200 screen pixels past the
 *   canvas's edge that still count as about to be seen; and where the first
 *   program goes (`START`).
 */

import { learnHeads, learnTokens } from "../../color.js";
import { element } from "../dom.js";
import { reservedBox } from "../catalog.js";
import { program as newProgram, type Placement, type Program } from "../model.js";
import { GAP } from "../pack.js";
import { DEFAULT_WIDTH, blocksMade, drawingSize, restoreRun } from "../run.js";
import { centred, wobble } from "../spring.js";
import { awaited } from "../cost.js";
import type { Workbench, Card } from "./workbench.js";

/**
 * How far outside the canvas a program still counts as about to be seen, in
 * screen pixels, when the next program to reduce is chosen: one just past the
 * edge is the one a pan brings in next, so it is reduced before the rest
 * (docs/journal/2026-09-06-a-workspace-you-can-work-in.md, "one reduction per
 * task, the ones in view first": the four in view and the two within this
 * margin were drawn first).
 */
const NEARBY = 200;

/** The programs part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createPrograms(ctx: Workbench) {
  /**
   * The engine, with its boot charged once.
   *
   * The bench memoizes the boot itself; this memoizes the WAIT, because every
   * program on the plane asks in the same tick and each wait would otherwise
   * be charged in full. Forgotten on failure for the same reason the bench
   * forgets: a remembered rejection would answer every later program.
   */
  let booting: Promise<void> | null = null;
  function engineReady(): Promise<void> {
    booting ??= awaited(ctx.spent.booted, () => ctx.bench.call("ready")).then(({ heads, tokens }) => {
      learnHeads(heads); learnTokens(tokens);
      for (const code of ctx.root.querySelectorAll(".ws-code")) ctx.painters.get(code)?.();
    }).catch((failure: unknown) => {
      booting = null;
      throw failure;
    });
    return booting;
  }
  let minted = 0;

  function find(id: string): Card {
    const card = ctx.cards.get(id);
    if (card === undefined) throw new RangeError(`no program ${id}`);
    return card;
  }

  function add(name: string, source: string): string {
    minted += 1;
    const id = `p${minted}`;
    const at = free(reservedBox(source, "graph") ?? boxOf(null));
    const one = newProgram(id, name, source, at);
    ctx.workspace.programs.push(one);
    ctx.empty.hidden = true;
    const node = element("div", { class: "ws-graph", "data-id": id });
    const transform = centred(at.x, at.y);
    node.style.transform = transform;
    ctx.world.append(node);
    const entry = element("li", { class: "ws-card", "data-id": id });
    // Once, here, rather than on every repaint: a repaint replaces the row's
    // children but not the row, so binding it there stacks a listener a repaint.
    // A press on the row, its name or its code, asks for the program, which the
    // camera frames whole; one on its buttons or its transport works the
    // program, and only brings the graph into view (`reveal`), so a reader
    // zoomed into a graph can play and step it where they are.
    entry.addEventListener("pointerdown", (event) => {
      const working = event.target instanceof Element && event.target.closest("button, .ws-transport") !== null;
      ctx.sidebar.select(id);
      if (working) ctx.camera.reveal(id);
      else ctx.camera.visit(id);
    });
    entry.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || ctx.workspace.selected === id) return;
      ctx.sidebar.select(id);
      ctx.camera.visit(id);
      entry.querySelector<HTMLTextAreaElement>(".ws-name")?.focus();
    });
    ctx.list.append(entry);
    ctx.cards.set(id, {
      fragments: [],
      program: one,
      node,
      entry,
      lag: wobble(at.x, at.y),
      transform,
      painted: null,
      marks: [],
      shown: -1,
      appeared: false,
      drawn: "",
      moved: 0,
      held: 0,
      stepping: null,
      nudges: new Map(),
      spaces: new Map(),
      cells: new Map(),
      resolved: null,
      returning: null,
      placed: null,
      edited: false,
    });
    // The first program to arrive is the open one. A list whose rows all keep
    // their controls to themselves needs one row to be showing them, or the
    // workspace opens with nothing to press.
    if (ctx.workspace.selected === null) ctx.workspace.selected = id;
    ensureRun(id);
    // The plane keeps itself arranged until the reader takes it, and an
    // example's room is known before it runs, so the arrangement the opening
    // examples get here is the one they keep.
    if (ctx.active && !ctx.touched) ctx.camera.organise();
    return id;
  }

  /** Where the first program goes, as the top left of its box. */
  const START = { x: 100, y: 80 };

  /**
   * Somewhere nothing else is: along the row being filled, or on a new row.
   *
   * A COLUMN is what this used to answer, and a dozen programs down a column is
   * a canvas one program wide and a dozen tall: framing all of it put every
   * drawing at an eighth of its size, which is a shelf of programs nobody can
   * read [reported 2026-09-06]. Rows are what a shelf wants, filled to the width
   * of the canvas the reader actually has.
   *
   * Only the new program is placed. Everything already on the plane stays where
   * it is, because some of it is where the reader put it.
   */
  function free(box: { readonly width: number; readonly height: number }): Placement {
    const placed = ctx.workspace.programs.map((one) => ({ at: one.at, ...boxOf(one) }));
    if (placed.length === 0) {
      return { x: START.x + box.width / 2, y: START.y + box.height / 2 };
    }
    const room = ctx.camera.rowRoom(placed.length + 1);
    const bottom = Math.max(...placed.map((one) => one.at.y + one.height / 2));
    // The row being filled is everything reaching down to the lowest edge.
    const row = placed.filter((one) => one.at.y + one.height / 2 > bottom - 1);
    const top = Math.min(...row.map((one) => one.at.y - one.height / 2));
    const right = Math.max(...row.map((one) => one.at.x + one.width / 2));
    if (right + GAP + box.width <= START.x + room) {
      return { x: right + GAP + box.width / 2, y: top + box.height / 2 };
    }
    return { x: START.x + box.width / 2, y: bottom + GAP + box.height / 2 };
  }

  /**
   * The room a program claims, which is what its drawing takes for its whole
   * run.
   *
   * Before it has run, an example claims the room its run was recorded taking,
   * so it is laid out where it will stay and grows into nothing when its run
   * arrives; any other program claims the room a drawing of the default width
   * takes, which is also what `null` answers, since something about to be added
   * has to be given somewhere to go before it has been reduced.
   */
  function boxOf(one: Program | null): { width: number; height: number } {
    const run = one?.run ?? null;
    if (run === null) return (one === null ? undefined : reservedBox(one.source, one.view)) ?? { width: DEFAULT_WIDTH, height: DEFAULT_WIDTH / 2 };
    // Until the worker has laid the run out as blocks, a card drawn as blocks
    // claims the room its run was recorded taking as blocks, or its graph's.
    if (one!.view === "blocks" && blocksMade(run, ctx.law) === null) return reservedBox(one!.source, "blocks") ?? drawingSize(run, "graph", ctx.law);
    return drawingSize(run, one!.view, ctx.law);
  }

  /** Queue new or edited source; drain evaluates it when selected or visible. */
  function ensureRun(id: string): void {
    const card = ctx.cards.get(id);
    if (card === undefined) return;
    const one = card.program;
    if (one.run !== null && !one.stale) return;
    one.error = null;
    ctx.sidebar.paintEntry(id);
    if (!pending.includes(id)) pending.push(id);
    void drain();
  }

  /** Prioritize selection, then visible programs; leave offscreen work queued.
   * The workers own evaluation and layout. Up to the bench's capacity run at
   * once, and each freed slot reconsiders selection and visibility, so a pan
   * or workspace switch changes which request goes next.
   */
  const pending: string[] = [];
  let draining = false;
  // Programs being recorded now, at most the bench's capacity.
  let recording = 0;

  async function drain(): Promise<void> {
    if (draining || !ctx.active || pending.length === 0) return;
    draining = true;
    try {
      try {
        await engineReady();
      } catch (error) {
        // One boot that failed is one notice, and every program that was
        // waiting on it shows why it has nothing to show.
        const said = (error as Error).message;
        for (const id of pending.splice(0)) {
          const waiting = ctx.cards.get(id);
          if (waiting === undefined) continue;
          waiting.program.run = null;
          waiting.program.error = said;
          ctx.sidebar.paintEntry(id);
          ctx.drawing.paintProgram(id);
        }
        ctx.shell.notice(said, "error");
        return;
      }
      // One at a time until the workspace shows a run: booting more workers
      // beside the first recording made the first program slower, on cores
      // the page cannot claim, 7564 ms against 2593 to 3493 ms for one worker.
      // With the first alone, the pool's capacity after it leaves first
      // readiness where one worker has it and brings every opening program in
      // sooner, a median 11381 ms against 14985 ms [measured
      // 2026-09-30T11:48:47+10:00: docs/journal/2026-09-30-a-pool-of-workers.md].
      const capacity = ctx.workspace.programs.some((one) => one.run !== null) ? ctx.bench.capacity ?? 1 : 1;
      while (ctx.active && pending.length > 0 && recording < capacity) {
        const selected = pending.indexOf(ctx.workspace.selected ?? "");
        const seen = selected >= 0 ? selected : pending.findIndex((id) => ctx.cards.has(id) && find(id).program.visible && ctx.drawing.onScreenNow(find(id), ctx.room, NEARBY));
        if (seen < 0) break;
        const id = pending.splice(seen, 1)[0] as string;
        // Removed while it waited: nothing to run.
        if (!ctx.cards.has(id)) continue;
        recording += 1;
        void runNow(id).finally(() => {
          recording -= 1;
          void drain();
        });
      }
    } finally {
      draining = false;
    }
  }

  /** One program reduced, drawn, and given its room on the plane. */
  async function runNow(id: string): Promise<void> {
    const card = find(id);
    const one = card.program;
    const source = one.source;
    // The policy this recording is made under. If a reader applies another
    // while it runs, its answer describes a picture the canvas no longer
    // asks for, so it is dropped and the program is queued again.
    const base = ctx.law;
    const revision = ctx.settingsRevision;
    try {
      const { layout, diagnostics, fragments, ms, settings: resolved } =
        await ctx.bench.call("reduce", source, base);
      ctx.spent.reduced.count++; ctx.spent.reduced.ms += ms;
      if (ctx.cards.get(id) !== card || one.source !== source) return;
      if (ctx.settingsRevision !== revision) {
        one.stale = true;
        ensureRun(id);
        return;
      }
      one.diagnostics = diagnostics;
      card.fragments = fragments;
      card.resolved = { settings: resolved, base };
      one.run = restoreRun(layout);
      card.nudges.clear();
      card.cells.clear();
      card.returning = null;
      card.placed = null;
      one.stale = false;
      one.error = null;
      if (card.edited) {
        card.edited = false;
        card.stepping = null;
        one.playing = false;
        one.cursor = one.run.count - 1;
      } else {
        one.cursor = Math.min(one.cursor, one.run.count - 1);
      }
      card.shown = -1;
      card.drawn = "";
      ctx.drawing.paintFragments(card);
    } catch (error) {
      if (ctx.cards.get(id) !== card || one.source !== source) return;
      if (ctx.settingsRevision !== revision) {
        one.stale = true;
        ensureRun(id);
        return;
      }
      one.run = null;
      card.resolved = null;
      one.error = (error as Error).message;
      ctx.shell.notice(`${one.name}: ${one.error}`, "error");
    }
    if (card.stepping !== null) {
      card.stepping = null;
      one.playing = false;
    }
    ctx.sidebar.paintEntry(id);
    ctx.drawing.paintProgram(id);
    // A program only knows how much room it needs once it has run, and a shelf
    // is packed from those sizes. Until the reader has moved something, the
    // plane arranges itself around what has arrived; after that it never moves
    // under them again.
    if (ctx.active && !ctx.touched) {
      ctx.camera.organise();
      ctx.camera.resized(id);
    }
  }

  return { engineReady, find, add, boxOf, ensureRun, drain };
}

/** What the programs part offers the others. */
export type Programs = ReturnType<typeof createPrograms>;
