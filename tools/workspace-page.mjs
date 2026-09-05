// The workspace, as a page.
//
// Not one self-contained file, and deliberately: this bundle carries the engine
// and its whole Prolog tree, and a document that has to hold ten megabytes
// inline is a document nothing can open twice. The player next door is the
// single-file artifact; this is the application, and it is served.
//
// Assumes: `tools/bundle-workspace.mjs` has written `workspace.js` beside where
//   this writes.
// Guarantees: the page has no reference to anything outside its own directory.
// Fails when: the bundle is not there, which says so rather than writing a page
//   that would fail with a blank screen.

import { access, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const named = process.argv.slice(2).find((one) => !one.startsWith("--"));
const out = resolve(root, named ?? "build");
const script = process.argv.includes("--dev") ? "workspace-dev.js" : "workspace.js";
/**
 * What this build is, in the script's URL.
 *
 * The bundle is fourteen megabytes and a browser holds on to it: without this,
 * a rebuild is served from the cache and the page runs the code from before it.
 */
const stamp = Date.now().toString(36);

try {
  await access(join(out, "browser", script));
} catch {
  console.error(`${join(out, "browser", script)} is not there; run the workspace bundler first`);
  process.exit(1);
}

const STYLE = `
:root {
  color-scheme: dark;
  --ink: #e6e9ef;
  --dim: #97a1b0;
  --edge: #2a313c;
  --panel: #1a1f27;
  --sunk: #14181f;
  --live: #7c9cf5;
  --bad: #fca5a5;
}
* { box-sizing: border-box; }
html, body { height: 100%; margin: 0; }
body {
  background: var(--sunk); color: var(--ink); overflow: hidden;
  font: 14px/1.5 ui-sans-serif, system-ui, sans-serif;
}
.ws { display: grid; grid-template-columns: 340px 1fr; height: 100%; }

/* ------------------------------------------------------------------ sidebar */
.ws-side {
  background: var(--panel); border-right: 1px solid var(--edge);
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
}
.ws-head { padding: 14px 14px 10px; border-bottom: 1px solid var(--edge); }
.ws-head h1 { font-size: 15px; margin: 0 0 10px; font-weight: 600; letter-spacing: .01em; }
.ws-head-actions { display: flex; gap: 8px; }
button, .ws-open-label {
  background: #232a34; color: var(--ink); border: 1px solid #333c49;
  border-radius: 7px; padding: 6px 11px; font: inherit; cursor: pointer;
}
button:hover, .ws-open-label:hover { background: #2b3440; }
button.ws-on { background: #2d3a57; border-color: var(--live); color: #cfe0ff; }
.ws-open { display: none; }
.ws-list { list-style: none; margin: 0; padding: 8px; overflow-y: auto; flex: 1; min-height: 0; }
.ws-card {
  border: 1px solid var(--edge); border-radius: 10px; padding: 10px;
  margin-bottom: 8px; background: #1d232c;
}
.ws-card.ws-selected { border-color: var(--live); box-shadow: 0 0 0 1px #2d3a57 inset; }
.ws-card.ws-failed { border-color: #6b2b2f; animation: ws-flash 1.1s ease-out 3; }
@keyframes ws-flash {
  0%, 100% { background: #1d232c; }
  40% { background: #3a1618; }
}
.ws-card-head { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
.ws-icon { padding: 4px 8px; line-height: 1; }
.ws-name {
  flex: 1; min-width: 0; background: #161b22; color: var(--ink);
  border: 1px solid #2c343f; border-radius: 6px; padding: 5px 8px; font: inherit;
}
.ws-source {
  width: 100%; min-height: 74px; resize: vertical; background: #12161c;
  color: #cbd3de; border: 1px solid #2c343f; border-radius: 6px; padding: 7px 9px;
  font: 12.5px/1.5 ui-monospace, monospace;
}
.ws-transport { margin-top: 8px; display: grid; gap: 6px; }
.ws-buttons, .ws-scrubline { display: flex; gap: 6px; align-items: center; }
.ws-play { min-width: 62px; }
.ws-step { padding: 5px 9px; }
.ws-speed { flex: 1 1 40px; min-width: 0; accent-color: var(--live); }
.ws-reading, .ws-where {
  color: var(--dim); font-variant-numeric: tabular-nums; font-size: 12px;
  white-space: nowrap; flex: none;
}
.ws-buttons, .ws-scrubline { min-width: 0; }
.ws-grains { display: flex; }
.ws-grain { padding: 4px 8px; font-size: 12px; border-radius: 0; }
.ws-grain:first-child { border-radius: 6px 0 0 6px; }
.ws-grain:last-child { border-radius: 0 6px 6px 0; border-left: none; }
.ws-scrub { flex: 1 1 40px; min-width: 0; accent-color: var(--live); }
.ws-more { margin-left: auto; }
.ws-menu { display: none; gap: 4px; flex-direction: column; margin-top: 4px; }
.ws-menu.ws-open-menu { display: flex; }
.ws-menu-item { text-align: left; padding: 5px 10px; font-size: 12px; }
.ws-menu-item.ws-danger { color: var(--bad); border-color: #4a2226; }

/* ------------------------------------------------------------------- canvas */
.ws-canvas { position: relative; overflow: hidden; touch-action: none; cursor: grab; }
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
.ws-graph > svg { display: block; }
/*
 * Only what is PAINTED is grabbable. A drawing has no plate, so the air inside
 * its box belongs to the plane: dragging there pans the canvas, the way
 * dragging between two curves does.
 */
.ws-graph, .ws-graph svg { pointer-events: none; }
.ws-graph svg * { pointer-events: auto; }
.ws-graph.ws-hidden { display: none; }
.ws-graph.ws-locked { filter: drop-shadow(0 0 12px #7c9cf555); }
/*
 * A program that is playing is not something to aim at: the drawing is moving
 * under the cursor. Its neighbours stay live, which is the point of a plane
 * with more than one program on it.
 */
.ws-graph.ws-live, .ws-graph.ws-live svg * { pointer-events: none; }
.ws-graph.ws-editable { cursor: crosshair; }
.ws-placeholder { padding: 30px 24px; color: var(--dim); font: 13px ui-monospace, monospace; }
.ws-node-editor {
  position: absolute; transform: translate(-50%, -50%); z-index: 5;
  background: #12161c; color: var(--ink); border: 1px solid var(--live);
  border-radius: 6px; padding: 4px 8px; font: 13px ui-monospace, monospace;
  min-width: 7ch; text-align: center;
}
.ws-boot-failed { padding: 40px; color: var(--bad); font: 14px ui-monospace, monospace; }
.ws-tools { position: absolute; right: 14px; bottom: 14px; display: flex; gap: 8px; }
.ws-notices { position: absolute; left: 14px; bottom: 14px; display: grid; gap: 8px; max-width: 46ch; }
.ws-notice {
  padding: 9px 13px; border-radius: 8px; font-size: 13px;
  background: #22262e; color: var(--ink); box-shadow: 0 6px 20px #0007;
  transition: opacity .35s ease, transform .35s ease;
}
.ws-notice.ws-error { background: #3a1618; color: var(--bad); }
.ws-notice.ws-leaving { opacity: 0; transform: translateY(6px); }
`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MeTTa workspace</title>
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
