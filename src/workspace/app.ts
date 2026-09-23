/**
 * Purpose: the workspace itself -- a canvas of programs, each with its own
 *   transport, and a sidebar that edits them.
 * Assumes: a DOM, and a `Bench` that can turn source into the states a
 *   reduction settles through. The reducer is a parameter rather than an
 *   import so that this file is the same whether the engine is in the page or
 *   behind a request.
 * Guarantees: programs have independent transports. Space handles change
 *   placement; graph transfers rewrite source, and fragments on the open
 *   canvas are serialized as inactive comments. A transfer prepares both
 *   affected runs before publishing either source. Drops ease from their
 *   released positions; selected sidebar titles expand to show every line.
 *   [tested: tools/workspace-interactions.mjs; commit=0c8215d338fc897fec4857e55c53c5213b3859c4]
 * Fails when: a reduction cannot produce a run, its sidebar entry is marked
 *   and an error notice explains why. Refusals in a drawn run remain inline.
 * Decides: one animation loop for the whole workspace rather than a timer per
 *   program. A timer each drifts against the others and keeps waking a tab that
 *   has nothing moving in it.
 */

import type { Atom, MeTTa } from "tsmetta";
import type { ReductionFrame } from "../reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import { draw, element, only, svg } from "./dom.js";
import { gridOf } from "./grid.js";
import { icon, type IconName } from "./icons.js";
import {
  drawingStep,
  editable,
  holdMs,
  moved,
  program as newProgram,
  settled,
  stepDrawing,
  type Grain,
  type Placement,
  type Program,
  type Run,
  type Workspace,
} from "./model.js";
import { GAP, apart, organised, rowWidth, type Boxed } from "./pack.js";
import { CANVAS_BG, ROLE_STYLES, atomRole, type NodeRole } from "../color.js";
import type { DrawnFrame, Region } from "../frames.js";
import { SHAPE_POINTS, graphFrameSvg, prepareFrame, interpolate } from "../frames.js";
import { functionNames } from "../graph-frames.js";
import { parseProgramTops } from "../serialize.js";
import { text } from "../engine.js";
import { CHAR_W, MIN_W, NODE_H, PAD_X, textUnits } from "../layout.js";
import { pointsAttr, sampleShape } from "../shapes.js";
import { traceFrame, type TraceNode } from "../graph.js";
import { cellOf } from "../stage.js";
import { asideComment, asides, changeAside, putGraph, takeGraph, type Aside, type Inserted } from "./transfer.js";
import { fileName, gifOf, pictureOf, save, videoOf } from "./export.js";
import {
  type Drawn,
  drawnAt,
  edited,
  formAt,
  inDrawing,
  nodeAt,
  onScreen,
  pressedAmong,
} from "./edit.js";
import { aim, armMesh, meshOf, offsetsOf, stepMesh, type Mesh } from "./mesh.js";
import { nudged, type Nudge } from "./nudge.js";
import { DEFAULT_WIDTH, blockAt, blocksOf, drawingOf, frameAt, positionedRun, runOf } from "./run.js";
import { blockSceneAt } from "../animation.js";
import { structuralPath } from "../blocks.js";
import type { SpaceOffset } from "../space-placement.js";
import { CARD_LAW, centred, follows, leaning, wobble, type Wobble } from "./spring.js";
import { pieces } from "./syntax.js";
import { awaited, charge, clearCosts, costs, type Costs } from "./cost.js";

/** The two greys MeTTaLingo's structural editor rules its plane with. */
const GRID_FINE = "#242a33";
const GRID_MAJOR = "#303945";

/**
 * The plane the programs sit on, and the means to re-rule it.
 *
 * One screen-sized rectangle whose PATTERN is transformed, so panning a mile
 * does not ask the browser for a mile of rectangle. The pattern is sized in
 * SCREEN pixels and only translated, never scaled: a grid that scales with the
 * zoom is a grid the reader is stretching rather than passing over. What
 * changes with the zoom is how much of the plane a square measures, which
 * `gridOf` steps through the 1, 2, 5 ladder.
 */
function gridding(): {
  grid: SVGSVGElement;
  rule: (scale: number, pan: { x: number; y: number }) => void;
} {
  const rule = (id: string, stroke: string): [SVGPatternElement, SVGPathElement] => {
    const line = svg("path", { d: "", fill: "none", stroke, "stroke-width": "1" });
    return [svg("pattern", { id, patternUnits: "userSpaceOnUse" }, [line]), line];
  };
  const [fine, fineLine] = rule("ws-grid-fine", GRID_FINE);
  const [major, majorLine] = rule("ws-grid-major", GRID_MAJOR);
  // Two rectangles rather than one pattern nested in the other, so the fine
  // grid can fade on its own as the ladder steps.
  const fineFill = svg("rect", { width: "100%", height: "100%", fill: "url(#ws-grid-fine)" });
  const majorFill = svg("rect", { width: "100%", height: "100%", fill: "url(#ws-grid-major)" });
  const grid = svg("svg", { class: "ws-grid", "aria-hidden": "true" }, [
    svg("defs", {}, [fine, major]),
    fineFill,
    majorFill,
  ]);
  return {
    grid,
    rule(scale, pan) {
      const ruled = gridOf(scale);
      const shift = `translate(${pan.x} ${pan.y})`;
      for (const [pattern, line, spacing] of [
        [fine, fineLine, ruled.finePixels],
        [major, majorLine, ruled.majorPixels],
      ] as const) {
        const step = spacing.toFixed(3);
        pattern.setAttribute("width", step);
        pattern.setAttribute("height", step);
        pattern.setAttribute("patternTransform", shift);
        line.setAttribute("d", `M${step} 0H0V${step}`);
      }
      fineFill.setAttribute("opacity", ruled.fineOpacity.toFixed(3));
    },
  };
}

/** What the workspace asks the engine for. */
export interface Bench {
  /**
   * The engine, booted once and shared. Editing a node needs it too: an edit
   * is expressed as source and has to be read back as an atom before it can
   * replace one.
   */
  engine(): Promise<MeTTa>;
  /**
   * The states a program's reduction settles through, on that engine.
   *
   * Synchronous on purpose: the only wait in reducing a program is the boot,
   * and keeping it out here is what lets the reduction's own cost be charged
   * as its own rather than as everything that ran while it waited.
   */
  reduce(engine: MeTTa, source: string, report?: (refusals: readonly string[]) => void): readonly ReductionFrame[];
}

/** How far a workspace may be zoomed, either way. */
const MIN_SCALE = 0.08;
const MAX_SCALE = 4;
/** What one press of the zoom buttons is worth. */
const ZOOM_STEP = 1.3;

/** How long a notice stays before it leaves. */
const NOTICE_MS = 5200;

/** What the speed slider spans, as a multiple of the run's own pacing. */
const SPEEDS = [0.1, 4] as const;

interface Card {
  readonly program: Program;
  /** The element the drawing is written into. */
  readonly node: HTMLElement;
  /** The sidebar entry. */
  readonly entry: HTMLElement;
  /** Where the card is drawn, which lags where it is. */
  readonly lag: Wobble;
  /** Which drawing is on screen, so an unchanged one is not rewritten. */
  shown: number;
  /** The lane and index on screen, which is what a redraw is decided by. */
  drawn: string;
  /** Bumped whenever a node moves, so the drawing is remade. */
  moved: number;
  /** How long the current drawing has been up, in milliseconds. */
  held: number;
  /** Whether it is being dragged right now. */
  dragging: boolean;
  /** Where this program's reader has put each node, by key. */
  readonly nudges: Map<string, Nudge>;
  readonly spaces: Map<string, SpaceOffset>;
  readonly cells: Map<string, SpaceOffset>;
  returning: { elapsed: number; readonly automatic: boolean; readonly nudges: ReadonlyMap<string, Nudge>; readonly cells: ReadonlyMap<string, SpaceOffset> } | null;
  placed: Run | null;
  /** The sheet of springs a picked-up node is dragging, while it is still moving. */
  sheet: Mesh | null;
}

export interface App {
  /** Put a program on the canvas. Answers its id. */
  add(name: string, source: string): string;
  /** The workspace, for a test or an export to read. */
  readonly workspace: Workspace;
  /**
   * Where the frame time is going, live.
   *
   * A plane with a shelf of programs playing at once is the case that has to
   * stay smooth, and the only way to keep it smooth is to be able to see which
   * of the three phases is eating the frame. Reading it costs nothing and does
   * not disturb it.
   */
  readonly costs: Costs;
  /** Those counters back at zero, so a measurement covers a known stretch. */
  clearCosts(): void;
  /**
   * Where this program's reader has put each of its nodes, by node key.
   *
   * The reader's own arrangement, which is theirs rather than the run's: it is
   * what a saved workspace has to carry to open the way it was left, and what
   * anything checking that a node went where it was put has to read.
   *
   * Pulls stay where released. Play eases these offsets back to zero before
   * advancing the reduction. Space offsets are independent and remain fixed.
   */
  moved(id: string): ReadonlyMap<string, Nudge>;
  /**
   * Advance everything by `ms`, exactly as a frame of the loop would.
   *
   * The loop is driven by `requestAnimationFrame`, which is the right clock for
   * a reader and the wrong one for anything measuring: a headless browser with
   * no compositor hands it out once a SECOND, so timing the animation through
   * it measures the browser rather than the workspace. This is the same turn
   * with the elapsed time supplied, so a test or a measurement can run a
   * thousand of them back to back and read `costs` afterwards.
   *
   * Answers whether anything is still moving.
   */
  step(ms: number): boolean;
}

