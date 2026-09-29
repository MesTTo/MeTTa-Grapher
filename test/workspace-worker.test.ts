/** Purpose: check atom transport and runtime results at the worker boundary.
 * Owns resources: the live engine is disposed after the semantic differential.
 * [source 2026-09-29T12:42:35+10:00: test/workspace-worker.test.ts: engine.dispose
 * in the semantic differential's finally]
 * Guarantees: shared and cyclic records retain a bijection of object identities.
 * [tested 2026-09-29T12:43:49+10:00: 300 generated graphs in the worker transport
 * property; ai-battery-1/ai-tmp/ai-codec-162-test.log, four selected checks passed]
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
import { workerBench } from "../src/workspace/worker-client.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { restoreRun, runOf, drawingOf } from "../src/workspace/run.js";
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
      array: fc.boolean(), value: fc.string(),
      links: fc.array(fc.nat(), { maxLength: 6 }),
    }), { minLength: 1, maxLength: 24 }),
    fc.boolean(), fc.double({ min: 0, max: 1, noNaN: true }),
    (descriptions, cyclic, middle) => {
      const progress = new ProgressCurve([0, middle, 1]);
      const settle = new SettleCurve([0, middle, 1]);
      const leaves = [sym("shared"), exprOf([sym("f"), G(middle)]), progress, settle,
        new ProgressCurve([0, middle, 1]), new SettleCurve([0, middle, 1]), progress.samples, settle.samples];
      const nodes: (unknown[] | Record<string, unknown>)[] = descriptions.map(({ array }) => array ? [] : {});
      const all = [...leaves, ...nodes];
      descriptions.forEach(({ links, value, array }, index) => {
        const node = nodes[index]!;
        const count = cyclic ? all.length : leaves.length + index;
        const children = links.map(link => all[link % count]);
        if (array) (node as unknown[]).push(value, ...children);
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
