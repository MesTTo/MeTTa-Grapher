/** Purpose: check atom transport and runtime results at the worker boundary.
 * Owns resources: the live engine is disposed after the semantic differential.
 * [tested: node --test build/test/workspace-worker.test.js; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { exprOf, sym, G, V, float as floatAtom } from "tsmetta";
import { open } from "../src/engine.js";
import { pack, unpack } from "../src/workspace/codec.js";
import { engineService } from "../src/workspace/service.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { workerBench } from "../src/workspace/worker-client.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { restoreRun, runOf, drawingOf } from "../src/workspace/run.js";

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

test("all semantic regression cases survive the actual worker codec", async () => {
  const cases = JSON.parse(readFileSync(new URL("./fixtures/catalog-cases.json", import.meta.url), "utf8")) as typeof CATALOG;
  const engine = await open();
  try {
    const service = engineService(engine);
    for (const example of [...cases, ...CATALOG]) {
      const result = service.reduce(example.source);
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
