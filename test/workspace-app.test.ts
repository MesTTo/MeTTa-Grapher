/**
 * Purpose: run the workspace, src/workspace/app.ts `start`, in Node under
 *   happy-dom, and hold it to what must be true after anything a reader does:
 *   fixed scenarios for the promises its parts make each other, and one random
 *   walk of presses, keys, buttons and frames for each seed in `SEEDS`.
 * Assumes: happy-dom 20.14.5 stands in for the page, and what it lacks or does
 *   otherwise is fixed here, the same for every run: the clock, animation
 *   frames and resize observations advance only when a test says so; the
 *   canvas, the list and every other connected element have fixed boxes;
 *   pointer capture is released as the Pointer Events spec releases it; a wheel
 *   event carries its point, as a mouse event does, where happy-dom's has none
 *   [tested 2026-10-01T02:21:30+10:00: ai-tmp/ai-split-probe-wheel.mjs]; and
 *   the painter's template parses as XML, since happy-dom's HTML parser nests
 *   what follows a self-closing SVG filter primitive such as <feMorphology/>
 *   inside it [tested 2026-10-01T01:05:35+10:00:
 *   ai-tmp/ai-split-probe-paint.mjs and ai-tmp/ai-split-probe-xml.mjs]. The
 *   engine is TSMeTTa in this process, its answers passed through the worker's
 *   codec as src/workspace/worker.ts passes them.
 * Guarantees: after every action the camera is finite, the world is drawn at
 *   the camera and the grid ruled for it, the page holds one card and one row
 *   per program with the rows in the programs' order and numbered from 1, only
 *   the selected program's row is open, every cursor lies within its run, and
 *   the open row's transport reads where its program is, but for a slider whose
 *   scrub the workspace ignored while a drag held its program (the record's
 *   issue scrub-under-drag). Framing every opening example runs and draws each
 *   in well-formed markup; a press on the plane that travels pans by exactly
 *   the drag and one that does not leaves it; removing a program while its
 *   graph is dragged ends the drag; a camera move ends where it was going
 *   whether or not motion is reduced; a workspace put away stops playing and
 *   measuring and gives up its frames, and comes back where it was. It fails a
 *   build whose camera eases only halfway, one that never rules the grid and
 *   one whose `forget` leaves a removed program's press holding the canvas
 *   [tested 2026-10-01T02:32:41+10:00: this file on the build mutated so in
 *   src/workspace/app/camera.js, drawing.js and input.js: the camera-move
 *   scenario fails, then every test, then the removal scenario].
 * Fails when: a behaviour depends on real layout or on what happy-dom does not
 *   model, such as measured text or the browser's own scrolling: those are for
 *   node tools/workspace-page.mjs --check, in Chrome [source
 *   2026-10-01T02:33:32+10:00: test/workspace-app.test.ts `openPage`, whose
 *   boxes are fixed].
 * Owns resources: one engine for the file, disposed after the last test, and
 *   one happy-dom window per workspace, closed when its test ends [source
 *   2026-10-01T02:33:32+10:00: test/workspace-app.test.ts `before`, `after` and
 *   `close`].
 * Decides: `SEEDS` and `WALK`, sized so the file runs in under a minute alone
 *   [measured 2026-10-01T02:31:12+10:00: node --test --test-concurrency=1
 *   build/test/workspace-app.test.js, 32.2 s and 41.1 s at a load average near
 *   57, the opening examples' reductions 18.5 s of it].
 */

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fc from "fast-check";
import { Window } from "happy-dom";
import type { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { SETTING_CATALOG } from "../src/setting-catalog.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { start, type App, type Bench } from "../src/workspace/app.js";
import { pack, unpack, type Packet } from "../src/workspace/codec.js";
import { OPENING } from "../src/workspace/examples.js";
import { gridOf } from "../src/workspace/grid.js";
import { drawingStep } from "../src/workspace/model.js";
import { engineService, type Operations, type Result } from "../src/workspace/service.js";

/**
 * The random walks, one test each. A failing seed runs alone with
 * `node --test --test-name-pattern "seed 3:" build/test/workspace-app.test.js`.
 */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
/** How many actions each walk takes. */
const WALK = 60;

// ------------------------------------------------------------------- the engine

let engine: MeTTa;
let bench: Bench;
/** How many of the bench's answers are still coming. */
let asking = 0;

before(async () => {
  engine = await open();
  const service = engineService(engine);
  // A reduction depends on its arguments alone, so each is made once for the file and every workspace
  // asking for it gets a fresh copy, as it would get one through the worker.
  const reductions = new Map<string, Packet>();
  async function call<K extends keyof Operations>(method: K, ...args: Parameters<Operations[K]>): Promise<Result<K>> {
    asking += 1;
    try {
      const key = method === "reduce" ? JSON.stringify(args) : null;
      const kept = key === null ? undefined : reductions.get(key);
      if (kept !== undefined) return unpack(kept) as Result<K>;
      const operation = service[method] as (...given: unknown[]) => unknown;
      const answer = pack(await operation(...(unpack(pack(args)) as unknown[])));
      if (key !== null) reductions.set(key, answer);
      return unpack(answer) as Result<K>;
    } finally {
      asking -= 1;
    }
  }
  bench = { capacity: 2, call };
});

after(() => engine.dispose());

// --------------------------------------------------------------------- the page

/** A page the workspace runs in, and what the test advances by hand. */
interface Page {
  readonly window: Window;
  readonly root: HTMLElement;
  /** The animation frames asked for and not yet given. */
  readonly frames: { readonly id: number; readonly callback: FrameRequestCallback }[];
  /** The resize observers observing something. */
  readonly observers: Set<Observer>;
  /** Which element holds each captured pointer. */
  readonly captured: Map<number, Element>;
}

/** A resize observer fired only by the test. */
class Observer {
  readonly targets = new Set<Element>();
  constructor(private readonly page: () => Page, readonly callback: ResizeObserverCallback) {}
  observe(target: Element): void { this.targets.add(target); this.page().observers.add(this); }
  unobserve(target: Element): void { this.targets.delete(target); }
  disconnect(): void { this.targets.clear(); this.page().observers.delete(this); }
}

/** Globals this file set, which the next page sets again; every other global a key names is Node's own. */
const installed = new Set<string>();
/** Globals Node has too, which the workspace must see as the page's. */
const PAGE_OWNS = new Set(["Event", "EventTarget", "CustomEvent", "KeyboardEvent", "PointerEvent", "MouseEvent", "WheelEvent", "FocusEvent", "Node", "Element"]);
/** The time the workspace reads. */
let clock = 0;

function openPage(reduced: boolean): Page {
  const window = new Window({ url: "http://localhost/", width: 1600, height: 900 });
  const scope = globalThis as unknown as Record<string, unknown>;
  const own = window as unknown as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key in scope && !installed.has(key) && !PAGE_OWNS.has(key)) continue;
    try { scope[key] = own[key]; installed.add(key); } catch { /* a global Node will not give up */ }
  }
  scope["window"] = window;
  scope["document"] = window.document;
  clock = 1000;
  performance.now = () => clock;
  const page: Page = { window, root: window.document.createElement("section") as unknown as HTMLElement, frames: [], observers: new Set(), captured: new Map() };
  let frames = 0;
  const ask = (callback: FrameRequestCallback): number => { page.frames.push({ id: ++frames, callback }); return frames; };
  const give = (id: number): void => { const at = page.frames.findIndex((one) => one.id === id); if (at >= 0) page.frames.splice(at, 1); };
  scope["requestAnimationFrame"] = own["requestAnimationFrame"] = ask;
  scope["cancelAnimationFrame"] = own["cancelAnimationFrame"] = give;
  scope["ResizeObserver"] = own["ResizeObserver"] = class extends Observer { constructor(callback: ResizeObserverCallback) { super(() => page, callback); } };
  const media = window.matchMedia.bind(window);
  const matchMedia = (query: string): { matches: boolean; media: string } =>
    reduced && query.includes("prefers-reduced-motion: reduce") ? { matches: true, media: query } : media(query);
  scope["matchMedia"] = own["matchMedia"] = matchMedia;
  // Boxes: the canvas and the list have the page's, every other connected element one small one.
  const box = (left: number, top: number, width: number, height: number): DOMRect =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() { return this; } }) as DOMRect;
  const boxOf = (element: Element): DOMRect =>
    !element.isConnected ? box(0, 0, 0, 0)
      : element.classList.contains("ws-canvas") ? box(300, 48, 1300, 852)
        : element.classList.contains("ws-side") ? box(0, 48, 300, 852) : box(310, 60, 40, 20);
  const prototype = window.Element.prototype as unknown as Record<string, unknown>;
  prototype["getBoundingClientRect"] = function (this: Element) { return boxOf(this); };
  prototype["getClientRects"] = function (this: Element) { return this.isConnected ? [boxOf(this)] : []; };
  prototype["animate"] = function () { return { cancel() {}, finished: Promise.resolve() }; };
  prototype["scrollIntoView"] = function () {};
  prototype["setPointerCapture"] = function (this: Element, id: number) { page.captured.set(id, this); };
  prototype["hasPointerCapture"] = function (this: Element, id: number) { return page.captured.get(id) === this; };
  prototype["releasePointerCapture"] = function (this: Element, id: number) { if (page.captured.get(id) === this) lose(page, id); };
  (window.SVGElement.prototype as unknown as Record<string, unknown>)["getScreenCTM"] = function (this: Element) {
    return this.isConnected ? matrix(1, 0, 0, 1, 310, 60) : null;
  };
  scope["DOMPoint"] = own["DOMPoint"] = Point;
  // A wheel event is a mouse event with a point (https://w3c.github.io/uievents/#interface-wheelevent), which
  // happy-dom's does not carry; the wheel zooms about that point.
  const Wheel = window.WheelEvent as unknown as new (type: string, init?: WheelEventInit) => Event;
  scope["WheelEvent"] = own["WheelEvent"] = class extends Wheel {
    constructor(type: string, init: WheelEventInit = {}) {
      super(type, init);
      Object.defineProperties(this, { clientX: { value: init.clientX ?? 0 }, clientY: { value: init.clientY ?? 0 } });
    }
  };
  const html = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  for (const name of ["showPopover", "hidePopover", "togglePopover"]) html[name] ??= function () {};
  const dialog = window.HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  dialog["showModal"] ??= function (this: Element) { this.setAttribute("open", ""); };
  // The painter's template (src/workspace/paint.ts pageParse, the only template the workspace makes) parses as XML.
  const document = window.document as unknown as Record<string, unknown>;
  const make = window.document.createElement.bind(window.document);
  document["createElement"] = (name: string, options?: ElementCreationOptions) => {
    if (name.toLowerCase() !== "template") return make(name, options);
    const template = { content: { firstChild: null as unknown } };
    Object.defineProperty(template, "innerHTML", {
      set(markup: string) {
        const parsed = new window.DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
        template.content.firstChild = window.document.importNode(parsed, true);
      },
    });
    return template;
  };
  page.root.className = "ws-session";
  window.document.body.append(page.root as unknown as Parameters<typeof window.document.body.append>[0]);
  return page;
}

