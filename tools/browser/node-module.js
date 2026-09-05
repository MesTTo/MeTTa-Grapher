// Purpose: the one `require` metta-node's boot makes, answered with the WEB
//   build of swipl-wasm rather than the Node one.
//
// `engine.js` does `require("swipl-wasm/dist/swipl-node")`, which is the Node
// build named directly. `swipl-wasm` also ships `dist/swipl/swipl-bundle.js`:
// the same engine with its `.data` inlined, which is what a browser wants.
import SWIPL from "swipl-wasm/dist/swipl/swipl-bundle.js";

export function createRequire() {
  return (specifier) => {
    if (specifier === "swipl-wasm/dist/swipl-node") return SWIPL;
    throw new Error(`no browser build for ${specifier}`);
  };
}
export default { createRequire };
