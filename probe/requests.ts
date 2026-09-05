/**
 * Purpose: print what the request checks answer or refuse for every case in
 *   `test/fixtures/requests-cases.json`, in the shape
 *   `ai-tmp/port/requests_py.py` prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { requestAnswers } from "../test/requests-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(requestAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