/** A point as SVG maps it, for the drags that read a handle's screen matrix. */
class Point {
  constructor(readonly x = 0, readonly y = 0) {}
  matrixTransform(m: Matrix): Point { return new Point(m.a * this.x + m.c * this.y + m.e, m.b * this.x + m.d * this.y + m.f); }
}
interface Matrix { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number; inverse(): Matrix }
function matrix(a: number, b: number, c: number, d: number, e: number, f: number): Matrix {
  return { a, b, c, d, e, f, inverse() { const det = a * d - b * c; return matrix(d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det); } };
}

/**
 * Releasing capture, explicitly or implicitly after pointerup and pointercancel, fires lostpointercapture at the
 * element that held it (https://w3c.github.io/pointerevents/#implicit-release-of-pointer-capture).
 */
function lose(page: Page, id: number): void {
  const holder = page.captured.get(id);
  if (holder === undefined) return;
  page.captured.delete(id);
  holder.dispatchEvent(new PointerEvent("lostpointercapture", { bubbles: true, pointerId: id }));
}

// ------------------------------------------------------------------- driving it

/** A workspace running in a page of its own. */
interface Session {
  readonly app: App;
  readonly page: Page;
  /**
   * Sliders whose scrub the workspace ignored because a drag held their program, which it leaves where they were
   * moved to until the row is painted again (the record's issue scrub-under-drag); a repainted row has a new slider.
   */
  readonly ignored: WeakSet<Element>;
}

