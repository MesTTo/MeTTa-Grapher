/**
 * Purpose: the host for a browser, where there is no filesystem to mount from.
 * Assumes: the engine's own tree is inside the wasm image metta-node ships, so
 *   there is no checkout to point at.
 * Guarantees: nothing here touches a Node API, which is what makes it what a
 *   bundler resolves `./host.default.js` to through `package.json`'s `browser`
 *   field.
 * Fails when: nothing. It says what it cannot do rather than failing at it.
 * Decides: that `analysis.pl` is UNAVAILABLE in a browser, and says so by
 *   answering a null directory, rather than pretending to install it.
 */

import type { Host, Installed } from "./host.js";
import { ANALYSIS_METTA } from "./sources.js";

/**
 * The question, handed over directly; the Prolog, admitted as out of reach.
 *
 * `analysis.metta` is ADDED to the analysis space as atoms, so a browser needs
 * no file for it and the matcher works exactly as it does in Node.
 *
 * `analysis.pl` is a different matter. `import_prolog_functions_from_file`
 * takes a PATH, and metta-node's `Engine` exposes `mount`, which reads a host
 * directory, and nothing that writes bytes into the engine's filesystem from
 * memory: `writeFile` and `mkdirTree` are members of a private interface
 * [checked 2026-09-05 against its `engine.d.ts`]. `Engine.register` takes a
 * host OPERATION rather than a file, and the three predicates in `analysis.pl`
 * read Prolog-level surfaces a TypeScript function cannot reach, so they cannot
 * be rewritten as host operations either.
 *
 * What is lost in a browser, and only in a browser: the engine's own reader
 * token classes, so a literal is classified by the drawing's own fallback
 * rather than by the reader; and the relative-import base, so a program that
 * imports a sibling by a bare name resolves it wherever the page is served
 * from. Both degrade rather than break, and both are reported.
 */
function browserInstall(): Installed {
  return { directory: null, question: ANALYSIS_METTA };
}

/**
 * The engine's own tree, which metta-node carries in the image it ships.
 *
 * A browser has no checkout to point at, so this answers NULL and the option is
 * omitted rather than passed empty: metta-node reads it as
 * `options.root ?? <its own>`, and an empty string is not nullish, so a
 * sentinel would be taken as a real path.
 */
export const DEFAULT_HOST: Host = {
  root: () => null,
  install: browserInstall,
};
