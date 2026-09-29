// Purpose: verify in Chrome what the workspace does around a program's drawing
//   rather than inside it. A program fades in the first time it comes into view,
//   once, and not at all under reduced motion; the guide carries the camera to its
//   live target, clear of its own dialog, and lets go the moment the reader acts;
//   the sidebar grip resizes from its keys and from the pointer, within its range;
//   an inline node edit commits when the reader presses elsewhere and is dropped
//   on Escape; a program playing out of view keeps its clock without being drawn,
//   and shows the drawing its clock reached when it comes back; and the workspace
//   chevron sits on its select's centre line.
// Assumes: workspace-page.mjs has loaded the actual browser bundle and engine and
//   the current document can be frozen for time to advance only through
//   `workspaceApp.step`; the page is set to 1280 by 900.
import assert from "node:assert/strict";
import { freezeFrames } from "./workspace-camera.mjs";

export async function checkWorkspaceContinuity(page) {
  await freezeFrames(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const app = (body, argument) => page.evaluate(body, argument);
  const repaint = () => app(() => {
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
  });
  const program = (id) => app((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return { cursor: one.cursor, playing: one.playing, source: one.source, ran: one.run != null, count: one.run?.count ?? 0 };
  }, id);

  // The chevron is drawn over the select, centred on it.
  const choice = page.locator(".ws-workspace-choice");
  const select = await choice.locator("select").boundingBox();
  const chevron = await choice.locator("svg").boundingBox();
  assert.ok(Math.abs(chevron.y + chevron.height / 2 - (select.y + select.height / 2)) <= 1, "the workspace chevron sits on its select's centre line");

  // The grip, from its keys and from the pointer.
  const grip = page.getByRole("separator", { name: "Sidebar width", exact: true });
  const said = async () => Number(await grip.getAttribute("aria-valuenow"));
  const side = () => page.locator(".ws-side").evaluate((node) => node.getBoundingClientRect().width);
  await grip.focus();
  await page.keyboard.press("Home");
  const least = Number(await grip.getAttribute("aria-valuemin"));
  assert.equal(await said(), least);
  assert.ok(Math.abs(await side() - least) <= 1, "the list is as wide as the grip says");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await said(), least, "the grip stops at its minimum");
  await page.keyboard.press("ArrowRight");
  assert.equal(await said(), least + 16);
  await page.keyboard.press("End");
  const most = Number(await grip.getAttribute("aria-valuemax"));
  assert.equal(await said(), most);
  assert.ok(most <= 1280 - 320, "the list never leaves the canvas less than 320 pixels");
  await page.keyboard.press("ArrowRight");
  assert.equal(await said(), most, "the grip stops at its maximum");
  await page.keyboard.press("Enter");
  const usual = await said();
  const at = await grip.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2 + 40, at.y + at.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.ok(Math.abs(await said() - (usual + 40)) <= 1, "the list widens by as far as the grip was dragged");
  assert.ok(Math.abs(await side() - (usual + 40)) <= 1);
  await grip.dblclick();
  assert.equal(await said(), usual, "a double click puts the list back");

  // A program fades in once, the first time it is drawn in view.
  await app(() => {
    globalThis.__entrances = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (options?.id === "graph-entrance") globalThis.__entrances.push(this.dataset.id);
      return animate.call(this, keyframes, options);
    };
    const workspace = globalThis.workspaceApp.workspace;
    for (const one of workspace.programs) { one.visible = false; one.playing = false; }
    for (const node of document.querySelectorAll(".ws-graph")) node.style.display = "none";
    workspace.scale = 1;
    workspace.pan = { x: 0, y: 0 };
  });
  const add = (name, at) => app(({ name, at }) => {
    const id = globalThis.workspaceApp.add(name, "!(+ 20 (* 2 11))");
    globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).at = at;
    return id;
  }, { name, at });
  const shown = async (id) => {
    await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).run != null, id, { polling: 100 });
    await repaint();
    await page.locator(`.ws-graph[data-id="${id}"] svg`).waitFor();
  };
  const entering = await add("entrance", { x: 700, y: 400 });
  await shown(entering);
  await page.waitForFunction((id) => globalThis.__entrances.includes(id), entering, { polling: 100 });
  for (let i = 0; i < 12; i += 1) await app(() => globalThis.workspaceApp.step(80));
  await repaint();
  assert.deepEqual(await app((id) => globalThis.__entrances.filter((one) => one === id), entering), [entering],
    "a program fades in once, not again as it is redrawn");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const calm = await add("reduced motion", { x: 700, y: 650 });
  await shown(calm);
  for (let i = 0; i < 4; i += 1) await app(() => globalThis.workspaceApp.step(80));
  assert.equal(await app((id) => globalThis.__entrances.includes(id), calm), false, "no entrance under reduced motion");
  await page.emulateMedia({ reducedMotion: null });

  // An inline edit commits on a press elsewhere, and Escape drops it.
  await page.locator(`.ws-card[data-id="${entering}"]`).click();
  await app((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    one.view = "graph";
    one.grain = "step";
    one.playing = false;
    one.cursor = 0;
  }, entering);
  await repaint();
  const graph = page.locator(`.ws-graph[data-id="${entering}"]`);
  const twenty = graph.locator(".mg-node").filter({ hasText: /^20$/ }).first();
  const empty = await app(() => {
    // A point on the canvas over nothing a press could grab.
    const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
    for (let y = canvas.top + 40; y < canvas.bottom - 40; y += 30) {
      for (let x = canvas.left + 40; x < canvas.right - 40; x += 30) {
        const under = document.elementFromPoint(x, y);
        if (under !== null && under.matches(".ws-canvas, .ws-world, .ws-grid, .ws-grid *")) return { x, y };
      }
    }
    return null;
  });
  assert.ok(empty !== null, "the canvas has somewhere empty to press");
  await twenty.click();
  const input = page.locator(".ws-node-editor .ws-node-input");
  await input.waitFor();
  await page.keyboard.type("21");
  await page.mouse.click(empty.x, empty.y);
  await page.locator(".ws-node-editor").waitFor({ state: "detached" });
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source.includes("(+ 21 (* 2 11))"), entering, { polling: 100 });
  await shown(entering);
  await app((id) => { globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).cursor = 0; }, entering);
  await repaint();
  await graph.locator(".mg-node").filter({ hasText: /^21$/ }).first().click();
  await input.waitFor();
  await page.keyboard.type("99");
  await page.keyboard.press("Escape");
  await page.locator(".ws-node-editor").waitFor({ state: "detached" });
  assert.match((await program(entering)).source, /\(\+ 21 \(\* 2 11\)\)/, "Escape leaves the source as it was");

  // The guide carries the camera to its target, clear of its dialog, and lets go when the reader acts.
  await app(() => { globalThis.workspaceApp.workspace.scale = 0.25; });
  await repaint();
  const help = page.getByRole("button", { name: "Help", exact: true });
  await help.click();
  const guide = page.locator(".ws-guide");
  await guide.getByRole("button", { name: "Walk through the workspace", exact: true }).click();
  const next = guide.getByRole("button", { name: "Next", exact: true });
  for (let step = 1; step < 7; step += 1) await next.click();
  assert.match(await guide.innerText(), /Step 7 of 10/);
  for (let i = 0; i < 30; i += 1) await app(() => globalThis.workspaceApp.step(60));
  const framed = await app((id) => {
    const dialog = document.querySelector(".ws-guide").getBoundingClientRect();
    const target = document.querySelector(`.ws-graph[data-id="${id}"] .ws-graph-root`).getBoundingClientRect();
    const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
    return {
      clear: target.right <= dialog.left || target.left >= dialog.right || target.bottom <= dialog.top || target.top >= dialog.bottom,
      inside: target.left >= canvas.left && target.right <= canvas.right && target.top >= canvas.top && target.bottom <= canvas.bottom,
      tall: target.height,
    };
  }, entering);
  assert.ok(framed.clear, "the guide's target is not under its dialog");
  assert.ok(framed.inside, "the guide's target is inside the canvas");
  assert.ok(framed.tall >= 25, `the guide's target is large enough to read, at ${framed.tall.toFixed(1)} pixels`);
  await app(() => { globalThis.workspaceApp.workspace.scale = 0.25; });
  await repaint();
  await guide.getByRole("button", { name: "Back", exact: true }).click();
  await next.click();
  await app(() => globalThis.workspaceApp.step(60));
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.down();
  await page.mouse.up();
  const held = await app(() => ({ ...globalThis.workspaceApp.workspace.pan, scale: globalThis.workspaceApp.workspace.scale }));
  for (let i = 0; i < 20; i += 1) await app(() => globalThis.workspaceApp.step(60));
  assert.deepEqual(await app(() => ({ ...globalThis.workspaceApp.workspace.pan, scale: globalThis.workspaceApp.workspace.scale })), held,
    "a press on the canvas stops the guide's camera where it was");
  await page.keyboard.press("Escape");
  await guide.waitFor({ state: "detached" });

  // Out of view, the clock runs and nothing is drawn; back in view, the drawing is the one the clock reached.
  await app((id) => {
    const workspace = globalThis.workspaceApp.workspace;
    workspace.scale = 1;
    workspace.pan = { x: 0, y: 0 };
    const one = workspace.programs.find((one) => one.id === id);
    one.cursor = 0;
    one.playing = true;
  }, entering);
  await repaint();
  const before = await program(entering);
  await app(() => {
    globalThis.workspaceApp.workspace.pan = { x: -40000, y: 0 };
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
    globalThis.workspaceApp.clearCosts();
  });
  const image = await graph.locator("svg").innerHTML();
  for (let i = 0; i < 15; i += 1) await app(() => globalThis.workspaceApp.step(100));
  const away = await program(entering);
  assert.notEqual(away.cursor, before.cursor, "the clock runs while the program is out of view");
  assert.equal(await graph.locator("svg").innerHTML(), image, "nothing is drawn while the program is out of view");
  assert.equal(await app(() => globalThis.workspaceApp.costs.painted.count), 0, "no drawing is painted out of view");
  await app((id) => {
    const workspace = globalThis.workspaceApp.workspace;
    workspace.programs.find((one) => one.id === id).playing = false;
    workspace.pan = { x: 0, y: 0 };
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
  }, entering);
  assert.notEqual(await graph.locator("svg").innerHTML(), image, "back in view, the program is drawn where its clock is");
  await app(({ id, cursor }) => {
    globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).cursor = cursor;
  }, { id: entering, cursor: before.cursor });
  await repaint();
  assert.equal(await graph.locator("svg").innerHTML(), image, "and the drawing depends on nothing but where the clock is");
  console.log("entrance fade once and none under reduced motion, guide camera framing and release, grip keys and pointer, inline edit commit and cancel, offscreen clock without drawing, and the centred chevron passed in Chrome");
}
