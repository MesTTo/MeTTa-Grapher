// Purpose: verify in Chrome that the workspace sets its text in the bundled
//   faces and that nothing the faces touch moves. The page loads every face
//   its drawing names; a source field's coloured pieces, each in its role's
//   face, stand character for character over the field in front of them; the
//   node editor opens on the atom's own text, `|->` for the λ it draws, in the
//   node's face; and a Picture and a GIF of the fold example, asked of the
//   export panel, are rasterized from documents carrying the faces they name,
//   each of which draws the same on its first draw as once settled, draws
//   otherwise without its faces, and is exactly the picture saved.
//   `checkCodeFields`, in a browser that draws
//   scrollbars as a reader's does, holds that the catalog's longest program's
//   source field grows with its code at every side-panel width the grip allows:
//   it never scrolls on its own, its coloured text wraps to the height of the
//   field in front of it, a caret at its end scrolls nothing, and the list
//   scrolls its card's controls into view [tested 2026-09-29T17:26:04+10:00:
//   ai-tmp/wt-code-field/ai-tmp/ai-codefield-only.mjs, 62 widths from 190 to
//   620px under 15px scrollbars; on 87f1064's style.css it fails at 190px with
//   698px of code hidden in the field].
//   `checkSourceFormatting` holds that the source field lays its code out with
//   the author's formatter (formatMetta): Shift+Alt+F formats the field and
//   commits it as the program's source, and leaving an edited field does the
//   same [tested 2026-09-29T21:29:24+10:00: ai-tmp/wt-formatter/ai-tmp/
//   ai-formatting-only.mjs in Chrome; with the shortcut bound to KeyG instead
//   it times out at 15 s].
// Assumes: workspace-page.mjs has loaded the actual browser bundle and served
//   fonts/ beside it, and the catalog shows the fold example, whose closure is
//   written `(|-> ($x) ...)`. `checkCodeFields` is handed a browser launched
//   without Playwright's `--hide-scrollbars` and its own page.
// Owns resources: screenshots under the caller's scratch directory.
import assert from "node:assert/strict";
import { join } from "node:path";
import omggif from "omggif";
import { formatMetta } from "../build/src/workspace/format/formatMetta.js";

/** A download's bytes, as the page saved them. */
async function saved(download) {
  const parts = [];
  for await (const chunk of await download.createReadStream()) parts.push(chunk);
  return Buffer.concat(parts);
}

/**
 * The source field of the catalog's longest program, at every side width the
 * grip allows, in a browser drawing scrollbars that take room. Headless Chrome
 * under Playwright's defaults draws none [source: playwright-core 1.63.0
 * lib/coreBundle.js:43341, `--hide-scrollbars` among the headless arguments],
 * and a field that scrolled on its own passed there while a reader's browser
 * hid up to 174px of its code [measured 2026-09-29T17:21:52+10:00:
 * ai-tmp/ai-scroll-sweep-headed.mjs, 34 of 41 widths, headed Chrome, 87f1064].
 */
