/**
 * Purpose: the one place that knows what platform this is running on.
 * Assumes: everything above this reaches the engine's own tree only through
 *   `root`.
 * Guarantees: of the modules Node and a browser share, this is the only one
 *   that depends on the platform. Its Node form, `host.default.ts`, is the one
 *   `package.json`'s `browser` field swaps for `host.browser.ts`, so no `node:`
 *   import enters a browser bundle; `corpus.ts` and the command line's
 *   `cli.ts` and `commands.ts`, which read files, are Node's alone.
 * Fails when: the installed TSMeTTa runtime cannot be located.
 * Decides: that the seam is a module-level installation rather than an argument
 *   threaded through every call, because every caller wants the same host and
 *   a program installs one once at startup.
 */

import { DEFAULT_HOST } from "./host.default.js";

/**
 * What differs between running in Node and running in a browser: where the
 * engine's own tree is.
 *
 * Nothing else does. In Node the tree is the installed package's `_runtime`; in
 * a browser the runtime is fetched over HTTP from beside the page. What this
 * package hands the engine, the matcher library's name and the two analysis
 * sources, is text registered the same way on both.
 */
export interface Host {
  /**
   * The runtime location, or null to let TSMeTTa use the tree it shipped with.
   *
   * Null rather than an empty string. TSMeTTa reads its option as
   * `options.root ?? <its own>`, and an empty string is not nullish, so a
   * sentinel would be taken as a real path and boot would look for
   * `engine/metta.pl` under the current directory.
   */
  root(): string | null;
}

let current: Host | null = null;

/**
 * Use this host from now on.
 *
 * A program can install a host that boots the engine from a runtime it names.
 * Nothing else in the package has to know which one it got.
 */
export function useHost(host: Host): void {
  current = host;
}

/**
 * The host in use, which is this platform's own unless something said otherwise.
 *
 * `./host.default.js` is the Node one, and `package.json`'s `browser` field
 * points a bundler at `./host.browser.js` instead, so the `node:` imports never
 * enter a browser bundle. That is what makes this a build-time seam rather than
 * only a run-time one.
 */
export function host(): Host {
  if (current === null) current = DEFAULT_HOST;
  return current;
}