/** A page with the workspace started in it and `programs` added, each run and checked. */
async function session(programs: readonly (readonly [string, string])[], reduced = false): Promise<Session> {
  const page = openPage(reduced);
  const opened: Session = { app: start(page.root, bench), page, ignored: new WeakSet() };
  consistent(opened, "at the start");
  for (const [name, source] of programs) {
    opened.app.add(name, source);
    await settle();
    consistent(opened, `after adding ${name}`);
  }
  return opened;
}

async function close({ page }: Session): Promise<void> {
  await page.window.happyDOM.close();
}

/** Wait until the engine has answered everything asked of it and the answers are taken in. */
async function settle(): Promise<void> {
  for (let quiet = 0, turns = 0; quiet < 4; turns += 1) {
    assert.ok(turns < 20_000, "the engine never stopped being asked");
    await new Promise((done) => setImmediate(done));
    quiet = asking === 0 ? quiet + 1 : 0;
  }
}

/** Give the workspace the frames it asks for, `times` of them `ms` apart. */
function frames(page: Page, ms: number, times: number): void {
  for (let at = 0; at < times && page.frames.length > 0; at += 1) {
    clock += ms;
    for (const { callback } of page.frames.splice(0)) callback(clock);
  }
}

/** Step the workspace's clock until nothing moves. */
function idle(app: App): void {
  for (let turns = 0; app.step(16); turns += 1) assert.ok(turns < 3_000, "the workspace never came to rest");
}

