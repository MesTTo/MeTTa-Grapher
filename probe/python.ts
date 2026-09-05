/**
 * Purpose: the answers of `src/python.ts`, as the JSON
 *   `ai-tmp/port/python_py.py` prints from CPython. Nothing here touches the
 *   engine.
 */

import { pythonAnswers } from "../test/python-record.js";

process.stdout.write(JSON.stringify(pythonAnswers()));
