/**
 * Purpose: resolve TSMeTTa's packaged runtime and mount analysis sources in Node.
 * Assumes: the locked TSMeTTa package and this module's analysis sources are installed.
 * Guarantees: the default runtime comes from the locked dependency.
 * Fails when: the installed package lacks its runtime or analysis sources.
 *
 * `package.json`'s `browser` field maps this module to `host.browser.js`, so a
 * bundler resolves the OTHER file and the `node:` imports below never enter a
 * browser bundle at all. In Node it is the default host and nothing has to ask
 * for it.
 */

import type { MeTTa } from "tsmetta";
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
 * Mount this package's own directory into the engine's filesystem.
 *
 * At the same absolute path, which is what `loadFile` already does for a
 * library, so an import written with that path reaches the file.
 */
export function nodeInstall(engine: MeTTa): Installed {
  const here = fileURLToPath(new URL(".", import.meta.url));
  engine.engine.mount(
    here,
    here,
    (name) => name.endsWith(".pl") || name.endsWith(".metta"),
  );
  return {
    directory: here.endsWith(sep) ? here : `${here}${sep}`,
    question: readFileSync(join(here, "analysis.metta"), "utf8"),
  };
}

/** The host this platform uses unless a program installs another. */
export const DEFAULT_HOST: Host = { root: nodeRoot, install: nodeInstall };
