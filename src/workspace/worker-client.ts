/** Purpose: correlate asynchronous engine messages without blocking browser input,
 *   over one worker or a pool of them.
 * Owns resources: each Worker it spawns and the pending promises; dispose rejects
 *   waiters and terminates every worker. A pool keeps its first worker until
 *   dispose and terminates any other a task after its last answer if no call
 *   reached it meanwhile, so a pool at rest holds one realm rather than one of
 *   about 78 MiB per worker a burst started: after a startup that started
 *   four, the page's renderer holds 266 to 281 MiB, against 476 to 477 MiB
 *   with all four kept and 242 to 247 MiB with one worker throughout
 *   [measured 2026-09-30T12:12:20+10:00: docs/journal/2026-09-30-a-pool-of-workers.md].
 * Fails when: a worker crashes or cannot decode a message; every caller waiting on
 *   that worker receives the error, and the worker takes no further calls.
 * Guarantees: `workerPool` sends every source operation to its first worker, whose
 *   metadata engine persists between them, and each program recording or layout to
 *   the first live worker with nothing in flight, starting another worker while
 *   every live one is busy and fewer than `limit` exist, so up to `limit`
 *   recordings run at once; every call settles once with its own response
 *   [tested 2026-09-30T12:11:20+10:00: test/workspace-worker.test.ts, "a worker
 *   pool keeps source operations on its first worker ...", "... retires every
 *   worker but its first ..." and "poolLimit ...", over scripted ports].
 * Decides: `poolLimit`, how many recordings a device runs at once, and that an
 *   idle worker other than the first retires after one task, as Piscina retires
 *   a worker above minThreads after idleTimeout, 0 by default [source
 *   2026-09-30T11:54:08+10:00: https://github.com/piscinajs/piscina/blob/055e0c4e1c2cdfb751fb8abc89c9d1acf67a18a1/src/index.ts#L119
 *   and #L436-L449].
 * [source: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 * [tested: test/workspace-worker.test.ts, tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import { pack, unpack, type Packet } from "./codec.js";
import type { Bench, Operations, Result } from "./service.js";

/** A bench over one worker, saying whether that worker has failed. */
export interface WorkerBench extends Bench {
  dispose(): void;
  /** The error that stopped this worker, or null while it takes calls. */
  readonly failure: Error | null;
}

/**
 * A bench over one worker. `next` numbers its requests; a pool hands all its
 * workers one numbering, so a request id names one worker's request alone.
 */
export function workerBench(worker: Worker, next: () => number = counter()): WorkerBench {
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
        const id = next();
        pending.set(id, { resolve: (value) => resolve(value as Result<K>), reject });
        try { worker.postMessage({ id, method, packet: pack(args) }); }
        catch (error) { pending.delete(id); reject(error); }
      });
    },
    dispose: () => stop(new Error("The workspace was closed.")),
    get failure() { return failed; },
  };
}

/** Request ids from one, one sequence per numbering. */
function counter(): () => number {
  let sequence = 0;
  return () => ++sequence;
}

/**
 * The operations that need nothing but their arguments: a recording boots,
 * uses and disposes its own engine, and a layout reads only what it is given.
 * The rest read or edit source through a worker's metadata engine.
 */
const STATELESS: ReadonlySet<keyof Operations> = new Set<keyof Operations>(["reduce", "layout"]);

/**
 * How many recordings a device runs at once: half its logical processors and
 * at most four, the WebAssembly thread count ONNX Runtime Web defaults to, one
 * where the browser reports no processors [source 2026-09-30T11:54:08+10:00:
 * https://github.com/microsoft/onnxruntime/blob/39e585ff2bf8c91739424aacabbab027f4d9aa17/js/web/lib/backend-wasm.ts#L54];
 * and on a device reporting 2 GiB of memory or less one, 4 GiB or less two, as
 * tikzjax bounds its pool of WebAssembly TeX engines [source
 * 2026-09-30T11:55:49+10:00: https://github.com/rod2ik/tikzjax/blob/8228128a03112efd735309bdaa292cca5a3500df/src/index.js#L5510-L5530].
 * A recording holds its realm's 78 MiB and its engine's 19.25 MiB of linear
 * memory while it runs [measured 2026-09-30T11:52:00+10:00:
 * docs/journal/2026-09-30-a-pool-of-workers.md and 2026-09-29-one-recorded-run.md].
 * `memoryGiB` is `navigator.deviceMemory`, which only Chromium reports.
 */
export function poolLimit(cores: number | undefined, memoryGiB: number | undefined): number {
  const byCores = Math.min(4, Math.ceil((cores || 1) / 2));
  const byMemory = memoryGiB === undefined || !Number.isFinite(memoryGiB) ? byCores
    : memoryGiB <= 2 ? 1 : memoryGiB <= 4 ? 2 : byCores;
  return Math.max(1, Math.min(byCores, byMemory));
}

/**
 * Engine operations over up to `limit` workers, started only as calls need them.
 * Time: O(W) per call to choose a worker, W workers started.
 */
export function workerPool(spawn: () => Worker, limit: number): Bench & { dispose(): void } {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`a worker pool needs at least one worker, got ${limit}`);
  const members: { readonly bench: WorkerBench; inFlight: number }[] = [];
  const next = counter();
  const join = () => {
    const member = { bench: workerBench(spawn(), next), inFlight: 0 };
    members.push(member);
    return member;
  };
  join();
  let closed: Error | null = null;
  // A task later, since the drain hands a freed worker its next recording in
  // the task that freed it: a worker still idle then has nothing coming. The
  // first worker stays, holding the metadata engine every source operation uses.
  const retire = (member: (typeof members)[number]): void => {
    setTimeout(() => {
      const at = members.indexOf(member);
      if (at <= 0 || member.inFlight > 0) return;
      members.splice(at, 1);
      member.bench.dispose();
    }, 0);
  };
  const send = <K extends keyof Operations>(member: (typeof members)[number], method: K,
    args: Parameters<Operations[K]>): Promise<Result<K>> => {
    member.inFlight += 1;
    return member.bench.call(method, ...args).finally(() => {
      member.inFlight -= 1;
      if (member.inFlight === 0 && member !== members[0]) retire(member);
    });
  };
  return {
    capacity: limit,
    call<K extends keyof Operations>(method: K, ...args: Parameters<Operations[K]>): Promise<Result<K>> {
      if (closed) return Promise.reject(closed);
      if (!STATELESS.has(method)) return send(members[0]!, method, args);
      const live = members.filter((member) => member.bench.failure === null);
      const idle = live.find((member) => member.inFlight === 0);
      if (idle !== undefined) return send(idle, method, args);
      if (members.length < limit) return send(join(), method, args);
      // Every worker started: the live one with least in flight queues it. With
      // none live, the first worker's failure is the answer, as it was for one.
      const least = live.reduce<(typeof members)[number] | undefined>(
        (best, member) => best === undefined || member.inFlight < best.inFlight ? member : best, undefined);
      return send(least ?? members[0]!, method, args);
    },
    dispose: () => {
      closed = new Error("The workspace was closed.");
      for (const member of members.splice(0)) member.bench.dispose();
    },
  };
}
