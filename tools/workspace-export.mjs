// Purpose: verify in Chrome that a card's Share button opens the export panel
//   beside itself and that every export the panel offers is written as the
//   panel said it would be. The panel sits next to the button without covering
//   it, takes focus, and gives it back on Escape; Share pressed again closes
//   it. A PNG is the size asked for and keeps alpha when transparent; an SVG
//   parses, opens at the size asked for and carries its faces; a GIF has the
//   frames, size and length the panel stated, and one transparent colour when
//   transparent; an MP4 and a WebM read back, by Mediabunny's demuxer and by
//   Chrome's own video element, at the size, frame count, rate and codec asked
//   for, the WebM keeping alpha. The video encoder is fetched only once a video
//   is asked about. A cancelled video saves nothing. A running export draws its
//   progress on the Share button while the panel is closed. The choices
//   survive a reload, and stored choices that cannot be read come back as the
//   defaults with a notice.
// Assumes: workspace-page.mjs has loaded the actual browser bundle, with
//   workspace-video.js beside it, in Google Chrome, which decodes H.264.
// Owns resources: the files it exports, under the caller's scratch directory.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import omggif from "omggif";

/** A download's bytes, as the page saved them. */
async function saved(download) {
  const parts = [];
  for await (const chunk of await download.createReadStream()) parts.push(chunk);
  return Buffer.concat(parts);
}

/** "W × H" out of the panel's facts line. */
function sizeIn(facts) {
  const found = /(\d+) × (\d+)/.exec(facts);
  assert.ok(found !== null, `the panel states a size: ${facts}`);
  return { width: Number(found[1]), height: Number(found[2]) };
}

/** A video's frames and seconds out of the panel's facts line. */
function lengthIn(facts) {
  const seconds = /([\d.]+) s/.exec(facts);
  const frames = /(\d+) frames/.exec(facts);
  assert.ok(seconds !== null && frames !== null, `the panel states a length: ${facts}`);
  return { seconds: Number(seconds[1]), frames: Number(frames[1]) };
}

/** What Mediabunny's demuxer reads out of a video file. */
async function demuxed(bytes) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  const stats = await track.computePacketStats();
  return {
    format: (await input.getFormat()).name,
    codec: track.codec,
    width: track.displayWidth,
    height: track.displayHeight,
    packets: stats.packetCount,
    rate: stats.averagePacketRate,
    duration: await input.computeDuration(),
  };
}

