/**
 * Purpose: the universe of kinds of step and mark the drawing's own
 *   definitions name, and whether a program's run shows each in the graph
 *   lane and the block lane alike: each `FrameKind` (src/reduce-model.ts),
 *   each field a `ReductionFrame` records, each `BagKind` mark
 *   (src/bag-drawing.ts `BAG_COLORS`) and each region style (src/color.ts
 *   `REGION_STYLES`). test/tour.test.ts holds examples/tour.metta to it.
 * Assumes: both lanes are built by the calls the workspace makes, `runOf` and
 *   `blocksOf` over the frames `reduceWorkspace` settles, one graph frame and
 *   one block turn per settled frame [source 2026-10-01T00:13:40+10:00:
 *   src/workspace/run.ts runOf and blocksOf; src/animation.ts blockPlan, whose
 *   laidAs is each turn's own index].
 * Guarantees: the tables are typed over `FrameKind`, `keyof ReductionFrame`
 *   and `BagKind`, so a kind added to any of them fails to compile until a row
 *   says how a run shows it or why none can, and test/tour.test.ts checks the
 *   rows at run time against the fields `frame()` fills and the keys of
 *   `BAG_COLORS` and `REGION_STYLES`. `unshown` counts a kind as shown only
 *   where one step records it and both lanes draw it on that step, and reports
 *   an exclusion whose reason has gone stale [tested
 *   2026-10-01T00:26:29+10:00: test/tour.test.ts passes on the tour; tested
 *   2026-10-01T00:23:16+10:00 and 00:23:57: it fails naming
 *   ReductionFrame.tried for the tour without its case line, and naming the
 *   block lane when the block plan lights nothing].
 * Owns resources: `tourOf` reduces in an engine `settledSource` disposes.
 */

import { readFileSync } from "node:fs";
import type { BlockPlan } from "../src/animation.js";
import { bagFrame, bagMotion, type BagFrame, type BagKind, type BagMotion } from "../src/bag-drawing.js";
import { callCell } from "../src/cells.js";
import { phasedRoutes } from "../src/frames.js";
import { promotionsOf } from "../src/promotions.js";
import type { AtomPath, FrameKind, ReductionFrame } from "../src/reduce-model.js";
import {
  bindingGroups, cellsOf, firings, isStateCell, lambdaAround, litPlaces, probeGroups, programRegions, rewrittenRedexes,
  stepCarries, storedCell, type BindingGroup, type Carry,
} from "../src/regions.js";
import { ruleLabel } from "../src/rule-label.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import type { RouteRecord } from "../src/substitution.js";
import { CATALOG } from "../src/workspace/catalog.js";
import type { Run } from "../src/workspace/model.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

export const TOUR = CATALOG.find(({ id }) => id === "tour")!;

/** A program as the workspace draws it: its settled frames and both lanes. */
export interface Tour {
  readonly frames: readonly ReductionFrame[];
  readonly run: Run;
  readonly plan: BlockPlan;
}

/** Reduce and lay out a source through the workspace's own calls. */
export async function tourOf(source: string): Promise<Tour> {
  const frames = await settledSource(source);
  const run = runOf(frames, settings);
  return { frames, run, plan: blocksOf(run, settings) };
}

/** Whether `path` lies at or under `root`. */
function under(path: readonly (number | string)[], root: readonly (number | string)[]): boolean {
  return root.length <= path.length && root.every((part, at) => String(part) === String(path[at]));
}

/** An atom a space stores, which is neither a call's head nor a state's value. */
function stored(cell: string): boolean {
  return callCell(cell) === null && !isStateCell(cell);
}

/**
 * What one lane draws of a run, asked the same way of both, so a kind is
 * checked by one predicate over two answers rather than by two predicates.
 * `step` is the settled frame a step goes into; its drawings are the step's.
 */
