/**
 * Purpose: the workspace itself -- a canvas of programs, each with its own
 *   transport, and a sidebar that edits them. `start` makes it from the parts
 *   under src/workspace/app/, one per concern, over one context
 *   (src/workspace/app/workbench.ts `Workbench`).
 * Assumes: a DOM, and a `Bench` that can turn source into the states a
 *   reduction settles through. The reducer is a parameter rather than an import
 *   so that the workspace is the same whether the engine is in the page or
 *   behind a request [source 2026-10-01T00:52:27+10:00: src/workspace/app.ts
 *   `start`, which takes the `Bench` and puts it on the context].
 * Guarantees: every part is made before any part attaches, and the parts attach
 *   in the order their statements have to run: shell, settings, editing,
 *   camera, input, loop; the other parts have nothing to attach [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app.ts `start`].
 * Fails when: a part calls another part while it is being made, in
 *   `create<Part>` itself rather than in its `attach` or later: the other part
 *   may not be on the context yet, and the call throws a TypeError [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app.ts `start`, which sets each
 *   part on the context as it makes it].
 */

import type { Bench } from "./service.js";
export type { Bench } from "./service.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import { only } from "./dom.js";
import type { Grain, Workspace } from "./model.js";
import type { Nudge } from "./nudge.js";
import { serialize } from "../markup.js";
import { clearCosts, costs, type Costs } from "./cost.js";
import { createShell } from "./app/shell.js";
import { createSettings } from "./app/settings.js";
import { createSidebar } from "./app/sidebar.js";
import { createPrograms } from "./app/programs.js";
import { createDrawing } from "./app/drawing.js";
import { createTransfers } from "./app/transfers.js";
import { createSource } from "./app/source.js";
import { createTransport } from "./app/transport.js";
import { createEditing } from "./app/editing.js";
import { createCamera } from "./app/camera.js";
import { createInput } from "./app/input.js";
import { createLoop } from "./app/loop.js";
import type { Workbench, Card } from "./app/workbench.js";

export interface App {
  /** Suspend background work and gestures when another workspace is selected. */
  setActive(active: boolean): void;
  /** Put a program on the canvas. Answers its id. */
  add(name: string, source: string): string;
  /** The workspace, for a test or an export to read. */
  readonly workspace: Workspace;
  /** The policy every drawing and reduction in this workspace is made with. */
  readonly settings: GrapherSettings;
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
  /**
   * Resolves once a program's run is laid out as blocks, asking the worker for
   * it if it is not, as a check waits for a run: a card shown as blocks says
   * so until then.
   */
  blocksLaidOut(id: string): Promise<void>;
}

export function start(root: HTMLElement, bench: Bench, settings?: GrapherSettings): App {
  // The context the parts are made with. start() sets the fields it owns, then makes every part before any
  // attaches, so a part reaches another only once all exist; each part then attaches in turn, setting its own.
  const ctx = {} as { -readonly [K in keyof Workbench]: Workbench[K] };
  ctx.root = root;
  ctx.bench = bench;
  ctx.law = settings ?? DEFAULT_GRAPHER_SETTINGS;
  ctx.settingsRevision = 0;

  ctx.workspace = { programs: [], pan: { x: 0, y: 0 }, scale: 1, selected: null };
  ctx.cards = new Map<string, Card>();
  ctx.active = true;
  ctx.activation = 0;
  ctx.cancelInputs = new Set<() => void>();
  ctx.spent = costs();
  ctx.painters = new WeakMap<Element, () => void>();

  ctx.touched = false;

  ctx.shell = createShell(ctx);
  ctx.settings = createSettings(ctx);
  ctx.sidebar = createSidebar(ctx);
  ctx.programs = createPrograms(ctx);
  ctx.drawing = createDrawing(ctx);
  ctx.transfers = createTransfers(ctx);
  ctx.source = createSource(ctx);
  ctx.transport = createTransport(ctx);
  ctx.editing = createEditing(ctx);
  ctx.camera = createCamera(ctx);
  ctx.input = createInput(ctx);
  ctx.loop = createLoop(ctx);

  ctx.shell.attach();
  ctx.settings.attach();
  ctx.editing.attach();
  ctx.camera.attach();
  ctx.input.attach();
  ctx.loop.attach();

  const api: App = {
    setActive: ctx.loop.setActive,
    add: ctx.programs.add,
    workspace: ctx.workspace,
    get settings() { return ctx.law; },
    costs: ctx.spent,
    clearCosts: () => clearCosts(ctx.spent),
    step: ctx.loop.advance,
    moved: (id) => ctx.programs.find(id).nudges,
    painted: (id) => {
      const drawn = ctx.programs.find(id).painted;
      return drawn === null ? null : serialize(drawn);
    },
    blocksLaidOut: (id) => ctx.drawing.layOutBlocks(ctx.programs.find(id)),
  };
  return api;
}

export { only };
export type { Grain };
