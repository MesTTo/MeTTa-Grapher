/**
 * Purpose: resolve TSMeTTa's packaged runtime and read the analysis sources in Node.
 * Assumes: the locked TSMeTTa package and this module's analysis sources are installed.
 *   Under Node the engine sees every host path at its own path, so it reads
 *   `analysis.pl` from this module's directory without a mount
 *   [source 2026-09-26T17:08:01+10:00: tsmetta 0.0.1-alpha.2 dist/engine.d.ts `Engine.mount`].
 * Guarantees: the default runtime comes from the locked dependency.
 * Fails when: the installed package lacks its runtime or analysis sources.
 *
 * `package.json`'s `browser` field maps this module to `host.browser.js`, so a
 * bundler resolves the OTHER file and the `node:` imports below never enter a
 * browser bundle at all. In Node it is the default host and nothing has to ask
 * for it.
 */

import type { Host, Installed } from "./host.js";

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the engine's own Prolog lives inside a MeTTa Kernel checkout. */
const ENGINE_MARKER = join("engine", "metta.pl");

/** The runtime shipped by the exact TSMeTTa dependency in package-lock.json. */
export function nodeRoot(): string {
  const installed = dirname(fileURLToPath(import.meta.resolve("tsmetta/package.json")));
  const root = join(installed, "_runtime");
  if (!existsSync(join(root, ENGINE_MARKER))) {
    throw new Error(`TSMeTTa has no bundled runtime at ${root}; reinstall the locked dependency`);
  }
  return root;
}

/**
 * Where this package's analysis sources are, and the analysis question itself.
 *
 * The directory is the host path, which the engine already sees at that same
 * path, so an import written with it reaches the file.
 */
export function nodeInstall(): Installed {
  const here = fileURLToPath(new URL(".", import.meta.url));
  return {
    directory: here.endsWith(sep) ? here : `${here}${sep}`,
    question: readFileSync(join(here, "analysis.metta"), "utf8"),
  };
}

/** The host this platform uses unless a program installs another. */
export const DEFAULT_HOST: Host = { root: nodeRoot, install: nodeInstall };
