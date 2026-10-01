/**
 * Purpose: present a deck of reductions in a browser, a slide per program: each
 *   press plays one reduction step's transition as the workspace plays it and
 *   holds on the settled state, in the graph lane, the block lane or both side
 *   by side.
 * Assumes: the deck is what `deckOf` in src/present-deck.ts made, carried as a
 *   `pack` packet and read back with `readDeck` (src/workspace/codec.ts), and
 *   the page holds the faces its drawings are set in (`deckPage`). A slide's
 *   layout was made by `layoutOf` with that slide's own settings.
 * Guarantees: stepping is the workspace's own playhead, `beginStep` and
 *   `advanceStep` in src/workspace/model.ts, over the run's recorded drawings,
 *   and each lane is drawn by the workspace's `drawingMarkupOf` and
 *   `blockMarkupAt` through the run's own camera and painted with its keyed
 *   `painter`, so a deck draws what the workspace draws [tested
 *   2026-10-01T00:01:34+10:00: test/present.test.ts, a deck read back from
 *   its packet against the package's own drawings in both lanes; tested
 *   2026-10-01T00:02:18+10:00: tools/present-check.mjs in Chrome over
 *   file://]. A press past a slide's last settled state opens the
 *   next slide on its opening state, a press back from a slide's opening
 *   state shows the previous slide's last state, and neither passes either
 *   end of the deck (`pressed`) [tested 2026-10-01T00:01:34+10:00: test/present.test.ts,
 *   generated decks walked forwards and back]. The place is kept in the
 *   address's fragment as slide/step, so reloading keeps it.
 * Owns resources: the listeners it adds and the animation frame it asks for,
 *   both released by `close`.
 * Decides: the keys, after reveal.js's keyboard controller, whose bindings a
 *   presentation clicker is made to send: next on N, PageDown, Right, Down,
 *   Space and Enter; back on P, PageUp, Left, Up, Shift+Space and Backspace;
 *   Home and End for the deck's first and last slide; B, V, period, colon,
 *   semicolon and slash to black the screen, the last being a Logitech
 *   presenter's black-screen button; F for full screen; ? for the keys
 *   [source 2026-09-30T23:46:04+10:00:
 *   https://github.com/hakimel/reveal.js/blob/f8c9ec3bb3b288e061b166fba5e4975920dd5cd4/js/controllers/keyboard.js#L264-L380].
 *   Added here: 1, 2 and 3 for the graph lane, the block lane and both, and
 *   Shift with Left or Right for the slide's opening and last state.
 */

import type { ReaderClass } from "./analysis.js";
import { CANVAS_BG, learnHeads, learnTokens } from "./color.js";
import { OUTPUT_VIEWS, type GrapherSettings, type OutputView } from "./settings.js";
import { unpack, type Packet } from "./workspace/codec.js";
import {
  advanceStep,
  beginStep,
  drawingStep,
  program,
  stepDrawing,
  type Program,
  type RunData,
  type StepMotion,
} from "./workspace/model.js";
import { pageParse, painter } from "./workspace/paint.js";
import { blockMarkupAt, drawingMarkupOf, drawingSize, restoreRun } from "./workspace/run.js";

/** One program of a deck: what it is called, the settings it draws with, and its run laid out. */
export interface Slide {
  readonly name: string;
  readonly settings: GrapherSettings;
  readonly layout: RunData;
}

/** Programs to present in order, with what the engine taught the palette and the view to open in. */
export interface Deck {
  readonly title: string;
  readonly view: OutputView;
  readonly heads: readonly (readonly [string, string])[];
  readonly tokens: readonly ReaderClass[];
  readonly slides: readonly Slide[];
}

/** Where a deck is: which slide, and which drawing of that slide's run. */
export interface Place {
  readonly slide: number;
  readonly cursor: number;
}

/** What one press does from a settled place. */
export type Press =
  | { readonly kind: "step" }
  | { readonly kind: "slide"; readonly place: Place }
  | { readonly kind: "none" };

