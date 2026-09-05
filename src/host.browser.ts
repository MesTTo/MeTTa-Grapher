/**
 * Purpose: the host for a browser, where there is no filesystem to mount from.
 * Assumes: the engine's own tree is already inside the wasm image metta-node
 *   ships, and this package's two engine sources are bundled as text.
 * Guarantees: nothing here touches a Node API, so this is what a bundler
 *   resolves `./host.default.js` to through `package.json`'s `browser` field.
 * Fails when: nothing yet. The sources are written straight into the engine's
 *   own filesystem, which is where a mount puts them too.
 */

import type { MeTTa } from "metta-node";
import type { Host, Installed } from "./host.js";
import { ANALYSIS_PL, ANALYSIS_METTA } from "./sources.js";

/** Where the sources are written inside the engine's filesystem. */
const DIRECTORY = "/pettagrapher/";

/**
 * Write this package's engine sources into the engine's own filesystem.
 *
 * The same filesystem a mount writes into, reached the same way: swipl-wasm's
 * `FS` is what `Engine.mount` uses, and a browser simply has the bytes already
 * rather than reading them off a disk.
 */
function browserInstall(engine: MeTTa): Installed {
  const fs = (engine.engine as unknown as { swipl: { FS: {
    mkdir(path: string): void;
    writeFile(path: string, data: string): void;
  } } }).swipl.FS;
  try {
    fs.mkdir(DIRECTORY.slice(0, -1));
  } catch {
    // Already there, which is what a second call looks like.
  }
  fs.writeFile(`${DIRECTORY}analysis.pl`, ANALYSIS_PL);
  fs.writeFile(`${DIRECTORY}analysis.metta`, ANALYSIS_METTA);
  return { directory: DIRECTORY, question: ANALYSIS_METTA };
}

/**
 * The engine's own tree, which metta-node mounts from its bundled `_runtime`.
 *
 * A browser has no checkout to point at, so this is the empty answer and
 * metta-node uses what it shipped with.
 */
export const DEFAULT_HOST: Host = {
  root: () => "",
  install: browserInstall,
};