/** A pointer event of `type` at client (x, y); a captured pointer's goes to the element holding it. */
function press(page: Page, type: string, target: Element, x: number, y: number, pointer: number): void {
  (page.captured.get(pointer) ?? target).dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, button: 0, pointerId: pointer, clientX: x, clientY: y,
  }));
  if (type === "pointerup" || type === "pointercancel") lose(page, pointer);
}

/** Press at (x, y), travel by (dx, dy) in two moves, and let go. */
function drag(page: Page, target: Element, x: number, y: number, dx: number, dy: number, pointer: number): void {
  press(page, "pointerdown", target, x, y, pointer);
  press(page, "pointermove", target, x + dx / 2, y + dy / 2, pointer);
  press(page, "pointermove", target, x + dx, y + dy, pointer);
  press(page, "pointerup", target, x + dx, y + dy, pointer);
}

const key = (target: EventTarget, name: string, init: KeyboardEventInit = {}): boolean =>
  target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: name, ...init }));
const click = (target: Element | null | undefined): void => { target?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); };
const canvasOf = (page: Page): HTMLElement => page.root.querySelector<HTMLElement>(".ws-canvas")!;
const openRow = (page: Page): HTMLElement => page.root.querySelector<HTMLElement>(".ws-card.ws-selected") ?? page.root;
const labelled = (page: Page, label: string, scope: ParentNode = page.root): HTMLElement | null =>
  scope.querySelector<HTMLElement>(`button[aria-label="${label}"]`);
const camera = (app: App): { x: number; y: number; scale: number } => ({ ...app.workspace.pan, scale: app.workspace.scale });

// ------------------------------------------------------------ what must hold

/** Where a program's transport says it is: its reading, how many places the slider has and which it is at. */
function readingOf(one: App["workspace"]["programs"][number]): { reads: string; positions: number; position: number } {
  const run = one.run;
  const positions = run === null ? 1 : one.grain === "frame" ? run.count : run.semantic.length;
  const position = run === null ? 0 : one.grain === "frame" ? one.cursor : drawingStep(run, one.cursor);
  return { reads: run === null ? (one.error === null ? "…" : "error") : `${position + 1} / ${positions}`, positions, position };
}

/** What holds after every action, whatever it was. */
function consistent({ app, page, ignored }: Session, where: string): void {
  const { pan, scale, programs, selected } = app.workspace;
  assert.ok([pan.x, pan.y, scale].every(Number.isFinite) && scale > 0, `${where}: the camera is at ${JSON.stringify(camera(app))}`);
  const world = page.root.querySelector<HTMLElement>(".ws-world")!;
  const drawnAt = /^translate\((\S+)px, (\S+)px\) scale\((\S+)\)$/.exec(world.style.transform)?.slice(1).map(Number);
  assert.deepEqual(drawnAt, [pan.x, pan.y, scale], `${where}: the world is not drawn at the camera`);
  const ruled = gridOf(scale);
  for (const [id, pixels] of [["ws-grid-fine", ruled.finePixels], ["ws-grid-major", ruled.majorPixels]] as const) {
    const pattern = page.root.querySelector(`#${id}`);
    assert.deepEqual([pattern?.getAttribute("width"), pattern?.getAttribute("patternTransform")],
      [pixels.toFixed(3), `translate(${pan.x} ${pan.y})`], `${where}: ${id} is not ruled for the camera`);
  }
  const ids = programs.map((one) => one.id);
  const rows = [...page.root.querySelectorAll<HTMLElement>(".ws-list > .ws-card")];
  assert.deepEqual(rows.map((row) => row.dataset["id"]), ids, `${where}: the rows are not the programs in order`);
  assert.deepEqual(rows.map((row) => row.querySelector(".ws-index")?.textContent), ids.map((_, at) => String(at + 1)),
    `${where}: the rows are not numbered from 1`);
  assert.deepEqual([...page.root.querySelectorAll<HTMLElement>(".ws-world > .ws-graph")].map((card) => card.dataset["id"]).sort(),
    [...ids].sort(), `${where}: the cards are not the programs`);
  assert.ok(selected === null || ids.includes(selected), `${where}: the selected program ${selected} is not on the plane`);
  assert.deepEqual(rows.filter((row) => row.classList.contains("ws-selected")).map((row) => row.dataset["id"]),
    selected === null ? [] : [selected], `${where}: the open row is not the selected program's`);
  assert.equal(page.root.querySelector<HTMLElement>(".ws-empty")!.hidden, ids.length > 0, `${where}: the empty canvas's message is wrong`);
  for (const one of programs) {
    if (one.run === null) continue;
    assert.ok(Number.isInteger(one.cursor) && one.cursor >= 0 && one.cursor < one.run.count,
      `${where}: ${one.id}'s cursor ${one.cursor} is outside its ${one.run.count} drawings`);
  }
  const shown = programs.find((one) => one.id === selected);
  const row = rows.find((each) => each.dataset["id"] === selected);
  if (shown === undefined || row === undefined) return;
  const { reads, positions, position } = readingOf(shown);
  const scrub = row.querySelector<HTMLInputElement>(".ws-scrub");
  assert.deepEqual(
    [row.querySelector(".ws-where")?.textContent, scrub?.max, scrub !== null && ignored.has(scrub) ? String(position) : scrub?.value,
      row.querySelector(".ws-play")?.getAttribute("aria-label")],
    [reads, String(positions - 1), String(position), shown.playing ? "Pause" : "Play"],
    `${where}: the open row's transport does not read where ${shown.id} is`);
}

