/**
 * Purpose: print the SVG of every frame the block lane draws for every case in
 *   `test/fixtures/animation-cases.json`, in the shape
 *   `ai-tmp/port/animation_py.py` prints the Python's.
 * Assumes: the host can find a MeTTa Kernel checkout.
 * Guarantees: the document is derived by exactly the code the test asserts
 *   against, and the engine is disposed however this ends.
 *
 * `--camera-release <x>` and `--pack-effort <x>` re-pace every case, the way the
 * Python probe's flags of the same names do, so the two policy questions can be
 * asked of both sides: whether the lane obeys the camera release, and whether
 * the packing effort reaches it at all.
 */

import { open } from "../src/engine.js";
import { animationAnswers, type Repacing } from "../test/animation-record.js";

function flag(name: string): number | undefined {
  const at = process.argv.indexOf(name);
  if (at < 0) return undefined;
  const value = Number(process.argv[at + 1]);
  if (!Number.isFinite(value)) throw new RangeError(`${name} needs a finite number`);
  return value;
}

const release = flag("--camera-release");
const effort = flag("--pack-effort");
const repaced: Repacing = {
  ...(release === undefined ? {} : { cameraRelease: release }),
  ...(effort === undefined ? {} : { packEffort: effort }),
};

const engine = await open();
try {
  process.stdout.write(`${JSON.stringify(animationAnswers(engine, repaced))}\n`);
} finally {
  engine.dispose();
}
