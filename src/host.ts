/**
 * Purpose: the one place that knows what platform this is running on.
 * Assumes: everything above this reaches the engine's filesystem only through
 *   `install`, and the engine's own tree only through `root`.
 * Guarantees: no other module reads a file, an environment variable or a path,
 *   so the rest of the package is the same code in Node and in a browser.
 * Fails when: the installed TSMeTTa runtime cannot be located or mounted.
 * Decides: that the seam is a module-level installation rather than an argument
 *   threaded through every call, because every caller wants the same host and
 *   a program installs one once at startup.
 */

import type { MeTTa } from "tsmetta";
import { DEFAULT_HOST } from "./host.default.js";

/** Where this package's own engine sources ended up, and what they say. */
export interface Installed {
  /**
   * The directory the engine can import `analysis.pl` from, ending in a
   * separator, or null when this platform cannot put a FILE where the engine
   * can read it.
   *
   * TSMeTTa's `Engine` exposes
   * `mount`, which reads a host directory, and nothing that writes bytes into
   * the engine's filesystem from memory [source: tsmetta@0.0.1-alpha.1
   * `dist/engine.d.ts`; `writeFile` and `mkdirTree` are on a private interface].
   * A browser therefore has no way to hand the engine a Prolog file, and the
   * three predicates in `analysis.pl` are unavailable there. Everything else
   * works, because `analysis.metta` is ADDED as atoms rather than imported.
   */
  readonly directory: string | null;
  /** The text of `analysis.metta`, which is added rather than imported. */
  readonly question: string;
}

/**
 * What differs between running in Node and running in a browser.
 *
 * Only two things do. The engine's own tree has to be found, and this package's
 * two engine sources have to reach the engine's filesystem, which under
 * swipl-wasm is VIRTUAL: a host path is invisible to it. In Node both are
 * mounted from disk. In a browser the runtime is fetched from HTTP and the
 * bundled MeTTa analysis is added as atoms; the Prolog helper is unavailable.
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
  /** Put this package's engine sources where the engine can read them. */
  install(engine: MeTTa): Installed;
}

let current: Host | null = null;

/**
 * Use this host from now on.
 *
 * A browser build can install a host that supplies the bundled analysis text.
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
