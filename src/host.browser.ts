/**
 * Purpose: the host for a browser, where there is no filesystem to mount from.
 * Assumes: tools/bundle-workspace.mjs copies TSMeTTa's _runtime beside the page.
 * Guarantees: nothing here touches a Node API, which is what makes it what a
 *   bundler resolves `./host.default.js` to through `package.json`'s `browser`
 *   field.
 *   The runtime URL resolves from the page or worker that owns the engine.
 *   [tested: tools/workspace-page.mjs --check --site; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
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
 * takes a PATH, and TSMeTTa's `Engine` exposes `mount`, which reads a host
 * directory, and nothing that writes bytes into the engine's filesystem from
 * memory: `writeFile` and `mkdirTree` are members of a private interface
 * [source: tsmetta@0.0.1-alpha.1 dist/engine.d.ts]. `Engine.register` takes a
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
 * The engine's own tree, fetched from beside the page.
 *
 * TSMeTTa boots in a browser by fetching the runtime it was packed
 * with -- `runtime.json`, and `wasm/swipl-web.wasm` and `.data` beside it --
 * from a directory the caller names. `tools/bundle-workspace.mjs` copies that
 * directory to `_runtime/` next to the page, so this is where it is.
 *
 * Absolute, through the document's own base, for two reasons: a relative root
 * is resolved against a default the package builds out of `import.meta.url`,
 * which an IIFE does not have; and it is the shape TSMeTTa's own browser
 * test passes.
 * [source: https://github.com/MesTTo/TSMeTTa/blob/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/src/platform-browser.ts]
 */
export const DEFAULT_HOST: Host = {
  root: () => new URL("_runtime/", typeof document === "undefined" ? globalThis.location.href : document.baseURI).href,
  install: browserInstall,
};