// -------------------------------------------------------------------- scenarios

test("framing every opening example runs and draws each in well-formed markup", async () => {
  const opened = await session(OPENING);
  const { app, page } = opened;
  // Programs off screen wait to be reduced until they come into view, so bring them all in.
  click(labelled(page, "Frame everything"));
  await settle();
  idle(app);
  consistent(opened, "after framing everything");
  for (const one of app.workspace.programs) {
    assert.equal(one.error, null, `${one.name} failed`);
    assert.notEqual(one.run, null, `${one.name} has no run`);
    const painted = app.painted(one.id);
    assert.notEqual(painted, null, `${one.name} was never drawn`);
    const parsed = new page.window.DOMParser().parseFromString(painted!, "image/svg+xml");
    assert.equal(parsed.querySelector("parsererror"), null, `${one.name}'s drawing is not well-formed`);
  }
  await close(opened);
});

test("a press on the plane that travels pans it by exactly the drag, and one that does not leaves it", async () => {
  const opened = await session([["sum", "!(+ 1 2)"]]);
  const { app, page } = opened;
  idle(app);
  const before = { ...app.workspace.pan };
  drag(page, canvasOf(page), 900, 500, 2, 1, 1);
  assert.deepEqual(app.workspace.pan, before, "a press that travelled 2 pixels panned");
  drag(page, canvasOf(page), 900, 500, 60, 50, 2);
  assert.deepEqual(app.workspace.pan, { x: before.x + 60, y: before.y + 50 }, "the plane did not pan by the drag");
  consistent(opened, "after the pan");
  await close(opened);
});

test("removing a program while its graph is dragged ends the drag, so the plane pans again", async () => {
  const opened = await session([["kept", "!(+ 1 2)"], ["removed", "!(* 2 3)"]]);
  const { app, page } = opened;
  idle(app);
  const handle = page.root.querySelector('.ws-graph[data-id="p2"] .ws-graph-root');
  assert.ok(handle !== null, "the program draws no graph root to drag");
  press(page, "pointerdown", handle, 330, 70, 11);
  press(page, "pointermove", handle, 380, 120, 11);
  assert.equal(app.workspace.selected, "p2", "pressing the graph root did not select its program");
  click(labelled(page, "Remove program", openRow(page)));
  await settle();
  assert.deepEqual(app.workspace.programs.map((one) => one.id), ["p1"], "the program was not removed");
  const before = { ...app.workspace.pan };
  drag(page, canvasOf(page), 900, 500, 50, 0, 12);
  assert.deepEqual(app.workspace.pan, { x: before.x + 50, y: before.y }, "the removed program's drag still held the canvas");
  consistent(opened, "after the pan");
  await close(opened);
});

test("a camera move ends where it was going, with or without reduced motion", async () => {
  const ends: ReturnType<typeof camera>[] = [];
  for (const reduced of [false, true]) {
    const opened = await session([["first", "!(+ 1 2)"], ["second", "!(* 2 3)"]], reduced);
    const { app, page } = opened;
    idle(app);
    // The reader takes the camera, so nothing but the move asked for moves it.
    click(labelled(page, "Zoom in"));
    idle(app);
    const before = camera(app);
    // A press on a program's row, not on its buttons, asks for the program, which the camera frames whole.
    press(page, "pointerdown", page.root.querySelector('.ws-list > .ws-card[data-id="p2"]')!, 20, 20, 1);
    idle(app);
    assert.notDeepEqual(camera(app), before, "the press on the row did not move the camera");
    consistent(opened, `after the move${reduced ? " with reduced motion" : ""}`);
    ends.push(camera(app));
    await close(opened);
  }
  assert.deepEqual(ends[0], ends[1], "the eased move ended somewhere other than where reduced motion puts it");
});

