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
import { draw, element, only } from "./dom.js";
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
import { edited, inDrawing, nodeAt } from "./edit.js";
import { neighbours, type Nudge } from "./nudge.js";
import { blockAt, drawingOf, runOf } from "./run.js";
import { CARD_LAW, NODE_LAW, centred, follows, leaning, wobble, type Wobble } from "./spring.js";

/**
 * The plane the programs sit on.
 *
 * The same two patterns MeTTaLingo's structural editor draws, at the same
 * sizes and the same two greys: a fine square every 24 units and a heavier one
 * every 120. It is one screen-sized rectangle whose PATTERN is transformed, so
 * panning a mile does not ask the browser for a mile of rectangle.
 */
function gridding(): { grid: SVGSVGElement; gridPatterns: SVGPatternElement[] } {
  const NS = "http://www.w3.org/2000/svg";
  const make = <K extends keyof SVGElementTagNameMap>(
    name: K,
    attributes: Record<string, string>,
  ): SVGElementTagNameMap[K] => {
    const one = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) one.setAttribute(key, value);
    return one;
  };
  const fine = make("pattern", {
    id: "ws-grid-fine",
    width: "24",
    height: "24",
    patternUnits: "userSpaceOnUse",
  });
  fine.append(make("path", { d: "M24 0H0V24", fill: "none", stroke: "#242a33", "stroke-width": "1" }));
  const major = make("pattern", {
    id: "ws-grid-major",
    width: "120",
    height: "120",
    patternUnits: "userSpaceOnUse",
  });
  major.append(make("rect", { width: "120", height: "120", fill: "url(#ws-grid-fine)" }));
  major.append(
    make("path", { d: "M120 0H0V120", fill: "none", stroke: "#303945", "stroke-width": "1" }),
  );
  const defs = make("defs", {});
  defs.append(fine, major);
  const grid = make("svg", { class: "ws-grid", "aria-hidden": "true" });
  grid.append(defs, make("rect", { width: "100%", height: "100%", fill: "url(#ws-grid-major)" }));
  return { grid, gridPatterns: [fine, major] };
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
  /** The nodes following the one being held, each with its own lag. */
  readonly following: Map<string, Wobble>;
}

export interface App {
  /** Put a program on the canvas. Answers its id. */
  add(name: string, source: string): string;
  /** The workspace, for a test or an export to read. */
  readonly workspace: Workspace;
  /** Redraw everything, which a resize or a settings change needs. */
  refresh(): void;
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
  const { grid, gridPatterns } = gridding();
  const world = element("div", { class: "ws-world" });
  const notices = element("div", { class: "ws-notices" });
  const tools = element("div", { class: "ws-tools" });

  side.append(sidebarHead(), list);
  canvas.append(grid, world, notices, tools);
  shell.append(side, canvas);
  root.append(shell);

  function sidebarHead(): HTMLElement {
    const add = element("button", { type: "button", class: "ws-add" }, ["New program"]);
    add.addEventListener("click", () => {
      const id = api.add(`program ${workspace.programs.length + 1}`, "!(+ 1 2)");
      select(id);
    });
    const open = element("input", { type: "file", accept: ".metta,text/plain", class: "ws-open" });
    open.addEventListener("change", () => {
      void importFiles(open.files);
      open.value = "";
    });
    const label = element("label", { class: "ws-open-label" }, ["Import .metta", open]);
    return element("header", { class: "ws-head" }, [
      element("h1", {}, ["MeTTa workspace"]),
      element("div", { class: "ws-head-actions" }, [add, label]),
    ]);
  }

