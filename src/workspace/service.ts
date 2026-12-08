/** Purpose: expose native source operations and independently recorded programs to the worker.
 * Assumes: the caller owns the metadata engine and serializes operations
 *   [source 2026-09-29T08:04:09+10:00: src/workspace/worker.ts:queue].
 * Owns resources: each reduction boots a runtime and disposes it on success or
 *   failure. The metadata engine remains owned by the caller
 *   [source 2026-09-29T08:04:09+10:00: src/workspace/service.ts:recordedReduction].
 * Guarantees: program handles and rooms cannot inherit another program's
 *   native counters; source operations use TSMeTTa's reader.
 *   `blocks` lays a run out as blocks where `layout` lays it out as a graph,
 *   off the page's thread: the plan is `blockPlan`'s for the same frames and
 *   pacing [assumed 2026-10-06T14:23:09+11:00, not run on this commit:
 *   test/workspace-worker.test.ts].
 * [tested 2026-09-29T04:04:48+10:00: test/program.test.ts shared service cases]
 */
import type { MeTTa } from "tsmetta";
import { blockPlan } from "../animation.js";
import { open } from "../engine.js";
import { engineHeads, readerTokens, type ReaderClass } from "../analysis.js";
import { learnHeads, learnTokens } from "../color.js";
import type { TraceNode } from "../graph.js";
import { parseProgramTops } from "../serialize.js";
import { edited, steppedOver } from "./edit.js";
import { formatSource } from "./format/source.js";
import type { SourceProgram } from "./model.js";
import { reduceWorkspace } from "./reduce.js";
import { layoutOf } from "./run.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import { asides, takeGraph, putGraph, type Fragment } from "./transfer.js";

/** One native program lifetime; callers teach the language palette before layout. */
export async function recordedReduction(source: string, settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS) {
  const before = performance.now();
  performance.clearMeasures("mettagrapher.program.boot");
  const bootStart = performance.now();
  const runtime = await open();
  try {
    // Retain one timing entry so a worker profiler can separate engine
    // construction from recording and layout without growing a history.
    performance.measure("mettagrapher.program.boot", { start: bootStart, end: performance.now() });
    let diagnostics: readonly string[] = [];
    const semantic = reduceWorkspace(runtime, source, (messages) => { diagnostics = messages; });
    const fragments = asides(source).map((fragment) => {
      const forms = parseProgramTops(runtime, fragment.atom);
      if (forms.length !== 1 || forms[0]!.bang) throw new RangeError("invalid set-aside atom");
      return { fragment, atom: forms[0]!.atom };
    });
    return { layout: layoutOf(semantic, settings), diagnostics, fragments, ms: performance.now() - before };
  } finally { runtime.dispose(); }
}

export function engineService(engine: MeTTa) {
  let metadata: { heads: [string, string][]; tokens: ReaderClass[] } | null = null;
  const ready = () => {
    if (metadata === null) {
      metadata = { heads: [...engineHeads(engine)], tokens: readerTokens(engine) };
      learnHeads(metadata.heads); learnTokens(metadata.tokens);
    }
    return metadata;
  };
  return {
    ready,
    forms: (source: string) => parseProgramTops(engine, source),
    format: (source: string) => formatSource(engine, source),
    layout: layoutOf,
    blocks: blockPlan,
    reduce: async (source: string, settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS) => {
      ready();
      return recordedReduction(source, settings);
    },
    edit: (program: SourceProgram, step: number, node: TraceNode, said: string) => edited(engine, program, step, node, said),
    stepOver: (program: SourceProgram, step: number, node: TraceNode) => steppedOver(engine, program, step, node),
    take: (program: SourceProgram, step: number, cell: string) => takeGraph(engine, program, step, cell),
    put: (source: string, fragment: Fragment, space: string, preferred?: number) => putGraph(engine, source, fragment, space, preferred),
  };
}

export type Operations = ReturnType<typeof engineService>;
export type Result<K extends keyof Operations> = Awaited<ReturnType<Operations[K]>>;
export interface Bench {
  call<K extends keyof Operations>(method: K, ...args: Parameters<Operations[K]>): Promise<Result<K>>;
  /** How many program recordings can run at once; absent means one. */
  readonly capacity?: number;
}
