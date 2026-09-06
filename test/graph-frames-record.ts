/**
 * Purpose: run the graph frame builder over the cases in
 *   `fixtures/graph-frames-cases.json` and report what it made of them, in one
 *   shape, so the test and the probe that compared this against the Python ask
 *   for exactly the same things.
 * Assumes: the caller hands in a booted engine, because a case names its atoms
 *   as source text; the cases were captured at the moment the Python's own
 *   `reduction_graph_frames` was called, so they are the frames the real
 *   pipeline produces.
 * Guarantees: the shape here is the shape of `fixtures/graph-frames-expected.json`,
 *   which is what the Python answered for the same records.
 * [source: ai-tmp/port/graphframes_py.py, which spies on
 *   `anim.reduction_graph_frames` to capture both sides of the same call;
 *   commit=6d247bbc0974c2164cb4686734c2b57e0809898b]
 */

import { readFileSync } from "node:fs";
import type { Atom, MeTTa } from "metta-node";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { compareText } from "../src/python.js";
import type { Frame, Region } from "../src/frames.js";
import { anchored, fittedCameras, reductionGraphFrames } from "../src/graph-frames.js";
import type { TraceFrame, TraceNode } from "../src/graph.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  type Binding,
  type SubstitutionMotion,
} from "../src/substitution.js";

/** One binding as the record spells it: name, value, and where the value sat. */
type BindingRecord = readonly [string, string, readonly number[]];

/** One `ReductionFrame` as text and numbers, atoms spelled MeTTa's way. */
export interface SemanticRecord {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly collected: readonly {
    readonly key: string;
    readonly atom: string;
    readonly lane: number;
    readonly lanes: number;
  }[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
  readonly matches: readonly {
    readonly path: number;
    readonly call: number;
    readonly atom: string;
    readonly bindings: readonly BindingRecord[];
    readonly carried: readonly BindingRecord[];
    readonly holes: readonly BindingRecord[];
  }[];
  readonly moves: readonly (readonly [number, readonly number[], readonly number[]])[];
  readonly redexes: readonly (readonly [number, readonly number[], readonly number[] | null])[];
}

/** One captured run: what it meant, how it moves, and what it asked the packer. */
export interface GraphFramesCase {
  readonly semantic: readonly SemanticRecord[];
  /** The motion the pipeline used, in the Python's own field names. */
  readonly motion: Readonly<Record<string, number>>;
  readonly options: {
    readonly minScale: number | null;
    readonly maxGrowth: number | null;
    readonly cameraRelease: number | null;
    readonly drift: number | null;
    readonly effort: number | null;
  };
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/graph-frames-cases.json", import.meta.url), "utf8"),
) as Record<string, GraphFramesCase>;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/graph-frames-expected.json", import.meta.url), "utf8"),
) as Record<string, Record<string, unknown>>;

function bindingsOf(engine: MeTTa, records: readonly BindingRecord[]): Binding[] {
  return records.map(([name, value, path]) => ({
    name,
    value: engine.parse(value) as Atom,
    path: [...path],
  }));
}

export function semanticOf(engine: MeTTa, record: SemanticRecord): ReductionFrame {
  return frame(
    record.frontier.map((source) => engine.parse(source) as Atom),
    record.kind,
    record.label,
    {
      focus: record.focus,
      slots: record.slots,
      collected: record.collected.map((item) => ({
        key: item.key,
        atom: engine.parse(item.atom) as Atom,
        lane: item.lane,
        lanes: item.lanes,
      })),
      turns: record.turns,
      spaces: record.spaces,
      matches: record.matches.map((match) => ({
        path: match.path,
        call: match.call,
        atom: engine.parse(match.atom) as Atom,
        bindings: bindingsOf(engine, match.bindings),
        carried: bindingsOf(engine, match.carried),
        holes: bindingsOf(engine, match.holes),
      })),
      moves: record.moves.map(([head, origin, landing]) => [head, origin, landing] as const),
      // Where each advancing head was rewritten, which the record carries so
      // both languages start from the same account of it. Required rather than
      // defaulted: a record that predates the field would otherwise pass with
      // an invented empty answer, and the whole point of it is that nothing was
      // comparing redexes.
      redexes: record.redexes.map(([head, path, promoted]) => [head, path, promoted] as const),
    },
  );
}

/** `curve_min_bend` under the name this language gives it. */
function camelCase(name: string): string {
  return name.replace(/_([a-z])/g, (_whole, letter: string) => letter.toUpperCase());
}

/**
 * The motion the case was captured with, rebuilt field for field.
 *
 * Every field is taken from the record and none is defaulted, so a record that
 * lost one is a hard error rather than a drawing that quietly used this
 * language's own value for it.
 */
export function motionOf(record: Readonly<Record<string, number>>): SubstitutionMotion {
  const wanted = new Set(Object.keys(DEFAULT_SUBSTITUTION_MOTION));
  const built: Record<string, number> = {};
  for (const [name, value] of Object.entries(record)) {
    const own = camelCase(name);
    if (!wanted.delete(own)) {
      throw new RangeError(`a captured motion names ${name}, which is not a motion field`);
    }
    built[own] = value;
  }
  if (wanted.size > 0) {
    throw new RangeError(`a captured motion says nothing about ${[...wanted].join(", ")}`);
  }
  return built as unknown as SubstitutionMotion;
}

function optionsOf(
  each: GraphFramesCase,
  effort: number,
): Parameters<typeof reductionGraphFrames>[2] {
  const asked = each.options;
  return {
    ...(asked.minScale === null ? {} : { minScale: asked.minScale }),
    ...(asked.maxGrowth === null ? {} : { maxGrowth: asked.maxGrowth }),
    ...(asked.cameraRelease === null ? {} : { cameraRelease: asked.cameraRelease }),
    ...(asked.drift === null ? {} : { drift: asked.drift }),
    effort,
  };
}

