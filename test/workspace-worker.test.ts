/** Purpose: check atom transport and runtime results at the worker boundary.
 * Owns resources: the live engine is disposed after the semantic differential.
 * [source 2026-09-29T12:42:35+10:00: test/workspace-worker.test.ts: engine.dispose
 * in the semantic differential's finally]
 * Guarantees: shared and cyclic records, Maps and Sets retain a bijection of
 *   object identities, a Map's keys included, and the worker's block plan is
 *   `blockPlan`'s through the codec.
 * [tested 2026-09-29T12:43:49+10:00: 300 generated graphs in the worker transport
 * property; ai-battery-1/ai-tmp/ai-codec-162-test.log, four selected checks passed]
 *   A worker pool routes, bounds and retires its workers over scripted ports
 *   that answer only when told, so every interleaving it checks is chosen.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { Atom, exprOf, sym, G, V, float as floatAtom } from "tsmetta";
import { open } from "../src/engine.js";
import { pack, unpack } from "../src/workspace/codec.js";
import { engineService } from "../src/workspace/service.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { poolLimit, workerBench, workerPool } from "../src/workspace/worker-client.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { blockPacing, blocksOf, restoreRun, runOf, drawingOf } from "../src/workspace/run.js";
import { ProgressCurve, SettleCurve } from "../src/motion.js";

test("worker atom transport preserves identity, numeric kinds and deep expressions", () => {
  fc.assert(fc.property(fc.bigInt(), fc.double({ noNaN: true, noDefaultInfinity: true }), fc.string(), (integer, float, string) => {
    // The engine canonicalizes exactly representable integers to host numbers;
    // FloatAtom retains 0.0 versus 0. See tsmetta/wire numberAtom.
    const value = integer >= BigInt(Number.MIN_SAFE_INTEGER) && integer <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(integer) : integer;
    const atom = exprOf([sym("f"), G(value), floatAtom(float), G(string), V.x!]);
    const record = { atom, again: [atom, { value: atom }] };
    assert.deepEqual(unpack(structuredClone(pack(record))), record);
  }), { seed: 927, numRuns: 100 });
  let deep = sym("leaf") as ReturnType<typeof exprOf> | ReturnType<typeof sym>;
  for (let i = 0; i < 10000; i++) deep = exprOf([deep]);
  assert.equal(unpack(structuredClone(pack(deep))), deep);
  assert.deepEqual(unpack(structuredClone(pack(DEFAULT_GRAPHER_SETTINGS))), DEFAULT_GRAPHER_SETTINGS);
});

test("worker transport preserves all object identities in shared and cyclic record graphs", () => {
  fc.assert(fc.property(
    fc.array(fc.record({
      kind: fc.constantFrom("array", "record", "map", "set"), value: fc.string(),
      links: fc.array(fc.nat(), { maxLength: 6 }),
    }), { minLength: 1, maxLength: 24 }),
    fc.boolean(), fc.double({ min: 0, max: 1, noNaN: true }),
    (descriptions, cyclic, middle) => {
      const progress = new ProgressCurve([0, middle, 1]);
      const settle = new SettleCurve([0, middle, 1]);
      const leaves = [sym("shared"), exprOf([sym("f"), G(middle)]), progress, settle,
        new ProgressCurve([0, middle, 1]), new SettleCurve([0, middle, 1]), progress.samples, settle.samples];
      // A Map keyed by the graph's own objects is how a block plan's arrivals
      // name their slots, so keys are drawn from the graph too.
      const nodes: (unknown[] | Record<string, unknown> | Map<unknown, unknown> | Set<unknown>)[] = descriptions.map(({ kind }) =>
        kind === "array" ? [] : kind === "map" ? new Map() : kind === "set" ? new Set() : {});
      const all = [...leaves, ...nodes];
      descriptions.forEach(({ links, value, kind }, index) => {
        const node = nodes[index]!;
        const count = cyclic ? all.length : leaves.length + index;
        const children = links.map(link => all[link % count]);
        if (kind === "array") (node as unknown[]).push(value, ...children);
        else if (kind === "map") children.forEach((child, at) => (node as Map<unknown, unknown>).set(at % 2 === 0 ? child : `${value}${at}`, child));
        else if (kind === "set") for (const child of [value, ...children]) (node as Set<unknown>).add(child);
        else Object.assign(node, { value, children });
      });
      const source: Record<string, unknown> = { all, again: all, progress, settle };
      if (cyclic) source.self = source;
      const result = unpack(structuredClone(pack(source)));
      assert.deepEqual(result, source);
      // A bijection on reachable objects establishes identity for every pair
      // of paths, including paths that traverse a cycle more than once.
      const forward = new Map<object, object>(), reverse = new Map<object, object>();
      const pairs: [unknown, unknown][] = [[source, result]];
      for (let index = 0; index < pairs.length; index++) {
        const [before, after] = pairs[index]!;
        if (before === null || typeof before !== "object") {
          assert.deepEqual(after, before); continue;
        }
        assert.ok(after !== null && typeof after === "object");
        if (forward.has(before)) { assert.equal(after, forward.get(before)); continue; }
        assert.ok(!reverse.has(after), "distinct input objects must stay distinct");
        forward.set(before, after); reverse.set(after, before);
        if (before instanceof Atom) continue;
        if (before instanceof Map || before instanceof Set) {
          assert.equal(Object.getPrototypeOf(after), Object.getPrototypeOf(before));
          const was = [...before.entries()], now = [...(after as Map<unknown, unknown> | Set<unknown>).entries()];
          assert.equal(now.length, was.length);
          was.forEach(([key, one], at) => pairs.push([key, now[at]![0]], [one, now[at]![1]]));
          continue;
        }
        assert.deepEqual(Object.keys(after), Object.keys(before));
        for (const key of Object.keys(before)) pairs.push([
          (before as Record<string, unknown>)[key], (after as Record<string, unknown>)[key],
        ]);
      }
    },
  ), { seed: 290929, numRuns: 300 });
});

test("worker records keep sparse arrays and own prototype-named fields", () => {
  const sparse = new Array(5); sparse[2] = { n: 1 };
  const source = Object.fromEntries([["__proto__", sparse], ["again", sparse]]);
  const copied = unpack(structuredClone(pack(source))) as typeof source;
  assert.deepEqual(copied, source);
  assert.equal(copied.__proto__, copied.again);
  assert.equal(Object.getPrototypeOf(copied), Object.prototype);
});

test("all semantic regression cases survive the actual worker codec", async () => {
  const cases = JSON.parse(readFileSync(new URL("./fixtures/catalog-cases.json", import.meta.url), "utf8")) as typeof CATALOG;
  const engine = await open();
  try {
    const service = engineService(engine);
    // The bundler embeds this acyclic metadata as JSON; live runs use the
    // structured-clone graph representation and can contain cycles.
    const language = service.ready();
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(language)))), language);
    for (const example of [...cases, ...CATALOG]) {
      const result = await service.reduce(example.source);
      assert.deepEqual(unpack(structuredClone(pack(result))), result, example.id);
      if (CATALOG.includes(example)) {
        const restored = restoreRun(result.layout);
        const local = runOf(result.layout.semantic);
        for (const at of [0, Math.floor(local.count / 2), local.count - 1]) {
          assert.equal(drawingOf(restored, at, DEFAULT_GRAPHER_SETTINGS, "check-"), drawingOf(local, at, DEFAULT_GRAPHER_SETTINGS, "check-"), example.id);
        }
      }
    }
  } finally { engine.dispose(); }
});

test("worker requests correlate out of order and reject on disposal or transport failure", async () => {
  class WorkerPort extends EventTarget {
    messages: { id: number }[] = [];
    terminated = false;
    postMessage(message: { id: number }) { this.messages.push(message); }
    terminate() { this.terminated = true; }
  }
  for (const failure of ["dispose", "messageerror"] as const) {
    const port = new WorkerPort();
    const bench = workerBench(port as unknown as Worker);
    const first = bench.call("forms", "a");
    const second = bench.call("forms", "b");
    port.dispatchEvent(new MessageEvent("message", { data: { id: port.messages[1]!.id, packet: pack([]) } }));
    assert.deepEqual(await second, []);
    const rejected = assert.rejects(first, /closed|unreadable/);
    if (failure === "dispose") bench.dispose();
    else port.dispatchEvent(new MessageEvent("messageerror"));
    await rejected;
    assert.equal(port.terminated, true);
    await assert.rejects(bench.call("forms", "c"), /closed|unreadable/);
  }
});

/** A worker that records what it is sent and answers only when a test says. */
class WorkerPort extends EventTarget {
  messages: { id: number; method: string }[] = [];
  terminated = false;
  postMessage(message: { id: number; method: string }) { this.messages.push(message); }
  terminate() { this.terminated = true; }
  answer(at: number, value: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data: { id: this.messages[at]!.id, packet: pack(value) } }));
  }
}

