/**
 * Purpose: painting each program's card: its lane's drawing at its cursor, the
 *   handles that move its spaces, the marks that make its graph roots
 *   draggable, its set-aside fragments, its entrance, which cards are on
 *   screen, and each card's spring to the place it is going.
 * Guarantees: a card repaints only the parts of its drawing that changed, and
 *   at every drawing its elements are what parsing its markup gives, apart from
 *   the space handles and marks the workspace adds and takes back itself
 *   [tested 2026-09-30T12:37:06+10:00: tools/workspace-painting.mjs, 900
 *   drawings of two programs in both lanes and across lane switches]. Space
 *   handles change placement [tested 2026-09-27T06:50:15+10:00: node
 *   tools/workspace-page.mjs --check, which runs
 *   tools/workspace-interactions.mjs, tools/workspace-transitions.mjs and
 *   tools/workspace-presentation.mjs].
 *   A card shows its block lane once its run is laid out as blocks, which the
 *   worker does the first time the card is drawn in that lane (`blocksFor`);
 *   until then it says so, and it is drawn again when the plan comes [assumed
 *   2026-10-06T14:23:09+11:00, not run on this commit: tools/workspace-page.mjs
 *   --check].
 * Owns resources: the key handlers it marks on drawn elements, which `unmark`
 *   takes back before the next drawing [source 2026-10-01T00:53:42+10:00:
 *   src/workspace/app/drawing.ts `mark` and `unmark`].
 */

import { draw, element, svg } from "../dom.js";
import { drawingStep, editable, type Run } from "../model.js";
import { PLAIN_FACE } from "../../color.js";
import type { Region } from "../../frames.js";
import { graphFrameSvg, prepareFrame, interpolate } from "../../frames.js";
import { CHAR_W, NODE_FONT, textUnits } from "../../layout.js";
import { traceFrame } from "../../graph.js";
import { cellOf } from "../../stage.js";
import { isStore } from "../../field.js";
import { nudged } from "../nudge.js";
import { askBlocks, blockMarkupAt, blockSceneOf, blocksMade, drawingMarkupOf, frameAt, positionedRun } from "../run.js";
import type { BlockPlan } from "../../animation.js";
import { pageParse, painter } from "../paint.js";
import type { Primitive } from "../../blocks.js";
import type { SpaceOffset } from "../../space-placement.js";
import { CARD_LAW, centred, follows } from "../spring.js";
import { faceProperties } from "../../typefaces.js";
import { charge } from "../cost.js";
import type { Workbench, Card } from "./workbench.js";

