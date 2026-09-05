// Purpose: what `metta-node` means inside a browser bundle, which is its atom
//   algebra and nothing else.
// Assumes: `tools/bundle-browser.mjs` resolves this file for the bare specifier
//   `metta-node`, and resolves `metta-node/dist/atom.js` below to that file's
//   absolute path.
// Guarantees: every value the drawing imports from `metta-node` -- `Expression`,
//   `Var`, `Sym`, `Grounded`, `exprOf`, `variable`, `sym`, `termVars` and
//   `substitute` -- is the CLASS the package defines, not a copy of it, so an
//   `instanceof` in the browser answers what it answers in Node.
// Fails when: a module reaches for a name the atom algebra does not hold. That
//   is a module belonging to the engine side, and esbuild refuses to bundle it
//   by name rather than pulling the engine in behind it.
//
// WORKAROUND, with a stated end. `metta-node` re-exports its atom classes from
// its main entry only, and that entry reaches 48 modules including
// `dist/engine.js`, which calls `require("swipl-wasm/dist/swipl-node")`, plus
// `acorn` and five Node builtins. `dist/atom.js` itself reaches two modules and
// one Node import. There is no `./atom` subpath in the package's `exports`, so
// the algebra cannot be asked for on its own and this file asks for the file.
// Delete it when `metta-node` exports one; see `ai-notes/ai-issues.md`.
export * from "metta-node/dist/atom.js";

/**
 * Booting, which a browser cannot do.
 *
 * `src/engine.ts` imports this at the top level because `open` calls it, so the
 * name has to exist for the module to link. Nothing in the browser surface
 * calls `open`, so tree shaking normally removes both; when something does
 * call it, this is the message rather than `metta is not a function`.
 */
export function metta() {
  throw new Error(
    "metta-node cannot boot in a browser: dist/engine.js loads the engine with " +
      "require('swipl-wasm/dist/swipl-node'), the Node build. Draw from a payload " +
      "instead, or run the engine on the other side of a request.",
  );
}
