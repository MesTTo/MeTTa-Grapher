/**
 * Purpose: print what the port resolves for every case in
 *   `test/fixtures/settings-cases.json`, in the shape
 *   `ai-tmp/port/settings_py.py` prints the Python's, while the Python is here
 *   to compare against.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, so the probe and the test cannot ask for different things; every
 *   refusal's message goes to stderr, where it can be read beside the Python's.
 */

import { open } from "../src/engine.js";
import { CASES, settingsAnswer } from "../test/settings-record.js";

const engine = await open();
const out: Record<string, unknown> = {};
try {
  let index = 0;
  for (const [name, sources] of Object.entries(CASES)) {
    const [answer, refusal] = settingsAnswer(engine, `&pg-settings-${index}`, sources);
    index += 1;
    out[name] = answer;
    if (refusal !== null) process.stderr.write(`${name}: ${refusal}\n`);
  }
  process.stdout.write(`${JSON.stringify(out)}\n`);
} finally {
  engine.dispose();
}
