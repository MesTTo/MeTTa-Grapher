// Purpose: verify in Chrome, on a page large enough to show several examples,
//   that the plane holds still while the Examples workspace loads, and that a
//   press on a program's row brings its graph into view.
// Assumes: the caller hands over a launched browser and the workspace page's
//   URL, and CATALOG is the one the page was built with; this opens a context
//   of its own, since the shared check page has its animation frames frozen.
// Guarantees: from the first program's run to the last visible one's, the
//   plane's camera never changes and no card moves once it is on screen; no two
//   cards overlap in any frame; every example drawn takes exactly the room its
//   source reserved; a press on a program's row eases the camera over several
//   frames until the program's whole graph is centred and fills the canvas
//   with the gap round it, while the plane frames itself and, zooming in, once
//   the reader has zoomed the camera out; a press on the row of a program so
//   framed moves nothing, and neither does its Back one button while the graph
//   is wholly on screen
//   [tested 2026-09-29T12:13:43+10:00: checkWorkspaceLoad on c8102e6,
//   ai-battery-3/ai-tmp/ai-chrome-151-page.log; four arrivals held still, p8
//   framed in 35 views, p7 zoomed from 0.501 to 1.486 in 35 views].
// Fails when: any of those does not hold, naming the frame and the programs;
//   workspace-load.json retains the sampled cameras and rooms before assertions.
// Owns resources: its context, closed however the check ends; the caller owns
//   the output directory and the retained measurement file.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GAP } from "../build/src/workspace/pack.js";
import { untilStill } from "./workspace-camera.mjs";

