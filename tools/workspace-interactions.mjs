// Purpose: exercise sidebar editing, sharing and source-changing graph drops in Chrome.
// Assumes: workspace-page.mjs has loaded the actual browser bundle and engine.
// [tested: node tools/workspace-page.mjs --check; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
import assert from "node:assert/strict";

export async function checkWorkspaceInteractions(page) {
  assert.equal(await page.getByRole("heading", { name: "MeTTaGrapher" }).count(), 1);
  assert.equal(await page.getByRole("link", { name: "MeTTaGrapher on GitHub" }).getAttribute("href"), "https://github.com/MesTTo/mettagrapher");
  const startingCount = await page.locator(".ws-card").count();
  const help = page.getByRole("button", { name: "Workspace walkthrough", exact: true });
  await help.click();
  const guide = page.locator(".ws-guide");
  assert.match(await guide.innerText(), /Step 1 of 10/);
  assert.equal(await guide.getByRole("button", { name: "Back", exact: true }).isDisabled(), true);
  await page.screenshot({ path: "ai-tmp/guide-desktop.png" });
  await guide.getByRole("button", { name: "Next", exact: true }).click();
  const sourceDuringGuide = page.locator(".ws-selected .ws-source");
  await sourceDuringGuide.focus();
  await page.keyboard.press("Control+a");
  assert.equal(await sourceDuringGuide.evaluate((node) => node.selectionEnd - node.selectionStart), (await sourceDuringGuide.inputValue()).length,
    "source stays interactive and selectable while the guide is open");
  await guide.getByRole("button", { name: "Back", exact: true }).click();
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
  assert.equal(await page.locator(".ws-selected .ws-source").inputValue(), "!(+ 10 32)");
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
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => {
    // Drive the application's clock explicitly, including while dragging.
    globalThis.requestAnimationFrame = () => 0;
    resolve();
  })));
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
  const fixedNode = graph.locator(".mg-node").filter({ hasText: /^11$/ }).first();
  const fixedAt = await centre(fixedNode);
  await drag(fixedAt, { x: fixedAt.x + 25, y: fixedAt.y + 20 });
  await page.keyboard.press("Escape");
  assert.deepEqual(await centre(fixedNode), fixedAt, "child-node dragging cannot move the graph");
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
  await editor.dispatchEvent("change");
  await page.waitForFunction((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    return !one.stale && one.run?.semantic[0]?.frontier.length === 1;
  }, id, { polling: 100 });
  const plus = graph.locator(".mg-node").filter({ hasText: /^\+$/ }).first();
  await dragGraph(plus, { x: 2050, y: 1350 });
  const fragment = page.locator(`.ws-fragment[data-program="${id}"]`);
  await fragment.waitFor();
  assert.match(await source(), /@pettagrapher-aside/);
  assert.equal(await page.evaluate((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).run.semantic[0].frontier.length, id), 0);
  const share = page.locator(`.ws-card[data-id="${id}"]`).getByRole("button", { name: "Share", exact: true });
  assert.equal(await share.locator("svg").count(), 1);
  assert.equal(await share.textContent(), "", "Share uses geometry rather than visible text");
  await share.click();
  assert.equal(await share.getAttribute("aria-expanded"), "true");
  const downloading = page.waitForEvent("download");
  await page.locator(`.ws-card[data-id="${id}"]`).getByRole("button", { name: "Save source" }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  const bytes = [];
  for await (const chunk of stream) bytes.push(chunk);
  assert.equal(Buffer.concat(bytes).toString("utf8"), await source(), "saved source retains the inactive fragment");
  const home = await centre(handle("&self"));
  await dragGraph(fragment, { x: home.x, y: home.y + 60 });
  await fragment.waitFor({ state: "detached" });
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id).source.includes("evalc"), id, { polling: 100 });
  assert.doesNotMatch(await source(), /@pettagrapher-aside/);
  await landing(plus, { x: home.x, y: home.y + 60 });

  await page.locator(`.ws-card[data-id="${id}"] button[title="Draw it as nested blocks"]`).click();
  await placement(".blk-glyph", "+");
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
  const blockDestination = await centre(receiverHandle);
  await dragGraph(graph.locator(".blk-glyph").filter({ hasText: /^evalc$/ }).first(), { x: blockDestination.x, y: blockDestination.y + 45 });
  await page.waitForFunction((receiver) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === receiver).source.includes("evalc"), receiver, { polling: 100 });
  await landing(page.locator(`.ws-graph[data-id="${receiver}"] .blk-glyph`).filter({ hasText: /^evalc$/ }).first(), { x: blockDestination.x, y: blockDestination.y + 45 });
  assert.deepEqual(await page.evaluate(() => globalThis.__startupErrors), [], "successful interactions do not raise error notices");
  console.log("title wrapping and resize, Share export, space handles, persistent placement, smooth Play and cross-space drops in both views and across zoom, inactive restore, and cancellation passed in Chrome");
}
