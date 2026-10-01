// Purpose: exercise pointer gestures while evaluation and placement are in flight.
// Assumes: workspace-page.mjs owns the browser and has disabled its automatic clock.
// Worker completion uses timer polling because this suite freezes animation frames.
// [tested 2026-09-29T10:29:53+10:00: checkWorkspaceTransitions passed in
//   ai-battery-0/ai-tmp/ai-page-109-page.log; later load assertions are separate.]
// A source left in the field is laid out by formatMetta, so an edit is
// compared with its formatted text.
import assert from "node:assert/strict";
import { formatMetta } from "../build/src/workspace/format/formatMetta.js";

export async function checkWorkspaceTransitions(page) {
  const source = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)";
  const id = await page.evaluate((source) => {
    const app = globalThis.workspaceApp;
    for (const one of app.workspace.programs) { one.visible = false; one.playing = false; }
    for (const node of document.querySelectorAll(".ws-graph")) node.style.display = "none";
    app.workspace.scale = 1;
    app.workspace.pan = { x: 0, y: 0 };
    const id = app.add("animation interruption checks", source);
    app.workspace.programs.find((one) => one.id === id).at = { x: 950, y: 650 };
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
    for (let i = 0; i < 40; i += 1) app.step(100);
    return id;
  }, source);
  const graph = page.locator(`.ws-graph[data-id="${id}"]`);
  const row = page.locator(`.ws-card[data-id="${id}"]`);
  await graph.locator("svg").waitFor();
  // The worker lays a run out as blocks the first time its card is drawn so.
  await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
  await row.click();
  const grip = graph.locator('.ws-graph-root[data-cell="h1"]');
  const centre = async (node) => {
    const box = await node.boundingBox();
    assert.ok(box);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const state = () => page.evaluate((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return { cursor: one.cursor, playing: one.playing, view: one.view, source: one.source, scale: globalThis.workspaceApp.workspace.scale };
  }, id);
  for (const view of ["graph", "blocks"]) {
    for (const turn of [8, 10]) {
      await page.evaluate(({ id, view, turn }) => {
        const app = globalThis.workspaceApp;
        const one = app.workspace.programs.find((one) => one.id === id);
        // The middle of the transition after settled state `turn`, at its own pace.
        const opens = 1 + one.run.paces.slice(0, turn).reduce((sum, pace) => sum + pace.drawings, 0);
        one.cursor = opens - 1 + Math.ceil(one.run.paces[turn].drawings / 2);
        one.grain = "frame";
        document.querySelector(`.ws-card[data-id="${id}"] button[title="Draw it as ${view === "graph" ? "a graph" : "nested blocks"}"]`).click();
        document.querySelector(`.ws-card[data-id="${id}"] .ws-play`).click();
      }, { id, view, turn });
      const before = await state();
      const image = await graph.locator("svg").innerHTML();
      const at = await centre(grip);
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      assert.equal((await state()).cursor, before.cursor, `${view}: grabbing does not snap to a settled turn`);
      assert.equal((await state()).playing, false, "grabbing pauses the transport");
      assert.equal(await graph.locator("svg").innerHTML(), image, "grabbing preserves the exact drawing");
      await page.mouse.move(at.x + 24, at.y + 14);
      const held = await centre(grip);
      assert.ok(Math.abs(held.x - at.x - 24) < 1 && Math.abs(held.y - at.y - 14) < 1, "handle carries its graph mid-transition");
      await page.evaluate(({ id }) => {
        const app = globalThis.workspaceApp;
        document.querySelector(`.ws-card[data-id="${id}"] .ws-play`).click();
        document.querySelector(`.ws-card[data-id="${id}"] button[title="Draw it as a graph"]`).click();
        document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 150, bubbles: true }));
        document.querySelector('button[title="Frame everything"]').click();
        document.querySelector('button[title="Lay the programs out in rows"]').click();
        document.querySelector(".ws-canvas").dispatchEvent(new PointerEvent("pointercancel", { pointerId: 99, bubbles: true }));
        app.step(200);
      }, { id });
      assert.deepEqual(await centre(grip), held, "another pointer and transport controls cannot change a captured gesture");
      assert.deepEqual(await state(), { ...before, playing: false });
      if (turn === 8) await page.keyboard.press("Escape");
      else await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await page.mouse.up();
      assert.equal(await graph.locator("svg").innerHTML(), image, "cancelling restores the pre-drag drawing exactly");
      assert.equal((await state()).source, source);
    }
  }
  // A worker rejection during preparation must leave both sources and the
  // held drawing intact. An undefined native call can succeed unreduced.
  const rejected = await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    const receiver = app.add("no factorial rule", "(unrelated 1)");
    app.workspace.programs.find((one) => one.id === receiver).at = { x: 1750, y: 700 };
    for (let i = 0; i < 40; i += 1) app.step(100);
    return receiver;
  });
  const rejectedGraph = page.locator(`.ws-graph[data-id="${rejected}"]`);
  await rejectedGraph.locator("svg").waitFor();
  const beforeReject = await graph.locator("svg").innerHTML();
  const grab = await centre(grip);
  const root = await grip.evaluate((handle) => {
    const p = new DOMPoint(Number(handle.dataset.x), Number(handle.dataset.y)).matrixTransform(handle.parentElement.getScreenCTM());
    return { x: p.x, y: p.y };
  });
  const into = await centre(rejectedGraph.locator(".ws-space-handle"));
  await page.evaluate(() => { globalThis.__failWorkerMethod = "reduce"; });
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + into.x - root.x, grab.y + into.y + 60 - root.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector(".ws-notices").textContent.includes("Could not move graph: Injected reduce failure"), undefined, { polling: 100 });
  assert.equal(await page.evaluate(() => globalThis.__failWorkerMethod), null, "the transfer reached worker preparation");
  assert.equal((await state()).source, source);
  assert.equal(await graph.locator("svg").innerHTML(), beforeReject, "failed transfer restores held geometry");
  assert.equal(await page.evaluate((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source, rejected), "(unrelated 1)");
  await page.locator(`.ws-card[data-id="${rejected}"]`).click();
  await page.locator(`.ws-card[data-id="${rejected}"] button[title="Remove program"]`).click();
  await row.click();
  // A source edit invalidates the captured trace. Releasing it must not write
  // the obsolete graph over the freshly edited program.
  const at = await centre(grip);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 30, at.y + 20);
  const editor = row.locator(".ws-source");
  await editor.fill("!(+ 40 2)");
  await editor.dispatchEvent("change");
  await page.waitForFunction((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return !one.stale && String(one.run.semantic.at(-1).collected.at(-1).atom) === "42";
  }, id, { polling: 100 });
  await page.mouse.up();
  assert.equal((await state()).source, formatMetta("!(+ 40 2)"));
  await row.locator(".ws-scrub").focus();
  await page.keyboard.press("Home");
  const current = graph.locator(".ws-graph-root").first();
  const here = await centre(current);
  await page.mouse.move(here.x, here.y);
  await page.mouse.down();
  await page.evaluate((id) => document.querySelector(`.ws-card[data-id="${id}"] button[title="Remove program"]`).click(), id);
  await page.mouse.up();
  assert.equal(await graph.count(), 0, "removing a held program releases the gesture");
  for (const view of ["graph", "blocks"]) {
    const [donor, receiver] = await page.evaluate(({ source, view }) => {
      const app = globalThis.workspaceApp;
      for (const one of app.workspace.programs) { one.visible = false; one.playing = false; }
      for (const node of document.querySelectorAll(".ws-graph")) node.style.display = "none";
      const donor = app.add("move during binding", source);
      const receiver = app.add("destination during binding", source.split("\n")[0]);
      app.workspace.programs.find((one) => one.id === donor).at = { x: 900, y: 650 };
      app.workspace.programs.find((one) => one.id === receiver).at = { x: 1700, y: 750 };
      for (let i = 0; i < 40; i += 1) app.step(100);
      return [donor, receiver];
    }, { source, view });
    const donorGraph = page.locator(`.ws-graph[data-id="${donor}"]`);
    const receiverGraph = page.locator(`.ws-graph[data-id="${receiver}"]`);
    await donorGraph.locator("svg").waitFor();
    await receiverGraph.locator("svg").waitFor();
    await page.evaluate((ids) => Promise.all(ids.map((id) => globalThis.workspaceApp.blocksLaidOut(id))), [donor, receiver]);
    await page.locator(`.ws-card[data-id="${donor}"]`).click();
    await page.evaluate(({ donor, view }) => {
      const app = globalThis.workspaceApp;
      const one = app.workspace.programs.find((one) => one.id === donor);
      // The second drawing of the transition after settled state 8.
      one.cursor = 2 + one.run.paces.slice(0, 8).reduce((sum, pace) => sum + pace.drawings, 0);
      one.grain = "frame";
      document.querySelector(`.ws-card[data-id="${donor}"] button[title="Draw it as ${view === "graph" ? "a graph" : "nested blocks"}"]`).click();
      document.querySelector(`.ws-card[data-id="${donor}"] .ws-play`).click();
    }, { donor, view });
    const from = donorGraph.locator('.ws-graph-root[data-cell="h1"]');
    const anchor = await from.evaluate((handle) => {
      const p = new DOMPoint(Number(handle.dataset.x), Number(handle.dataset.y)).matrixTransform(handle.parentElement.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    const hand = await centre(from);
    const home = await centre(receiverGraph.locator('.ws-space-handle[data-space="space:&self"]'));
    const landing = { x: home.x, y: home.y + 65 };
    await page.mouse.move(hand.x, hand.y);
    await page.mouse.down();
    await page.mouse.move(hand.x + landing.x - anchor.x, hand.y + landing.y - anchor.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction((receiver) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === receiver).source.includes("evalc"), receiver, { polling: 100 });
    const transferred = await page.evaluate(({ donor, receiver }) => {
      const programs = globalThis.workspaceApp.workspace.programs;
      const into = programs.find((one) => one.id === receiver);
      return { from: programs.find((one) => one.id === donor).source, into: into.source,
        answer: String(into.run.semantic.at(-1).collected.at(-1).atom), playing: into.playing };
    }, { donor, receiver });
    assert.doesNotMatch(transferred.from, /!\(fact 3\)/);
    assert.match(transferred.into, /evalc \(fact 3\) &self/);
    assert.equal(transferred.answer, "6", "the original call reruns in the destination context");
    assert.equal(transferred.playing, false);
    const arrived = await centre(receiverGraph.locator(".mg-node").filter({ hasText: /^fact$/ }).last());
    assert.ok(Math.hypot(arrived.x - landing.x, arrived.y - landing.y) < 2, `${view}: transfer starts at its released anchor`);
    await page.evaluate(() => globalThis.workspaceApp.step(60));
    const again = receiverGraph.locator('.ws-graph-root[data-cell="h1"]');
    const againAt = await centre(again);
    const image = await receiverGraph.locator("svg").innerHTML();
    await page.mouse.move(againAt.x, againAt.y);
    await page.mouse.down();
    await page.evaluate(() => globalThis.workspaceApp.step(200));
    assert.equal(await receiverGraph.locator("svg").innerHTML(), image, "grabbing an unfinished drop holds its exact position");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.evaluate(() => globalThis.workspaceApp.step(200));
    assert.equal(await receiverGraph.locator("svg").innerHTML(), image, "cancelling a second grab leaves the paused placement intact");
  }
  console.log("mid-binding and mid-rewrite gestures, cross-program transfers, failed-drop rollback, interrupted settling, cancellation, camera controls, competing pointers, source edits and removal passed in Chrome");
}
