/**
 * Purpose: the workspace itself -- a canvas of programs, each with its own
 *   transport, and a sidebar that edits them.
 * Assumes: a DOM, and a `Reducer` that can turn source into the states a
 *   reduction settles through. The reducer is a parameter rather than an
 *   import so that this file is the same whether the engine is in the page or
 *   behind a request.
 * Guarantees: one program playing never blocks another from being edited; a
 *   program is reduced when it is first needed and not before; and a drawing
 *   that is in flight cannot be clicked, because there is nothing settled in it
 *   to click.
 * Fails when: nothing here throws at the user. A program that will not reduce
 *   is marked in the sidebar and says why in a notice that leaves by itself.
 * Decides: one animation loop for the whole workspace rather than a timer per
 *   program. A timer each drifts against the others and keeps waking a tab that
 *   has nothing moving in it.
 */

import type { MeTTa } from "metta-node";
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
  type Workspace,
} from "./model.js";
import { GAP, apart, organised, type Boxed } from "./pack.js";
import { CANVAS_BG } from "../color.js";
import { fileName, gifOf, pictureOf, save, videoOf } from "./export.js";
import { edited, formAt, inDrawing, nodeAt } from "./edit.js";
import { aim, meshOf, offsetsOf, stepMesh, type Mesh } from "./mesh.js";
import type { Nudge } from "./nudge.js";
import { blockAt, drawingOf, runOf } from "./run.js";
import { CARD_LAW, centred, follows, leaning, wobble, type Wobble } from "./spring.js";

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
  /** The states a program's reduction settles through. */
  reduce(source: string): Promise<readonly ReductionFrame[]>;
  /**
   * The engine itself, which editing a node needs: an edit is expressed as
   * source and has to be read back as an atom before it can replace one.
   */
  engine(): Promise<MeTTa>;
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
  /** The sheet of springs a picked-up node is dragging, while it is still moving. */
  sheet: Mesh | null;
}

export interface App {
  /** Put a program on the canvas. Answers its id. */
  add(name: string, source: string): string;
  /** The workspace, for a test or an export to read. */
  readonly workspace: Workspace;
}

