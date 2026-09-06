// Purpose: what `metta-node` means inside THIS browser bundle, which is its
//   atom algebra and nothing else.
// Assumes: `tools/bundle-browser.mjs` resolves this file for the bare specifier
//   `metta-node`.
// Guarantees: every value the drawing imports from `metta-node` -- `Expression`,
//   `Var`, `Sym`, `Grounded`, `exprOf`, `variable`, `sym`, `termVars` and
//   `substitute` -- is the CLASS the package defines, not a copy of it, so an
//   `instanceof` in the browser answers what it answers in Node.
// Fails when: a module reaches for a name the atom algebra does not hold. That
//   is a module belonging to the engine side, and esbuild refuses to bundle it
//   by name rather than pulling the engine in behind it.
//
// `metta-node/atom` is the package's own engine-free entry, three modules where
// the main entry reaches 48 including `dist/engine.js` and swipl-wasm. This
// file used to name `metta-node/dist/atom.js`, reaching past the package's
// `exports` because there was no subpath to ask for; metta-node 0.8.0 has one.
export * from "metta-node/atom";

/**
 * Booting, which this bundle has no engine for.
 *
 * `src/engine.ts` imports this at the top level because `open` calls it, so the
 * name has to exist for the module to link. Nothing in the drawing surface
 * calls `open`, so tree shaking normally removes both; when something does call
 * it, this is the message rather than `metta is not a function`.
 *
 * The package itself boots in a browser since 0.8.0 -- that is what
 * `npm run workspace` builds. This bundle is the drawing alone, 156 KiB against
 * that one's 14 MB, and the engine is left out of it on purpose.
 */
export function metta() {
  throw new Error(
    "this bundle is the drawing alone and has no engine in it. Draw from a " +
      "payload, or use the workspace bundle, which carries metta-node's browser " +
      "build and boots the engine in the page.",
  );
}