/** A pool over scripted ports, each port kept in `ports` in the order it started. */
function scriptedPool(limit: number): { pool: ReturnType<typeof workerPool>; ports: WorkerPort[] } {
  const ports: WorkerPort[] = [];
  return { pool: workerPool(() => { const port = new WorkerPort(); ports.push(port); return port as unknown as Worker; }, limit), ports };
}

/** The next macrotask, after every timer already due. */
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("a worker pool keeps source operations on its first worker and spreads recordings over idle workers up to its limit", async () => {
  const { pool, ports } = scriptedPool(3);
  assert.equal(pool.capacity, 3);
  assert.equal(ports.length, 1, "one worker until a call needs another");
  const forms = pool.call("forms", "a");
  assert.equal(ports[0]!.messages[0]!.method, "forms");
  // The first worker is busy, so each recording starts a worker of its own.
  const first = pool.call("reduce", "!(f)");
  const second = pool.call("reduce", "!(g)");
  assert.equal(ports.length, 3);
  assert.deepEqual(ports.map((port) => port.messages.map((one) => one.method)), [["forms"], ["reduce"], ["reduce"]]);
  // At the limit, a recording queues on a live worker with least in flight.
  const third = pool.call("reduce", "!(h)");
  assert.equal(ports.length, 3);
  assert.equal(ports[0]!.messages[1]!.method, "reduce");
  // A source operation goes to the first worker however busy it is.
  const edit = pool.call("format", "b");
  assert.equal(ports[0]!.messages[2]!.method, "format");
  ports[2]!.answer(0, "second");
  assert.equal(await second, "second");
  ports[0]!.answer(1, "third");
  assert.equal(await third, "third");
  // An idle worker takes the next recording before any new one starts.
  const fourth = pool.call("reduce", "!(i)");
  assert.equal(ports.length, 3);
  assert.equal(ports[2]!.messages[1]!.method, "reduce");
  // A worker that fails rejects only what it was holding, and takes nothing more.
  const failing = assert.rejects(first, /failed/);
  ports[1]!.dispatchEvent(new Event("error"));
  await failing;
  assert.equal(ports[1]!.terminated, true);
  const fifth = pool.call("reduce", "!(j)");
  assert.equal(ports[1]!.messages.length, 1);
  ports[0]!.answer(0, []);
  ports[0]!.answer(2, "b");
  ports[2]!.answer(1, "fourth");
  assert.deepEqual(await forms, []);
  assert.equal(await edit, "b");
  assert.equal(await fourth, "fourth");
  const closing = assert.rejects(fifth, /closed/);
  pool.dispose();
  await closing;
  assert.ok(ports.every((port) => port.terminated));
  await assert.rejects(pool.call("reduce", "!(k)"), /closed/);
});

