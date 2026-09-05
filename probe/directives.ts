/**
 * Purpose: draw every visual directive of `fixtures/directive-cases.json`, or
 *   report the refusal, in the shape `ai-tmp/port/directives_py.py` prints.
 * Assumes: a booted engine, because a directive is named as MeTTa source.
 * Guarantees: a refusal is recorded as its MESSAGE, not its class, because a
 *   `ValueError` in Python is a `RangeError` or a `TypeError` here.
 */

import { open } from "../src/engine.js";
import { directiveAnswers, directiveProgram } from "../test/directives-record.js";

const engine = await open();
try {
  process.stdout.write(JSON.stringify(directiveAnswers(engine, directiveProgram(engine))));
} finally {
  engine.dispose();
}
