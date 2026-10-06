// Purpose: record the README's animations of the workspace's own controls.
//   Each scene drives the built workspace in Chrome as a reader would, a drawn
//   pointer travelling to every control before the real press, drag or typing
//   happens there, and is written to docs/media/ui-<scene>.gif, with its title
//   between the README's ui markers and its record in
//   docs/media/ui-manifest.json.
// Assumes: `npm run workspace` has written build/browser and `npm run build`
//   build/src; Chrome is where METTAGRAPHER_CHROME names it or at a usual path.
// Guarantees: a frame is the page as painted once the workspace's own clock has
//   moved exactly STEP_MS (requestAnimationFrame frozen, workspaceApp.step), so
//   a scene's motion does not depend on how fast the machine records it; a wait
//   for a worker's answer takes no frames. A frame stores only the pixels that
//   changed since the frame before and keeps that frame under them, and a frame
//   that changes nothing lengthens the one before instead.
// Fails when: a control a scene uses is not on the page, or a run a scene waits
//   for does not come, which stops the recording rather than writing a GIF
//   without it.
// Owns resources: one Chrome and one HTTP server, closed however the run ends.
// [source: playwright-core 1.63.0 page.screenshot draws no pointer, so one is
//   drawn into the page; gifenc 1.0.3 src/index.js encodeGraphicControlExt, a
//   dispose override of 1 keeps the frame before under a transparent index]
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Resvg } from "@resvg/resvg-js";
import { chromium } from "playwright-core";
import { gifEncoder } from "../build/src/raster.js";
import { serve } from "./serve.mjs";
import { freezeFrames } from "./workspace-camera.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// The page is laid out at a desktop size and painted at three quarters of it,
// so the GIF is 960 wide, about the width GitHub shows a README image at.
const VIEW = { width: 1280, height: 760 };
const SCALE = 0.75;
// 50 ms is 5 hundredths of a second exactly, the unit a GIF's delay is kept in.
const STEP_MS = 50;

/** Where the drawn pointer is, in CSS pixels, and how long ago it last pressed. */
const pointer = { x: VIEW.width * 0.62, y: VIEW.height * 0.55, pressed: Infinity };

