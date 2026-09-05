/**
 * Purpose: print what the answer belt comes to for every case in
 *   `test/fixtures/tray-cases.json`, in the shape `ai-tmp/port/tray_py.py`
 *   prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { beltAnswers } from "../test/tray-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(beltAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
