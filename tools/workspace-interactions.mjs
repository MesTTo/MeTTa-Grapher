// Purpose: exercise sidebar editing, sharing, source-changing graph drops and
//   presses on the plane in Chrome.
// Assumes: workspace-page.mjs has loaded the actual browser bundle and engine;
//   checkPlanePresses runs after requestAnimationFrame is frozen, so the
//   application's clock moves only when a check calls `step`. A source left
//   in the field becomes the program's source at once and is then laid out
//   by formatMetta, so an edit is compared with its formatted text.
// [tested 2026-09-28T14:44:13+10:00: node tools/workspace-page.mjs --check]
import assert from "node:assert/strict";
import fc from "fast-check";
import { unit } from "../build/test/arbitraries.js";
import { formatMetta } from "../build/src/workspace/format/formatMetta.js";
import { freezeFrames, untilStill } from "./workspace-camera.mjs";

/** How far a press travels before it is a drag, in screen pixels: PICKED_UP in src/workspace/app/input.ts. */
const PICKED_UP = 4;
/** How near a node a click lands to be on its drawing, in that drawing's units: pressedAmong's reach in src/workspace/edit.ts. */
const REACH = 90;

/** What a press on the plane must leave alone, read in the page. */
function scene() {
  const { pan, selected, programs } = globalThis.workspaceApp.workspace;
  return {
    pan: { x: pan.x, y: pan.y },
    selected,
    playing: programs.map((one) => one.playing),
    editor: document.querySelector(".ws-node-editor") !== null,
  };
}

/**
 * A point for a generated aim, or null when a press there would not be on the
 * plane: off the canvas, on its chrome, or on a space label, graph root or
 * aside root. A `near` aim is a fraction of `reach` from a drawn node, in that
 * node's drawing units, of the program `of` when it is given; any other aim is
 * anywhere on the canvas. Runs in the page.
 */
function locate({ aim, reach, of = null }) {
  const canvas = document.querySelector(".ws-canvas");
  const world = document.querySelector(".ws-world");
  const room = canvas.getBoundingClientRect();
  const inside = (x, y) => x >= room.left + 8 && x <= room.right - 8 && y >= room.top + 8 && y <= room.bottom - 8;
  const nodes = [...world.querySelectorAll(".ws-graph:not(.ws-hidden) .mg-node")].map((node) => {
    const at = node.getScreenCTM();
    return { id: node.closest(".ws-graph").dataset.id, x: at.e, y: at.f, unit: at.a, box: node.getBoundingClientRect() };
  });
  let x;
  let y;
  if (aim.near) {
    const seen = nodes.filter((one) => (of === null || one.id === of) && inside(one.x, one.y));
    if (seen.length === 0) return null;
    const one = seen[aim.node % seen.length];
    const away = aim.reach * (reach - 1) * one.unit;
    x = Math.round(one.x + away * Math.cos(aim.angle));
    y = Math.round(one.y + away * Math.sin(aim.angle));
  } else {
    x = Math.round(room.left + 8 + aim.x * (room.width - 16));
    y = Math.round(room.top + 8 + aim.y * (room.height - 16));
  }
  if (!inside(x, y)) return null;
  const under = document.elementFromPoint(x, y);
  // A press on the plane lands on the canvas or in its world; the chrome sits on the canvas beside the world.
  if (under === null || (under !== canvas && !world.contains(under))) return null;
  if (under.closest(".ws-space-handle, .ws-graph-root, .ws-fragment-root") !== null) return null;
  const nearest = nodes.reduce((best, one) => {
    const away = Math.hypot(x - one.x, y - one.y) / one.unit;
    return away < best.away ? { id: one.id, away } : best;
  }, { id: null, away: Infinity });
  return {
    at: { x, y },
    near: nearest.away < reach,
    // A node's box holds its outline, which is what a click finds it by; a pixel more for a press on whole pixels.
    on: nodes.some(({ box }) => x >= box.left - 1 && x <= box.right + 1 && y >= box.top - 1 && y <= box.bottom + 1),
    nearest: nearest.id,
    under: under.getAttribute("class") ?? under.tagName,
  };
}

/**
 * Press at `at`, travel `nudge`, which is short of PICKED_UP, then `drag` in
 * `steps` moves with the application's clock stepped 16 ms before each, and
 * release. The press must change nothing, the plane must not move before
 * the press has travelled PICKED_UP, and it must end moved by exactly `drag`
 * with nothing selected, paused or opened. The plane is left where the drag
 * put it; answers where it was.
 */
async function panFrom(page, at, drag, { nudge = { x: 1, y: 1 }, steps = 3, label }) {
  const before = await page.evaluate(scene);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  assert.deepEqual(await page.evaluate(scene), before, `${label}: the press changes nothing`);
  await page.mouse.move(at.x + nudge.x, at.y + nudge.y);
  assert.deepEqual(await page.evaluate(scene), before, `${label}: ${Math.hypot(nudge.x, nudge.y).toFixed(2)} pixels is short of a drag`);
  for (let k = 1; k <= steps; k += 1) {
    await page.evaluate(() => globalThis.workspaceApp.step(16));
    await page.mouse.move(at.x + Math.round((drag.x * k) / steps), at.y + Math.round((drag.y * k) / steps));
  }
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(scene), { ...before, pan: { x: before.pan.x + drag.x, y: before.pan.y + drag.y } },
    `${label}: pans by exactly the drag and selects, pauses and opens nothing`);
  return before.pan;
}

/** Put the plane at `pan` and repaint it, as a wheel that zooms by nothing does. */
async function planeAt(page, pan) {
  await page.evaluate((pan) => {
    const canvas = document.querySelector(".ws-canvas");
    const room = canvas.getBoundingClientRect();
    globalThis.workspaceApp.workspace.pan = pan;
    // At the canvas's own corner the zoom's arithmetic hands the pan back exactly.
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true, clientX: room.left, clientY: room.top }));
  }, pan);
}