export interface Lane {
  readonly name: "graph lane" | "block lane";
  /** Whether the lane draws the frame. */
  draws(step: number): boolean;
  /** The values it routes on the step: sources, transfers and probes, each by its phase. */
  routes(step: number): readonly RouteRecord[];
  /** The bag marks it draws halfway through the step. */
  marks(step: number): readonly BagMotion[];
  /** The boxes the frame draws. */
  boxes(step: number): readonly { readonly key: string; readonly style: string; readonly label?: string }[];
  /** The identities the frame draws at or under a place, which a transition pairs on. */
  inks(step: number, cell: string, path: AtomPath): ReadonlySet<string>;
  /** The cells the frame draws anything of. */
  cells(step: number): ReadonlySet<string>;
  /** The answers on the frame's belt, by key. */
  belt(step: number): ReadonlySet<string>;
  /** Whether the step lights anything of its own accord. */
  lit(step: number): boolean;
  /** Whether the frame draws any argument dotted as taken as written. */
  held(step: number): boolean;
  /** Whether the step raises the value it records at a redex over that redex. */
  promotes(step: number, cell: string, redex: AtomPath): boolean;
  /** Whether the step grows the answer it computes at a redex out of that redex. */
  computes(step: number, cell: string, redex: AtomPath): boolean;
}

function graphLane(run: Run): Lane {
  const frames = run.frames;
  const inks = (step: number, cell: string, path: AtomPath): Set<string> =>
    new Set(frames[step]!.nodes.filter((node) => node.cell === cell && under(node.at ?? [], path)).map((node) => node.key));
  return {
    name: "graph lane",
    draws: (step) => frames[step]!.nodes.length > 0,
    routes: (step) => phasedRoutes(frames[step]!),
    marks: (step) => bagMotion(frames[step - 1]?.bag, frames[step]!.bag, 0.5),
    boxes: (step) => frames[step]!.regions ?? [],
    inks,
    cells: (step) => new Set(frames[step]!.nodes.flatMap((node) => node.cell === undefined ? [] : [node.cell])),
    belt: (step) => new Set((frames[step]!.tray?.items ?? []).map((item) => item.key)),
    lit: (step) => (frames[step]!.lit ?? []).length > 0,
    held: (step) => frames[step]!.edges.some((edge) => edge.held === true),
    promotes: (step, cell, redex) => {
      const redexes = inks(step - 1, cell, redex);
      return (frames[step]!.promotions ?? []).some((one) => redexes.has(one.redex));
    },
    // The map of what a step produced from what is held by the frame it leaves.
    computes: (step, cell, redex) => {
      const emerged = frames[step - 1]!.emerges ?? {};
      return [...inks(step, cell, redex)].some((key) => emerged[key] !== undefined);
    },
  };
}

function blockLane(plan: BlockPlan): Lane {
  const same = (a: readonly (number | string)[], b: readonly (number | string)[]): boolean =>
    a.length === b.length && under(a, b);
  return {
    name: "block lane",
    draws: (step) => plan.primitives[step]!.length > 0,
    routes: (step) => plan.routed[step]!,
    marks: (step) => bagMotion(plan.bags[step - 1], plan.bags[step], 0.5),
    boxes: (step) => plan.regions[step]!,
    inks: (step, cell, path) => new Set(plan.primitives[step]!.flatMap((primitive) =>
      primitive.kind === "text" && primitive.at !== null && under(primitive.at, [cell, ...path]) ? [primitive.identity] : [])),
    cells: (step) => new Set(plan.primitives[step]!.flatMap((primitive) => primitive.at === null ? [] : [primitive.at[0]!])),
    belt: (step) => new Set((plan.belts[step]?.items ?? []).map((item) => item.key)),
    lit: (step) => plan.lit[step]!.length > 0,
    held: (step) => plan.held[step]!.size > 0,
    promotes: (step, cell, redex) => plan.promotions[step]!.some((one) => one.cell === cell && same(one.redex, redex)),
    computes: (step, cell, redex) => plan.rewrites[step]!.some(({ at, from }) => same(at, [cell, ...redex]) && same(from, [cell, ...redex])),
  };
}

/** One step of the tour, with what the shared derivations read off its two frames. */
export interface Step {
  readonly index: number;
  readonly before: ReductionFrame;
  readonly after: ReductionFrame;
  readonly carries: readonly Carry[];
  readonly groups: readonly BindingGroup[];
  readonly bag: BagFrame | undefined;
  /** The bag marks the shared records ask both lanes for, halfway through the step. */
  readonly marks: readonly BagMotion[];
  /** The box each cell of the frame belongs in (`programRegions`). */
  readonly places: ReadonlyMap<string, string>;
  /** Which firing each box that fires more than once is at the frame (`firings`). */
  readonly firings: ReadonlyMap<string, number>;
  /** The cell a head of the frame is drawn in, counted from its focus. */
  readonly cell: (head: number) => string;
}