/** Every animation frame's camera and occupied rooms, from the page's own clock. */
function recorder(reservations) {
  const reserved = new Map(reservations);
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
          // A placeholder's text box can be offscreen while its reserved room
          // is visible. Use the same extent as app.ts onScreenNow until it draws.
          const room = svg === null ? reserved.get(one.source) : null;
          if (room === undefined) throw new Error(`${one.id} has no reserved room before its run`);
          const width = room === null ? box.width : room.width * app.workspace.scale;
          const height = room === null ? box.height : room.height * app.workspace.scale;
          return { id: one.id, ran: one.run != null, source: one.source,
            box: [box.x - canvas.x + (box.width - width) / 2,
              box.y - canvas.y + (box.height - height) / 2, width, height],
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
/** The zoom at which a drawing, with the gap round it, fills a canvas: the page's own framing. */
const fit = ([width, height], [canvasWidth, canvasHeight]) =>
  Math.min(canvasWidth / (width + GAP * 2), canvasHeight / (height + GAP * 2));

export async function checkWorkspaceLoad(browser, url, catalog, output) {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1440 } });
  const measurements = [];
  const retain = async (label, frames) => {
    measurements.push({ label, frames });
    await writeFile(join(output, "workspace-load.json"), JSON.stringify(measurements) + "\n");
  };
  try {
    const page = await context.newPage();
    const reserved = new Map(catalog.map((lesson) => [lesson.source, lesson.boxes?.graph]));
    await page.addInitScript(recorder, [...reserved]);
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
    await retain("initial load", frames);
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

    // A row press brings its graph into view, easing there. A move is read in
    // the plane: the point under the canvas's middle and the zoom in log scale,
    // each summed over the frames, so a move that zooms is weighed as fairly as
    // one that pans, and no one frame may carry a third of either.
    const glide = async (press, label) => {
      await page.evaluate(() => { globalThis.__frames.length = 0; });
      await press();
      await untilStill(page, `after ${label}`);
      const moves = await page.evaluate(() => globalThis.__frames.map(({ t, camera, cards, canvas }) => ({ t, camera, cards, canvas })));
      await retain(label, moves);
      const plane = moves.map(({ camera: [x, y, scale], canvas: [width, height] }) =>
        [(width / 2 - x) / scale, (height / 2 - y) / scale, Math.log(scale)]);
      const distinct = moves.filter((move, index) => index === 0 || move.camera.some((value, axis) => value !== moves[index - 1].camera[axis])).length;
      let travel = 0, zooming = 0, largest = 0, sharpest = 0;
      for (let index = 1; index < plane.length; index += 1) {
        const [ux, uy, z] = plane[index], [vx, vy, w] = plane[index - 1];
        const step = Math.hypot(ux - vx, uy - vy), turn = Math.abs(z - w);
        travel += step; zooming += turn;
        largest = Math.max(largest, step); sharpest = Math.max(sharpest, turn);
      }
      return { moves, distinct, travel, zooming, largest, sharpest, label };
    };
    const eased = (move, what) => {
      assert.ok(move.distinct >= 6, `the camera eased ${what} in ${move.distinct} views`);
      assert.ok(move.largest <= move.travel / 3 + 1e-9, `one frame carried the middle ${move.largest.toFixed(1)} of ${move.travel.toFixed(1)} plane units ${what}`);
      assert.ok(move.sharpest <= move.zooming / 3 + 1e-12, `one frame carried ${move.sharpest.toFixed(4)} of ${move.zooming.toFixed(4)} of the zoom in log scale ${what}`);
    };
    // A program is as large as what it drew, or, before its run arrives, the
    // room its example reserves, which the recorder uses before SVG arrives.
    // Every drawn example above must agree with that reservation.
    const sizeOf = (card) => card.drawn ?? [reserved.get(card.source).width, reserved.get(card.source).height];
    /** The program is centred on the canvas and fills it at the page's own framing. */
    const framedWhole = (frame, id) => {
      const card = frame.cards.find((one) => one.id === id);
      assert.ok(wholly(card.box, frame.canvas), `${id}'s graph is wholly on screen`);
      const [x, y] = centre(card.box);
      assert.ok(Math.abs(x - frame.canvas[0] / 2) <= 1 && Math.abs(y - frame.canvas[1] / 2) <= 1,
        `${id}'s graph is centred on the canvas, at ${x.toFixed(1)}, ${y.toFixed(1)} of ${frame.canvas.join(" by ")}`);
      const wanted = fit(sizeOf(card), frame.canvas);
      assert.ok(Math.abs(frame.camera[2] - wanted) <= 1e-9 * wanted, `${id} is framed at zoom ${frame.camera[2]}, where it fills the canvas at ${wanted}`);
    };
    const away = [...last.cards].reverse().find(({ box }) => !wholly(box, last.canvas))?.id;
    assert.ok(away !== undefined, "some example is not wholly on screen once the page has loaded");
    // A closed row shows the first line of its code, which is what a reader presses.
    const framed = await glide(() => page.locator(`.ws-card[data-id="${away}"] .ws-peek`).click(), `pressing ${away}'s row`);
    eased(framed, `onto ${away}`);
    const settled = framed.moves.at(-1);
    framedWhole(settled, away);

    // The reader takes the camera by zooming out about the canvas's middle,
    // and presses the row of the largest program now wholly on screen: the
    // camera zooms in until that graph fills the canvas, where a press used to
    // keep the reader's zoom and, the graph being on screen, not move at all.
    const zoomOut = () => page.evaluate(() => {
      const canvas = document.querySelector(".ws-canvas");
      const { left, top, width, height } = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 420, clientX: left + width / 2, clientY: top + height / 2, bubbles: true, cancelable: true }));
    });
    await zoomOut();
    await untilStill(page, "after the reader zoomed out");
    const out = await page.evaluate(() => globalThis.__frames.at(-1));
    const area = (card) => sizeOf(card)[0] * sizeOf(card)[1];
    const target = out.cards
      .filter((card) => card.id !== away && wholly(card.box, out.canvas))
      .sort((a, b) => area(b) - area(a))[0]?.id;
    assert.ok(target !== undefined, `zoomed out from ${away}, some example is wholly on screen`);
    const zoomed = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-peek`).click(), `pressing ${target}'s row`);
    eased(zoomed, `onto ${target}`);
    const end = zoomed.moves.at(-1);
    framedWhole(end, target);
    assert.ok(end.camera[2] > out.camera[2], `pressing ${target}'s row zoomed in, from ${out.camera[2]} to ${end.camera[2]}`);
    // Pressed again, on its code, the program already framed does not move.
    const still = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-source`).click({ position: { x: 20, y: 10 } }), `pressing ${target}'s code`);
    assert.equal(still.travel + still.zooming, 0, `pressing the code of ${target}, already framed, moved the camera`);
    // A button on the row works the program where the reader is looking: zoomed
    // out again, with the graph wholly on screen, Back one moves nothing.
    await zoomOut();
    await untilStill(page, `after the reader zoomed out from ${target}`);
    const working = await glide(() => page.locator(`.ws-card[data-id="${target}"]`).getByRole("button", { name: "Back one", exact: true }).click(), `pressing ${target}'s Back one`);
    const zoomedOut = working.moves.at(-1);
    assert.ok(wholly(zoomedOut.cards.find(({ id }) => id === target).box, zoomedOut.canvas), `${target}'s graph is wholly on screen zoomed out`);
    assert.equal(working.travel + working.zooming, 0, `pressing Back one on ${target}'s row moved the camera`);
    console.log(`load at 2560 by 1440: the camera and ${first >= 0 ? last.cards.length : 0} cards held still, none overlapping, ${drawn} examples drawn in their reserved rooms; a row press framed ${away} whole in ${framed.distinct} views and, with the reader's camera zoomed out, zoomed in on ${target} from ${out.camera[2].toFixed(3)} to ${end.camera[2].toFixed(3)} in ${zoomed.distinct}; its code and its Back one moved nothing`);
  } finally {
    await context.close();
  }
}
