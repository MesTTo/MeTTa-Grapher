// Purpose: bundle the workspace with TSMeTTa and its installed runtime.
//
// The drawing bundle next door deliberately holds no engine: it is what a page
// embeds to PLAY a payload someone else computed. This one is the application,
// and it evaluates.
//
// TSMeTTa boots in a browser itself. Its `browser` export condition
// selects a build whose platform module FETCHES the runtime it was packed with
// -- `runtime.json`, `wasm/swipl-web.wasm` and `wasm/swipl-web.data` -- from a
// directory the caller names, so `_runtime/` is copied beside the page here and
// `src/host.browser.ts` names it. What this replaced was five shims standing in
// for `node:fs`, `node:module`, `node:path`, `node:url` and `node:util`, over a
// 3.4 MB JavaScript snapshot of the kernel tree that `tools/bundle-engine.mjs`
// wrote: all of it a browser port of a boot the package now ships and tests
// itself [ai-notes/ai-issues.md predicted the deletion].
//
// Assumes: `tsc` has emitted the tree and the locked TSMeTTa package is installed.
// Guarantees: what goes in is this package, its shim directory, TSMeTTa's
//   browser build and nothing else, and into workspace-video.js this package's
//   own modules and Mediabunny, which workspace.js may not hold. It refuses
//   rather than writing a bundle that reached something unexpected, and the
//   runtime the page fetches is copied from the same installed package the
//   bundle was built against.
//   The bundled faces are copied beside the page as fonts/, with their licence,
//   which is where the page's @font-face rules and the exports fetch them.
// Fails when: any of that, naming what it found.
// Owns resources: one native engine to derive the bundled startup language
//   packet, disposed before the worker is bundled.
// [source 2026-09-29T05:00:27+10:00: nativeLanguage below and engineService.ready]

import * as esbuild from "esbuild";
import { realpathSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DRAWING_PACKAGES, installedClosure } from "./bundle-inputs.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
/**
 * The arguments, with each flag's VALUE kept out of the positional one.
 *
 * `--entry <path>` puts a path in argv that is not the output directory, and
 * taking the first non-flag word would have bundled into it.
 */
const words = process.argv.slice(2);
const positional = [];
for (let at = 0; at < words.length; at += 1) {
  const word = words[at];
  if (word.startsWith("--")) at += 1;
  else positional.push(word);
}
const out = resolve(root, positional[0] ?? "build");
const shims = join(root, "tools", "browser");
/**
 * What is being bundled, and under what name.
 *
 * The application's own entry by default. A DEVELOPMENT entry names itself, and
 * its directory joins the allowed inputs -- explicitly, so a stray import from
 * one can never reach the artifact the application is built from.
 */
const flag = (name) => {
  const at = words.indexOf(`--${name}`);
  return at < 0 ? null : words[at + 1] ?? null;
};
const entryFlag = flag("entry");
const nameFlag = flag("name") ?? "workspace";
const require_ = createRequire(join(root, "package.json"));
const tsmetta = dirname(require_.resolve("tsmetta/package.json"));

const browserNode = {
  name: "browser-node",
  setup(build) {
    // What Node offers is reached only down a branch a browser does not take --
    // an Emscripten environment check, a CLI, a server. An empty CommonJS
    // module lets any named import bind and be undefined, which is what those
    // branches then test for.
    build.onResolve({ filter: /^node:/ }, () => ({ path: join(shims, "absent.cjs") }));
    // The NODE rasterizer, which only `nodeSvgRasterizer` reaches and a browser
    // never calls: it draws into a canvas instead. Left out rather than
    // bundled, because it is a native binding and there is nothing here to load
    // it with.
    build.onResolve({ filter: /^@resvg\/resvg-js$/ }, () => ({
      path: join(shims, "absent.cjs"),
    }));
    build.onResolve(
      { filter: /^(crypto|http|https|os|tty|events|stream|buffer|assert|net|zlib|child_process|worker_threads|readline|process|perf_hooks|v8|vm|inspector)$/ },
      () => ({ path: join(shims, "absent.cjs") }),
    );
  },
};

/**
 * Where a directory REALLY is.
 *
 * esbuild reports every input at its real path, so an allowed place named
 * through a symlink never matches one. A git worktree's `node_modules` is a
 * link to the checkout's, and this guard then rejected `gifenc` -- a legitimate
 * input -- as a stray. A path that does not exist is left as it was written.
 */
