// Purpose: measure the live block lane's centred uniform fit and proportions at
//   departure, flight, landing, reflow and settle, including reduced motion.
// Assumes: workspace-page.mjs loaded the real browser bundle and engine worker.
// Owns resources: pictures and a geometry receipt in the caller's scratch folder;
//   the caller owns Chrome. The media preference is restored on every outcome.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { interpolateSubstitutions } from "../build/src/substitution.js";
import { pathBounds } from "../build/src/blocks.js";
import { BLOCK_CARRY_PROGRAMS } from "../build/test/block-carry-programs.js";

export async function checkWorkspaceCarries(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const receipt = [];
  for (const name of ["narrow", "wide", "nested", "match", "state", "lambda", "handover"]) {
    // Each picture measures one program. Previous interaction fixtures can
    // overlap its transparent canvas, so remove them through the real control.
    while (await page.locator(".ws-card").count()) {
      await page.locator(".ws-card").first().click();
      await page.getByRole("button", { name: "Remove program", exact: true }).click();
    }
    const id = await page.evaluate(({ name, source }) => {
      const app = globalThis.workspaceApp;
      for (const one of app.workspace.programs) one.playing = false;
      return app.add(`carry ${name}`, source);
    }, { name, source: BLOCK_CARRY_PROGRAMS[name] });
    const card = page.locator(`.ws-card[data-id="${id}"]`);
    await card.locator(".ws-name").click();
    await page.waitForFunction(id => {
      const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
      return one?.run != null || one?.error != null;
    }, id);
    await page.evaluate(id => {
      const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
      if (one.error) throw new Error(one.error);
      one.playing = false;
      one.cursor = 0;
    }, id);
    // Changing the lane through its control paints even a new, offscreen
    // program; mutating the model then zooming only paints visible programs.
    await card.getByRole("button", { name: "Blocks", exact: true }).click();
    // The worker lays a run out as blocks the first time its card is drawn so.
    await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
    await card.locator(".ws-name").click();
    const graph = page.locator(`.ws-graph[data-id="${id}"]`);
    await graph.locator(".blk-glyph").first().waitFor();
    const run = await page.evaluate(id => {
      const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
      const plan = one.run.blocks;
      const turn = plan.routed.findIndex(routes => routes.some(route => route.phase === "transfer" && route.drawing));
      const route = plan.routed[turn].find(route => route.phase === "transfer" && route.drawing);
      const source = route.drawing.source.ink.filter(p => p.kind === "text").map(p => [p.size * (p.textScaleX ?? 1), p.size]);
      const path = `[${[route.into, ...route.targetPath].join(",")}]`;
      const room = plan.primitives[turn - 1].find(p => p.key === `b:${path}`);
      const root = `b:[${[route.into, ...(route.landingPath ?? route.targetPath)].join(",")}]`;
      const natural = plan.primitives[turn + 1].find(p => p.key === root);
      const fitted = plan.primitives[turn].find(p => p.key === root);
      const glyph = root.replace("b:", "t:");
      const fittedGlyph = plan.primitives[turn].find(p => p.key === glyph);
      const naturalGlyph = plan.primitives[turn + 1].find(p => p.key === glyph);
      let drawing = 0;
      const samples = one.run.paces.flatMap((pace, i) => Array.from({ length: pace.drawings }, (_, step) => ({
        drawing: ++drawing, turn: i + 1, amount: (step + 1) / pace.drawings,
        progress: plan.progressCurve.at((step + 1) / pace.drawings),
      })));
      return { turn, route, source, path, root, hole: room, natural, fitted, fittedGlyph, naturalGlyph,
        previous: plan.routed[turn - 1], current: plan.routed[turn], motion: plan.motion, samples };
    }, id);
    if (run.fitted) run.fitted = pathBounds(run.fitted);
    for (const key of ["hole", "natural"]) if (run[key]) {
      const [left, top, right, bottom] = pathBounds(run[key]);
      run[key] = [right - left, bottom - top];
    }
    assert.ok(run.turn > 0, `${name}: no transfer`);
    const transfer = run.samples.filter(one => one.turn === run.turn).map(one => {
      const hop = interpolateSubstitutions(run.previous, run.current, one.amount, run.motion)
        .find(p => p.sourceKey === run.route.sourceKey && p.targetKey === run.route.targetKey);
      return { ...one, clock: hop ? (hop.reveal + hop.prepare + hop.progress) / 3 : 0 };
    });
    const nearest = (list, value, field) => list.reduce((best, one) => Math.abs(one[field] - value) < Math.abs(best[field] - value) ? one : best);
    const settling = run.samples.filter(one => one.turn === run.turn + 1);
    const beats = [
      { name: "departure", drawing: transfer[0].drawing - 1 },
      { name: "flight", ...nearest(transfer, 5 / 6, "clock") },
      { name: "landing", ...nearest(transfer, 1, "clock") },
      { name: "reflow", ...nearest(settling, .5, "progress") },
      { name: "settled", ...settling.at(-1) },
    ];
    const draw = async drawing => {
      await page.evaluate(({ id, drawing }) => {
        const one = globalThis.workspaceApp.workspace.programs.find(one => one.id === id);
        one.cursor = drawing;
        document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
      }, { id, drawing });
      await card.locator(".ws-name").click();
      await page.waitForFunction(id => {
        const graph = document.querySelector(`.ws-graph[data-id="${id}"]`).getBoundingClientRect();
        const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
        return graph.left >= canvas.left - 1 && graph.top >= canvas.top - 1 &&
          graph.right <= canvas.right + 1 && graph.bottom <= canvas.bottom + 1;
      }, id);
      await graph.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
    };
    const measure = () => graph.evaluate((graph, { route, path, naturalGlyph }) => {
      const value = [...graph.querySelectorAll(".mg-sub-value")].find(node => node.dataset.source === route.sourceKey && node.dataset.target === route.targetKey);
      const outer = value?.querySelector("path");
      const bounds = outer?.getBBox();
      const offset = outer?.transform.baseVal.consolidate()?.matrix;
      const placed = value?.transform.baseVal.consolidate()?.matrix;
      const glyphs = value ? [...value.querySelectorAll("text")].map(node => {
        const size = Number(node.getAttribute("font-size"));
        const sx = node.transform.baseVal.consolidate()?.matrix.a ?? 1;
        return [size * sx, size];
      }) : [];
      const keyed = [...graph.querySelectorAll("path[data-path]")].filter(node => node.dataset.path === path && Number(node.getAttribute("opacity")) > .99);
      const natural = keyed[0]?.getBBox();
      const bare = naturalGlyph && [...graph.querySelectorAll("text")].find(node =>
        node.textContent === naturalGlyph.text && Math.abs(Number(node.getAttribute("x")) - naturalGlyph.x) < .01 &&
        Math.abs(Number(node.getAttribute("y")) - naturalGlyph.y) < .01);
      const font = bare && Number(bare.getAttribute("font-size"));
      return { token: bounds && [bounds.width, bounds.height],
        centre: bounds && [bounds.x + bounds.width / 2 + (offset?.e ?? 0) + (placed?.e ?? 0),
          bounds.y + bounds.height / 2 + (offset?.f ?? 0) + (placed?.f ?? 0)],
        glyphs, keyed: natural && [natural.width, natural.height],
        bare: bare && [font * (bare.transform.baseVal.consolidate()?.matrix.a ?? 1), font] };
    }, { route: run.route, path: run.root.slice(2), naturalGlyph: run.naturalGlyph });
    for (const beat of beats) {
      await draw(beat.drawing);
      const normal = await measure();
      if (beat.name === "flight" || beat.name === "landing" || beat.name === "reflow") {
        assert.ok(normal.token, `${name} ${beat.name}: the copy is visible`);
        assert.equal(normal.glyphs.length, run.source.length, `${name}: all glyphs travel`);
        normal.glyphs.forEach((glyph, i) => {
          const source = run.source[i];
          assert.ok(Math.abs(glyph[0] / glyph[1] - source[0] / source[1]) < 1e-6,
            `${name} ${beat.name}: glyph ${i} aspect ${glyph} differs from departure ${source}`);
          assert.ok(Math.abs(glyph[0] / source[0] - glyph[1] / source[1]) < 1e-6,
            `${name} ${beat.name}: glyph ${i} width and height scale differently`);
        });
      }
      if (beat.name === "landing" && run.natural && run.hole) {
        const scale = Math.min(...run.hole.map((length, axis) => length / run.natural[axis]));
        normal.token.forEach((value, axis) => assert.ok(Math.abs(value - run.natural[axis] * scale) < .03,
          `${name}: landing ${normal.token} differs from the largest uniform fit in ${run.hole}`));
        normal.centre.forEach((value, axis) => assert.ok(Math.abs(value - (run.fitted[axis] + run.fitted[axis + 2]) / 2) < .03,
          `${name}: landing is not centred in its slot`));
      }
      if (beat.name === "settled" && run.natural) {
        assert.ok(normal.keyed, `${name}: no keyed value after handover`);
        normal.keyed.forEach((value, axis) => assert.ok(Math.abs(value - run.natural[axis]) < .03,
          `${name}: settled ${normal.keyed} differs from natural ${run.natural}`));
      }
      // A bare number has no visible backing. Check its physical glyph scales
      // rather than the invisible padding pill used only to clip arrows.
      if (run.naturalGlyph && (beat.name === "landing" || beat.name === "settled")) {
        const expected = beat.name === "landing" ? run.fittedGlyph : run.naturalGlyph;
        const actual = beat.name === "landing" ? normal.glyphs[0] : normal.bare;
        assert.ok(actual, `${name} ${beat.name}: the bare value is visible`);
        [expected.size * (expected.textScaleX ?? 1), expected.size].forEach((value, axis) =>
          assert.ok(Math.abs(actual[axis] - value) < .03, `${name} ${beat.name}: glyph scale ${actual} differs from ${value}`));
      }
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await draw(beat.drawing);
        assert.deepEqual(await measure(), normal, `${name} ${beat.name}: reduced motion preserves the carry geometry`);
        assert.equal(await graph.evaluate(node => node.getAnimations().length), 0, "reduced motion adds no decorative animation");
      } finally { await page.emulateMedia({ reducedMotion: null }); }
      await writeFile(join(scratch, `ai-carry-${name}-${beat.name}-blocks.svg`), await graph.locator(":scope > svg").evaluate(node => node.outerHTML));
      await graph.screenshot({ path: join(scratch, `ai-carry-${name}-${beat.name}-blocks.png`) });
      receipt.push({ name, beat: beat.name, drawing: beat.drawing, measured: normal, slot: run.hole, natural: run.natural });
    }
  }
  await writeFile(join(scratch, "ai-carry-chrome-geometry.json"), JSON.stringify(receipt, null, 2));
  console.log("block carries: departure, flight, centred uniform landing, reflow and natural settle checked in Chrome for seven programs; glyph proportions and reduced-motion geometry agree; 35 pictures and geometry receipt saved");
}