export async function checkWorkspaceExport(page, scratch) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  // A page of its own: what the page has fetched is counted from this load, so
  // an earlier check's exports cannot answer for this one.
  await page.reload();
  await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs.some((one) => one.run != null), null, { polling: 100 });
  const program = async (name, source) => {
    const id = await page.evaluate(([name, source]) => globalThis.workspaceApp.add(name, source), [name, source]);
    await page.locator(`.ws-card[data-id="${id}"] .ws-name`).click();
    await page.waitForFunction((id) => {
      const one = globalThis.workspaceApp.workspace.programs.find((each) => each.id === id);
      return one?.run != null || one?.error != null;
    }, id, { polling: 100 });
    return id;
  };
  const id = await program("Export check", "(= (inc $n) (+ $n 1))\n!(inc 2)");
  const card = page.locator(`.ws-card[data-id="${id}"]`);
  const share = card.getByRole("button", { name: "Share", exact: true });
  const panel = page.getByRole("dialog", { name: /^Export/ });
  const group = (name) => panel.getByRole("group", { name, exact: true });
  const choose = async (name, option) => {
    await group(name).getByRole("radio", { name: option, exact: true }).check();
  };
  const facts = () => panel.locator(".ws-export-facts").innerText();
  const advanced = async () => {
    if (!(await panel.locator(".ws-export-advanced").evaluate((node) => node.open))) await panel.getByText("Advanced", { exact: true }).click();
  };
  const exported = async () => {
    // An export that fails says so in a notice; that ends the wait with what it said.
    await page.evaluate(() => document.querySelectorAll(".ws-notice").forEach((notice) => { notice.dataset.seen = "yes"; }));
    const downloading = page.waitForEvent("download", { timeout: 180_000 });
    const refused = page.locator(".ws-notice.ws-error:not([data-seen])").first();
    const failing = refused.waitFor({ timeout: 180_000 }).then(async () => {
      throw new Error(`the export failed: ${await refused.innerText()}`);
    });
    await panel.getByRole("button", { name: /^Export / }).click();
    const download = await Promise.race([downloading, failing]);
    failing.catch(() => undefined);
    const bytes = await saved(download);
    await writeFile(join(scratch, `ai-export-${download.suggestedFilename()}`), bytes);
    return { name: download.suggestedFilename(), bytes };
  };
  const videoFetched = () => page.evaluate(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("workspace-video.js")));

  // Nothing about video is loaded until a panel asks about one.
  assert.equal(await videoFetched(), false, "the page does not fetch the video encoder before the export panel asks about a video");

  // Opened beside the button, not over it, with focus inside; Escape closes it
  // and hands focus back; Share pressed again closes it.
  await share.click();
  await panel.waitFor();
  const placed = await page.evaluate(() => {
    const box = (node) => {
      const { left, top, right, bottom } = node.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const panel = document.querySelector("#ws-export");
    return { share: box(document.querySelector(".ws-export-anchor")), panel: box(panel), focused: panel.contains(document.activeElement),
      width: innerWidth, height: innerHeight };
  });
  const { share: button, panel: sheet } = placed;
  const overlaps = sheet.left < button.right && button.left < sheet.right && sheet.top < button.bottom && button.top < sheet.bottom;
  assert.ok(!overlaps, `the panel covers the button that opened it: ${JSON.stringify(placed)}`);
  const gap = Math.max(sheet.left - button.right, button.left - sheet.right, sheet.top - button.bottom, button.top - sheet.bottom);
  assert.ok(gap >= 0 && gap <= 16, `the panel sits beside its button, ${gap}px away`);
  assert.ok(sheet.left >= 0 && sheet.top >= 0 && sheet.right <= placed.width && sheet.bottom <= placed.height, "the panel is inside the window");
  assert.ok(placed.focused, "focus moves into the panel");
  assert.equal(await share.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.ok(await share.evaluate((node) => node === document.activeElement), "Escape gives focus back to Share");
  assert.equal(await share.getAttribute("aria-expanded"), "false");
  await share.click();
  await panel.waitFor();
  await share.click();
  await panel.waitFor({ state: "hidden" });
  await share.click();
  await panel.waitFor();

  // A picture at twice its size, drawn at that size.
  await choose("Format", "Picture");
  await choose("Background", "Canvas");
  await advanced();
  await choose("File", "PNG");
  await choose("Size", "1×");
  const once = sizeIn(await facts());
  await choose("Size", "2×");
  const twice = sizeIn(await facts());
  assert.ok(Math.abs(twice.width - 2 * once.width) <= 1 && Math.abs(twice.height - 2 * once.height) <= 1, `2× of ${once.width} × ${once.height} is ${twice.width} × ${twice.height}`);
  const png = await exported();
  assert.match(png.name, /\.png$/);
  const opaque = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    return { width: bitmap.width, height: bitmap.height, corner: Array.from(context.getImageData(0, 0, 1, 1).data) };
  }, png.bytes.toString("base64"));
  assert.deepEqual({ width: opaque.width, height: opaque.height }, twice, "the PNG is the size the panel stated");
  assert.equal(opaque.corner[3], 255, "a canvas-backed PNG is opaque");

  // Transparent: the corner keeps no colour, the drawing keeps its own.
  await choose("Background", "Transparent");
  const clear = await exported();
  const alpha = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let solid = 0;
    for (let at = 3; at < data.length; at += 4) if (data[at] === 255) solid += 1;
    return { corner: data[3], solid };
  }, clear.bytes.toString("base64"));
  assert.equal(alpha.corner, 0, "a transparent PNG's corner is transparent");
  assert.ok(alpha.solid > 0, "a transparent PNG still draws the drawing");

  // An SVG: the drawing itself, opening at the size asked for, carrying its faces.
  await choose("File", "SVG");
  const vector = await exported();
  assert.match(vector.name, /\.svg$/);
  const svg = vector.bytes.toString("utf8");
  const opens = sizeIn(await facts());
  const parsed = await page.evaluate((text) => {
    const document = new DOMParser().parseFromString(text, "image/svg+xml");
    const root = document.documentElement;
    return { error: document.querySelector("parsererror")?.textContent ?? null, width: Number(root.getAttribute("width")), height: Number(root.getAttribute("height")) };
  }, svg);
  assert.equal(parsed.error, null, "the SVG parses");
  assert.deepEqual({ width: parsed.width, height: parsed.height }, opens, "the SVG opens at the size the panel stated");
  assert.match(svg, /@font-face\{font-family:"Monaspace [A-Za-z]+";[^}]*src:url\(data:font\/otf;base64,/, "the SVG carries its faces");

  // A GIF: the frames, size and length stated; transparent, one clear colour in every frame.
  await choose("Format", "GIF");
  await choose("Size", "1×");
  await choose("Background", "Canvas");
  const stated = await facts();
  const gif = await exported();
  let reader = new omggif.GifReader(new Uint8Array(gif.bytes));
  assert.deepEqual({ width: reader.width, height: reader.height }, sizeIn(stated), "the GIF is the size the panel stated");
  assert.equal(reader.numFrames(), lengthIn(stated).frames, "the GIF has the frames the panel stated");
  const played = Array.from({ length: reader.numFrames() }, (_, at) => reader.frameInfo(at).delay * 10).reduce((sum, ms) => sum + ms, 0);
  assert.ok(Math.abs(played / 1000 - lengthIn(stated).seconds) <= 0.01 * reader.numFrames() + 0.05, `the GIF plays ${played} ms against ${stated}`);
  await choose("Background", "Transparent");
  const clearGif = await exported();
  reader = new omggif.GifReader(new Uint8Array(clearGif.bytes));
  for (let at = 0; at < reader.numFrames(); at += 1) {
    const info = reader.frameInfo(at);
    assert.notEqual(info.transparent_index, null, `frame ${at} of a transparent GIF has a transparent colour`);
    assert.equal(info.disposal, 2, `frame ${at} of a transparent GIF clears before the next`);
  }
  const first = new Uint8Array(reader.width * reader.height * 4);
  reader.decodeAndBlitFrameRGBA(0, first);
  assert.equal(first[3], 0, "a transparent GIF's corner is transparent");

  // A video at 720p and 30 frames a second: read back by two demuxers at what was asked.
  await choose("Format", "Video");
  await choose("Background", "Canvas");
  await choose("Size", "720p");
  await advanced();
  await choose("Encoding", "MP4 · H.264");
  await choose("Frame rate", "30 fps");
  await choose("Speed", "1×");
  await choose("Hold the end", "None");
  await page.waitForFunction(() => !document.querySelector("#ws-export .ws-export-go").disabled, null, { polling: 100 });
  assert.equal(await videoFetched(), true, "asking about a video fetches the encoder");
  const asked = await facts();
  const mp4 = await exported();
  assert.match(mp4.name, /\.mp4$/);
  const read = await demuxed(mp4.bytes);
  const { frames, seconds } = lengthIn(asked);
  assert.deepEqual({ width: read.width, height: read.height }, sizeIn(asked), "the MP4 is the size the panel stated");
  assert.equal(Math.min(read.width, read.height), 720, "720p is the short side");
  assert.equal(read.codec, "avc");
  assert.equal(read.packets, frames, "the MP4 has the frames the panel stated");
  assert.ok(Math.abs(read.rate - 30) < 0.01, `the MP4 runs at ${read.rate} frames a second`);
  assert.ok(Math.abs(read.duration - frames / 30) < 1e-6 && Math.abs(read.duration - seconds) < 1 / 30 + 0.05, `the MP4 lasts ${read.duration} s`);
  const inChrome = async (bytes, type) => page.evaluate(async ([base64, type]) => {
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type }));
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error(`Chrome cannot play the ${type}`)); });
    video.currentTime = video.duration / 2;
    await new Promise((resolve) => { video.onseeked = resolve; });
    const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0);
    const data = context.getImageData(0, 0, video.videoWidth, video.videoHeight).data;
    const colours = new Set();
    let clear = 0;
    for (let at = 0; at < data.length; at += 4 * 97) {
      colours.add((data[at] << 16) | (data[at + 1] << 8) | data[at + 2]);
      if (data[at + 3] === 0) clear += 1;
    }
    // The element lets go of the file before the file is let go of, or it keeps
    // fetching a URL that no longer answers.
    const played = { width: video.videoWidth, height: video.videoHeight, duration: video.duration, colours: colours.size, corner: data[3], clear };
    const url = video.src;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    return played;
  }, [bytes.toString("base64"), type]);
  const mp4Played = await inChrome(mp4.bytes, "video/mp4");
  assert.deepEqual({ width: mp4Played.width, height: mp4Played.height }, sizeIn(asked), "Chrome plays the MP4 at its size");
  assert.ok(mp4Played.colours > 3, "the MP4's middle frame draws the program");

  // Transparent: the encoding moves to the one container that keeps alpha, and alpha survives Chrome's decoder.
  await choose("Background", "Transparent");
  assert.ok(await group("Encoding").getByRole("radio", { name: "WebM · VP9", exact: true }).isChecked(), "transparency chooses WebM");
  assert.ok(await group("Encoding").getByRole("radio", { name: "MP4 · H.264", exact: true }).isDisabled(), "MP4 cannot be chosen for a transparent video");
  await page.waitForFunction(() => !document.querySelector("#ws-export .ws-export-go").disabled, null, { polling: 100 });
  const webm = await exported();
  assert.match(webm.name, /\.webm$/);
  assert.equal((await demuxed(webm.bytes)).codec, "vp9");
  const webmPlayed = await inChrome(webm.bytes, "video/webm");
  assert.equal(webmPlayed.corner, 0, "Chrome draws a transparent WebM's corner transparent");
  assert.ok(webmPlayed.clear > 0 && webmPlayed.colours > 1, "the WebM keeps both the drawing and the clear around it");

  // Progress on the Share button while the panel is closed, then nothing once it is saved.
  await choose("Background", "Canvas");
  await choose("Encoding", "MP4 · H.264");
  await page.waitForFunction(() => !document.querySelector("#ws-export .ws-export-go").disabled, null, { polling: 100 });
  const downloading = page.waitForEvent("download", { timeout: 180_000 });
  await panel.getByRole("button", { name: /^Export / }).click();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  await page.waitForFunction((id) => {
    const button = document.querySelector(`.ws-share[data-share="${id}"]`);
    return button?.classList.contains("ws-exporting") && Number(button.style.getPropertyValue("--done")) > 0;
  }, id, { polling: 50 });
  await downloading;
  await page.waitForFunction((id) => !document.querySelector(`.ws-share[data-share="${id}"]`)?.classList.contains("ws-exporting"), id, { polling: 50 });

  // Cancelled: nothing saved, and the panel ready for the next.
  const long = await program("Export cancel", "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)");
  const longShare = page.locator(`.ws-card[data-id="${long}"]`).getByRole("button", { name: "Share", exact: true });
  await longShare.click();
  await panel.waitFor();
  await choose("Size", "1080p");
  await choose("Frame rate", "60 fps");
  await page.waitForFunction(() => !document.querySelector("#ws-export .ws-export-go").disabled, null, { polling: 100 });
  let savedAnything = false;
  const listen = () => { savedAnything = true; };
  page.on("download", listen);
  await panel.getByRole("button", { name: /^Export / }).click();
  await page.waitForFunction(() => /Frame (\d+) of/.exec(document.querySelector("#ws-export .ws-export-progress-text")?.textContent ?? "")?.[1] >= 20, null, { polling: 50 });
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator(".ws-notice", { hasText: "export cancelled, nothing saved" }).waitFor();
  await page.waitForTimeout(500);
  page.off("download", listen);
  assert.equal(savedAnything, false, "a cancelled export saves nothing");
  assert.ok(await panel.getByRole("button", { name: /^Export / }).isEnabled(), "the panel is ready again after a cancel");

  // Kept: choices survive a reload; choices that cannot be read are the defaults again, with a notice.
  await choose("Format", "Picture");
  await choose("Size", "3×");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs.some((one) => one.run != null), null, { polling: 100 });
  const again = await page.evaluate(() => globalThis.workspaceApp.workspace.programs.find((one) => one.run != null).id);
  await page.locator(`.ws-card[data-id="${again}"] .ws-name`).click();
  await page.locator(`.ws-card[data-id="${again}"]`).getByRole("button", { name: "Share", exact: true }).click();
  await panel.waitFor();
  assert.ok(await group("Format").getByRole("radio", { name: "Picture", exact: true }).isChecked(), "the format is kept");
  assert.ok(await group("Size").getByRole("radio", { name: "3×", exact: true }).isChecked(), "the size is kept");
  assert.equal(await videoFetched(), false, "a page kept on pictures does not fetch the video encoder");
  await page.evaluate(() => localStorage.setItem("mettagrapher.export", JSON.stringify({ kind: "sculpture" })));
  await page.reload();
  await page.locator(".ws-notice.ws-error", { hasText: "could not be read" }).waitFor();
  await page.evaluate(() => localStorage.removeItem("mettagrapher.export"));
  console.log(`export: panel beside Share at ${gap}px; PNG ${twice.width} × ${twice.height} opaque and clear, SVG, GIF of ${lengthIn(stated).frames} frames opaque and clear, MP4 ${read.width} × ${read.height} ${read.packets} frames at 30 fps, WebM with alpha, progress on Share, cancel, and kept choices`);
}