export async function checkCodeFields(browser, url, catalog) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 700 } });
  try {
    await page.goto(url);
    await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs.length > 0);
    const bar = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;width:100px;height:40px;overflow:scroll";
      document.body.append(probe);
      const width = probe.offsetWidth - probe.clientWidth;
      probe.remove();
      return width;
    });
    assert.ok(bar > 0, "the browser checking source fields draws scrollbars that take room");
    const longest = catalog.reduce((one, other) => (other.source.length > one.source.length ? other : one));
    const id = await page.evaluate(({ title, source }) => globalThis.workspaceApp.add(title, source), longest);
    await page.locator(`.ws-card[data-id="${id}"] .ws-name`).click();
    const grip = page.getByRole("separator", { name: "Sidebar width", exact: true });
    const least = Number(await grip.getAttribute("aria-valuemin"));
    const most = Number(await grip.getAttribute("aria-valuemax"));
    let widths = 0;
    for (let side = least; side <= most; side += 7) {
      const field = await page.evaluate(({ id, side }) => {
        document.querySelector(".ws").style.setProperty("--side", `${side}px`);
        const card = document.querySelector(`.ws-card[data-id="${id}"]`);
        const source = card.querySelector(".ws-source"), ink = card.querySelector(".ws-ink");
        const style = getComputedStyle(source);
        const borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
        return {
          overflow: source.scrollHeight - source.clientHeight,
          bar: source.offsetWidth - source.clientWidth - borders,
          wraps: Math.abs(source.scrollHeight - ink.scrollHeight),
        };
      }, { id, side });
      assert.ok(field.overflow <= 0, `at a ${side}px list the source field scrolls on its own, ${field.overflow}px of it hidden`);
      assert.ok(field.bar <= 0, `at a ${side}px list the source field draws a ${field.bar}px scrollbar of its own`);
      assert.ok(field.wraps <= 1, `at a ${side}px list the coloured text wraps ${field.wraps}px apart from the field in front of it`);
      widths += 1;
    }
    // At the end of the code a caret scrolls nothing, and the list reaches the card's controls.
    const end = await page.evaluate((id) => {
      const card = document.querySelector(`.ws-card[data-id="${id}"]`);
      const source = card.querySelector(".ws-source");
      source.focus();
      source.setSelectionRange(source.value.length, source.value.length);
      const list = document.querySelector(".ws-list");
      list.scrollTop = list.scrollHeight;
      const bottom = list.getBoundingClientRect().bottom;
      return { scrolled: source.scrollTop, controls: card.querySelector(".ws-transport").getBoundingClientRect().bottom - bottom };
    }, id);
    assert.equal(end.scrolled, 0, "a caret at the end of the code scrolled the source field");
    assert.ok(end.controls <= 0.5, `the list's end leaves the card's controls ${end.controls.toFixed(1)}px below it`);
    console.log(`source fields: ${longest.id}'s ${longest.source.length} characters grow with their field at ${widths} side widths from ${least} to ${most}px under ${bar}px scrollbars, and its controls scroll into view`);
  } finally {
    await page.close();
  }
}

/**
 * The source field formats its code with formatMetta, through the worker:
 * Shift+Alt+F, and leaving an edited field, each lay it out and make it the
 * program's source. The page's frames are frozen here, so waits poll on a timer.
 */
export async function checkSourceFormatting(page) {
  const shown = (id, wanted) => page.waitForFunction(({ id, wanted }) => {
    const one = globalThis.workspaceApp.workspace.programs.find((program) => program.id === id);
    return document.querySelector(`.ws-card[data-id="${id}"] .ws-source`)?.value === wanted && one?.source === wanted;
  }, { id, wanted }, { polling: 100, timeout: 15_000 });
  const messy = "(=   (twice $x)\n\n\n   (+ $x $x))\n!(twice 21)";
  assert.notEqual(formatMetta(messy), messy, "the check's source has something to format");
  const id = await page.evaluate((source) => globalThis.workspaceApp.add("formatting", source), messy);
  const card = page.locator(`.ws-card[data-id="${id}"]`);
  await card.locator(".ws-name").click();
  const field = card.locator(".ws-source");
  await field.focus();
  await page.keyboard.press("Shift+Alt+F");
  await shown(id, formatMetta(messy));
  const typed = "(=   (thrice $x)   (* 3 $x))\n!(thrice 14)";
  await field.fill(typed);
  await field.evaluate((node) => node.blur());
  await shown(id, formatMetta(typed));
  // Take the program away through the real control, as the carry check does.
  await card.locator(".ws-name").click();
  await page.getByRole("button", { name: "Remove program", exact: true }).click();
  console.log("source formatting: Shift+Alt+F and leaving an edited field lay the code out with formatMetta and commit it");
}

