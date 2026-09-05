/**
 * Purpose: print the block lane's answers in the shape
 *   `ai-tmp/port/blocks_py.py` prints the Python's, so the two can be compared
 *   as values while the Python is still here.
 * Assumes: the host can find a MeTTa Kernel checkout, which is `METTA_PATH` or a
 *   directory above this one.
 * Guarantees: the engine is disposed however this ends, and the document is
 *   derived by exactly the code the test asserts against, so the probe and the
 *   test cannot ask for different things.
 */

import { blockAnswers } from "../test/blocks-record.js";
import { open } from "../src/engine.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(blockAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
