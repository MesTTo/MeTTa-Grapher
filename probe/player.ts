/**
 * Purpose: draw every frame of the captured runs with this package's own
 *   modules, so the gate can compare them against the Python character for
 *   character.
 * Assumes: `ai-tmp/port/player_py.py` wrote `test/fixtures/player-cases.json`.
 * Guarantees: the document on stdout has the same shape as the oracle's, one
 *   array of whole drawings per run.
 */

import {
  DEFAULT_ACTIVATION_GLOW,
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  DEFAULT_SUBSTITUTION_MOTION,
  graphFrameSvg,
  interpolate,
  prepareFrame,
  transitionSamples,
} from "../src/browser.js";
import { CASES, playerDrawings, type Drawing } from "../test/player-record.js";

const drawing = {
  prepareFrame,
  interpolate,
  graphFrameSvg,
  transitionSamples,
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  DEFAULT_SUBSTITUTION_MOTION,
  DEFAULT_ACTIVATION_GLOW,
} as unknown as Drawing;

const out: Record<string, string[]> = {};
for (const [name, one] of Object.entries(CASES)) {
  out[name] = playerDrawings(one, drawing);
}
process.stdout.write(JSON.stringify(out));
