// Purpose: browse every topic and select every shipped example through the browser chooser.
// Owns resources: a private browser context, closed on success or failure.
// Guarantees: selecting a lesson adds only that source; both view controls render finite SVG geometry.
// [source 2026-09-28T23:29:00+10:00: src/workspace/gallery.ts and the workspace's Graph/Blocks controls]
// Native completion has no test deadline: a reflected catalog can produce
// hundreds of simultaneous alternatives whose layout remains part of the check.
// [measured 2026-09-29T12:35:41+10:00: ai-battery-3/ai-tmp/ai-reflection-158.log]
import assert from "node:assert/strict";

export async function checkWorkspaceExamples(browser, url, catalog) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url);
    await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs[0]?.run != null, null, { timeout: 0 });
    await page.getByRole("button", { name: "Examples", exact: true }).click();
    assert.equal(await page.locator(".ws-example").count(), catalog.length);
    const topics = [...new Set(catalog.map(({ topic }) => topic))];
    assert.equal(await page.locator(".ws-example-topic").count(), topics.length);
    for (const topic of topics) {
      await page.getByRole("combobox", { name: "Example topic" }).selectOption(topic);
      assert.equal(await page.locator(".ws-example").count(), catalog.filter((one) => one.topic === topic).length, topic);
      assert.equal(await page.locator(".ws-example-topic").count(), 1);
    }
    await page.getByRole("combobox", { name: "Example topic" }).selectOption("");
    const search = page.getByRole("searchbox", { name: "Search examples" });
    await search.fill(catalog.at(-1).shows);
    assert.ok(await page.locator(`[data-example="${catalog.at(-1).id}"]`).isVisible(), "descriptions are searchable");
    await search.fill("there is no example with this sentence");
    assert.equal(await page.locator(".ws-example").count(), 0);
    assert.ok(await page.getByText("No examples match. Try another search or topic.").isVisible());
    await page.keyboard.press("Escape");
    console.log(`${catalog.length} chooser entries grouped into ${topics.length} topics; topic, description and empty-result filters passed`);
    for (const example of catalog) {
      const before = await page.evaluate(() => globalThis.workspaceApp.workspace.programs.length);
      await page.getByRole("button", { name: "Examples", exact: true }).click();
      await page.locator(`[data-example="${example.id}"]`).click();
      await page.waitForFunction(() => {
        const { programs, selected } = globalThis.workspaceApp.workspace;
        const one = programs.find(({ id }) => id === selected);
        return one?.run != null || one?.error != null;
      }, null, { timeout: 0 });
      const selected = await page.evaluate(() => {
        const { programs, selected } = globalThis.workspaceApp.workspace;
        const one = programs.find(({ id }) => id === selected);
        one.playing = false;
        return { id: one.id, source: one.source, error: one.error, diagnostics: one.diagnostics, count: programs.length };
      });
      assert.equal(selected.count, before + 1, example.id);
      assert.equal(selected.source, example.source, example.id);
      assert.deepEqual(selected.diagnostics, [], `${example.id}: chooser worker diagnostics`);
      assert.equal(selected.error, null, `${example.id}: worker error`);
      for (const view of ["Graph", "Blocks"]) {
        await page.getByRole("button", { name: view, exact: true }).click({ timeout: 0 });
        // The worker lays a run out as blocks the first time its card is drawn so.
        if (view === "Blocks") await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), selected.id);
        const geometry = await page.locator(`.ws-graph[data-id="${selected.id}"] > svg`).evaluate((svg) => {
          const names = new Set(["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "viewBox", "d", "points", "transform", "opacity", "stroke-width"]);
          return { width: Number(svg.getAttribute("width")), height: Number(svg.getAttribute("height")),
            invalid: [svg, ...svg.querySelectorAll("*")].flatMap((node) => [...node.attributes].filter((attr) => names.has(attr.name) && /NaN|Infinity/.test(attr.value)).map((attr) => `${attr.name}=${attr.value}`)) };
        });
        assert.ok(Number.isFinite(geometry.width) && Number.isFinite(geometry.height), `${example.id}: ${view} dimensions`);
        assert.deepEqual(geometry.invalid, [], `${example.id}: ${view} geometry`);
      }
      await page.getByRole("button", { name: "Remove program", exact: true }).click();
      console.log(`${example.id}: Graph and Blocks rendered`);
    }
    assert.deepEqual(errors, []);
    console.log(`${catalog.length} examples selected from ${topics.length} topics, searched by description, and drawn in Graph and Blocks in Chrome`);
  } finally { await context.close(); }
}
