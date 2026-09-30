/**
 * Purpose: the workspace itself -- a canvas of programs, each with its own
 *   transport, and a sidebar that edits them.
 * Assumes: a DOM, and a `Bench` that can turn source into the states a
 *   reduction settles through. The reducer is a parameter rather than an
 *   import so that this file is the same whether the engine is in the page or
 *   behind a request [source 2026-09-27T18:38:00+10:00: src/workspace/app.ts
 *   `start`, which takes the `Bench` it reduces through].
 * Guarantees: programs have independent transports. Space handles change
 *   placement; graph transfers rewrite source, and fragments on the open
 *   canvas are serialized as inactive comments. A transfer prepares both
 *   affected runs before publishing either source. Drops ease from their
 *   released positions; selected sidebar titles expand to show every line.
 *   Only a graph root or space label of a program with a current run, or an
 *   aside root whose fragment its source still holds, moves what is drawn.
 *   Every other primary press on the canvas is on the plane: once it has
 *   travelled PICKED_UP screen pixels it pans by exactly the drag; released
 *   before that it is a click, which selects the program `pressedOn` names
 *   and opens the editor on the node under the release, pausing that program;
 *   cancelled, it puts the plane back and is neither. Captured gestures pause
 *   their exact drawing and cannot overwrite a newer source revision.
 *   [tested 2026-09-27T06:50:15+10:00: node tools/workspace-page.mjs --check,
 *   which runs tools/workspace-interactions.mjs (checkPlanePresses and the
 *   drags from a child node, a block glyph, an aside fragment off its root and
 *   a stale graph root), tools/workspace-transitions.mjs and
 *   tools/workspace-presentation.mjs]
 *   Steps plays one recorded transition and stops, in either direction. A
 *   repeated press finishes the active step before replacing its destination.
 *   Frames, scrubbing and reduced-motion steps seek directly. Both lanes use
 *   the same clock and run samples [source 2026-09-29T21:26:49+10:00:
 *   src/workspace/model.ts beginStep and advanceStep, step and turn below].
 *   A card repaints only the parts of its drawing that changed, and at every
 *   drawing its elements are what parsing its markup gives, apart from the
 *   space handles and marks the workspace adds and takes back itself [tested
 *   2026-09-30T12:37:06+10:00: tools/workspace-painting.mjs, 900 drawings of
 *   two programs in both lanes and across lane switches].
 *   A source field is coloured by the engine's reader classes and heads as
 *   soon as the worker answers, a field built before then included
 *   [measured 2026-09-27T00:25:06+10:00: ai-tmp/ai-analysis-page-colours-ab.mjs,
 *   Factorial's numbers coloured at a median 979 ms after load, where 1323 ms
 *   when only its first run repainted them, 5 interleaved runs each].
 *   Each piece of a source field is set in its role's face and stands over
 *   its character of the field in front of it, and the node editor opens on
 *   the atom's own text in the node's face [tested 2026-09-28T02:10:00+10:00:
 *   node tools/workspace-page.mjs --check, tools/workspace-typography.mjs].
 *   The plane holds still while a page loads: an example is laid out in the
 *   room its run was recorded taking before it runs, so its arrival moves
 *   nothing, and until the reader takes the camera it frames the selected
 *   program where that card is drawn, so a card never jumps on screen; no two
 *   cards overlap while the examples arrive. A press on a program's row, its
 *   name or its code, eases the camera until the program's whole graph fills
 *   the canvas, zooming in or out, whoever has the camera; a press on the row's
 *   buttons or transport operates the program and brings its graph into view
 *   by the least move, none when the graph is wholly on screen and a pan at the
 *   reader's zoom when it fits there. Every move of the camera zooms and pans
 *   along one path (`zoomPath`), as far along it as the clock says
 *   (`moveShare` of the time since the move began), so a page that draws
 *   fewer frames shows the same move at fewer moments [tested
 *   2026-09-29T23:10:40+10:00: node tools/workspace-page.mjs --check,
 *   gate recorded-run-page-211 on 26bc688, a row press on its planned path at
 *   every turn; before that, gates camera-clock-1 on 047bb53 and
 *   carry-uniform-camera-committed on e4b97a6; app.ts mutants cutting to the
 *   end, easing linearly or easing a display frame a turn fail at the first
 *   turn, 2817.5, 70.6 and 4.3 px off]. A
 *   completed press, drag or pan on the canvas hands the camera to the reader;
 *   a cancelled one leaves it where it was
 *   [tested 2026-09-28T22:26:43+10:00: node tools/workspace-page.mjs --check on
 *   ee520a2, tools/workspace-load.mjs at 2560 by 1440, a press on p8's row
 *   framing it whole and, zoomed out, one on p7's zooming in from 0.501 to
 *   1.521, and the empty-state recovery in tools/workspace-presentation.mjs].
 * Fails when: a reduction cannot produce a run, its sidebar entry is marked
 *   and an error notice explains why. Refusals in a drawn run remain inline
 *   [source 2026-09-27T18:38:00+10:00: src/workspace/app.ts, the entry's
 *   `ws-failed` class and `notice(..., "error")` for a run that fails].
 * Owns resources: per-workspace listeners live with the tab; setActive suspends
 *   its animation loop and resize observer while its panel is detached [source
 *   2026-09-27T18:38:00+10:00: src/workspace/app.ts `App.setActive`].
 * Decides: one animation loop for the whole workspace rather than a timer per
 *   program. A timer each drifts against the others and keeps waking a tab that
 *   has nothing moving in it [source 2026-09-27T18:38:00+10:00:
 *   src/workspace/app.ts `start`, which runs the one `requestAnimationFrame`
 *   loop].
 */

import type { Atom } from "tsmetta";
import { learnHeads, learnTokens } from "../color.js";
import type { Bench, Result } from "./service.js";
export type { Bench } from "./service.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import { draw, element, only, setFace, svg } from "./dom.js";
import { gridOf } from "./grid.js";
import { icon, type IconName } from "./icons.js";
import { openExamples } from "./gallery.js";
import { openGuide } from "./guide.js";
import { reservedBox, type Lesson } from "./catalog.js";
import {
  drawingStep,
  editable,
  advancePlayback,
  advanceStep,
  beginStep,
  program as newProgram,
  settled,
  stepDrawing,
  type Grain,
  type Placement,
  type Program,
  type Run,
  type StepMotion,
  type Workspace,
} from "./model.js";
import { GAP, apart, organised, rowWidth, type Boxed } from "./pack.js";
import { moveShare, zoomPath, type View } from "./zoom-path.js";
import { PLAIN_FACE, ROLE_STYLES, atomRole, faceOf, type NodeRole } from "../color.js";
import type { Region } from "../frames.js";
import { graphFrameSvg, prepareFrame, interpolate } from "../frames.js";
import { functionNames } from "../graph-frames.js";
import { text } from "../engine.js";
import { CHAR_W, MIN_W, NODE_FONT, NODE_H, PAD_X, textUnits } from "../layout.js";
import { SHAPE_POINTS, labelX, pointsAttr, sampleShape } from "../shapes.js";
import { traceFrame, type TraceNode } from "../graph.js";
import { cellOf } from "../stage.js";
import { isStore } from "../field.js";
import { isStateCell } from "../regions.js";
import { slotOf } from "../cells.js";
import { asideComment, asides, changeAside, type Aside, type Inserted } from "./transfer.js";
import { EXPORT_PANEL, exportPanel } from "./export-panel.js";
import {
  type Drawn,
  drawnAt,
  nodeAt,
  onScreen,
  pressedAmong,
} from "./edit.js";
import { nudged, type Nudge } from "./nudge.js";
import {
  DEFAULT_WIDTH,
  blockMarkupAt,
  blocksOf,
  blockSceneOf,
  drawingMarkupOf,
  drawingSize,
  frameAt,
  positionedRun,
  restoreRun,
} from "./run.js";
import { pageParse, painter } from "./paint.js";
import { serialize, type Markup } from "../markup.js";
import type { Primitive } from "../blocks.js";
import type { SpaceOffset } from "../space-placement.js";
import { CARD_LAW, centred, follows, wobble, type Wobble } from "./spring.js";
import { pieces } from "./syntax.js";
import { faceProperties } from "../typefaces.js";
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

/** How far a workspace may be zoomed, either way. */
const MIN_SCALE = 0.08;
const MAX_SCALE = 4;
/** What one press of the zoom buttons is worth. */
const ZOOM_STEP = 1.3;

/**
 * How far outside the canvas a program still counts as about to be seen, in
 * screen pixels, when the next program to reduce is chosen: one just past the
 * edge is the one a pan brings in next, so it is reduced before the rest
 * (docs/journal/2026-09-06-a-workspace-you-can-work-in.md, "one reduction per
 * task, the ones in view first": the four in view and the two within this
 * margin were drawn first).
 */
const NEARBY = 200;

/** How long a notice stays before it leaves. */
const NOTICE_MS = 5200;

/** What the speed slider spans, as a multiple of the run's own pacing. */
const SPEEDS = [0.1, 4] as const;

/** One element's marks for one drawing: the attributes set, with the values they replaced, the classes added and the key handler. */
interface Mark {
  readonly node: Element;
  readonly attributes: readonly (readonly [string, string | null])[];
  readonly classes: readonly string[];
  readonly keydown: ((event: KeyboardEvent) => void) | null;
}

interface Card {
  fragments: Result<"reduce">["fragments"];
  readonly program: Program;
  /** The element the drawing is written into. */
  readonly node: HTMLElement;
  /** The sidebar entry. */
  readonly entry: HTMLElement;
  /** Where the card is drawn, which lags where it is. */
  readonly lag: Wobble;
  /** The transform the card's element was last given, so an unchanged one is not written again. */
  transform: string;
  /** The markup last painted into the card. */
  painted: Markup | null;
  /**
   * What the workspace set on the drawing's own elements for this drawing, so
   * the next one takes it back: a repaint keeps every element whose markup did
   * not change, and a mark left on one would be stale.
   */
  marks: Mark[];
  /** Which drawing is on screen, so an unchanged one is not rewritten. */
  shown: number;
  /** Entrance belongs to this program container, never to an animation frame. */
  appeared: boolean;
  /** The lane and index on screen, which is what a redraw is decided by. */
  drawn: string;
  /** Bumped whenever a node moves, so the drawing is remade. */
  moved: number;
  /** How long the current drawing has been up, in milliseconds. */
  held: number;
  /** A bound on active playback, or null for continuous Play. */
  stepping: StepMotion | null;
  /** Where this program's reader has put each node, by key. */
  readonly nudges: Map<string, Nudge>;
  readonly spaces: Map<string, SpaceOffset>;
  readonly cells: Map<string, SpaceOffset>;
  returning: { elapsed: number; readonly automatic: boolean; readonly nudges: ReadonlyMap<string, Nudge>; readonly cells: ReadonlyMap<string, SpaceOffset> } | null;
  placed: Run | null;
  /**
   * Whether the run this card is waiting for answers the reader's edit of its
   * source: it arrives stopped, at its final state, so the edit's result is
   * what the reader sees; Play replays it from the start.
   */
  edited: boolean;
}

