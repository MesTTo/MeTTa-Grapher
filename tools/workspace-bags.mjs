// Purpose: verify simultaneous verdicts and forks in the live Chrome workspace,
//   including reduced motion, and save the verdict, fork and landing in both lanes.
// Owns resources: screenshots in the caller's scratch directory; the caller owns
//   the browser. The media preference is restored even when an assertion fails.
// Assumes: workspace-page.mjs loaded the browser bundle and evaluation worker.
import assert from "node:assert/strict";
import { join } from "node:path";
import { BAG_PROGRAMS } from "../build/test/bag-programs.js";

export async function checkWorkspaceBags(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const name of ["match", "superpose"]) {
    const id = await page.evaluate(({ name, source }) => {
      const app = globalThis.workspaceApp;
      for (const one of app.workspace.programs) one.playing = false;
      return app.add(`bag ${name}`, source);
    }, { name, source: BAG_PROGRAMS[name] });
    const card = page.locator(`.ws-card[data-id="${id}"]`);
    await card.locator(".ws-name").click();
    await page.waitForFunction(id => {
      const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
      return one?.run != null || one?.error != null;
    }, id);
    // The worker lays a run out as blocks the first time its card is drawn so.
    await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
    const beats = await page.evaluate(id => {
      const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
      if (one.error) throw new Error(one.error);
      const run = one.run;
      const fork = run.semantic.findIndex(frame => frame.born.length > 1);
      const verdict = run.semantic.findIndex(frame => frame.verdicts.length > 0);
      const carry = run.semantic.findIndex(frame => frame.fetched.length > 0);
      const drawing = (step, share) => {
        if (step <= 0) return 0;
        const start = run.paces.slice(0, step - 1).reduce((sum, pace) => sum + pace.drawings, 0);
        return start + Math.max(1, Math.round(run.paces[step - 1].drawings * share));
      };
      return [
        { name: verdict < 0 ? "source" : "verdict", step: Math.max(0, verdict), share: .6 },
        { name: "fork", step: fork, share: 1 },
        { name: "landing", step: carry < 0 ? fork + 1 : carry, share: 1 },
      ].map(({ name, step, share }) => ({ name, drawing: drawing(step, share), hasNodes: run.frames[step].nodes.length > 0 }));
    }, id);
    const graph = page.locator(`.ws-graph[data-id="${id}"]`);
    for (const lane of ["graph", "blocks"]) for (const beat of beats) {
      await page.evaluate(({ id, lane, drawing }) => {
        const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
        one.playing = false;
        one.view = lane;
        one.cursor = drawing;
        document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
      }, { id, lane, drawing: beat.drawing });
      // A row's centre can be its transport. Press its title to frame the
      // program without advancing the cursor we are about to inspect.
      await card.locator(".ws-name").click();
      await page.waitForFunction(id => {
        const graph = document.querySelector(`.ws-graph[data-id="${id}"]`).getBoundingClientRect();
        const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
        return graph.left >= canvas.left - 1 && graph.top >= canvas.top - 1 &&
          graph.right <= canvas.right + 1 && graph.bottom <= canvas.bottom + 1;
      }, id);
      assert.equal(await page.evaluate(id => globalThis.workspaceApp.workspace.programs.find(one => one.id === id).cursor, id), beat.drawing);
      await graph.locator("svg").waitFor();
      // Once every answer has reached the belt there are no graph nodes left.
      await graph.locator(beat.hasNodes ? lane === "blocks" ? ".blk-glyph" : ".mg-node" : "svg text").first().waitFor();
      if (beat.name === "verdict") {
        await graph.locator(".mg-bag-taken").first().waitFor();
        assert.equal(await graph.locator(".mg-bag-taken").count(), 2);
        assert.equal(await graph.locator(".mg-bag-near").count(), 1);
        assert.equal(await graph.locator(".mg-bag-refused").count(), 1);
        assert.equal(await graph.locator(".mg-match-witness").count(), 3);
        const transforms = () => graph.locator(".mg-verdict-shake").evaluateAll(nodes => nodes.map(node => getComputedStyle(node).transform));
        const moving = await transforms();
        assert.ok(moving.length > 0 && moving.every(value => value !== "none" && value !== "matrix(1, 0, 0, 1, 0, 0)"), `${lane}: refused atoms shake`);
        try {
          await page.emulateMedia({ reducedMotion: "reduce" });
          assert.ok((await transforms()).every(value => value === "none"), `${lane}: reduced motion removes shaking`);
          assert.equal(await graph.locator(".mg-match-witness").count(), 3, `${lane}: reduced motion keeps the failure witnesses`);
          assert.equal(await graph.locator(".mg-verdict-mark").count(), 4);
        } finally { await page.emulateMedia({ reducedMotion: null }); }
      }
      if (beat.name === "fork") {
        await graph.locator(".mg-bag-born").first().waitFor();
        assert.equal(await graph.locator(".mg-bag-born").count(), 2);
        assert.equal(await graph.locator(".mg-bag-shadow").count(), 2);
        assert.equal(await graph.locator(".mg-bag-born").evaluateAll(nodes => new Set(nodes.map(node => node.dataset.strength)).size), 1);
      }
      if (beat.name === "landing") {
        await graph.locator(".mg-bag-born").first().waitFor({ state: "detached" });
        assert.equal(await graph.locator(".mg-bag-born").count(), 0);
        if (!beat.hasNodes) {
          const answers = await graph.locator(".mg-belt-answer").evaluateAll(nodes => nodes.map(node => ({ text: node.textContent, fill: getComputedStyle(node).fill })));
          assert.deepEqual(answers.map(one => one.text), ["(tag a)", "(tag b)"]);
          assert.ok(answers.every(one => one.fill !== "none" && one.fill !== "rgba(0, 0, 0, 0)"), "the answer belt has visible lettering");
        }
      }
      await graph.evaluate(node => Promise.all(node.getAnimations().map(one => one.finished)));
      await graph.screenshot({ path: join(scratch, `ai-bag-${name}-${beat.name}-${lane}.png`) });
    }
  }
  console.log("bags: simultaneous taken, near and refused verdicts with witnesses; hatch, lift and shadow on both forks; concurrent landing; reduced-motion transforms checked in graph and blocks; 12 screenshots saved");
}