function stepsOf(frames: readonly ReductionFrame[]): Step[] {
  const { places } = programRegions(frames);
  const counts = firings(places.map((place) => [...new Set(place.values())].map((key) => ({ key, style: key.slice(0, key.indexOf(":")) }))));
  const bags = frames.map((after, index) => bagFrame(frames[index - 1], after));
  return frames.slice(1).map((after, at) => {
    const index = at + 1, before = frames[at]!;
    const cells = cellsOf(after), offset = after.focus?.[0] ?? 0;
    return {
      index, before, after, carries: stepCarries(before, after), groups: bindingGroups(after), bag: bags[index],
      marks: bagMotion(bags[index - 1], bags[index], 0.5), places: places[index]!, firings: counts[index]!,
      cell: (head) => cells[offset + head]!,
    };
  });
}

/**
 * A kind the tour shows: where a step records it, and whether a lane draws one
 * of those on that step. Methods rather than function properties, so a kind
 * over one record type stands in a table of kinds over any.
 */
export interface Kind<T> {
  readonly shows: string;
  at(step: Step): readonly T[];
  drawn(lane: Lane, step: Step, one: T): boolean;
}
/** A kind no program the browser engine runs can show, why, and what would make that reason stale. */
export interface Absent {
  readonly absent: string;
  readonly stale: (tour: Tour) => string | null;
}
/** A field of a frame that is no motion or mark of both lanes, and why. */
export interface Aside {
  readonly aside: string;
  readonly stale?: (tour: Tour) => string | null;
}
export type Row = Kind<unknown> | Absent;

function kind<T>(shows: string, at: (step: Step) => readonly T[], drawn: (lane: Lane, step: Step, one: T) => boolean): Kind<T> {
  return { shows, at, drawn };
}

/** A carried subterm keeps an identity from where it stood to where it stands. */
function carried(lane: Lane, step: Step, [from, fromPath, to, toPath]: Carry): boolean {
  const was = lane.inks(step.index - 1, from, fromPath);
  return [...lane.inks(step.index, to, toPath)].some((identity) => was.has(identity));
}

const transfers = (lane: Lane, step: Step): RouteRecord[] => lane.routes(step.index).filter((one) => one.phase === "transfer");

/** Why nothing makes a parallel frame or a hyperpose box, and when that stops being so. */
const PARALLEL: Absent = {
  absent: "no code has made a parallel frame since b68b366 deleted src/reduce-trace.ts, and hyperpose, the form whose " +
    "branches it drew, needs the concurrency this build lacks (examples/omissions.json; record hyperpose-scope)",
  stale: ({ frames }) => {
    if (frames.some((one) => one.kind === "parallel")) return "the tour now records a parallel frame";
    const omissions = JSON.parse(readFileSync(new URL("../../examples/omissions.json", import.meta.url), "utf8")) as { operations: string[] }[];
    return omissions.some(({ operations }) => operations.includes("hyperpose")) ? null
      : "examples/omissions.json no longer omits hyperpose, so a program may now fork into one";
  },
};

/** Each kind of step: the lanes draw the frame every step goes into. */
function stepKind(which: FrameKind): Kind<unknown> {
  return kind(`a ${which} step`, (step) => step.after.kind === which ? [step.index] : [], (lane, step) => lane.draws(step.index));
}

const FRAME_KINDS: Readonly<Record<FrameKind, Row>> = {
  query: stepKind("query"),
  rule: stepKind("rule"),
  substitute: stepKind("substitute"),
  bind: stepKind("bind"),
  reduce: stepKind("reduce"),
  branch: stepKind("branch"),
  parallel: PARALLEL,
  "join-wait": stepKind("join-wait"),
  "join-pass": stepKind("join-pass"),
  prune: stepKind("prune"),
  answer: stepKind("answer"),
};

/** What a match or binder binds, and where its holes are, per group. */
const matchGroups = (step: Step): BindingGroup[] => step.groups.filter((group) => group.from !== group.into);
const localGroups = (step: Step): BindingGroup[] => step.groups.filter((group) => group.from === group.into);

/** A space's box: its atoms and the calls addressing it stand in it. */
const spaceBox = kind("a space's box", (step) => [...new Set(step.after.spaces.flatMap(([cell, space]) =>
  isStateCell(cell) ? [] : [`space:${space}`]))], (lane, step, key: string) =>
  lane.boxes(step.index).some((box) => box.key === key && box.style === "space"));