test("a worker pool retires every worker but its first a task after it goes idle, unless a call reaches it first", async () => {
  const { pool, ports } = scriptedPool(3);
  const a = pool.call("reduce", "!(a)");
  const b = pool.call("reduce", "!(b)");
  const c = pool.call("reduce", "!(c)");
  assert.equal(ports.length, 3);
  ports[1]!.answer(0, "b");
  assert.equal(await b, "b");
  // The drain hands a freed worker its next recording in the task that freed it.
  const d = pool.call("reduce", "!(d)");
  assert.equal(ports[1]!.messages[1]!.method, "reduce");
  ports[2]!.answer(0, "c");
  assert.equal(await c, "c");
  await nextTask();
  assert.deepEqual(ports.map((port) => port.terminated), [false, false, true], "only the idle surplus worker retires");
  ports[1]!.answer(1, "d");
  ports[0]!.answer(0, "a");
  assert.deepEqual([await a, await d], ["a", "d"]);
  await nextTask();
  assert.deepEqual(ports.map((port) => port.terminated), [false, true, true], "the first worker stays at rest");
  // A later burst starts workers again, numbering on from the pool's one sequence.
  const e = pool.call("reduce", "!(e)");
  const f = pool.call("reduce", "!(f)");
  assert.equal(ports.length, 4);
  assert.deepEqual([ports[0]!.messages.length, ports[3]!.messages.length], [2, 1]);
  const ids = ports.flatMap((port) => port.messages.map((one) => one.id));
  assert.equal(new Set(ids).size, ids.length, "one request id per call across every worker the pool started");
  ports[0]!.answer(1, "e");
  ports[3]!.answer(0, "f");
  assert.deepEqual([await e, await f], ["e", "f"]);
  pool.dispose();
  assert.ok(ports.every((port) => port.terminated));
  // A retirement still due when the pool closed finds nothing left to retire.
  await nextTask();
  await assert.rejects(pool.call("reduce", "!(g)"), /closed/);
});

