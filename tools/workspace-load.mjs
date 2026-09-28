// Purpose: verify in Chrome, on a page large enough to show several examples,
//   that the plane holds still while the Examples workspace loads, and that a
//   press on a program's row brings its graph into view.
// Assumes: the caller hands over a launched browser and the workspace page's
//   URL, and CATALOG is the one the page was built with; this opens a context
//   of its own, since the shared check page has its animation frames frozen.
// Guarantees: from the first program's run to the last visible one's, the
//   plane's camera never changes and no card moves once it is on screen; no two
//   cards overlap in any frame; every example drawn takes exactly the room its
//   source reserved; a row press while the plane frames itself eases the camera
//   onto that program over several frames; with the reader holding the camera,
//   a row press eases the least pan at the same zoom that shows the graph
//   whole, and a press on a graph already wholly on screen moves nothing
//   [tested 2026-09-28T12:51:56+10:00: node tools/workspace-page.mjs --check,
//   35 views onto p8 and a pan onto p3 at the same zoom; run against 9d487ef's
//   build at 2026-09-28T12:54:03+10:00 it fails, the camera moving 2,590 px at
//   1.3 s of the load, ai-tmp/wt-typography/ai-tmp/ai-load-control.mjs].
// Fails when: any of those does not hold, naming the frame and the programs.
// Owns resources: its context, closed however the check ends.
import assert from "node:assert/strict";

