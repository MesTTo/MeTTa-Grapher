// One self-contained page that plays a real reduction, over `file://`.
//
// This is the claim the bundler exists to make, made rather than described: a
// single HTML document, no server, no modules, no network, that runs the
// bundled drawing code and reproduces what this package's own modules drew.
//
// What it plays is what the tool actually draws. Three programs are reduced by
// TSMeTTa in Node and laid out -- that step needs an engine, so it cannot
// happen in this page -- and everything after it is left for the page: prepare
// each frame, interpolate between consecutive ones on the run's own pacing, and
// draw the SVG. That is exactly a player's job. Every drawing is checked against
// the one this package's own modules drew, by digest, with three of each run
// compared whole.
//
// Assumes: `npm run build` has written `build/browser/mettagrapher.min.js`, and
//   `npm run record` has written `test/fixtures/player-frames.json` and
//   `player-expected.json` from `test/player-record.ts`.
// Guarantees: the document holds no reference to anything outside itself, so
//   opening the file is the whole of running it; the faces its drawings are set
//   in are carried in it as `data:` URLs, from the same face table.
// Fails when: the bundle or a payload carries a sequence that would end the
//   `<script>` element it is pasted into.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FACES, PLAIN_FACE } from "../build/src/color.js";
import { faceData } from "../build/src/fonts-node.js";
import { fontFaceRules, fontStack } from "../build/src/typefaces.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// Which tree was emitted, the way `copy-fixtures.mjs` takes it, with the flags
// filtered out so `--check` alone still means the default build.
const named = process.argv.slice(2).find((one) => !one.startsWith("--"));
const out = resolve(root, named ?? "build");

/**
 * JSON that cannot end the element it sits in.
 *
 * Every `<` becomes `<`, which is the same string to a JSON reader and
 * cannot begin a tag to an HTML parser. That covers `</script` and `<!--`
 * together.
 */
const embedded = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

const bundle = await readFile(join(out, "browser", "mettagrapher.min.js"), "utf8");
for (const forbidden of ["</script", "<!--"]) {
  if (bundle.includes(forbidden)) {
    console.error(`the bundle carries ${JSON.stringify(forbidden)}, so it cannot be inlined`);
    process.exit(1);
  }
}
const fixture = async (name) =>
  JSON.parse(await readFile(join(root, "test", "fixtures", name), "utf8"));
