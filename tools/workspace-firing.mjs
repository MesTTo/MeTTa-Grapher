// Purpose: measure factorial's first firing in both workspace lanes, including
//   its flight hold, release after arrival, fixed size and raised paint order,
//   and save departure, lift, flight, arrival, release and rest pictures.
// Assumes: the caller supplies the real browser bundle with its frames frozen.
//   Each measured program is paused while its camera can still move on native
//   animation frames [source 2026-09-29T23:09:00+10:00: checkWorkspaceFiring
//   sets playing=false before every sample; workspace-typography.mjs reloads
//   the preceding page].
// Owns resources: pictures and a geometry receipt in the caller's scratch folder;
//   the caller owns Chrome. Reduced motion is restored after every measurement.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function captureWorkspaceFiring(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  while (await page.locator(".ws-card").count()) {
    await page.locator(".ws-card").first().click();
    await page.getByRole("button", { name: "Remove program", exact: true }).click();
  }
  const source = await readFile(new URL("../examples/factorial.metta", import.meta.url), "utf8");
  const id = await page.evaluate(source => globalThis.workspaceApp.add("Factorial: a rule copy leaves its source", source), source);
  const card = page.locator(`.ws-card[data-id="${id}"]`), graph = page.locator(`.ws-graph[data-id="${id}"]`);
  await card.locator(".ws-name").click();
  await page.waitForFunction(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    return one?.run != null || one?.error != null;
  }, id);
  await card.getByRole("button", { name: "Blocks", exact: true }).click();
  // The worker lays a run out as blocks the first time its card is drawn so.
  await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
  const info = await page.evaluate(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    if (one.error) throw new Error(one.error);
    one.playing = false;
    const run = one.run, step = run.frames.findIndex(p => p.bag?.fired?.length);
    if (step <= 0 || step + 1 >= run.frames.length) throw new Error("factorial needs a firing and its release");
    const birth = run.frames[step].bag.fired[0];
    const root = run.prepared[step - 1].slots.find(p => p.cell === birth.from && p.at.length === 0);
    const block = run.blocks.primitives[step - 1].find(p => p.key.startsWith("b:") && p.dataPath === `[${birth.from}]`);
    const start = run.paces.slice(0, step - 1).reduce((sum, p) => sum + p.drawings, 0);
    const count = run.paces[step - 1].drawings, next = run.paces[step].drawings;
    const before = run.prepared[step - 1], after = run.prepared[step];
    const stored = new Set(before.slots.filter(p => before.regions.some(r => r.key === before.containment.cells[p.cell ?? p.slot] && r.style === "space")).map(p => p.cell));
    const active = new Set([...before.slots, ...after.slots].filter(p => p.active).map(p => p.cell));
    active.add(birth.cell);
    const layer = cell => cell === birth.from ? 1 : active.has(cell) ? 2 : stored.has(cell) ? 0 : null;
    const nodeLayers = Object.fromEntries([...before.slots, ...after.slots].map(p => [p.key, layer(p.cell)]));
    const cells = [...new Set([...before.slots, ...after.slots].map(p => p.cell))];
    const blockLayers = Object.fromEntries([step - 1, step, step + 1].flatMap(i => run.blocks.primitives[i].map(p => {
      const path = p.key.slice(2);
      const cell = cells.find(cell => path.startsWith(`[${cell}]`) || path.startsWith(`[${cell},`));
      return [p.identity || p.key, layer(cell)];
    })));
    return { birth, rootKey: root.key, blockPath: block.dataPath, blockIdentity: block.identity || block.key,
      activeStrength: root.unfaded.borderOpacity, nodeLayers, blockLayers,
      beats: ["departure", "lift", "flight", "arrival", "release", "rest"].map((name, i) => ({ name,
        drawing: start + Math.round([0, count * .5, count * .75, count, count + next * .5, count + next][i]) })) };
  }, id);
  const receipt = [];
  await card.getByRole("button", { name: "Frames", exact: true }).click();
  for (const lane of ["graph", "blocks"]) {
    await card.getByRole("button", { name: lane === "graph" ? "Graph" : "Blocks", exact: true }).click();
    const sizes = [];
    for (const beat of info.beats) {
      const scrub = card.getByRole("slider", { name: "Animation position" });
      await scrub.fill(String(beat.drawing));
      await scrub.dispatchEvent("input");
      await card.locator(".ws-name").click();
      await page.evaluate(() => globalThis.workspaceApp.step(10_000));
      await graph.locator("svg").waitFor();
      await graph.evaluate(node => Promise.all(node.getAnimations().map(p => p.finished)));
      const measure = () => graph.evaluate((graph, { lane, info }) => {
        const root = lane === "graph" ? [...graph.querySelectorAll(".mg-node")].find(node => {
          const identity = JSON.parse(node.dataset.ink);
          return identity[0] === "node" && identity[1] === info.rootKey;
        })?.querySelector("polygon") : [...graph.querySelectorAll("path[data-path]")].find(p => p.dataset.path === info.blockPath);
        if (!root) throw new Error(`${lane}: the stored equation is missing`);
        const bounds = root.getBBox();
        const born = [...graph.querySelectorAll(".mg-bag-born")].filter(p => p.dataset.cell === info.birth.cell);
        const named = [...graph.querySelectorAll("[data-ink]")];
        const coat = named.find(p => {
          const key = JSON.parse(p.dataset.ink);
          return key[0] === "block" && key[2] === `${info.blockIdentity}:firing`;
        });
        const order = named.flatMap(p => {
          if (Number(p.getAttribute("opacity") ?? 1) === 0) return [];
          const [kind, first, second] = JSON.parse(p.dataset.ink);
          const level = lane === "graph" && (kind === "node" || kind === "edge") ? info.nodeLayers[first] :
            lane === "blocks" && kind === "block" ? info.blockLayers[second.replace(/:firing$|:surface$/u, "").replace(/^h:/u, "")] : null;
          return level == null ? [] : [level];
        });
        return { size: [bounds.width, bounds.height], fill: root.getAttribute("fill"),
          strength: lane === "graph" ? Number(root.getAttribute("stroke-opacity")) / info.activeStrength : Number(coat?.getAttribute("opacity") ?? 0),
          births: born.length, order,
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
  return receipt;
}

export async function checkWorkspaceFiring(page, scratch) {
  const receipt = await captureWorkspaceFiring(page, scratch);
  for (const lane of ["graph", "blocks"]) {
    const [first, lift, flight, arrival, release, last] = receipt.filter(p => p.lane === lane);
    const resting = lane === "graph" ? .26 : 0, held = lane === "graph" ? .63 : .5;
    assert.ok(Math.abs(first.strength - resting) < .001 && Math.abs(last.strength - resting) < .001, `${lane}: resting endpoints`);
    for (const row of [lift, flight, arrival]) assert.ok(Math.abs(row.strength - held) < .001, `${lane}: hold through flight`);
    assert.ok(release.strength > resting && release.strength < held, `${lane}: release follows arrival`);
    for (const row of [lift, flight, arrival, release]) {
      assert.ok(row.strength < 1, `${lane}: the source reaches active strength`);
      for (let i = 1; i < row.order.length; i++) assert.ok(row.order[i] >= row.order[i - 1], `${lane}: held source paint order ${row.order}`);
    }
  }
  console.log("rule firing: twelve factorial measurements check held source strength and paint order, fixed dimensions, unchanged copy birth and reduced motion in both lanes");
}