/** The middle of what a locator draws, failing when it draws nothing. */
async function middle(locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`nothing drawn for ${locator}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * One scene's frames, and the moves a scene is written in. Every move takes
 * frames on the workspace's clock; `quietly` runs setup no frame shows.
 */
class Scene {
  constructor(page) {
    this.page = page;
    this.frames = [];
  }

  /** Advance the workspace one step, draw the pointer where it is, and keep the page. */
  async frame() {
    await this.page.evaluate(({ ms, x, y, pressed }) => {
      globalThis.workspaceApp.step(ms);
      const drawn = document.getElementById("readme-pointer");
      drawn.style.transform = `translate(${x}px, ${y}px)`;
      // A press rings out from the tip over a third of a second.
      const ring = document.getElementById("readme-press");
      const age = pressed / 330;
      ring.style.opacity = age < 1 ? String(0.7 * (1 - age)) : "0";
      ring.style.transform = `translate(${x}px, ${y}px) scale(${0.4 + age})`;
    }, { ms: STEP_MS, ...pointer });
    pointer.pressed += STEP_MS;
    this.frames.push(await this.page.screenshot({ type: "png" }));
  }

  /** Frames for `ms` with nothing done. */
  async hold(ms) {
    for (let at = 0; at < ms; at += STEP_MS) await this.frame();
  }

  /** The pointer travels to `to` over `ms`, easing in and out, the mouse with it when `drag` holds a button. */
  async glide(to, ms = 450, drag = false) {
    const from = { x: pointer.x, y: pointer.y };
    const steps = Math.max(1, Math.round(ms / STEP_MS));
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      pointer.x = from.x + (to.x - from.x) * k;
      pointer.y = from.y + (to.y - from.y) * k;
      if (drag) await this.page.mouse.move(pointer.x, pointer.y);
      await this.frame();
    }
  }

  /**
   * Travel to a control and press it, as a mouse does, then let it answer for
   * `after` ms. A control still settling into place, a panel sliding in, is
   * followed to where it ends before the press.
   */
  async press(locator, after = 350) {
    await this.reveal(locator);
    let at = await middle(locator);
    await this.glide(at);
    for (let tries = 0; tries < 10; tries += 1) {
      const now = await middle(locator);
      if (Math.hypot(now.x - at.x, now.y - at.y) < 1) break;
      at = now;
      await this.glide(at, 2 * STEP_MS);
    }
    pointer.pressed = 0;
    await this.page.mouse.click(at.x, at.y);
    await this.hold(after);
  }

  /**
   * Scroll a control into view the way a reader would, the wheel turning over
   * what holds it a little each frame, when it lies below or above the window.
   */
  async reveal(locator) {
    for (let turns = 0; turns < 60; turns += 1) {
      const box = await locator.boundingBox();
      if (box === null) throw new Error(`nothing drawn for ${locator}`);
      const below = box.y + box.height - VIEW.height;
      const above = -box.y;
      if (below <= 0 && above <= 0) return;
      const over = { x: box.x + box.width / 2, y: Math.min(Math.max(box.y, VIEW.height * 0.3), VIEW.height * 0.7) };
      if (turns === 0) await this.glide(over);
      await this.page.mouse.move(over.x, over.y);
      // Turned a little past the edge, so the control does not stop flush against it.
      await this.page.mouse.wheel(0, below > 0 ? Math.min(below + 24, 90) : -Math.min(above + 24, 90));
      await this.frame();
    }
    throw new Error(`${locator} did not scroll into view`);
  }

  /** Travel to a select, press it, and choose the option labelled `label`. */
  async choose(select, label, after = 350) {
    await this.glide(await middle(select));
    pointer.pressed = 0;
    await select.selectOption({ label });
    await this.hold(after);
  }

  /** Type into the focused field a few characters a frame, as a quick typist does. */
  async type(text, perFrame = 2) {
    for (let at = 0; at < text.length; at += perFrame) {
      await this.page.keyboard.type(text.slice(at, at + perFrame));
      await this.frame();
    }
  }

  /** Press at `from`, carry it to `to` over `ms`, and let go. */
  async drag(from, to, ms = 900) {
    await this.glide(from);
    pointer.pressed = 0;
    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    await this.glide({ x: from.x + 4, y: from.y + 4 }, STEP_MS, true);
    await this.glide(to, ms, true);
    await this.page.mouse.up();
    await this.hold(300);
  }

  /** Wait, taking no frames, for what the page says is true, failing after two minutes. */
  async until(predicate, argument) {
    await this.page.waitForFunction(predicate, argument, { polling: 100, timeout: WAIT_MS });
  }
}

// A worker's run of a short program comes back in seconds; one that has not in
// two minutes is not coming.
const WAIT_MS = 120_000;

/** The newest program's run, as the workspace holds it, has come back for the source it now has. */
function settled() {
  const program = globalThis.workspaceApp.workspace.programs.find((one) => one.id === globalThis.workspaceApp.workspace.selected);
  return program !== undefined && program.run != null && !program.stale;
}

/** Make a workspace and add the example `id` to it through the chooser, with no frame showing it. */
async function quietlyAdd(page, id) {
  await page.getByRole("button", { name: "New workspace", exact: true }).click({ force: true });
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(`Demo ${id}`);
  await page.getByRole("button", { name: "Create workspace", exact: true }).click({ force: true });
  await page.getByRole("button", { name: "Examples", exact: true }).click({ force: true });
  await page.locator(`[data-example="${id}"]`).click({ force: true });
  await page.waitForFunction(settled, undefined, { polling: 100, timeout: WAIT_MS });
}

/** A press on the selected program's play button. */
const play = (page) => page.locator(".ws-selected .ws-play");

// Each scene: its file, the README's title for it, and the moves.
const SCENES = [
  {
    name: "workspace",
    title: "Make a workspace and add an example",
    async run(scene) {
      const { page } = scene;
      await scene.hold(500);
      await scene.press(page.getByRole("button", { name: "New workspace", exact: true }));
      await scene.press(page.getByRole("textbox", { name: "Name", exact: true }), 100);
      await scene.type("My workspace");
      await scene.press(page.getByRole("button", { name: "Create workspace", exact: true }), 500);
      await scene.press(page.getByRole("button", { name: "Examples", exact: true }), 500);
      await scene.press(page.getByRole("searchbox", { name: "Search examples" }), 150);
      await scene.type("factorial");
      await scene.hold(300);
      await scene.press(page.locator('[data-example="factorial"]'), 0);
      await scene.until(settled);
      await scene.hold(700);
      await scene.press(play(page), 4500);
    },
  },
  {
    name: "write",
    title: "Write your own program",
    async run(scene) {
      const { page } = scene;
      await scene.choose(page.getByRole("combobox", { name: "Workspace", exact: true }), "Empty workspace", 500);
      await scene.press(page.getByRole("button", { name: "New program", exact: true }), 0);
      await scene.until(settled);
      await scene.hold(300);
      await scene.press(page.locator(".ws-selected .ws-source"), 100);
      await page.keyboard.press("Control+A");
      await scene.type("(= (square $x) (* $x $x))\n!(square (+ 2 3))");
      await scene.hold(300);
      // Leaving the code makes what was typed the program's source and runs it.
      await page.keyboard.press("Tab");
      await scene.until(() => {
        const { programs } = globalThis.workspaceApp.workspace;
        return programs[0]?.source.includes("square") && programs[0].run != null && !programs[0].stale;
      });
      await scene.hold(600);
      await scene.press(play(page), 4000);
    },
  },
  {
    name: "step",
    title: "Step through a run",
    async run(scene) {
      const { page } = scene;
      await quietlyAdd(page, "factorial");
      await scene.hold(400);
      await scene.press(play(page), 2500);
      await scene.press(play(page), 300);
      const back = page.locator(".ws-selected").getByRole("button", { name: "Back one", exact: true });
      const on = page.locator(".ws-selected").getByRole("button", { name: "On one", exact: true });
      await scene.press(back, 900);
      await scene.press(back, 900);
      await scene.press(on, 900);
      const position = page.locator(".ws-selected").getByRole("slider", { name: "Animation position" });
      const box = await position.boundingBox();
      await scene.drag({ x: box.x + box.width * 0.3, y: box.y + box.height / 2 }, { x: box.x + box.width * 0.9, y: box.y + box.height / 2 }, 1500);
      await scene.hold(600);
    },
  },
  {
    name: "move",
    title: "Drag a graph into another space",
    async run(scene) {
      const { page } = scene;
      await quietlyAdd(page, "two-spaces");
      await scene.hold(500);
      const handle = (name) => page.locator(".ws-space-handle").filter({ hasText: name }).first();
      // &self, by its label, down into the open canvas below &store, while both are in view.
      const self = await middle(handle("&self"));
      await scene.drag(self, { x: self.x - 60, y: self.y + 230 }, 1100);
      await scene.hold(600);
      // The last call, the match in &self, carried into the space &store made.
      const target = await middle(handle("&store"));
      await scene.drag(await middle(page.locator(".ws-graph-root").last()), { x: target.x + 60, y: target.y + 70 }, 1200);
      await scene.until(settled);
      await scene.hold(1800);
    },
  },
  {
    name: "key",
    title: "Read the key, or take the walkthrough",
    async run(scene) {
      const { page } = scene;
      await scene.hold(400);
      await scene.press(page.getByRole("button", { name: "Help", exact: true }), 1800);
      const guide = page.locator(".ws-guide");
      await scene.press(guide.getByRole("button", { name: "Walk through the workspace", exact: true }), 1400);
      await scene.press(guide.getByRole("button", { name: "Next", exact: true }), 1400);
      await scene.press(guide.getByRole("button", { name: "Next", exact: true }), 1400);
      await scene.press(page.getByRole("button", { name: "Close help", exact: true }), 500);
    },
  },
  {
    name: "share",
    title: "Export a picture, a GIF or a video",
    async run(scene) {
      const { page } = scene;
      await quietlyAdd(page, "factorial");
      await scene.hold(400);
      await scene.press(page.locator(".ws-selected").getByRole("button", { name: "Share", exact: true }), 900);
      // Each choice is looked for within the panel, so a control of the same name elsewhere is never pressed.
      const choice = (label) => page.locator("#ws-export label").filter({ hasText: new RegExp(`^${label}$`) });
      await scene.press(choice("GIF"), 900);
      await scene.press(choice("Both"), 1400);
      await scene.press(choice("2×"), 1000);
      await scene.press(choice("Video"), 1400);
      await scene.press(page.getByRole("button", { name: "Close export", exact: true }), 500);
    },
  },
];

/** The page's pointer and press ring, drawn above everything and never in the way of a press. */
function drawPointer() {
  const ring = document.createElement("div");
  ring.id = "readme-press";
  Object.assign(ring.style, { position: "fixed", left: "-14px", top: "-14px", width: "28px", height: "28px",
    borderRadius: "50%", border: "3px solid #58a6ff", opacity: "0", pointerEvents: "none", zIndex: "2147483647" });
  const arrow = document.createElement("div");
  arrow.id = "readme-pointer";
  Object.assign(arrow.style, { position: "fixed", left: "0", top: "0", pointerEvents: "none", zIndex: "2147483647" });
  arrow.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M1 1 L1 23 L7 17.5 L11 27 L15 25.2 L11 16 L19 16 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.append(ring, arrow);
}

/** A screenshot's pixels, decoded by resvg from an SVG that holds nothing else. */
function pixelsOf(png, width, height) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<image width="${width}" height="${height}" href="data:image/png;base64,${png.toString("base64")}"/></svg>`;
  const raster = new Resvg(svg).render();
  if (raster.width !== width || raster.height !== height) throw new Error(`a frame decoded at ${raster.width}x${raster.height}, not ${width}x${height}`);
  return raster.pixels;
}