  for (const [name, title] of [
    ["organise", "Organise"],
    ["fit", "Fit"],
  ] as const) {
    const button = element("button", { type: "button", "data-tool": name }, [title]);
    button.addEventListener("click", () => (name === "organise" ? organise() : fit()));
    tools.append(button);
  }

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
      following: new Map(),
    });
    paintEntry(id);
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
    card.node.classList.toggle("ws-locked", one.locked);
    card.node.classList.toggle("ws-live", one.playing);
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
    const move = `translate(${workspace.pan.x}px, ${workspace.pan.y}px) scale(${workspace.scale})`;
    world.style.transform = move;
    // The grid moves WITH the canvas, so the squares are the plane rather than
    // a backdrop the drawings slide over. Moving the pattern instead of the
    // rectangle keeps it one screen-sized fill however far the canvas is panned.
    for (const pattern of gridPatterns) {
      pattern.setAttribute(
        "patternTransform",
        `translate(${workspace.pan.x} ${workspace.pan.y}) scale(${workspace.scale})`,
      );
    }
  }

  // ----------------------------------------------------------------- sidebar

  function paintEntry(id: string): void {
    const card = find(id);
    const one = card.program;
    const entry = card.entry;
    entry.replaceChildren();
    entry.classList.toggle("ws-selected", workspace.selected === id);
    entry.classList.toggle("ws-failed", one.error !== null);

    const eye = element(
      "button",
      { type: "button", class: "ws-icon", title: one.visible ? "Hide" : "Show" },
      [one.visible ? "◉" : "◎"],
    );
    eye.addEventListener("click", () => {
      one.visible = !one.visible;
      paintEntry(id);
      paintProgram(id);
    });
    const lock = element(
      "button",
      {
        type: "button",
        class: `ws-icon${one.locked ? " ws-on" : ""}`,
        title: one.locked ? "Release focus" : "Focus on this program",
      },
      [one.locked ? "🔒" : "🔓"],
    );
    lock.addEventListener("click", () => {
      const wanted = !one.locked;
      // One at a time: focus is the camera, and the camera is the workspace's.
      for (const other of workspace.programs) other.locked = false;
      one.locked = wanted;
      for (const other of workspace.programs) paintEntry(other.id);
      for (const other of workspace.programs) paintProgram(other.id);
      if (wanted) centre(id);
    });
    const name = element("input", { class: "ws-name", value: one.name });
    name.addEventListener("input", () => {
      one.name = name.value;
    });
    entry.append(element("div", { class: "ws-card-head" }, [eye, name, lock]));

    const source = element("textarea", { class: "ws-source", spellcheck: "false" });
    source.value = one.source;
    source.addEventListener("change", () => {
      one.source = source.value;
      one.stale = true;
      void ensureRun(id);
    });
    entry.append(source);
    entry.append(transport(id));
    entry.addEventListener("pointerdown", () => select(id));
  }

  function transport(id: string): HTMLElement {
    const card = find(id);
    const one = card.program;
    const run = one.run;

    const back = element("button", { type: "button", class: "ws-step" }, ["◀"]);
    const play = element("button", { type: "button", class: "ws-play" }, [
      one.playing ? "Pause" : "Play",
    ]);
    const forward = element("button", { type: "button", class: "ws-step" }, ["▶"]);
    back.addEventListener("click", () => step(id, -1));
    forward.addEventListener("click", () => step(id, 1));
    play.addEventListener("click", () => toggle(id));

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
    for (const [kind, title] of [
      ["picture", "Save picture"],
      ["gif", "Save GIF"],
      ["video", "Save video"],
    ] as const) {
      const item = element("button", { type: "button", class: "ws-menu-item" }, [title]);
      item.addEventListener("click", () => {
        menu.classList.remove("ws-open-menu");
        void keep(id, kind);
      });
      menu.append(item);
    }
    const drop = element("button", { type: "button", class: "ws-menu-item ws-danger" }, [
      "Remove",
    ]);
    drop.addEventListener("click", () => remove(id));
    menu.append(drop);

    const more = element("button", { type: "button", class: "ws-icon ws-more", title: "More" }, [
      "\u22ef",
    ]);
    more.addEventListener("click", () => menu.classList.toggle("ws-open-menu"));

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
    const where = card.entry.querySelector(".ws-where");
    if (where !== null) where.textContent = reads(card.program);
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
   * The held node under the cursor, and its neighbours coming after it.
   *
   * The node itself goes exactly where the pointer is, in the drawing's own
   * coordinates. Everything joined to it takes up a share of that travel with
   * a lag of its own, which is the string: the further from the hand, the later
   * it arrives, and it is still catching up when the hand stops.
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
    const dx = (to.x - from.x) / scale;
    const dy = (to.y - from.y) / scale;
    card.nudges.set(held.key, { dx, dy });
    for (const near of neighbours(frame, held.key)) {
      if (near === held.key) continue;
      let lag = card.following.get(near);
      if (lag === undefined) {
        lag = wobble(card.nudges.get(near)?.dx ?? 0, card.nudges.get(near)?.dy ?? 0);
        card.following.set(near, lag);
      }
    }
    card.moved += 1;
    wake();
    paintProgram(held.id);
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
  } | null = null;
  /** How far the pointer travels before a press becomes a drag. */
  const PICKED_UP = 4;
  /** How much of the held node's travel its neighbours take up. */
  const PULL = 0.34;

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

  canvas.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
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
        if (node !== null) {
          holding = {
            id,
            key: node.key,
            node,
            from: { x: event.clientX, y: event.clientY },
            stage: holder.getBoundingClientRect(),
            step: drawingStep(one.run, one.cursor),
            moved: false,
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
      if (!holding.moved) {
        openEditor(holding.id, holding.node, holding.from.x, holding.from.y);
      } else {
        find(holding.id).following.clear();
      }
      holding = null;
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
      const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const factor = Math.exp(-event.deltaY / 420);
      const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, workspace.scale * factor));
      const ratio = scale / workspace.scale;
      workspace.pan = {
        x: at.x - (at.x - workspace.pan.x) * ratio,
        y: at.y - (at.y - workspace.pan.y) * ratio,
      };
      workspace.scale = scale;
      paintWorld();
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
      // The nodes coming after the one being held, each arriving late.
      if (card.following.size > 0) {
        const lead = holding !== null && holding.id === one.id
          ? card.nudges.get(holding.key)
          : undefined;
        const wantX = (lead?.dx ?? 0) * PULL;
        const wantY = (lead?.dy ?? 0) * PULL;
        let stirring = false;
        for (const [key, lag] of card.following) {
          if (follows(lag, wantX, wantY, seconds, NODE_LAW)) stirring = true;
          card.nudges.set(key, { dx: lag.x.value, dy: lag.y.value });
        }
        if (stirring) {
          card.moved += 1;
          paintProgram(one.id);
          busy = true;
        } else if (holding === null || holding.id !== one.id) {
          // The hand is gone and they have caught up: stop asking.
          card.following.clear();
        }
      }
    }
    running = busy;
    if (busy) requestAnimationFrame(tick);
  }
  paintWorld();

  const api: App = {
    add,
    workspace,
    refresh() {
      for (const one of workspace.programs) {
        paintEntry(one.id);
        paintProgram(one.id);
      }
      paintWorld();
    },
  };
  return api;
}

export { only };
export type { Grain };