/**
 * Select a program as a press on its sidebar row does. Released as well as
 * pressed, so the list does not keep the row as the start of a reorder.
 */
async function choose(page, id) {
  await page.evaluate((id) => {
    const row = document.querySelector(`.ws-card[data-id="${id}"]`);
    for (const type of ["pointerdown", "pointerup"]) row.dispatchEvent(new PointerEvent(type, { bubbles: true }));
  }, id);
}

/**
 * A drag from something with no drag of its own, pressed on whole pixels
 * where the first element `locator` matches is topmost: the plane pans by
 * exactly the drag and carries that element with it, and is then put back.
 */
async function panFromOn(page, locator, drag, label) {
  let held = null;
  for (const one of await locator.all()) {
    const at = await one.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(box.y + box.height / 2);
      return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    });
    if (at !== null) { held = { one, at }; break; }
  }
  assert.ok(held !== null, `${label}: nothing lies over it`);
  const centre = async () => {
    const box = await held.one.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const was = await centre();
  const pan = await panFrom(page, held.at, drag, { label });
  const carried = await centre();
  assert.ok(Math.abs(carried.x - was.x - drag.x) < 0.01 && Math.abs(carried.y - was.y - drag.y) < 0.01,
    `${label}: it stays where it is on the plane`);
  await planeAt(page, pan);
  assert.deepEqual(await centre(), was, `${label}: the plane is back`);
}

/**
 * Presses on the plane while a program plays.
 *
 * A press within reach of a drawing used to be claimed by it and start
 * nothing, so a drag from beside a node left the plane where it was, and
 * during playback that dead zone moved with the nodes [reported 2026-09-27].
 * Generated presses aim within REACH of a drawn node or anywhere on the
 * canvas, with the clock running before and during each, and every one not on
 * something with a drag of its own must pan by exactly its drag. A click then
 * still selects and edits, and a cancelled press is neither a click nor a pan.
 */