/** The drawing part, made over the context; it reaches the other parts through `ctx` once start() has made them all. */
export function createDrawing(ctx: Workbench) {
  // Each card's drawing is repainted where it changed rather than rewritten.
  const paintDrawing = painter(pageParse(document));

  function visibleRun(card: Card): Run | null {
    const base = card.program.run;
    if (base === null || (card.spaces.size === 0 && card.cells.size === 0)) return base;
    if (card.placed?.placement?.base !== base) card.placed = positionedRun(base, card.spaces, ctx.law, card.cells);
    return card.placed;
  }

  /** The wait for each run's block plan, so a run is asked for and drawn again once. */
  const awaited = new WeakMap<Run, Promise<void>>();

  /**
   * The run a card draws laid out as blocks by the worker: drawn on the page,
   * demo0's plan took 44 s with the page frozen. Once it comes, the card is
   * drawn again, the plane organised for the card's new size while the reader
   * has not taken the camera, and the share panel drawn again; a plan that
   * fails is said once and may be asked for again.
   */
  function layOutBlocks(card: Card): Promise<void> {
    const base = card.program.run;
    if (base === null) return Promise.reject(new Error(`${card.program.name} has not run`));
    let waiting = awaited.get(base);
    if (waiting === undefined) {
      waiting = askBlocks(visibleRun(card)!, ctx.law, (semantic, paced) => ctx.bench.call("blocks", semantic, paced)).then(() => {
        if (card.program.run !== base || ctx.cards.get(card.program.id) !== card) return;
        card.drawn = "";
        paintProgram(card.program.id);
        if (ctx.active && !ctx.touched) ctx.camera.organise();
        ctx.sharing.refresh();
      });
      awaited.set(base, waiting);
      waiting.catch((error: unknown) => {
        awaited.delete(base);
        ctx.shell.notice(`${card.program.name}: its blocks could not be laid out (${(error as Error).message})`, "error");
      });
    }
    return waiting;
  }

  /** The block plan of the run a card draws, or null after asking the worker for it (`layOutBlocks`). Time: O(1). */
  function blocksFor(card: Card): BlockPlan | null {
    const run = visibleRun(card);
    if (run === null) return null;
    const made = blocksMade(run, ctx.law);
    if (made === null) layOutBlocks(card).catch(() => {});
    return made;
  }

  function sceneOf(card: Card): { regions: readonly Region[]; camera: readonly [number, number, number] } | null {
    const run = visibleRun(card);
    if (run === null || card.program.view === "blocks" && blocksFor(card) === null) return null;
    return withHome(card, laneScene(card, run));
  }

  /** The boxes and camera a card's lane draws at its cursor. */
  function laneScene(card: Card, run: Run): { regions: readonly Region[]; camera: readonly [number, number, number] } {
    if (card.program.view === "blocks") return blockSceneOf(run, card.program.cursor, ctx.law);
    const frame = frameAt(run, card.program.cursor, ctx.law);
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
        ctx.camera.take();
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
    if (playing) ctx.sidebar.paintEntry(card.program.id);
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
      for (const node of nudged(frameAt(run, card.program.cursor, ctx.law), card.nudges).nodes) {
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
        if (direction === undefined || ctx.gesture !== null) return;
        event.preventDefault();
        card.program.playing = false;
        card.returning = null;
        const before = card.cells.get(cell) ?? { x: 0, y: 0 };
        card.cells.set(cell, { x: before.x + direction[0]!, y: before.y + direction[1]! });
        card.placed = null;
        card.moved += 1;
        paintProgram(card.program.id);
        ctx.sidebar.paintEntry(card.program.id);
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
    ctx.world.querySelectorAll<HTMLElement>(".ws-fragment").forEach((node) => {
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
      ctx.world.append(node);
    }
  }

  function paintProgram(id: string): void {
    const card = ctx.programs.find(id);
    const one = card.program;
    card.node.classList.toggle("ws-hidden", !one.visible);
    for (const fragment of ctx.world.querySelectorAll<HTMLElement>(".ws-fragment")) {
      if (fragment.dataset["program"] === id) fragment.hidden = !one.visible;
    }
    card.node.classList.toggle("ws-live", one.playing);
    // Focus is said by everything else stepping back, so this program has to
    // know whether ANOTHER one is being followed, not only whether it is.
    const followed = ctx.workspace.programs.some((each) => each.locked);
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
      ctx.spent.reused.count += 1;
      revealProgram(card);
      return;
    }
    if (one.view === "blocks" && blocksFor(card) === null) {
      if (card.shown !== -3) {
        draw(card.node, "");
        card.node.append(element("div", { class: "ws-placeholder" }, ["Laying out the blocks…"]));
        card.painted = null;
        card.shown = -3;
      }
      return;
    }
    let primitives: readonly Primitive[] = [];
    const markup = charge(ctx.spent.built, () =>
      one.view === "blocks"
        ? blockMarkupAt(run, one.cursor, ctx.law, "none", (drawn) => { primitives = drawn; }, `${id}-`)
        : drawingMarkupOf(run, one.cursor, ctx.law, `${id}-`, ctx.law.activationGlow, "none", card.nudges),
    );
    charge(ctx.spent.painted, () => paintDrawing(card.node, markup));
    card.painted = markup;
    spaceHandles(card);
    graphRoots(card, primitives);
    card.drawn = wanted;
    card.shown = one.cursor;
    revealProgram(card);
  }

  function revealProgram(card: Card): void {
    if (card.appeared || !ctx.active || !onScreenNow(card, ctx.room)) return;
    card.appeared = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The implicit endpoint is the current style, including focus dimming.
    // The container survives frame replacement; no timer or render loop is added.
    card.node.animate([{ opacity: 0 }, {}], { duration: ctx.law.morphMs, easing: "ease-out", id: "graph-entrance" });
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
    const box = ctx.programs.boxOf(card.program);
    const scale = ctx.workspace.scale;
    const left = ctx.workspace.pan.x + (card.lag.x.value - box.width / 2) * scale;
    const top = ctx.workspace.pan.y + (card.lag.y.value - box.height / 2) * scale;
    return (
      left < room.width + margin &&
      left + box.width * scale > -margin &&
      top < room.height + margin &&
      top + box.height * scale > -margin
    );
  }

  function place(card: Card, seconds: number): boolean {
    if (ctx.gesture !== null && "id" in ctx.gesture && ctx.gesture.id === card.program.id) return false;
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
    ctx.world.style.transform =
      `translate(${ctx.workspace.pan.x}px, ${ctx.workspace.pan.y}px) scale(${ctx.workspace.scale})`;
    // The grid moves WITH the canvas, so the squares are the plane rather than
    // a backdrop the drawings slide over.
    ctx.rule(ctx.workspace.scale, ctx.workspace.pan);
    for (const card of ctx.cards.values()) if (card.program.visible && onScreenNow(card, ctx.room)) paintProgram(card.program.id);
    void ctx.programs.drain();
  }

  return { visibleRun, blocksFor, layOutBlocks, sceneOf, moveSpace, paintFragments, paintProgram, onScreenNow, place, drawCardAt, paintWorld };
}

/** What the drawing part offers the others. */
export type Drawing = ReturnType<typeof createDrawing>;