export interface App {
  /** Suspend background work and gestures when another workspace is selected. */
  setActive(active: boolean): void;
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
  /**
   * The markup last painted into a program's card, written out, or null
   * before its first drawing: what its drawing's elements must parse from,
   * which a check compares the repainted card with.
   */
  painted(id: string): string | null;
}

export function start(root: HTMLElement, bench: Bench, settings?: GrapherSettings): App {
  const law = settings ?? DEFAULT_GRAPHER_SETTINGS;
  // Each card's drawing is repainted where it changed rather than rewritten.
  const paintDrawing = painter(pageParse(document));
  const workspace: Workspace = { programs: [], pan: { x: 0, y: 0 }, scale: 1, selected: null };
  const cards = new Map<string, Card>();
  let active = true;
  let activation = 0;
  const cancelInputs = new Set<() => void>();
  const spent = costs();
  /**
   * Each source field's painter, by the element holding the field. A field
   * built before the worker answers is coloured without the engine's reader
   * classes and heads, and nothing else repaints it until its program's first
   * run rebuilds the row, so `engineReady` paints every field on the page again
   * once they arrive.
   */
  const painters = new WeakMap<Element, () => void>();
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
    booting ??= awaited(spent.booted, () => bench.call("ready")).then(({ heads, tokens }) => {
      learnHeads(heads); learnTokens(tokens);
      for (const code of root.querySelectorAll(".ws-code")) painters.get(code)?.();
    }).catch((failure: unknown) => {
      booting = null;
      throw failure;
    });
    return booting;
  }
  let minted = 0;
  /**
   * Whether the reader has taken the camera.
   *
   * Until they have, the plane arranges itself around what arrives and frames
   * the selected program; after they have, nothing moves it under them again.
   * A completed press, drag or pan on the canvas takes it, as do the wheel, the
   * zoom buttons, laying the programs out or framing them all, moving a space
   * and following a program; a cancelled press does not.
   */
  let touched = false;

  // ------------------------------------------------------------------- shell

  const shell = element("div", { class: "ws" });
  const side = element("aside", { class: "ws-side", "aria-label": "Programs" });
  const list = element("ol", { class: "ws-list" });
  const canvas = element("main", { class: "ws-canvas", "aria-label": "Graph workspace" });
  const { grid, rule } = gridding();
  const world = element("div", { class: "ws-world" });
  const notices = element("div", { class: "ws-notices", "aria-live": "polite" });
  const empty = element("section", { class: "ws-empty" }, [
    element("h2", {}, ["Start with a program"]),
    element("p", {}, ["Write MeTTa, or choose an example to explore its evaluation."]),
  ]);
  const browse = element("button", { type: "button", class: "ws-primary" }, ["Browse examples"]);
  browse.addEventListener("click", () => openExamples(shell, chooseExample));
  empty.append(browse);

  /**
   * How wide the list may be dragged, and where it starts. Declared before the
   * list is built, because the grip states its range as it is made and a
   * constant is not there before its line runs.
   */
  const SIDE = { least: 190, most: 620, usual: 300 };

  side.append(sidebarHead(), list, element("footer", { class: "ws-hint" }, ["Drag a graph by its root. Drag a space by its label."]), grip());
  reorderable(list);
  canvas.append(grid, world, empty, notices, ...canvasTools());
  shell.append(side, canvas);
  const help = pressable("circle-question-mark", "Help", () => openGuide(root, help, {
    target: selector => (workspace.selected === null ? null : cards.get(workspace.selected)?.node.querySelector(selector)) ?? root.querySelector(selector),
    reveal: revealGuideTarget,
  }), "ws-help", 23);
  root.append(element("header", { class: "ws-topbar" }, [
    element("h1", { class: "ws-brand" }, ["MeTTaGrapher"]),
    help,
    element("a", { class: "ws-icon ws-github", href: "https://github.com/MesTTo/mettagrapher",
      target: "_blank", rel: "noopener noreferrer", "aria-label": "MeTTaGrapher on GitHub", title: "MeTTaGrapher on GitHub" }, [icon("github", 23)]),
  ]), shell);

  /**
   * The export panel, one for the page, opened beside whichever card's Share
   * button was pressed. Made once the notices exist, since reading the
   * reader's kept export choices can have something to say.
   */
  const sharing = exportPanel({
    settings: law,
    program: (id) => cards.get(id)?.program ?? null,
    run: (id) => {
      const card = cards.get(id);
      return card === undefined ? null : visibleRun(card);
    },
    plate: (id) => ({ idPrefix: `${id}-`, nudges: cards.get(id)?.nudges ?? new Map() }),
    share: (id) => root.querySelector<HTMLElement>(`.ws-share[data-share="${CSS.escape(id)}"]`),
    notice,
  });
  root.append(sharing.element);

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

  function chooseExample(example: Lesson): void {
    const id = add(example.title, example.source);
    select(id);
    visit(id);
  }

  function sidebarHead(): HTMLElement {
    const examples = element("button", { type: "button", class: "ws-examples", title: "Browse MeTTa examples" }, ["Examples"]);
    examples.addEventListener("click", () => openExamples(shell, chooseExample));
    const open = element("input", { type: "file", accept: ".metta,text/plain", class: "ws-open" });
    open.addEventListener("change", () => {
      void importFiles(open.files);
      open.value = "";
    });
    const label = pressable("file-plus", "Import a .metta file", () => open.click());
    return element("header", { class: "ws-head" }, [
      pressable("plus", "New program", () => {
        const id = add(`program ${workspace.programs.length + 1}`, "!(+ 1 2)");
        select(id);
      }),
      label,
      open,
      examples,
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
          pressable("layout-grid", "Lay the programs out in rows", () => { take(); organise(); frameAll(); }),
          pressable("maximize", "Frame everything", () => { take(); frameAll(); }),
        ),
        stack(
          pressable("plus", "Zoom in", () => zoomBy(ZOOM_STEP)),
          pressable("minus", "Zoom out", () => zoomBy(1 / ZOOM_STEP)),
        ),
      ]),
    ];
  }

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
    const bar = element("div", { class: "ws-grip", title: "Drag or use arrow keys to resize. Double-click to reset.",
      role: "separator", tabindex: "0", "aria-label": "Sidebar width", "aria-orientation": "vertical",
      "aria-valuemin": String(SIDE.least), "aria-valuemax": String(SIDE.most), "aria-valuenow": String(SIDE.usual) });
    let from: { x: number; width: number; pointer: number } | null = null;
    const widen = (width: number): void => {
      const room = Math.max(SIDE.least, Math.min(SIDE.most, window.innerWidth - 320));
      const value = Math.max(SIDE.least, Math.min(room, width));
      shell.style.setProperty("--side", `${value}px`);
      bar.setAttribute("aria-valuenow", String(Math.round(value)));
      bar.setAttribute("aria-valuemax", String(room));
    };
    bar.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || from !== null) return;
      from = { x: event.clientX, width: side.getBoundingClientRect().width, pointer: event.pointerId };
      bar.classList.add("ws-resizing");
      capture(event, bar);
      event.preventDefault();
    });
    bar.addEventListener("pointermove", (event) => {
      if (from === null || from.pointer !== event.pointerId) return;
      widen(from.width + (event.clientX - from.x));
    });
    const release = (): void => {
      const pointer = from?.pointer;
      from = null;
      bar.classList.remove("ws-resizing");
      if (pointer !== undefined && bar.hasPointerCapture(pointer)) bar.releasePointerCapture(pointer);
    };
    cancelInputs.add(release);
    bar.addEventListener("pointerup", release);
    bar.addEventListener("pointercancel", release);
    bar.addEventListener("lostpointercapture", release);
    window.addEventListener("blur", release);
    bar.addEventListener("keydown", event => {
      const width = side.getBoundingClientRect().width;
      if (event.key === "ArrowLeft") widen(width - 16);
      else if (event.key === "ArrowRight") widen(width + 16);
      else if (event.key === "Home") widen(SIDE.least);
      else if (event.key === "End") widen(SIDE.most);
      else if (event.key === "Enter") widen(SIDE.usual);
      else if (event.key === "Escape" && from !== null) { widen(from.width); release(); }
      else return;
      event.preventDefault();
    });
    bar.addEventListener("dblclick", () => widen(SIDE.usual));
    return bar;
  }

  // ----------------------------------------------------------------- sidebar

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
    cancelInputs.add(drop);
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
    numberEntries();
  }

  /** Renumber only when membership or ordering changes. Time: O(P) rows. */
  function numberEntries(): void {
    workspace.programs.forEach((one, index) => {
      find(one.id).entry.querySelector(".ws-index")!.textContent = String(index + 1);
    });
  }

  // ------------------------------------------------------------------- shell

  /** Put the list away, or bring it back. */
  function shelve(away: boolean): void {
    shell.classList.toggle("ws-shelved", away);
    side.inert = away;
    if (away) shell.querySelector<HTMLButtonElement>(".ws-unshelve")?.focus();
  }

  /**
   * How big the canvas is, remembered.
   *
   * Reading it is a forced layout, and the loop asks every frame to decide what
   * is on screen: sixty a second for a size that changes when the window does.
   * The resize observer is already told when that happens.
   */
  let room = canvas.getBoundingClientRect();
  /**
   * The plane can change size without anyone touching the plane: the window
   * is resized, or the list is put away. What was framed should still be
   * framed, and until the reader has moved the canvas themselves it re-frames.
   *
   * On the canvas rather than the window, so putting the list away is the same
   * event as making the window wider, and it arrives after the grid track has
   * settled rather than before.
   */
  const resize = new ResizeObserver(() => {
    if (!active) return;
    room = canvas.getBoundingClientRect();
    for (const title of root.querySelectorAll<HTMLTextAreaElement>("textarea.ws-name")) fitTitle(title);
    const framedNow = framesItself();
    if (framedNow !== null) look(framing(framedNow));
    else paintWorld();
  });
  resize.observe(canvas);

  /** Measure the canvas again, and go on measuring it: a workspace brought back. */
  function measure(): void {
    room = canvas.getBoundingClientRect();
    resize.observe(canvas);
  }

  /** Stop measuring the canvas: a workspace put away. */
  function stopMeasuring(): void {
    resize.disconnect();
  }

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
    const at = free(reservedBox(source, "graph") ?? boxOf(null));
    const one = newProgram(id, name, source, at);
    workspace.programs.push(one);
    empty.hidden = true;
    const node = element("div", { class: "ws-graph", "data-id": id });
    const transform = centred(at.x, at.y);
    node.style.transform = transform;
    world.append(node);
    const entry = element("li", { class: "ws-card", "data-id": id });
    // Once, here, rather than on every repaint: a repaint replaces the row's
    // children but not the row, so binding it there stacks a listener a repaint.
    // A press on the row, its name or its code, asks for the program, which the
    // camera frames whole; one on its buttons or its transport works the
    // program, and only brings the graph into view (`reveal`), so a reader
    // zoomed into a graph can play and step it where they are.
    entry.addEventListener("pointerdown", (event) => {
      const working = event.target instanceof Element && event.target.closest("button, .ws-transport") !== null;
      select(id);
      if (working) reveal(id);
      else visit(id);
    });
    entry.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || workspace.selected === id) return;
      select(id);
      visit(id);
      entry.querySelector<HTMLTextAreaElement>(".ws-name")?.focus();
    });
    list.append(entry);
    cards.set(id, {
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
      returning: null,
      placed: null,
      edited: false,
    });
    // The first program to arrive is the open one. A list whose rows all keep
    // their controls to themselves needs one row to be showing them, or the
    // workspace opens with nothing to press.
    if (workspace.selected === null) workspace.selected = id;
    ensureRun(id);
    // The plane keeps itself arranged until the reader takes it, and an
    // example's room is known before it runs, so the arrangement the opening
    // examples get here is the one they keep.
    if (active && !touched) organise();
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
    return drawingSize(run, one!.view, law);
  }

  /** Queue new or edited source; drain evaluates it when selected or visible. */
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
    if (draining || !active || pending.length === 0) return;
    draining = true;
    try {
      try {
        await engineReady();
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
      // One at a time until the workspace shows a run: booting more workers
      // beside the first recording made the first program slower, on cores
      // the page cannot claim, 7564 ms against 2593 to 3493 ms for one worker.
      // With the first alone, the pool's capacity after it leaves first
      // readiness where one worker has it and brings every opening program in
      // sooner, a median 11381 ms against 14985 ms [measured
      // 2026-09-30T11:48:47+10:00: docs/journal/2026-09-30-a-pool-of-workers.md].
      const capacity = workspace.programs.some((one) => one.run !== null) ? bench.capacity ?? 1 : 1;
      while (active && pending.length > 0 && recording < capacity) {
        const selected = pending.indexOf(workspace.selected ?? "");
        const seen = selected >= 0 ? selected : pending.findIndex((id) => cards.has(id) && find(id).program.visible && onScreenNow(find(id), room, NEARBY));
        if (seen < 0) break;
        const id = pending.splice(seen, 1)[0] as string;
        // Removed while it waited: nothing to run.
        if (!cards.has(id)) continue;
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
    try {
      const { layout, diagnostics, fragments, ms } = await bench.call("reduce", source, law);
      spent.reduced.count++; spent.reduced.ms += ms;
      if (cards.get(id) !== card || one.source !== source) return;
      one.diagnostics = diagnostics;
      card.fragments = fragments;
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
      paintFragments(card);
    } catch (error) {
      if (cards.get(id) !== card || one.source !== source) return;
      one.run = null;
      one.error = (error as Error).message;
      notice(`${one.name}: ${one.error}`, "error");
    }
    if (card.stepping !== null) {
      card.stepping = null;
      one.playing = false;
    }
    paintEntry(id);
    paintProgram(id);
    // A program only knows how much room it needs once it has run, and a shelf
    // is packed from those sizes. Until the reader has moved something, the
    // plane arranges itself around what has arrived; after that it never moves
    // under them again.
    if (active && !touched) {
      organise();
      resized(id);
    }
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
    return run === null ? null : withHome(card, laneScene(card, run));
  }

  /** The boxes and camera a card's lane draws at its cursor, through the run's camera. */
  function laneScene(card: Card, run: Run): { regions: readonly Region[]; camera: readonly [number, number, number] } {
    if (card.program.view === "blocks") return blockSceneOf(run, card.program.cursor, law, "run");
    const frame = frameAt(run, card.program.cursor, law, "run");
    return { regions: frame.regions ?? [], camera: [frame.viewport.scale, frame.viewport.panX, frame.viewport.panY] as const };
  }

  /** A lane's scene with `&self` in it, where the drawing has none. */
  function withHome(card: Card, scene: ReturnType<typeof laneScene>): ReturnType<typeof laneScene> {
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
    const run = visibleRun(card);
    if (root === null || run === null) return;
    // What the lane drew, and the same with a home it lacks, from one scene.
    const drawnScene = laneScene(card, run);
    const scene = withHome(card, drawnScene);
    const [scale, x, y] = scene.camera;
    const handles = svg("g", { transform: `translate(${x} ${y}) scale(${scale})`, class: "ws-space-handles" });
    const drawn = drawnScene.regions;
    for (const region of scene.regions) {
      if (!isStore(region.style) || (region.opacity ?? 1) === 0) continue;
      const label = region.label ?? region.key.slice(6);
      if (!drawn.some((one) => one.key === region.key)) handles.append(svg("rect", {
        x: String(region.x), y: String(region.y), width: String(region.width), height: String(region.height),
        rx: "12", fill: "none", stroke: "#566172", "stroke-dasharray": "6 5",
      }));
      const title = svg("title");
      title.textContent = `Move ${label} and its contents`;
      // The space's name, set as the drawing sets a name and measured in its cells.
      const text = svg("text", { x: "27", y: "17", fill: "#c7cdd6", "font-size": String(NODE_FONT),
        ...faceProperties(PLAIN_FACE) });
      text.textContent = label;
      const handle = svg("g", { class: "ws-space-handle", "data-space": region.key,
        role: "button", tabindex: "0", "aria-label": `Move ${label} ${region.style}`,
        transform: `translate(${region.x + 5} ${region.y + 3})` }, [
        title,
        svg("rect", { width: String(Math.max(90, textUnits(label) * CHAR_W + 38)), height: "26", rx: "5", fill: "#282f3a", stroke: "#566172" }),
        svg("path", { d: "M10 8h2m4 0h2M10 13h2m4 0h2M10 18h2m4 0h2", stroke: "#aab5c6", "stroke-width": "2" }), text,
      ]);
      handle.addEventListener("keydown", (event) => {
        const directions: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = directions[event.key];
        if (direction === undefined) return;
        event.preventDefault();
        const from = card.spaces.get(region.key) ?? { x: 0, y: 0 };
        take();
        moveSpace(card, region.key, { x: from.x + direction[0] * 10, y: from.y + direction[1] * 10 });
        card.node.querySelectorAll<SVGGElement>(".ws-space-handle").forEach((next) => {
          if (next.dataset["space"] === region.key) next.focus();
        });
      });
      handles.append(handle);
    }
    // A repaint keeps the drawing's svg, so the last drawing's handles give way.
    root.querySelector(":scope > .ws-space-handles")?.remove();
    root.append(handles);
  }

  function moveSpace(card: Card, key: string, at: SpaceOffset): void {
    const playing = card.program.playing;
    card.program.playing = false;
    card.spaces.set(key, at);
    card.placed = null;
    card.moved += 1;
    paintProgram(card.program.id);
    if (playing) paintEntry(card.program.id);
  }

  /** Bind movement to the topmost visible parent of each semantic cell.
   * Time and space: O(V), V primitives in the current drawing. Block metadata
   * comes from the rendered primitive list, after substitution filtering.
   */
  function graphRoots(card: Card, primitives: readonly Primitive[]): void {
    unmark(card);
    const root = card.node.querySelector("svg");
    const run = visibleRun(card);
    if (root === null || run === null || card.program.stale) return;
    type Anchor = { x: number; y: number; path: readonly number[]; label: string; node: SVGGraphicsElement };
    const anchors = new Map<string, Anchor>();
    const offer = (cell: string, at: Anchor): void => {
      mark(card, at.node, { "data-cell": cell, "data-path": JSON.stringify(at.path) }, ["ws-atom"], null);
      const previous = anchors.get(cell);
      if (previous === undefined || at.path.length < previous.path.length) anchors.set(cell, at);
    };
    if (card.program.view === "graph") {
      const step = drawingStep(run, card.program.cursor);
      const metadata = new Map([...(run.frames[Math.max(0, step - 1)]?.nodes ?? []), ...run.frames[step]!.nodes].map((node) => [node.key, node]));
      // Each node's element by the key its ink carries. The lane paints nodes
      // layer by layer, so a frame's order is not the document's once a layer
      // is raised, which paired nodes with their neighbours' elements.
      const drawn = new Map<string, SVGGraphicsElement[]>();
      for (const element of root.querySelectorAll<SVGGraphicsElement>(".mg-node")) {
        const ink = element.getAttribute("data-ink");
        if (ink === null) continue;
        const key = (JSON.parse(ink) as readonly [string, string])[1];
        drawn.set(key, [...drawn.get(key) ?? [], element]);
      }
      for (const node of nudged(frameAt(run, card.program.cursor, law, "run"), card.nudges).nodes) {
        const atom = metadata.get(node.key);
        const element = drawn.get(node.key)?.shift();
        if (atom === undefined || element === undefined || node.opacity < 0.1) continue;
        offer(cellOf(atom), { x: node.x, y: node.y, path: atom.at ?? [], label: atom.text, node: element });
      }
    } else {
      const elements = root.querySelectorAll<SVGGraphicsElement>(".blk-glyph, .blk-hole-text");
      let index = 0;
      for (const primitive of primitives) {
        if (primitive.kind !== "text") continue;
        const node = elements[index++]!;
        const path = primitive.at;
        if (path === null || primitive.opacity < 0.1) continue;
        offer(path[0]!, { x: primitive.x, y: primitive.y, path: path.slice(1).map(Number), label: primitive.text, node });
      }
    }
    for (const [cell, at] of anchors) {
      mark(card, at.node, { "data-cell": cell, "data-path": JSON.stringify(at.path),
        "data-x": String(at.x), "data-y": String(at.y), role: "button", tabindex: "0", "aria-label": `Move ${at.label} graph` },
      ["ws-graph-root"], (event) => {
        const direction = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
        if (direction === undefined || gesture !== null) return;
        event.preventDefault();
        card.program.playing = false;
        card.returning = null;
        const before = card.cells.get(cell) ?? { x: 0, y: 0 };
        card.cells.set(cell, { x: before.x + direction[0]!, y: before.y + direction[1]! });
        card.placed = null;
        card.moved += 1;
        paintProgram(card.program.id);
        paintEntry(card.program.id);
        for (const next of card.node.querySelectorAll<SVGGraphicsElement>(".ws-graph-root")) if (next.dataset["cell"] === cell) next.focus();
      });
    }
  }

  /** Set attributes, classes and a key handler on a drawn element for this drawing, remembering what they replaced. */
  function mark(card: Card, node: Element, attributes: Readonly<Record<string, string>>, classes: readonly string[],
    keydown: ((event: KeyboardEvent) => void) | null): void {
    card.marks.push({
      node,
      attributes: Object.keys(attributes).map((name) => [name, node.getAttribute(name)] as const),
      classes: classes.filter((name) => !node.classList.contains(name)),
      keydown,
    });
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.classList.add(...classes);
    if (keydown !== null) node.addEventListener("keydown", keydown as EventListener);
  }

  /** Take back every mark of the last drawing, latest first, so each element is as its markup drew it. */
  function unmark(card: Card): void {
    for (const { node, attributes, classes, keydown } of card.marks.reverse()) {
      for (const [name, value] of attributes) {
        if (value === null) node.removeAttribute(name);
        else node.setAttribute(name, value);
      }
      node.classList.remove(...classes);
      if (keydown !== null) node.removeEventListener("keydown", keydown as EventListener);
    }
    card.marks = [];
  }

  function paintFragments(card: Card): void {
    world.querySelectorAll<HTMLElement>(".ws-fragment").forEach((node) => {
      if (node.dataset["program"] === card.program.id) node.remove();
    });
    for (const { fragment, atom } of card.fragments) {
      const laid = prepareFrame(traceFrame([atom], { answer: false, active: false }));
      const node = element("div", { class: "ws-fragment", "data-program": card.program.id, "data-fragment": fragment.id,
        "aria-label": "Set aside, not running" });
      draw(node, graphFrameSvg(interpolate(laid, laid, 1), 360, 200, "none"));
      const rootIndex = laid.nodes.findIndex((one) => (one.at ?? []).length === 0);
      const handle = node.querySelectorAll<SVGGraphicsElement>(".mg-node")[rootIndex]!;
      handle.classList.add("ws-fragment-root");
      handle.setAttribute("aria-label", "Move set-aside graph");
      node.append(element("span", { class: "ws-fragment-label" }, ["Set aside · not running"]));
      node.style.transform = centred(fragment.x, fragment.y);
      world.append(node);
    }
  }

  // --------------------------------------------------------------- transfers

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

  /** A grip sits outside its graph; membership follows the graph's anchor. */
  function dropAt(point: Placement): ReturnType<typeof dropSpace> {
    const rect = canvas.getBoundingClientRect();
    return dropSpace(rect.left + workspace.pan.x + point.x * workspace.scale,
      rect.top + workspace.pan.y + point.y * workspace.scale);
  }

  /** Capture before reparenting, in coordinates shared by every program.
   * Time and space: O(n), n = nodes in the current frame.
   */
  function graphPositions(card: Card, cell: string): Map<string, Placement> {
    const positions = new Map<string, Placement>();
    // Read visible centres only on a drop. Text metrics differ between views;
    // transferring nominal baselines introduces a jump when switching views.
    // Time and space: O(n), n = rendered atoms in this program.
    for (const node of card.node.querySelectorAll<SVGGraphicsElement>(".ws-atom")) {
      if (node.dataset["cell"] !== cell) continue;
      const box = node.getBoundingClientRect();
      positions.set((JSON.parse(node.dataset["path"]!) as number[]).join(","),
        worldPoint(box.x + box.width / 2, box.y + box.height / 2));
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
    const drawn = graphPositions(card, inserted.cell);
    if (card.program.view === "graph") {
      const positions = new Map(frameAt(run, 0, law, "run").nodes.map((node) => [node.key, node]));
      const nodes = run.frames[0]!.nodes.filter((node) => cellOf(node) === inserted.cell)
        .map((node) => ({ ...node, ...positions.get(node.key)! }));
      const anchor = nodes.find((node) => (node.at ?? []).join(",") === wanted) ??
        nodes.find((node) => path.at(-1) === 0 && (node.at ?? []).join(",") === [...inserted.prefix, ...path.slice(0, -1)].join(",")) ??
        nodes.find((node) => (node.at ?? []).join(",") === inserted.prefix.join(",")) ?? nodes[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn nodes");
      const anchorAt = into(drawn.get((anchor.at ?? []).join(","))!);
      for (const node of nodes) {
        const relative = (node.at ?? []).slice(inserted.prefix.length);
        const belongs = inserted.prefix.every((part, i) => node.at?.[i] === part);
        const origin = belongs ? origins.get(relative.join(",")) : undefined;
        const before = origin === undefined ? null : into(origin);
        const current = drawn.get((node.at ?? []).join(","));
        const position = current === undefined ? node : into(current);
        card.nudges.set(node.key, { dx: before === null ? from.x - anchorAt.x : before.x - position.x,
          dy: before === null ? from.y - anchorAt.y : before.y - position.y });
      }
    } else {
      const glyphs = blocksOf(run, law).primitives[0]!.filter((one) => one.kind === "text" && one.at?.[0] === inserted.cell);
      const atPath = (parts: string) => glyphs.find((one) => one.at!.slice(1).join(",") === parts);
      const anchor = atPath(wanted) ?? atPath([wanted, "0"].filter(Boolean).join(",")) ?? glyphs[0];
      if (anchor === undefined) throw new RangeError("inserted graph has no drawn blocks");
      const anchorAt = into(drawn.get(anchor.at!.slice(1).join(","))!);
      card.cells.set(inserted.cell, { x: from.x - anchorAt.x, y: from.y - anchorAt.y });
      card.placed = null;
    }
    card.returning = { elapsed: 0, automatic: true, nudges: new Map(card.nudges), cells: new Map(card.cells) };
    card.moved += 1;
    paintProgram(card.program.id);
    wake();
  }

  /** Prepare every changed program before publishing either side of a move. */
  async function transferGraph(id: string, cell: string | Aside, target: ReturnType<typeof dropSpace>, at: Placement, rollback: ReadonlyMap<string, Nudge> = new Map(), path: readonly number[] = [], restore?: () => void): Promise<void> {
    const revision = activation;
    const card = find(id);
    const original = card.program.source;
    const destination = target === null ? null : find(target.id);
    const targetSource = destination?.program.source;
    if (destination !== null) { destination.program.playing = false; destination.returning = null; }
    const step = card.program.run === null ? 0 : drawingStep(card.program.run, card.program.cursor);
    const origins = typeof cell === "string" ? graphPositions(card, cell) : new Map<string, Placement>();
    const rollbacks: (() => void)[] = [];
    try {
      await engineReady();
      if (cards.get(id) !== card) return;
      if (revision !== activation) throw new Error("workspace changed during the drop; try again");
      if (destination !== null && cards.get(destination.program.id) !== destination) throw new Error("destination was removed during the drop");
      if (card.program.source !== original || destination?.program.source !== targetSource) throw new Error("source changed during the drop; try again");
      const snapshot = { source: original, run: card.program.run === null ? null : { semantic: card.program.run.semantic } };
      const taken = typeof cell === "string" ? await bench.call("take", snapshot, step, cell) :
        { fragment: cell, source: changeAside(original, cell.id, ""), at: original.indexOf(asideComment(cell)) };
      const changed = new Map<Card, string>();
      let inserted: Inserted | null = null;
      if (target === null) {
        const fragment: Aside = { ...taken.fragment, id: typeof cell === "string" ? crypto.randomUUID() : cell.id, ...at };
        const offset = Math.max(0, taken.at);
        changed.set(card, taken.source.slice(0, offset) + asideComment(fragment) + "\n" + taken.source.slice(offset));
      } else if (destination === card) {
        inserted = await bench.call("put", taken.source, taken.fragment, target.space, Math.max(0, taken.at));
        changed.set(card, inserted.source);
      } else {
        changed.set(card, taken.source);
        // Run after the destination's existing setup, including its equations.
        inserted = await bench.call("put", targetSource!, taken.fragment, target.space);
        changed.set(destination!, inserted.source);
      }
      const prepared = await Promise.all([...changed].map(async ([owner, source]) => {
        const result = await bench.call("reduce", source, law);
        return { owner, source, run: restoreRun(result.layout), diagnostics: result.diagnostics, fragments: result.fragments };
      }));
      if (revision !== activation || cards.get(id) !== card || card.program.source !== original ||
          (destination !== null && (cards.get(destination.program.id) !== destination || destination.program.source !== targetSource))) {
        throw new Error("workspace or source changed during the drop; try again");
      }
      for (const { owner } of prepared) {
        const program = { ...owner.program };
        const nudges = new Map(owner.nudges), cells = new Map(owner.cells);
        const returning = owner.returning;
        const fragments = owner.fragments;
        rollbacks.push(() => {
          Object.assign(owner.program, program);
          owner.nudges.clear();
          for (const [key, value] of nudges) owner.nudges.set(key, value);
          owner.cells.clear();
          for (const [key, value] of cells) owner.cells.set(key, value);
          owner.returning = returning;
          owner.fragments = fragments;
          owner.placed = null;
          owner.drawn = "";
        });
      }
      for (const { owner, source, run, diagnostics, fragments } of prepared) {
        owner.program.source = source;
        owner.program.run = run;
        owner.program.cursor = 0;
        owner.program.playing = false;
        owner.program.error = null;
        owner.program.diagnostics = diagnostics;
        owner.program.stale = false;
        owner.fragments = fragments;
        owner.nudges.clear();
        owner.cells.clear();
        owner.returning = null;
        owner.placed = null;
        owner.drawn = "";
        paintFragments(owner);
        paintEntry(owner.program.id);
        paintProgram(owner.program.id);
      }
      if (inserted !== null) settleDrop(destination!, inserted, at, path, origins);
    } catch (error) {
      if (revision !== activation) notice("Move cancelled after switching workspaces.", "word");
      else notice(`Could not move graph: ${(error as Error).message}`, "error");
      for (const rollback of rollbacks) rollback();
      if (cards.get(id) !== card) return;
      // An edit or removal while the engine was awaited owns the newer state.
      if (card.program.source !== original) return;
      restore?.();
      card.nudges.clear();
      for (const [key, offset] of rollback) card.nudges.set(key, offset);
      card.drawn = "";
      paintProgram(id);
      paintFragments(card);
      if (destination !== null && destination !== card && cards.get(destination.program.id) === destination) {
        paintEntry(destination.program.id);
        paintProgram(destination.program.id);
        paintFragments(destination);
      }
      paintEntry(id);
    }
  }

  // ----------------------------------------------------------------- drawing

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
            one.error === null ? "Evaluating…" : one.error,
          ]),
        );
        card.shown = -2;
      }
      return;
    }
    const wanted = `${one.view}:${one.cursor}:${card.moved}`;
    if (card.drawn === wanted) {
      spent.reused.count += 1;
      revealProgram(card);
      return;
    }
    let primitives: readonly Primitive[] = [];
    const markup = charge(spent.built, () =>
      one.view === "blocks"
        ? blockMarkupAt(run, one.cursor, law, "none", (drawn) => { primitives = drawn; }, "run", `${id}-`)
        : drawingMarkupOf(run, one.cursor, law, `${id}-`, law.activationGlow, "none", card.nudges, "run"),
    );
    charge(spent.painted, () => paintDrawing(card.node, markup));
    card.painted = markup;
    spaceHandles(card);
    graphRoots(card, primitives);
    card.drawn = wanted;
    card.shown = one.cursor;
    revealProgram(card);
  }

  function revealProgram(card: Card): void {
    if (card.appeared || !active || !onScreenNow(card, room)) return;
    card.appeared = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The implicit endpoint is the current style, including focus dimming.
    // The container survives frame replacement; no timer or render loop is added.
    card.node.animate([{ opacity: 0 }, {}], { duration: law.morphMs, easing: "ease-out", id: "graph-entrance" });
  }

  /**
   * Whether a program is where the reader can see it.
   *
   * A plane holding a dozen playing programs spends most of its frame budget
   * drawing ones that are off screen, and a drawing is a whole SVG parsed into
   * the page. The clock keeps running either way -- the cursor advances in the
   * loop's `turn`, so a program comes back showing the frame it would have reached
   * -- and only the drawing is skipped, which is what viewport culling is
   * everywhere it is done [reported 2026-09-06, "if it is out of view, stop
   * animating, but keep the time running"].
   *
   * The canvas's size is REMEMBERED rather than measured: reading it is a
   * forced layout, and asking for it per program per frame cost more than the
   * drawings it saved -- twelve programs went from 3.87 ms a turn to 11.02.
   * The resize observer is already told when it changes.
   *
   * Drawing asks with no margin. A margin used to draw a program about to be
   * scrolled into view so it did not arrive a frame late; `paintWorld` now
   * draws every program the camera has just brought into view in the same
   * pass that moved it, and a program's entrance fade runs the first time it
   * is in view, which a margin would spend where nobody can see it. Choosing
   * what to reduce next still asks with `NEARBY`.
   */
  function onScreenNow(card: Card, room: DOMRect, margin = 0): boolean {
    if (room.width <= 0 || room.height <= 0) return true;
    const box = boxOf(card.program);
    const scale = workspace.scale;
    const left = workspace.pan.x + (card.lag.x.value - box.width / 2) * scale;
    const top = workspace.pan.y + (card.lag.y.value - box.height / 2) * scale;
    return (
      left < room.width + margin &&
      left + box.width * scale > -margin &&
      top < room.height + margin &&
      top + box.height * scale > -margin
    );
  }

  function place(card: Card, seconds: number): boolean {
    if (gesture !== null && "id" in gesture && gesture.id === card.program.id) return false;
    const one = card.program;
    const target = one.at;
    const moving = follows(card.lag, target.x, target.y, seconds, CARD_LAW);
    card.node.classList.toggle("ws-moving", moving);
    drawCardAt(card, card.lag.x.value, card.lag.y.value);
    return moving;
  }

  /**
   * Put a card's element where it is drawn, writing only a change: the loop
   * places every card every frame, 178 ms over 120 frames of one program
   * playing, most cards not moving [measured 2026-09-30T12:04:51+10:00:
   * docs/journal/2026-09-30-each-frame-drawn-once.md].
   */
  function drawCardAt(card: Card, x: number, y: number): void {
    const transform = centred(x, y);
    if (card.transform === transform) return;
    card.transform = transform;
    card.node.style.transform = transform;
  }

  function paintWorld(): void {
    world.style.transform =
      `translate(${workspace.pan.x}px, ${workspace.pan.y}px) scale(${workspace.scale})`;
    // The grid moves WITH the canvas, so the squares are the plane rather than
    // a backdrop the drawings slide over.
    rule(workspace.scale, workspace.pan);
    for (const card of cards.values()) if (card.program.visible && onScreenNow(card, room)) paintProgram(card.program.id);
    void drain();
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
      if (gesture !== null && "id" in gesture && gesture.id === id) {
        release(new PointerEvent("pointercancel", { pointerId: gesture.pointer }));
      }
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
        if (wanted) {
          take();
          centre(id);
        }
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

  // ------------------------------------------------------------------ source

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
   * The colours and faces are `ROLE_STYLES`, so a name is the same colour and
   * face in the text as in the drawing, and `roleOf` reads the engine's own
   * head surface: `if` is the yellow bold it is drawn in because the engine
   * says it is a control form. Every face advances the same, so a piece set in
   * its own face stays over the characters of the field in front of it; only
   * the spelling is the source's, never a glyph, for the same reason.
   */
  function sourceField(id: string, one: Program): HTMLElement {
    const mirror = element("pre", { class: "ws-ink", "aria-hidden": "true" });
    const field = element("textarea", { class: "ws-source", spellcheck: "false", "aria-label": "MeTTa source", autocapitalize: "off", autocomplete: "off" });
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
          setFace(part, faceOf(piece.ink));
          return part;
        }),
        // A trailing newline is not a line to the browser unless something
        // follows it, and the mirror would then be one line shorter than the
        // field it is standing behind.
        document.createTextNode("\n"),
      );
    };
    paint();
    // Typing into a program stops it: a drawing that keeps moving under an
    // edit shows a run the source no longer says.
    field.addEventListener("input", () => {
      paint();
      halt(id);
    });
    field.addEventListener("scroll", () => {
      mirror.scrollTop = field.scrollTop;
      mirror.scrollLeft = field.scrollLeft;
    });
    /**
     * The field's text becomes the program's source at once, so nothing typed
     * is lost to whatever comes next, a workspace switch included. The author's
     * formatter then lays that source out in the worker, where the engine
     * checks the layout reads as the same program (`formatSource`), and the
     * program runs once, on the laid-out text. A source typed or committed
     * while the worker answered stands as it is. In the field showing it, the
     * caret stays on the same character of code, counted without whitespace.
     */
    const settle = async (): Promise<void> => {
      const typed = field.value;
      if (typed !== one.source) {
        one.source = typed;
        one.stale = true;
        find(id).edited = true;
        halt(id);
      }
      let formatted = typed;
      try { formatted = await bench.call("format", typed); }
      catch (error) { notice(`The formatter could not run: ${(error as Error).message}`, "error"); }
      if (cards.get(id)?.program !== one || one.source !== typed) return;
      if (formatted !== typed) {
        one.source = formatted;
        one.stale = true;
        find(id).edited = true;
        // The field showing this program now, which a repaint may have made anew.
        const shown = cards.get(id)?.entry.querySelector<HTMLTextAreaElement>(".ws-source") ?? null;
        if (shown !== null && shown.value === typed) {
          const focused = document.activeElement === shown;
          const before = typed.slice(0, shown.selectionStart).replace(/\s/g, "").length;
          shown.value = formatted;
          // One pass: the caret goes just past the same count of non-space characters.
          let caret = 0;
          for (let seen = 0; caret < formatted.length && seen < before; caret += 1) if (!/\s/.test(formatted[caret]!)) seen += 1;
          if (focused) shown.setSelectionRange(caret, caret);
          painters.get(shown.parentElement as HTMLElement)?.();
        }
      }
      if (one.stale) ensureRun(id);
    };
    // Shift+Alt+F formats, the binding VS Code gives Format Document, and
    // settles, since a value set by script raises no change event on leaving.
    field.addEventListener("keydown", (event) => {
      if (!(event.shiftKey && event.altKey && event.code === "KeyF")) return;
      event.preventDefault();
      void settle();
    });
    // Leaving an edited field makes it the source, formats it, then runs it.
    field.addEventListener("change", () => { void settle(); });
    const code = element("div", { class: "ws-code" }, [mirror, field]);
    painters.set(code, paint);
    return code;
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

  // ----------------------------------------------------------------- sidebar

  /** The first line of a program that says something, for the closed rows. */
  function firstLine(source: string): string {
    for (const line of source.split("\n")) {
      const said = line.trim();
      if (said !== "") return said;
    }
    return "empty";
  }

  // --------------------------------------------------------------- transport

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
        if (gesture !== null && "id" in gesture && gesture.id === id) return;
        one.view = lane;
        paintEntry(id);
        paintProgram(id);
        // The other lane is another size, and a plane still arranging itself
        // makes room for it rather than letting it grow over its neighbours.
        if (active && !touched) {
          organise();
          resized(id);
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
        if (gesture !== null && "id" in gesture && gesture.id === id) return;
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
        paintEntry(id);
        paintProgram(id);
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
      if (gesture !== null && "id" in gesture && gesture.id === id) return;
      if (one.run === null) return;
      one.playing = false;
      card.stepping = null;
      card.held = 0;
      one.cursor =
        one.grain === "frame"
          ? Number(scrub.value)
          : stepDrawing(one.run, Number(scrub.value));
      paintProgram(id);
      paintWhere(id);
    });

    const where = element("span", { class: "ws-where" }, [reads(one)]);

    // The browser opens and closes the panel for this button, and never takes
    // the button's own press for a press elsewhere; the press tells the panel
    // which card it is opening for first.
    const opened = sharing.openFor() === id;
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
    const job = sharing.job(id);
    if (job !== null) {
      share.classList.add("ws-exporting");
      share.style.setProperty("--done", String(job.total === 0 ? 0 : job.done / job.total));
    }
    share.addEventListener("click", () => sharing.pressed(id));
    const discard = pressable("trash", "Remove program", () => remove(id));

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
    const card = find(id);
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

  // ----------------------------------------------------------------- sidebar

  function select(id: string): void {
    if (workspace.selected === id) return;
    const previous = workspace.selected;
    workspace.selected = id;
    // The panel belongs beside the open card's Share button, which another card's selection closes.
    if (sharing.openFor() !== null && sharing.openFor() !== id) sharing.close();
    // Selection changes two rows, independent of the number of closed programs.
    if (previous !== null) paintEntry(previous);
    paintEntry(id);
    const card = cards.get(id);
    void drain();
    // The sidebar comes to what was touched, rather than the reader looking for
    // it: on a canvas of twenty programs the entry is usually off screen.
    card?.entry.scrollIntoView({ behavior: "smooth", block: "nearest" });
    // A plane framing the selected program by itself goes to the new one.
    if (!touched && active && gesture === null) ease(() => framed(id));
  }

  // --------------------------------------------------------------- transport

  function step(id: string, by: -1 | 1): void {
    if (gesture !== null && "id" in gesture && gesture.id === id) return;
    const card = find(id);
    const one = card.program;
    if (one.run === null) return;
    card.returning = null;
    const next = beginStep(one, by, card.stepping, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    one.cursor = next.cursor;
    card.stepping = next.motion;
    card.held = 0;
    one.playing = next.motion !== null;
    if (one.playing) wake();
    paintEntry(id);
    paintProgram(id);
  }

  function toggle(id: string): void {
    if (gesture !== null && "id" in gesture && gesture.id === id) return;
    const card = find(id);
    const one = card.program;
    if (one.run === null) {
      ensureRun(id);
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
    if (one.playing) wake();
    paintEntry(id);
    paintProgram(id);
  }

  /**
   * Stop a program where it is, as Pause does, without rebuilding the row the
   * reader is typing in: a step in flight finishes at its destination, and the
   * play button says Play again through `paintWhere`.
   */
  function halt(id: string): void {
    const card = cards.get(id);
    if (card === undefined) return;
    const one = card.program;
    if (!one.playing && card.stepping === null) return;
    if (card.stepping !== null) one.cursor = card.stepping.to;
    one.playing = false;
    card.stepping = null;
    card.held = 0;
    paintProgram(id);
    paintWhere(id);
  }

  /** Take a program off the plane and out of the sidebar. */
  function remove(id: string): void {
    const card = cards.get(id);
    if (card === undefined) return;
    if (sharing.openFor() === id) sharing.close();
    card.node.remove();
    card.entry.remove();
    for (const fragment of world.querySelectorAll<HTMLElement>(".ws-fragment")) {
      if (fragment.dataset["program"] === id) fragment.remove();
    }
    forget(id);
    cards.delete(id);
    workspace.programs = workspace.programs.filter((one) => one.id !== id);
    numberEntries();
    empty.hidden = workspace.programs.length !== 0;
    if (workspace.selected === id) workspace.selected = null;
    // The plane closes over the gap rather than leaving a hole where it was.
    separate(null);
    wake();
  }

  // ---------------------------------------------------------------- editing

  let editor: HTMLElement | null = null;
  let finishEditor: (() => void) | null = null;

  function closeEditor(): void {
    const open = editor;
    // Cleared FIRST: removing the input blurs it, and the blur handler comes
    // back here. Without this the second pass would try to remove a node that
    // is no longer anyone's child, and the commit it interrupted never runs.
    editor = null;
    finishEditor = null;
    open?.remove();
  }

  /**
   * What the drawing will call this text, asked of the ENGINE that will parse it.
   *
   * Not a pattern kept here, and not `roleOf` over the text: parsing the token
   * is the same question the commit is about to ask, and `atomRole` is the same
   * answer the drawing uses, so what is being typed looks like what it will
   * become.
   *
   * A name this program writes equations for is a function, which `graph.ts`
   * decides the same way for the same reason.
   */
  function typedRole(
    atom: Atom | null,
    functions: ReadonlySet<string>,
  ): NodeRole | null {
    if (atom === null) return null;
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
   * keystroke, a `+` typed over a number turns from a pill into an operator while
   * the reader watches, which is what a role IS.
   */
  function openEditor(id: string, view: Drawn, node: TraceNode): void {
    closeEditor();
    const at = drawnAt(node, view);
    const where = at === null ? null : onScreen(view, at);
    if (where === null) return;
    const functions = functionNames(view.run.semantic);
    let parsed: Atom | null = null;
    let role: NodeRole = (node.role as NodeRole | undefined) ?? "symbol";
    // Client coordinates into the canvas's own: the editor is a child of the
    // canvas, which begins after the program list, so a page position put it a
    // sidebar's width to the right of the node it belongs to.
    const room = canvas.getBoundingClientRect();
    const scale = where.scale * (node.scale ?? 1);
    const outline = svg("polygon", { "stroke-width": "1.6" });
    const sheet = svg("svg", { class: "ws-node-shape", preserveAspectRatio: "none" }, [outline]);
    // The atom's own text, which is what an edit writes back: the drawn label
    // may be shortened or in a notation the program does not spell, `λ` for
    // `|->`, and writing that back would change the program. A node with no
    // text of its own, a list, starts from what it draws.
    const own = node.name !== undefined && node.name !== "" ? node.name : node.text;
    const input = element("input", {
      class: "ws-node-input",
      value: own,
      spellcheck: "false",
    });
    const box = element("div", { class: "ws-node-editor" }, [sheet, input]);
    box.style.left = `${where.x - room.left}px`;
    box.style.top = `${where.y - room.top}px`;

    /** Draw the editor as the node its text would be drawn as, right now. */
    const dress = (): void => {
      const said = input.value;
      role = typedRole(parsed, functions) ?? role;
      const style = ROLE_STYLES[role];
      // `layout.nodeWidth` measures the SHORTENED label, because a drawn node
      // is not allowed to grow without bound. An editor is: it is holding the
      // whole text, and it has to be wide enough to show what is being typed.
      const width = Math.max(MIN_W, textUnits(said) * CHAR_W + PAD_X);
      box.style.width = `${width * scale}px`;
      box.style.height = `${NODE_H * scale}px`;
      sheet.setAttribute("viewBox", `${-width / 2} ${-NODE_H / 2} ${width} ${NODE_H}`);
      const points = sampleShape(role, width, SHAPE_POINTS);
      outline.setAttribute("points", pointsAttr(points));
      // Typed where its node draws its label: the middle of the room its
      // outline leaves it.
      input.style.transform = `translateX(${labelX(points) * scale}px)`;
      outline.setAttribute("fill", style.fill);
      outline.setAttribute("stroke", style.border);
      outline.setAttribute("stroke-opacity", String(style.borderOpacity));
      input.style.color = style.text;
      input.style.fontSize = `${NODE_FONT * scale}px`;
      setFace(input, style.face);
    };
    dress();
    canvas.append(box);
    editor = box;
    const finish = (): void => {
      if (editor !== box) return;
      const said = input.value;
      closeEditor();
      if (said !== own) void commit(id, node, said);
    };
    finishEditor = finish;
    input.focus();
    input.select();
    // As it is typed, not after it is committed.
    const read = (): void => {
      const said = input.value;
      parsed = null;
      dress();
      void bench.call("forms", said).then((forms) => {
        if (editor !== box || input.value !== said) return;
        parsed = forms.length === 1 ? forms[0]!.atom : null;
        dress();
      }, () => { /* A half-written token retains its previous colour until committed. */ });
    };
    input.addEventListener("input", read);
    // And once the engine is at hand, which it already is by the time anyone
    // has a drawing to point at.
    read();
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" && event.key !== "Enter") return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === "Escape") closeEditor();
      else finish();
    });
    input.addEventListener("blur", finish);
  }

  // Canvas gestures prevent the browser's default focus change. Dismiss before
  // that handler runs, so an outside click works even when it starts a pan.
  root.addEventListener("pointerdown", event => {
    if (editor !== null && !editor.contains(event.target as Node)) finishEditor?.();
  }, { capture: true });

  /**
   * What a changed node does to the run.
   *
   * At the opening state the frontier IS the program, so the edit rewrites the
   * source and it runs again from the start. At any later settled state the
   * reduction had already reached something, and everything up to there
   * happened: those states are kept and the edited one is reduced onward, which
   * is what "carry on from here" means.
   */
  async function commit(id: string, node: TraceNode, said: string): Promise<void> {
    const card = find(id);
    const one = card.program;
    closeEditor();
    if (one.run === null) return;
    // An edit stops the program, whatever answers it.
    halt(id);
    const original = one.source, before = one.run, revision = activation;
    const step = drawingStep(one.run, one.cursor);
    try {
      const change = await bench.call("edit", { source: original, run: { semantic: before.semantic } }, step, node, said);
      const { layout, diagnostics, fragments } = await bench.call("reduce", change.source, law);
      if (cards.get(id) !== card || one.source !== original || one.run !== before || activation !== revision) return;
      if (change.whole) {
        one.source = change.source;
        one.run = restoreRun(layout);
        // A new program: it opens on its result, which Play replays from the start.
        one.cursor = one.run.count - 1;
      } else {
        const kept = one.run.semantic.slice(0, change.keep);
        const combined = await bench.call("layout", [...kept, ...layout.semantic], law);
        if (cards.get(id) !== card || one.source !== original || one.run !== before || activation !== revision) return;
        one.run = restoreRun(combined);
        one.cursor = stepDrawing(one.run, change.keep);
      }
      one.error = null;
      one.diagnostics = diagnostics;
      card.fragments = fragments;
      paintFragments(card);
      card.shown = -1;
      card.drawn = "";
    } catch (error) {
      if (cards.get(id) !== card || one.source !== original || one.run !== before || activation !== revision) return;
      one.error = (error as Error).message;
      notice(`${one.name}: ${one.error}`, "error");
    }
    paintEntry(id);
    paintProgram(id);
  }

  // ------------------------------------------------------------------ camera

  /**
   * Zoom about a point, which stays under it.
   *
   * The one piece of arithmetic the wheel and the buttons share: whatever is
   * under the given point before the zoom is under it after, which is what
   * makes zooming feel like moving toward something rather than resizing
   * everything about the middle.
   */
  function zoomTo(wanted: number, at: { x: number; y: number }): void {
    if (gesture !== null) return;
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
    take();
    const rect = canvas.getBoundingClientRect();
    zoomTo(workspace.scale * factor, { x: rect.width / 2, y: rect.height / 2 });
  }

  function centre(id: string): void {
    if (gesture !== null) return;
    const one = find(id).program;
    const rect = canvas.getBoundingClientRect();
    workspace.pan = {
      x: rect.width / 2 - one.at.x * workspace.scale,
      y: rect.height / 2 - one.at.y * workspace.scale,
    };
    paintWorld();
  }

  /** Every program in view at once, where each is going: the explicit overview. */
  function frameAll(): void {
    if (!active || gesture !== null) return;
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

  // ------------------------------------------------------------------ camera
  //
  // Who moves the camera, in one place. Until the reader takes it (`touched`),
  // the plane frames the selected program where its card is DRAWN, every
  // frame, so a card sliding to a new place carries the camera with it and
  // never moves on screen: framing where a card was going instead made it jump
  // away by the whole of a rearrangement and spring back, 2,590 px when the
  // let* example learnt its size on a 2560 by 1440 page. Scroll anchoring keeps
  // the node a reader is looking at still in the same way
  // [source: https://drafts.csswg.org/css-scroll-anchoring/, "scroll
  // anchoring aims to minimize the visible shift"]. Anything that changes what
  // is framed eases into it rather than cutting (`ease`), and the guide's
  // motion holds its view until the guide lets it go. A motion waits while a
  // gesture is held, so a cancelled press finds it where it was. A reader who
  // asks for a program from the side panel gets it framed whole whoever has
  // the camera (`visit`), and keeps the camera if they had it.

  /**
   * A move of the camera made for the reader, eased from `from` to a view asked
   * for again each frame, which is nothing once what it was going to is gone:
   * a motion onto a program the reader then removed ends there.
   */
  interface Motion { readonly from: View; readonly to: () => View | null; elapsed: number; readonly holds: boolean }

  let motion: Motion | null = null;

  /** The card the plane frames by itself right now, or nothing when something else has the camera. */
  function framesItself(): Card | null {
    if (!active || touched || motion !== null || gesture !== null || workspace.selected === null) return null;
    return cards.get(workspace.selected) ?? null;
  }

  /** The reader has the camera now: nothing moves it but them. */
  function take(): void {
    touched = true;
    motion = null;
  }

  function current(): View {
    return { x: workspace.pan.x, y: workspace.pan.y, scale: workspace.scale };
  }

  /** Put the camera at a view, drawing the plane only when it moved. */
  function look(view: View): void {
    if (view.x === workspace.pan.x && view.y === workspace.pan.y && view.scale === workspace.scale) return;
    workspace.pan = { x: view.x, y: view.y };
    workspace.scale = view.scale;
    paintWorld();
  }

  /** The zoom at which a box, with the gap round it, fills the canvas. */
  function fitting(box: { readonly width: number; readonly height: number }): number {
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE,
      Math.min(room.width / (box.width + GAP * 2), room.height / (box.height + GAP * 2))));
  }

  /** The view that frames a program where its card is drawn now: the plane's own camera. */
  function framing(card: Card): View {
    const scale = fitting(boxOf(card.program));
    return { scale, x: room.width / 2 - card.lag.x.value * scale, y: room.height / 2 - card.lag.y.value * scale };
  }

  /** The framing of a program by its id, asked each frame of a motion, and nothing once it is gone. */
  function framed(id: string): View | null {
    const card = cards.get(id);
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
    const box = boxOf(card.program);
    if (fitting(box) < from.scale) return framing(card);
    const shift = (pan: number, centre: number, size: number, extent: number): number => {
      const low = pan + (centre - size / 2) * from.scale - GAP * from.scale;
      const high = pan + (centre + size / 2) * from.scale + GAP * from.scale;
      return low < 0 ? pan - low : high > extent ? pan - (high - extent) : pan;
    };
    return { scale: from.scale,
      x: shift(from.x, card.lag.x.value, box.width, room.width),
      y: shift(from.y, card.lag.y.value, box.height, room.height) };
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
    wake();
    return made;
  }

  /** The guide or a gesture let go of the camera: a plane framing itself eases back to its program. */
  function letGo(): void {
    motion = null;
    const card = framesItself();
    if (card !== null) ease(() => framed(card.program.id));
    else wake();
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
    if (motion !== null && gesture === null) {
      motion.elapsed += elapsed;
      const eased = moveShare(motion.elapsed, law.morphMs);
      const to = motion.to();
      if (to === null) motion = null;
      else {
        // Rebuilt each frame, since `to` follows a card that may still be moving.
        look(zoomPath(motion.from, to, room)(eased));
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
    const card = cards.get(id);
    if (card === undefined || !active || gesture !== null) return;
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
    const card = cards.get(id);
    if (card === undefined || !touched || !active || gesture !== null) return;
    const from = current();
    const to = nearest(card, from);
    if (to.x === from.x && to.y === from.y && to.scale === from.scale) return;
    ease(() => {
      const now = cards.get(id);
      return now === undefined ? null : nearest(now, from);
    });
  }

  /** Reveal the guide's live target in the canvas area clear of its dialog. */
  function revealGuideTarget(target: Element, avoid: DOMRect): () => void {
    if (!world.contains(target)) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return () => {};
    }
    const canvasBox = canvas.getBoundingClientRect(), box = target.getBoundingClientRect();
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
    const to = { scale: workspace.scale * factor,
      x: (free[0]! + free[2]!) / 2 - canvasBox.left - (x - workspace.pan.x) * factor,
      y: (free[1]! + free[3]!) / 2 - canvasBox.top - (y - workspace.pan.y) * factor };
    const held = ease(() => to, true);
    return () => { if (motion === held) letGo(); };
  }

  // A press, wheel or key anywhere but the guide lets go of the camera the
  // guide is holding.
  const stopGuideCamera = (event: Event): void => {
    if (motion?.holds && !(event.target as Element).closest(".ws-guide")) letGo();
  };
  root.addEventListener("pointerdown", stopGuideCamera, { capture: true });
  root.addEventListener("wheel", stopGuideCamera, { capture: true, passive: true });
  root.addEventListener("keydown", stopGuideCamera, { capture: true });

  /** How wide a row of programs is, for a plane holding this many. */
  function rowRoom(count: number): number {
    // Reuse ResizeObserver's measurement rather than flush layout after each add.
    // [source: https://github.com/wilsonpage/fastdom/blob/01524d7b90785fcac5a75bb9f149e14b9e5246c3/fastdom.js#L185-L202]
    const aspect = room.height > 0 ? room.width / room.height : 16 / 9;
    return rowWidth(count, boxOf(null), aspect);
  }

  /**
   * Pack every program as `organised` does, and send each card there.
   *
   * A card that has never been drawn goes there at once, since nobody has seen
   * it anywhere to move from, so the examples a page opens with are already
   * where they will stay; a card on screen glides on its spring.
   */
  function organise(): void {
    if (gesture !== null) return;
    const boxes: Boxed[] = workspace.programs.map((one) => ({ id: one.id, ...boxOf(one) }));
    const room = rowRoom(boxes.length);
    for (const placed of organised(boxes, room)) {
      const card = cards.get(placed.id);
      if (card === undefined) continue;
      card.program.at = { x: placed.x, y: placed.y };
      if (card.shown === -1) {
        card.lag.x.value = placed.x;
        card.lag.x.velocity = 0;
        card.lag.y.value = placed.y;
        card.lag.y.velocity = 0;
        drawCardAt(card, placed.x, placed.y);
      }
    }
    wake();
  }

  /** Open the canvas around whatever is being dragged, without pushing back. */
  function separate(pinned: string | null): void {
    if (gesture !== null && "id" in gesture) pinned = gesture.id;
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

  /**
   * The one gesture the canvas holds. A `plane` press has no drag of its own:
   * it pans from `pan` once it has `moved`, and `on` is the program it selects
   * if it turns out to be a click.
   */
  type Gesture =
    | { kind: "plane"; pointer: number; from: Placement; pan: Placement; moved: boolean; on: string | null }
    | { kind: "space"; pointer: number; id: string; source: string; key: string; inverse: DOMMatrix; from: DOMPoint; offset: SpaceOffset }
    | { kind: "aside"; pointer: number; id: string; source: string; fragment: Aside; node: HTMLElement; from: Placement; at: Placement; moved: boolean }
    | { kind: "graph"; pointer: number; id: string; cell: string; path: readonly number[]; source: string; run: Run;
        inverse: DOMMatrix; from: DOMPoint; anchor: Placement; start: Placement; moved: boolean;
        previous: ReadonlyMap<string, SpaceOffset>; offset: SpaceOffset };
  let gesture: Gesture | null = null;
  /**
   * Screen pixels separating a click from a drag: the same 4 that tldraw's
   * dragDistanceSquared of 16 asks for
   * [source: https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/options.ts#L299].
   */
  const PICKED_UP = 4;

  function viewOf(id: string, rect: DOMRect): Drawn | null {
    const card = find(id);
    const one = card.program;
    if (one.run === null) return null;
    return {
      run: one.run,
      step: drawingStep(one.run, one.cursor),
      shown: frameAt(visibleRun(card)!, one.cursor, law, "run"),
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

  /**
   * Open the node of an editable graph under a point for editing, stopping its
   * program there. Nothing happens when no such node is under it.
   */
  function editAt(id: string, clientX: number, clientY: number): void {
    const card = find(id);
    const one = card.program;
    const view = editable(one) && one.view === "graph" ? viewOf(id, card.node.getBoundingClientRect()) : null;
    const node = view === null ? null : nodeAt(view, clientX, clientY);
    if (view === null || node === null) return;
    one.playing = false;
    card.returning = null;
    paintEntry(id);
    openEditor(id, view, node);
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
      ({ kind: "plane", pointer, from: { x: event.clientX, y: event.clientY }, pan: workspace.pan, moved: false, on });
    const aside = target.closest<HTMLElement>(".ws-fragment");
    if (aside !== null) {
      const id = aside.dataset["program"]!;
      const source = find(id).program.source;
      const fragment = target.closest(".ws-fragment-root") === null ? undefined :
        asides(source).find((one) => one.id === aside.dataset["fragment"]);
      if (fragment === undefined) return plane(null);
      select(id);
      return { kind: "aside", pointer, id, source, fragment, node: aside,
        from: worldPoint(event.clientX, event.clientY), at: fragment, moved: false };
    }
    const handle = target.closest<SVGGraphicsElement>(".ws-space-handle, .ws-graph-root");
    if (handle !== null) {
      const id = handle.closest<HTMLElement>(".ws-graph")!.dataset["id"]!;
      const card = find(id);
      const run = card.program.stale ? null : card.program.run;
      const matrix = run === null ? null : (handle.parentElement as unknown as SVGGElement).getScreenCTM();
      if (run === null || matrix === null) return plane(null);
      const inverse = matrix.inverse();
      const from = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
      select(id);
      card.program.playing = false;
      card.returning = null;
      card.held = 0;
      paintEntry(id);
      if (handle.classList.contains("ws-space-handle")) {
        const key = handle.dataset["space"]!;
        return { kind: "space", pointer, id, source: card.program.source, key, inverse, from,
          offset: card.spaces.get(key) ?? { x: 0, y: 0 } };
      }
      const cell = handle.dataset["cell"]!;
      const point = new DOMPoint(Number(handle.dataset["x"]), Number(handle.dataset["y"])).matrixTransform(matrix);
      return { kind: "graph", pointer, id, cell,
        path: JSON.parse(handle.dataset["path"]!), source: card.program.source, run,
        inverse, from, anchor: worldPoint(point.x, point.y), start: worldPoint(event.clientX, event.clientY),
        moved: false, previous: new Map(card.cells), offset: card.cells.get(cell) ?? { x: 0, y: 0 } };
    }
    const holder = target.closest(".mg-node, .blk-glyph, .blk-hit")?.closest<HTMLElement>(".ws-graph") ?? pressedOn(event.clientX, event.clientY);
    return plane(holder?.dataset["id"] ?? null);
  }

  canvas.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    if (target.closest(CHROME) !== null || event.button !== 0 || gesture !== null) return;
    event.preventDefault();
    gesture = pressed(event, target);
    capture(event);
  });

  canvas.addEventListener("pointermove", (event) => {
    const held = gesture;
    if (held === null || held.pointer !== event.pointerId) return;
    if (held.kind === "plane") {
      const x = event.clientX - held.from.x;
      const y = event.clientY - held.from.y;
      held.moved ||= Math.hypot(x, y) >= PICKED_UP;
      if (!held.moved) return;
      workspace.pan = { x: held.pan.x + x, y: held.pan.y + y };
      paintWorld();
    } else if (held.kind === "aside") {
      if (cards.get(held.id)?.program.source !== held.source) { gesture = null; return; }
      const at = worldPoint(event.clientX, event.clientY);
      held.at = { x: held.fragment.x + at.x - held.from.x, y: held.fragment.y + at.y - held.from.y };
      held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * workspace.scale >= PICKED_UP;
      held.node.style.transform = centred(held.at.x, held.at.y);
    } else {
      const card = cards.get(held.id);
      if (card === undefined) { gesture = null; return; }
      if (card.program.source !== held.source) { gesture = null; return; }
      const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(held.inverse);
      if (held.kind === "space") {
        moveSpace(card, held.key, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
      } else {
        if (card.program.run !== held.run) { gesture = null; return; }
        held.moved ||= Math.hypot(at.x - held.from.x, at.y - held.from.y) * workspace.scale >= PICKED_UP;
        if (!held.moved) return;
        card.cells.set(held.cell, { x: held.offset.x + at.x - held.from.x, y: held.offset.y + at.y - held.from.y });
        card.placed = null;
        card.moved += 1;
        paintProgram(held.id);
      }
    }
  });

  function release(event: PointerEvent): void {
    const held = gesture;
    if (held === null || held.pointer !== event.pointerId) return;
    gesture = null;
    canvas.style.cursor = "";
    const cancelled = event.type !== "pointerup";
    // A press that became a click, a drag or a pan hands the camera to the
    // reader; a cancelled one leaves it with whoever had it, and a motion that
    // waited for the press carries on.
    if (!cancelled) take();
    else wake();
    if (held.kind === "plane") {
      if (cancelled) {
        // Neither a click nor a pan: the plane goes back to where the press found it.
        if (held.moved) {
          workspace.pan = held.pan;
          paintWorld();
        }
      } else if (!held.moved && held.on !== null && cards.has(held.on)) {
        // A click, read at the release: the program stops here, so the node is
        // the one in the drawing the editor opens over.
        select(held.on);
        editAt(held.on, event.clientX, event.clientY);
      }
      return;
    }
    const card = cards.get(held.id);
    if (card === undefined) return;
    if (card.program.source !== held.source) return;
    if (held.kind === "aside") {
      if (!cancelled && held.moved) void transferGraph(held.id, held.fragment, dropAt(held.at), held.at);
      else held.node.style.transform = centred(held.fragment.x, held.fragment.y);
    } else if (held.kind === "space") {
      if (cancelled) moveSpace(card, held.key, held.offset);
    } else {
      if (card.program.run !== held.run) return;
      const restore = () => {
        card.cells.clear();
        for (const [key, value] of held.previous) card.cells.set(key, value);
        card.placed = null;
        card.moved += 1;
        paintProgram(held.id);
      };
      if (cancelled) { restore(); return; }
      if (!held.moved) {
        editAt(held.id, event.clientX, event.clientY);
        return;
      }
      // A state's value stays in its state, which holds nothing else to set
      // it among: it goes back, and the state is moved by its grip.
      if (isStateCell(held.cell)) { restore(); return; }
      const point = worldPoint(event.clientX, event.clientY);
      const anchor = { x: held.anchor.x + point.x - held.start.x, y: held.anchor.y + point.y - held.start.y };
      const target = dropAt(anchor);
      const semantic = held.run.semantic[drawingStep(held.run, card.program.cursor)]!;
      const owner = new Map(semantic.spaces).get(slotOf(held.cell)) ?? "&self";
      if (target === null || target.id !== held.id || target.space !== owner) {
        void transferGraph(held.id, held.cell, target, anchor, new Map(card.nudges), held.path, restore);
      }
    }
  }

  /** A program leaving the plane takes the gesture holding it, and nothing is put back. */
  function forget(id: string): void {
    if (gesture !== null && "id" in gesture && gesture.id === id) gesture = null;
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && gesture !== null) {
      release(new PointerEvent("pointercancel", { pointerId: gesture.pointer }));
      event.preventDefault();
    }
  });
  window.addEventListener("blur", () => {
    if (gesture !== null) release(new PointerEvent("pointercancel", { pointerId: gesture.pointer }));
  });

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (gesture !== null) return;
      take();
      const rect = canvas.getBoundingClientRect();
      zoomTo(workspace.scale * Math.exp(-event.deltaY / 420), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    },
    { passive: false },
  );

  // ------------------------------------------------------------------- shell

  async function importFiles(files: FileList | null): Promise<void> {
    for (const file of [...(files ?? [])]) {
      const source = await file.text();
      const id = add(file.name.replace(/\.metta$/i, ""), source);
      select(id);
      visit(id);
    }
  }

  // -------------------------------------------------------------------- loop

  let last = performance.now();
  let running = false;
  let animation = 0;

  /** Cancel interactions before changing pages, preserving each page's camera.
   * [source: https://github.com/tldraw/tldraw/blob/f73c0603e63e5fa1c35f6da2c8f1d970b62c54d5/packages/editor/src/lib/editor/Editor.ts#L4988-L5006]
   */
  function setActive(wanted: boolean): void {
    if (active === wanted) return;
    activation++;
    if (!wanted) {
      stopMotion();
      if (gesture !== null) {
        const pointerId = gesture.pointer;
        release(new PointerEvent("pointercancel", { pointerId }));
        if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
      }
      for (const cancel of cancelInputs) cancel();
      closeEditor();
      for (const dialog of root.querySelectorAll<HTMLDialogElement>("dialog")) dialog.close();
      for (const card of cards.values()) {
        card.program.playing = false;
        paintEntry(card.program.id);
        paintProgram(card.program.id);
      }
      stopMeasuring();
      cancelAnimationFrame(animation);
      running = false;
    }
    active = wanted;
    if (active) {
      measure();
      paintWorld();
      void drain();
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
    if (running || !active) return;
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
    charge(spent.stepped, () => turn(elapsed));
  }

  /** `App.step`: advance everything by `ms`, as a frame of the loop would. */
  function advance(ms: number): boolean {
    const elapsed = Math.max(0, ms);
    last += elapsed;
    // Keep the supplied delta: adding it to a large clock then subtracting
    // loses low bits, enough to put an exact sample boundary one frame back.
    return charge(spent.stepped, () => turn(elapsed));
  }

  function turn(elapsed: number): boolean {
    if (!active) return false;
    const seconds = elapsed / 1000;
    let busy = false;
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
        if (card.stepping === null) {
          const next = advancePlayback(one.run, one.cursor, card.held, elapsed, one.speed);
          one.cursor = next.cursor;
          card.held = next.held;
        } else {
          const next = advanceStep(card.stepping, elapsed, one.speed, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
          one.cursor = next.cursor;
          card.stepping = next.motion;
          one.playing = next.motion !== null;
          if (!one.playing) paintEntry(one.id);
        }
        if (one.playing) busy = true;
        // The clock ran; the drawing only happens where it can be seen.
        if (onScreenNow(card, room)) paintProgram(one.id);
        paintWhere(one.id);
        // Semantic focus: the canvas follows the one program that asked for it,
        // so a run that grows past the edge stays in view. Only one can, which
        // is why the lock is exclusive.
        if (one.locked) centre(one.id);
      }
      if (place(card, seconds)) busy = true;
    }
    // The camera moves after the cards, so framing a card reads where it was
    // drawn this frame and the card holds still on screen.
    if (moveCamera(elapsed)) busy = true;
    running = busy;
    if (busy) animation = requestAnimationFrame(tick);
    return busy;
  }
  paintWorld();

  const api: App = {
    setActive,
    add,
    workspace,
    costs: spent,
    clearCosts: () => clearCosts(spent),
    step: advance,
    moved: (id) => find(id).nudges,
    painted: (id) => {
      const drawn = find(id).painted;
      return drawn === null ? null : serialize(drawn);
    },
  };
  return api;
}

export { only };
export type { Grain };