export function start(root: HTMLElement, bench: Bench, settings?: GrapherSettings): App {
  const law = settings ?? DEFAULT_GRAPHER_SETTINGS;
  const workspace: Workspace = { programs: [], pan: { x: 0, y: 0 }, scale: 1, selected: null };
  const cards = new Map<string, Card>();
  const spent = costs();
  /**
   * The engine, with its boot charged once.
   *
   * The bench memoizes the boot itself; this memoizes the WAIT, because every
   * program on the plane asks in the same tick and each wait would otherwise
   * be charged in full. Forgotten on failure for the same reason the bench
   * forgets: a remembered rejection would answer every later program.
   */
  let booting: Promise<MeTTa> | null = null;
  function engineReady(): Promise<MeTTa> {
    booting ??= awaited(spent.booted, () => bench.engine()).catch((failure: unknown) => {
      booting = null;
      throw failure;
    });
    return booting;
  }
  let minted = 0;
  /**
   * Whether the reader has moved the canvas.
   *
   * Until they have, a program arriving frames the canvas around what is there;
   * after they have, it never moves under them again.
   */
  let touched = false;

  // ------------------------------------------------------------------ frame

  const shell = element("div", { class: "ws" });
  const side = element("aside", { class: "ws-side" });
  const list = element("ol", { class: "ws-list" });
  const canvas = element("main", { class: "ws-canvas" });
  const { grid, rule } = gridding();
  const world = element("div", { class: "ws-world" });
  const notices = element("div", { class: "ws-notices" });

  side.append(sidebarHead(), list, grip());
  reorderable(list);
  canvas.append(grid, world, notices, ...canvasTools());
  shell.append(side, canvas);
  root.append(element("header", { class: "ws-topbar" }, [
    element("h1", { class: "ws-brand" }, ["MeTTaGrapher"]),
  ]), shell);

  /**
   * An icon button. What it does is in its tooltip and its label, not beside it.
   *
   * The chrome of a canvas is read once and then recognised by shape. Spelling
   * every control out puts a row of words between the reader and the plane, and
   * the plane is the thing they came for.
   */
  function pressable(
    mark: IconName,
    says: string,
    press: () => void,
    extra = "",
    size = 16,
  ): HTMLButtonElement {
    const button = element("button", {
      type: "button",
      class: `ws-icon${extra === "" ? "" : ` ${extra}`}`,
      title: says,
      "aria-label": says,
    });
    button.append(icon(mark, size));
    button.addEventListener("click", press);
    return button;
  }

  function sidebarHead(): HTMLElement {
    const open = element("input", { type: "file", accept: ".metta,text/plain", class: "ws-open" });
    open.addEventListener("change", () => {
      void importFiles(open.files);
      open.value = "";
    });
    const label = element("label", { class: "ws-icon", title: "Import a .metta file" }, [
      icon("file-plus"),
      open,
    ]);
    return element("header", { class: "ws-head" }, [
      pressable("plus", "New program", () => {
        const id = api.add(`program ${workspace.programs.length + 1}`, "!(+ 1 2)");
        select(id);
      }),
      label,
      pressable("panel-left-close", "Hide the list", () => shelve(true), "ws-shelve"),
    ]);
  }

  /**
   * The plane's own controls, in two stacks at the top right.
   *
   * Where a graphing calculator puts them, and in the same shape: square
   * buttons joined into a column, the view's own controls above and the zoom
   * below.
   */
  function canvasTools(): HTMLElement[] {
    const show = pressable("panel-left-open", "Show the list", () => shelve(false), "ws-unshelve");
    const stack = (...buttons: HTMLElement[]): HTMLElement =>
      element("div", { class: "ws-stack" }, buttons);
    return [
      show,
      element("div", { class: "ws-tools" }, [
        stack(
          pressable("layout-grid", "Lay the programs out in rows", organise),
          pressable("maximize", "Frame everything", fit),
        ),
        stack(
          pressable("plus", "Zoom in", () => zoomBy(ZOOM_STEP)),
          pressable("minus", "Zoom out", () => zoomBy(1 / ZOOM_STEP)),
        ),
      ]),
    ];
  }

  /** How wide the list may be dragged, and where it starts. */
  const SIDE = { least: 190, most: 620, usual: 300 };

  /**
   * The edge of the list, dragged to resize it.
   *
   * A splitter the width of a scrollbar's grip with a hit area wider than it is
   * drawn, which is what every editor's panel divider is: too thin to hit and it
   * is a puzzle, too thick and it is a column of its own. Double-clicking puts
   * it back, so a reader who drags it somewhere useless has a way out that does
   * not involve finding the right pixel again.
   */
  function grip(): HTMLElement {
    const bar = element("div", { class: "ws-grip", title: "Drag to resize, double-click to reset" });
    let from: { x: number; width: number } | null = null;
    const widen = (width: number): void => {
      const room = Math.max(SIDE.least, Math.min(SIDE.most, window.innerWidth - 320));
      shell.style.setProperty("--side", `${Math.max(SIDE.least, Math.min(room, width))}px`);
    };
    bar.addEventListener("pointerdown", (event) => {
      from = { x: event.clientX, width: side.getBoundingClientRect().width };
      capture(event, bar);
      event.preventDefault();
    });
    bar.addEventListener("pointermove", (event) => {
      if (from === null) return;
      widen(from.width + (event.clientX - from.x));
    });
    const release = (): void => {
      from = null;
    };
    bar.addEventListener("pointerup", release);
    bar.addEventListener("pointercancel", release);
    bar.addEventListener("dblclick", () => widen(SIDE.usual));
    return bar;
  }

  /** How far a press has to travel before it is a drag rather than a press. */
  const LIFTED = 4;

  /**
   * Drag a row up or down to put the programs in another order.
   *
   * The row stays in the list and is translated, and when its middle crosses a
   * neighbour's the two swap in the DOM; the baseline is shifted by that
   * neighbour's height at the same moment, so the row does not jump when its
   * own slot moves under it. That is how a sortable list is built without
   * cloning the row or measuring the whole list on every move
   * [source: the swap-on-midpoint rule every drag-and-drop sorter uses; SortableJS
   *   and dnd-kit both decide the same way].
   *
   * A press on a control inside a row is a press on that control. Only a press
   * on the row itself, that then travels, is a drag.
   */
  function reorderable(rows: HTMLElement): void {
    let held: { row: HTMLElement; startY: number; moved: boolean } | null = null;
    rows.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("button, label, input, textarea") !== null) return;
      const row = target.closest<HTMLElement>(".ws-card");
      if (row === null) return;
      held = { row, startY: event.clientY, moved: false };
    });
    rows.addEventListener("pointermove", (event) => {
      if (held === null) return;
      const away = event.clientY - held.startY;
      if (!held.moved) {
        if (Math.abs(away) < LIFTED) return;
        held.moved = true;
        held.row.classList.add("ws-lifted");
        capture(event, rows);
      }
      held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
      const box = held.row.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const before = held.row.previousElementSibling as HTMLElement | null;
      const after = held.row.nextElementSibling as HTMLElement | null;
      if (before !== null && middle < before.getBoundingClientRect().top + before.offsetHeight / 2) {
        rows.insertBefore(held.row, before);
        held.startY -= before.offsetHeight;
      } else if (
        after !== null &&
        middle > after.getBoundingClientRect().top + after.offsetHeight / 2
      ) {
        rows.insertBefore(after, held.row);
        held.startY += after.offsetHeight;
      }
      held.row.style.transform = `translateY(${event.clientY - held.startY}px)`;
    });
    const drop = (): void => {
      if (held === null) return;
      const row = held.row;
      const moved = held.moved;
      held = null;
      row.style.transform = "";
      row.classList.remove("ws-lifted");
      if (moved) ordered();
    };
    rows.addEventListener("pointerup", drop);
    rows.addEventListener("pointercancel", drop);
  }

  /** Take the programs into the order their rows are now in. */
  function ordered(): void {
    const places = new Map<string, number>();
    [...list.children].forEach((row, at) => {
      const id = (row as HTMLElement).dataset["id"];
      if (id !== undefined) places.set(id, at);
    });
    workspace.programs.sort(
      (left, right) =>
        (places.get(left.id) ?? 0) - (places.get(right.id) ?? 0),
    );
  }

  /** Put the list away, or bring it back. */
  function shelve(away: boolean): void {
    shell.classList.toggle("ws-shelved", away);
  }

  /**
   * The plane can change size without anyone touching the plane: the window
   * is resized, or the list is put away. What was framed should still be
   * framed, and until the reader has moved the canvas themselves it re-frames.
   *
   * On the canvas rather than the window, so putting the list away is the same
   * event as making the window wider, and it arrives after the grid track has
   * settled rather than before.
   */
  /**
   * How big the canvas is, remembered.
   *
   * Reading it is a forced layout, and the loop asks every frame to decide what
   * is on screen: sixty a second for a size that changes when the window does.
   * The observer below is already told when that happens.
   */
  let room = canvas.getBoundingClientRect();
  new ResizeObserver(() => {
    room = canvas.getBoundingClientRect();
    for (const title of root.querySelectorAll<HTMLTextAreaElement>("textarea.ws-name")) fitTitle(title);
    if (!touched) fit();
    else paintWorld();
  }).observe(canvas);

  // ----------------------------------------------------------------- notices

  function notice(message: string, kind: "error" | "word"): void {
    const said = element("div", { class: `ws-notice ws-${kind}` }, [message]);
    notices.append(said);
    // It leaves by itself rather than waiting to be dismissed: a refusal that
    // has to be clicked away is one more thing between a mistake and the retry.
    setTimeout(() => {
      said.classList.add("ws-leaving");
      setTimeout(() => said.remove(), 400);
    }, NOTICE_MS);
  }

  // ---------------------------------------------------------------- programs

  function find(id: string): Card {
    const card = cards.get(id);
    if (card === undefined) throw new RangeError(`no program ${id}`);
    return card;
  }

  function add(name: string, source: string): string {
    minted += 1;
    const id = `p${minted}`;
    const at = free();
    const one = newProgram(id, name, source, at);
    workspace.programs.push(one);
    const node = element("div", { class: "ws-graph", "data-id": id });
    node.style.transform = centred(at.x, at.y);
    world.append(node);
    const entry = element("li", { class: "ws-card", "data-id": id });
    // Once, here, rather than on every repaint: a repaint replaces the row's
    // children but not the row, so binding it there stacks a listener a repaint.
    entry.addEventListener("pointerdown", () => select(id));
    list.append(entry);
    cards.set(id, {
      program: one,
      node,
      entry,
      lag: wobble(at.x, at.y),
      shown: -1,
      drawn: "",
      moved: 0,
      held: 0,
      dragging: false,
      nudges: new Map(),
      spaces: new Map(),
      cells: new Map(),
      returning: null,
      placed: null,
      sheet: null,
    });
    paintEntry(id);
    // The first program to arrive is the open one. A list whose rows all keep
    // their controls to themselves needs one row to be showing them, or the
    // workspace opens with nothing to press.
    if (workspace.selected === null) select(id);
    ensureRun(id);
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
  function free(): Placement {
    const box = boxOf(null);
    const placed = workspace.programs.map((one) => ({ at: one.at, ...boxOf(one) }));
    if (placed.length === 0) {
      return { x: START.x + box.width / 2, y: START.y + box.height / 2 };
    }
    const room = rowRoom(placed.length + 1);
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
   * The room a program claims, which is what its FIRST drawing needs.
   *
   * A program with no run yet claims the room a drawing of the default width
   * takes, which is also what `null` answers: something about to be added has
   * to be given somewhere to go before it has been reduced.
   */
  function boxOf(one: Program | null): { width: number; height: number } {
    const run = one?.run ?? null;
    if (run === null) return { width: DEFAULT_WIDTH, height: DEFAULT_WIDTH / 2 };
    return { width: run.width, height: run.height };
  }

  /**
   * The program's run, built when it arrives and again whenever its source has
   * moved on from what is loaded.
   *
   * A program on the plane showing nothing is a program nobody can tell apart
   * from a broken one, so this runs on `add` rather than waiting to be asked.
   */
  function ensureRun(id: string): void {
    const card = cards.get(id);
    if (card === undefined) return;
    const one = card.program;
    if (one.run !== null && !one.stale) return;
    one.error = null;
    paintEntry(id);
    if (!pending.includes(id)) pending.push(id);
    void drain();
  }

  /**
   * Programs waiting for a run, in the order they asked.
   *
   * Reduced one per TASK rather than all in one, and the ones in view first.
   * Twelve programs arriving in one tick used to reduce back to back as
   * microtasks once the engine was up -- 3.3 seconds on the main thread in
   * which nothing painted, so the first program appeared when the twelfth was
   * done [measured 2026-09-06]. A task boundary between reductions is a paint
   * and whatever the reader has pressed meanwhile, which is what every
   * scheduler that slices work does; and the program under the reader's eyes
   * is the one that matters first, which is the question `onScreenNow`
   * already answers for drawing. Asked again at every turn, so a program the
   * reader pans to while the rest are still queued is the next one reduced.
   */
  const pending: string[] = [];
  let draining = false;

  async function drain(): Promise<void> {
    if (draining) return;
    draining = true;
    try {
      let engine: MeTTa;
      try {
        engine = await engineReady();
      } catch (error) {
        // One boot that failed is one notice, and every program that was
        // waiting on it shows why it has nothing to show.
        const said = (error as Error).message;
        for (const id of pending.splice(0)) {
          const waiting = cards.get(id);
          if (waiting === undefined) continue;
          waiting.program.run = null;
          waiting.program.error = said;
          paintEntry(id);
          paintProgram(id);
        }
        notice(said, "error");
        return;
      }
      while (pending.length > 0) {
        const seen = pending.findIndex((id) => cards.has(id) && onScreenNow(find(id), room));
        const id = pending.splice(seen < 0 ? 0 : seen, 1)[0] as string;
        // Removed while it waited: nothing to run.
        if (cards.has(id)) runNow(engine, id);
        if (pending.length > 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      draining = false;
    }
  }

  /** One program reduced, drawn, and given its room on the plane. */
  function runNow(engine: MeTTa, id: string): void {
    const card = find(id);
    const one = card.program;
    try {
      one.diagnostics = [];
      const semantic = charge(spent.reduced, () => bench.reduce(engine, one.source,
        (refusals) => { one.diagnostics = refusals; }));
      one.run = runOf(semantic, law);
      card.nudges.clear();
      card.cells.clear();
      card.sheet = null;
      card.returning = null;
      card.placed = null;
      one.stale = false;
      one.error = null;
      one.cursor = Math.min(one.cursor, one.run.count - 1);
      card.shown = -1;
      card.drawn = "";
      paintFragments(engine, card);
    } catch (error) {
      one.run = null;
      one.error = (error as Error).message;
      notice(`${one.name}: ${one.error}`, "error");
    }
    paintEntry(id);
    paintProgram(id);
    // A program only knows how much room it needs once it has run, and a shelf
    // is packed from those sizes. Until the reader has moved something, the
    // plane arranges itself around what has arrived; after that it never moves
    // under them again.
    if (!touched) organise();
  }

  // ------------------------------------------------------------------ drawing

  function visibleRun(card: Card): Run | null {
    const base = card.program.run;
    if (base === null || (card.spaces.size === 0 && card.cells.size === 0)) return base;
    if (card.placed?.placement?.base !== base) card.placed = positionedRun(base, card.spaces, law, card.cells);
    return card.placed;
  }

  function sceneOf(card: Card): { regions: readonly Region[]; camera: readonly [number, number, number] } | null {
    const run = visibleRun(card);
    if (run === null) return null;
    const frame = card.program.view === "blocks" ? null : frameAt(run, card.program.cursor, law);
    const scene = frame === null ? blockSceneAt(blocksOf(run, law), card.program.cursor) :
      { regions: frame.regions ?? [], camera: [frame.viewport.scale, frame.viewport.panX, frame.viewport.panY] as const };
    if (scene.regions.some((region) => region.key === "space:&self")) return scene;
    // An empty home remains a destination even after its last atom is set aside.
    const offset = card.spaces.get("space:&self") ?? { x: 0, y: 0 };
    const left = scene.regions.length === 0 ? 100 : Math.min(...scene.regions.map((region) => region.x));
    return { ...scene, regions: [...scene.regions, { key: "space:&self", label: "&self", style: "space",
      x: left - 230 + offset.x, y: offset.y, width: 200, height: 120 }] };
  }

  /** A dedicated handle keeps moving a container distinct from picking an atom.
   * [source: xyflow/xyflow@159995fe7af20daedd80492193023995036fa346/examples/react/src/examples/DragHandle/index.tsx]
   */
  function spaceHandles(card: Card): void {
    const root = card.node.querySelector("svg");
    const scene = sceneOf(card);
    if (root === null || scene === null) return;
    const [scale, x, y] = scene.camera;
    const handles = svg("g", { transform: `translate(${x} ${y}) scale(${scale})`, class: "ws-space-handles" });
    const run = visibleRun(card)!;
    const drawn = card.program.view === "blocks" ? blockSceneAt(blocksOf(run, law), card.program.cursor).regions : frameAt(run, card.program.cursor, law).regions;
    for (const region of scene.regions) {
      if (region.style !== "space" || (region.opacity ?? 1) === 0) continue;
      const label = region.label ?? region.key.slice(6);
      if (!drawn?.some((one) => one.key === region.key)) handles.append(svg("rect", {
        x: String(region.x), y: String(region.y), width: String(region.width), height: String(region.height),
        rx: "12", fill: "none", stroke: "#566172", "stroke-dasharray": "6 5",
      }));
      const title = svg("title");
      title.textContent = `Move ${label} and its contents`;
      const text = svg("text", { x: "27", y: "17", fill: "#c7cdd6", "font-size": "12" });
      text.textContent = label;
      const handle = svg("g", { class: "ws-space-handle", "data-space": region.key,
        role: "button", tabindex: "0", "aria-label": `Move ${label} space`,
        transform: `translate(${region.x + 5} ${region.y + 3})` }, [
        title,
        svg("rect", { width: String(Math.max(90, label.length * 8 + 38)), height: "26", rx: "5", fill: "#282f3a", stroke: "#566172" }),
        svg("path", { d: "M10 8h2m4 0h2M10 13h2m4 0h2M10 18h2m4 0h2", stroke: "#aab5c6", "stroke-width": "2" }), text,
      ]);
      handle.addEventListener("keydown", (event) => {
        const directions: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = directions[event.key];
        if (direction === undefined) return;
        event.preventDefault();
        const from = card.spaces.get(region.key) ?? { x: 0, y: 0 };
        moveSpace(card, region.key, { x: from.x + direction[0] * 10, y: from.y + direction[1] * 10 });
        card.node.querySelectorAll<SVGGElement>(".ws-space-handle").forEach((next) => {
          if (next.dataset["space"] === region.key) next.focus();
        });
      });
      handles.append(handle);
    }
    root.append(handles);
  }

  function moveSpace(card: Card, key: string, at: SpaceOffset): void {
    const playing = card.program.playing;
    card.program.playing = false;
    card.spaces.set(key, at);
    card.placed = null;
    card.sheet = null;
    card.moved += 1;
    touched = true;
    paintProgram(card.program.id);
    if (playing) paintEntry(card.program.id);
  }

  function paintFragments(engine: MeTTa, card: Card): void {
    world.querySelectorAll<HTMLElement>(".ws-fragment").forEach((node) => {
      if (node.dataset["program"] === card.program.id) node.remove();
    });
    for (const fragment of asides(card.program.source)) {
      const forms = parseProgramTops(engine, fragment.atom);
      if (forms.length !== 1 || forms[0]!.bang) throw new RangeError("invalid set-aside atom");
      const laid = prepareFrame(traceFrame([forms[0]!.atom], { answer: false, active: false }));
      const node = element("div", { class: "ws-fragment", "data-program": card.program.id, "data-fragment": fragment.id,
        "aria-label": "Set aside, not running" });
      draw(node, graphFrameSvg(interpolate(laid, laid, 1), 360, 200, "none"));
      node.append(element("span", { class: "ws-fragment-label" }, ["Set aside · not running"]));
      node.style.transform = centred(fragment.x, fragment.y);
      world.append(node);
    }
  }

  function dropSpace(clientX: number, clientY: number): { id: string; space: string } | null {
    let found: { id: string; space: string } | null = null;
    let area = Infinity;
    for (const card of cards.values()) {
      if (!card.program.visible) continue;
      const scene = sceneOf(card);
      const ctm = card.node.querySelector("svg")?.getScreenCTM();
      if (scene === null || ctm == null) continue;
      const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      const [scale, x, y] = scene.camera;
      const at = { x: (point.x - x) / scale, y: (point.y - y) / scale };
      for (const region of scene.regions) {
        if (region.style !== "space" || (region.opacity ?? 1) === 0 || at.x < region.x || at.y < region.y ||
          at.x > region.x + region.width || at.y > region.y + region.height) continue;
        const size = region.width * region.height;
        if (size < area) { area = size; found = { id: card.program.id, space: region.key.slice(6) }; }
      }
    }
    return found;
  }

  function worldPoint(clientX: number, clientY: number): Placement {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left - workspace.pan.x) / workspace.scale,
      y: (clientY - rect.top - workspace.pan.y) / workspace.scale };
  }

  /** Capture before reparenting, in coordinates shared by every program.
   * Time and space: O(n), n = nodes in the current frame.
   */
  function graphPositions(card: Card, cell: string): Map<string, Placement> {
    const run = visibleRun(card);
    const matrix = card.node.querySelector("svg")?.getScreenCTM();
    const positions = new Map<string, Placement>();
    if (run === null || matrix == null || card.program.view !== "graph") return positions;
    const shown = nudged(frameAt(run, card.program.cursor, law), card.nudges);
    const metadata = new Map(run.frames[drawingStep(run, card.program.cursor)]!.nodes.map((node) => [node.key, node]));
    const { scale, panX, panY } = shown.viewport;
    for (const node of shown.nodes) {
      const atom = metadata.get(node.key);
      if (atom === undefined || cellOf(atom) !== cell) continue;
      const point = new DOMPoint(node.x * scale + panX, node.y * scale + panY).matrixTransform(matrix);
      positions.set((atom.at ?? []).join(","), worldPoint(point.x, point.y));
    }
    return positions;
  }

  /** Invert the destination layout before painting, then release its offsets.
   * Parent transforms must be inverted too, as in Svelte's FLIP implementation:
   * https://github.com/sveltejs/svelte/blob/803f59b171e1f962c0b0acb20dba2074bc9d2e84/packages/svelte/src/animate/index.js
   */
  function settleDrop(card: Card, inserted: Inserted, at: Placement, path: readonly number[], origins: ReadonlyMap<string, Placement>): void {
    const run = visibleRun(card)!;
    const scene = sceneOf(card)!;
    const matrix = card.node.querySelector("svg")!.getScreenCTM()!.inverse();
    const room = canvas.getBoundingClientRect();
    const into = (point: Placement): Placement => {
      const local = new DOMPoint(room.left + workspace.pan.x + point.x * workspace.scale,
        room.top + workspace.pan.y + point.y * workspace.scale).matrixTransform(matrix);
      return { x: (local.x - scene.camera[1]) / scene.camera[0], y: (local.y - scene.camera[2]) / scene.camera[0] };
    };
    const wanted = [...inserted.prefix, ...path].join(",");
    const from = into(origins.get(path.join(",")) ?? at);
    if (card.program.view === "graph") {
      const positions = new Map(frameAt(run, 0, law).nodes.map((node) => [node.key, node]));
      const nodes = run.frames[0]!.nodes.filter((node) => cellOf(node) === inserted.cell)
        .map((node) => ({ ...node, ...positions.get(node.key)! }));
      const anchor = nodes.find((node) => (node.at ?? []).join(",") === wanted) ??
        nodes.find((node) => path.at(-1) === 0 && (node.at ?? []).join(",") === [...inserted.prefix, ...path.slice(0, -1)].join(",")) ??
        nodes.find((node) => (node.at ?? []).join(",") === inserted.prefix.join(",")) ?? nodes[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn nodes");
      for (const node of nodes) {
        const relative = (node.at ?? []).slice(inserted.prefix.length);
        const belongs = inserted.prefix.every((part, i) => node.at?.[i] === part);
        const origin = belongs ? origins.get(relative.join(",")) : undefined;
        const before = origin === undefined ? null : into(origin);
        card.nudges.set(node.key, { dx: before === null ? from.x - anchor.x : before.x - node.x,
          dy: before === null ? from.y - anchor.y : before.y - node.y });
      }
    } else {
      const glyphs = blocksOf(run, law).primitives[0]!.filter((one) => one.kind === "text" && structuralPath(one.key)?.[0] === inserted.cell);
      const atPath = (parts: string) => glyphs.find((one) => structuralPath(one.key)!.slice(1).join(",") === parts);
      const anchor = atPath(wanted) ?? atPath([wanted, "0"].filter(Boolean).join(",")) ?? glyphs[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn blocks");
      card.cells.set(inserted.cell, { x: from.x - anchor.x, y: from.y - anchor.y });
      card.placed = null;
    }
    card.returning = { elapsed: 0, automatic: true, nudges: new Map(card.nudges), cells: new Map(card.cells) };
    card.moved += 1;
    paintProgram(card.program.id);
    wake();
  }

  /** Prepare every changed program before publishing either side of a move. */
  async function transferGraph(id: string, cell: string | Aside, target: ReturnType<typeof dropSpace>, at: Placement, rollback: ReadonlyMap<string, Nudge> = new Map(), path: readonly number[] = []): Promise<void> {
    const card = find(id);
    const original = card.program.source;
    const destination = target === null ? null : find(target.id);
    const targetSource = destination?.program.source;
    const step = card.program.run === null ? 0 : drawingStep(card.program.run, card.program.cursor);
    const origins = typeof cell === "string" ? graphPositions(card, cell) : new Map<string, Placement>();
    let engine: MeTTa | null = null;
    try {
      engine = await engineReady();
      if (cards.get(id) !== card) return;
      if (destination !== null && cards.get(destination.program.id) !== destination) throw new Error("destination was removed during the drop");
      if (card.program.source !== original || destination?.program.source !== targetSource) throw new Error("source changed during the drop; try again");
      const taken = typeof cell === "string" ? takeGraph(engine, card.program, step, cell) :
        { fragment: cell, source: changeAside(original, cell.id, ""), at: original.indexOf(asideComment(cell)) };
      const changed = new Map<Card, string>();
      let inserted: Inserted | null = null;
      if (target === null) {
        const fragment: Aside = { ...taken.fragment, id: typeof cell === "string" ? crypto.randomUUID() : cell.id, ...at };
        const offset = Math.max(0, taken.at);
        changed.set(card, taken.source.slice(0, offset) + asideComment(fragment) + "\n" + taken.source.slice(offset));
      } else if (destination === card) {
        inserted = putGraph(engine, taken.source, taken.fragment, target.space, Math.max(0, taken.at));
        changed.set(card, inserted.source);
      } else {
        changed.set(card, taken.source);
        inserted = putGraph(engine, targetSource!, taken.fragment, target.space, 0);
        changed.set(destination!, inserted.source);
      }
      const activeEngine = engine;
      const prepared = [...changed].map(([owner, source]) => {
        let diagnostics: readonly string[] = [];
        const run = runOf(bench.reduce(activeEngine, source, (refusals) => { diagnostics = refusals; }), law);
        return { owner, source, run, diagnostics };
      });
      for (const { owner, source, run, diagnostics } of prepared) {
        owner.program.source = source;
        owner.program.run = run;
        owner.program.cursor = 0;
        owner.program.playing = false;
        owner.program.error = null;
        owner.program.diagnostics = diagnostics;
        owner.program.stale = false;
        owner.nudges.clear();
        owner.cells.clear();
        owner.returning = null;
        owner.sheet = null;
        owner.placed = null;
        owner.drawn = "";
        paintFragments(engine, owner);
        paintEntry(owner.program.id);
        paintProgram(owner.program.id);
      }
      if (inserted !== null) settleDrop(destination!, inserted, at, path, origins);
    } catch (error) {
      notice(`Could not move graph: ${(error as Error).message}`, "error");
      card.sheet = null;
      card.nudges.clear();
      for (const [key, offset] of rollback) card.nudges.set(key, offset);
      card.drawn = "";
      paintProgram(id);
      if (engine !== null) paintFragments(engine, card);
    }
  }

  function paintProgram(id: string): void {
    const card = find(id);
    const one = card.program;
    card.node.classList.toggle("ws-hidden", !one.visible);
    for (const fragment of world.querySelectorAll<HTMLElement>(".ws-fragment")) {
      if (fragment.dataset["program"] === id) fragment.hidden = !one.visible;
    }
    card.node.classList.toggle("ws-live", one.playing);
    // Focus is said by everything else stepping back, so this program has to
    // know whether ANOTHER one is being followed, not only whether it is.
    const followed = workspace.programs.some((each) => each.locked);
    card.node.classList.toggle("ws-aside", followed && !one.locked);
    card.node.classList.toggle("ws-editable", editable(one));
    if (!one.visible) return;
    const run = visibleRun(card);
    if (run === null) {
      if (card.shown !== -2) {
        draw(card.node, "");
        card.node.append(
          element("div", { class: "ws-placeholder" }, [
            one.error === null ? "reducing…" : one.error,
          ]),
        );
        card.shown = -2;
      }
      return;
    }
    const wanted = `${one.view}:${one.cursor}:${card.moved}`;
    if (card.drawn === wanted) {
      spent.reused.count += 1;
      return;
    }
    const markup = charge(spent.built, () =>
      one.view === "blocks"
        ? blockAt(run, one.cursor, law)
        : drawingOf(run, one.cursor, law, `${id}-`, undefined, "none", card.nudges),
    );
    charge(spent.painted, () => draw(card.node, markup));
    spaceHandles(card);
    card.drawn = wanted;
    card.shown = one.cursor;
  }

  /**
   * Move what is already drawn, instead of drawing it again.
   *
   * A sheet of springs settles sixty times a second, and a drawing is a string
   * handed to `innerHTML`: rebuilding it every tick re-parses the whole picture
   * to move a dozen nodes, and that is what made dragging choppy. A force graph
   * does not do that either -- it keeps its objects and writes their new
   * positions -- so this writes the transforms and the line ends and leaves
   * everything else where it is.
   *
   * Matched by ORDER rather than by a name: `graphFrameSvg` emits the edges
   * first, eight segments for each one it draws, and then one group per node,
   * both in the frame's own order. Nothing in the markup carries a key, and
   * adding one would change a drawing that is compared byte for byte against
   * the Python. A count that does not line up is answered with `false`, and the
   * caller draws the frame properly.
   */
  function slide(card: Card, frame: DrawnFrame): boolean {
    const svg = card.node.firstElementChild;
    if (svg === null) return false;
    const groups = svg.querySelectorAll<SVGGElement>("g.mg-node");
    if (groups.length !== frame.nodes.length) return false;
    const drawnEdges = frame.edges.filter((edge) => edge.colorA !== "");
    const lines = svg.querySelectorAll<SVGLineElement>("line");
    if (lines.length !== drawnEdges.length * 8) return false;

    // The SAME function that moves them when the frame is drawn, so what is
    // slid and what would be painted cannot differ.
    const moved = nudged(frame, card.nudges);
    moved.nodes.forEach((node, at) => {
      (groups[at] as SVGGElement).setAttribute(
        "transform",
        `translate(${node.x} ${node.y})`,
      );
    });
    moved.edges
      .filter((edge) => edge.colorA !== "")
      .forEach((edge, index) => {
        for (let piece = 0; piece < 8; piece += 1) {
          const line = lines[index * 8 + piece] as SVGLineElement;
          const start = piece / 8;
          const end = (piece + 1) / 8;
          line.setAttribute("x1", String(edge.x1 + (edge.x2 - edge.x1) * start));
          line.setAttribute("y1", String(edge.y1 + (edge.y2 - edge.y1) * start));
          line.setAttribute("x2", String(edge.x1 + (edge.x2 - edge.x1) * end));
          line.setAttribute("y2", String(edge.y1 + (edge.y2 - edge.y1) * end));
        }
      });
    return true;
  }

  /**
   * How far outside the canvas a program is still drawn, in screen pixels.
   *
   * A margin, so a program that is about to be scrolled into view is already
   * drawn when it arrives rather than appearing a frame late.
   */
  const NEARBY = 200;

  /**
   * Whether a program is where the reader can see it.
   *
   * A plane holding a dozen playing programs spends most of its frame budget
   * drawing ones that are off screen, and a drawing is a whole SVG parsed into
   * the page. The clock keeps running either way -- the cursor advances in the
   * loop above, so a program comes back showing the frame it would have reached
   * -- and only the drawing is skipped, which is what viewport culling is
   * everywhere it is done [reported 2026-09-06, "if it is out of view, stop
   * animating, but keep the time running"].
   *
   * The canvas's size is REMEMBERED rather than measured: reading it is a
   * forced layout, and asking for it per program per frame cost more than the
   * drawings it saved -- twelve programs went from 3.87 ms a turn to 11.02.
   * The resize observer is already told when it changes.
   */
  function onScreenNow(card: Card, room: DOMRect): boolean {
    if (room.width <= 0 || room.height <= 0) return true;
    const box = boxOf(card.program);
    const scale = workspace.scale;
    const left = workspace.pan.x + (card.lag.x.value - box.width / 2) * scale;
    const top = workspace.pan.y + (card.lag.y.value - box.height / 2) * scale;
    return (
      left < room.width + NEARBY &&
      left + box.width * scale > -NEARBY &&
      top < room.height + NEARBY &&
      top + box.height * scale > -NEARBY
    );
  }

  function place(card: Card, seconds: number): boolean {
    const one = card.program;
    const target = one.at;
    const moving = follows(card.lag, target.x, target.y, seconds, CARD_LAW);
    card.node.classList.toggle("ws-moving", moving || card.dragging);
    card.node.style.transform = card.dragging
      ? leaning(card.lag, target.x, target.y)
      : centred(card.lag.x.value, card.lag.y.value);
    return moving;
  }

  function paintWorld(): void {
    world.style.transform =
      `translate(${workspace.pan.x}px, ${workspace.pan.y}px) scale(${workspace.scale})`;
    // The grid moves WITH the canvas, so the squares are the plane rather than
    // a backdrop the drawings slide over.
    rule(workspace.scale, workspace.pan);
  }

  // ----------------------------------------------------------------- sidebar

  /**
   * One row of the list.
   *
   * The row is a row, not a plate: a gutter saying which program this is and
   * whether it is showing, then its name, then what it says. Everything a
   * program can be TOLD is on the row being read and nowhere else, so a list of
   * twenty programs is twenty names rather than twenty control panels.
   */
  function paintEntry(id: string): void {
    const card = find(id);
    const one = card.program;
    const entry = card.entry;
    const open = workspace.selected === id;
    entry.replaceChildren();
    entry.classList.toggle("ws-selected", open);
    entry.classList.toggle("ws-failed", one.error !== null);
    entry.classList.toggle("ws-hidden-program", !one.visible);

    // The gutter is the visibility control, which is where a graphing
    // calculator puts it: the mark beside a thing is what turns that thing on.
    const gutter = element("button", {
      type: "button",
      class: "ws-gutter",
      title: one.visible ? "Hide this program" : "Show this program",
      "aria-label": one.visible ? "Hide this program" : "Show this program",
    });
    const at = workspace.programs.findIndex((each) => each.id === id) + 1;
    gutter.append(element("span", { class: "ws-index" }, [String(at)]));
    gutter.append(icon(one.visible ? "eye" : "eye-off", 14));
    gutter.addEventListener("click", () => {
      one.visible = !one.visible;
      paintEntry(id);
      paintProgram(id);
    });

    const name = open ? element("textarea", { class: "ws-name", rows: "1", spellcheck: "false", "aria-label": "Program title" }) :
      element("input", { class: "ws-name", spellcheck: "false", "aria-label": "Program title" });
    name.value = one.name;
    name.addEventListener("input", () => {
      one.name = name.value;
      if (name instanceof HTMLTextAreaElement) fitTitle(name);
    });
    const lock = pressable(
      one.locked ? "lock" : "lock-open",
      one.locked ? "Stop following this program" : "Follow this program while it plays",
      () => {
        const wanted = !one.locked;
        // One at a time: focus is the camera, and the camera is the workspace's.
        for (const other of workspace.programs) other.locked = false;
        one.locked = wanted;
        for (const other of workspace.programs) paintEntry(other.id);
        for (const other of workspace.programs) paintProgram(other.id);
        if (wanted) centre(id);
      },
      one.locked ? "ws-on" : "",
      15,
    );

    const body = element("div", { class: "ws-body" }, [
      element("div", { class: "ws-line" }, [name, lock]),
    ]);
    if (open) {
      body.append(sourceField(id, one), transport(id));
    } else {
      // What the program IS, in one line, which is all an unread row owes the
      // reader: its first line of source, or where it has got to if it is going.
      body.append(
        element("div", { class: "ws-peek" }, [
          one.playing || one.error !== null ? reads(one) : firstLine(one.source),
        ]),
      );
    }
    if (one.diagnostics.length > 0) {
      body.append(element("details", { class: "ws-diagnostics" }, [
        element("summary", {}, [`${one.diagnostics.length} evaluation note${one.diagnostics.length === 1 ? "" : "s"}`]),
        ...one.diagnostics.map((message) => element("p", {}, [message])),
      ]));
    }
    entry.append(gutter, body);
    if (name instanceof HTMLTextAreaElement) fitTitle(name);
  }

  function fitTitle(title: HTMLTextAreaElement): void {
    title.style.height = "0";
    title.style.height = `${title.scrollHeight}px`;
  }

  /** What a comment is drawn in. The palette has no role for one: it is not part
   * of the program, and a colour that competed with the program would say it
   * was. */
  const COMMENT = "#6e7681";
  /**
   * The brackets, one colour per level of nesting, cycling.
   *
   * A bracket says where a form begins and ends and nothing else, so what a
   * reader needs from it is which LEVEL it is: matching a `)` to its `(` by
   * counting is the one thing reading nested source is bad at. Colouring by
   * depth is what every editor's rainbow-brackets does, and the cycle is short
   * on purpose -- eight would be eight colours nobody can tell apart, and the
   * levels that have to be told apart are the ones near each other.
   *
   * Taken from the palette so they belong with the rest of the drawing rather
   * than being a second scheme beside it, and none of them is a role's own
   * colour at full strength, so a bracket never reads as a node.
   */
  const RAINBOW = ["#8b949e", "#7ee787", "#d2a8ff", "#f2cc60", "#39c5cf"] as const;

  /**
   * A program's source, coloured the way its drawing is.
   *
   * A `<textarea>` cannot hold colour, so the coloured text is a `<pre>` behind
   * it and the field itself is transparent with a visible caret. Both are laid
   * out with the same font and padding, so the two agree character for
   * character; the mirror follows the field's scroll. That is how a code field
   * is coloured without a whole editor
   * [source: the overlay `react-simple-code-editor` and `highlight-within-textarea`
   *   both use; CodeJar's contenteditable is the other way and brings the
   *   caret bugs a contenteditable brings].
   *
   * The colours are `ROLE_STYLES`, so a name is the same colour in the text as
   * in the drawing, and `roleOf` reads the engine's own head surface: `if` is
   * the yellow it is drawn in because the engine says it is a control form.
   */
  function sourceField(id: string, one: Program): HTMLElement {
    const mirror = element("pre", { class: "ws-ink", "aria-hidden": "true" });
    const field = element("textarea", { class: "ws-source", spellcheck: "false" });
    field.value = one.source;
    const paint = (): void => {
      // Which names this program writes equations for, so a name it can DO is
      // the colour the drawing gives it. Read off the source being typed rather
      // than off the last run, or a name stays grey until the program is run
      // again.
      const functions = definedNames(field.value);
      mirror.replaceChildren(
        ...pieces(field.value, functions).map((piece) => {
          const part = element("span", {}, [piece.text]);
          part.style.color =
            piece.ink === "comment"
              ? COMMENT
              : piece.ink === "bracket"
                ? (RAINBOW[piece.depth % RAINBOW.length] as string)
                : ROLE_STYLES[piece.ink].fill;
          return part;
        }),
        // A trailing newline is not a line to the browser unless something
        // follows it, and the mirror would then be one line shorter than the
        // field it is standing behind.
        document.createTextNode("\n"),
      );
    };
    paint();
    field.addEventListener("input", paint);
    field.addEventListener("scroll", () => {
      mirror.scrollTop = field.scrollTop;
      mirror.scrollLeft = field.scrollLeft;
    });
    field.addEventListener("change", () => {
      one.source = field.value;
      one.stale = true;
      ensureRun(id);
    });
    return element("div", { class: "ws-code" }, [mirror, field]);
  }

  /**
   * The names a program writes equations for, read off its SOURCE.
   *
   * `functionNames` reads them off a run, and a program being typed has not run
   * since the last keystroke. An equation opens `(= (name ...)` or `(= name`,
   * which is what this finds, and a name it misses is drawn as the symbol it
   * would have been drawn as anyway.
   */
  const DEFINES = /\(\s*=\s*\(?\s*([^\s()[\]{}";]+)/g;

  function definedNames(source: string): Set<string> {
    const found = new Set<string>();
    DEFINES.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = DEFINES.exec(source)) !== null) found.add(match[1] as string);
    return found;
  }

  /** The first line of a program that says something, for the closed rows. */
  function firstLine(source: string): string {
    for (const line of source.split("\n")) {
      const said = line.trim();
      if (said !== "") return said;
    }
    return "empty";
  }

  function transport(id: string): HTMLElement {
    const card = find(id);
    const one = card.program;
    const run = one.run;

    const back = pressable("step-back", "Back one", () => step(id, -1));
    const play = pressable(
      one.playing ? "pause" : "play",
      one.playing ? "Pause" : "Play",
      () => toggle(id),
      "ws-play",
      17,
    );
    const forward = pressable("step-forward", "On one", () => step(id, 1));

    const speed = element("input", {
      type: "range",
      class: "ws-speed",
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
        },
        [lane === "graph" ? "Graph" : "Blocks"],
      );
      button.addEventListener("click", () => {
        one.view = lane;
        paintEntry(id);
        paintProgram(id);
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
          title:
            grain === "step"
              ? "One settled state at a time, which is what can be edited"
              : "One drawing at a time, including the ones in flight",
        },
        [grain === "step" ? "Steps" : "Frames"],
      );
      button.addEventListener("click", () => {
        one.grain = grain;
        // Coming back to steps lands on the nearest settled state, because a
        // frame in flight is not a step and nothing could be done with it.
        if (grain === "step" && one.run !== null && !settled(one.run, one.cursor)) {
          one.cursor = stepDrawing(one.run, drawingStep(one.run, one.cursor));
        }
        paintEntry(id);
        paintProgram(id);
      });
      grains.append(button);
    }

    const scrub = element("input", {
      type: "range",
      class: "ws-scrub",
      min: "0",
      max: String(run === null ? 0 : positions(one) - 1),
      step: "1",
      value: String(run === null ? 0 : position(one)),
    });
    scrub.addEventListener("input", () => {
      if (one.run === null) return;
      one.playing = false;
      one.cursor =
        one.grain === "frame"
          ? Number(scrub.value)
          : stepDrawing(one.run, Number(scrub.value));
      paintProgram(id);
      paintWhere(id);
    });

    const where = element("span", { class: "ws-where" }, [reads(one)]);

    const menu = element("div", { class: "ws-menu", id: `share-${id}` });
    const share = element("button", { type: "button", class: "ws-share", title: "Share this graph",
      "aria-expanded": "false", "aria-controls": `share-${id}` }, ["Share"]);
    const showMenu = (open: boolean): void => {
      menu.classList.toggle("ws-open-menu", open);
      share.setAttribute("aria-expanded", String(open));
    };
    share.addEventListener("click", () => showMenu(!menu.classList.contains("ws-open-menu")));
    menu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      showMenu(false);
      share.focus();
    });
    const item = (mark: IconName, title: string, press: () => void): HTMLElement => {
      const one = element("button", {
        type: "button",
        class: "ws-menu-item",
      });
      one.append(icon(mark, 14), document.createTextNode(title));
      one.addEventListener("click", () => {
        showMenu(false);
        press();
      });
      return one;
    };
    menu.append(
      item("file-plus", "Save source", () => save(new Blob([one.source], { type: "text/plain;charset=utf-8" }), fileName(one.name, "metta"))),
      item("image", "Picture", () => void keep(id, "picture")),
      item("film", "GIF", () => void keep(id, "gif")),
      item("video", "Video", () => void keep(id, "video")),
    );
    const discard = pressable("trash", "Remove program", () => remove(id));

    return element("div", { class: "ws-transport" }, [
      element("div", { class: "ws-buttons" }, [back, play, forward, speed, reading]),
      element("div", { class: "ws-scrubline" }, [grains, scrub, where]),
      element("div", { class: "ws-scrubline" }, [lanes, share, discard]),
      menu,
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
    const card = find(id);
    const said = reads(card.program);
    const where = card.entry.querySelector(".ws-where");
    if (where !== null) where.textContent = said;
    // A closed row that is going says where it has got to in the line that
    // otherwise holds its source.
    const peek = card.entry.querySelector(".ws-peek");
    if (peek !== null && card.program.playing) peek.textContent = said;
    const scrub = card.entry.querySelector<HTMLInputElement>(".ws-scrub");
    if (scrub !== null) {
      scrub.max = String(positions(card.program) - 1);
      scrub.value = String(position(card.program));
    }
  }

  function select(id: string): void {
    if (workspace.selected === id) return;
    workspace.selected = id;
    for (const one of workspace.programs) paintEntry(one.id);
    const card = cards.get(id);
    // The sidebar comes to what was touched, rather than the reader looking for
    // it: on a canvas of twenty programs the entry is usually off screen.
    card?.entry.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // --------------------------------------------------------------- transport

  function step(id: string, by: number): void {
    const card = find(id);
    const one = card.program;
    if (one.run === null) return;
    one.playing = false;
    card.returning = null;
    one.cursor = moved(one, by);
    paintEntry(id);
    paintProgram(id);
  }

  function toggle(id: string): void {
    const card = find(id);
    const one = card.program;
    if (one.run === null) {
      ensureRun(id);
      return;
    }
    one.playing = !one.playing;
    if (one.playing) {
      card.sheet = null;
      card.returning = card.nudges.size === 0 && card.cells.size === 0 ? null :
        { elapsed: 0, automatic: false, nudges: new Map(card.nudges), cells: new Map(card.cells) };
      if (card.returning === null && one.cursor >= one.run.count - 1) one.cursor = 0;
    }
    card.held = 0;
    if (one.playing) wake();
    paintEntry(id);
    paintProgram(id);
  }

  /** Take a program off the plane and out of the sidebar. */
  function remove(id: string): void {
    const card = cards.get(id);
    if (card === undefined) return;
    card.node.remove();
    card.entry.remove();
    for (const fragment of world.querySelectorAll<HTMLElement>(".ws-fragment")) {
      if (fragment.dataset["program"] === id) fragment.remove();
    }
    if (carryingAside?.id === id) carryingAside = null;
    if (carryingSpace?.id === id) carryingSpace = null;
    if (holding?.id === id) holding = null;
    cards.delete(id);
    workspace.programs = workspace.programs.filter((one) => one.id !== id);
    if (workspace.selected === id) workspace.selected = null;
    // The plane closes over the gap rather than leaving a hole where it was.
    separate(null);
    wake();
  }

  /**
   * The held node under the cursor, with everything it is joined to coming too.
   *
   * The whole component is picked up, not the one node: the grabbed node goes
   * exactly where the pointer is and the rest is a sheet of springs hanging off
   * it, so the thing keeps its shape while lagging, stretching and settling.
   * The sheet is built once, on the first travel, and only aimed after that --
   * rebuilding it every move would reset the motion sixty times a second.
   */
  function pickUp(held: NonNullable<typeof holding>, clientX: number, clientY: number): void {
    const card = find(held.id);
    const run = card.program.run;
    if (run === null) return;
    const view = viewOf(held.id, held.rect);
    if (view === null) return;
    const frame = run.frames[view.step];
    if (frame === undefined) return;
    const stage = view.shown.stage ?? { width: 800, height: 440 };
    const from = inDrawing(stage, held.rect, held.from.x, held.from.y);
    const to = inDrawing(stage, held.rect, clientX, clientY);
    if (from === null || to === null) return;
    // Out of stage units and into the frame's own, which is what a node's
    // position is in.
    const scale = Math.max(1e-6, view.shown.viewport.scale);
    if (held.start === null) {
      // Measure offsets from the displayed frame, including a paused return.
      const sheet = meshOf(frame, card.nudges, drawnPositions(view));
      const at = armMesh(sheet, held.key, held.deform);
      if (at === null) return;
      card.sheet = sheet;
      // Where the grabbed node was when the hand closed on it. The travel is
      // measured from the press, and the nudges are rewritten every frame.
      held.start = at;
    }
    const sheet = card.sheet;
    if (sheet === null) return;
    aim(sheet, held.start.x + (to.x - from.x) / scale, held.start.y + (to.y - from.y) / scale);
    wake();
  }

  // ---------------------------------------------------------------- editing

  let editor: HTMLElement | null = null;

  function closeEditor(): void {
    const open = editor;
    // Cleared FIRST: removing the input blurs it, and the blur handler comes
    // back here. Without this the second pass would try to remove a node that
    // is no longer anyone's child, and the commit it interrupted never runs.
    editor = null;
    open?.remove();
  }

  /**
   * What the drawing will call this text, asked of the ENGINE that will parse it.
   *
   * Not a pattern kept here. `roleOf` reads the engine's own reader classes and
   * this page has none to read -- `readerTokens` answers nothing without a
   * kernel checkout on disk -- so a `42` typed into a node came out the grey of
   * a plain symbol while the `3` beside it was drawn blue. Parsing the token is
   * the same question the commit is about to ask, and `atomRole` is the same
   * answer the drawing uses, so what is being typed looks like what it will
   * become.
   *
   * A name this program writes equations for is a function, which `graph.ts`
   * decides the same way for the same reason.
   */
  function typedRole(
    engine: MeTTa | null,
    said: string,
    functions: ReadonlySet<string>,
  ): NodeRole | null {
    if (engine === null || said === "") return null;
    let atom: Atom | undefined;
    try {
      atom = parseProgramTops(engine, said)[0]?.atom;
    } catch {
      // Half-typed. The last role it had stands until it parses again.
      return null;
    }
    if (atom === undefined) return null;
    const role = atomRole(atom);
    return role === "symbol" && functions.has(text(atom)) ? "function" : role;
  }

  /**
   * The editor IS the node.
   *
   * Not a bar floating over the drawing. A node of the same outline, colour and
   * size, in the node's own place, with the caret inside it. The outline comes
   * from `sampleShape`, the same function the drawing samples, so what is typed
   * into is what was pointed at -- and because the outline is resampled on every
   * keystroke, a `+` typed over a number turns from a pill into a diamond while
   * the reader watches, which is what a role IS.
   */
  function openEditor(id: string, view: Drawn, node: TraceNode): void {
    closeEditor();
    const at = drawnAt(node, view);
    const where = at === null ? null : onScreen(view, at);
    if (where === null) return;
    const functions = functionNames(view.run.semantic);
    let asking: MeTTa | null = null;
    let role: NodeRole = (node.role as NodeRole | undefined) ?? "symbol";
    // Client coordinates into the canvas's own: the editor is a child of the
    // canvas, which begins after the program list, so a page position put it a
    // sidebar's width to the right of the node it belongs to.
    const room = canvas.getBoundingClientRect();
    const scale = where.scale * (node.scale ?? 1);
    const outline = svg("polygon", { "stroke-width": "1.6" });
    const sheet = svg("svg", { class: "ws-node-shape", preserveAspectRatio: "none" }, [outline]);
    const input = element("input", {
      class: "ws-node-input",
      value: node.text,
      spellcheck: "false",
    });
    const box = element("div", { class: "ws-node-editor" }, [sheet, input]);
    box.style.left = `${where.x - room.left}px`;
    box.style.top = `${where.y - room.top}px`;

    /** Draw the editor as the node its text would be drawn as, right now. */
    const dress = (): void => {
      const said = input.value;
      role = typedRole(asking, said, functions) ?? role;
      const style = ROLE_STYLES[role];
      // `layout.nodeWidth` measures the SHORTENED label, because a drawn node
      // is not allowed to grow without bound. An editor is: it is holding the
      // whole text, and it has to be wide enough to show what is being typed.
      const width = Math.max(MIN_W, textUnits(said) * CHAR_W + PAD_X);
      box.style.width = `${width * scale}px`;
      box.style.height = `${NODE_H * scale}px`;
      sheet.setAttribute("viewBox", `${-width / 2} ${-NODE_H / 2} ${width} ${NODE_H}`);
      outline.setAttribute("points", pointsAttr(sampleShape(role, width, SHAPE_POINTS)));
      outline.setAttribute("fill", style.fill);
      outline.setAttribute("stroke", style.border);
      outline.setAttribute("stroke-opacity", String(style.borderOpacity));
      input.style.color = style.text;
      input.style.fontSize = `${12 * scale}px`;
    };
    dress();
    canvas.append(box);
    editor = box;
    input.focus();
    input.select();
    // As it is typed, not after it is committed.
    input.addEventListener("input", dress);
    // And once the engine is at hand, which it already is by the time anyone
    // has a drawing to point at.
    void bench.engine().then((one) => {
      if (editor !== box) return;
      asking = one;
      dress();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeEditor();
      if (event.key === "Enter") {
        // Read before closing: the input is gone by the time the commit runs.
        const said = input.value;
        void commit(id, node, said);
      }
    });
    input.addEventListener("blur", () => closeEditor());
  }

  /**
   * What a changed node does to the run.
   *
   * At the opening state the frontier IS the program, so the edit rewrites the
   * source and it runs again from the start. At any later settled state the
   * reduction had already reached something, and everything up to there
   * happened: those states are kept and the edited one is reduced onward, which
   * is what "carry on from here" means.
   */
  async function commit(id: string, node: Parameters<typeof edited>[3], said: string): Promise<void> {
    const card = find(id);
    const one = card.program;
    closeEditor();
    if (one.run === null) return;
    const step = drawingStep(one.run, one.cursor);
    try {
      const engine = await engineReady();
      const change = edited(engine, one, step, node, said);
      let diagnostics: readonly string[] = [];
      const semantic = charge(spent.reduced, () => bench.reduce(engine, change.source, (refusals) => { diagnostics = refusals; }));
      if (change.whole) {
        one.source = change.source;
        one.run = runOf(semantic, law);
        one.cursor = 0;
      } else {
        const kept = one.run.semantic.slice(0, change.keep);
        one.run = runOf([...kept, ...semantic], law);
        one.cursor = stepDrawing(one.run, change.keep);
      }
      one.error = null;
      one.diagnostics = diagnostics;
      card.shown = -1;
      card.drawn = "";
    } catch (error) {
      one.error = (error as Error).message;
      notice(`${one.name}: ${one.error}`, "error");
    }
    paintEntry(id);
    paintProgram(id);
  }

  // ----------------------------------------------------------------- saving

  /**
   * A program, taken off the canvas.
   *
   * The drawings are made again with the canvas BACKGROUND rather than the
   * transparent one the plane shows, because a file has nothing behind it. They
   * are made at the size the run was laid out at, so a saved picture does not
   * change with the zoom.
   */
  async function keep(id: string, kind: "picture" | "gif" | "video"): Promise<void> {
    const card = find(id);
    const one = card.program;
    const run = visibleRun(card);
    if (run === null) {
      notice(`${one.name} has nothing to save yet`, "error");
      return;
    }
    try {
      const plate = (at: number): string =>
        one.view === "blocks"
          ? blockAt(run, at, law, CANVAS_BG)
          : drawingOf(run, at, law, `${id}-`, undefined, CANVAS_BG, card.nudges);
      if (kind === "picture") {
        save(await pictureOf(plate(one.cursor), run.width, run.height), fileName(one.name, "png"));
        return;
      }
      const animation = {
        frames: Array.from({ length: run.count }, (_unused, at) => ({
          svg: plate(at),
          delay: run.durations[at] ?? 40,
        })),
        width: run.width,
        height: run.height,
        background: CANVAS_BG,
      };
      notice(`${one.name}: writing ${run.count} frames`, "word");
      if (kind === "gif") {
        save(await gifOf(animation), fileName(one.name, "gif"));
      } else {
        save(await videoOf(animation), fileName(one.name, "webm"));
      }
    } catch (error) {
      notice(`${one.name}: ${(error as Error).message}`, "error");
    }
  }

  // ---------------------------------------------------------------- canvas

  /**
   * Zoom about a point, which stays under it.
   *
   * The one piece of arithmetic the wheel and the buttons share: whatever is
   * under the given point before the zoom is under it after, which is what
   * makes zooming feel like moving toward something rather than resizing
   * everything about the middle.
   */
  function zoomTo(wanted: number, at: { x: number; y: number }): void {
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, wanted));
    const ratio = scale / workspace.scale;
    workspace.pan = {
      x: at.x - (at.x - workspace.pan.x) * ratio,
      y: at.y - (at.y - workspace.pan.y) * ratio,
    };
    workspace.scale = scale;
    paintWorld();
  }

  /** A press of the zoom buttons, about the middle of what is on screen. */
  function zoomBy(factor: number): void {
    touched = true;
    const rect = canvas.getBoundingClientRect();
    zoomTo(workspace.scale * factor, { x: rect.width / 2, y: rect.height / 2 });
  }

  function centre(id: string): void {
    const one = find(id).program;
    const rect = canvas.getBoundingClientRect();
    workspace.pan = {
      x: rect.width / 2 - one.at.x * workspace.scale,
      y: rect.height / 2 - one.at.y * workspace.scale,
    };
    paintWorld();
  }

  function fit(): void {
    if (workspace.programs.length === 0) return;
    const boxes = workspace.programs.map((one) => ({ one, box: boxOf(one) }));
    const left = Math.min(...boxes.map(({ one, box }) => one.at.x - box.width / 2));
    const right = Math.max(...boxes.map(({ one, box }) => one.at.x + box.width / 2));
    const top = Math.min(...boxes.map(({ one, box }) => one.at.y - box.height / 2));
    const bottom = Math.max(...boxes.map(({ one, box }) => one.at.y + box.height / 2));
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(
      MIN_SCALE,
      Math.min(MAX_SCALE, Math.min(rect.width / (right - left + GAP * 2), rect.height / (bottom - top + GAP * 2))),
    );
    workspace.scale = scale;
    workspace.pan = {
      x: rect.width / 2 - ((left + right) / 2) * scale,
      y: rect.height / 2 - ((top + bottom) / 2) * scale,
    };
    paintWorld();
  }

  /** How wide a row of programs is, for a plane holding this many. */
  function rowRoom(count: number): number {
    const rect = canvas.getBoundingClientRect();
    const aspect = rect.height > 0 ? rect.width / rect.height : 16 / 9;
    return rowWidth(count, boxOf(null), aspect);
  }

  function organise(): void {
    const boxes: Boxed[] = workspace.programs.map((one) => ({ id: one.id, ...boxOf(one) }));
    const room = rowRoom(boxes.length);
    for (const placed of organised(boxes, room)) {
      const one = workspace.programs.find((each) => each.id === placed.id);
      if (one !== undefined) one.at = { x: placed.x, y: placed.y };
    }
    wake();
    fit();
  }

  /** Open the canvas around whatever is being dragged, without pushing back. */
  function separate(pinned: string | null): void {
    const boxes = workspace.programs.map((one) => ({
      id: one.id,
      ...boxOf(one),
      x: one.at.x,
      y: one.at.y,
    }));
    for (const placed of apart(boxes, pinned)) {
      const one = workspace.programs.find((each) => each.id === placed.id);
      if (one !== undefined) one.at = { x: placed.x, y: placed.y };
    }
  }

  // ------------------------------------------------------------------ input

  let panning: { x: number; y: number } | null = null;
  let dragging: { id: string; dx: number; dy: number } | null = null;
  let carryingSpace: { id: string; key: string; from: DOMPoint; inverse: DOMMatrix; offset: SpaceOffset } | null = null;
  let carryingAside: { id: string; fragment: Aside; node: HTMLElement; from: Placement; at: Placement; moved: boolean } | null = null;
  /**
   * A node under the pointer, which is not yet a drag.
   *
   * Pressing on a node means one of two things and only moving tells them
   * apart: a press that goes nowhere opens the editor, and one that travels
   * picks the node up.
   */
  let holding: {
    id: string;
    key: string;
    node: TraceNode;
    path: readonly number[];
    from: { x: number; y: number };
    /** The box the drawing is shown in, which is what a page point is measured against. */
    rect: DOMRect;
    moved: boolean;
    /** Where the grabbed node sat when the press began, in the frame's units. */
    start: { x: number; y: number } | null;
    /**
     * Whether the pull dies away with distance.
     *
     * A press ON a node moves that node and drags on what it is joined to. A
     * press anywhere else on a form moves the FORM, all of it, because that is
     * the thing being picked up.
     */
    deform: boolean;
    previous: ReadonlyMap<string, Nudge>;
    previousCells: ReadonlyMap<string, SpaceOffset>;
  } | null = null;
  /** How far the pointer travels before a press becomes a drag. */
  const PICKED_UP = 4;
  /** How near a node a press has to be to be a press ON it, in frame units. */
  const ON_A_NODE = 26;

  /**
   * What a pointer over this program is pointing at.
   *
   * Built fresh each time rather than kept on the gesture: while a program
   * plays, the drawing under the hand changes every frame, and a conversion
   * held from the press aims at a camera that has since moved.
   */
  /** Where each node of a drawing sits right now, by key. */
  function drawnPositions(view: Drawn): Map<string, { x: number; y: number }> {
    return new Map(view.shown.nodes.map((one) => [one.key, { x: one.x, y: one.y }] as const));
  }

  function viewOf(id: string, rect: DOMRect): Drawn | null {
    const card = find(id);
    const one = card.program;
    if (one.run === null) return null;
    return {
      run: one.run,
      step: drawingStep(one.run, one.cursor),
      shown: frameAt(visibleRun(card)!, one.cursor, law),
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
  function capture(event: PointerEvent, on: HTMLElement = canvas): void {
    try {
      on.setPointerCapture(event.pointerId);
    } catch {
      // The gesture goes on without it.
    }
  }

  /** What sits ON the plane rather than being part of it. */
  const CHROME = ".ws-tools, .ws-unshelve, .ws-notices, .ws-node-editor";

  /**
   * Which program a press is on, or null for the plane.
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
    for (const holder of world.querySelectorAll<HTMLElement>(".ws-graph")) {
      const id = holder.dataset["id"];
      const card = id === undefined ? undefined : cards.get(id);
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

  canvas.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    // Pressing a control is not a press on the plane. Without this, every tool
    // press opens a pan gesture under the button -- so a click that moves by a
    // pixel slides the canvas -- and marks the plane as moved by hand, after
    // which it stops re-framing itself when the window changes size.
    if (target.closest(CHROME) !== null) return;
    if (event.button !== 0) return;
    const aside = target.closest<HTMLElement>(".ws-fragment");
    if (aside !== null) {
      const id = aside.dataset["program"]!;
      const fragment = asides(find(id).program.source).find((one) => one.id === aside.dataset["fragment"])!;
      carryingAside = { id, fragment, node: aside, from: worldPoint(event.clientX, event.clientY), at: fragment, moved: false };
      select(id);
      capture(event);
      return;
    }
    const handle = target.closest<SVGGElement>(".ws-space-handle");
    if (handle !== null) {
      const id = handle.closest<HTMLElement>(".ws-graph")!.dataset["id"]!;
      const key = handle.dataset["space"]!;
      const matrix = handle.parentElement as unknown as SVGGElement;
      const ctm = matrix.getScreenCTM();
      if (ctm === null) return;
      const inverse = ctm.inverse();
      const card = find(id);
      select(id);
      card.program.playing = false;
      card.returning = null;
      paintEntry(id);
      carryingSpace = { id, key, inverse, from: new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse), offset: card.spaces.get(key) ?? { x: 0, y: 0 } };
      capture(event);
      event.preventDefault();
      return;
    }
    const blockHolder = target.closest<HTMLElement>(".ws-graph");
    const blockCard = blockHolder === null ? undefined : cards.get(blockHolder.dataset["id"]!);
    if (blockCard !== undefined && blockCard.program.view === "blocks" && editable(blockCard.program)) {
      const one = blockCard.program;
      one.playing = false;
      blockCard.returning = null;
      one.cursor = stepDrawing(one.run!, drawingStep(one.run!, one.cursor));
      paintProgram(one.id);
      const run = visibleRun(blockCard)!;
      const plan = blocksOf(run, law);
      const scene = sceneOf(blockCard)!;
      const matrix = blockCard.node.querySelector("svg")!.getScreenCTM();
      if (matrix === null) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const [scale, x, y] = scene.camera;
      let nearest = Infinity;
      let cell: string | null = null;
      let path: number[] = [];
      for (const primitive of plan.primitives[drawingStep(run, one.cursor)]!) {
        if (primitive.kind !== "text") continue;
        const distance = Math.hypot((point.x - x) / scale - primitive.x, (point.y - y) / scale - primitive.y);
        if (distance < nearest && distance < 90) {
          nearest = distance;
          const parts = structuralPath(primitive.key);
          cell = parts?.[0] ?? null;
          path = (parts?.slice(1) ?? []).map(Number);
        }
      }
      const node = run.frames[drawingStep(run, one.cursor)]!.nodes.find((node) => cellOf(node) === cell);
      if (node !== undefined) {
        select(one.id);
        holding = { id: one.id, key: node.key, node: node as TraceNode, path,
          from: { x: event.clientX, y: event.clientY }, rect: blockCard.node.getBoundingClientRect(), moved: false, start: null, deform: false,
          previous: new Map(blockCard.nudges), previousCells: new Map(blockCard.cells) };
        capture(event);
        return;
      }
    }
    const holder = pressedOn(event.clientX, event.clientY);
    if (holder !== null) {
      const id = holder.dataset["id"] as string;
      select(id);
      const one = find(id).program;
      // A settled drawing is pointed at rather than dragged: the node under
      // the cursor is what the reader means, and it is found by geometry so
      // nothing has to be written into the drawing to make it clickable.
      const view = editable(one) ? viewOf(id, holder.getBoundingClientRect()) : null;
      if (view !== null) {
        // A press ON a node pulls that node; a press anywhere else over a form
        // carries the whole form. Only a press over NEITHER falls through to
        // the program itself, which is what a reader means by moving a graph
        // rather than moving everything drawn beside it.
        //
        // `nodeAt` wants the point INSIDE the node's own box, which is what
        // pointing at one to edit it means. Aiming to pull one is looser: a
        // node group carries its label below the shape, so the middle of what a
        // reader sees is not always inside the shape itself.
        const on =
          nodeAt(view, event.clientX, event.clientY) ??
          formAt(view, event.clientX, event.clientY, ON_A_NODE);
        const over = on ?? formAt(view, event.clientX, event.clientY);
        if (over !== null) {
          // A hand on a node stops the film. The drawing has to hold still to
          // be pulled about, and letting go and pressing play carries on from
          // where it was: that is what makes editing mid-run mean anything.
          if (one.playing) {
            one.playing = false;
            paintEntry(id);
          }
          find(id).returning = null;
          holding = {
            id,
            key: over.key,
            node: over,
            path: over.at ?? [],
            from: { x: event.clientX, y: event.clientY },
            rect: view.rect,
            moved: false,
            start: null,
            deform: on !== null,
            previous: new Map(find(id).nudges),
            previousCells: new Map(find(id).cells),
          };
          capture(event);
          return;
        }
      }
      dragging = {
        id,
        dx: one.at.x - event.clientX / workspace.scale,
        dy: one.at.y - event.clientY / workspace.scale,
      };
      find(id).dragging = true;
      touched = true;
      wake();
      capture(event);
      return;
    }
    touched = true;
    panning = { x: event.clientX - workspace.pan.x, y: event.clientY - workspace.pan.y };
    capture(event);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (carryingAside !== null) {
      const held = carryingAside;
      const at = worldPoint(event.clientX, event.clientY);
      held.at = { x: held.fragment.x + at.x - held.from.x, y: held.fragment.y + at.y - held.from.y };
      held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * workspace.scale >= PICKED_UP;
      held.node.style.transform = centred(held.at.x, held.at.y);
      return;
    }
    if (carryingSpace !== null) {
      const held = carryingSpace;
      const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(held.inverse);
      moveSpace(find(held.id), held.key, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
      return;
    }
    if (holding !== null) {
      const away = Math.hypot(event.clientX - holding.from.x, event.clientY - holding.from.y);
      if (!holding.moved && away < PICKED_UP) return;
      holding.moved = true;
      if (find(holding.id).program.view === "graph") pickUp(holding, event.clientX, event.clientY);
      else {
        canvas.style.cursor = "grabbing";
        const card = find(holding.id);
        const matrix = card.node.querySelector("svg")!.getScreenCTM();
        if (matrix === null) return;
        const inverse = matrix.inverse();
        const from = new DOMPoint(holding.from.x, holding.from.y).matrixTransform(inverse);
        const into = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
        const scale = sceneOf(card)!.camera[0];
        const cell = cellOf(holding.node);
        const prior = holding.previousCells.get(cell) ?? { x: 0, y: 0 };
        card.cells.set(cell, { x: prior.x + (into.x - from.x) / scale, y: prior.y + (into.y - from.y) / scale });
        card.placed = null;
        card.moved += 1;
        paintProgram(holding.id);
      }
      return;
    }
    if (dragging !== null) {
      const one = find(dragging.id).program;
      one.at = {
        x: event.clientX / workspace.scale + dragging.dx,
        y: event.clientY / workspace.scale + dragging.dy,
      };
      wake();
      return;
    }
    if (panning !== null) {
      workspace.pan = { x: event.clientX - panning.x, y: event.clientY - panning.y };
      paintWorld();
    }
  });

  function release(event: PointerEvent): void {
    canvas.style.cursor = "";
    const cancelled = event.type === "pointercancel";
    if (carryingAside !== null) {
      const held = carryingAside;
      carryingAside = null;
      if (!cancelled && held.moved) void transferGraph(held.id, held.fragment, dropSpace(event.clientX, event.clientY), held.at);
      else held.node.style.transform = centred(held.fragment.x, held.fragment.y);
      return;
    }
    if (carryingSpace !== null) {
      if (cancelled) moveSpace(find(carryingSpace.id), carryingSpace.key, carryingSpace.offset);
      carryingSpace = null;
      return;
    }
    if (holding !== null) {
      const held = holding;
      const card = find(held.id);
      if (cancelled) {
        card.sheet = null;
        card.nudges.clear();
        for (const [key, offset] of held.previous) card.nudges.set(key, offset);
        card.cells.clear();
        for (const [key, offset] of held.previousCells) card.cells.set(key, offset);
        card.placed = null;
        holding = null;
        card.moved += 1;
        paintProgram(held.id);
        return;
      }
      if (!cancelled && held.moved) {
        if (card.sheet !== null) offsetsOf(card.sheet, card.nudges);
        const target = dropSpace(event.clientX, event.clientY);
        const cell = cellOf(held.node);
        const semantic = card.program.run!.semantic[drawingStep(card.program.run!, card.program.cursor)]!;
        const owner = new Map(semantic.spaces).get(cell.split("~")[0]!) ?? "&self";
        if (target === null || target.id !== held.id || target.space !== owner) {
          holding = null;
          card.sheet = null;
          // A rejected transfer restores the placement preceding this gesture.
          card.cells.clear();
          for (const [key, offset] of held.previousCells) card.cells.set(key, offset);
          card.placed = null;
          void transferGraph(held.id, cell, target, worldPoint(event.clientX, event.clientY), held.previous, held.path);
          return;
        }
      }
      // A press that went nowhere is a reader pointing at a node, not moving
      // one, so it opens the editor.
      if (!cancelled && !holding.moved && holding.deform) {
        const view = viewOf(holding.id, holding.rect);
        if (view !== null) openEditor(holding.id, view, holding.node);
      }
      // Freeze the positions the pointer established, including an aim that
      // arrived after the last animation tick. Play owns the return to layout.
      if (card.sheet !== null) offsetsOf(card.sheet, card.nudges);
      card.sheet = null;
      card.returning = null;
      card.moved += 1;
      paintProgram(held.id);
      holding = null;
      wake();
      return;
    }
    if (dragging !== null) {
      const id = dragging.id;
      find(id).dragging = false;
      // Only now, so the canvas opens where the program was PUT rather than
      // shoving it while the cursor is still holding it.
      separate(id);
      dragging = null;
      wake();
    }
    panning = null;
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      touched = true;
      const rect = canvas.getBoundingClientRect();
      zoomTo(workspace.scale * Math.exp(-event.deltaY / 420), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    },
    { passive: false },
  );

  // ------------------------------------------------------------------- files

  async function importFiles(files: FileList | null): Promise<void> {
    for (const file of [...(files ?? [])]) {
      const source = await file.text();
      const id = add(file.name.replace(/\.metta$/i, ""), source);
      select(id);
    }
  }

  // -------------------------------------------------------------------- loop

  let last = performance.now();
  let running = false;

  /**
   * Start the loop, if it is not already going.
   *
   * The loop STOPS when nothing is moving. A canvas with nothing playing on it
   * should not be waking the tab sixty times a second, and a page that never
   * settles is a page a screenshot never catches.
   */
  function wake(): void {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  function tick(now: number): void {
    charge(spent.stepped, () => turn(now));
  }

  function turn(now: number): boolean {
    // A frame's timestamp is when that frame BEGAN, which can be before the
    // moment `wake` read the clock, so the elapsed time is clamped forward
    // rather than allowed to run backwards into the springs.
    const elapsed = Math.max(0, Math.min(250, now - last));
    const seconds = elapsed / 1000;
    last = now;
    let busy = dragging !== null;
    for (const card of cards.values()) {
      const one = card.program;
      const returning = one.playing || card.returning?.automatic ? card.returning : null;
      if (returning !== null) {
        // Smoothstep has zero velocity at both ends. Use the animation's
        // morph duration and speed, holding its cursor until placement settles.
        returning.elapsed += elapsed * one.speed;
        const t = Math.min(1, returning.elapsed / Math.max(1, law.morphMs));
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
        if (onScreenNow(card, room)) paintProgram(one.id);
      } else if (one.playing && one.run !== null) {
        busy = true;
        card.held += elapsed;
        let held = holdMs(one, one.cursor);
        while (card.held >= held && one.playing) {
          card.held -= held;
          if (one.cursor >= one.run.count - 1) {
            one.cursor = 0;
          } else {
            one.cursor += 1;
          }
          held = holdMs(one, one.cursor);
        }
        // The clock ran; the drawing only happens where it can be seen.
        if (onScreenNow(card, room)) paintProgram(one.id);
        paintWhere(one.id);
        // Semantic focus: the canvas follows the one program that asked for it,
        // so a run that grows past the edge stays in view. Only one can, which
        // is why the lock is exclusive.
        if (one.locked) centre(one.id);
      }
      if (place(card, seconds)) busy = true;
      // The sheet of springs a picked-up node is dragging. It is stepped here
      // rather than on pointer moves so that it keeps going between them, which
      // is what a hand stopping mid-drag and the lag catching up looks like.
      if (card.sheet !== null) {
        const stirring = stepMesh(card.sheet, elapsed);
        offsetsOf(card.sheet, card.nudges);
        card.moved += 1;
        // Moved rather than redrawn. The frame is the same one either way --
        // a hand on a node stops the film -- so only the positions changed.
        const run = visibleRun(card);
        const shown = run === null ? null : frameAt(run, one.cursor, law);
        if (shown === null || !slide(card, shown)) paintProgram(one.id);
        else card.drawn = `${one.view}:${one.cursor}:${card.moved}`;
        if (stirring || (holding !== null && holding.id === one.id)) {
          busy = true;
        } else {
          // No moving sheet remains; its offsets are already stored above.
          card.sheet = null;
        }
      }
    }
    running = busy;
    if (busy) requestAnimationFrame(tick);
    return busy;
  }
  paintWorld();

  const api: App = {
    add,
    workspace,
    costs: spent,
    clearCosts: () => clearCosts(spent),
    step: (ms) => charge(spent.stepped, () => turn(last + Math.max(0, ms))),
    moved: (id) => find(id).nudges,
  };
  return api;
}

export { only };
export type { Grain };
