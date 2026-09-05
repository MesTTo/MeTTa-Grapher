// The MeTTa Kernel tree, as a module a browser can carry.
//
// metta-node's `boot()` finds its engine tree with `existsSync`, walks it with
// `readdirSync`/`statSync` and writes every file into the wasm image with
// `readFileSync`. None of that is a Node requirement: it is a requirement for
// A filesystem, and a browser build gets one from this snapshot through
// `tools/browser/node-fs.js`.
//
// The layout written here is a PUBLISHED package's -- `_runtime/` beside
// `bridge.pl` -- because that is the branch metta-node's own `findEngineRoot`
// prefers, so nothing about the boot has to be special-cased.
//
// Assumes: METTA_PATH names a MeTTa Kernel checkout.
// Guarantees: every file the boot opens is here, and nothing else. `.qlf`
//   artifacts are left out, which is what the boot's own filter does.
// Fails when: the checkout is not there, or is mid-merge. Both throw rather
//   than writing a snapshot that would fail at boot in a browser with no way to
//   say why.

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = resolve(root, process.argv.slice(2).find((one) => !one.startsWith("--")) ?? "build");
const require_ = createRequire(join(root, "package.json"));
// Through the REAL path: metta-node installed from a checkout is a symlink, so
// the engine tree two levels above the link is this repository rather than the
// checkout, which is the same trap `src/host.default.ts` names.
const packageRoot = realpathSync(dirname(require_.resolve("metta-node/package.json")));

/** The checkout, the way `src/host.default.ts` finds it. */
function kernelRoot() {
  const named = process.env["METTA_PATH"];
  const candidates = named ? [resolve(named)] : [];
  candidates.push(resolve(packageRoot, "..", ".."));
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "engine", "metta.pl"))) return candidate;
  }
  throw new Error(
    `no MeTTa Kernel checkout with engine/metta.pl in ${candidates.join(" or ")}. ` +
      `Set METTA_PATH to the tree the engine lives in.`,
  );
}

/** Where the boot looks, and what it opens there. */
const VIRTUAL_PACKAGE = "/metta-node";
const ENGINE_DIRS = ["engine", "lib"];
const kernel = kernelRoot();
const files = {};

/**
 * A file caught in the middle of a merge.
 *
 * The kernel is somebody else's working tree, and a snapshot of it is taken
 * whenever this runs -- including while a merge is half done. A conflict marker
 * reaches the browser as a Prolog syntax error at a line that reads as a
 * comment on disk, which is an hour of looking for a bug in the wrong place
 * [seen 2026-09-05: engine/spaces/foreign.pl went into the bundle with
 * `<<<<<<< HEAD` as its second line and the boot answered with fifteen errors
 * naming five other files].
 */
const CONFLICTED = /^(?:<{7}|>{7}) /m;

function walk(from, into) {
  for (const name of readdirSync(from).sort()) {
    const host = join(from, name);
    if (statSync(host).isDirectory()) walk(host, `${into}/${name}`);
    // The boot's own filter: a `.qlf` is the native install's compiled
    // artifact and this host boots from source.
    else if (!name.endsWith(".qlf") && name !== ".qlf-stamp") {
      files[`${into}/${name}`] = keep(host, `${into}/${name}`);
    }
  }
}

/** One file of the kernel, refused rather than snapshotted mid-merge. */
function keep(host, virtual) {
  const text = readFileSync(host, "utf8");
  if (CONFLICTED.test(text)) {
    throw new Error(
      `${host} still has a merge conflict in it, so ${virtual} would reach the ` +
        `browser unparseable. Finish the merge in ${kernel} and build again.`,
    );
  }
  return text;
}

for (const directory of ENGINE_DIRS) {
  walk(join(kernel, directory), `${VIRTUAL_PACKAGE}/_runtime/${directory}`);
}
// Only each seat's control file. The boot reads these to record which seats are
// present and opens nothing else under `extensions/`.
const seats = join(kernel, "extensions");
if (existsSync(seats)) {
  for (const seat of readdirSync(seats).sort()) {
    const control = join(seats, seat, "extension.pl");
    if (existsSync(control)) {
      files[`${VIRTUAL_PACKAGE}/_runtime/extensions/${seat}/extension.pl`] = keep(
        control,
        `${VIRTUAL_PACKAGE}/_runtime/extensions/${seat}/extension.pl`,
      );
    }
  }
}
files[`${VIRTUAL_PACKAGE}/bridge.pl`] = keep(join(packageRoot, "bridge.pl"), "bridge.pl");
files[`${VIRTUAL_PACKAGE}/package.json`] = readFileSync(join(packageRoot, "package.json"), "utf8");

// This package's own two engine sources, at the path the Node host mounts them
// from, so the browser host can mount them exactly as Node does rather than
// answering that it cannot.
for (const name of ["analysis.pl", "analysis.metta"]) {
  files[`${VIRTUAL_PACKAGE}/pettagrapher/${name}`] = keep(join(root, "src", name), name);
}

const bytes = Object.values(files).reduce((sum, text) => sum + text.length, 0);
await mkdir(join(out, "browser"), { recursive: true });
await writeFile(
  join(out, "browser", "engine-tree.js"),
  `// GENERATED by tools/bundle-engine.mjs from ${kernel}. Do not edit.\n` +
    `export const PACKAGE_ROOT = ${JSON.stringify(VIRTUAL_PACKAGE)};\n` +
    `export const TREE = ${JSON.stringify(files)};\n`,
);
console.log(
  `${join(out, "browser", "engine-tree.js")}  ${Object.keys(files).length} files, ` +
    `${(bytes / 1048576).toFixed(2)} MB`,
);