export function start(root: HTMLElement, bench: Bench, settings?: GrapherSettings): App {
  const law = settings ?? DEFAULT_GRAPHER_SETTINGS;
  const workspace: Workspace = { programs: [], pan: { x: 0, y: 0 }, scale: 1, selected: null };
  const cards = new Map<string, Card>();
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

  side.append(sidebarHead(), list);
  canvas.append(grid, world, notices, ...canvasTools());
  shell.append(side, canvas);
  root.append(shell);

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
  new ResizeObserver(() => {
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
      sheet: null,
    });
    paintEntry(id);
    // The first program to arrive is the open one. A list whose rows all keep
    // their controls to themselves needs one row to be showing them, or the
    // workspace opens with nothing to press.
    if (workspace.selected === null) select(id);
    void ensureRun(id);
    return id;
  }

  /** Somewhere nothing else is, which is below everything placed so far. */
  function free(): Placement {
    if (workspace.programs.length === 0) return { x: 460, y: 260 };
    const lowest = Math.max(...workspace.programs.map((one) => one.at.y + boxOf(one).height / 2));
    return { x: 460, y: lowest + GAP + 200 };
  }

  /** The room a program claims, which is what its FIRST drawing needs. */
  function boxOf(one: Program): { width: number; height: number } {
    const run = one.run;
    if (run === null) return { width: 720, height: 360 };
    return { width: run.width, height: run.height };
  }

  /**
   * The program's run, built the first time anything needs it.
   *
   * Nothing is reduced when a program is added, only when its drawing is wanted.
   * A workspace of twenty programs opens as fast as one.
   */
  async function ensureRun(id: string): Promise<void> {
    const card = cards.get(id);
    if (card === undefined) return;
    const one = card.program;
    if (one.run !== null && !one.stale) return;
    one.error = null;
    paintEntry(id);
    try {
      const semantic = await bench.reduce(one.source);
      one.run = runOf(semantic, law);
      one.stale = false;
      one.cursor = Math.min(one.cursor, one.run.count - 1);
      card.shown = -1;
      card.drawn = "";
    } catch (error) {
      one.run = null;
      one.error = (error as Error).message;
      notice(`${one.name}: ${one.error}`, "error");
    }
    paintEntry(id);
    paintProgram(id);
    if (!touched) fit();
  }

  // ------------------------------------------------------------------ drawing

  function paintProgram(id: string): void {
    const card = find(id);
    const one = card.program;
    card.node.classList.toggle("ws-hidden", !one.visible);
    card.node.classList.toggle("ws-live", one.playing);
    // Focus is said by everything else stepping back, so this program has to
    // know whether ANOTHER one is being followed, not only whether it is.
    const followed = workspace.programs.some((each) => each.locked);
    card.node.classList.toggle("ws-aside", followed && !one.locked);
    card.node.classList.toggle("ws-editable", editable(one));
    if (!one.visible) return;
    const run = one.run;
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
    if (card.drawn === wanted) return;
    draw(
      card.node,
      one.view === "blocks"
        ? blockAt(run, one.cursor, law)
        : drawingOf(run, one.cursor, law, `${id}-`, undefined, "none", card.nudges),
    );
    card.drawn = wanted;
    card.shown = one.cursor;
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

    const name = element("input", { class: "ws-name", value: one.name, spellcheck: "false" });
    name.addEventListener("input", () => {
      one.name = name.value;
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
      const source = element("textarea", { class: "ws-source", spellcheck: "false" });
      source.value = one.source;
      source.addEventListener("change", () => {
        one.source = source.value;
        one.stale = true;
        void ensureRun(id);
      });
      body.append(source, transport(id));
    } else {
      // What the program IS, in one line, which is all an unread row owes the
      // reader: its first line of source, or where it has got to if it is going.
      body.append(
        element("div", { class: "ws-peek" }, [
          one.playing || one.error !== null ? reads(one) : firstLine(one.source),
        ]),
      );
    }
    entry.append(gutter, body);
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

    const menu = element("div", { class: "ws-menu" });
    const item = (mark: IconName, title: string, press: () => void, extra = ""): HTMLElement => {
      const one = element("button", {
        type: "button",
        class: `ws-menu-item${extra === "" ? "" : ` ${extra}`}`,
      });
      one.append(icon(mark, 14), document.createTextNode(title));
      one.addEventListener("click", () => {
        menu.classList.remove("ws-open-menu");
        press();
      });
      return one;
    };
    menu.append(
      item("image", "Picture", () => void keep(id, "picture")),
      item("film", "GIF", () => void keep(id, "gif")),
      item("video", "Video", () => void keep(id, "video")),
      item("trash", "Remove", () => remove(id), "ws-danger"),
    );
    const more = pressable("ellipsis", "More", () => menu.classList.toggle("ws-open-menu"), "ws-more");

    return element("div", { class: "ws-transport" }, [
      element("div", { class: "ws-buttons" }, [back, play, forward, speed, reading]),
      element("div", { class: "ws-scrubline" }, [grains, scrub, where]),
      element("div", { class: "ws-scrubline" }, [lanes, more]),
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
    const one = find(id).program;
    if (one.run === null) return;
    one.playing = false;
    one.cursor = moved(one, by);
    paintEntry(id);
    paintProgram(id);
  }

  function toggle(id: string): void {
    const one = find(id).program;
    if (one.run === null) {
      void ensureRun(id);
      return;
    }
    one.playing = !one.playing;
    if (one.playing && one.cursor >= one.run.count - 1) one.cursor = 0;
    find(id).held = 0;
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
    const frame = run.frames[held.step];
    if (frame === undefined) return;
    const stage = frame.stage ?? { width: 800, height: 440 };
    const from = inDrawing(stage, held.stage, held.from.x, held.from.y);
    const to = inDrawing(stage, held.stage, clientX, clientY);
    if (from === null || to === null) return;
    // Out of stage units and into the frame's own, which is what a node's
    // position is in.
    const scale = Math.max(1e-6, frame.viewport.scale);
    if (card.sheet === null) {
      const sheet = meshOf(frame, held.key, card.nudges, held.deform);
      const laid = sheet.rest.get(held.key);
      if (laid === undefined) return;
      // Where the grabbed node was when the hand closed on it. Read before the
      // sheet moves, because the travel is measured from the press and the
      // nudges are about to be rewritten every frame.
      const already = card.nudges.get(held.key);
      held.start = { x: laid.x + (already?.dx ?? 0), y: laid.y + (already?.dy ?? 0) };
      card.sheet = sheet;
    }
    const start = held.start;
    if (start === null) return;
    aim(card.sheet, start.x + (to.x - from.x) / scale, start.y + (to.y - from.y) / scale);
    wake();
  }

  // ---------------------------------------------------------------- editing

  let editor: HTMLInputElement | null = null;

  function closeEditor(): void {
    const open = editor;
    // Cleared FIRST: removing the input blurs it, and the blur handler comes
    // back here. Without this the second pass would try to remove a node that
    // is no longer anyone's child, and the commit it interrupted never runs.
    editor = null;
    open?.remove();
  }

  /** An input over the node that was pointed at, holding what it says now. */
  function openEditor(id: string, node: { text: string; cell?: string }, x: number, y: number): void {
    closeEditor();
    const input = element("input", { class: "ws-node-editor", value: node.text });
    input.style.left = `${x}px`;
    input.style.top = `${y}px`;
    canvas.append(input);
    editor = input;
    input.focus();
    input.select();
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeEditor();
      if (event.key === "Enter") {
        // Read before closing: the input is gone by the time the commit runs.
        const said = input.value;
        void commit(id, node as never, said);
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
      const engine = await bench.engine();
      const change = edited(engine, one, step, node, said);
      const semantic = await bench.reduce(change.source);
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
    const one = find(id).program;
    const run = one.run;
    if (run === null) {
      notice(`${one.name} has nothing to save yet`, "error");
      return;
    }
    try {
      const plate = (at: number): string =>
        one.view === "blocks"
          ? blockAt(run, at, law, CANVAS_BG)
          : drawingOf(run, at, law, `${id}-`, undefined, CANVAS_BG);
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

  function organise(): void {
    const boxes: Boxed[] = workspace.programs.map((one) => ({ id: one.id, ...boxOf(one) }));
    const rect = canvas.getBoundingClientRect();
    const room = Math.max(rect.width / workspace.scale, 1200);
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
    node: Parameters<typeof edited>[3];
    from: { x: number; y: number };
    stage: DOMRect;
    step: number;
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
  } | null = null;
  /** How far the pointer travels before a press becomes a drag. */
  const PICKED_UP = 4;
  /** How near a node a press has to be to be a press ON it, in frame units. */
  const ON_A_NODE = 26;

  /**
   * Keep the pointer aimed at the canvas for the rest of the gesture.
   *
   * Best effort. A pointer the browser does not have an active record of --
   * a synthetic one, or an input it does not track -- refuses to be captured,
   * and losing the capture costs events outside the canvas rather than the
   * whole drag. It is not worth ending a gesture over.
   */
  function capture(event: PointerEvent): void {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The gesture goes on without it.
    }
  }

  /** What sits ON the plane rather than being part of it. */
  const CHROME = ".ws-tools, .ws-unshelve, .ws-notices, .ws-node-editor";

  canvas.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    // Pressing a control is not a press on the plane. Without this, every tool
    // press opens a pan gesture under the button -- so a click that moves by a
    // pixel slides the canvas -- and marks the plane as moved by hand, after
    // which it stops re-framing itself when the window changes size.
    if (target.closest(CHROME) !== null) return;
    const holder = target.closest<HTMLElement>(".ws-graph");
    if (holder !== null) {
      const id = holder.dataset["id"] as string;
      select(id);
      const one = find(id).program;
      // A settled drawing is pointed at rather than dragged: the node under
      // the cursor is what the reader means, and it is found by geometry so
      // nothing has to be written into the drawing to make it clickable.
      if (editable(one) && one.run !== null) {
        const node = nodeAt(
          one.run,
          drawingStep(one.run, one.cursor),
          holder.getBoundingClientRect(),
          event.clientX,
          event.clientY,
        );
        // A press ON a node pulls that node; a press anywhere else over a form
        // carries the whole form. Only a press over NEITHER falls through to
        // the program itself, which is what a reader means by moving a graph
        // rather than moving everything drawn beside it.
        const step = drawingStep(one.run, one.cursor);
        const rect = holder.getBoundingClientRect();
        // `nodeAt` wants the point INSIDE the node's own box, which is what
        // pointing at one to edit it means. Aiming to pull one is looser: a
        // node group carries its label below the shape, so the middle of what a
        // reader sees is not always inside the shape itself.
        const on =
          node ?? formAt(one.run, step, rect, event.clientX, event.clientY, ON_A_NODE);
        const over = on ?? formAt(one.run, step, rect, event.clientX, event.clientY);
        if (over !== null) {
          holding = {
            id,
            key: over.key,
            node: over,
            from: { x: event.clientX, y: event.clientY },
            stage: rect,
            step,
            moved: false,
            start: null,
            deform: on !== null,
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
    if (holding !== null) {
      const away = Math.hypot(event.clientX - holding.from.x, event.clientY - holding.from.y);
      if (!holding.moved && away < PICKED_UP) return;
      holding.moved = true;
      pickUp(holding, event.clientX, event.clientY);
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

  function release(): void {
    if (holding !== null) {
      // A press that went nowhere is a reader pointing at a node, not moving
      // one, so it opens the editor.
      if (!holding.moved && holding.deform) {
        openEditor(holding.id, holding.node, holding.from.x, holding.from.y);
      }
      // The sheet is left in place either way. It keeps stepping until it has
      // settled around where the node was put, and the loop drops it then.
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
    const seconds = Math.min(0.25, (now - last) / 1000);
    const elapsed = now - last;
    last = now;
    let busy = dragging !== null;
    for (const card of cards.values()) {
      const one = card.program;
      if (one.playing && one.run !== null) {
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
        paintProgram(one.id);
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
        paintProgram(one.id);
        if (stirring || (holding !== null && holding.id === one.id)) {
          busy = true;
        } else {
          // Settled, and nobody is holding it: the positions stay, the springs go.
          card.sheet = null;
        }
      }
    }
    running = busy;
    if (busy) requestAnimationFrame(tick);
  }
  paintWorld();

  const api: App = { add, workspace };
  return api;
}

export { only };
export type { Grain };
