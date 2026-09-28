// Purpose: verify responsive layout, keyboard controls and empty-state recovery.
// Owns resources: screenshots under the caller's battery scratch directory.
// [tested 2026-09-28T12:51:56+10:00: node tools/workspace-page.mjs --check]
import assert from "node:assert/strict";
import { join } from "node:path";

export async function checkWorkspacePresentation(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs[0]?.run != null);
  const source = page.getByRole("textbox", { name: "MeTTa source", exact: true });
  await source.waitFor();
  assert.ok(await page.evaluate(() => globalThis.workspaceApp.workspace.scale > 0.5), "initial view frames a readable program");
  assert.equal(await page.getByRole("slider", { name: "Playback speed" }).count(), 1);
  assert.equal(await page.getByRole("slider", { name: "Animation position" }).count(), 1);
  assert.equal(await page.getByRole("button", { name: "Graph", exact: true }).getAttribute("aria-pressed"), "true");
  const small = await page.locator(".ws-icon, .ws-grain, .ws-share, .ws-examples").evaluateAll((nodes) => nodes.filter((node) => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && (box.width < 24 || box.height < 24);
  }).map((node) => node.outerHTML));
  assert.deepEqual(small, [], "visible controls have at least 24px targets");
  const examples = page.getByRole("button", { name: "Examples", exact: true });
  await examples.focus();
  assert.equal(await examples.evaluate((node) => getComputedStyle(node).outlineStyle), "solid");
  await page.keyboard.press("Enter");
  assert.equal(await page.getByRole("searchbox", { name: "Search examples" }).evaluate((node) => node === document.activeElement), true);
  await page.screenshot({ path: join(scratch, "examples-desktop.png") });
  await page.keyboard.press("Escape");
  assert.equal(await examples.evaluate((node) => node === document.activeElement), true, "dialog restores keyboard focus");
  await page.screenshot({ path: join(scratch, "workspace-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  const layout = await page.evaluate(() => {
    const side = document.querySelector(".ws-side").getBoundingClientRect();
    const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
    return { width: document.documentElement.scrollWidth, viewport: innerWidth, bottom: side.bottom, top: canvas.top, height: canvas.height };
  });
  assert.equal(layout.width, layout.viewport, "mobile has no horizontal page overflow");
  assert.ok(layout.top >= layout.bottom && layout.height > 300, "mobile reserves a separate canvas below the editor");
  await page.screenshot({ path: join(scratch, "workspace-mobile.png") });
  await page.getByRole("button", { name: "Hide the list" }).click();
  assert.equal(await page.locator(".ws-side").evaluate((node) => node.inert), true);
  await page.getByRole("button", { name: "Show the list" }).click();
  assert.equal(await page.locator(".ws-side").evaluate((node) => node.inert), false);
  await examples.click();
  await page.getByRole("searchbox", { name: "Search examples" }).fill("fold");
  await page.screenshot({ path: join(scratch, "examples-mobile.png") });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  const camera = () => page.evaluate(() => {
    const { pan, scale } = globalThis.workspaceApp.workspace;
    return { pan, scale };
  });
  const manual = await camera();
  await page.setViewportSize({ width: 1460, height: 920 });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(await camera(), manual, "resize retains a camera the user moved");
  while (await page.locator(".ws-card").count()) {
    await page.locator(".ws-card").first().click();
    await page.getByRole("button", { name: "Remove program", exact: true }).click();
  }
  await page.getByRole("button", { name: "Browse examples" }).click();
  await page.locator('[data-example="factorial"]').click();
  await page.waitForFunction(() => globalThis.workspaceApp.workspace.programs[0]?.run != null);
  // The camera eases onto a program the reader brought in, so it is read once
  // it has come to rest: unchanged across five animation frames. Asked through
  // `evaluate`, which awaits the page's promise, where `waitForFunction` counts
  // a returned promise as an answer at once [source: playwright-core 1.63.0
  // lib/coreBundle.js waitForFunctionExpression, `if (success) fulfill(success)`].
  const still = () => page.evaluate(() => new Promise((resolve) => {
    const seen = [];
    const look = () => {
      const { pan, scale } = globalThis.workspaceApp.workspace;
      seen.push(`${pan.x} ${pan.y} ${scale}`);
      if (seen.length < 6) requestAnimationFrame(look);
      else resolve(new Set(seen.slice(1)).size === 1);
    };
    requestAnimationFrame(look);
  }));
  for (let tries = 0; !(await still()); tries += 1) assert.ok(tries < 120, "the camera comes to rest after the new program is brought into view");
  assert.equal(await page.locator(".ws-empty").isVisible(), false);
  const recovered = await page.evaluate(() => {
    const { programs, scale, pan } = globalThis.workspaceApp.workspace;
    const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
    const { x, y } = programs[0].at;
    return { x: x * scale + pan.x, y: y * scale + pan.y, width: canvas.width, height: canvas.height };
  });
  assert.ok(recovered.x > 0 && recovered.x < recovered.width && recovered.y > 0 && recovered.y < recovered.height,
    `empty-state recovery brings the new program into the viewport, where its centre stood at ${Math.round(recovered.x)}, ${Math.round(recovered.y)} on a ${Math.round(recovered.width)} by ${Math.round(recovered.height)} canvas`);
  console.log("desktop and mobile layout, keyboard focus, target sizes, named controls and empty-state recovery passed in Chrome");
}