test("a workspace put away stops playing and measuring and gives up its frames, and comes back where it was", async () => {
  const opened = await session([OPENING[0]!]);
  const { app, page } = opened;
  click(openRow(page).querySelector(".ws-play"));
  frames(page, 16, 5);
  assert.ok(app.workspace.programs.some((one) => one.playing), "Play did not play");
  const before = camera(app);
  app.setActive(false);
  assert.ok(app.workspace.programs.every((one) => !one.playing), "a program still plays");
  assert.equal(page.frames.length, 0, "the loop still asked for a frame");
  assert.equal(page.observers.size, 0, "the canvas is still measured");
  assert.equal(app.step(16), false, "a workspace put away still moved");
  consistent(opened, "put away");
  app.setActive(true);
  assert.deepEqual([...page.observers].map((one) => [...one.targets]), [[canvasOf(page)]], "the canvas is not measured again");
  assert.deepEqual(camera(app), before, "the camera moved while the workspace was away");
  consistent(opened, "brought back");
  await close(opened);
});

test("the settings dialog shows every setting, applies one, and lists a program's own bounds", async () => {
  const opened = await session([[
    "bounds",
    "!(add-atom &mettagrapher (= (setting evaluation max-steps) 42))\n!(+ 1 2)",
  ]]);
  const { app, page } = opened;
  await settle();
  const settingsButton = labelled(page, "Settings");
  assert.ok(settingsButton !== null, "the top bar has no Settings button");
  click(settingsButton);
  const dialog = page.root.querySelector<HTMLDialogElement>(".ws-settings");
  assert.ok(dialog !== null && dialog.open, "the Settings dialog did not open");
  assert.equal(
    dialog.querySelectorAll(".ws-setting").length,
    SETTING_CATALOG.length,
    "the dialog does not show every setting",
  );
  assert.match(
    dialog.querySelector(".ws-settings-own")?.textContent ?? "",
    /evaluation max-steps = 42/,
    "the program's own evaluation bound is not shown",
  );
  // One change, made the way a reader makes it, and applied.
  const input = dialog.querySelector<HTMLInputElement>(
    '.ws-setting[data-path="animation morph-ms"] input[type="number"]',
  );
  assert.ok(input !== null, "the dialog has no morph-ms control");
  input.value = "900";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  const apply = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Apply");
  assert.equal(apply?.disabled, false, "a valid change cannot be applied");
  click(apply);
  await settle();
  assert.equal(dialog.open, false, "Apply did not close the dialog");
  assert.equal(app.settings.morphMs, 900, "the applied value is not the workspace's");
  assert.equal(app.settings.holdMs, DEFAULT_GRAPHER_SETTINGS.holdMs, "another setting changed too");
  consistent(opened, "after applying a setting");
  await close(opened);
});

test("the settings dialog refuses what the engine refuses, and cancelling changes nothing", async () => {
  const opened = await session([["sum", "!(+ 1 2)"]]);
  const { app, page } = opened;
  await settle();
  click(labelled(page, "Settings"));
  const dialog = page.root.querySelector<HTMLDialogElement>(".ws-settings");
  assert.ok(dialog !== null && dialog.open, "the Settings dialog did not open");
  const input = dialog.querySelector<HTMLInputElement>(
    '.ws-setting[data-path="output width"] input[type="number"]',
  );
  assert.ok(input !== null, "the dialog has no width control");
  input.value = "9999";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  const apply = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Apply");
  assert.equal(apply?.disabled, true, "a refused value can be applied");
  assert.match(
    dialog.querySelector(".ws-settings-error")?.textContent ?? "",
    /width/,
    "the refusal does not name the setting",
  );
  click([...dialog.querySelectorAll("button")].find((button) => button.textContent === "Cancel"));
  assert.equal(dialog.open, false, "Cancel did not close the dialog");
  assert.equal(app.settings.width, DEFAULT_GRAPHER_SETTINGS.width, "Cancel changed a setting");
  await close(opened);
});

test("the playback loop setting is what continuous playback obeys", async () => {
  const opened = await session([["sum", "!(+ 1 2)"]]);
  const { app, page } = opened;
  await settle();
  const setLoop = (loop: boolean): void => {
    click(labelled(page, "Settings"));
    const dialog = page.root.querySelector<HTMLDialogElement>(".ws-settings");
    assert.ok(dialog !== null && dialog.open, "the Settings dialog did not open");
    const select = dialog.querySelector<HTMLSelectElement>(
      '.ws-setting[data-path="playback loop"] select',
    );
    assert.ok(select !== null, "the dialog has no loop control");
    select.value = String(loop);
    select.dispatchEvent(new Event("change", { bubbles: true }));
    click([...dialog.querySelectorAll("button")].find((button) => button.textContent === "Apply"));
    assert.equal(app.settings.loop, loop, "the loop setting was not applied");
  };
  const one = app.workspace.programs[0]!;
  setLoop(true);
  click(openRow(page).querySelector(".ws-play"));
  assert.equal(one.playing, true, "Play did not start");
  app.step(1_000_000_000);
  assert.equal(one.playing, true, "with looping on, playback stopped");
  setLoop(false);
  app.step(1_000_000_000);
  assert.equal(one.playing, false, "with looping off, playback did not stop");
  assert.equal(one.cursor, one.run!.count - 1, "playback did not stop on the last drawing");
  await close(opened);
});

