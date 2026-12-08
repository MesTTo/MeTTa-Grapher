/**
 * Purpose: the workspace's shell: the page it builds into `root` (the top bar
 *   with the guide's and settings' buttons, the sidebar's frame with its head,
 *   list, hint and grip, and the canvas with the plane's grid, the world the
 *   cards sit in, the empty state and the notices), the export panel, the list's width and
 *   shelving, the notices, the canvas's measured size, and the ways a program
 *   arrives from outside: a new program, an example chosen or a file opened.
 * Guarantees: the canvas's size (`room`) is measured when the shell is built,
 *   again whenever the canvas changes size while the workspace is active, and
 *   when the workspace comes back (`measure`); a change of size frames a plane
 *   that frames itself again, and otherwise repaints the world [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app/shell.ts `resize` and
 *   `measure`].
 * Owns resources: a listener on window that ends a drag of the grip on blur,
 *   the canvas's ResizeObserver, which `stopMeasuring` disconnects while the
 *   workspace is put away and `measure` observes again, and the two timers each
 *   notice leaves by; the listener and the observer live with the tab [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app/shell.ts `grip`, `resize`,
 *   `stopMeasuring` and `notice`].
 * Decides: the list's width, dragged between 190 and 620 pixels from 300
 *   (`SIDE`); how long a notice stays (`NOTICE_MS`); what a press of a zoom
 *   button is worth (`ZOOM_STEP`); and the plane's two greys (`GRID_FINE`,
 *   `GRID_MAJOR`, MeTTaLingo's structural editor's) [source
 *   2026-10-01T00:57:08+10:00: src/workspace/app/shell.ts `SIDE`, `NOTICE_MS`,
 *   `ZOOM_STEP`, `GRID_FINE` and `GRID_MAJOR`].
 */

import { element, svg } from "../dom.js";
import { gridOf } from "../grid.js";
import { icon, type IconName } from "../icons.js";
import { openExamples } from "../gallery.js";
import { openGuide } from "../guide.js";
import type { Lesson } from "../catalog.js";
import { exportPanel } from "../export-panel.js";
import type { Workbench } from "./workbench.js";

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

/** What one press of the zoom buttons is worth. */
const ZOOM_STEP = 1.3;

/** How long a notice stays before it leaves. */
const NOTICE_MS = 5200;