export async function checkPlanePresses(page) {
  const viewport = page.viewportSize();
  await page.locator(".ws-selected .ws-play").click();
  const id = await page.evaluate(() => globalThis.workspaceApp.workspace.selected);
  const another = await page.evaluate((id) => [...document.querySelectorAll(".ws-card")].find((row) => row.dataset.id !== id).dataset.id, id);
  const program = () => page.evaluate((id) => {
    const { cursor, playing } = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return { cursor, playing };
  }, id);
  const cursors = new Set([(await program()).cursor]);
  // What the presses found, so a guard that fails says where they went.
  const counted = { presses: 0, beside: 0, near: 0, unplaced: 0, first: null, last: null };
  // Uniform over [0, 1), `unit` in test/arbitraries.ts: drawn by fast-check's
  // double, every near press landed on its node's centre and every other in the
  // canvas's corner.
  const aim = fc.oneof(
    fc.record({ near: fc.constant(true), node: fc.nat(), angle: unit.map((turn) => turn * 2 * Math.PI), reach: unit }),
    fc.record({ near: fc.constant(false), x: unit, y: unit }),
  );
  // Whole pixels, so a pan by exactly the drag is an exact comparison.
  const vector = (most) => fc.record({ x: fc.integer({ min: -most, max: most }), y: fc.integer({ min: -most, max: most }) });
  const short = vector(PICKED_UP - 1).filter(({ x, y }) => Math.hypot(x, y) < PICKED_UP);
  const travel = vector(150).filter(({ x, y }) => Math.hypot(x, y) >= PICKED_UP);
  // Each press moves live state, the clock and the drawings, so a failure is reported as found rather than shrunk.
  await fc.assert(fc.asyncProperty(aim, short, travel, fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 250 }),
    async (aim, nudge, drag, steps, wait) => {
      await page.evaluate((ms) => globalThis.workspaceApp.step(ms), wait);
      const spot = await page.evaluate(locate, { aim, reach: REACH });
      if (spot === null && aim.near) counted.unplaced += 1;
      fc.pre(spot !== null);
      // The whole drag stays on the page: a component that would leave it goes the other way.
      const within = (from, by, size) => (from + by >= 0 && from + by < size ? by : -by);
      const along = { x: within(spot.at.x, drag.x, viewport.width), y: within(spot.at.y, drag.y, viewport.height) };
      await planeAt(page, await panFrom(page, spot.at, along, { nudge, steps, label: JSON.stringify({ ...spot, along, nudge, steps }) }));
      counted.presses += 1;
      if (aim.near) counted.near += 1;
      if (spot.near && !spot.on) counted.beside += 1;
      const shown = await page.evaluate((id) => {
        const box = document.querySelector(`.ws-graph[data-id="${id}"]`)?.getBoundingClientRect();
        return box === undefined ? null : [box.left, box.top, box.right, box.bottom].map(Math.round);
      }, id);
      counted.first ??= shown;
      counted.last = shown;
      cursors.add((await program()).cursor);
    }), { numRuns: 80, seed: 927, endOnFailure: true });
  assert.ok(counted.beside >= 10, `${counted.beside} of ${counted.presses} presses were within reach of a drawn node and on none, ` +
    `where a press used to start nothing: ${counted.near} were aimed near a node and ${counted.unplaced} near aims found none on the canvas, ` +
    `and the playing drawing stood at ${JSON.stringify(counted.first)} at the first press and ${JSON.stringify(counted.last)} at the last`);
  assert.ok(cursors.size > 1 && (await program()).playing, "the playing program played on through every press");

  // Held on its opening drawing, still playing, where every node is part of a
  // term and a click on one can edit it.
  await page.evaluate((id) => {
    const play = () => document.querySelector(`.ws-card[data-id="${id}"] .ws-play`).click();
    play();
    globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).cursor = 0;
    play();
  }, id);
  const leaf = await page.evaluate((id) => {
    const canvas = document.querySelector(".ws-canvas");
    const world = document.querySelector(".ws-world");
    const room = canvas.getBoundingClientRect();
    for (const node of document.querySelectorAll(`.ws-graph[data-id="${id}"] .mg-node:not(.ws-graph-root)`)) {
      const text = node.textContent.trim();
      const at = node.getScreenCTM();
      const x = Math.round(at.e);
      const y = Math.round(at.f);
      const under = document.elementFromPoint(x, y);
      if (!/^\d+$/.test(text) || x < room.left + 8 || x > room.right - 8 || y < room.top + 8 || y > room.bottom - 8) continue;
      if (under === null || (under !== canvas && !world.contains(under))) continue;
      if (under.closest(".ws-space-handle, .ws-graph-root, .ws-fragment-root") === null) return { at: { x, y }, text };
    }
    return null;
  }, id);
  assert.ok(leaf !== null, "the playing program shows a number to click");

  // A click, press and release without moving, on a node of an editable graph.
  await choose(page, another);
  await page.mouse.click(leaf.at.x, leaf.at.y);
  await page.locator(".ws-node-editor").waitFor();
  assert.deepEqual(await page.evaluate((id) => ({
    selected: globalThis.workspaceApp.workspace.selected,
    playing: globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).playing,
    said: document.querySelector(".ws-node-input").value,
  }), id), { selected: id, playing: false, said: leaf.text },
  "a click on a node of a playing graph selects it, stops it there and opens that node's editor");
  await page.keyboard.press("Escape");
  await page.locator(".ws-node-editor").waitFor({ state: "detached" });

  // A click beside a drawing, on none of its nodes, selects that drawing and opens nothing.
  let beside = null;
  for (let node = 0; beside === null && node < 40; node += 1) {
    for (let turn = 0; beside === null && turn < 8; turn += 1) {
      const spot = await page.evaluate(locate, { aim: { near: true, node, angle: (turn * Math.PI) / 4, reach: 0.6 }, reach: REACH, of: id });
      if (spot !== null && spot.near && !spot.on && spot.nearest === id) beside = spot;
    }
  }
  assert.ok(beside !== null, "there is a point within reach of the drawing and on none of its nodes");
  await choose(page, another);
  const aside = await page.evaluate(scene);
  await page.mouse.click(beside.at.x, beside.at.y);
  assert.deepEqual(await page.evaluate(scene), { ...aside, selected: id }, "a click beside a drawing selects it and opens nothing");

  // Toward the middle of the page, so every drag below stays on it.
  const toward = { x: beside.at.x < viewport.width / 2 ? 1 : -1, y: beside.at.y < viewport.height / 2 ? 1 : -1 };
  const off = (by) => ({ x: beside.at.x + toward.x * by, y: beside.at.y + toward.y * by });
  // Cancelled, a press that has panned puts the plane back and is neither a click nor a pan.
  for (const [how, cancel] of [
    ["Escape", () => page.keyboard.press("Escape")],
    ["window blur", () => page.evaluate(() => window.dispatchEvent(new Event("blur")))],
  ]) {
    await choose(page, another);
    const still = await page.evaluate(scene);
    await page.mouse.move(beside.at.x, beside.at.y);
    await page.mouse.down();
    await page.mouse.move(off(20).x, off(20).y);
    await page.mouse.move(off(40).x, off(40).y);
    assert.deepEqual((await page.evaluate(scene)).pan, { x: still.pan.x + toward.x * 40, y: still.pan.y + toward.y * 40 },
      `${how}: the press is panning`);
    await cancel();
    assert.deepEqual(await page.evaluate(scene), still, `${how} puts the plane back`);
    await page.mouse.move(off(60).x, off(60).y);
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(scene), still, `${how}: the cancelled press is neither a pan nor a click`);
  }

  // Cancelled before it travels, a press on a node of a playing graph is no click.
  await choose(page, id);
  await page.evaluate((id) => document.querySelector(`.ws-card[data-id="${id}"] .ws-play`).click(), id);
  await choose(page, another);
  const pending = await page.evaluate(scene);
  assert.equal((await program()).playing, true, "the graph is playing again");
  await page.mouse.move(leaf.at.x, leaf.at.y);
  await page.mouse.down();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(scene), pending, "Escape before a press travels selects, stops and opens nothing");

  // Switching workspaces cancels a pan the same way.
  const picker = page.getByRole("combobox", { name: "Workspace", exact: true });
  const camera = (await page.evaluate(scene)).pan;
  await page.mouse.move(beside.at.x, beside.at.y);
  await page.mouse.down();
  await page.mouse.move(off(30).x, off(30).y, { steps: 2 });
  await picker.selectOption({ label: "Empty workspace" });
  await page.mouse.up();
  await picker.selectOption({ label: "Examples" });
  assert.deepEqual((await page.evaluate(scene)).pan, camera, "switching workspaces mid-pan puts the plane back");
  console.log(`${counted.presses} generated presses on the plane panned by exactly their drags while a program played, ${counted.beside} of them within reach of a drawn node and on none; clicks select and edit, and cancelled presses are neither`);
}

