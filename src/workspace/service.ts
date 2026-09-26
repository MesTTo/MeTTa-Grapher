/** Purpose: expose source operations to the browser worker using the same synchronous engine seams as Node.
 * Assumes: the caller owns one engine and serializes operations.
 * Guarantees: no layout or source edit bypasses the runtime reader and reducer.
 * [tested: test/workspace-worker.test.ts; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import type { MeTTa } from "tsmetta";
import { engineHeads, readerTokens, type ReaderClass } from "../analysis.js";
import { learnHeads, learnTokens } from "../color.js";
import type { TraceNode } from "../graph.js";
import { parseProgramTops } from "../serialize.js";
import { edited } from "./edit.js";
import type { SourceProgram } from "./model.js";
import { reduceWorkspace } from "./reduce.js";
import { layoutOf } from "./run.js";
import { DEFAULT_GRAPHER_SETTINGS, type GrapherSettings } from "../settings.js";
import { asides, takeGraph, putGraph, type Fragment } from "./transfer.js";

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
    layout: layoutOf,
    reduce: (source: string, settings: GrapherSettings = DEFAULT_GRAPHER_SETTINGS) => {
      const before = performance.now();
      ready();
      let diagnostics: readonly string[] = [];
      const semantic = reduceWorkspace(engine, source, (messages) => { diagnostics = messages; });
      const fragments = asides(source).map((fragment) => {
        const forms = parseProgramTops(engine, fragment.atom);
        if (forms.length !== 1 || forms[0]!.bang) throw new RangeError("invalid set-aside atom");
        return { fragment, atom: forms[0]!.atom };
      });
      return { layout: layoutOf(semantic, settings), diagnostics, fragments, ms: performance.now() - before };
    },
    edit: (program: SourceProgram, step: number, node: TraceNode, said: string) => edited(engine, program, step, node, said),
    take: (program: SourceProgram, step: number, cell: string) => takeGraph(engine, program, step, cell),
    put: (source: string, fragment: Fragment, space: string, preferred?: number) => putGraph(engine, source, fragment, space, preferred),
  };
}

export type Operations = ReturnType<typeof engineService>;
export type Result<K extends keyof Operations> = ReturnType<Operations[K]>;
export interface Bench {
  call<K extends keyof Operations>(method: K, ...args: Parameters<Operations[K]>): Promise<Result<K>>;
}