function where(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Every place a workspace bundle may legitimately come from. */
function unexpected(inputs, extra = []) {
  const allowed = [
    join(out, "src"),
    shims,
    tsmetta,
    join(root, "node_modules", "acorn"),
    // The GIF encoder, which is the same one the command line writes with: only
    // the RASTERIZER differs between the two sides, and a browser's is a canvas.
    join(root, "node_modules", "gifenc"),
    // What the drawing measures text with, and what that depends on.
    ...installedClosure(root, DRAWING_PACKAGES),
    ...extra,
  ];
  if (entryFlag !== null) allowed.push(dirname(resolve(root, entryFlag)));
  const places = allowed.map((each) => where(each) + "/");
  return inputs.filter((input) => {
    // A module the browser field turns off is named "(disabled):<path>", and is
    // judged by where it would have come from.
    const path = resolve(root, input.replace(/^\(disabled\):/, ""));
    return !places.some((each) => path.startsWith(each));
  });
}

const shared = {
    bundle: true,
    write: false,
    metafile: true,
    format: "iife",
    platform: "browser",
    target: ["es2023"],
    legalComments: "none",
    banner: {
      js:
        "var __browserProcess = { env: {}, argv: [], platform: \"browser\", " +
        "version: \"v22.0.0\", versions: {}, cwd: function () { return \"/\"; }, " +
        "exit: function () {}, on: function () {}, " +
        "stdout: { write: function () {} }, stderr: { write: function () {} } };",
    },
    plugins: [browserNode],
    logLevel: "silent",
};
const built = await esbuild
  .build({
    ...shared,
    entryPoints: [entryFlag === null ? join(out, "src", "workspace", "main.js") : resolve(root, entryFlag)],
    globalName: "workspace",
    // IIFEs have no import.meta.url; the host supplies an absolute runtime URL.
    define: { "import.meta.url": "document.baseURI", process: "__browserProcess" },
  })
  .catch((error) => {
    for (const each of error.errors ?? []) {
      console.error(`${each.text} (${each.location?.file ?? "?"})`);
    }
    process.exit(1);
  });

const inputs = Object.keys(built.metafile.inputs).sort();
const strays = unexpected(inputs);
if (strays.length > 0) {
  console.error("a workspace bundle must not hold these:", ...strays.map((one) => `\n  ${one}`));
  process.exit(1);
}

const text = built.outputFiles[0].text;
await mkdir(join(out, "browser"), { recursive: true });
await writeFile(join(out, "browser", `${nameFlag}.js`), text);
await writeFile(
  join(out, "browser", `${nameFlag}.meta.json`),
  JSON.stringify(
    {
      inputs: inputs.length,
      ours: inputs.filter((one) => one.startsWith(relative(root, join(out, "src")))).length,
      bytes: text.length,
    },
    null,
    2,
  ),
);
// The runtime the boot fetches, from the same installed package the bundle was
// built against, so the engine in the page is the engine the tarball carries.
const runtime = join(out, "browser", "_runtime");
await rm(runtime, { recursive: true, force: true });
await cp(join(tsmetta, "_runtime"), runtime, { recursive: true });
// The faces every drawing is set in, served beside the page.
const fonts = join(out, "browser", "fonts");
await rm(fonts, { recursive: true, force: true });
await cp(join(root, "fonts"), fonts, { recursive: true });
console.log(
  `${join(out, "browser", `${nameFlag}.js`)}  ${inputs.length} inputs, ` +
    `${(text.length / 1048576).toFixed(1)} MB, and _runtime/ and fonts/ beside it`,
);

// Same engine and runtime in a dedicated worker; no second instance on the UI thread.
// A page needs the locked runtime's head and reader classes before its first
// program, not a second live runtime. Derive them through the service's own
// reader at build time, preserving symbols through the existing worker codec.
const [{ open }, { engineService }, { pack }] = await Promise.all([
  import(pathToFileURL(join(out, "src", "engine.js")).href),
  import(pathToFileURL(join(out, "src", "workspace", "service.js")).href),
  import(pathToFileURL(join(out, "src", "workspace", "codec.js")).href),
]);
const metadataEngine = await open();
let nativeLanguage;
try { nativeLanguage = pack(engineService(metadataEngine).ready()); }
finally { metadataEngine.dispose(); }
const worker = await esbuild.build({
  ...shared,
  entryPoints: [join(out, "src", "workspace", "worker.js")],
  define: { "import.meta.url": "globalThis.location.href", process: "__browserProcess",
    __METTAGRAPHER_LANGUAGE__: JSON.stringify(nativeLanguage) },
});
// esbuild represents an object-valued define as a virtual input. Its complete
// contents are the nativeLanguage packet above, with no file imports.
const workerStrays = unexpected(Object.keys(worker.metafile.inputs)
  .filter(input => input !== "<define:__METTAGRAPHER_LANGUAGE__>"));
if (workerStrays.length) throw new Error(`unexpected worker inputs: ${workerStrays.join(", ")}`);
await writeFile(join(out, "browser", "workspace-worker.js"), worker.outputFiles[0].text);

// The video encoder, bundled apart as a module the page imports only when a
// video is asked about, so the muxer (Mediabunny, MPL-2.0, notice in
// THIRD-PARTY-NOTICES.md) is not in what every visit loads. It may hold this
// package's own modules and Mediabunny, and the page's bundle may hold neither
// Mediabunny nor the encoder module.
const video = await esbuild.build({
  ...shared,
  format: "esm",
  entryPoints: [join(out, "src", "workspace", "video.js")],
});
const videoStrays = unexpected(Object.keys(video.metafile.inputs), [join(root, "node_modules", "mediabunny")]);
if (videoStrays.length) throw new Error(`unexpected video encoder inputs: ${videoStrays.join(", ")}`);
const encoderInPage = inputs.filter((input) => /[\\/]mediabunny[\\/]|[\\/]workspace[\\/]video\.js$/.test(input));
if (encoderInPage.length) throw new Error(`the page bundle must load its video encoder, not carry it: ${encoderInPage.join(", ")}`);
await writeFile(join(out, "browser", "workspace-video.js"), video.outputFiles[0].text);