/**
 * The frames as one GIF. The first is whole; each later one draws only the
 * pixels that differ from the frame before, with a palette of its own made from
 * them, over that frame. A frame no different from the one before lengthens it.
 * Time: W*H per frame to compare and index. Space: two frames' pixels.
 */
async function encode(pngs, width, height) {
  const { GIFEncoder, quantize, applyPalette } = await gifEncoder();
  const gif = GIFEncoder();
  let before = null;
  let held = null;
  const write = ({ pixels, under, delay }) => {
    if (under === null) {
      const palette = quantize(pixels, 256);
      gif.writeFrame(applyPalette(pixels, palette), width, height, { palette, delay, dispose: 1 });
      return;
    }
    const count = width * height;
    const changed = new Uint8Array(count);
    let many = 0;
    for (let at = 0; at < count; at += 1) {
      const byte = at * 4;
      if (pixels[byte] !== under[byte] || pixels[byte + 1] !== under[byte + 1] || pixels[byte + 2] !== under[byte + 2]) {
        changed[at] = 1;
        many += 1;
      }
    }
    const sample = new Uint8Array(many * 4);
    for (let at = 0, into = 0; at < count; at += 1) {
      if (changed[at] === 1) { sample.set(pixels.subarray(at * 4, at * 4 + 4), into); into += 4; }
    }
    const palette = quantize(sample, 255);
    const index = applyPalette(pixels, palette);
    const clear = palette.length;
    for (let at = 0; at < count; at += 1) if (changed[at] === 0) index[at] = clear;
    gif.writeFrame(index, width, height, { palette: [...palette, [0, 0, 0]], delay, transparent: true, transparentIndex: clear, dispose: 1 });
  };
  let written = 0;
  for (const png of pngs) {
    const pixels = pixelsOf(png, width, height);
    if (held !== null && Buffer.compare(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength),
      Buffer.from(held.pixels.buffer, held.pixels.byteOffset, held.pixels.byteLength)) === 0) {
      held.delay += STEP_MS;
      continue;
    }
    if (held !== null) { write(held); written += 1; }
    held = { pixels, under: before, delay: STEP_MS };
    before = pixels;
  }
  // The last frame holds a second, so a loop shows where the scene ended before it starts again.
  held.delay += 1000;
  write(held);
  written += 1;
  gif.finish();
  return { bytes: gif.bytes(), frames: written };
}

