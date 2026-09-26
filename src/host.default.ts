/**
 * Purpose: resolve TSMeTTa's packaged runtime in Node.
 * Assumes: the locked TSMeTTa package is installed with its `_runtime` tree.
 * Guarantees: the default runtime comes from the locked dependency.
 * Fails when: the installed package lacks its runtime.
 *
 * `package.json`'s `browser` field maps this module to `host.browser.js`, so a
 * bundler resolves the OTHER file and the `node:` imports below never enter a
 * browser bundle at all. In Node it is the default host and nothing has to ask
 * for it.
 */

import type { Host } from "./host.js";

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the engine's own Prolog lives inside TSMeTTa's runtime tree. */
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

/** The host this platform uses unless a program installs another. */
export const DEFAULT_HOST: Host = { root: nodeRoot };
