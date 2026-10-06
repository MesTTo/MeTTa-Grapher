// Purpose: build the workspace page and optionally verify it in Chrome.
// Owns resources: --check closes its browser and HTTP server on every outcome.
//   While it runs, the profile Playwright makes for Chrome is in <checkout>/ai-tmp,
//   and Chrome's singleton socket and the files backing its shared memory are in
//   $XDG_RUNTIME_DIR, or the system temp directory where that is unset: 66 MiB at
//   the peak of a check, none left once Chrome closes
//   [measured 2026-09-28T11:10:53+10:00: ai-tmp/wt-typography/ai-tmp/ai-socket/ai-peak-run.mjs
//   and ai-watch-run.mjs over node tools/workspace-page.mjs --check].
//
// Not one self-contained file, and deliberately: the engine is here, and it
// reads its whole Prolog tree from `_runtime/` beside this page. The player
// next door is the single-file artifact; this is the application, and it is
// served.
//
// Assumes: `tools/bundle-workspace.mjs` has written both workspace bundles and copied
//   `_runtime/` and `fonts/` beside where this writes.
// Guarantees: the page has no reference to anything outside its own directory.
//   Its @font-face rules are written from the same face table the drawings are
//   set by, each face fetched from fonts/ beside it.
//   With `--check`, once every recording the page asked for at startup has
//   answered, it has started between one and its capacity of evaluation
//   workers and no other worker, each worker fetched the runtime once, every
//   worker but the first then retires, and each example draws when selected,
//   wherever the checkout is
//   [tested 2026-09-28T11:08:51+10:00: node tools/workspace-page.mjs --check from
//   ai-tmp/wt-typography/ai-battery-1, whose 61-character path had made Chrome's
//   socket path 109 bytes].
//   It then loads the page again at 2560 by 1440, holds the plane still while
//   the examples arrive, and frames a program whole when its row is pressed
//   [tested 2026-09-28T22:26:43+10:00: tools/workspace-load.mjs on ee520a2].
// Fails when: the bundle is not there, which says so rather than writing a page
//   that would fail with a blank screen; or `--check` finds a browser that
//   fails to draw a selected program.

import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkspaceInteractions } from "./workspace-interactions.mjs";
import { checkWorkspaceTransitions } from "./workspace-transitions.mjs";
import { checkWorkspacePresentation } from "./workspace-presentation.mjs";
import { checkWorkspaceContinuity } from "./workspace-continuity.mjs";
import { checkCodeFields, checkSourceFormatting, checkWorkspaceTypography } from "./workspace-typography.mjs";
import { checkWorkspaceExport } from "./workspace-export.mjs";
import { checkWorkspaceLoad } from "./workspace-load.mjs";
import { checkWorkspaceBags } from "./workspace-bags.mjs";
import { checkWorkspaceCarries } from "./workspace-carries.mjs";
import { checkWorkspaceFiring } from "./workspace-firing.mjs";
import { checkEditHalts, checkWorkspaceStepping } from "./workspace-stepping.mjs";
import { checkWorkspaceExamples } from "./workspace-examples.mjs";
import { checkWorkspacePainting } from "./workspace-painting.mjs";
import { FACES, PLAIN_FACE } from "../build/src/color.js";
import { CATALOG } from "../build/src/workspace/catalog.js";
import { fontFaceRules, fontStack, servedFace } from "../build/src/typefaces.js";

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

