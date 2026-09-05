/**
 * Purpose: print what the stage pass makes of every case in
 *   `test/fixtures/stage-cases.json`, in the shape `ai-tmp/port/stage_py.py`
 *   prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 */

import { open } from "../src/engine.js";
import { stageAnswers } from "../test/stage-record.js";

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(stageAnswers(engine))}\n`);
} finally {
  engine.dispose();
}