/**
 * Every field a frame records: the motions and marks each draws in both lanes
 * (the shared derivations of src/regions.ts, src/bag-drawing.ts and
 * src/promotions.ts), or why the field is none.
 */
export const FIELDS: Readonly<Record<keyof ReductionFrame, readonly Kind<unknown>[] | Aside>> = {
  frontier: [
    kind("a stored atom arrives, carried from the call that stores it", (step) => {
      const existed = new Set(cellsOf(step.before));
      return step.carries.filter(([, , to]) => stored(to) && !existed.has(to));
    }, carried),
    kind("a stored atom leaves its space", (step) => {
      const stands = new Set(cellsOf(step.after));
      return cellsOf(step.before).filter((cell) => stored(cell) && !stands.has(cell));
    }, (lane, step, cell: string) => lane.cells(step.index - 1).has(cell) && !lane.cells(step.index).has(cell)),
  ],
  kind: { aside: "each value is a kind of its own, in FRAME_KINDS" },
  label: { aside: "the step's caption, which neither lane draws: src/frames.ts, src/graph-frames.ts and src/animation.ts never read a frame's label" },
  focus: { aside: "the heads every frame is about, drawn as the call being reduced in every step rather than as a motion of any" },
  slots: { aside: "the identity each head is drawn under, which every other kind pairs on" },
  names: {
    aside: "a call's own names for heads that outlive their position, which a program's frames resolve into slots",
    stale: ({ frames }) => frames.some((one) => one.names !== null) ? "a frame the lanes draw now carries names" : null,
  },
  collected: [
    kind("an answer lands on the belt", (step) => step.after.collected.flatMap((one) =>
      step.before.collected.some((was) => was.key === one.key) ? [] : [one.key]),
    (lane, step, key: string) => lane.belt(step.index).has(key) && !lane.belt(step.index - 1).has(key)),
  ],
  turns: { aside: "how many calls away each call's turn is, which only the graph lane draws, dimming a waiting call (src/stage.ts receded); the block lane draws every call at full strength" },
  spaces: [spaceBox],
  matches: [
    kind("a stored equation's copy lifts off into the rule's box", (step) => step.bag?.fired ?? [],
      (lane, step, one: { readonly cell: string }) => lane.marks(step.index).some((mark) => mark.firing === true && mark.cell === one.cell)),
    kind("the call's values hop into the rule's holes", matchGroups, (lane, step, group: BindingGroup) =>
      transfers(lane, step).some((one) => one.cell === group.from && one.into === group.into)),
    kind("a value binds its first hole, then fills its variable's other holes", (step) =>
      matchGroups(step).filter((group) => group.holes.some((hole, at) => group.holes.findIndex((other) => other.variable === hole.variable) !== at)),
    (lane, step, group: BindingGroup) => {
      const moving = transfers(lane, step).filter((one) => one.into === group.into);
      return moving.some((fill) => moving.some((hop) => hop !== fill && hop.targetKey === fill.sourceKey));
    }),
    kind("a rest pattern's run of siblings hops as one value", (step) =>
      matchGroups(step).flatMap((group) => group.bindings.filter((one) => one.run !== undefined)),
    (lane, step) => transfers(lane, step).some((one) => one.sourceRun !== undefined && one.landingRun !== undefined)),
    kind("a value written after a gap lands where the filled instance holds it", (step) =>
      matchGroups(step).flatMap((group) => group.holes.filter((one) => one.at !== undefined)),
    (lane, step) => transfers(lane, step).some((one) => one.landingPath !== undefined)),
  ],
  locals: [
    kind("a binder's value fills its own form's holes", localGroups, (lane, step, group: BindingGroup) =>
      transfers(lane, step).some((one) => one.cell === group.into && one.into === group.into)),
    kind("a fill crosses into a lambda, which captures the value", (step) => {
      const around = lambdaAround(step.after);
      return localGroups(step).flatMap((group) => group.holes.filter((hole) => {
        const lambda = around(group.into, hole.at ?? hole.path);
        return lambda !== null && group.bindings.some((one) => one.variable === hole.variable && !under(one.path, lambda));
      }));
    }, (lane, step) => lane.routes(step.index).some((one) => one.captures !== undefined)),
  ],
  moves: [
    kind("a subterm moves within its form", (step) => step.after.moves.map(([head, from, to]): Carry =>
      [step.cell(head), from, step.cell(head), to, true]), carried),
  ],
  redexes: [
    kind("a redex turns into the answer computed there", (step) => {
      const existed = new Set(cellsOf(step.before));
      return rewrittenRedexes(step.before, step.after).flatMap(([head, at, promoted]) =>
        promoted === null && existed.has(step.cell(head)) ? [[step.cell(head), at] as const] : []);
    }, (lane, step, [cell, at]: readonly [string, AtomPath]) => lane.computes(step.index, cell, at)),
    kind("a value inside a redex rises into its place", (step) => promotionsOf(step.before, step.after),
      (lane, step, one: { readonly cell: string; readonly redex: AtomPath }) => lane.promotes(step.index, one.cell, one.redex)),
  ],
  held: [
    kind("an argument taken as written is drawn dotted", (step) => step.after.held.length > 0 ? [step.index] : [],
      (lane, step) => lane.held(step.index)),
  ],
  lit: [kind("a step lights what it is about", (step) => litPlaces(step.after), (lane, step) => lane.lit(step.index))],
  tried: [
    kind("a value goes out to a pattern that refuses it and comes back", (step) => probeGroups(step.after),
      (lane, step) => lane.routes(step.index).some((one) => one.phase === "probe")),
  ],
  fetched: [
    kind("several stored atoms' copies land at once, each in an alternative of its own", (step) => {
      const taken = step.after.fetched.filter(([, ref]) => !isStateCell(storedCell(step.after, ref) ?? ""));
      return new Set(taken.map(([head]) => head)).size > 1 ? [step.index] : [];
    }, (lane, step) => new Set(transfers(lane, step).flatMap((one) =>
      stored(one.cell) ? [one.landingCell ?? one.into] : [])).size > 1),
    kind("a state's value is copied onto the call that reads it", (step) => step.after.fetched.flatMap(([, ref]) => {
      const from = storedCell(step.after, ref);
      return from !== null && isStateCell(from) ? [from] : [];
    }), (lane, step, from: string) => transfers(lane, step).some((one) => one.cell === from)),
  ],
  verdicts: [
    kind("every candidate is judged in place at once", (step) => step.bag?.verdicts ?? [],
      (lane, step, one: { readonly cell: string }) => lane.marks(step.index).some((mark) =>
        mark.cell === one.cell && mark.kind !== "born" && mark.kind !== "query")),
  ],
  born: [
    kind("alternatives are born together off their parent", (step) => step.bag?.born ?? [],
      (lane, step, one: { readonly cell: string }) => lane.marks(step.index).some((mark) =>
        mark.kind === "born" && mark.firing !== true && mark.cell === one.cell)),
  ],
  // A state's cell is new on the step that makes it; a later write carries its
  // value over the one the cell holds, which it replaces (record state-as-cell).
  writes: [
    kind("a new state's first value is carried into its new box", (step) => {
      const existed = new Set(cellsOf(step.before));
      return step.carries.filter(([, , to]) => isStateCell(to) && !existed.has(to));
    }, (lane, step, one: Carry) => !lane.cells(step.index - 1).has(one[2]) && carried(lane, step, one)),
    kind("a value is carried over the one its state holds, which it replaces", (step) => {
      const existed = new Set(cellsOf(step.before));
      return step.carries.filter(([, , to]) => isStateCell(to) && existed.has(to));
    }, (lane, step, one: Carry) => lane.cells(step.index - 1).has(one[2]) && carried(lane, step, one)),
  ],
  aliases: [
    kind("a box takes the name of the token bound to it", (step) => step.after.aliases.map(([token]) => token),
      (lane, step, token: string) => lane.boxes(step.index).some((box) => box.label === token) &&
        !lane.boxes(step.index - 1).some((box) => box.label === token)),
  ],
};