/** One node of a hand-written frame set: only what the two passes read. */
export interface PassNode {
  readonly key: string;
  readonly cell: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly scale: number;
  readonly active: boolean;
}

/** One hand-written frame set, and what the two passes are asked for it. */
export interface PassCase {
  readonly stage: readonly [number, number];
  readonly inset: number;
  readonly release: number | null;
  readonly holders: readonly Readonly<Record<string, string>>[];
  readonly frames: readonly {
    readonly nodes: readonly PassNode[];
    readonly regions: readonly Region[];
  }[];
}

export const PASSES = JSON.parse(
  readFileSync(new URL("./fixtures/graph-frames-passes.json", import.meta.url), "utf8"),
) as Record<string, PassCase>;

/**
 * A node with the seven fields the two passes read and nothing that matters.
 *
 * `anchored` reads the key, the cell, the width and the position; `fittedCameras`
 * reads the position, the width, the scale, the cell and whether the node is
 * active. Everything else a `TraceNode` carries is a colour or a label neither
 * pass looks at, so it is filled with one fixed value rather than written into
 * the fixture as noise.
 */
function passNode(node: PassNode): TraceNode {
  return {
    ...node,
    slot: node.cell,
    parent: null,
    at: [],
    leaf: true,
    name: node.key,
    kind: "symbol",
    role: "symbol",
    text: node.key,
    fill: "#454c5a",
    textColor: "#e6edf3",
    border: "#454c5a",
    borderOpacity: 0.3,
    hollow: false,
    control: false,
    label: "",
  };
}

/**
 * `anchored` then `fittedCameras` over one hand-written frame set.
 *
 * For the two branches no captured run reaches: the camera framing the action
 * when the whole drawing cannot be read, and a form too wide for the box holding
 * it. Run in the order the builder runs them, so their composition is compared
 * as well as each on its own.
 */
export function passAnswer(each: PassCase): unknown {
  const frames: TraceFrame[] = each.frames.map((frame) => ({
    nodes: frame.nodes.map(passNode),
    edges: [],
    regions: frame.regions.map((region) => ({ ...region })),
    viewport: { scale: 1, panX: 0, panY: 0 },
  }));
  anchored(
    frames,
    each.holders.map((holder) => new Map(Object.entries(holder))),
  );
  fittedCameras(frames, each.stage, each.inset, each.release);
  return {
    nodes: frames.map((frame) => frame.nodes.map((node) => [node.key, node.x, node.y])),
    viewports: frames.map((frame) => frame.viewport),
  };
}

/** The engines whose head surface and reader tokens are already learned. */
const taught = new WeakSet<MeTTa>();

/**
 * Ask the engine what it calls each head it knows, once per engine.
 *
 * `program_reduction` does this on the way past, so by the time the Python
 * builds a frame it knows that `add-atom` is a control form rather than a plain
 * symbol. A case replayed from the record skips the reduction, so the question
 * has to be asked here or the same node comes out grey.
 */
export function teach(engine: MeTTa): void {
  if (taught.has(engine)) return;
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
  taught.add(engine);
}

/** One case built at one packing effort. */
export function graphFramesAnswer(
  engine: MeTTa,
  each: GraphFramesCase,
  effort: number,
): Frame[] {
  teach(engine);
  return reductionGraphFrames(
    each.semantic.map((record) => semanticOf(engine, record)),
    motionOf(each.motion),
    optionsOf(each, effort),
  );
}

/**
 * What survives the two packers searching differently.
 *
 * A placement decides where a node is drawn and nothing else: the keys the frames
 * are reconciled under, the parent each node states, the edges, what each
 * arriving node emerges from, the belt's contents and the two ends of every
 * routed value are all read off the atoms and the keys.
 */
export function graphFramesStructure(engine: MeTTa, each: GraphFramesCase): unknown {
  const frames = graphFramesAnswer(engine, each, each.options.effort ?? 0);
  return {
    nodes: frames.map((one) =>
      one.nodes.map((node) => [
        node.key,
        node.parent ?? null,
        node.cell ?? null,
        node.slot ?? null,
        node.text,
        node.role,
        node.state ?? null,
      ]),
    ),
    edges: frames.map((one) => one.edges.map((edge) => edge.key)),
    emerges: frames.map((one) => one.emerges ?? {}),
    regions: frames.map((one) =>
      (one.regions ?? []).map((region) => region.key).sort(compareText),
    ),
    tray: frames.map((one) => (one.tray ?? { items: [] }).items.map((item) => item.key)),
    substitutions: frames.map((one) =>
      (one.substitutions ?? []).map((record) => [
        record.variable,
        record.value,
        record.cell,
        record.sourceKey,
        record.targetKey,
        (record.trail ?? []).length,
      ]),
    ),
    sources: frames.map((one) => (one.substitutionSources ?? []).length),
  };
}

/**
 * Every answer, in the shape the frozen record is written in.
 *
 * Two sections, because the two are comparable to different depths. At effort
 * ZERO the packer returns its greedy placement on both sides and searches
 * nothing, so the whole builder is comparable to the last digit. At the effort
 * the pipeline actually asked for, the two packers search differently, because
 * there is no CP-SAT for JavaScript, so what is comparable is everything a
 * placement does not decide.
 */
export function graphFramesAnswers(engine: MeTTa): Record<string, unknown> {
  const exact: Record<string, unknown> = {};
  const structure: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES)) {
    exact[name] = graphFramesAnswer(engine, each, 0);
    structure[name] = graphFramesStructure(engine, each);
  }
  const passes: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(PASSES)) passes[name] = passAnswer(each);
  return { exact, structure, passes };
}
