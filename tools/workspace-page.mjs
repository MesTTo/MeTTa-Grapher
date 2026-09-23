// Purpose: build the workspace page and optionally verify it in Chrome.
// Owns resources: --check closes its browser and HTTP server on every outcome.
//
// Not one self-contained file, and deliberately: the engine is here, and it
// reads its whole Prolog tree from `_runtime/` beside this page. The player
// next door is the single-file artifact; this is the application, and it is
// served.
//
// Assumes: `tools/bundle-workspace.mjs` has written `workspace.js` and copied
//   `_runtime/` beside where this writes.
// Guarantees: the page has no reference to anything outside its own directory.
//   With `--check`, that a real browser boots the engine in it and draws every
//   program the plane opens with.
//   [tested: node tools/workspace-page.mjs --check; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
// Fails when: the bundle is not there, which says so rather than writing a page
//   that would fail with a blank screen; or `--check` finds a browser that
//   drew fewer programs than the page holds.

import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkspaceInteractions } from "./workspace-interactions.mjs";
import { checkWorkspaceTransitions } from "./workspace-transitions.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const named = process.argv.slice(2).find((one) => !one.startsWith("--"));
const out = resolve(root, named ?? "build");
const script = process.argv.includes("--dev") ? "workspace-dev.js" : "workspace.js";
/**
 * What this build is, in the script's URL.
 *
 * A browser holds on to the bundle: without this, a rebuild is served from the
 * cache and the page runs the code from before it.
 */
const stamp = Date.now().toString(36);

try {
  await access(join(out, "browser", script));
} catch {
  console.error(`${join(out, "browser", script)} is not there; run the workspace bundler first`);
  process.exit(1);
}

