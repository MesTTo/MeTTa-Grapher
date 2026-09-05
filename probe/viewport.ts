/**
 * Purpose: print what the editor's transform and the variable nets answer for
 *   every case in `test/fixtures/viewport-cases.json`, in the shape
 *   `ai-tmp/port/viewport_py.py` prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { viewportAnswers } from "../test/viewport-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(viewportAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