/** Every animation frame's camera and cards, from the page's own clock. */
function recorder() {
  globalThis.__frames = [];
  const sample = () => {
    const app = globalThis.workspaceApp;
    if (app) {
      const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
      globalThis.__frames.push({
        t: performance.now(),
        camera: [app.workspace.pan.x, app.workspace.pan.y, app.workspace.scale],
        cards: app.workspace.programs.map((one) => {
          const node = document.querySelector(`.ws-graph[data-id="${one.id}"]`);
          const box = node.getBoundingClientRect();
          const svg = node.querySelector(":scope > svg");
          return { id: one.id, ran: one.run != null, source: one.source,
            box: [box.x - canvas.x, box.y - canvas.y, box.width, box.height],
            drawn: svg === null ? null : [Number(svg.getAttribute("width")), Number(svg.getAttribute("height"))] };
        }),
        canvas: [canvas.width, canvas.height],
      });
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

const centre = ([x, y, w, h]) => [x + w / 2, y + h / 2];
const onScreen = ([x, y, w, h], [width, height]) => w > 0 && x < width && y < height && x + w > 0 && y + h > 0;
const wholly = ([x, y, w, h], [width, height]) => x >= -0.5 && y >= -0.5 && x + w <= width + 0.5 && y + h <= height + 0.5;

export async function checkWorkspaceLoad(browser, url, catalog) {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1440 } });
  try {
    const page = await context.newPage();
    await page.addInitScript(recorder);
    await page.goto(url);
    // Loaded: every program on screen has run, and a second has passed since.
    await page.waitForFunction(() => {
      const frame = globalThis.__frames?.at(-1);
      if (frame === undefined) return false;
      const [width, height] = frame.canvas;
      const waiting = frame.cards.filter(({ box: [x, y, w, h], ran }) => !ran && w > 0 && x < width && y < height && x + w > 0 && y + h > 0);
      if (waiting.length > 0 || !frame.cards.some(({ ran }) => ran)) { globalThis.__settledAt = undefined; return false; }
      globalThis.__settledAt ??= frame.t;
      return frame.t - globalThis.__settledAt > 1000;
    }, null, { timeout: 60_000, polling: 100 });
    const frames = await page.evaluate(() => globalThis.__frames);
    const reserved = new Map(catalog.map((lesson) => [lesson.source, lesson.boxes?.graph]));
    const first = frames.findIndex((frame) => frame.cards.some(({ ran }) => ran));
    assert.ok(first >= 0, "a program ran");

    // The camera the first run is drawn under is the one the load ends with.
    for (const frame of frames.slice(first)) {
      assert.deepEqual(frame.camera, frames[first].camera, `the plane's camera moved at ${Math.round(frame.t)} ms of the load`);
    }
    // A card, once on screen, stays where it is, and no two cards ever overlap.
    for (let index = 1; index < frames.length; index += 1) {
      const before = new Map(frames[index - 1].cards.map((card) => [card.id, card]));
      const frame = frames[index];
      for (const card of frame.cards) {
        const earlier = before.get(card.id);
        if (earlier === undefined || !onScreen(earlier.box, frame.canvas) || !onScreen(card.box, frame.canvas) || index <= first) continue;
        const [x0, y0] = centre(earlier.box), [x1, y1] = centre(card.box);
        assert.ok(Math.hypot(x1 - x0, y1 - y0) <= 0.5, `${card.id} moved ${Math.hypot(x1 - x0, y1 - y0).toFixed(1)} px at ${Math.round(frame.t)} ms of the load`);
      }
      for (let a = 0; a < frame.cards.length; a += 1) for (let b = a + 1; b < frame.cards.length; b += 1) {
        const [ax, ay, aw, ah] = frame.cards[a].box, [bx, by, bw, bh] = frame.cards[b].box;
        const across = Math.min(ax + aw, bx + bw) - Math.max(ax, bx), down = Math.min(ay + ah, by + bh) - Math.max(ay, by);
        assert.ok(!(across > 0.5 && down > 0.5 && aw > 0 && bw > 0),
          `${frame.cards[a].id} and ${frame.cards[b].id} overlap ${across.toFixed(0)} by ${down.toFixed(0)} px at ${Math.round(frame.t)} ms of the load`);
      }
    }
    // What each example drew is the room its source reserved.
    const last = frames.at(-1);
    let drawn = 0;
    for (const card of last.cards) {
      if (card.drawn === null) continue;
      const box = reserved.get(card.source);
      assert.ok(box !== undefined, `${card.id} runs a source the catalog reserved no room for`);
      assert.deepEqual(card.drawn, [box.width, box.height], `${card.id} drew ${card.drawn.join(" by ")} where its example reserved ${box.width} by ${box.height}`);
      drawn += 1;
    }
    assert.ok(drawn >= 2, `several examples were drawn at 2560 by 1440, ${drawn} were`);

    // A row press brings its graph into view, easing there.
    const glide = async (press, label) => {
      await page.evaluate(() => { globalThis.__frames.length = 0; });
      await press();
      await page.waitForTimeout(1200);
      const moves = await page.evaluate(() => globalThis.__frames.map(({ t, camera, cards, canvas }) => ({ t, camera, cards, canvas })));
      const cameras = moves.map(({ camera }) => camera);
      const distinct = cameras.filter((camera, index) => index === 0 || camera.some((value, axis) => value !== cameras[index - 1][axis])).length;
      const total = Math.hypot(cameras.at(-1)[0] - cameras[0][0], cameras.at(-1)[1] - cameras[0][1]);
      let largest = 0;
      for (let index = 1; index < cameras.length; index += 1) {
        largest = Math.max(largest, Math.hypot(cameras[index][0] - cameras[index - 1][0], cameras[index][1] - cameras[index - 1][1]));
      }
      return { moves, distinct, total, largest, label };
    };
    const away = [...last.cards].reverse().find(({ box }) => !wholly(box, last.canvas))?.id;
    assert.ok(away !== undefined, "some example is not wholly on screen once the page has loaded");
    // A closed row shows the first line of its code, which is what a reader presses.
    const framed = await glide(() => page.locator(`.ws-card[data-id="${away}"] .ws-peek`).click(), "framing");
    assert.ok(framed.total > 50, `pressing ${away}'s row moved the camera ${framed.total.toFixed(0)} px`);
    assert.ok(framed.distinct >= 6, `the camera eased onto ${away} in ${framed.distinct} views`);
    assert.ok(framed.largest <= framed.total / 3, `the largest single frame of the move onto ${away} was ${framed.largest.toFixed(0)} of ${framed.total.toFixed(0)} px`);
    const settled = framed.moves.at(-1);
    assert.ok(wholly(settled.cards.find(({ id }) => id === away).box, settled.canvas), `${away}'s graph is wholly on screen after its row was pressed`);

    // The reader takes the camera where it is, with a wheel that zooms by
    // nothing, and presses the row of a program only partly on screen that fits
    // the view at this zoom.
    await page.evaluate(() => document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true, cancelable: true })));
    const scale = settled.camera[2];
    const target = settled.cards
      .filter(({ id, box, drawn }) => id !== away && !wholly(box, settled.canvas) && drawn !== null &&
        (drawn[0] + 96) * scale <= settled.canvas[0] && (drawn[1] + 96) * scale <= settled.canvas[1])
      .sort((a, b) => a.drawn[0] * a.drawn[1] - b.drawn[0] * b.drawn[1])[0]?.id;
    assert.ok(target !== undefined, `with ${away} framed, some drawn example is only partly on screen and fits the view at its zoom`);
    const panned = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-peek`).click(), "nearest");
    const end = panned.moves.at(-1);
    assert.ok(wholly(end.cards.find(({ id }) => id === target).box, end.canvas), `${target}'s graph is wholly on screen after its row was pressed`);
    assert.equal(end.camera[2], scale, "a reader's zoom is kept when the graph fits at it");
    assert.ok(panned.distinct >= 6 && panned.largest <= panned.total / 3, `the pan onto ${target} eased, ${panned.distinct} views, largest step ${panned.largest.toFixed(0)} of ${panned.total.toFixed(0)} px`);
    // Pressed again, the graph already wholly on screen does not move.
    const still = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-source`).click({ position: { x: 20, y: 10 } }), "still");
    assert.equal(still.total, 0, `pressing the code of ${target}, already on screen, moved the camera ${still.total.toFixed(1)} px`);
    console.log(`load at 2560 by 1440: the camera and ${first >= 0 ? last.cards.length : 0} cards held still, none overlapping, ${drawn} examples drawn in their reserved rooms; a row press eased onto ${away} in ${framed.distinct} views and, with the reader's camera, panned onto ${target} at the same zoom`);
  } finally {
    await context.close();
  }
}
