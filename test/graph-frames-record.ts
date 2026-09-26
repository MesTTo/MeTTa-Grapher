/**
 * Purpose: run the graph frame builder over the cases in
 *   `fixtures/graph-frames-cases.json` and report what it made of them, in the
 *   shape of `fixtures/graph-frames-expected.json`.
 * Assumes: the caller hands in a booted engine, because a case names its atoms
 *   as source text; the cases were captured from the Python pipeline at its
 *   call into the graph frame builder, so they are frames a real run produced.
 */

import { readFileSync } from "node:fs";
import type { Atom, MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import type { Frame, Region } from "../src/frames.js";
import { anchored, fittedCameras, reductionGraphFrames } from "../src/graph-frames.js";
import type { TraceFrame, TraceNode } from "../src/graph.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
import {
  DEFAULT_SUBSTITUTION_MOTION,
  type Binding,
  type SubstitutionMotion,
} from "../src/substitution.js";
import type { Recorded } from "./fixture.js";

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
  /** The motion the pipeline used, under the field names the case records. */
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
  effort: number | null,
): Parameters<typeof reductionGraphFrames>[2] {
  const asked = each.options;
  return {
    ...(asked.minScale === null ? {} : { minScale: asked.minScale }),
    ...(asked.maxGrowth === null ? {} : { maxGrowth: asked.maxGrowth }),
    ...(asked.cameraRelease === null ? {} : { cameraRelease: asked.cameraRelease }),
    ...(asked.drift === null ? {} : { drift: asked.drift }),
    ...(effort === null ? {} : { effort }),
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
 * The workspace teaches the palette before it draws (`src/workspace/service.ts`),
 * so by the time a frame is built it knows that `add-atom` is a control form
 * rather than a plain symbol. A case replayed from the record skips that, so the
 * question has to be asked here or the same node comes out grey.
 */
export function teach(engine: MeTTa): void {
  if (taught.has(engine)) return;
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
  taught.add(engine);
}

/** One case built at one packing effort, or at the builder's own where null. */
export function graphFramesAnswer(
  engine: MeTTa,
  each: GraphFramesCase,
  effort: number | null,
): Frame[] {
  teach(engine);
  return reductionGraphFrames(
    each.semantic.map((record) => semanticOf(engine, record)),
    motionOf(each.motion),
    optionsOf(each, effort),
  );
}

/**
 * The packing effort each case is built at in each section of the record: none,
 * where the packer keeps its greedy placement, and the one the case asked for,
 * where it searches.
 */
export const EFFORTS = {
  greedy: (_each: GraphFramesCase): number | null => 0,
  searched: (each: GraphFramesCase): number | null => each.options.effort,
} as const;

/** Every case built at every effort in `EFFORTS`, and every hand-written pass. */
export function graphFramesAnswers(engine: MeTTa): Record<string, unknown> {
  const answers: Record<string, unknown> = Object.fromEntries(
    Object.entries(EFFORTS).map(([section, effortOf]) => [
      section,
      Object.fromEntries(
        Object.entries(CASES).map(([name, each]) => [
          name,
          graphFramesAnswer(engine, each, effortOf(each)),
        ]),
      ),
    ]),
  );
  const passes: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(PASSES)) passes[name] = passAnswer(each);
  return { ...answers, passes };
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "graph-frames-expected.json": (engine) => graphFramesAnswers(engine),
};
