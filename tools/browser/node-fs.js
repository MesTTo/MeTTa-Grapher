// Purpose: the MeTTa Kernel tree, read from memory the way metta-node's boot
//   reads it from disk.
// Assumes: `tools/bundle-engine.mjs` wrote the snapshot this imports.
// Guarantees: `existsSync`, `readFileSync`, `readdirSync` and `statSync` answer
//   for every path the boot opens, and a missing one throws the same shape of
//   ENOENT the real module throws. Four functions is the whole of what a boot
//   calls; nothing here pretends to be a filesystem for anything else.
// Fails when: a path is not in the snapshot, which is a snapshot that was
//   written from the wrong tree and says so by name.
import { TREE } from "../../build/browser/engine-tree.js";

const encoder = new TextEncoder();
const directories = new Set();
for (const path of Object.keys(TREE)) {
  let at = path;
  for (;;) {
    const cut = at.lastIndexOf("/");
    if (cut <= 0) break;
    at = at.slice(0, cut);
    directories.add(at);
  }
}

export function existsSync(path) {
  return TREE[path] !== undefined || directories.has(path);
}
export function readFileSync(path, encoding) {
  const text = TREE[path];
  if (text === undefined) {
    const error = new Error(`ENOENT: no such file or directory, open '${path}'`);
    error.code = "ENOENT";
    throw error;
  }
  return encoding === undefined ? encoder.encode(text) : text;
}
export function readdirSync(path) {
  const prefix = `${path}/`;
  const names = new Set();
  for (const each of [...Object.keys(TREE), ...directories]) {
    if (!each.startsWith(prefix)) continue;
    names.add(each.slice(prefix.length).split("/")[0]);
  }
  if (names.size === 0 && !directories.has(path)) {
    const error = new Error(`ENOENT: no such file or directory, scandir '${path}'`);
    error.code = "ENOENT";
    throw error;
  }
  return [...names].sort();
}
export function statSync(path) {
  const directory = directories.has(path);
  return { isDirectory: () => directory, isFile: () => !directory };
}
export const promises = {};
export default { existsSync, readFileSync, readdirSync, statSync, promises };