/**
 * What a press does from `place`, given each slide's last drawing: a step
 * within the slide while there is one that way, otherwise the next slide's
 * opening or the previous slide's last drawing, and nothing past either end of
 * the deck. Total over any place inside the deck.
 */
export function pressed(lasts: readonly number[], place: Place, by: -1 | 1): Press {
  const last = lasts[place.slide]!;
  if (by > 0 ? place.cursor < last : place.cursor > 0) return { kind: "step" };
  const slide = place.slide + by;
  if (slide < 0 || slide >= lasts.length) return { kind: "none" };
  return { kind: "slide", place: { slide, cursor: by > 0 ? 0 : lasts[slide]! } };
}

/** The lanes a view draws, left to right. */
export function lanesOf(view: OutputView): readonly ("graph" | "blocks")[] {
  return view === "side-by-side" ? ["graph", "blocks"] : [view];
}

/** A deck read back from the packet `deckPage` embeds. */
export function readDeck(packet: Packet): Deck {
  const deck = unpack(packet) as Deck;
  if (!Array.isArray(deck?.slides) || deck.slides.length === 0) throw new RangeError("a deck holds at least one slide");
  if (!(OUTPUT_VIEWS as readonly string[]).includes(deck.view)) throw new RangeError(`a deck's view is one of ${OUTPUT_VIEWS.join(", ")}`);
  return deck;
}

/** What a presented deck can be asked and told, which its keys and a script share. */
export interface DeckControl {
  /** Where it is: the slide, the drawing, the settled step as the workspace numbers it, and whether it is moving. */
  readonly where: () => Place & { readonly step: number; readonly steps: number; readonly moving: boolean; readonly view: OutputView };
  readonly press: (by: -1 | 1) => void;
  readonly go: (place: Place) => void;
  readonly show: (view: OutputView) => void;
  readonly close: () => void;
}

const DECK_STYLE = `
.deck { position: fixed; inset: 0; display: grid; grid-template-rows: 1fr auto; background: ${CANVAS_BG};
  color: #e6edf3; font: 14px/1.4 system-ui, sans-serif; user-select: none; }
.deck-stage { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; padding: 18px; min-height: 0; cursor: pointer; }
.deck-lane { min-width: 0; min-height: 0; display: grid; }
.deck-lane > svg { width: 100%; height: 100%; }
.deck-footer { display: flex; justify-content: space-between; align-items: baseline; gap: 18px; padding: 8px 18px 12px;
  color: #8b949e; font-variant-numeric: tabular-nums; }
.deck-name { color: #e6edf3; font-weight: 600; }
.deck-black { position: fixed; inset: 0; background: #000; }
.deck-help { position: fixed; right: 18px; bottom: 44px; background: #161b22; border: 1px solid #30363d;
  border-radius: 8px; padding: 12px 16px; line-height: 1.7; }
.deck-help kbd { font: 12px ui-monospace, monospace; background: #21262d; border: 1px solid #30363d;
  border-radius: 4px; padding: 1px 5px; }
`;

const HELP: readonly (readonly [string, string])[] = [
  ["→ Space PageDown N", "next step, then the next program"],
  ["← PageUp P", "the step before"],
  ["Shift ← / Shift →", "this program's first and last state"],
  ["Home / End", "the first and the last program"],
  ["1 2 3", "graph, blocks, both side by side"],
  ["B or .", "black screen"],
  ["F", "full screen"],
];

/** The place a fragment `#slide/step` names, both counted from one, or null for any other fragment. */
function placeOf(hash: string, programs: readonly Program[]): Place | null {
  const said = /^#(\d+)\/(\d+)$/.exec(hash);
  if (said === null) return null;
  const slide = Number(said[1]) - 1;
  const run = programs[slide]?.run;
  if (run === undefined || run === null) return null;
  return { slide, cursor: stepDrawing(run, Number(said[2]) - 1) };
}