export async function checkWorkspaceTypography(page, scratch) {
  // A screenshot of a drawing once it has faded in: toggling the lane runs the
  // program's entrance fade again, and a picture taken in it is a faint one.
  const settledShot = async (graph, name) => {
    await graph.evaluate((node) => Promise.all(node.getAnimations().map((one) => one.finished)));
    await page.screenshot({ path: join(scratch, name) });
  };
  // Every SVG document the page hands an image, which is what an export draws.
  await page.addInitScript(() => {
    const described = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    globalThis.__svgImages = [];
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...described,
      set(value) {
        if (String(value).startsWith("data:image/svg+xml")) globalThis.__svgImages.push(String(value));
        described.set.call(this, value);
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.waitForFunction(() => globalThis.workspaceApp?.workspace.programs.some((one) => one.source.includes("|->")));
  const id = await page.evaluate(() => globalThis.workspaceApp.workspace.programs.find((one) => one.source.includes("|->")).id);
  const card = page.locator(`.ws-card[data-id="${id}"]`);
  await card.click();
  await page.waitForFunction((id) => globalThis.workspaceApp.workspace.programs.find((one) => one.id === id)?.run != null, id);
  await page.evaluate((id) => {
    const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === id);
    one.playing = false;
    one.cursor = 0;
    document.querySelector(".ws-canvas").dispatchEvent(new WheelEvent("wheel", { deltaY: 0, bubbles: true }));
  }, id);
  const graph = page.locator(`.ws-graph[data-id="${id}"]`);
  // The node's own text element: a node drawn in a notation carries a title
  // with the atom's text, so the node as a whole reads "|->λ".
  const lambda = graph.locator(".mg-node > text", { hasText: /^λ$/ }).first();
  await lambda.waitFor();

  // The page has loaded the face of every text its drawing sets.
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    const asked = new Set();
    for (const text of document.querySelectorAll(".ws-graph text")) {
      const family = text.getAttribute("font-family");
      if (family !== null) asked.add(`${text.getAttribute("font-style")} ${text.getAttribute("font-weight")} 12px ${family}`);
    }
    await Promise.all([...asked].map((font) => document.fonts.load(font, "λx")));
    return [...asked].map((font) => [font, document.fonts.check(font, "λx")]);
  });
  assert.ok(loaded.length >= 3, `the fold example sets text in ${loaded.length} faces`);
  for (const [font, ready] of loaded) assert.ok(ready, `the page has not loaded ${font}`);

  // Every coloured piece of the source, in its role's face, stands over the
  // same character of the field in front of it as the field's own face sets it.
  const drift = await card.locator(".ws-code").evaluate((code) => {
    const ink = code.querySelector(".ws-ink");
    const reference = ink.cloneNode(false);
    reference.textContent = code.querySelector(".ws-source").value;
    reference.style.visibility = "hidden";
    code.append(reference);
    const at = (root, offset) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if (offset < node.length) {
          const range = document.createRange();
          range.setStart(node, offset);
          range.setEnd(node, offset + 1);
          return range.getBoundingClientRect();
        }
        offset -= node.length;
      }
      return null;
    };
    const faces = new Set([...ink.querySelectorAll("span")].map((span) => `${span.style.fontFamily} ${span.style.fontWeight} ${span.style.fontStyle}`));
    let worst = 0;
    const text = reference.textContent;
    for (let offset = 0; offset < text.length; offset += 1) {
      if (text[offset] === "\n") continue;
      const drawn = at(ink, offset);
      const field = at(reference, offset);
      worst = Math.max(worst, Math.abs(drawn.left - field.left), Math.abs(drawn.top - field.top));
    }
    reference.remove();
    return { worst, faces: faces.size, characters: text.length };
  });
  assert.ok(drift.faces >= 3, `the source is set in ${drift.faces} faces`);
  assert.ok(drift.worst < 0.5, `a coloured piece stands ${drift.worst}px off the character in front of it`);

  // The node editor opens on the atom's own text, in the node's face.
  await lambda.click();
  const input = page.locator(".ws-node-editor .ws-node-input");
  await input.waitFor();
  const editing = await input.evaluate((node) => ({ value: node.value, family: node.style.fontFamily, weight: node.style.fontWeight }));
  assert.equal(editing.value, "|->", "the editor opens on the atom's own text, not the λ it draws");
  assert.match(editing.family, /Monaspace Radon/);
  assert.equal(editing.weight, "700");
  await page.keyboard.press("Escape");
  await page.locator(".ws-node-editor").waitFor({ state: "detached" });
  await settledShot(graph, "ai-typography-fold-graph.png");
  await card.locator('button[title="Draw it as nested blocks"]').click();
  // The worker lays a run out as blocks the first time its card is drawn so.
  await page.evaluate((id) => globalThis.workspaceApp.blocksLaidOut(id), id);
  await graph.locator(".blk-glyph", { hasText: /^λ$/ }).first().waitFor();
  await settledShot(graph, "ai-typography-fold-blocks.png");
  await card.locator('button[title="Draw it as a graph"]').click();
  await lambda.waitFor();

  const share = card.getByRole("button", { name: "Share", exact: true });
  const panel = page.getByRole("dialog", { name: /^Export/ });
  // Each export at its drawing's own size on the canvas colour, as the panel is
  // asked for it. The panel's preview is drawn inline, so the only images made
  // are the ones the export draws from.
  const exported = async (format, extension) => {
    if (!(await panel.isVisible())) await share.click();
    const choose = (name, option) => panel.getByRole("group", { name, exact: true }).getByRole("radio", { name: option, exact: true }).check();
    await choose("Format", format);
    await choose("Size", "1×");
    await choose("Background", "Canvas");
    if (format === "Picture") {
      if (!(await panel.locator(".ws-export-advanced").evaluate((node) => node.open))) await panel.getByText("Advanced", { exact: true }).click();
      await choose("File", "PNG");
    }
    await page.evaluate(() => { globalThis.__svgImages.length = 0; });
    const downloading = page.waitForEvent("download");
    await panel.getByRole("button", { name: /^Export / }).click();
    const download = await downloading;
    assert.match(download.suggestedFilename(), new RegExp(`\\.${extension}$`));
    return { bytes: await saved(download), documents: await page.evaluate(() => [...globalThis.__svgImages]) };
  };

  // A picture: one document, drawn once, which is the picture saved.
  const picture = await exported("Picture", "png");
  assert.equal(picture.documents.length, 1, "a picture is drawn from one document");
  const verdict = await page.evaluate(async ({ url, png }) => {
    const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
    const asked = [...new Set(svg.match(/font-family="'Monaspace [A-Za-z]+', ui-monospace, monospace" font-weight="\d+" font-style="[a-z]+"/g) ?? [])]
      .map((attribute) => /'([^']+)'.*font-weight="(\d+)" font-style="([a-z]+)"/.exec(attribute).slice(1).join(" "));
    const carried = (svg.match(/@font-face\{font-family:"Monaspace [A-Za-z]+";font-weight:\d+;font-style:[a-z]+;src:url\(data:font\/otf;base64,/g) ?? [])
      .map((rule) => /font-family:"([^"]+)";font-weight:(\d+);font-style:([a-z]+)/.exec(rule).slice(1).join(" "));
    const load = (document) => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("unreadable"));
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(document)}`;
    });
    const pixels = (image, width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.fillStyle = "#1b1d23";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height, 0, 0, width, height);
      return context.getImageData(0, 0, width, height).data;
    };
    const same = (left, right) => left.length === right.length && left.every((value, at) => value === right[at]);
    const kept = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const { width, height } = kept;
    const first = pixels(await load(svg), width, height);
    const later = await load(svg);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const settled = pixels(later, width, height);
    const bare = pixels(await load(svg.replace(/<style>@font-face[^<]*<\/style>/, "")), width, height);
    return {
      asked: asked.sort(), carried: carried.sort(),
      firstIsSettled: same(first, settled),
      differsBare: !same(first, bare),
      isSaved: same(first, pixels(kept, width, height)),
    };
  }, { url: picture.documents[0], png: picture.bytes.toString("base64") });
  assert.ok(verdict.asked.length >= 3, `the picture names ${verdict.asked.length} faces`);
  assert.deepEqual(verdict.carried, verdict.asked, "the picture's document carries exactly the faces it names");
  assert.ok(verdict.firstIsSettled, "the picture's document drew differently on its first draw than once settled");
  assert.ok(verdict.differsBare, "the picture's document draws the same without its faces, so they did not apply");
  assert.ok(verdict.isSaved, "the saved picture is not the drawing of its document");

  // A GIF: every frame, drawn from documents carrying the faces they name.
  const gif = await exported("GIF", "gif");
  const frames = new omggif.GifReader(new Uint8Array(gif.bytes)).numFrames();
  assert.ok(gif.documents.length >= 1 && gif.documents.length < frames, `${frames} frames were drawn from ${gif.documents.length} documents`);
  for (const url of gif.documents) {
    const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
    assert.match(svg, /^<svg [^>]*><style>@font-face\{font-family:"Monaspace /, "a GIF's document carries no faces");
  }
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  console.log(`typography: ${loaded.length} faces loaded, ${drift.characters} source characters within ${drift.worst.toFixed(3)}px across ${drift.faces} faces, the editor on |->, a picture and a ${frames}-frame GIF drawn in the faces from ${gif.documents.length + 1} documents`);
}
