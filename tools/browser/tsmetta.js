// Purpose: what `tsmetta` means inside this browser bundle, which is its
//   atom algebra and nothing else.
// Assumes: `tools/bundle-browser.mjs` resolves this file for the bare specifier
//   `tsmetta` [source 2026-09-28T11:12:51+10:00: tools/bundle-browser.mjs:71-73].
// Guarantees: every name the drawing imports from `tsmetta` other than `metta` is
//   the binding `tsmetta/atom` exports, the package's own definition and not a
//   copy of it, so an `instanceof` in the browser answers what it answers in Node
//   [source 2026-09-28T11:13:44+10:00: the `export *` below; in Node each of the
//   30 names both entries export is one binding,
//   ai-tmp/wt-typography/ai-tmp/ai-shim/ai-shim-refusal.mjs].
// Fails when: a module reaches for a name the atom algebra does not hold. That
//   is a module belonging to the engine side, and esbuild refuses to bundle it
//   by name rather than pulling the engine in behind it
//   [measured 2026-09-28T11:13:44+10:00: 3 of 3 engine-side names imported
//   through it, `ATOM_TYPE` among them, refused with No matching export,
//   ai-tmp/wt-typography/ai-tmp/ai-shim/ai-shim-refusal.mjs].
//
// `tsmetta/atom` is the package's public entry for engine-free atom operations.
export * from "tsmetta/atom";

/**
 * Booting, which this bundle has no engine for.
 *
 * `src/engine.ts` imports this at the top level because `open` calls it, so the
 * name has to exist for the module to link. Nothing in the drawing surface
 * calls `open`, so tree shaking normally removes both; when something does call
 * it, this is the message rather than `metta is not a function`.
 *
 * `npm run workspace` builds the application with TSMeTTa's browser runtime.
 */
export function metta() {
  throw new Error(
    "this bundle is the drawing alone and has no engine in it. Draw from a " +
      "payload, or use the workspace bundle, which carries TSMeTTa's browser " +
      "build and boots the engine in the page.",
  );
}
