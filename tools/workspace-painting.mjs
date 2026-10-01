// Purpose: hold every repainted card to its markup. While opening programs play
//   in each lane, and across a switch between lanes, each drawing's elements
//   equal a fresh parse of the markup the card was painted with, once the
//   workspace's own marks are set aside: the space handles it appends and the
//   atom and root marks it sets on drawn elements.
// Assumes: the caller supplies the loaded workspace with its opening programs
//   recorded. Each lane is played inside one page call, so the page's own
//   animation loop cannot run between a step and its comparison; the page's
//   frames are left running, since freezing them is for good and the checks
//   after this one wait on real frames.
// Guarantees: a mismatch fails with the drawing, the lane and the first place
//   the two markups differ; afterwards each program is back on the drawing,
//   lane and playing state it had.
import assert from "node:assert/strict";

/** What the workspace sets on drawn elements after painting them (src/workspace/app/drawing.ts graphRoots). */
const MARKS = ["data-cell", "data-path", "data-x", "data-y", "role", "tabindex", "aria-label"];

export async function checkWorkspacePainting(page, names = ["factorial", "generate, prune"], steps = 150) {
  const report = [];
  const selected = await page.evaluate(() => globalThis.workspaceApp.workspace.selected);
  for (const name of names) {
    const { id, cursor, view, playing } = await page.evaluate((name) => {
      const one = globalThis.workspaceApp.workspace.programs.find((p) => p.name.toLowerCase().includes(name));
      if (one === undefined) throw new Error(`no opening program named like ${name}`);
      return { id: one.id, cursor: one.cursor, view: one.view, playing: one.playing };
    }, name);
    await page.locator(`.ws-card[data-id="${id}"]`).click();
    await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((p) => p.id === id).run != null, id);
    // The worker lays a run out as blocks the first time its card is drawn so.
    await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
    for (const lane of ["graph", "blocks", "graph"]) {
      await page.locator(`.ws-card[data-id="${id}"]`).getByTitle(lane === "graph" ? "Draw it as a graph" : "Draw it as nested blocks").click();
      const checked = await page.evaluate(({ id, steps, marks }) => {
        const app = globalThis.workspaceApp;
        const one = app.workspace.programs.find((p) => p.id === id);
        one.cursor = 0;
        one.playing = true;
        let compared = 0;
        for (let i = 0; i < steps; i++) {
          app.step(17);
          const markup = app.painted(id);
          const reference = document.createElement("div");
          reference.innerHTML = markup;
          const live = document.querySelector(`.ws-graph[data-id="${id}"]`).cloneNode(true);
          live.querySelector(".ws-space-handles")?.remove();
          for (const node of live.querySelectorAll(".ws-atom, .ws-graph-root")) {
            node.classList.remove("ws-atom", "ws-graph-root");
            for (const name of marks) node.removeAttribute(name);
          }
          if (live.innerHTML !== reference.innerHTML) {
            const a = live.innerHTML, b = reference.innerHTML;
            let at = 0;
            while (at < a.length && a[at] === b[at]) at++;
            one.playing = false;
            return { compared, drawing: one.cursor, painted: a.slice(Math.max(0, at - 160), at + 160), parsed: b.slice(Math.max(0, at - 160), at + 160) };
          }
          compared++;
        }
        one.playing = false;
        return { compared };
      }, { id, steps, marks: MARKS });
      assert.equal(checked.painted, undefined,
        `${name} in ${lane}, drawing ${checked.drawing}: the repainted card differs from its markup\n  painted: ${checked.painted}\n  parsed:  ${checked.parsed}`);
      report.push(`${checked.compared} ${lane}`);
    }
    // Back to where it was, then through the other lane to its own, so the card
    // is repainted at the restored drawing.
    await page.evaluate(({ id, cursor, playing }) => {
      const one = globalThis.workspaceApp.workspace.programs.find((p) => p.id === id);
      one.cursor = cursor;
      one.playing = playing;
    }, { id, cursor, playing });
    const lanes = { graph: "Draw it as a graph", blocks: "Draw it as nested blocks" };
    await page.locator(`.ws-card[data-id="${id}"]`).getByTitle(view === "graph" ? lanes.blocks : lanes.graph).click();
    await page.locator(`.ws-card[data-id="${id}"]`).getByTitle(lanes[view]).click();
  }
  if (selected !== null) await page.locator(`.ws-card[data-id="${selected}"]`).click();
  console.log(`repainted cards equal a fresh parse of their markup at every drawing: ${report.join(", ")} drawings of ${names.join(" and ")}`);
}