const cases = await fixture("player-frames.json");
const expected = await fixture("player-expected.json");

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MeTTaGrapher in a browser</title>
<style>
  ${fontFaceRules(FACES, faceData)}
  :root { color-scheme: dark; }
  body {
    margin: 0; padding: 22px 24px 40px; background: #14181f; color: #e6e9ef;
    font: 15px/1.55 ui-sans-serif, system-ui, sans-serif;
  }
  h1 { font-size: 20px; margin: 0 0 4px; font-weight: 600; }
  p.lede { margin: 0 0 16px; color: #97a1b0; max-width: 74ch; }
  #verdict { font-weight: 600; padding: 9px 14px; border-radius: 8px; display: inline-block; }
  .pass { background: #14301f; color: #86efac; }
  .fail { background: #3a1618; color: #fca5a5; }
  .busy { background: #22262e; color: #97a1b0; }
  #controls { margin: 16px 0 12px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  button, select {
    background: #1d232c; color: #e6e9ef; border: 1px solid #333c49;
    border-radius: 7px; padding: 7px 13px; font: inherit; cursor: pointer;
  }
  button[disabled] { opacity: .5; cursor: default; }
  #scrub { width: 320px; accent-color: #7c9cf5; }
  #stage { border: 1px solid #2a313c; border-radius: 10px; background: #0f1319; overflow: hidden; }
  #stage svg { display: block; max-width: 100%; height: auto; }
  #source {
    margin-top: 14px; color: #8e98a6; font: 13px/1.5 ${fontStack(PLAIN_FACE)};
    white-space: pre-wrap; border-left: 2px solid #2a313c; padding-left: 12px;
  }
  #where { color: #97a1b0; font-variant-numeric: tabular-nums; min-width: 12ch; }
</style>
</head>
<body>
<h1>MeTTaGrapher, drawing in a browser</h1>
<p class="lede">One file. No server, no modules, no network. Three programs were
reduced by TSMeTTa and laid out; everything after that is done here,
by the drawing code inlined below — each frame prepared, the frames between two
settled ones interpolated on the run's own pacing, and every drawing produced as
SVG. The page checks all of them against what the package's own modules drew.</p>
<div id="verdict" class="busy">drawing…</div>
<div id="controls">
  <select id="pick"></select>
  <button id="play" type="button" disabled>Play</button>
  <input id="scrub" type="range" min="0" max="0" value="0" disabled>
  <span id="where"></span>
</div>
<div id="stage"></div>
<div id="source"></div>
<script>${bundle}</script>
<script id="cases" type="application/json">${embedded(cases)}</script>
<script id="expected" type="application/json">${embedded(expected)}</script>
<script>
(() => {
  const CASES = JSON.parse(document.getElementById("cases").textContent);
  const EXPECTED = JSON.parse(document.getElementById("expected").textContent);
  const {
    prepareFrame, interpolate, graphFrameSvg, transitionSamples,
    DEFAULT_PROGRESS_CURVE, DEFAULT_SETTLE_CURVE,
    DEFAULT_SUBSTITUTION_MOTION, DEFAULT_ACTIVATION_GLOW,
  } = mettagrapher;

  // FNV-1a over the UTF-8 bytes, with the byte length in front. The same
  // function as \`test/player-record.ts\`, spelled again because a
  // self-contained page carries no imports.
  const encoder = new TextEncoder();
  function digest(text) {
    const bytes = encoder.encode(text);
    let value = 0x811c9dc5;
    for (const byte of bytes) value = Math.imul(value ^ byte, 0x01000193) >>> 0;
    return bytes.length + ":" + value.toString(16).padStart(8, "0");
  }

  // Every drawing of one run: the opening frame held, then each sample
  // transitionSamples paces between two settled frames.
  function drawingsOf(one) {
    const prepared = one.frames.map(prepareFrame);
    const motion = DEFAULT_SUBSTITUTION_MOTION;
    const draw = (frame) =>
      graphFrameSvg(frame, one.width, one.height, undefined, motion, DEFAULT_ACTIVATION_GLOW);
    const out = [draw(interpolate(prepared[0], prepared[0], 1, motion, 1))];
    for (const { index, amount } of transitionSamples(one.paces, one.holdMs)) {
      out.push(draw(interpolate(
        prepared[index - 1], prepared[index],
        DEFAULT_PROGRESS_CURVE.at(amount), motion, DEFAULT_SETTLE_CURVE.at(amount),
      )));
    }
    return out;
  }

  const verdict = document.getElementById("verdict");
  const pick = document.getElementById("pick");
  const play = document.getElementById("play");
  const scrub = document.getElementById("scrub");
  const where = document.getElementById("where");
  const stage = document.getElementById("stage");
  const source = document.getElementById("source");

  for (const name of Object.keys(CASES)) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    pick.append(option);
  }

  const drawn = {};
  let checked = 0;
  const wrong = [];

  // After the first paint, so the page is on screen while the drawings are
  // produced rather than after.
  setTimeout(() => {
    for (const [name, one] of Object.entries(CASES)) {
      const drawings = drawingsOf(one);
      drawn[name] = drawings;
      const want = EXPECTED[name];
      drawings.forEach((svg, at) => {
        checked += 1;
        if (digest(svg) !== want.digests[at]) wrong.push(name + " #" + at);
      });
      for (const [at, svg] of Object.entries(want.anchors)) {
        checked += 1;
        if (drawings[Number(at)] !== svg) wrong.push(name + " whole #" + at);
      }
    }
    verdict.className = wrong.length === 0 ? "pass" : "fail";
    verdict.textContent = wrong.length === 0
      ? checked + " of " + checked + " drawings are what the package drew"
      : wrong.length + " of " + checked + " differ: " + wrong.slice(0, 4).join(", ");
    // Read by the browser check, which cannot see the styling.
    document.title = "MeTTaGrapher: " + (checked - wrong.length) + "/" + checked;
    play.disabled = false;
    scrub.disabled = false;
    show(0);
  }, 0);

  let at = 0;
  let timer = null;

  function current() {
    return { name: pick.value, one: CASES[pick.value], svgs: drawn[pick.value] ?? [] };
  }

  function show(index) {
    const { one, svgs } = current();
    if (svgs.length === 0) return;
    at = Math.max(0, Math.min(index, svgs.length - 1));
    stage.innerHTML = svgs[at];
    scrub.max = String(svgs.length - 1);
    scrub.value = String(at);
    where.textContent = (at + 1) + " / " + svgs.length;
    source.textContent = one.source;
  }

  function step() {
    const { one, svgs } = current();
    if (svgs.length === 0) return;
    const next = at + 1;
    if (next >= svgs.length) {
      stop();
      return;
    }
    show(next);
    // The run's own frame durations, which is what the GIF is written with.
    timer = setTimeout(step, one.durations[next] ?? 40);
  }

  function stop() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    play.textContent = "Play";
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      stop();
      return;
    }
    const { svgs } = current();
    if (at >= svgs.length - 1) show(0);
    play.textContent = "Pause";
    step();
  });
  scrub.addEventListener("input", () => { stop(); show(Number(scrub.value)); });
  pick.addEventListener("change", () => { stop(); show(0); });
})();
</script>
</body>
</html>
`;

const written = join(out, "browser", "mettagrapher.html");
await writeFile(written, page);
console.log(`${written}  ${(page.length / 1024).toFixed(0)} KiB, ${Object.keys(cases).length} runs`);

if (!process.argv.includes("--check")) process.exit(0);

/**
 * The page, opened as a FILE by a real browser.
 *
 * `--dump-dom` runs the document and prints the DOM it ended up with, so what
 * comes back is what a reader would see. The page writes its verdict into the
 * title, which survives the dump; the styling does not.
 *
 * A browser has to be found for this to mean anything, so not finding one is a
 * failure rather than a skip. `METTAGRAPHER_CHROME` names one directly.
 */
const chrome =
  process.env["METTAGRAPHER_CHROME"] ??
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((path) =>
    existsSync(path),
  );
if (chrome === undefined) {
  console.error(
    "--check needs a browser and found none. Set METTAGRAPHER_CHROME to a " +
      "Chrome or Chromium executable.",
  );
  process.exit(1);
}
const dom = execFileSync(
  chrome,
  [
    "--headless",
    "--disable-gpu",
    "--no-sandbox",
    "--virtual-time-budget=60000",
    "--dump-dom",
    `file://${written}`,
  ],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 },
);
const said = /<title>MeTTaGrapher: (\d+)\/(\d+)<\/title>/.exec(dom);
if (said === null) {
  console.error("the page did not run: no verdict in the document it produced");
  process.exit(1);
}
const [, matched, checked] = said;
if (matched !== checked || checked === "0") {
  console.error(`over file://, ${matched} of ${checked} drawings match what the package drew`);
  process.exit(1);
}
console.log(`over file:// in a browser, ${matched} of ${checked} drawings are the package's`);