export async function checkWorkspaceInteractions(page) {
  assert.equal(await page.getByRole("heading", { name: "MeTTaGrapher" }).count(), 1);
  assert.equal(await page.getByRole("link", { name: "MeTTaGrapher on GitHub" }).getAttribute("href"), "https://github.com/MesTTo/MeTTa-Grapher");
  const startingCount = await page.locator(".ws-card").count();
  const help = page.getByRole("button", { name: "Help", exact: true });
  await help.click();
  const guide = page.locator(".ws-guide");
  // The help opens on the key: a row for everything a drawing shows, each
  // drawing its sample, the dotted line among them.
  assert.match(await guide.innerText(), /What the drawing shows/);
  const key = guide.getByRole("region", { name: "Key", exact: true });
  const keyRows = await key.locator(".ws-key-row").count();
  assert.ok(keyRows > 20, `the key has ${keyRows} rows`);
  assert.equal(await key.locator(".ws-key-row .ws-key-sample svg").count(), keyRows, "every row of the key draws its sample");
  assert.match(await key.innerText(), /an argument its form takes as written/);
  await page.screenshot({ path: "ai-tmp/guide-key.png" });
  await guide.getByRole("button", { name: "Walk through the workspace", exact: true }).click();
  assert.match(await guide.innerText(), /Step 1 of 10/);
  assert.equal(await key.isVisible(), false);
  await page.screenshot({ path: "ai-tmp/guide-desktop.png" });
  await guide.getByRole("button", { name: "Next", exact: true }).click();
  const sourceDuringGuide = page.locator(".ws-selected .ws-source");
  await sourceDuringGuide.focus();
  await page.keyboard.press("Control+a");
  assert.equal(await sourceDuringGuide.evaluate((node) => node.selectionEnd - node.selectionStart), (await sourceDuringGuide.inputValue()).length,
    "source stays interactive and selectable while the guide is open");
  await guide.getByRole("button", { name: "Back", exact: true }).click();
  // Back from the first step is the key, and the walkthrough starts again from it.
  await guide.getByRole("button", { name: "Key", exact: true }).click();
  assert.equal(await key.isVisible(), true);
  await guide.getByRole("button", { name: "Walk through the workspace", exact: true }).click();
  for (let step = 1; step < 10; step++) {
    await guide.getByRole("button", { name: "Next", exact: true }).click();
    assert.match(await guide.innerText(), new RegExp(`Step ${step + 1} of 10`));
  }
  await guide.getByRole("button", { name: "Finish", exact: true }).click();
  await guide.waitFor({ state: "detached" });
  assert.equal(await page.locator(".ws-guide-highlight").count(), 0);
  assert.equal(await help.evaluate((node) => document.activeElement === node), true);
  assert.equal(await page.locator(".ws-card").count(), startingCount);
  await help.click();
  await page.setViewportSize({ width: 390, height: 844 });
  const helpBox = await guide.boundingBox();
  assert.ok(helpBox.x >= 0 && helpBox.x + helpBox.width <= 390);
  await page.screenshot({ path: "ai-tmp/guide-mobile.png" });
  await page.keyboard.press("Escape");
  await guide.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 1280, height: 900 });
  const workspacePicker = page.getByRole("combobox", { name: "Workspace", exact: true });
  assert.equal(await workspacePicker.locator("option:checked").textContent(), "Examples");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.locator(".ws-selected .ws-play").click();
  // Pressing the row's Play brings its program into view, easing the camera
  // out a little where the zoom left the graph too big, so the camera switching
  // must restore is the one it comes to rest at.
  await untilStill(page, "after Play brings its program into view");
  const remembered = await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    globalThis.__examplesApp = app;
    return { pan: app.workspace.pan, scale: app.workspace.scale, source: app.workspace.programs[0].source };
  });
  await workspacePicker.selectOption({ label: "Empty workspace" });
  assert.equal(await page.locator(".ws-card").count(), 0);
  assert.equal(await page.locator(".ws-empty").isVisible(), true);
  assert.equal(await page.evaluate(() => globalThis.__examplesApp.workspace.programs.some((one) => one.playing)), false);
  await page.getByRole("button", { name: "New program", exact: true }).click();
  await page.waitForFunction(() => globalThis.workspaceApp.workspace.programs[0]?.run != null, undefined, { polling: 100 });
  const draft = page.locator(".ws-selected .ws-source");
  await draft.fill("!(+ 10 32)");
  await draft.dispatchEvent("change");
  await workspacePicker.selectOption({ label: "Examples" });
  assert.equal(await page.locator(".ws-card").count(), startingCount);
  assert.deepEqual(await page.evaluate(() => {
    const { pan, scale, programs } = globalThis.workspaceApp.workspace;
    return { pan, scale, source: programs[0].source };
  }), remembered, "switching restores the original camera and source");
  await workspacePicker.selectOption({ label: "Empty workspace" });
  // The edit outlived the switch, and its layout arrived in the field it left.
  const drafted = formatMetta("!(+ 10 32)");
  await page.waitForFunction((drafted) => globalThis.workspaceApp.workspace.programs[0].source === drafted, drafted, { polling: 100 });
  assert.equal(await page.locator(".ws-selected .ws-source").inputValue(), drafted);
  await page.waitForFunction(() => !globalThis.workspaceApp.workspace.programs[0].stale, undefined, { polling: 100 });
  await page.getByRole("button", { name: "New workspace", exact: true }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("   ");
  await page.getByRole("button", { name: "Create workspace", exact: true }).click();
  assert.equal(await page.getByRole("dialog", { name: "New workspace", exact: true }).count(), 1);
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Examples");
  await page.getByRole("button", { name: "Create workspace", exact: true }).click();
  assert.equal(await workspacePicker.locator("option:checked").textContent(), "Examples (2)");
  assert.equal(await page.locator(".ws-card").count(), 0);
  await page.getByRole("button", { name: "New workspace", exact: true }).click();
  await page.keyboard.press("Escape");
  assert.equal(await workspacePicker.locator("option").count(), 3, "cancel does not create a workspace");
  await workspacePicker.selectOption({ label: "Examples" });
  await page.getByRole("button", { name: "Examples", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search examples" }).fill("Factorial");
  assert.equal(await page.locator(".ws-example").count(), 1);
  assert.equal(await page.locator(".ws-card").count(), startingCount, "browsing does not load programs");
  await page.getByRole("searchbox", { name: "Search examples" }).fill("no-such-example");
  assert.equal(await page.locator(".ws-example").count(), 0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Examples", exact: true }).click();
  await page.getByRole("combobox", { name: "Example topic" }).selectOption("Many answers");
  await page.locator('[data-example="collapse"]').click();
  await page.waitForFunction((count) => {
    const programs = globalThis.workspaceApp.workspace.programs;
    return programs.length === count + 1 && programs.at(-1).run !== null && !programs.at(-1).stale;
  }, startingCount, { polling: 100 });
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.evaluate(() => String(globalThis.workspaceApp.workspace.programs.at(-1).run.semantic.at(-1).collected.at(-1).atom)), "(1 2 3)");
  const lessonSource = page.locator(".ws-card.ws-selected .ws-source");
  await lessonSource.fill("!(collapse (superpose ((+ 10 2) (* 2 3) (- 9 2))))");
  await lessonSource.dispatchEvent("change");
  await page.waitForFunction(() => {
    const one = globalThis.workspaceApp.workspace.programs.at(-1);
    return !one.stale && String(one.run.semantic.at(-1).collected.at(-1).atom) === "(12 6 7)";
  }, undefined, { polling: 100 });
  // Choosing an example glides the camera to it on animation frames, so the
  // clock is frozen once it has arrived: frozen before, the lesson stood above
  // the canvas, where no press could land beside its nodes.
  await page.waitForFunction(() => {
    const room = document.querySelector(".ws-canvas").getBoundingClientRect();
    const graph = document.querySelector(`.ws-graph[data-id="${globalThis.workspaceApp.workspace.selected}"]`)?.getBoundingClientRect();
    return graph !== undefined && graph.top >= room.top && graph.bottom <= room.bottom && graph.left >= room.left && graph.right <= room.right;
  }, undefined, { polling: 100 });
  await freezeFrames(page);
  await checkPlanePresses(page);
  await page.setViewportSize({ width: 2400, height: 1600 });
  const id = await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    for (const program of app.workspace.programs) { program.visible = false; program.playing = false; }
    for (const node of document.querySelectorAll(".ws-graph")) node.style.display = "none";
    const canvas = document.querySelector(".ws-canvas");
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true, clientX: 600, clientY: 400 }));
    const id = app.add("space interaction check", "(local 11)\n!(bind! &other (new-space))\n!(add-atom &other (remote 22))\n!(match &self (local $x) $x)\n!(match &other (remote $x) $x)");
    const one = app.workspace.programs.find((one) => one.id === id);
    one.at = { x: 900, y: 550 };
    app.workspace.scale = 1;
    app.workspace.pan = { x: 0, y: 0 };
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true, clientX: 600, clientY: 400 }));
    for (let i = 0; i < 40; i += 1) app.step(100);
    return id;
  });
  const graph = page.locator(`.ws-graph[data-id="${id}"]`);
  await graph.locator("svg").waitFor();
  await page.evaluate(() => getSelection().removeAllRanges());
  const canvasBox = await page.locator(".ws-canvas").boundingBox();
  await page.mouse.move(canvasBox.x + 5, canvasBox.y + 100);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x + 120, canvasBox.y + 190, { steps: 12 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => getSelection().toString()), "");
  assert.equal(await graph.evaluate((node) => getComputedStyle(node).userSelect), "none");
  const row = page.locator(`.ws-card[data-id="${id}"]`);
  await row.click();
  const title = row.getByRole("textbox", { name: "Program title", exact: true });
  const longTitle = "A title that needs several lines to explain this graph and must remain fully visible when selected ".repeat(3);
  await title.fill(longTitle);
  const titleSize = () => title.evaluate((node) => ({ height: node.clientHeight, needed: node.scrollHeight, line: parseFloat(getComputedStyle(node).lineHeight), width: node.clientWidth }));
  const expanded = await titleSize();
  assert.ok(expanded.height >= expanded.needed && expanded.height > expanded.line * 2, "selected title wraps without clipping");
  await page.locator(".ws").evaluate((node) => node.style.setProperty("--side", "500px"));
  await page.waitForFunction((height) => {
    const title = document.querySelector("textarea.ws-name");
    return title && title.clientHeight >= title.scrollHeight && title.clientHeight < height;
  }, expanded.height, { polling: 100 });
  assert.ok((await titleSize()).height < expanded.height, "title reflows when the sidebar widens");
  await page.locator(".ws-card").first().click();
  const collapsed = await titleSize();
  assert.ok(collapsed.height < collapsed.line * 2, "unselected title stays on one line");
  await row.click();
  assert.equal(await title.inputValue(), longTitle, "selection preserves the full title");
  await title.fill("space interaction check");
  await page.locator(".ws").evaluate((node) => node.style.setProperty("--side", "300px"));
  const handle = (space) => graph.locator(`.ws-space-handle[data-space="space:${space}"]`);
  const centre = async (locator) => {
    const box = await locator.boundingBox();
    assert.ok(box, "drag target has bounds");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const drag = async (from, into) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(into.x, into.y, { steps: 8 });
    await page.evaluate(() => globalThis.workspaceApp.step(16));
    await page.mouse.up();
  };
  const dragGraph = async (node, into) => {
    const holder = node.locator("xpath=ancestor-or-self::*[contains(concat(' ',normalize-space(@class),' '),' ws-graph ')]").first();
    const fragment = node.locator("xpath=ancestor-or-self::*[contains(concat(' ',normalize-space(@class),' '),' ws-fragment ')]").first();
    const origin = await centre(node);
    let grip;
    if (await fragment.count()) grip = fragment.locator(".ws-fragment-root");
    else {
      const label = (await node.textContent()).trim();
      const matching = holder.getByRole("button", { name: `Move ${label} graph`, exact: true });
      grip = await matching.count() ? matching.first() : holder.locator(".ws-graph-root").first();
    }
    const hand = await centre(grip);
    await drag(hand, { x: into.x + hand.x - origin.x, y: into.y + hand.y - origin.y });
  };
  const landing = async (node, released) => {
    const initial = await centre(node);
    assert.ok(Math.hypot(initial.x - released.x, initial.y - released.y) < 2, `drop keeps the released position: ${JSON.stringify({ initial, released })}`);
    const points = [initial];
    for (let i = 0; i < 40; i += 1) {
      await page.evaluate(() => globalThis.workspaceApp.step(20));
      points.push(await centre(node));
    }
    const end = points.at(-1);
    const distances = points.map((at) => Math.hypot(at.x - end.x, at.y - end.y));
    assert.ok(distances[0] > 5, "fixture requires a layout change");
    assert.ok(distances[1] > 0 && distances[1] < distances[0], "first drop frame moves only partway");
    for (let i = 1; i < distances.length; i += 1) assert.ok(distances[i] <= distances[i - 1] + 0.01, "drop converges toward layout");
    assert.ok(distances.at(-2) < 0.01, "drop has settled");
  };
  const source = () => page.evaluate((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source, id);
  const pan = await page.evaluate(() => globalThis.workspaceApp.workspace.pan);
  const before = await centre(handle("&self"));
  const other = await centre(handle("&other"));
  const original = await source();
  await drag(before, { x: before.x + 80, y: before.y + 45 });
  const after = await centre(handle("&self"));
  assert.ok(Math.abs(after.x - before.x - 80) < 1 && Math.abs(after.y - before.y - 45) < 1, "handle follows the pointer");
  const otherAfter = await centre(handle("&other"));
  assert.ok(Math.abs(otherAfter.x - other.x) < 1 && Math.abs(otherAfter.y - other.y) < 1, "neighbouring space stays put");
  assert.deepEqual(await page.evaluate(() => globalThis.workspaceApp.workspace.pan), pan, "handle must not pan");
  assert.equal(await source(), original, "space positioning must not rewrite source");

  // Switch at each asynchronous boundary: a held pointer, then a pending source
  // transaction. Both must restore placement and leave source ownership intact.
  await page.mouse.move(after.x, after.y);
  await page.mouse.down();
  await page.mouse.move(after.x + 30, after.y + 20);
  await workspacePicker.selectOption({ label: "Empty workspace" });
  await page.mouse.up();
  await workspacePicker.selectOption({ label: "Examples" });
  assert.deepEqual(await centre(handle("&self")), after, "workspace switch cancels a held space gesture");
  const waitingNode = graph.locator(".mg-node").filter({ hasText: /^local$/ }).first();
  const waitingOrigin = await centre(waitingNode);
  await page.evaluate(() => { globalThis.__holdWorkerMethod = "take"; });
  await dragGraph(waitingNode, { x: otherAfter.x, y: otherAfter.y + 55 });
  await page.waitForFunction(() => typeof globalThis.__releaseWorker === "function", undefined, { polling: 100 });
  await workspacePicker.selectOption({ label: "Empty workspace" });
  await page.evaluate(() => { globalThis.__releaseWorker(); delete globalThis.__releaseWorker; });
  await workspacePicker.selectOption({ label: "Examples" });
  await page.getByText("Move cancelled after switching workspaces.", { exact: true }).waitFor();
  assert.equal(await source(), original, "a pending drop cannot publish into a switched workspace");
  assert.deepEqual(await centre(waitingNode), waitingOrigin, "cancelled drop restores the graph position");

  // Both renderers obey the same placement contract. Sample the real DOM and
  // transport clock together so compositor scheduling cannot hide a jump.
  const placement = async (selector, label) => {
    const node = graph.locator(selector).filter({ hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first();
    const optimal = await centre(node);
    const fixedSpace = await centre(handle("&self"));
    const code = await source();
    await dragGraph(node, { x: optimal.x + 25, y: optimal.y + 20 });
    const released = await centre(node);
    assert.ok(Math.hypot(released.x - optimal.x, released.y - optimal.y) > 15, "drag changes placement");
    await page.evaluate(() => { for (let i = 0; i < 40; i += 1) globalThis.workspaceApp.step(100); });
    assert.deepEqual(await centre(node), released, "release keeps placement after the physics clock advances");
    assert.equal(await source(), code, "moving within a space keeps source unchanged");
    const result = await page.evaluate(({ id, selector, label, optimal }) => {
      const app = globalThis.workspaceApp;
      const position = () => {
        const node = [...document.querySelectorAll(`.ws-graph[data-id="${id}"] ${selector}`)].find((node) => node.textContent === label);
        const box = node.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const distance = () => { const at = position(); return Math.hypot(at.x - optimal.x, at.y - optimal.y); };
      const click = () => document.querySelector(`.ws-card[data-id="${id}"] .ws-play`).click();
      const initial = position();
      click();
      const immediate = position();
      const samples = [distance()];
      for (let i = 0; i < 5; i += 1) { app.step(20); samples.push(distance()); }
      click();
      const paused = position();
      app.step(200);
      const afterPause = position();
      click();
      // Done within the tolerance the assertions below hold it to. Two drawings
      // placing the node at the same transform measure up to 0.0002 px apart in
      // Chrome, and a tighter stop let playback carry on to the next step.
      for (let i = 0; i < 200 && distance() > 0.001; i += 1) { app.step(20); samples.push(distance()); }
      click();
      return { initial, immediate, paused, afterPause, samples, final: position() };
    }, { id, selector, label, optimal });
    assert.deepEqual(result.immediate, result.initial, "Play does not teleport the graph");
    assert.deepEqual(result.afterPause, result.paused, "Pause holds an unfinished return");
    assert.ok(result.samples[1] > 0 && result.samples[1] < result.samples[0], "first frame moves partway toward the layout");
    for (let i = 1; i < result.samples.length; i += 1) {
      assert.ok(result.samples[i] <= result.samples[i - 1] + 0.001,
        `return progresses continuously toward layout: ${label} is ${result.samples[i].toFixed(3)} away at tick ${i} after ${result.samples[i - 1].toFixed(3)} (${result.samples.slice(Math.max(0, i - 6), i + 3).map((v) => v.toExponential(2)).join(", ")})`);
    }
    assert.ok(result.samples.at(-1) < 0.001, "return reaches the optimal layout");
    assert.deepEqual(await centre(handle("&self")), fixedSpace, "Play preserves the space position");
    assert.equal(await source(), code);
  };
  assert.equal(await graph.locator(".ws-graph-handle").count(), 0, "graphs have no separate grip");
  // A child node has no drag of its own: dragging from it cannot move the graph
  // on the plane, it pans the plane.
  await panFromOn(page, graph.locator(".mg-node").filter({ hasText: /^11$/ }), { x: 25, y: 20 }, "a drag from a child node");
  assert.equal(await source(), original);
  await graph.locator(".mg-node").filter({ hasText: /^local$/ }).first().click();
  await page.locator(".ws-node-editor").waitFor();
  await page.keyboard.press("Escape");
  await placement(".mg-node", "local");

  const local = graph.locator(".mg-node").filter({ hasText: /^local$/ }).first();
  const destination = await centre(handle("&other"));
  await dragGraph(local, { x: destination.x, y: destination.y + 55 });
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source.includes("(add-atom &other (local 11))"), id, { polling: 100 });
  assert.ok((await source()).includes("(add-atom &other (local 11))"), "drop rewrites the stored atom's owner");
  await landing(local, { x: destination.x, y: destination.y + 55 });

  // Reset through the same source editor used by a person, then set the only
  // executable graph aside and restore it into the empty home-space target.
  await page.locator(`.ws-card[data-id="${id}"]`).click();
  const editor = page.locator(`.ws-card[data-id="${id}"] .ws-source`);
  await editor.fill("!(+ 20 22)");
  // Held while the new source waits for its run, the drawing is stale: its
  // graph roots cannot start their drag, and a drag from one pans the plane.
  await page.evaluate(() => { globalThis.__holdWorkerMethod = "reduce"; });
  await editor.dispatchEvent("change");
  await page.waitForFunction(() => typeof globalThis.__releaseWorker === "function", undefined, { polling: 100 });
  assert.equal(await page.evaluate((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).stale, id), true,
    "the drawing is stale while its run is held");
  await panFromOn(page, graph.locator(".ws-graph-root"), { x: 22, y: -16 }, "a drag from a graph root of a stale drawing");
  assert.equal(await source(), formatMetta("!(+ 20 22)"), "no transfer rewrote the edited source");
  await page.evaluate(() => { globalThis.__releaseWorker(); delete globalThis.__releaseWorker; });
  await page.waitForFunction((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return !one.stale && one.run?.semantic[0]?.frontier.length === 1;
  }, id, { polling: 100 });
  // An edited program opens on its result; the call to set aside stands at its start.
  const rewind = page.locator(`.ws-card[data-id="${id}"]`).getByRole("slider", { name: "Animation position" });
  await rewind.fill("0");
  await rewind.dispatchEvent("input");
  const plus = graph.locator(".mg-node").filter({ hasText: /^\+$/ }).first();
  await dragGraph(plus, { x: 2050, y: 1350 });
  const fragment = page.locator(`.ws-fragment[data-program="${id}"]`);
  await fragment.waitFor();
  assert.match(await source(), /@mettagrapher-aside/);
  // Off its root a set-aside fragment has no drag of its own either.
  const aside = await source();
  await panFromOn(page, fragment.locator(".mg-node:not(.ws-fragment-root)"), { x: -30, y: 18 }, "a drag from a set-aside fragment off its root");
  assert.equal(await source(), aside);
  assert.equal(await page.evaluate((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).run.semantic[0].frontier.length, id), 0);
  const share = page.locator(`.ws-card[data-id="${id}"]`).getByRole("button", { name: "Share", exact: true });
  assert.equal(await share.locator("svg").count(), 1);
  assert.equal(await share.textContent(), "", "Share uses geometry rather than visible text");
  await share.click();
  assert.equal(await share.getAttribute("aria-expanded"), "true");
  const downloading = page.waitForEvent("download");
  await page.getByRole("dialog", { name: /^Export/ }).getByRole("button", { name: "Save source" }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  const bytes = [];
  for await (const chunk of stream) bytes.push(chunk);
  assert.equal(Buffer.concat(bytes).toString("utf8"), await source(), "saved source retains the inactive fragment");
  // The panel is closed again, so it covers nothing the drags below press on.
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: /^Export/ }).waitFor({ state: "hidden" });
  const home = await centre(handle("&self"));
  await dragGraph(fragment, { x: home.x, y: home.y + 60 });
  await fragment.waitFor({ state: "detached" });
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source.includes("evalc"), id, { polling: 100 });
  assert.doesNotMatch(await source(), /@mettagrapher-aside/);
  await landing(plus, { x: home.x, y: home.y + 60 });

  await page.locator(`.ws-card[data-id="${id}"] button[title="Draw it as nested blocks"]`).click();
  // The worker lays a run out as blocks the first time its card is drawn so.
  await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
  await placement(".blk-glyph", "+");
  // In the block lane too, a glyph that is not a root pans the plane.
  await panFromOn(page, graph.locator(".blk-glyph:not(.ws-graph-root)"), { x: -18, y: -24 }, "a drag from a block glyph that is not a root");
  const blockBefore = await centre(handle("&self"));
  await drag(blockBefore, { x: blockBefore.x + 40, y: blockBefore.y + 20 });
  const blockAfter = await centre(handle("&self"));
  assert.ok(Math.abs(blockAfter.x - blockBefore.x - 40) < 1 && Math.abs(blockAfter.y - blockBefore.y - 20) < 1, "block-space handle follows the pointer");
  await page.mouse.move(blockAfter.x, blockAfter.y);
  await page.mouse.down();
  await page.mouse.move(blockAfter.x + 30, blockAfter.y + 10);
  await page.locator(".ws-canvas").dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  const cancelled = await centre(handle("&self"));
  assert.ok(Math.abs(cancelled.x - blockAfter.x) < 1 && Math.abs(cancelled.y - blockAfter.y) < 1, "cancelled handle restores its position");

  const receiver = await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    const id = app.add("empty transfer destination", "");
    app.workspace.programs.find((one) => one.id === id).at = { x: 1600, y: 900 };
    for (let i = 0; i < 40; i += 1) app.step(100);
    return id;
  });
  const receiverHandle = page.locator(`.ws-graph[data-id="${receiver}"] .ws-space-handle[data-space="space:&self"]`);
  await receiverHandle.waitFor();
  const receiverAt = await centre(receiverHandle);
  const block = graph.locator(".blk-glyph").filter({ hasText: /^evalc$/ }).first();
  await dragGraph(block, { x: receiverAt.x, y: receiverAt.y + 60 });
  await page.waitForFunction((receiver) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === receiver).source.includes("evalc"), receiver, { polling: 100 });
  assert.equal((await source()).trim(), "", "cross-program drop removes the original call");
  const result = await page.evaluate((receiver) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === receiver);
    return String(one.run.semantic.at(-1).collected.at(-1).atom);
  }, receiver);
  assert.equal(result, "42", "cross-program block drop executes in the receiver");
  await landing(page.locator(`.ws-graph[data-id="${receiver}"] .mg-node`).filter({ hasText: /^evalc$/ }).first(), { x: receiverAt.x, y: receiverAt.y + 60 });
  await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    app.workspace.scale = 0.7;
    app.workspace.pan = { x: 110, y: 80 };
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true, clientX: 600, clientY: 400 }));
  });
  const returningHome = await centre(handle("&self"));
  const receiverLeaf = page.locator(`.ws-graph[data-id="${receiver}"] .mg-node`).filter({ hasText: /^evalc$/ }).first();
  await dragGraph(receiverLeaf, { x: returningHome.x, y: returningHome.y + 45 });
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source.includes("evalc"), id, { polling: 100 });
  await landing(graph.locator(".blk-glyph").filter({ hasText: /^evalc$/ }).first(), { x: returningHome.x, y: returningHome.y + 45 });
  await page.locator(`.ws-card[data-id="${receiver}"]`).click();
  await page.locator(`.ws-card[data-id="${receiver}"] button[title="Draw it as nested blocks"]`).click();
  await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), receiver);
  const blockDestination = await centre(receiverHandle);
  await dragGraph(graph.locator(".blk-glyph").filter({ hasText: /^evalc$/ }).first(), { x: blockDestination.x, y: blockDestination.y + 45 });
  await page.waitForFunction((receiver) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === receiver).source.includes("evalc"), receiver, { polling: 100 });
  await landing(page.locator(`.ws-graph[data-id="${receiver}"] .blk-glyph`).filter({ hasText: /^evalc$/ }).first(), { x: blockDestination.x, y: blockDestination.y + 45 });
  // A state's box is a store a reader moves by its grip, and the value in it
  // goes back wherever it is dropped: it is what the state holds, not a graph
  // of the program's to put anywhere else.
  const stateful = await page.evaluate(() => {
    const app = globalThis.workspaceApp;
    const id = app.add("state check", "!(bind! &counter (new-state 0))\n!(change-state! &counter 5)\n!(get-state &counter)");
    app.workspace.programs.find((one) => one.id === id).at = { x: 700, y: 1700 };
    for (let i = 0; i < 40; i += 1) app.step(100);
    return id;
  });
  await page.waitForFunction((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((program) => program.id === id);
    return one.run !== null && !one.stale;
  }, stateful, { polling: 100 });
  const stateCard = page.locator(`.ws-card[data-id="${stateful}"]`);
  await stateCard.click();
  const stateAt = () => page.evaluate((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((program) => program.id === id);
    return { cursor: one.cursor, last: one.run.count - 1, source: one.source };
  }, stateful);
  for (let press = 0; press < 40 && (await stateAt()).cursor < (await stateAt()).last; press += 1) {
    await stateCard.getByRole("button", { name: "On one", exact: true }).click();
  }
  const stateSource = (await stateAt()).source;
  const stateGraph = page.locator(`.ws-graph[data-id="${stateful}"]`);
  const stateGrip = stateGraph.getByRole("button", { name: "Move &counter state", exact: true });
  assert.equal(await stateGrip.count(), 1, "a state's box has a grip named for the state");
  const gripFrom = await centre(stateGrip);
  await drag(gripFrom, { x: gripFrom.x + 60, y: gripFrom.y + 40 });
  const gripTo = await centre(stateGrip);
  assert.ok(Math.abs(gripTo.x - gripFrom.x - 60) < 1 && Math.abs(gripTo.y - gripFrom.y - 40) < 1, "a state's grip moves its box");
  const held = stateGraph.locator('[data-cell^="v:"]').first();
  assert.equal(await held.count(), 1, "the state's value is drawn in its box");
  const heldFrom = await centre(held);
  await drag(heldFrom, { x: heldFrom.x + 180, y: heldFrom.y - 120 });
  await page.evaluate(() => globalThis.workspaceApp.step(16));
  const heldTo = await centre(held);
  assert.ok(Math.abs(heldTo.x - heldFrom.x) < 1 && Math.abs(heldTo.y - heldFrom.y) < 1,
    `a state's value dropped elsewhere goes back into its box: ${JSON.stringify({ heldFrom, heldTo })}`);
  assert.equal((await stateAt()).source, stateSource, "moving a state or its value leaves the source as it was");
  assert.deepEqual(await page.evaluate(() => globalThis.__startupErrors), [], "successful interactions do not raise error notices");
  console.log("title wrapping and resize, Share export, space handles, persistent placement, smooth Play and cross-space drops in both views and across zoom, inactive restore, cancellation, and a state's grip and its value staying in its box passed in Chrome");
}
