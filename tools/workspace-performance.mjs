// Purpose: measure equal workspace workloads and retain CPU profiles and drawings.
// Assumes: workspace-page.mjs --measure owns a loaded Chrome page and profiler.
// Guarantees: each row names its workload size, clock samples and rendered output.
// Owns resources: the caller closes the CDP session and browser on every outcome.
// Worker completion uses timer polling while the application clock is frozen.
// [source 2026-09-30T11:58:41+10:00: workspace-page.mjs carries each worker
// response's boot measure on the answer, kept in the page under the request's id]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { freezeFrames } from "./workspace-camera.mjs";

export async function measureWorkspace(page, profiler, output, sizes = [4, 16, 64]) {
  const rows = [];
  const profiles = [];
  async function profile(name) {
    const { profile } = await profiler.send("Profiler.stop");
    await writeFile(join(output, `performance-${name}.cpuprofile`), JSON.stringify(profile));
    const totals = new Map();
    const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
    profile.samples?.forEach((id, i) => {
      const call = nodes.get(id).callFrame;
      const key = `${call.functionName || '(anonymous)'}:${call.lineNumber}`;
      totals.set(key, (totals.get(key) ?? 0) + profile.timeDeltas[i]);
    });
    profiles.push({ name, selfMs: [...totals].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, us]) => [name, us / 1000]) });
    await profiler.send("Profiler.start");
  }
  const bootDuration = async (source) => {
    const id = await page.evaluate(source => globalThis.__programRequests.findLast(one => one.source === source)?.id, source);
    // A pool numbers every worker's requests from one sequence, so an id is one
    // request whichever worker answered it, and the answer brought its timing
    // to the page before the pool could retire that worker.
    const timing = await page.evaluate(id => globalThis.__programTimings.get(id), id);
    assert.ok(timing, `the worker completed its own request ${id}`);
    return { workerBootMs: timing.bootMs, workerEngines: timing.boots,
      bootMemoryBytes: timing.bootMemoryBytes, memoryBytes: timing.memoryBytes };
  };
  const opening = await page.evaluate(() => globalThis.workspaceApp.workspace.programs.find(one => one.id === globalThis.workspaceApp.workspace.selected).source);
  // The page check stamped first readiness before waiting for the recordings
  // after it; the rest of this row is read once they have answered.
  rows.push({ ...await page.evaluate(() => ({ workload: "startup", elapsed: globalThis.__firstReady, costs: globalThis.workspaceApp.costs,
    programs: globalThis.workspaceApp.workspace.programs.length, ready: globalThis.workspaceApp.workspace.programs.filter((one) => one.run !== null).length,
    longTasks: globalThis.__startupLongTasks, paints: globalThis.__startupPaints,
    mainThreadEngines: globalThis.__mettagrapherBoots })), ...await bootDuration(opening) });
  await freezeFrames(page);
  await profile("startup");
  const examples = await page.evaluate(() => globalThis.workspaceApp.workspace.programs.map(({ id, name, run, source }) => ({ id, name, source, ready: run !== null })));
  for (const { id, name, ready, source } of examples) {
    if (ready) continue;
    const start = performance.now();
    await page.evaluate((id) => {
      const app = globalThis.workspaceApp;
      for (const one of app.workspace.programs) one.playing = false;
      app.clearCosts();
      document.querySelector(`.ws-card[data-id="${id}"]`).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    }, id);
    await page.waitForFunction((id) => {
      const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
      return one.run !== null || one.error !== null;
    }, id, { polling: 100 });
    const result = await page.evaluate((id) => {
      const app = globalThis.workspaceApp;
      const one = app.workspace.programs.find((one) => one.id === id);
      if (one.error !== null) throw new Error(one.error);
      return { frames: one.run.frames.length, costs: app.costs };
    }, id);
    rows.push({ workload: "example-load", name, ms: performance.now() - start, ...result, ...await bootDuration(source) });
  }
  rows.push({ workload: "examples-load", programs: examples.length,
    ms: await page.evaluate(() => performance.now()),
    boots: await Promise.all(examples.map(async ({ name, source }) => ({ name, ...await bootDuration(source) }))) });
  await profile("examples-load");
  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const size of sizes) {
    const source = Array.from({ length: size }, (_, i) => `!(+ ${i} 1)`).join("\n");
    const start = performance.now();
    const id = await page.evaluate(({ source, size }) => {
      const app = globalThis.workspaceApp;
      for (const one of app.workspace.programs) { one.visible = false; one.playing = false; }
      for (const node of document.querySelectorAll(".ws-graph")) node.style.display = "none";
      const canvas = document.querySelector(".ws-canvas");
      canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
      app.clearCosts();
      const id = app.add(`performance ${size}`, source);
      app.workspace.programs.find((one) => one.id === id).at = { x: 650, y: 470 };
      document.querySelector(`.ws-card[data-id="${id}"]`).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      return id;
    }, { source, size });
    await page.waitForFunction((id) => {
      const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
      return one.run !== null || one.error !== null;
    }, id, { polling: 100 });
    const metadata = await page.evaluate((id) => {
      const app = globalThis.workspaceApp;
      const one = app.workspace.programs.find((one) => one.id === id);
      if (one.error !== null) throw new Error(one.error);
      one.at = { x: 650, y: 470 };
      app.workspace.scale = Math.min(1, 1000 / one.run.width);
      app.workspace.pan = { x: 0, y: 0 };
      document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
      for (let i = 0; i < 40; i++) app.step(100);
      return { frames: one.run.frames.length, nodes: one.run.frames.reduce((n, frame) => n + frame.nodes.length, 0), costs: app.costs };
    }, id);
    rows.push({ workload: "edit", size, ms: performance.now() - start, ...metadata, ...await bootDuration(source) });
    await profile(`edit-${size}`);
    const card = page.locator(`.ws-card[data-id="${id}"]`);
    await card.click();
    for (const view of ["graph", "blocks"]) {
      if (view === "blocks") {
        await card.locator('[title="Draw it as nested blocks"]').click();
        // The worker lays a run out as blocks the first time its card is drawn so.
        await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
      }
      for (const workload of ["space-drag", "playback"]) {
        const result = await page.evaluate(({ id, workload }) => {
          const app = globalThis.workspaceApp;
          const one = app.workspace.programs.find((one) => one.id === id);
          const graph = document.querySelector(`.ws-graph[data-id="${id}"]`);
          const canvas = document.querySelector(".ws-canvas");
          const times = [];
          app.clearCosts();
          let mutations = 0;
          const observer = new MutationObserver((records) => { mutations += records.length; });
          observer.observe(graph, { subtree: true, childList: true, attributes: true });
          const original = one.source;
          if (workload === "space-drag") {
            const handle = graph.querySelector('.ws-space-handle[data-space="space:&self"]');
            const box = handle.getBoundingClientRect();
            const x = box.x + box.width / 2, y = box.y + box.height / 2;
            handle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, clientX: x, clientY: y }));
            for (let i = 0; i < 30; i++) {
              const start = performance.now();
              canvas.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: x + i + 1, clientY: y + i / 2 }));
              app.step(16);
              times.push(performance.now() - start);
            }
            canvas.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, clientX: x + 30, clientY: y + 14.5 }));
          } else {
            one.playing = true;
            for (let i = 0; i < 121; i++) {
              const start = performance.now();
              app.step(17);
              times.push(performance.now() - start);
            }
            one.playing = false;
          }
          mutations += observer.takeRecords().length;
          observer.disconnect();
          if (one.source !== original) throw new Error("performance probe changed source");
          return { times, mutations, costs: structuredClone(app.costs), cursor: one.cursor, svg: graph.innerHTML };
        }, { id, workload });
        const { svg, times, ...rest } = result;
        assert.ok(svg.includes("<svg"));
        const sorted = [...times].sort((a, b) => a - b);
        rows.push({ workload, size, view, ...rest, samples: times.length,
          ms: times.reduce((a, b) => a + b, 0), median: sorted[Math.floor(sorted.length / 2)],
          p95: sorted[Math.floor(sorted.length * 0.95)], hash: createHash("sha256").update(svg).digest("hex") });
        await profile(`${workload}-${view}-${size}`);
      }
    }
    await profiler.send("HeapProfiler.collectGarbage");
    rows.push({ workload: "retained-heap", size, ...(await profiler.send("Runtime.getHeapUsage")) });
  }
  await profiler.send("Profiler.stop");
  await writeFile(join(output, "workspace-performance.json"), JSON.stringify({ rows, profiles }, null, 2) + "\n");
  console.log(JSON.stringify(rows));
}
