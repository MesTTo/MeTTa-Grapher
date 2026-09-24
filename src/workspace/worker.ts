/** Purpose: own the browser's single TSMeTTa runtime away from the UI thread.
 * Owns resources: engine and queued messages live until the owning page terminates this worker.
 * Guarantees: failed requests report their id and error; one failure cannot poison later requests.
 * [tested: tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import { open } from "../engine.js";
import { pack, unpack, type Packet } from "./codec.js";
import { engineService, type Operations } from "./service.js";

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
      const service = await ready();
      const operation = service[method] as (...args: unknown[]) => unknown;
      if (typeof operation !== "function") throw new RangeError(`unknown engine operation ${method}`);
      const value = operation(...unpack(packet) as unknown[]);
      self.postMessage({ id, packet: pack(value) });
    } catch (error) {
      self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
    }
  });
});
