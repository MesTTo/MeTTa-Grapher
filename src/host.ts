/**
 * Purpose: the one place that knows what platform this is running on.
 * Assumes: everything above this reaches the engine's filesystem only through
 *   `install`, and the engine's own tree only through `root`.
 * Guarantees: no other module reads a file, an environment variable or a path,
 *   so the rest of the port is the same code in Node and in a browser.
 * Fails when: no MeTTa Kernel checkout can be found, which throws rather than
 *   booting an engine whose library is not the one the program was written
 *   against.
 * Decides: that the seam is a module-level default rather than an argument
 *   threaded through every call, because every caller wants the same host and
 *   a browser build replaces it once at startup.
 */

import type { MeTTa } from "metta-node";

/** Where this package's own engine sources ended up, and what they say. */
export interface Installed {
  /** The directory the engine can import `analysis.pl` from, ending in a separator. */
  readonly directory: string;
  /** The text of `analysis.metta`, which is added rather than imported. */
  readonly question: string;
}

/**
 * What differs between running in Node and running in a browser.
 *
 * Only two things do. The engine's own tree has to be found, and this package's
 * two engine sources have to reach the engine's filesystem, which under
 * swipl-wasm is VIRTUAL: a host path is invisible to it. In Node both are
 * mounted from disk. In a browser both are bundled and written into that
 * filesystem directly, through the same interface the mount uses.
 */
export interface Host {
  /** The MeTTa Kernel checkout to boot the engine from. */
  root(): string;
  /** Put this package's engine sources where the engine can read them. */
  install(engine: MeTTa): Installed;
}

let current: Host | null = null;

/**
 * Use this host from now on.
 *
 * A browser build calls this once at startup with a host that writes the
 * bundled sources into the wasm filesystem. Nothing else in the port has to
 * know which one it got.
 */
export function useHost(host: Host): void {
  current = host;
}

/** The host in use, which is the Node one unless something said otherwise. */
export function host(): Host {
  if (current === null) current = nodeHost();
  return current;
}

/**
 * The Node host.
 *
 * Built on demand rather than at import, so a browser bundle that calls
 * `useHost` first never reaches the `node:` imports at all.
 */
function nodeHost(): Host {
  return {
    root: () => nodeRoot(),
    install: (engine) => nodeInstall(engine),
  };
}

// The Node implementation. Everything below this line is the only code in the
// package that touches a filesystem, a path or an environment variable.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the engine's own Prolog lives inside a MeTTa Kernel checkout. */
const ENGINE_MARKER = join("engine", "metta.pl");

/**
 * The checkout the engine lives in.
 *
 * Resolved here rather than left to the package, because metta-node installed
 * as a `file:` dependency is a SYMLINK, so its `prepack` never runs, the bundled
 * `_runtime/` is never written, and its fallback search resolves against the
 * consumer's root: booting from this package reported
 * `/home/user/Dev/pettagrapher is not a MeTTa Kernel checkout` [2026-09-05].
 *
 * `METTA_PATH` first, because that is the variable the engine and the Python
 * package already read and a checkout named there is the one the caller means.
 */
function nodeRoot(): string {
  const named = process.env["METTA_PATH"];
  if (named !== undefined && named !== "") {
    const root = resolve(named);
    if (!existsSync(join(root, ENGINE_MARKER))) {
      throw new Error(
        `METTA_PATH names ${root}, which has no ${ENGINE_MARKER}. It has to be ` +
          `a MeTTa Kernel checkout, because that is where the engine and the ` +
          `library a program is written against both live.`,
      );
    }
    return root;
  }
  // `extensions/node` inside the checkout, so the checkout is two above it.
  // Through the real path, since the package is reached by a symlink.
  const installed = realpathSync(
    dirname(fileURLToPath(import.meta.resolve("metta-node"))),
  );
  for (const candidate of [
    join(installed, "..", "..", ".."),
    join(installed, "..", ".."),
    join(installed, ".."),
  ]) {
    const root = resolve(candidate);
    if (existsSync(join(root, ENGINE_MARKER))) return root;
  }
  throw new Error(
    `no MeTTa Kernel checkout above ${installed}. Set METTA_PATH to the one ` +
      `holding ${ENGINE_MARKER}.`,
  );
}

/**
 * Mount this package's own directory into the engine's filesystem.
 *
 * At the same absolute path, which is what `loadFile` already does for a
 * library, so an import written with that path reaches the file.
 */
function nodeInstall(engine: MeTTa): Installed {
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
