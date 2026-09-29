// Purpose: verify in Chrome, on a page large enough to show several examples,
//   that the plane holds still while the Examples workspace loads, and that a
//   press on a program's row brings its graph into view.
// Assumes: the caller hands over a launched browser and the workspace page's
//   URL, and CATALOG is the one the page was built with; this opens a context
//   of its own, since the shared check page has its animation frames frozen.
//   The page starts each workspace with DEFAULT_GRAPHER_SETTINGS
//   (src/workspace/workspaces.ts calls `start` with no settings), so a camera
//   move takes that morphMs.
// Guarantees: from the first program's run to the last visible one's, the
//   plane's camera never changes and no card moves once it is on screen; no two
//   cards overlap in any frame; every example drawn takes exactly the room its
//   source reserved. Then, with the page's frames frozen and time given only
//   by `workspaceApp.step`: a press on a program's row moves the camera so
//   that after every turn it shows, to a hundredth of a pixel, the view the
//   move plans for the time given (`zoomPath` at `moveShare`), ending with the
//   program's whole graph centred and filling the canvas with the gap round it,
//   while the plane frames itself and, zooming in, once the reader has zoomed
//   the camera out; a press on the row of a program so framed moves nothing,
//   and neither does its Back one button while the graph is wholly on screen
//   [tested 2026-09-29T13:56:35+10:00: checkWorkspaceLoad in Chrome through
//   ai-tmp/wt-camera-clock/ai-tmp/ai-load-only.mjs, p8 framed whole in 15
//   turns and p7 zoomed in from 0.501 to 1.521 in 15, every turn within 0.01 px
//   of the plan; with the page's camera cutting to its end, easing linearly, or
//   easing a display frame's worth a turn, it fails at the first turn, 2817.5,
//   70.6 and 4.3 px off, between 13:55:22 and 13:56:07].
// Fails when: any of those does not hold, naming the frame and the programs;
//   workspace-load.json retains the sampled cameras and rooms before assertions.
// Owns resources: its context, closed however the check ends; the caller owns
//   the output directory and the retained measurement file.
// Decides: TURNS, the lengths a camera move is stepped through, as uneven as
//   the frames of a loaded machine: 16 ms display frames and gaps of 70 and
//   123 ms, over which the frame-counting check this replaces failed correct
//   moves four times on 2026-09-29, one frame carrying half a move's travel
//   [measured 2026-09-29T13:35:43+10:00: ai-tmp/wt-typography/ai-tmp/
//   ai-carry-evidence/uniform/ai-carry-uniform-page.log, 1032.8 of 2069.4
//   plane units onto p8, a 123 ms gap by bag-drawing's reading of that run;
//   the 70 ms gap is record node recorded-camera-sampling-gap].
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_GRAPHER_SETTINGS } from "../build/src/settings.js";
import { GAP } from "../build/src/workspace/pack.js";
import { moveShare, zoomPath } from "../build/src/workspace/zoom-path.js";

const TURNS = [16, 16, 123, 7, 33, 70, 16, 50];
const MORPH_MS = DEFAULT_GRAPHER_SETTINGS.morphMs;

/**
 * Every animation frame's camera and cards, from the page's own clock, and
 * `__snapshot`, which reads the same at any moment, for once the frames stop.
 */