/** Each mark of the shared bag drawing. */
function bagKind(which: BagKind): Kind<unknown> {
  return kind(`the ${which} mark`, (step) => step.marks.filter((mark) => mark.kind === which),
    (lane, step, one: BagMotion) => lane.marks(step.index).some((mark) => mark.kind === which && mark.cell === one.cell));
}

export const BAG_KINDS: Readonly<Record<BagKind, Row>> = {
  taken: bagKind("taken"),
  near: bagKind("near"),
  refused: bagKind("refused"),
  born: bagKind("born"),
  query: bagKind("query"),
};

/** Each box a cell is drawn in (`regionOf`), by its style. */
function regionKind(style: string): Kind<unknown> {
  return kind(`a ${style} box`, (step) => [...new Set([...step.places.values()].filter((key) => key.startsWith(`${style}:`)))],
    (lane, step, key: string) => lane.boxes(step.index).some((box) => box.key === key && box.style === style));
}

/**
 * Keyed by `REGION_STYLES`, which is a record of strings, so held to its keys
 * at run time. A rule's box also counts each firing after the first at one
 * call (`firings`, drawn by `ruleLabel`).
 */
export const REGIONS: Readonly<Record<string, readonly Kind<unknown>[] | Absent>> = {
  space: [regionKind("space")],
  state: [regionKind("state")],
  parallel: PARALLEL,
  rule: [
    regionKind("rule"),
    kind("the box counts a rule firing again at its call", (step) => [...step.firings].filter(([, count]) => count > 1),
      (lane, step, [key, count]: readonly [string, number]) => lane.boxes(step.index).some((box) => box.key === key && box.label === ruleLabel(count))),
  ],
};

