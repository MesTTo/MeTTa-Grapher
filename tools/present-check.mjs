// Purpose: hold a deck `mettagrapher present` writes to what it promises in a
//   real browser over file://: each press plays one step and holds on the next
//   settled state, a slide's end hands on to the next slide and back returns,
//   Home and End reach the deck's ends and nothing passes them, the view keys
//   lay out one lane or both, the black screen and the key list open and close,
//   the address keeps the place across a reload, and nothing throws.
// Assumes: `npm run build` has written the tree it is run from; Chrome is at
//   METTAGRAPHER_CHROME or one of the usual paths, found as
//   tools/workspace-page.mjs finds it.
// Guarantees: exits 0 only when every check held, printing each; writes the
//   deck, a screenshot at each stop and a receipt to the scratch directory
//   named as its argument (default ai-tmp/ai-present-check).
// Owns resources: one Chrome, closed however the check ends.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = resolve(root, process.argv[2] ?? "ai-tmp/ai-present-check");
mkdirSync(scratch, { recursive: true });
const chrome = process.env["METTAGRAPHER_CHROME"] ??
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((path) => existsSync(path));
if (chrome === undefined) throw new Error("the present check needs Chrome; set METTAGRAPHER_CHROME");

const deck = join(scratch, "deck.html");
const programs = ["examples/factorial.metta", "examples/collapse.metta"].map((path) => join(root, path));
execFileSync(process.execPath, [join(root, "build", "src", "cli.js"), "present", ...programs, "--title", "Present check", "--out", deck]);

// Chrome's singleton socket must stay under sun_path's 108 bytes, so it goes
// where the XDG spec keeps a user's sockets, as tools/workspace-page.mjs does.
const sockets = process.env["XDG_RUNTIME_DIR"] ?? tmpdir();
process.env["TMPDIR"] = scratch;
const receipt = [];
const said = (what, detail = {}) => {
  receipt.push({ what, ...detail });
  console.log(`ok ${what}`);
};
const browser = await chromium.launch({ executablePath: chrome, env: { ...process.env, TMPDIR: sockets } });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(`file://${deck}`);
  await page.waitForFunction(() => globalThis.deck !== undefined);
  const where = () => page.evaluate(() => globalThis.deck.where());
  const settle = () => page.waitForFunction(() => !globalThis.deck.where().moving, null, { polling: 20 });
  const drawn = () => page.evaluate(() => [...document.querySelectorAll(".deck-lane")].map((lane) => lane.innerHTML.length + ":" + lane.innerHTML.slice(-400)).join("|"));
  const shot = (name) => page.screenshot({ path: join(scratch, `ai-present-${name}.png`) });

  const opened = await where();
  assert.deepEqual([opened.slide, opened.cursor, opened.step], [0, 0, 1]);
  said("the deck opens on its first slide's opening state", opened);
  await shot("open");

  // Three presses: each moves, then holds exactly one settled step further on.
  for (let press = 1; press <= 3; press++) {
    const before = await where(), picture = await drawn();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction((cursor) => globalThis.deck.where().cursor !== cursor, before.cursor, { polling: 10 });
    const moving = await where();
    await settle();
    const after = await where();
    assert.equal(after.step, before.step + 1, `press ${press} settles one step on`);
    assert.ok(after.cursor > before.cursor);
    assert.notEqual(await drawn(), picture, `press ${press} draws something else`);
    said(`press ${press} plays one step and holds on the next state`, { before: before.step, passing: moving.cursor, after: after.step });
  }
  await shot("three-steps");
  const back = await where();
  await page.keyboard.press("ArrowLeft");
  await settle();
  assert.equal((await where()).step, back.step - 1);
  said("back plays the step before in reverse", { from: back.step, to: back.step - 1 });

  for (const [key, lanes] of [["3", 2], ["1", 1], ["2", 1]]) {
    await page.keyboard.press(key);
    assert.equal(await page.locator(".deck-lane > svg").count(), lanes, `key ${key}`);
    assert.equal(await page.locator(".deck-lane").first().getAttribute("data-lane"), key === "2" ? "blocks" : "graph");
  }
  said("1, 2 and 3 lay out the graph lane, the block lane and both");
  await page.keyboard.press("3");
  await shot("side-by-side");

  await page.keyboard.press("Shift+ArrowRight");
  const end = await where();
  assert.equal(end.step, end.steps);
  await page.keyboard.press("ArrowRight");
  await settle();
  const next = await where();
  assert.deepEqual([next.slide, next.cursor], [1, 0]);
  assert.equal(await page.evaluate(() => location.hash), "#2/1");
  said("a press at a slide's last state opens the next slide", { hash: "#2/1" });
  await shot("next-slide");
  await page.keyboard.press("ArrowLeft");
  await settle();
  assert.deepEqual([(await where()).slide, (await where()).step], [0, end.steps]);
  said("back from a slide's opening shows the previous slide's last state");

  await page.keyboard.press("End");
  const last = await where();
  await page.keyboard.press("ArrowRight");
  await settle();
  assert.deepEqual(await where(), last);
  await page.keyboard.press("Home");
  const first = await where();
  await page.keyboard.press("ArrowLeft");
  await settle();
  assert.deepEqual(await where(), first);
  said("Home and End reach the deck's ends, and no press passes either");

  for (const [key, selector] of [["b", ".deck-black"], ["?", ".deck-help"]]) {
    await page.keyboard.press(key);
    assert.equal(await page.locator(selector).isVisible(), true, `${key} shows ${selector}`);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(selector).isVisible(), false, `Escape hides ${selector}`);
  }
  said("B blacks the screen, ? lists the keys, Escape clears both");

  await page.keyboard.press("ArrowRight");
  await settle();
  await page.keyboard.press("ArrowRight");
  await settle();
  const kept = await where();
  await page.reload();
  await page.waitForFunction(() => globalThis.deck !== undefined);
  assert.deepEqual([(await where()).slide, (await where()).step], [kept.slide, kept.step]);
  said("a reload opens on the place the address keeps", { hash: await page.evaluate(() => location.hash) });

  await page.locator(".deck-stage").click();
  await settle();
  assert.equal((await where()).step, kept.step + 1);
  said("a click plays the next step");

  assert.deepEqual(errors, []);
  said("nothing threw and nothing was logged as an error");
} finally {
  writeFileSync(join(scratch, "ai-present-check.json"), JSON.stringify(receipt, null, 1));
  await browser.close();
}