const STYLE = await readFile(join(root, "src", "workspace", "style.css"), "utf8");
// The faces, and `--mono`, the one program text is set in, from the face table.
const FONTS = `${fontFaceRules(FACES, servedFace)}:root{--mono:${fontStack(PLAIN_FACE)}}`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MeTTaGrapher</title>
<style>${FONTS}${STYLE}</style>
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
const chrome = process.env["METTAGRAPHER_CHROME"] ??
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    .find((path) => existsSync(path));
if (chrome === undefined) throw new Error("--check needs Chrome; set METTAGRAPHER_CHROME");

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".json": "application/json",
  ".wasm": "application/wasm", ".data": "application/octet-stream",
  ".pl": "text/plain", ".metta": "text/plain", ".otf": "font/otf",
};
const site = process.argv.includes("--site");
const served = site ? join(root, "dist", "site") : join(out, "browser");
const prefix = site ? "/MeTTa-Grapher/" : "/";
let manifests = 0;
const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  if (path === "/favicon.ico") { response.writeHead(204).end(); return; }
  if (!path.startsWith(prefix)) { response.writeHead(404).end(); return; }
  const relative = path.slice(prefix.length) || "index.html";
  const file = resolve(served, relative);
  if (!file.startsWith(served + "/")) { response.writeHead(403).end(); return; }
  if (path.endsWith("/runtime.json")) manifests += 1;
  readFile(file).then(
    (bytes) => {
      if (measuring && relative === "workspace-worker.js") {
        // Capture the measure at the response boundary and carry it on the
        // answer. Reading the worker's latest measure later can charge the next
        // queued program, and the pool may have retired the worker by then.
        bytes = Buffer.concat([Buffer.from(`
globalThis.__workerBoots = 0;
globalThis.__workerMemory = null;
globalThis.__bootMemoryBytes = null;
WebAssembly.Instance = new Proxy(WebAssembly.Instance, { construct(target, args) {
  globalThis.__workerBoots++;
  const instance = Reflect.construct(target, args);
  const imported = WebAssembly.Module.imports(args[0]).filter(one => one.kind === "memory")
    .map(one => args[1]?.[one.module]?.[one.name]);
  globalThis.__workerMemory = [...Object.values(instance.exports), ...imported]
    .find(one => one instanceof WebAssembly.Memory) ?? null;
  return instance;
}});
const measuredMeasure = performance.measure;
performance.measure = function(name, ...options) {
  const result = measuredMeasure.call(this, name, ...options);
  if (name === "mettagrapher.program.boot") {
    globalThis.__bootMemoryBytes = globalThis.__workerMemory?.buffer.byteLength ?? null;
  }
  return result;
};
const measuredPostMessage = globalThis.postMessage;
globalThis.postMessage = function(message, ...options) {
  const timing = { boots: globalThis.__workerBoots,
    bootMs: performance.getEntriesByName("mettagrapher.program.boot").at(-1)?.duration ?? null,
    bootMemoryBytes: globalThis.__bootMemoryBytes,
    memoryBytes: globalThis.__workerMemory?.buffer.byteLength ?? null };
  globalThis.__workerMemory = null;
  return measuredPostMessage.call(this, { ...message, timing }, ...options);
};
`), bytes]);
      }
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
// Chrome binds its singleton socket at <its TMPDIR>/com.google.Chrome.XXXXXX/SingletonSocket,
// and a socket's path must be shorter than sun_path's 108 bytes, which
// <checkout>/ai-tmp overruns in a deep checkout: a 61-character checkout path
// made it 109 and Chrome died with "Socket path too long". The socket goes where
// the XDG Base Directory spec keeps a user's sockets instead.
// [source: chromium 92802374ec246ea2c764a47c0f09d7893c56c029
//  chrome/browser/process_singleton_posix.cc:286, :315 and :1045]
const sockets = process.env["XDG_RUNTIME_DIR"] ?? tmpdir();
// Playwright makes the profile and artifacts directories under this process's
// os.tmpdir(), so they stay on disk.
// [source: playwright-core 1.63.0 lib/coreBundle.js:39760-39768]
process.env["TMPDIR"] = scratch;
let browser;
try {
  browser = await chromium.launch({ executablePath: chrome, env: { ...process.env, TMPDIR: sockets } });
  const page = await browser.newPage();
  const profiler = measuring ? await page.context().newCDPSession(page) : null;
  if (profiler !== null) {
    await profiler.send("Profiler.enable");
    await profiler.send("Profiler.start");
  }
  const errors = [];
  // Each worker as it starts, the evaluation worker apart from any other; the
  // pool keeps starting workers after the first program is ready.
  const evaluation = [];
  const others = [];
  page.on("worker", (worker) => (worker.url().endsWith("/workspace-worker.js") ? evaluation : others).push(worker));
  page.on("pageerror", (error) => errors.push(error.message));
  // TSMeTTa links each runtime through this constructor. Count instances,
  // since cached assets make request counts unable to detect duplicate boots.
  // [source: tsmetta@0.0.1-alpha.1 src/platform-browser.ts instantiateWasm]
  await page.addInitScript(() => {
    globalThis.__mettagrapherBoots = 0;
    globalThis.__startupErrors = [];
    globalThis.__startupLongTasks = [];
    globalThis.__startupPaints = [];
    globalThis.__programRequests = [];
    globalThis.__programAnswers = new Set();
    globalThis.__programTimings = new Map();
    // Every worker a request reached, in the order of its first, and those since terminated.
    globalThis.__workersAsked = [];
    globalThis.__workersRetired = new Set();
    const answering = new WeakSet();
    const heartbeat = (at) => {
      globalThis.__startupPaints.push(at);
      if (!globalThis.workspaceApp?.workspace.programs.some((one) => one.run)) requestAnimationFrame(heartbeat);
    };
    requestAnimationFrame(heartbeat);
    const postMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, ...options) {
      // Only the workspace worker's requests name a method. Other workers', such
      // as the video encoder's alpha splitter, pass untouched: with no failure
      // asked for, an unset global equalled their missing method and failed them.
      const method = message?.method;
      // An answer carries its request's id, and a listener added before a
      // worker's first request hears every answer that worker gives.
      if (method !== undefined && !answering.has(this)) {
        answering.add(this);
        globalThis.__workersAsked.push(this);
        this.addEventListener("message", (event) => {
          if (typeof event.data?.id !== "number") return;
          globalThis.__programAnswers.add(event.data.id);
          if (event.data.timing !== undefined) globalThis.__programTimings.set(event.data.id, event.data.timing);
        });
      }
      if (method === "reduce") globalThis.__programRequests.push({ id: message.id, source: message.packet.data[0] });
      // Use the worker's error response to test failed preparation independently
      // of which MeTTa expressions the native engine leaves unreduced.
      // [source 2026-09-29T10:29:53+10:00: src/workspace/worker-client.ts workerBench]
      if (method !== undefined && globalThis.__failWorkerMethod === method) {
        globalThis.__failWorkerMethod = null;
        queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", {
          data: { id: message.id, error: `Injected ${method} failure` },
        })));
      } else if (method !== undefined && globalThis.__holdWorkerMethod === method) {
        globalThis.__releaseWorker = () => postMessage.call(this, message, ...options);
        globalThis.__holdWorkerMethod = null;
      } else postMessage.call(this, message, ...options);
    };
    const terminate = Worker.prototype.terminate;
    Worker.prototype.terminate = function() {
      globalThis.__workersRetired.add(this);
      return terminate.call(this);
    };
    new PerformanceObserver((list) => {
      globalThis.__startupLongTasks.push(...list.getEntries().map(({ startTime, duration }) => ({ startTime, duration })));
    }).observe({ type: "longtask", buffered: true });
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && node.matches(".ws-notice.ws-error")) globalThis.__startupErrors.push(node.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
    WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
      construct(target, args) {
        globalThis.__mettagrapherBoots += 1;
        return Reflect.construct(target, args);
      },
    });
  });
  const url = `${origin}${prefix}${site ? "" : written.slice(written.lastIndexOf("/") + 1)}`;
  await page.goto(url);
  await page.waitForFunction(() => {
    const selected = globalThis.workspaceApp?.workspace.programs.find((one) => one.id === globalThis.workspaceApp.workspace.selected);
    // First readiness is stamped here, the frame it is seen in, since the
    // pool check below waits on the recordings that follow it.
    if (selected?.run != null) globalThis.__firstReady ??= performance.now();
    return document.querySelector(".ws-failed, .ws-boot-failed") !== null ||
      selected?.run != null;
  });
  // All workspaces share one pool, which starts a worker only while every one
  // it has is busy, up to its capacity, and a worker fetches the runtime for
  // its first recording. The recordings after the first program are still
  // starting workers here, so startup is read once every recording the page
  // asked for has answered. The drain posts its next request in the task that
  // delivers an answer, so no polling task sees every request answered while a
  // visible program still waits.
  await page.waitForFunction(() => globalThis.__programRequests.every(({ id }) => globalThis.__programAnswers.has(id)));
  const result = await page.evaluate(() => ({
    cards: document.querySelectorAll(".ws-card").length,
    drawn: document.querySelectorAll(".ws-graph > svg").length,
    failures: [...document.querySelectorAll(".ws-failed, .ws-boot-failed")]
      .map((element) => element.textContent),
    boots: globalThis.__mettagrapherBoots,
    notices: globalThis.__startupErrors,
    diagnostics: [...document.querySelectorAll(".ws-diagnostics")].map((node) => node.textContent),
  }));
  assert.deepEqual(errors, [], "browser application errors");
  assert.deepEqual(result.failures, [], "program refusals");
  assert.deepEqual(result.notices, [], "successful startup has no application error notices");
  assert.ok(result.cards > 0);
  assert.ok(result.drawn > 0 && result.drawn < result.cards, "offscreen examples wait until requested");
  assert.equal(result.boots, 0, "the main thread never instantiates the engine");
  const capacity = await page.evaluate(() => globalThis.workspaceCapacity);
  assert.deepEqual(others.map((worker) => worker.url()), [], "every worker at startup is an evaluation worker");
  assert.ok(evaluation.length >= 1 && evaluation.length <= capacity,
    `between one and ${capacity} evaluation workers, got ${evaluation.length}`);
  assert.equal(manifests, evaluation.length, "each evaluation worker fetches the runtime manifest once");
  // Then every worker but the first retires, a task after its last answer, and
  // the first stays with the metadata engine source operations use.
  await page.waitForFunction(() => {
    const [first, ...rest] = globalThis.__workersAsked;
    return !globalThis.__workersRetired.has(first) && rest.every((worker) => globalThis.__workersRetired.has(worker));
  });
  console.log(`${evaluation.length} of at most ${capacity} evaluation workers, all but the first retired once startup settled; ${result.drawn} of ${result.cards} opening programs drawn, ${CATALOG.length} examples in the chooser`);
  if (measuring) {
    const { measureWorkspace } = await import("./workspace-performance.mjs");
    await measureWorkspace(page, profiler, scratch, process.argv.includes("--startup-only") ? [] : undefined);
  } else if (process.argv.includes("--examples-only")) {
    await checkWorkspaceExamples(browser, url, CATALOG);
  } else {
    // Visit each opening program through its row; checkWorkspaceExamples below
    // selects the complete catalog from the chooser.
    for (let index = 0; index < result.cards; index++) {
      await page.locator(".ws-card").nth(index).click();
      await page.waitForFunction(() => {
        const one = globalThis.workspaceApp.workspace.programs.find((one) => one.id === globalThis.workspaceApp.workspace.selected);
        return one?.run != null || one?.error != null;
      });
      assert.equal(await page.locator(".ws-failed").count(), 0);
    }
    await checkWorkspacePainting(page);
    await page.locator(".ws-card").first().click();
    await checkWorkspaceInteractions(page);
    await checkWorkspaceTransitions(page);
    await checkWorkspacePresentation(page, scratch);
    await checkWorkspaceContinuity(page);
    await checkWorkspaceTypography(page, scratch);
    // Headless Chrome draws no scrollbars under Playwright's defaults; source
    // fields are checked where scrollbars take room, as a reader's browser draws them.
    const scrolling = await chromium.launch({ executablePath: chrome, ignoreDefaultArgs: ["--hide-scrollbars"], env: { ...process.env, TMPDIR: sockets } });
    try { await checkCodeFields(scrolling, url, CATALOG); } finally { await scrolling.close(); }
    await checkSourceFormatting(page);
    await checkWorkspaceExport(page, scratch);
    await checkWorkspaceBags(page, scratch);
    await checkWorkspaceCarries(page, scratch);
    await checkWorkspaceFiring(page, scratch);
    await checkWorkspaceStepping(page, scratch);
    await checkEditHalts(page);
    await checkWorkspaceLoad(browser, url, CATALOG, scratch);
    await checkWorkspaceExamples(browser, url, CATALOG);
  }
  assert.deepEqual(errors, [], "browser interaction errors");
} finally {
  try { await browser?.close(); }
  finally { await new Promise((done, fail) => server.close((error) => error ? fail(error) : done())); }
}