test("poolLimit runs half a device's logical processors at most four at once, fewer on a device reporting 4 GiB or less", () => {
  // ONNX Runtime Web's thread counts and tikzjax's memory tiers, from their sources.
  const cases: [number | undefined, number | undefined, number][] = [
    [32, 8, 4], [8, undefined, 4], [6, 8, 3], [4, 8, 2], [2, 8, 1], [1, undefined, 1],
    [0, undefined, 1], [undefined, undefined, 1], [16, 4, 2], [16, 2, 1], [16, 0.25, 1], [3, 4, 2],
  ];
  for (const [cores, memory, limit] of cases) assert.equal(poolLimit(cores, memory), limit, `${cores} processors, ${memory} GiB`);
  const cores = fc.option(fc.integer({ min: 0, max: 1024 }), { nil: undefined });
  const memory = fc.option(fc.constantFrom(0.25, 0.5, 1, 2, 4, 8), { nil: undefined });
  fc.assert(fc.property(cores, memory, fc.integer({ min: 0, max: 1024 }), (processors, gib, more) => {
    const limit = poolLimit(processors, gib);
    assert.ok(Number.isInteger(limit) && limit >= 1 && limit <= 4);
    assert.ok(limit <= Math.max(1, Math.ceil((processors ?? 0) / 2)), "never more than half the processors, rounded up");
    if (gib !== undefined && gib <= 2) assert.equal(limit, 1);
    if (gib !== undefined && gib <= 4) assert.ok(limit <= 2);
    // More processors or more memory never shrink the pool, and an unreported
    // memory bounds it no more than the largest reported one.
    assert.ok(poolLimit((processors ?? 0) + more, gib) >= limit);
    assert.ok(poolLimit(processors, gib === undefined ? undefined : 8) >= limit);
    assert.equal(poolLimit(processors, undefined), poolLimit(processors, 8));
  }), { seed: 30013, numRuns: 500 });
});

test("the worker lays a run out as blocks as blocksOf does, and the plan crosses the codec whole", async () => {
  const engine = await open();
  try {
    const service = engineService(engine);
    for (const id of ["factorial", "let-star"]) {
      const example = CATALOG.find((one) => one.id === id)!;
      const semantic = (await service.reduce(example.source)).layout.semantic;
      const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
      const plan = service.blocks(semantic, blockPacing(run, DEFAULT_GRAPHER_SETTINGS, run.layoutWidth));
      assert.deepStrictEqual(plan, blocksOf(run, DEFAULT_GRAPHER_SETTINGS), `${id}: the worker's plan is blocksOf's`);
      assert.deepStrictEqual(unpack(structuredClone(pack(plan))), plan, `${id}: the plan survives the codec`);
    }
  } finally { engine.dispose(); }
});
