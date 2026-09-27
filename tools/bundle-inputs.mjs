// Purpose: name the third-party packages both browser bundles of this package
//   draw with, and find where each is installed together with every package it
//   depends on, so a bundle's input check admits exactly those.
// Assumes: the packages are installed under the repository's node_modules, as
//   `npm ci` puts them, a worktree's node_modules possibly a link to another's.
// Guarantees: `installedClosure` answers real directories, links resolved, so
//   they compare with the real paths esbuild reports inputs at [measured
//   2026-09-27T11:28:16+10:00: esbuild 0.28.2, bundling string-width from a
//   tree whose node_modules links to another's, names every input by the
//   link's target].
// Fails when: a named package, or one it depends on, is not installed where
//   the package asking for it can reach it; that throws, naming both, rather
//   than admitting nothing and failing the bundle on a stray.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/**
 * The packages both bundles draw with: `string-width` measures a label in the
 * cells a monospace face draws it in (src/layout.ts `textUnits`).
 */
export const DRAWING_PACKAGES = ["string-width"];

/** Where Node would find `name` from the package at `from`. */
function installed(name, from) {
  for (const place of createRequire(join(from, "package.json")).resolve.paths(name) ?? []) {
    const directory = join(place, name);
    if (existsSync(join(directory, "package.json"))) return realpathSync(directory);
  }
  throw new Error(`${name} is not installed where ${from} can reach it`);
}

/**
 * Each named package's real directory, with those of every package it depends
 * on, each looked up as Node looks it up: up the node_modules chain from the
 * package asking. Resolving `<name>/package.json` instead is refused by a
 * package whose `exports` leaves its manifest out, as string-width 8.3.0's does.
 * Time: O(P·L) for P packages in the closure and L places on a search path.
 */
export function installedClosure(root, names) {
  const found = new Set();
  const pending = names.map((name) => [name, root]);
  while (pending.length > 0) {
    const [name, from] = pending.pop();
    const directory = installed(name, from);
    if (found.has(directory)) continue;
    found.add(directory);
    const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
    for (const dependency of Object.keys(manifest.dependencies ?? {})) pending.push([dependency, directory]);
  }
  return [...found];
}
