/**
 * Purpose: require completed room-input scopes to release their native engines.
 * Owns resources: a child with explicit garbage collection runs this check when
 *   the test runner has no GC door; every native engine is disposed in finally.
 * [source 2026-09-29T12:02:11+10:00: test/cli.test.ts execFile pattern and
 *   ai-tmp/ai-room-lifetime-141.mjs paired weak-reference probe]
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { ROOM_INPUTS, withRoomInput } from "./example-rooms.js";

test("completed room-input scopes release disposed engines after success and failure", async () => {
  if (globalThis.gc === undefined) {
    const env = { ...process.env };
    // The runner's child-v8 protocol belongs to its own child, not this
    // explicitly collected subprocess whose assertion must remain readable.
    // [source 2026-09-29T12:13:26+10:00: Node.js 22.22.1 embedded
    // internal/test_runner/runner and internal/test_runner/utils]
    delete env.NODE_TEST_CONTEXT;
    try { await promisify(execFile)(process.execPath, ["--expose-gc", fileURLToPath(import.meta.url)], { env }); }
    catch (error) {
      const child = error as Error & { stdout: string; stderr: string };
      throw new Error(`${child.message}\n${child.stdout}${child.stderr}`, { cause: error });
    }
    return;
  }
  const original = MeTTa.boot;
  const references: WeakRef<MeTTa>[] = [];
  MeTTa.boot = async function (...args: Parameters<typeof MeTTa.boot>) {
    const engine = await original.apply(MeTTa, args);
    references.push(new WeakRef(engine));
    return engine;
  };
  try {
    for (const fails of [false, true]) {
      const scope = withRoomInput(ROOM_INPUTS[fails ? 1 : 0], async () => {
        const engine = await open();
        try {
          engine.run("!(current-time)");
          if (fails) throw new Error("room-input lifetime check");
        } finally { engine.dispose(); }
      });
      if (fails) await assert.rejects(scope, /room-input lifetime check/);
      else await scope;
      // A weak reference stays live during its current job. Cross that
      // boundary before each collection, as the paired probe does.
      await setImmediate(); globalThis.gc();
      await setImmediate(); globalThis.gc();
      assert.equal(references.filter(reference => reference.deref() !== undefined).length, 0,
        `completed ${fails ? "failed" : "successful"} room input retained a native engine`);
    }
  } finally { MeTTa.boot = original; }
});