/**
 * Present a deck in `root`: draw its first slide, or the place the address
 * names, and step through it on the keys, a click (Shift for back) and the
 * returned control.
 * Time: one drawing per animation frame while a step plays, each the
 * workspace's own cost for that lane; nothing is drawn while the deck holds.
 */
export function presentDeck(root: HTMLElement, deck: Deck, reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches): DeckControl {
  learnHeads(deck.heads);
  learnTokens(deck.tokens);
  const programs = deck.slides.map((slide, index) => {
    const one = program(`slide-${index}`, slide.name, "", { x: 0, y: 0 });
    one.run = restoreRun(slide.layout);
    return one;
  });
  const lasts = programs.map((one) => one.run!.count - 1);
  const document = root.ownerDocument;
  const style = document.createElement("style");
  style.textContent = DECK_STYLE;
  document.head.append(style);
  document.title = deck.title;
  const make = (tag: string, name: string): HTMLElement => Object.assign(document.createElement(tag), { className: name });
  const frame = make("div", "deck"), stage = make("div", "deck-stage"), footer = make("footer", "deck-footer");
  const title = make("span", "deck-title"), name = make("span", "deck-name"), where = make("span", "deck-where");
  const black = make("div", "deck-black"), help = make("div", "deck-help");
  black.hidden = true;
  help.hidden = true;
  for (const [keys, does] of HELP) {
    const row = document.createElement("div");
    row.append(...keys.split(" ").map((key) => Object.assign(document.createElement("kbd"), { textContent: key })), ` ${does}`);
    help.append(row);
  }
  title.textContent = deck.title;
  footer.append(title, name, where);
  frame.append(stage, footer);
  root.append(frame, black, help);

  const paint = painter(pageParse(document));
  let view: OutputView = deck.view;
  let slide = 0;
  let motion: StepMotion | null = null;
  let requested = 0, last = 0;
  let lanes: HTMLElement[] = [];

  /**
   * Make one host per lane the view draws, in the stage, each as wide as its
   * drawing is for the height they share: a run's drawing keeps one size
   * through the run (`drawingSize`), so lanes side by side are drawn at one
   * height rather than one width, where the wider graph lane came out smaller.
   */
  function layLanes(): void {
    lanes = lanesOf(view).map((lane) => {
      const host = make("div", "deck-lane");
      host.dataset["lane"] = lane;
      return host;
    });
    const run = programs[slide]!.run!, settings = deck.slides[slide]!.settings;
    stage.style.gridTemplateColumns = lanesOf(view)
      .map((lane) => drawingSize(run, lane, settings))
      .map(({ width, height }) => `minmax(0, ${width / height}fr)`)
      .join(" ");
    stage.replaceChildren(...lanes);
  }

  /** Draw the current slide at its cursor in every lane, and say where it is. */
  function draw(): void {
    const one = programs[slide]!, run = one.run!, settings = deck.slides[slide]!.settings;
    lanesOf(view).forEach((lane, index) => {
      const prefix = `deck-${slide}-${lane}-`;
      paint(lanes[index]!, lane === "blocks"
        ? blockMarkupAt(run, one.cursor, settings, "none", undefined, "run", prefix)
        : drawingMarkupOf(run, one.cursor, settings, prefix, settings.activationGlow, "none", new Map(), "run"));
    });
    name.textContent = one.name;
    where.textContent = `step ${drawingStep(run, one.cursor) + 1} / ${run.semantic.length}  ·  ${slide + 1} / ${programs.length}`;
  }

  /** Keep the settled place in the address, so a reload opens on it. */
  function remember(): void {
    const one = programs[slide]!;
    const hash = `#${slide + 1}/${drawingStep(one.run!, one.cursor) + 1}`;
    if (document.defaultView !== null && document.defaultView.location.hash !== hash) document.defaultView.history.replaceState(null, "", hash);
  }

  function tick(now: number): void {
    const one = programs[slide]!;
    if (motion !== null) {
      const moved = advanceStep(motion, now - last, one.speed, reducedMotion);
      one.cursor = moved.cursor;
      motion = moved.motion;
      one.playing = motion !== null;
    }
    last = now;
    draw();
    requested = motion === null ? 0 : requestAnimationFrame(tick);
    if (motion === null) remember();
  }

  function play(): void {
    if (requested !== 0) return;
    last = performance.now();
    requested = requestAnimationFrame(tick);
  }

  function go(place: Place): void {
    if (requested !== 0) cancelAnimationFrame(requested);
    requested = 0;
    motion = null;
    const from = slide;
    slide = Math.max(0, Math.min(programs.length - 1, place.slide));
    const one = programs[slide]!;
    one.playing = false;
    one.cursor = Math.max(0, Math.min(lasts[slide]!, place.cursor));
    if (slide !== from || lanes.length === 0) layLanes();
    draw();
    remember();
  }

  function press(by: -1 | 1): void {
    const one = programs[slide]!;
    const decided = pressed(lasts, { slide, cursor: motion?.to ?? one.cursor }, by);
    if (decided.kind === "none") return;
    if (decided.kind === "slide") return go(decided.place);
    const next = beginStep(one, by, motion, reducedMotion);
    one.cursor = next.cursor;
    motion = next.motion;
    one.playing = motion !== null;
    if (motion === null) {
      draw();
      remember();
    } else play();
  }

  function show(next: OutputView): void {
    view = next;
    layLanes();
    draw();
  }

  const keys = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    let handled = true;
    if (key === "?") help.hidden = !help.hidden;
    else if (key === "Escape") { help.hidden = true; black.hidden = true; }
    else if (["b", "B", "v", "V", ".", ":", ";", "/"].includes(key)) black.hidden = !black.hidden;
    else if (key === "f" || key === "F") {
      if (document.fullscreenElement === null) void document.documentElement.requestFullscreen?.();
      else void document.exitFullscreen?.();
    } else if (key === "1" || key === "2" || key === "3") show((["graph", "blocks", "side-by-side"] as const)[Number(key) - 1]!);
    else if (key === "Home") go({ slide: 0, cursor: 0 });
    else if (key === "End") go({ slide: programs.length - 1, cursor: lasts[programs.length - 1]! });
    else if (event.shiftKey && key === "ArrowLeft") go({ slide, cursor: 0 });
    else if (event.shiftKey && key === "ArrowRight") go({ slide, cursor: lasts[slide]! });
    else if (event.shiftKey && key === " ") press(-1);
    else if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n", "N"].includes(key)) press(1);
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p", "P"].includes(key)) press(-1);
    else handled = false;
    if (handled) event.preventDefault();
  };
  const clicked = (event: MouseEvent): void => press(event.shiftKey ? -1 : 1);
  const addressed = (): void => {
    const place = placeOf(document.defaultView?.location.hash ?? "", programs);
    if (place !== null && (place.slide !== slide || place.cursor !== programs[slide]!.cursor)) go(place);
  };
  document.addEventListener("keydown", keys);
  stage.addEventListener("click", clicked);
  document.defaultView?.addEventListener("hashchange", addressed);

  go(placeOf(document.defaultView?.location.hash ?? "", programs) ?? { slide: 0, cursor: 0 });

  return {
    where: () => {
      const one = programs[slide]!, run = one.run!;
      return { slide, cursor: one.cursor, step: drawingStep(run, one.cursor) + 1, steps: run.semantic.length, moving: motion !== null, view };
    },
    press,
    go,
    show,
    close: () => {
      if (requested !== 0) cancelAnimationFrame(requested);
      requested = 0;
      document.removeEventListener("keydown", keys);
      stage.removeEventListener("click", clicked);
      document.defaultView?.removeEventListener("hashchange", addressed);
      frame.remove();
      black.remove();
      help.remove();
      style.remove();
    },
  };
}