// ---------------------------------------------------------------- random walks

/** One thing a reader does, run and then checked. */
class Act {
  constructor(private readonly name: string, private readonly act: (at: Session) => unknown) {}
  async run(at: Session, step: number): Promise<void> {
    await this.act(at);
    await settle();
    consistent(at, `step ${step}, ${this.name}`);
  }
  toString(): string { return this.name; }
}

const nth = <T>(list: readonly T[], n: number): T | undefined => list.length === 0 ? undefined : list[n % list.length];
const all = (page: Page, selector: string): HTMLElement[] => [...page.root.querySelectorAll<HTMLElement>(selector)];
const grain = (page: Page, text: string): HTMLElement | undefined => all(page, ".ws-card.ws-selected .ws-grain").find((one) => one.textContent === text);

/** Every action a walk picks from, each as likely as any other. */
const ACTS: fc.Arbitrary<Act>[] = [
  ...[
    new Act("step 16 ms", ({ app }) => app.step(16)),
    new Act("step 250 ms", ({ app }) => app.step(250)),
    new Act("30 frames", ({ page }) => frames(page, 16, 30)),
    new Act("play or pause", ({ page }) => click(openRow(page).querySelector(".ws-play"))),
    new Act("on one", ({ page }) => click(labelled(page, "On one", openRow(page)))),
    new Act("back one", ({ page }) => click(labelled(page, "Back one", openRow(page)))),
    new Act("blocks", ({ page }) => click(grain(page, "Blocks"))),
    new Act("graph", ({ page }) => click(grain(page, "Graph"))),
    new Act("frames grain", ({ page }) => click(grain(page, "Frames"))),
    new Act("steps grain", ({ page }) => click(grain(page, "Steps"))),
    new Act("speed", ({ page }) => {
      const speed = openRow(page).querySelector<HTMLInputElement>(".ws-speed");
      if (speed !== null) { speed.value = "2.5"; speed.dispatchEvent(new Event("input", { bubbles: true })); }
    }),
    new Act("follow", ({ page }) => click(openRow(page).querySelector(".ws-line .ws-icon"))),
    new Act("zoom in", ({ page }) => click(labelled(page, "Zoom in"))),
    new Act("zoom out", ({ page }) => click(labelled(page, "Zoom out"))),
    new Act("lay out", ({ page }) => click(labelled(page, "Lay the programs out in rows"))),
    new Act("frame all", ({ page }) => click(labelled(page, "Frame everything"))),
    new Act("hide the list", ({ page }) => click(labelled(page, "Hide the list"))),
    new Act("show the list", ({ page }) => click(labelled(page, "Show the list"))),
    new Act("pan", ({ page }) => drag(page, canvasOf(page), 800, 400, 60, 50, 7)),
    new Act("press the plane", ({ page }) => drag(page, canvasOf(page), 900, 500, 0, 0, 8)),
    new Act("cancel a pan", ({ page }) => {
      press(page, "pointerdown", canvasOf(page), 800, 400, 9);
      press(page, "pointermove", canvasOf(page), 850, 400, 9);
      press(page, "pointercancel", canvasOf(page), 850, 400, 9);
    }),
    new Act("drop", ({ page }) => press(page, "pointerup", canvasOf(page), 420, 160, 11)),
    new Act("escape", ({ page }) => key(page.window.document as unknown as EventTarget, "Escape")),
    new Act("blur", ({ page }) => page.window.dispatchEvent(new page.window.Event("blur"))),
    new Act("grip", ({ page }) => {
      const grip = page.root.querySelector(".ws-grip");
      if (grip !== null) { key(grip, "ArrowRight"); drag(page, grip, 300, 300, 40, 0, 13); }
    }),
    new Act("resize", ({ page }) => {
      for (const observer of [...page.observers]) {
        observer.callback([...observer.targets].map((target) => ({ target }) as unknown as ResizeObserverEntry), observer as unknown as ResizeObserver);
      }
    }),
    new Act("type into the source", ({ page }) => {
      const field = openRow(page).querySelector<HTMLTextAreaElement>(".ws-source");
      if (field === null) return;
      field.value = `${field.value}\n!(+ 2 3)`;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }),
    new Act("format", ({ page }) => {
      const field = openRow(page).querySelector(".ws-source");
      if (field !== null) key(field, "F", { shiftKey: true, altKey: true, code: "KeyF" });
    }),
    new Act("rename", ({ page }) => {
      const name = openRow(page).querySelector<HTMLInputElement>(".ws-name");
      if (name !== null) { name.value = `${name.value}!`; name.dispatchEvent(new Event("input", { bubbles: true })); }
    }),
    new Act("new program", ({ page }) => click(labelled(page, "New program"))),
    new Act("remove", ({ page }) => click(labelled(page, "Remove program", openRow(page)))),
    new Act("share", ({ page }) => click(openRow(page).querySelector(".ws-share"))),
    new Act("help", ({ page }) => click(page.root.querySelector(".ws-help"))),
    new Act("guide on", ({ page }) => click(page.root.querySelector(".ws-guide .ws-primary"))),
    new Act("close the guide", ({ page }) => click(page.root.querySelector(".ws-guide .ws-guide-close"))),
    new Act("press outside the guide", ({ page }) => press(page, "pointerdown", canvasOf(page), 1000, 600, 14)),
    new Act("put away", ({ app }) => app.setActive(false)),
    new Act("bring back", ({ app }) => app.setActive(true)),
  ].map((act) => fc.constant(act)),
  fc.nat(99).map((n) => new Act(`scrub to ${n}%`, ({ app, page, ignored }) => {
    const scrub = openRow(page).querySelector<HTMLInputElement>(".ws-scrub");
    const shown = app.workspace.programs.find((one) => one.id === app.workspace.selected);
    if (scrub === null || shown === undefined) return;
    const cursor = shown.cursor;
    scrub.value = String(Math.floor((Number(scrub.max) * n) / 100));
    scrub.dispatchEvent(new Event("input", { bubbles: true }));
    // The workspace ignored the scrub when the cursor stayed and the slider is not where the program is.
    if (shown.cursor === cursor && scrub.value !== String(readingOf(shown).position)) ignored.add(scrub);
  })),
  fc.nat(99).map((n) => new Act(`select row ${n}`, ({ page }) => {
    const row = nth(all(page, ".ws-list > .ws-card"), n);
    if (row !== undefined) press(page, "pointerdown", row, 20, 20, 3);
  })),
  fc.nat(99).map((n) => new Act(`press row button ${n}`, ({ page }) => {
    const button = nth(all(page, ".ws-card.ws-selected .ws-transport button"), n);
    if (button !== undefined) press(page, "pointerdown", button, 20, 20, 4);
  })),
  fc.nat(99).map((n) => new Act(`enter on row ${n}`, ({ page }) => {
    const row = nth(all(page, ".ws-list > .ws-card"), n);
    if (row !== undefined) key(row, "Enter");
  })),
  fc.nat(99).map((n) => new Act(`gutter ${n}`, ({ page }) => click(nth(all(page, ".ws-gutter"), n)))),
  fc.boolean().map((inward) => new Act(`wheel ${inward ? "in" : "out"}`, ({ page }) => {
    canvasOf(page).dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: inward ? -120 : 120, clientX: 700, clientY: 400 }));
  })),
  fc.nat(99).map((n) => new Act(`drag graph root ${n}`, ({ page }) => {
    const handle = nth(all(page, ".ws-graph-root"), n);
    if (handle === undefined) return;
    press(page, "pointerdown", handle, 330, 70, 11);
    press(page, "pointermove", handle, 380, 120, 11);
    press(page, "pointermove", handle, 420, 160, 11);
  })),
  fc.nat(99).map((n) => new Act(`drag space ${n}`, ({ page }) => {
    const handle = nth(all(page, ".ws-space-handle"), n);
    if (handle !== undefined) drag(page, handle, 330, 70, 30, 20, 12);
  })),
  fc.nat(99).map((n) => new Act(`nudge graph root ${n}`, ({ page }) => {
    const handle = nth(all(page, ".ws-graph-root"), n);
    if (handle !== undefined) key(handle, "ArrowRight");
  })),
  fc.nat(99).map((n) => new Act(`nudge space ${n}`, ({ page }) => {
    const handle = nth(all(page, ".ws-space-handle"), n);
    if (handle !== undefined) key(handle, "ArrowDown");
  })),
];

for (const seed of SEEDS) {
  test(`seed ${seed}: a random walk keeps the workspace consistent after every action`, async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.oneof(...ACTS), { minLength: WALK, maxLength: WALK }), async (walk) => {
      const opened = await session(OPENING.slice(0, 2));
      try {
        for (const [step, act] of walk.entries()) await act.run(opened, step);
      } finally {
        await close(opened);
      }
    }), { seed, numRuns: 1, endOnFailure: true, includeErrorInReport: true });
  });
}
