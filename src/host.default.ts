/**
 * Purpose: the host for Node, which is the only file in the package that
 *   touches a filesystem, a path or an environment variable.
 * Assumes: a MeTTa Kernel checkout is on disk, and this package's own engine
 *   sources sit beside this module.
 * Guarantees: nothing outside this file reads a path or an environment.
 * Fails when: no checkout can be found, which throws rather than booting an
 *   engine whose library is not the one the program was written against.
 *
 * `package.json`'s `browser` field maps this module to `host.browser.js`, so a
 * bundler resolves the OTHER file and the `node:` imports below never enter a
 * browser bundle at all. In Node it is the default host and nothing has to ask
 * for it.
 */

import type { MeTTa } from "metta-node";
import type { Host, Installed } from "./host.js";

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the engine's own Prolog lives inside a MeTTa Kernel checkout. */
const ENGINE_MARKER = join("engine", "metta.pl");

/**
 * The checkout the engine lives in.
 *
 * `METTA_PATH` first, because that is the variable the engine and the Python
 * package already read and a checkout named there is the one the caller means.
 *
 * Then `_runtime/` beside the installed package, which is the layout a PACKED
 * metta-node has and the branch its own `findEngineRoot` prefers: the release
 * carries the engine it mounts, so an install needs no checkout beside it and
 * `npm test` runs without an environment. Installing the package from a
 * DIRECTORY instead loses that -- the two directories the package lists in
 * `files` are gitignored, and npm's directory fetcher drops them where `npm
 * pack` keeps them -- which is why the dependency is a tarball [2026-09-06].
 *
 * The walk up is last, and is what a checkout-shaped install answers to.
 * [measured: installing the checkout directory gave `dist/`, `bridge.pl`,
 *   `examples/` and `README.md`; packing the same tree gave 299 files with
 *   `browser/` and `_runtime/`; command=`npm install` against
 *   `file:repos/petta-v0.8.0/extensions/node`, then `npm pack --ignore-scripts
 *   --dry-run` in that directory; commit=91d86ea6215b911aa9f5f755f4a8cc818110464c]
 */
export function nodeRoot(): string {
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
    join(installed, "..", "_runtime"),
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
