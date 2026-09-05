/**
 * Purpose: print what the region layer answers for every case in
 *   `test/fixtures/regions-cases.json`, in the shape
 *   `ai-tmp/port/regions_py.py` prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { regionAnswers } from "../test/regions-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(regionAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