function recorder(reservations) {
  const reserved = new Map(reservations);
  globalThis.__frames = [];
  globalThis.__snapshot = () => {
    const app = globalThis.workspaceApp;
    if (!app) return null;
    const canvas = document.querySelector(".ws-canvas").getBoundingClientRect();
    return {
      t: performance.now(),
      camera: [app.workspace.pan.x, app.workspace.pan.y, app.workspace.scale],
      cards: app.workspace.programs.map((one) => {
        const node = document.querySelector(`.ws-graph[data-id="${one.id}"]`);
        const box = node.getBoundingClientRect();
        const svg = node.querySelector(":scope > svg");
        // The pending placeholder occupies the room app.ts onScreenNow uses.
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
    };
  };
  const sample = () => {
    const frame = globalThis.__snapshot();
    if (frame !== null) globalThis.__frames.push(frame);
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
const view = ([x, y, scale]) => ({ x, y, scale });
/**
 * How far apart two views look on a canvas, in pixels: how far the plane point
 * under the canvas's middle is drawn from where the other view draws it, or
 * how far the canvas's edge moves between their zooms, whichever is more.
 */
const distance = (a, b, [width, height]) => {
  const middle = (one) => [(width / 2 - one.x) / one.scale, (height / 2 - one.y) / one.scale];
  const [ax, ay] = middle(a), [bx, by] = middle(b);
  return Math.max(Math.hypot(ax - bx, ay - by) * a.scale, (Math.abs(Math.log(b.scale / a.scale)) * Math.max(width, height)) / 2);
};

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

    // From here the page's frames are frozen, as the shared check page freezes
    // them, and time moves only by `workspaceApp.step`, so a camera move is
    // judged by the time it was given and never by how many frames a busy
    // machine drew.
    await page.evaluate(() => new Promise((resolve) => {
      const real = globalThis.requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame = () => 0;
      // Frames asked for before this one run first, and what they ask for next
      // goes to the stub, so once this runs nothing is waiting on a frame.
      real(() => resolve());
    }));
    const snapshot = () => page.evaluate(() => globalThis.__snapshot());

    // A press, then turns of TURNS' lengths until the move's time has passed,
    // and one more turn, which shows where the camera stays.
    const glide = async (press, label) => {
      const before = await snapshot();
      await press();
      const turns = [];
      let elapsed = 0;
      const turn = async (ms) => {
        await page.evaluate((ms) => globalThis.workspaceApp.step(ms), ms);
        elapsed += ms;
        turns.push({ elapsed, frame: await snapshot() });
      };
      for (let index = 0; elapsed < MORPH_MS; index += 1) await turn(TURNS[index % TURNS.length]);
      await turn(TURNS[0]);
      await retain(label, turns);
      return { before, turns, label };
    };
    /** After every turn the camera is where the move plans it at that time: it eases by the clock, whatever the turns. */
    const eased = (move, what) => {
      const from = view(move.before.camera), to = view(move.turns.at(-1).frame.camera);
      const [width, height] = move.before.canvas;
      const plan = zoomPath(from, to, { width, height });
      assert.ok(distance(from, to, move.before.canvas) > 1, `the camera moved ${what}`);
      for (const { elapsed, frame } of move.turns) {
        const off = distance(view(frame.camera), plan(moveShare(elapsed, MORPH_MS)), frame.canvas);
        assert.ok(off <= 0.01, `${elapsed} ms into the move ${what}, the camera is ${off.toFixed(3)} px off the view the move plans for then`);
      }
    };
    /** Nothing a press did moved the camera, at any turn. */
    const held = (move) => move.turns.every(({ frame }) => frame.camera.every((value, axis) => value === move.before.camera[axis]));
    // A program is as large as what it drew, or, before its run arrives, the
    // room its example reserves, which __snapshot already puts in card.box.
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
    framedWhole(framed.turns.at(-1).frame, away);

    // The reader takes the camera by zooming out about the canvas's middle,
    // which the wheel does at once, and presses the row of the largest program
    // now wholly on screen: the camera zooms in until that graph fills the
    // canvas, where a press used to keep the reader's zoom and, the graph being
    // on screen, not move at all.
    const zoomOut = () => page.evaluate(() => {
      const canvas = document.querySelector(".ws-canvas");
      const { left, top, width, height } = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 420, clientX: left + width / 2, clientY: top + height / 2, bubbles: true, cancelable: true }));
    });
    await zoomOut();
    const out = await snapshot();
    const area = (card) => sizeOf(card)[0] * sizeOf(card)[1];
    const target = out.cards
      .filter((card) => card.id !== away && wholly(card.box, out.canvas))
      .sort((a, b) => area(b) - area(a))[0]?.id;
    assert.ok(target !== undefined, `zoomed out from ${away}, some example is wholly on screen`);
    const zoomed = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-peek`).click(), `pressing ${target}'s row`);
    eased(zoomed, `onto ${target}`);
    const end = zoomed.turns.at(-1).frame;
    framedWhole(end, target);
    assert.ok(end.camera[2] > out.camera[2], `pressing ${target}'s row zoomed in, from ${out.camera[2]} to ${end.camera[2]}`);
    // Pressed again, on its code, the program already framed does not move.
    const still = await glide(() => page.locator(`.ws-card[data-id="${target}"] .ws-source`).click({ position: { x: 20, y: 10 } }), `pressing ${target}'s code`);
    assert.ok(held(still), `pressing the code of ${target}, already framed, moved the camera`);
    // A button on the row works the program where the reader is looking: zoomed
    // out again, with the graph wholly on screen, Back one moves nothing.
    await zoomOut();
    const working = await glide(() => page.locator(`.ws-card[data-id="${target}"]`).getByRole("button", { name: "Back one", exact: true }).click(), `pressing ${target}'s Back one`);
    const zoomedOut = working.turns.at(-1).frame;
    assert.ok(wholly(zoomedOut.cards.find(({ id }) => id === target).box, zoomedOut.canvas), `${target}'s graph is wholly on screen zoomed out`);
    assert.ok(held(working), `pressing Back one on ${target}'s row moved the camera`);
    console.log(`load at 2560 by 1440: the camera and ${first >= 0 ? last.cards.length : 0} cards held still, none overlapping, ${drawn} examples drawn in their reserved rooms; stepped through turns of ${[...new Set(TURNS)].join(", ")} ms, a row press moved the camera on its planned path at every turn, framing ${away} whole in ${framed.turns.length} turns and, with the reader's camera zoomed out, zooming in on ${target} from ${out.camera[2].toFixed(3)} to ${end.camera[2].toFixed(3)} in ${zoomed.turns.length}; its code and its Back one moved nothing`);
  } finally {
    await context.close();
  }
}
