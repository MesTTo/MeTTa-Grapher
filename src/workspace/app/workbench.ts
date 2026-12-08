/**
 * Purpose: what the workspace's parts share: the context `start` makes them
 *   with, holding the state more than one part reads and each part's functions,
 *   and the card each program keeps its drawing and its row in.
 * Assumes: a field a part's `attach` sets is unset until that part has
 *   attached, so nothing that runs while an earlier part attaches reads it; the
 *   parts attach in the order their statements have to run [source
 *   2026-10-01T00:53:42+10:00: src/workspace/app.ts `start`].
 * Guarantees: each field a part sets is set by that part alone, which the field
 *   names; `law` and `settingsRevision` are set by `start` and changed by
 *   `createSettings`; every other field is set by `start` alone and is
 *   `readonly` [tested 2026-10-01T01:27:45+10:00: ai-tmp/ai-split-app.mjs,
 *   which resolves every write with the TypeScript checker and refuses a field
 *   two parts set].
 */

import type { Bench, Result } from "../service.js";
import type { GrapherSettings } from "../../settings.js";
import type { Program, Run, StepMotion, Workspace } from "../model.js";
import type { Nudge } from "../nudge.js";
import type { Markup } from "../../markup.js";
import type { SpaceOffset } from "../../space-placement.js";
import type { Wobble } from "../spring.js";
import type { Costs } from "../cost.js";
import type { ExportPanel } from "../export-panel.js";
import type { Gesture } from "./input.js";
import type { Settings } from "./settings.js";
import type { Shell } from "./shell.js";
import type { Sidebar } from "./sidebar.js";
import type { Programs } from "./programs.js";
import type { Drawing } from "./drawing.js";
import type { Transfers } from "./transfers.js";
import type { Source } from "./source.js";
import type { Transport } from "./transport.js";
import type { Editing } from "./editing.js";
import type { Camera } from "./camera.js";
import type { Input } from "./input.js";
import type { Loop } from "./loop.js";

/** One element's marks for one drawing: the attributes set, with the values they replaced, the classes added and the key handler. */
interface Mark {
  readonly node: Element;
  readonly attributes: readonly (readonly [string, string | null])[];
  readonly classes: readonly string[];
  readonly keydown: ((event: KeyboardEvent) => void) | null;
}

export interface Card {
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
  /**
   * Which drawing is on screen, so an unchanged one is not rewritten, or what
   * stands in for one: -1 nothing yet, -2 the notice that the program is being
   * evaluated, -3 the notice that its blocks are being laid out.
   */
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
  /**
   * The settings the program's run resolved, and the base they were resolved
   * over, so the settings panel can show what the program states for itself;
   * null before it has run.
   */
  resolved: { readonly settings: GrapherSettings; readonly base: GrapherSettings } | null;
  returning: { elapsed: number; readonly automatic: boolean; readonly nudges: ReadonlyMap<string, Nudge>; readonly cells: ReadonlyMap<string, SpaceOffset> } | null;
  placed: Run | null;
  /**
   * Whether the run this card is waiting for answers the reader's edit of its
   * source: it arrives stopped, at its final state, so the edit's result is
   * what the reader sees; Play replays it from the start.
   */
  edited: boolean;
}

/**
 * The context every part is made with: the state more than one part reads, and each part's functions.
 * start() sets the fields it owns before the parts are made; a part sets its own fields as it attaches.
 */
export interface Workbench {
  /** The element the workspace is built in. */
  readonly root: HTMLElement;
  /** What reduces, formats, reads and edits programs: the engine, in the page or behind a worker. */
  readonly bench: Bench;
  /**
   * The grapher's settings, which every drawing and reduction is made with.
   *
   * start() sets it, and the settings panel replaces it when a reader applies
   * a change; every reader asks for it at the moment it is used rather than
   * keeping a copy of the policy.
   */
  law: GrapherSettings;
  /**
   * How many times the settings have been applied.
   *
   * A reduction begun under one policy is dropped when this has moved by the
   * time its answer arrives, and run again under the policy in force.
   *
   * Only `createSettings` sets it beyond start()'s zero.
   */
  settingsRevision: number;
  /** The programs, the camera's pan and scale, and which program is selected. */
  readonly workspace: Workspace;
  /** Each program's card, by program id: its drawing, its row and what the reader did to it. */
  readonly cards: Map<string, Card>;
  /**
   * Whether this workspace is the one on the page; one put away stops its loop, its presses and its
   * reductions.
   *
   * Only `createLoop` sets it.
   */
  active: boolean;
  /**
   * Counts the times the workspace was put away or brought back, so work begun before a switch can tell.
   *
   * Only `createLoop` sets it.
   */
  activation: number;
  /** What ends each press the shell and the sidebar hold (a drag of the grip or of a row), for a workspace put away. */
  readonly cancelInputs: Set<() => void>;
  /** Where the frame time is going, which the api answers as `costs`. */
  readonly spent: Costs;
  /**
   * Each source field's painter, by the element holding the field. A field
   * built before the worker answers is coloured without the engine's reader
   * classes and heads, and nothing else repaints it until its program's first
   * run rebuilds the row, so `engineReady` paints every field on the page again
   * once they arrive.
   */
  readonly painters: WeakMap<Element, () => void>;
  /**
   * Whether the reader has taken the camera.
   *
   * Until they have, the plane arranges itself around what arrives and frames
   * the selected program; after they have, nothing moves it under them again.
   * A completed press, drag or pan on the canvas takes it, as do the wheel, the
   * zoom buttons, laying the programs out or framing them all, moving a space
   * and following a program; a cancelled press does not.
   *
   * Only `createCamera` sets it.
   */
  touched: boolean;
  /** The program list, one row per program. Only `createShell` sets it. */
  list: HTMLOListElement;
  /** The canvas the plane is drawn on. Only `createShell` sets it. */
  canvas: HTMLElement;
  /** Rules the plane's grid again for a zoom and a pan. Only `createShell` sets it. */
  rule: (scale: number, pan: { x: number; y: number }) => void;
  /** The element the cards sit in, which the camera's pan and zoom transform. Only `createShell` sets it. */
  world: HTMLDivElement;
  /** What the canvas shows while it holds no program. Only `createShell` sets it. */
  empty: HTMLElement;
  /**
   * The export panel, one for the page, opened beside whichever card's Share
   * button was pressed. Made once the notices exist, since reading the
   * reader's kept export choices can have something to say.
   *
   * Only `createShell` sets it.
   */
  sharing: ExportPanel;
  /**
   * How big the canvas is, remembered.
   *
   * Reading it is a forced layout, and the loop asks every frame to decide what
   * is on screen: sixty a second for a size that changes when the window does.
   * The resize observer is already told when that happens.
   *
   * Only `createShell` sets it.
   */
  room: DOMRect;
  /**
   * The press the canvas is holding, which `Gesture` describes, or null when there is none.
   *
   * Only `createInput` sets it.
   */
  gesture: Gesture | null;
  // The parts, each set by start() as it makes them, before any part attaches.
  readonly shell: Shell;
  readonly settings: Settings;
  readonly sidebar: Sidebar;
  readonly programs: Programs;
  readonly drawing: Drawing;
  readonly transfers: Transfers;
  readonly source: Source;
  readonly transport: Transport;
  readonly editing: Editing;
  readonly camera: Camera;
  readonly input: Input;
  readonly loop: Loop;
}
