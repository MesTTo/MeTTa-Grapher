// Purpose: check a stored equation's fixed-size flash and lifted copy in both
//   live workspace lanes, and save departure, lift, flight and landing pictures.
// Assumes: the caller supplies the real browser bundle. Each measured program
//   is paused while its camera can still move on native animation frames.
// [source 2026-09-29T23:09:00+10:00: checkWorkspaceFiring sets playing=false
//   before every sample; workspace-typography.mjs reloads the preceding page]
// Owns resources: pictures and a geometry receipt in the caller's scratch folder;
//   the caller owns Chrome. Reduced motion is restored after every measurement.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function checkWorkspaceFiring(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  while (await page.locator(".ws-card").count()) {
    await page.locator(".ws-card").first().click();
    await page.getByRole("button", { name: "Remove program", exact: true }).click();
  }
  const id = await page.evaluate(() => globalThis.workspaceApp.add("A rule copy leaves its source", "(= (inc $n) (+ $n 1))\n!(inc 2)"));
  const card = page.locator(`.ws-card[data-id="${id}"]`), graph = page.locator(`.ws-graph[data-id="${id}"]`);
  await card.locator(".ws-name").click();
  await page.waitForFunction(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    return one?.run != null || one?.error != null;
  }, id);
  await card.getByRole("button", { name: "Blocks", exact: true }).click();
  const info = await page.evaluate(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    if (one.error) throw new Error(one.error);
    one.playing = false;
    const run = one.run, step = run.frames.findIndex(p => p.bag?.fired?.length);
    if (step <= 0) throw new Error("the stored inc equation never fires");
    const birth = run.frames[step].bag.fired[0];
    const root = run.prepared[step - 1].slots.find(p => p.cell === birth.from && p.at.length === 0);
    const block = run.blocks.primitives[step - 1].find(p => p.key.startsWith("b:") && p.dataPath === `[${birth.from}]`);
    const start = run.paces.slice(0, step - 1).reduce((sum, p) => sum + p.drawings, 0);
    const count = run.paces[step - 1].drawings;
    return { birth, root: [root.x, root.y], blockPath: block.dataPath,
      beats: ["departure", "lift", "flight", "landing"].map((name, i) => ({ name,
        drawing: start + Math.round(count * [0, .5, .75, 1][i]) })) };
  }, id);
  const receipt = [];
  for (const lane of ["graph", "blocks"]) {
    const sizes = [];
    for (const beat of info.beats) {
      await page.evaluate(({ id, lane, drawing }) => {
        const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
        one.view = lane; one.cursor = drawing; one.playing = false;
        document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
      }, { id, lane, drawing: beat.drawing });
      await card.locator(".ws-name").click();
      await graph.locator("svg").waitFor();
      await graph.evaluate(node => Promise.all(node.getAnimations().map(p => p.finished)));
      const measure = () => graph.evaluate((graph, { lane, info }) => {
        const root = lane === "graph" ? [...graph.querySelectorAll(".mg-node")].find(node => {
          const m = node.transform.baseVal.consolidate().matrix;
          return Math.abs(m.e - info.root[0]) < .02 && Math.abs(m.f - info.root[1]) < .02;
        })?.querySelector("polygon") : [...graph.querySelectorAll("path[data-path]")].find(p => p.dataset.path === info.blockPath);
        if (!root) throw new Error(`${lane}: the stored equation is missing`);
        const bounds = root.getBBox();
        const born = [...graph.querySelectorAll(".mg-bag-born")].filter(p => p.dataset.cell === info.birth.cell);
        return { size: [bounds.width, bounds.height], fill: root.getAttribute("fill"),
          strength: root.getAttribute("stroke-opacity"), births: born.length,
          hatch: born.some(p => p.querySelector('path[fill^="url("]')), shadows: graph.querySelectorAll(".mg-bag-shadow").length };
      }, { lane, info });
      const measured = await measure();
      sizes.push(measured.size);
      if (beat.name === "lift" || beat.name === "flight") {
        assert.equal(measured.births, 1, `${lane}: one rule copy`);
        assert.ok(measured.hatch && measured.shadows === 1, `${lane}: the common birth hatch and shadow`);
      } else assert.equal(measured.births, 0, `${lane}: no settled birth decoration`);
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.deepEqual(await measure(), measured, `${lane}: reduced motion retains firing geometry`);
      } finally { await page.emulateMedia({ reducedMotion: null }); }
      await writeFile(join(scratch, `ai-rule-firing-${lane}-${beat.name}.svg`), await graph.locator(":scope > svg").evaluate(p => p.outerHTML));
      await graph.screenshot({ path: join(scratch, `ai-rule-firing-${lane}-${beat.name}.png`) });
      receipt.push({ lane, ...beat, ...measured });
    }
    for (const size of sizes) size.forEach((n, i) => assert.ok(Math.abs(n - sizes[0][i]) < .01, `${lane}: the stored equation swelled`));
    const first = receipt.find(p => p.lane === lane), last = receipt.at(-1);
    assert.deepEqual([last.fill, last.strength], [first.fill, first.strength], `${lane}: resting palette restored`);
  }
  await writeFile(join(scratch, "ai-rule-firing-chrome.json"), JSON.stringify(receipt, null, 2));
  console.log("rule firing: fixed source dimensions, one lifted and hatched copy, resting endpoints and reduced motion checked in both lanes; eight pictures saved");
}
