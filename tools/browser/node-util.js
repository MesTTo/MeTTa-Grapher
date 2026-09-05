// Purpose: the one thing `metta-node`'s printer takes from `node:util`.
// Assumes: nothing else in the browser bundle imports `node:util`, which
//   `tools/bundle-browser.mjs` checks by refusing any input it did not expect.
// Guarantees: `inspect.custom` is the same well-known symbol Node uses, so a
//   class that defines that method defines the same property here; the browser
//   never reads it, because nothing there calls `util.inspect`.
//
// WORKAROUND, with a stated end. `metta-node/dist/present.js` does
// `import { inspect } from "node:util"` at the top level, for
// `Object.defineProperty(prototype, inspect.custom, ...)` -- one property name,
// so that `console.log` prints an atom as MeTTa spells it. `dist/atom.js`
// imports that module, so the atom algebra does not resolve in a browser
// without this. Delete it when the package declares a `browser` field for
// `node:util` or reaches for the symbol lazily; see `ai-notes/ai-issues.md`.
export const inspect = { custom: Symbol.for("nodejs.util.inspect.custom") };
export default { inspect };
