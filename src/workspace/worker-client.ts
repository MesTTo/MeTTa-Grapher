/** Purpose: correlate asynchronous engine messages without blocking browser input.
 * Owns resources: one Worker and pending promises; dispose rejects waiters and terminates it.
 * Fails when: the worker crashes or cannot decode a message; every waiting caller receives the error.
 * [source: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 * [tested: test/workspace-worker.test.ts, tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import { pack, unpack, type Packet } from "./codec.js";
import type { Bench, Operations, Result } from "./service.js";

export function workerBench(worker: Worker): Bench & { dispose(): void } {
  let sequence = 0;
  let failed: Error | null = null;
  const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  const stop = (error: Error): void => {
    failed = error;
    worker.terminate();
    for (const waiter of pending.values()) waiter.reject(error);
    pending.clear();
  };
  worker.addEventListener("error", (event) => { event.preventDefault(); stop(new Error(event.message || "The evaluation worker failed.")); });
  worker.addEventListener("messageerror", () => stop(new Error("The evaluation worker returned an unreadable message.")));
  worker.addEventListener("message", (event: MessageEvent<{ id: number; error?: string; packet?: Packet }>) => {
    const waiter = pending.get(event.data.id);
    if (!waiter) return;
    pending.delete(event.data.id);
    if (event.data.error !== undefined) waiter.reject(new Error(event.data.error));
    else {
      try { waiter.resolve(unpack(event.data.packet!)); }
      catch (error) { waiter.reject(error instanceof Error ? error : new Error(String(error))); }
    }
  });
  return {
    call<K extends keyof Operations>(method: K, ...args: Parameters<Operations[K]>): Promise<Result<K>> {
      if (failed) return Promise.reject(failed);
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve: (value) => resolve(value as Result<K>), reject });
        try { worker.postMessage({ id, method, packet: pack(args) }); }
        catch (error) { pending.delete(id); reject(error); }
      });
    },
    dispose: () => stop(new Error("The workspace was closed.")),
  };
}
