/**
 * Purpose: turn a MeTTa program into GIF bytes in one call, drawn the way the
 *   workspace's Share export and `npm run docs:gifs` draw a run, in the view the
 *   caller or the program asks for.
 * Assumes: Node, where `@resvg/resvg-js` rasterizes and `gifenc` encodes.
 * Guarantees: what the caller leaves out the program decides through its own
 *   `(setting ...)` equations in `&mettagrapher`: the view (`output view`), the
 *   width, the render scale and the pacing, and the evaluation bounds its calls
 *   run under; what neither says is the default. The animation is drawn at the
 *   render scale and then shrunk, rather than refused, until all its frames
 *   together fit the pixel budget. A program with no call is drawn as the one
 *   frame the workspace shows for it. [tested 2026-09-26T22:52:44+10:00:
 *   test/export-views.test.ts, "renderReductionGif"]
 * Fails when: every call the program makes refuses, a setting it wrote is
 *   refused, or the engine refuses the program; each is thrown with the reason.
 * Owns resources: the engine it opens when the caller hands in none, disposed
 *   however the call ends.
 */

import type { MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "./analysis.js";
import { learnHeads, learnTokens } from "./color.js";
import { open, quoted } from "./engine.js";
import { encodeGif } from "./raster.js";
import { OUTPUT_VIEWS, overrideSettings, type SettingsOverrides } from "./settings.js";
import { reduceProgram } from "./workspace/reduce.js";
import { animationOf, runOf, scaledAnimation, type ExportView } from "./workspace/run.js";

/** What a caller may ask of `renderReductionGif`, each over the program's own settings. */
export interface ReductionGifOptions {
  /** The view to draw; the program's `(setting output view)` when left out. */
  readonly view?: ExportView;
  /** Settings laid over the program's own, as `overrideSettings` takes them. */
  readonly settings?: SettingsOverrides;
  /** The engine to reduce in; one is opened for the call when left out. */
  readonly engine?: MeTTa;
}

/**
 * A MeTTa program's reduction as animated GIF bytes.
 *
 * `source` is a whole program, reduced as the workspace reduces one: every `!`
 * call in order, with its definitions and facts drawn from the space.
 */
export async function renderReductionGif(
  source: string,
  options: ReductionGifOptions = {},
): Promise<Uint8Array> {
  if (options.view !== undefined && !(OUTPUT_VIEWS as readonly string[]).includes(options.view)) {
    throw new RangeError(
      `view must be one of ${OUTPUT_VIEWS.map((view) => quoted(view)).join(", ")}, got ${quoted(options.view)}`,
    );
  }
  const engine = options.engine ?? (await open());
  try {
    learnHeads(engineHeads(engine));
    learnTokens(readerTokens(engine));
    const reduced = reduceProgram(engine, source);
    const settings = overrideSettings(reduced.settings, options.settings);
    const run = runOf(reduced.frames, settings, settings.width);
    const animation = animationOf(run, options.view ?? settings.gifView, settings);
    return await encodeGif(scaledAnimation(animation, settings.scale));
  } finally {
    if (options.engine === undefined) engine.dispose();
  }
}