/** The shell part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createShell(ctx: Workbench) {
  const shell = element("div", { class: "ws" });
  const side = element("aside", { class: "ws-side", "aria-label": "Programs" });

  const notices = element("div", { class: "ws-notices", "aria-live": "polite" });

  /**
   * How wide the list may be dragged, and where it starts. Declared before the
   * list is built, because the grip states its range as it is made and a
   * constant is not there before its line runs.
   */
  const SIDE = { least: 190, most: 620, usual: 300 };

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
    const id = ctx.programs.add(example.title, example.source);
    ctx.sidebar.select(id);
    ctx.camera.visit(id);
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
        const id = ctx.programs.add(`program ${ctx.workspace.programs.length + 1}`, "!(+ 1 2)");
        ctx.sidebar.select(id);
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
          pressable("layout-grid", "Lay the programs out in rows", () => { ctx.camera.take(); ctx.camera.organise(); ctx.camera.frameAll(); }),
          pressable("maximize", "Frame everything", () => { ctx.camera.take(); ctx.camera.frameAll(); }),
        ),
        stack(
          pressable("plus", "Zoom in", () => ctx.camera.zoomBy(ZOOM_STEP)),
          pressable("minus", "Zoom out", () => ctx.camera.zoomBy(1 / ZOOM_STEP)),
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
      ctx.input.capture(event, bar);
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
    ctx.cancelInputs.add(release);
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

  /** Put the list away, or bring it back. */
  function shelve(away: boolean): void {
    shell.classList.toggle("ws-shelved", away);
    side.inert = away;
    if (away) shell.querySelector<HTMLButtonElement>(".ws-unshelve")?.focus();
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
  const resize = new ResizeObserver(() => {
    if (!ctx.active) return;
    ctx.room = ctx.canvas.getBoundingClientRect();
    for (const title of ctx.root.querySelectorAll<HTMLTextAreaElement>("textarea.ws-name")) ctx.sidebar.fitTitle(title);
    const framedNow = ctx.camera.framesItself();
    if (framedNow !== null) ctx.camera.look(ctx.camera.framing(framedNow));
    else ctx.drawing.paintWorld();
  });

  /** Measure the canvas again, and go on measuring it: a workspace brought back. */
  function measure(): void {
    ctx.room = ctx.canvas.getBoundingClientRect();
    resize.observe(ctx.canvas);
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

  async function importFiles(files: FileList | null): Promise<void> {
    for (const file of [...(files ?? [])]) {
      const source = await file.text();
      const id = ctx.programs.add(file.name.replace(/\.metta$/i, ""), source);
      ctx.sidebar.select(id);
      ctx.camera.visit(id);
    }
  }

  /**
   * The part's share of putting the workspace together: start() runs it once every part is made, in the order
   * the parts attach, which is the order their statements must run in.
   */
  function attach(): void {
    ctx.list = element("ol", { class: "ws-list" });
    ctx.canvas = element("main", { class: "ws-canvas", "aria-label": "Graph workspace" });
    const { grid, rule } = gridding();
    ctx.rule = rule;
    ctx.world = element("div", { class: "ws-world" });

    ctx.empty = element("section", { class: "ws-empty" }, [
      element("h2", {}, ["Start with a program"]),
      element("p", {}, ["Write MeTTa, or choose an example to explore its evaluation."]),
    ]);
    const browse = element("button", { type: "button", class: "ws-primary" }, ["Browse examples"]);
    browse.addEventListener("click", () => openExamples(shell, chooseExample));
    ctx.empty.append(browse);

    side.append(sidebarHead(), ctx.list, element("footer", { class: "ws-hint" }, ["Drag a graph by its root. Drag a space by its label."]), grip());
    ctx.sidebar.reorderable(ctx.list);
    ctx.canvas.append(grid, ctx.world, ctx.empty, notices, ...canvasTools());
    shell.append(side, ctx.canvas);
    const help = pressable("circle-question-mark", "Help", () => openGuide(ctx.root, help, {
      target: selector => (ctx.workspace.selected === null ? null : ctx.cards.get(ctx.workspace.selected)?.node.querySelector(selector)) ?? ctx.root.querySelector(selector),
      reveal: ctx.camera.revealGuideTarget,
    }), "ws-help", 23);
    ctx.root.append(element("header", { class: "ws-topbar" }, [
      element("h1", { class: "ws-brand" }, ["MeTTaGrapher"]),
      help,
      ctx.settings.button(),
      element("a", { class: "ws-icon ws-github", href: "https://github.com/MesTTo/MeTTa-Grapher",
        target: "_blank", rel: "noopener noreferrer", "aria-label": "MeTTaGrapher on GitHub", title: "MeTTaGrapher on GitHub" }, [icon("github", 23)]),
    ]), shell);

    ctx.sharing = exportPanel({
      settings: () => ctx.law,
      program: (id) => ctx.cards.get(id)?.program ?? null,
      run: (id) => {
        const card = ctx.cards.get(id);
        return card === undefined ? null : ctx.drawing.visibleRun(card);
      },
      blocksReady: (id) => {
        const card = ctx.cards.get(id);
        return card !== undefined && ctx.drawing.blocksFor(card) !== null;
      },
      plate: (id) => ({ idPrefix: `${id}-`, nudges: ctx.cards.get(id)?.nudges ?? new Map() }),
      share: (id) => ctx.root.querySelector<HTMLElement>(`.ws-share[data-share="${CSS.escape(id)}"]`),
      notice,
    });
    ctx.root.append(ctx.sharing.element);

    ctx.room = ctx.canvas.getBoundingClientRect();

    resize.observe(ctx.canvas);
  }

  return { pressable, measure, stopMeasuring, notice, attach };
}

/** What the shell part offers the others. */
export type Shell = ReturnType<typeof createShell>;
