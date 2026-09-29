// Purpose: compare real step-button drawings with continuous playback in both
//   lanes, and save each direction at departure, halfway and settlement.
// Assumes: the caller supplies the workspace; this freezes its current document
//   so workspaceApp.step alone advances the application clock.
// Owns resources: pictures and a receipt in the caller's scratch directory;
//   the caller owns Chrome. Reduced-motion emulation is restored on failure.
// Guarantees: a cursor mismatch retains the requested clock turns and the
//   run's timing data before the assertion fails.
// [tested 2026-09-29T23:04:05+10:00: ai-tmp/ai-step-210.json retains the
//   native clock and the cursor's extra advancement between requested turns]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { freezeFrames } from "./workspace-camera.mjs";

export async function checkWorkspaceStepping(page, scratch) {
  await freezeFrames(page);
  await mkdir(scratch, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  while (await page.locator(".ws-card").count()) {
    await page.locator(".ws-card").first().click();
    await page.getByRole("button", { name: "Remove program", exact: true }).click();
  }
  const id = await page.evaluate(() => globalThis.workspaceApp.add("Step through a rule firing", "(= (inc $n) (+ $n 1))\n!(inc 2)"));
  const card = page.locator(`.ws-card[data-id="${id}"]`), graph = page.locator(`.ws-graph[data-id="${id}"]`);
  await card.locator(".ws-name").click();
  await page.waitForFunction(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    return one?.run != null || one?.error != null;
  }, id, { polling: 100 });
  const info = await page.evaluate(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    if (one.error) throw new Error(one.error);
    const run = one.run, step = run.frames.findIndex(p => p.bag?.fired?.length);
    if (step <= 0 || step >= run.paces.length) throw new Error("the firing needs a preceding and following transition");
    const from = run.paces.slice(0, step - 1).reduce((sum, p) => sum + p.drawings, 0);
    const pace = run.paces[step - 1], to = from + pace.drawings;
    return { step, from, to, pace, following: run.paces[step], durations: run.durations.slice(from, to), count: run.count,
      speed: one.speed, allPaces: run.paces, allDurations: run.durations,
      frameClock: String(globalThis.requestAnimationFrame) };
  }, id);
  const receipt = [], clock = [];
  const press = name => card.getByRole("button", { name, exact: true }).click();
  const state = () => page.evaluate(id => {
    const one = globalThis.workspaceApp.workspace.programs.find(p => p.id === id);
    return { cursor: one.cursor, playing: one.playing };
  }, id);
  const tick = async ms => {
    const before = await state();
    await page.evaluate(ms => globalThis.workspaceApp.step(ms), ms);
    clock.push({ ms, before, after: await state() });
  };
  const at = async (cursor, playing) => {
    const actual = await state(), expected = { cursor, playing };
    if (actual.cursor !== cursor || actual.playing !== playing) {
      await writeFile(join(scratch, "ai-step-chrome.json"), JSON.stringify({ info, receipt, clock, actual, expected }, null, 2));
    }
    assert.deepEqual(actual, expected);
  };
  const seek = async step => {
    const scrub = card.getByRole("slider", { name: "Animation position" });
    await scrub.fill(String(step)); await scrub.dispatchEvent("input");
  };
  const markup = () => graph.locator(":scope > svg").evaluate(p => p.outerHTML);
  const digest = async () => createHash("sha256").update(await markup()).digest("hex");
  for (const lane of ["graph", "blocks"]) {
    await press(lane === "graph" ? "Graph" : "Blocks");
    await press("Steps");
    await seek(info.step - 1);
    await card.locator(".ws-name").click();
    await tick(10_000);
    await graph.evaluate(node => Promise.all(node.getAnimations().map(p => p.finished)));
    const playback = [await digest()];
    await press("Play");
    for (let frame = 1; frame <= info.pace.drawings; frame++) {
      await tick(info.durations[frame - 1]);
      await at(info.from + frame, true);
      playback.push(await digest());
    }
    await press("Pause");
    assert.ok(new Set(playback).size > 2, `${lane}: the reference must actually move`);
    for (const direction of ["forward", "back"]) {
      await seek(direction === "forward" ? info.step - 1 : info.step);
      await press(direction === "forward" ? "On one" : "Back one");
      let elapsed = 0;
      for (let frame = 0; frame <= info.pace.drawings; frame++) {
        const time = info.pace.morphMs * frame / info.pace.drawings;
        await tick(time - elapsed); elapsed = time;
        const index = direction === "forward" ? frame : info.pace.drawings - frame;
        await at(info.from + index, frame < info.pace.drawings);
        assert.equal(await digest(), playback[index], `${lane} ${direction}: step drawing ${frame} differs from playback`);
        const beat = frame === 0 ? "start" : frame === info.pace.drawings ? "end" : frame === Math.floor(info.pace.drawings / 2) ? "middle" : null;
        if (beat !== null) {
          const name = `ai-step-${lane}-${direction}-${beat}`;
          await writeFile(join(scratch, `${name}.svg`), await markup());
          await graph.screenshot({ path: join(scratch, `${name}.png`) });
          receipt.push({ lane, direction, beat, ms: time, ...(await state()), picture: `${name}.png` });
        }
      }
      await tick(10_000);
      await at(direction === "forward" ? info.to : info.from, false);
      assert.equal(await card.getByRole("button", { name: "Play", exact: true }).count(), 1);
    }

    // A second press consumes the old target immediately, in either direction.
    for (const second of ["On one", "Back one"]) {
      await seek(info.step - 1); await press("On one"); await tick(info.pace.morphMs / 4);
      await press(second); await at(info.to, true);
      await tick(second === "On one" ? info.following.morphMs : info.pace.morphMs);
      const end = second === "On one" ? info.to + info.following.drawings : info.from;
      await at(end, false); await tick(10_000); await at(end, false);
    }

    await seek(info.step - 1); await press("On one"); await tick(info.pace.morphMs / 2);
    await press("Pause"); const paused = (await state()).cursor;
    await tick(10_000); await at(paused, false);
    await press("On one"); await tick(info.pace.morphMs / 2); await at(info.to, false);
    await seek(info.step - 1); await press("On one"); await tick(info.pace.morphMs / 2);
    await seek(info.step - 1); await tick(10_000); await at(info.from, false);
    assert.equal(await card.getByRole("button", { name: "Play", exact: true }).count(), 1, "scrubbing repaints the transport's paused state");

    await press("On one"); await tick(info.pace.morphMs / 2);
    await press("Frames"); const frame = (await state()).cursor;
    await tick(10_000); await at(frame, false);
    await press("On one"); await at(frame + 1, false);
    await press("Back one"); await at(frame, false);
    await press("Steps"); await at(info.to, false);

    const speed = card.getByRole("slider", { name: "Playback speed" });
    await speed.fill("0.5"); await speed.dispatchEvent("input");
    await seek(info.step - 1); await press("On one"); await tick(info.pace.morphMs);
    await at(info.from + Math.floor(info.pace.drawings / 2), true);
    await tick(info.pace.morphMs); await at(info.to, false);
    await speed.fill("1"); await speed.dispatchEvent("input");

    try {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await seek(info.step - 1); await press("On one"); await at(info.to, false);
      await press("Back one"); await at(info.from, false);
      await tick(10_000); await at(info.from, false);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await press("On one"); await tick(info.pace.morphMs / 4);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await tick(0); await at(info.to, false);
    } finally { await page.emulateMedia({ reducedMotion: null }); }
  }
  await seek(info.step - 1); await press("On one"); await tick(info.pace.morphMs / 2);
  const middle = (await state()).cursor;
  await press("Graph"); await at(middle, true);
  await tick(info.pace.morphMs / 2); await at(info.to, false);
  await seek(0); await press("Back one"); await at(0, false);
  await press("Frames"); await seek(info.count - 1); await press("Steps");
  await press("On one"); await at(info.count - 1, false);
  await writeFile(join(scratch, "ai-step-chrome.json"), JSON.stringify({ info, receipt, clock }, null, 2));
  console.log(`stepping: ${4 * (info.pace.drawings + 1)} drawings match continuous playback in both directions and lanes; replacement, pause, scrub, frame grain, speed, lane switch, boundaries and reduced motion passed; twelve pictures saved`);
}