export type Named = readonly [name: string, row: Row | Aside];

/** Every row the tour answers to, named by its table and key. */
export function universe(): Named[] {
  return [
    ...Object.entries(FRAME_KINDS).map(([name, row]): Named => [`FrameKind ${name}`, row]),
    ...Object.entries(FIELDS).flatMap(([name, row]): Named[] => "aside" in row ? [[`ReductionFrame.${name}`, row]]
      : row.map((one): Named => [`ReductionFrame.${name}: ${one.shows}`, one])),
    ...Object.entries(BAG_KINDS).map(([name, row]): Named => [`BagKind ${name}`, row]),
    ...Object.entries(REGIONS).flatMap(([name, row]): Named[] => "absent" in row ? [[`region ${name}`, row]]
      : row.map((one): Named => [`region ${name}: ${one.shows}`, one])),
  ];
}

/**
 * Each kind a program's run shows in one lane: some step records it and that
 * lane draws it there, as a GIF of the lane alone shows it. The README's GIFs
 * each draw one lane, so what they show together is the union of these.
 * Time: O(K S) predicate calls, K kinds and S steps, as `unshown`.
 */
export function shownIn(tour: Tour): Record<"graph" | "blocks", Set<string>> {
  const steps = stepsOf(tour.frames);
  const lanes = { graph: graphLane(tour.run), blocks: blockLane(tour.plan) };
  const shown = { graph: new Set<string>(), blocks: new Set<string>() };
  for (const [name, row] of universe()) {
    if ("aside" in row || "absent" in row) continue;
    const recorded = steps.flatMap((step) => row.at(step).map((one) => [step, one] as const));
    for (const view of ["graph", "blocks"] as const) {
      if (recorded.some(([step, one]) => row.drawn(lanes[view], step, one))) shown[view].add(name);
    }
  }
  return shown;
}

/**
 * What is wrong with the tour against the universe: each kind no step shows in
 * both lanes, named with the steps that record it and the lanes that do not
 * draw it there, and each exclusion whose reason no longer holds.
 * Time: O(K S) predicate calls, K kinds and S steps, each over one step's records.
 */
export function unshown(tour: Tour): string[] {
  const steps = stepsOf(tour.frames);
  const lanes = [graphLane(tour.run), blockLane(tour.plan)];
  const wrong: string[] = [];
  for (const [name, row] of universe()) {
    if ("aside" in row || "absent" in row) {
      const stale = row.stale?.(tour) ?? null;
      if (stale !== null) wrong.push(`${name}: its exclusion is stale: ${stale}`);
      continue;
    }
    const recorded = steps.flatMap((step) => row.at(step).map((one) => [step, one] as const));
    if (recorded.length === 0) {
      wrong.push(`${name}: no step of the tour records it`);
      continue;
    }
    if (recorded.some(([step, one]) => lanes.every((lane) => row.drawn(lane, step, one)))) continue;
    const at = [...new Set(recorded.map(([step]) => step.index))];
    const missing = lanes.filter((lane) => !recorded.some(([step, one]) => row.drawn(lane, step, one))).map((lane) => lane.name);
    wrong.push(`${name}: recorded at steps ${at.join(", ")}, but ${missing.length === 0 ? "no one step is drawn by both lanes" : `the ${missing.join(" and the ")} draws it at none`}`);
  }
  return wrong;
}
