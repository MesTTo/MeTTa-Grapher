/**
 * Purpose: print what the graph frame builder makes of every case in
 *   `test/fixtures/graph-frames-cases.json`, in the shape
 *   `ai-tmp/port/graphframes_py.py` prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { graphFramesAnswers } from "../test/graph-frames-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(graphFramesAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
