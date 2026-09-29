/**
 * Purpose: the host for a browser, which fetches the engine's runtime over HTTP.
 * Assumes: tools/bundle-workspace.mjs copies TSMeTTa's _runtime beside the page.
 * [source 2026-09-29T13:09:28+10:00: tools/bundle-workspace.mjs runtime asset copy]
 * Guarantees: nothing here touches a Node API, which is what makes it what a
 *   bundler resolves `./host.default.js` to through `package.json`'s `browser`
 *   field. The runtime URL resolves from the page or worker that owns the
 *   engine [tested 2026-09-27T00:11:16+10:00: node tools/workspace-page.mjs
 *   --check, the engine booted in the workspace's worker and every example
 *   drawn].
 */

import type { Host } from "./host.js";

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
};
