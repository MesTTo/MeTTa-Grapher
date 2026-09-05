/**
 * Purpose: print what the program walk makes of every case in
 *   `test/fixtures/program-cases.json`, in the shape `ai-tmp/port/program_py.py`
 *   prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and each case's engine is disposed however that case ends.
 */

import { programAnswers } from "../test/program-record.js";

process.stdout.write(`${JSON.stringify(await programAnswers())}\n`);
