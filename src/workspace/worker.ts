/** Purpose: serialize native source operations and recorded programs away from the UI thread.
 * Owns resources: source edits lazily boot a metadata engine, retained until
 *   the page terminates this worker; recordedReduction disposes each program
 *   [source 2026-09-29T08:04:09+10:00: src/workspace/worker.ts:ready;
 *   src/workspace/service.ts:recordedReduction].
 * Guarantees: the startup palette comes from this build's native engine and
 *   starts no runtime. The first program therefore needs one engine boot;
 *   failed requests report their id and error without poisoning the queue.
 * [source 2026-09-29T05:00:27+10:00: tools/bundle-workspace.mjs nativeLanguage]
 */
import { open } from "../engine.js";
import { learnHeads, learnTokens } from "../color.js";
import { pack, unpack, type Packet } from "./codec.js";
import { engineService, recordedReduction, type Operations, type Result } from "./service.js";
import { layoutOf } from "./run.js";
import { blockPlan } from "../animation.js";

// The workspace bundler derives this packet with engineService.ready from the
// locked runtime. It is output data, never a separately maintained head list.
declare const __METTAGRAPHER_LANGUAGE__: Packet;
const language = unpack(__METTAGRAPHER_LANGUAGE__) as Result<"ready">;
learnHeads(language.heads);
learnTokens(language.tokens);
const drawing = { ready: () => language, reduce: recordedReduction, layout: layoutOf, blocks: blockPlan };

let booting: Promise<Operations> | null = null;
function ready(): Promise<Operations> {
  booting ??= open().then(engineService).catch((error: unknown) => { booting = null; throw error; });
  return booting;
}
let queue = Promise.resolve();
self.addEventListener("message", (event: MessageEvent<{ id: number; method: keyof Operations; packet: Packet }>) => {
  const { id, method, packet } = event.data;
  queue = queue.then(async () => {
    try {
      const service = Object.hasOwn(drawing, method) ? drawing : await ready();
      const operation = (service as Operations)[method] as (...args: unknown[]) => unknown;
      if (typeof operation !== "function") throw new RangeError(`unknown engine operation ${method}`);
      const value = await operation(...unpack(packet) as unknown[]);
      self.postMessage({ id, packet: pack(value) });
    } catch (error) {
      self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
    }
  });
});