const chrome = process.env["METTAGRAPHER_CHROME"] ??
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((path) => existsSync(path));
if (chrome === undefined) throw new Error("recording the workspace needs Chrome; set METTAGRAPHER_CHROME");
// `node tools/readme-ui.mjs [scene...]` records the scenes named, or every one.
const only = process.argv.slice(2);
const unknown = only.filter((name) => !SCENES.some((scene) => scene.name === name));
if (unknown.length > 0) throw new Error(`no scene ${unknown.join(", ")} among ${SCENES.map(({ name }) => name).join(", ")}`);
const scenes = only.length === 0 ? SCENES : SCENES.filter(({ name }) => only.includes(name));

const server = await serve({ root: join(root, "build", "browser"), port: 0 });
const origin = `http://127.0.0.1:${server.address().port}`;
const scratch = join(root, "ai-tmp");
await mkdir(scratch, { recursive: true });
// Chrome's singleton socket must stay under sun_path's 108 bytes, so it goes
// where the XDG spec keeps a user's sockets, as tools/workspace-page.mjs does;
// Playwright's profile stays on disk under ai-tmp.
const sockets = process.env["XDG_RUNTIME_DIR"] ?? tmpdir();
process.env["TMPDIR"] = scratch;
const manifestPath = join(root, "docs", "media", "ui-manifest.json");
const records = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, "utf8")).records : [];
const browser = await chromium.launch({ executablePath: chrome, env: { ...process.env, TMPDIR: sockets } });
try {
  for (const { name, title, run } of scenes) {
    const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SCALE });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/workspace.html`);
    await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs.some((one) => one.run != null),
      undefined, { polling: 100, timeout: WAIT_MS });
    await freezeFrames(page);
    await page.evaluate(drawPointer);
    Object.assign(pointer, { x: VIEW.width * 0.62, y: VIEW.height * 0.55, pressed: Infinity });
    const scene = new Scene(page);
    try {
      await run(scene);
    } catch (error) {
      // What the page showed when the scene stopped, to read the failure by.
      if (scene.frames.length > 0) await writeFile(join(scratch, `ai-readme-ui-${name}-last.png`), scene.frames.at(-1));
      await writeFile(join(scratch, `ai-readme-ui-${name}-now.png`), await page.screenshot({ type: "png" }));
      throw error;
    }
    if (errors.length > 0) throw new Error(`${name}: the page failed: ${errors.join("; ")}`);
    const width = Math.round(VIEW.width * SCALE), height = Math.round(VIEW.height * SCALE);
    const { bytes, frames } = await encode(scene.frames, width, height);
    const file = `ui-${name}.gif`;
    await writeFile(join(root, "docs", "media", file), bytes);
    const record = { file, scene: name, title, frames, width, height, bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") };
    records.splice(0, records.length, ...records.filter((one) => one.scene !== name), record);
    console.log(`${file}: ${scene.frames.length} drawings in ${frames} frames, ${Math.round(bytes.length / 1024)} KiB`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
const ordered = SCENES.flatMap(({ name }) => records.filter((one) => one.scene === name));
await writeFile(manifestPath, JSON.stringify({ generator: "npm run docs:ui", records: ordered }, null, 2) + "\n");
const readmePath = join(root, "README.md");
const readme = await readFile(readmePath, "utf8");
const start = "<!-- ui:start -->", end = "<!-- ui:end -->";
if (!readme.includes(start) || !readme.includes(end)) throw new Error("README needs its ui markers");
const section = ordered.map(({ file, title }) => `### ${title}\n\n![${title}](docs/media/${file})`).join("\n\n");
await writeFile(readmePath, readme.slice(0, readme.indexOf(start) + start.length) + "\n\n" + section + "\n\n" + readme.slice(readme.indexOf(end)));