const STYLE = `
/*
 * The palette is the drawings' own.
 *
 * Every node, edge and region in this tool is already drawn in GitHub's dark
 * palette -- #79c0ff for a number, #7ee787 for a form, #f85149 for an answer --
 * so the chrome takes its surfaces, rules and text from the same set rather
 * than introducing a second one for the panel to be in.
 */
:root {
  color-scheme: dark;
  --canvas: #0d1117;
  --inset: #010409;
  --raised: #161b22;
  --line: #21262d;
  --edge: #30363d;
  --lift: #1f2632;
  --ink: #e6edf3;
  --muted: #8b949e;
  --faint: #6e7681;
  --accent: #2f81f7;
  --bad: #f85149;
  --plane: #1b1d23;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
}
* { box-sizing: border-box; }
/*
 * The height has to be said at every step down to the shell. A percentage
 * resolves against a parent that HAS a height, and a div with none gives its
 * child none, which leaves the whole application as tall as its text.
 */
html, body, #root { height: 100%; margin: 0; }
body {
  background: var(--plane); color: var(--ink); overflow: hidden;
  font: 13px/1.5 var(--mono);
}
#root { display: flex; flex-direction: column; }
.ws-topbar { flex: none; display: flex; align-items: center; justify-content: center;
  height: 44px; background: var(--raised); border-bottom: 1px solid var(--edge); }
.ws-brand { margin: 0; font: 500 22px/1.2 system-ui, sans-serif; letter-spacing: -.6px; }
.ws-github { margin-left: 12px; }
.ws { display: grid; grid-template-columns: var(--side, 300px) 1fr; flex: 1; min-height: 0; }
/*
 * Collapsed to a zero track, NOT taken out of the flow: display:none on the
 * list removes it as a grid item, and the canvas then takes the zero column
 * and disappears instead.
 */
.ws.ws-shelved { grid-template-columns: 0 1fr; }
.ws.ws-shelved .ws-side { border-right-width: 0; }

/* --------------------------------------------------------------- the marks */
/*
 * One rule for every control in the chrome. They differ by what they are next
 * to, not by having a style each.
 */
.ws-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; padding: 0; flex: none;
  background: none; border: 0; border-radius: 4px;
  color: var(--muted); cursor: pointer;
}
.ws-icon:hover { background: var(--line); color: var(--ink); }
.ws-icon:focus-visible { outline: 1px solid var(--accent); outline-offset: -1px; }
.ws-icon.ws-on { color: var(--accent); }
.ws-open { display: none; }

/* ------------------------------------------------------------------ the list */
.ws-side {
  background: var(--canvas); border-right: 1px solid var(--line);
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  position: relative;
}
/*
 * The edge of the list, dragged to resize it. Wider to hit than it is to see,
 * which is what a panel divider is everywhere: it sits over the border it
 * moves and shows itself only under the cursor.
 */
.ws-grip {
  position: absolute; top: 0; right: -3px; width: 7px; height: 100%;
  cursor: col-resize; z-index: 3; touch-action: none;
}
.ws-grip:hover, .ws-grip:active { background: var(--accent); opacity: .5; }
.ws.ws-shelved .ws-grip { display: none; }
.ws-head {
  display: flex; align-items: center; gap: 2px; height: 38px; flex: none;
  padding: 0 6px; border-bottom: 1px solid var(--line);
}
.ws-shelve { margin-left: auto; }
.ws-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1; min-height: 0; }
/*
 * A program is a ROW: the mark saying which one it is and whether it shows,
 * then what it is called and what it says. No plate, no corner, no shadow --
 * a list of twenty programs should read as twenty names.
 */
.ws-card { display: grid; grid-template-columns: 34px 1fr; border-bottom: 1px solid var(--line); }
.ws-card.ws-selected { background: var(--raised); }
/* A row being dragged into another place, lifted off the ones it passes. */
.ws-card.ws-lifted {
  position: relative; z-index: 2; background: var(--raised);
  box-shadow: 0 8px 20px rgba(0, 0, 0, .45); cursor: grabbing;
}
.ws-list { touch-action: pan-y; }
.ws-card.ws-failed { animation: ws-flash 1.1s ease-out 3; }
@keyframes ws-flash { 0%, 100% { background: none; } 40% { background: #3a1618; } }
.ws-card.ws-selected.ws-failed { animation-name: ws-flash-open; }
@keyframes ws-flash-open { 0%, 100% { background: var(--raised); } 40% { background: #3a1618; } }

/*
 * The gutter is the visibility control, which is where a graphing calculator
 * puts it: the mark beside a thing is what turns that thing on.
 */
.ws-gutter {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 9px 0 0; background: none; border: 0; border-right: 1px solid var(--line);
  border-radius: 0; color: var(--faint); cursor: pointer;
}
.ws-gutter:hover { background: var(--lift); color: var(--muted); }
.ws-index { font-size: 10px; line-height: 1; font-variant-numeric: tabular-nums; }
.ws-selected .ws-gutter { box-shadow: inset 2px 0 0 var(--accent); color: var(--accent); }
.ws-failed .ws-gutter { box-shadow: inset 2px 0 0 var(--bad); color: var(--bad); }
.ws-hidden-program .ws-body { opacity: .45; }

.ws-body { min-width: 0; padding: 7px 8px 9px 9px; display: grid; gap: 6px; }
.ws-line { display: flex; align-items: center; gap: 4px; min-width: 0; }
/* A name reads as a name until it is being changed, then it reads as a field. */
.ws-name {
  flex: 1; min-width: 0; background: none; border: 0; padding: 2px 0;
  color: var(--ink); font: 13px/1.35 var(--mono);
}
.ws-name:focus { outline: 0; box-shadow: inset 0 -1px 0 var(--accent); }
input.ws-name { text-overflow: ellipsis; }
textarea.ws-name { resize: none; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
.ws-peek {
  font-size: 12px; color: var(--muted);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
/*
 * A coloured code field: the colour is a PRE behind, and the field itself
 * is transparent with a visible caret. The two carry IDENTICAL metrics -- font,
 * size, line height, padding, border, wrapping -- or the text behind drifts
 * out of the text in front a character at a time.
 */
.ws-code { position: relative; display: grid; }
.ws-ink, .ws-source {
  grid-area: 1 / 1; width: 100%; min-height: 66px;
  margin: 0; padding: 6px 8px; border: 1px solid var(--line); border-radius: 4px;
  font: 12.5px/1.55 var(--mono);
  white-space: pre-wrap; overflow-wrap: break-word; word-break: normal;
  overflow: auto;
}
.ws-ink {
  background: var(--inset); color: #cbd3de; pointer-events: none;
  border-color: transparent;
}
.ws-source {
  background: none; color: transparent; caret-color: var(--ink);
  resize: vertical;
}
.ws-source::selection { background: #2f4a72; color: transparent; }
.ws-source:focus { outline: 0; border-color: var(--accent); }

.ws-transport { display: grid; gap: 5px; }
.ws-buttons, .ws-scrubline { display: flex; align-items: center; gap: 4px; min-width: 0; }
.ws-play { color: var(--ink); }
.ws-speed, .ws-scrub { flex: 1 1 40px; min-width: 0; height: 14px; accent-color: var(--accent); }
.ws-reading, .ws-where {
  color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums;
  white-space: nowrap; flex: none;
}
/* Two words, one of which is true. A segmented control, not two buttons. */
.ws-grains {
  display: flex; flex: none; border: 1px solid var(--edge);
  border-radius: 4px; overflow: hidden;
}
.ws-grain {
  background: none; border: 0; border-radius: 0; color: var(--muted);
  padding: 3px 8px; font: 11px var(--mono); cursor: pointer;
}
.ws-grain + .ws-grain { border-left: 1px solid var(--edge); }
.ws-grain:hover { color: var(--ink); }
.ws-grain.ws-on { background: var(--line); color: var(--ink); }

.ws-share { margin-left: auto; padding: 4px 10px; border: 1px solid var(--accent);
  border-radius: 5px; color: var(--ink); background: #16345a; font: inherit; cursor: pointer; }
.ws-share:hover { background: #204b81; }
.ws-share:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ws-menu { display: none; }
.ws-menu.ws-open-menu {
  display: grid; gap: 1px; background: var(--edge);
  border: 1px solid var(--edge); border-radius: 5px; overflow: hidden;
}
.ws-menu-item {
  display: flex; align-items: center; gap: 7px; text-align: left;
  padding: 6px 9px; background: var(--raised); border: 0; border-radius: 0;
  color: var(--ink); font: 12px var(--mono); cursor: pointer;
}
.ws-menu-item:hover { background: var(--lift); }

/* ----------------------------------------------------------------- the plane */
.ws-canvas {
  position: relative; overflow: hidden; touch-action: none;
  cursor: grab; background: var(--plane);
}
.ws-canvas:active { cursor: grabbing; }
.ws-grid { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.ws-world { position: absolute; inset: 0; transform-origin: 0 0; }
/*
 * A program is a DRAWING on the plane, not a window on it: no frame, no plate,
 * nothing between the grid and the graph. Its own region boxes are the only
 * outline it has, which is the program saying where its spaces are.
 */
.ws-graph { position: absolute; left: 0; top: 0; transform-origin: 50% 50%; }
/*
 * A compositing layer only while it is moving. Asking for one per program
 * keeps every drawing on the GPU whether or not it is going anywhere, and a
 * plane of large drawings then costs a layer each for nothing.
 */
.ws-graph.ws-moving { will-change: transform; }
/*
 * Nothing is clipped to the frame it was laid out in. A node pulled out of the
 * drawing has left that box, and an outermost SVG hides what leaves it unless
 * it is told otherwise.
 */
.ws-graph > svg { display: block; overflow: visible; }
/*
 * Only what is PAINTED is grabbable. A drawing has no plate, so the air inside
 * its box belongs to the plane: dragging there pans the canvas, the way
 * dragging between two curves does.
 */
.ws-graph, .ws-graph svg { pointer-events: none; }
.ws-graph svg * { pointer-events: auto; }
.ws-graph.ws-hidden { display: none; }
/*
 * Following one program is said by the others STEPPING BACK, not by lighting
 * the followed one up. A glow around the thing being watched is a decoration;
 * everything else receding is the same statement made by the picture.
 */
.ws-graph { transition: opacity .28s ease; }
.ws-graph.ws-aside { opacity: .28; }
/*
 * A program that is playing is not something to aim at: the drawing is moving
 * under the cursor. Its neighbours stay live, which is the point of a plane
 * with more than one program on it.
 */
.ws-graph.ws-live, .ws-graph.ws-live svg * { pointer-events: none; }
.ws-graph.ws-editable { cursor: crosshair; }
.ws-graph .ws-space-handle, .ws-graph .ws-graph-handle,
.ws-graph.ws-live .ws-space-handle *, .ws-graph.ws-live .ws-graph-handle * { pointer-events: auto; cursor: grab; touch-action: none; }
.ws-space-handle:hover rect, .ws-space-handle:focus rect,
.ws-graph-handle:hover rect, .ws-graph-handle:focus rect { fill: #384454; stroke: #92b1d6; }
.ws-space-handle:active, .ws-graph-handle:active { cursor: grabbing; }
.ws-fragment { position: absolute; width: 360px; height: 200px; opacity: .65; }
.ws-fragment-handle { position: absolute; top: 0; left: 0; color: var(--ink); background: var(--raised);
  border: 1px solid var(--edge); border-radius: 5px; padding: 5px 8px; cursor: grab; touch-action: none; }
.ws-fragment svg { overflow: visible; }
.ws-fragment-label { position: absolute; bottom: 0; left: 0; right: 0; text-align: center; color: #adb7c8; font-size: 12px; pointer-events: none; }
.ws-placeholder { padding: 26px 22px; color: var(--muted); font-size: 12.5px; }

/*
 * Where a graphing calculator keeps them: joined columns of square buttons at
 * the top right, the view's own controls above and the zoom below.
 */
.ws-tools { position: absolute; top: 12px; right: 12px; display: grid; gap: 8px; justify-items: end; }
.ws-stack {
  display: grid; background: var(--raised);
  border: 1px solid var(--edge); border-radius: 6px; overflow: hidden;
}
.ws-stack .ws-icon { width: 30px; height: 30px; border-radius: 0; }
.ws-stack .ws-icon + .ws-icon { border-top: 1px solid var(--edge); }
.ws-stack .ws-icon:hover { background: var(--lift); }
.ws-unshelve {
  display: none; position: absolute; top: 12px; left: 12px;
  width: 30px; height: 30px; background: var(--raised); border: 1px solid var(--edge);
}
.ws-shelved .ws-unshelve { display: inline-flex; }

/*
 * The editor IS the node: the outline is the node's own polygon, drawn at the
 * node's own size, with the caret inside it. Nothing is boxed round it, because
 * a box round a node is a second thing on screen.
 */
.ws-node-editor { position: absolute; transform: translate(-50%, -50%); z-index: 5; }
.ws-node-shape { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.ws-node-input {
  position: absolute; inset: 0; width: 100%; height: 100%;
  background: none; border: 0; padding: 0; outline: none;
  font-family: var(--mono); text-align: center; caret-color: currentColor;
}
.ws-boot-failed { padding: 40px; color: var(--bad); font-size: 13px; }
.ws-diagnostics { font-size: 11px; color: var(--muted); margin: 6px 0; }
.ws-diagnostics summary { cursor: pointer; }
.ws-diagnostics p { white-space: pre-wrap; overflow-wrap: anywhere; }

.ws-notices { position: absolute; left: 12px; bottom: 12px; display: grid; gap: 6px; max-width: 46ch; }
.ws-notice {
  padding: 8px 12px; border-radius: 5px; font-size: 12px;
  background: var(--raised); border: 1px solid var(--edge); color: var(--ink);
  transition: opacity .35s ease, transform .35s ease;
}
.ws-notice.ws-error { background: #2d1618; border-color: #6b2b2f; color: #ffb3ae; }
.ws-notice.ws-leaving { opacity: 0; transform: translateY(6px); }
`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MeTTaGrapher</title>
<style>${STYLE}</style>
</head>
<body>
<div id="root"></div>
<script src="${script}?v=${stamp}"></script>
</body>
</html>
`;

await mkdir(join(out, "browser"), { recursive: true });
const written = join(out, "browser", process.argv.includes("--dev") ? "workspace-dev.html" : "workspace.html");
await writeFile(written, page);
console.log(`${written}  ${(page.length / 1024).toFixed(0)} KiB`);

const measuring = process.argv.includes("--measure");
if (!process.argv.includes("--check") && !measuring) process.exit(0);

/**
 * Drive the page to its rendered state using the same browser tool as TSMeTTa.
 * [source: https://github.com/MesTTo/TSMeTTa/blob/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/tools/browser.test.mjs]
 * Virtual-time dump-dom stalled after the TSMeTTa migration while the same
 * page rendered all programs under Playwright [tested: workspace browser gate;
 * commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]. Waiting on DOM state also reports application failures.
 */
const chrome = process.env["PETTAGRAPHER_CHROME"] ??
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    .find((path) => existsSync(path));
if (chrome === undefined) throw new Error("--check needs Chrome; set PETTAGRAPHER_CHROME");

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".json": "application/json",
  ".wasm": "application/wasm", ".data": "application/octet-stream",
  ".pl": "text/plain", ".metta": "text/plain",
};
const served = join(out, "browser");
let manifests = 0;
const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  if (path === "/favicon.ico") { response.writeHead(204).end(); return; }
  const file = resolve(served, `.${path}`);
  if (!file.startsWith(served + "/")) { response.writeHead(403).end(); return; }
  if (path.endsWith("/runtime.json")) manifests += 1;
  readFile(file).then(
    (bytes) => {
      response.writeHead(200, {
        "content-type": TYPES[file.slice(file.lastIndexOf("."))] ?? "application/octet-stream",
        "cache-control": "no-store",
      }).end(bytes);
    },
    () => response.writeHead(404).end(),
  );
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const origin = `http://127.0.0.1:${server.address().port}`;
const scratch = join(root, "ai-tmp");
await mkdir(scratch, { recursive: true });
process.env["TMPDIR"] = scratch;
let browser;
try {
  browser = await chromium.launch({ executablePath: chrome });
  const page = await browser.newPage();
  const profiler = measuring ? await page.context().newCDPSession(page) : null;
  if (profiler !== null) {
    await profiler.send("Profiler.enable");
    await profiler.send("Profiler.start");
  }
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // TSMeTTa links each runtime through this constructor. Count instances,
  // since cached assets make request counts unable to detect duplicate boots.
  // [source: tsmetta@0.0.1-alpha.1 src/platform-browser.ts instantiateWasm]
  await page.addInitScript(() => {
    globalThis.__pettagrapherBoots = 0;
    globalThis.__startupErrors = [];
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches(".ws-notice.ws-error")) globalThis.__startupErrors.push(node.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
    WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
      construct(target, args) {
        globalThis.__pettagrapherBoots += 1;
        return Reflect.construct(target, args);
      },
    });
  });
  await page.goto(`${origin}/${written.slice(written.lastIndexOf("/") + 1)}`);
  await page.waitForFunction(() => {
    const cards = document.querySelectorAll(".ws-card").length;
    return document.querySelector(".ws-failed, .ws-boot-failed") !== null ||
      (cards > 0 && document.querySelectorAll(".ws-graph > svg").length === cards);
  });
  const result = await page.evaluate(() => ({
    cards: document.querySelectorAll(".ws-card").length,
    drawn: document.querySelectorAll(".ws-graph > svg").length,
    failures: [...document.querySelectorAll(".ws-failed, .ws-boot-failed")]
      .map((element) => element.textContent),
    boots: globalThis.__pettagrapherBoots,
    notices: globalThis.__startupErrors,
    diagnostics: [...document.querySelectorAll(".ws-diagnostics")].map((node) => node.textContent),
  }));
  assert.deepEqual(errors, [], "browser application errors");
  assert.deepEqual(result.failures, [], "program refusals");
  assert.deepEqual(result.notices, [], "successful startup has no application error notices");
  assert.ok(result.diagnostics.some((message) => message.includes("(pick 5)")), "the deliberately refusing example retains its diagnostic inline");
  assert.ok(result.cards > 0);
  assert.equal(result.drawn, result.cards, "every opening program must draw");
  assert.equal(result.boots, 1, "one engine instance for the workspace");
  assert.equal(manifests, 1, "the runtime manifest is fetched once");
  console.log(`in a browser over HTTP, one engine drew ${result.drawn} of ${result.cards} programs`);
  if (measuring) {
    const { measureWorkspace } = await import("./workspace-performance.mjs");
    await measureWorkspace(page, profiler, scratch);
  } else {
    await checkWorkspaceInteractions(page);
    await checkWorkspaceTransitions(page);
  }
  assert.deepEqual(errors, [], "browser interaction errors");
} finally {
  try { await browser?.close(); }
  finally { await new Promise((done, fail) => server.close((error) => error ? fail(error) : done())); }
}
