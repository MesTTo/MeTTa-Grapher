// Purpose: record the room each bundled example's drawing takes on the plane, in
//   each view, into examples/boxes.json, so the workspace can place an example
//   where it will stay before its run arrives.
// Assumes: `npm run build` has compiled src into build/src, which
//   `npm run record` does first.
// Guarantees: each entry is what the worker's own `reduce`, then the page's
//   `restoreRun` and `drawingSize`, answer for that example under
//   DEFAULT_GRAPHER_SETTINGS, the settings every workspace starts with, keyed by
//   the digest of the source it was computed from; the file is written only
//   when its text changes, so running twice changes nothing
//   [tested 2026-09-28T12:38:08+10:00: test/example-boxes.test.ts "every example
//   reserves the room its drawing takes in each view", which fails naming
//   let-star when one recorded width is off by one].
// Fails when: an example does not reduce; the command exits 1 naming it.
// Owns resources: one engine, disposed however the recording ends.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { digest, readExamples } from "./examples.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const built = (path) => import(pathToFileURL(join(root, "build", "src", path)).href);
const { open } = await built("engine.js");
const { engineService } = await built("workspace/service.js");
const { boxesOf, restoreRun } = await built("workspace/run.js");
const { DEFAULT_GRAPHER_SETTINGS } = await built("settings.js");

const engine = await open();
try {
  const service = engineService(engine);
  const boxes = readExamples(root).map((one) => {
    try {
      const { layout } = service.reduce(one.source, DEFAULT_GRAPHER_SETTINGS);
      return { id: one.id, sha256: digest(one.source), ...boxesOf(restoreRun(layout), DEFAULT_GRAPHER_SETTINGS) };
    } catch (error) {
      console.error(`examples/${one.id}.metta did not reduce: ${error.message}`);
      process.exit(1);
    }
  });
  const target = join(root, "examples", "boxes.json");
  const text = `${JSON.stringify(boxes, null, 2)}\n`;
  if (!existsSync(target) || readFileSync(target, "utf8") !== text) {
    writeFileSync(target, text);
    console.log(`rewrote examples/boxes.json (${boxes.length} examples)`);
  } else console.log(`unchanged examples/boxes.json (${boxes.length} examples)`);
} finally {
  engine.dispose();
}
