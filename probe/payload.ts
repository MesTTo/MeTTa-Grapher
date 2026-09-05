/**
 * Purpose: print what the payload layer decides for every case in
 *   `test/fixtures/payload-cases.json`, in the shape `ai-tmp/port/payload_py.py`
 *   prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open, text } from "../src/engine.js";
import { payloadAnswers } from "../test/payload-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(payloadAnswers(engine, text))}\n`);
} finally {
  engine.dispose();
}
