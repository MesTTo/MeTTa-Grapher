/**
 * Purpose: hold the export views and `renderReductionGif` to what they promise:
 *   every view draws every drawing of a run, held as the run holds it, at the
 *   size `exportSize` gives, the size the page draws it at; the side-by-side
 *   view embeds the two lanes' own drawings of one index and fits the largest
 *   side whatever it is given; a program's own settings, written to `&mettagrapher`
 *   anywhere in it, decide the view, the size and the bounds, and outlive
 *   nothing.
 * Assumes: omggif decodes what gifenc encodes, and gifenc 1.0.3 writes a
 *   frame's delay as its milliseconds in hundredths of a second, rounded
 *   (`writeFrame`, `Math.round(delay / 10)`)
 *   [source 2026-09-29T08:04:09+10:00: gifenc@1.0.3 src/index.js:writeFrame].
 * Owns resources: one metadata engine and one fresh runtime per program,
 *   all disposed even when a reduction or export fails
 *   [source 2026-09-29T08:04:09+10:00: test/export-views.test.ts after and finally clauses].
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import fc from "fast-check";
import omggif from "omggif";
import type { MeTTa } from "tsmetta";
import { transitionSamples } from "../src/gif.js";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { open } from "../src/engine.js";
import { renderReductionGif } from "../src/reduction-gif.js";
import {
  DEFAULT_GRAPHER_SETTINGS,
  MAX_DIMENSION,
  OUTPUT_VIEWS,
  overrideSettings,
  settingsFromSpace,
  type GrapherSettings,
  type SettingsOverrides,
} from "../src/settings.js";
import { reduceProgram } from "../src/workspace/reduce.js";
import {
  animationOf,
  animationPaces,
  animationTiming,
  blockAt,
  blocksOf,
  boxesOf,
  drawingOf,
  exportDrawing,
  exportFrame,
  exportSize,
  runOf,
  scaledAnimation,
  sideBySideLayout,
  type ExportView,
} from "../src/workspace/run.js";
import { scaledSize } from "../src/workspace/export-options.js";
import { sampleAt, type Run } from "../src/workspace/model.js";

const FACT = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n";
/** One frame a step, which is what keeps a GIF of a whole run quick to write. */
const QUICK: SettingsOverrides = { framesPerStep: 1 };

let engine: MeTTa;

before(async () => {
  engine = await open();
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
});

after(() => {
  engine.dispose();
});

/** A program's run as `renderReductionGif` builds it, with the settings it drew at. */
async function reduced(source: string, report?: (refusals: readonly string[]) => void) {
  const runtime = await open();
  try { return reduceProgram(runtime, source, report); }
  finally { runtime.dispose(); }
}

async function built(source: string, overrides: SettingsOverrides = QUICK): Promise<{ run: Run; settings: GrapherSettings }> {
  const program = await reduced(source);
  const settings = overrideSettings(program.settings, overrides);
  return { run: runOf(program.frames, settings, settings.width), settings };
}

/** A GIF's size, frame count and delays, as a decoder reads them. */
function decoded(bytes: Uint8Array): { width: number; height: number; delays: number[] } {
  const reader = new omggif.GifReader(bytes);
  return {
    width: reader.width,
    height: reader.height,
    delays: Array.from({ length: reader.numFrames() }, (_unused, at) => reader.frameInfo(at).delay),
  };
}

/**
 * The two lanes' documents a side-by-side drawing nests, in the order drawn:
 * each whole document after the drawing's own root, which runs to its first
 * closing tag since neither lane nests an `<svg>` of its own.
 */
function nestedDocuments(svg: string): string[] {
  const lanes: string[] = [];
  for (let from = svg.indexOf("<svg xmlns=", 1); from >= 0; from = svg.indexOf("<svg xmlns=", from + 1)) {
    lanes.push(svg.slice(from, svg.indexOf("</svg>", from) + "</svg>".length));
  }
  return lanes;
}

describe("the side-by-side geometry", () => {
  test("fits the largest side, or is the smallest picture there is", () => {
    const size = fc.record({ width: fc.integer({ min: 1, max: 8000 }), height: fc.integer({ min: 1, max: 8000 }) });
    fc.assert(
      fc.property(size, size, (graph, blocks) => {
        const whole = sideBySideLayout(graph, blocks);
        assert.equal(whole.width, whole.cell * 2 + whole.gap);
        assert.equal(whole.height, whole.label + whole.panel);
        for (const part of [whole.cell, whole.panel, whole.gap, whole.label]) {
          assert.ok(Number.isInteger(part) && part >= 1, `part ${part}`);
        }
        assert.ok(whole.fontSize >= 8);
        const fits = whole.width <= MAX_DIMENSION && whole.height <= MAX_DIMENSION;
        assert.ok(fits || (whole.width === 3 && whole.height === 2), JSON.stringify({ graph, blocks, whole }));
      }),
      { numRuns: 2000 },
    );
  });

  test("is shrunk no further than it must be", () => {
    // The next layout up is at most three pixels wider and two taller, so where
    // no part is under fifty pixels, a layout that had to shrink presses against
    // one of its limits to within a few percent.
    const size = fc.record({ width: fc.integer({ min: 300, max: 3000 }), height: fc.integer({ min: 300, max: 3000 }) });
    fc.assert(
      fc.property(size, size, (graph, blocks) => {
        const whole = sideBySideLayout(graph, blocks);
        if (whole.cell === Math.max(graph.width, blocks.width)) return;
        fc.pre(Math.min(whole.cell, whole.panel) >= 50);
        const pressed = Math.max(whole.width / MAX_DIMENSION, whole.height / MAX_DIMENSION);
        assert.ok(pressed >= 0.95, JSON.stringify({ graph, blocks, whole, pressed }));
      }),
      { numRuns: 1000 },
    );
  });

  test("draws a cell as wide as the wider lane when that fits, in the earlier grapher's proportions", () => {
    // A graph drawn 764 by 382 and blocks 678 by 430 meet at an aspect of
    // sqrt(2 * 678/430) = 1.7758, so a 764-wide cell stands 430 high, and the
    // gap, label and captions are 28, 30 and 13 in 340 of that height.
    assert.deepEqual(sideBySideLayout({ width: 764, height: 382 }, { width: 678, height: 430 }), {
      cell: 764,
      panel: 430,
      gap: 35,
      label: 38,
      fontSize: 16,
      width: 1563,
      height: 468,
    });
  });
});

describe("a run drawn in each export view", () => {
  test("draws every step at its file's pace, held as that pace holds it, at the size exportSize gives", async () => {
    const { run, settings } = await built(`${FACT}!(fact 2)`);
    const samples = [...transitionSamples(animationPaces(run, settings), settings.holdMs)];
    for (const view of OUTPUT_VIEWS) {
      const animation = animationOf(run, view, settings);
      const size = exportSize(run, view, settings);
      assert.equal(animation.frames.length, 1 + samples.length, view);
      assert.deepEqual(animation.frames.map((frame) => frame.delay), [Math.round(settings.holdMs), ...samples.map((sample) => sample.duration)], view);
      assert.deepEqual({ width: animation.width, height: animation.height }, size, view);
      for (const frame of animation.frames) {
        const root = /^<svg[^>]*\swidth="([^"]+)"[^>]*\sheight="([^"]+)"/.exec(frame.svg);
        assert.ok(root !== null, `${view} frame is an SVG document`);
        assert.deepEqual([Number(root[1]), Number(root[2])], [size.width, size.height], view);
      }
    }
  });

  test("every frame of an animation names its ids apart from every other frame's", async () => {
    // Which is what lets the canvas rasterizer draw many frames from one
    // document: an id is document-wide, so a frame's glow resolving to another
    // frame's filter would be drawn with that frame's.
    const { run, settings } = await built(`${FACT}!(fact 2)`);
    for (const view of OUTPUT_VIEWS) {
      const ids = animationOf(run, view, settings, { idPrefix: "p-" }).frames.flatMap((frame) =>
        [...frame.svg.matchAll(/\sid="([^"]+)"/g)].map((found) => found[1] as string));
      assert.equal(new Set(ids).size, ids.length, `${view} gives two frames one id`);
      if (view !== "blocks") assert.ok(ids.length > 1, `${view} frames define ${ids.length} ids`);
      for (const id of ids) assert.ok(id.startsWith("p-"), `${view} frame id ${id} drops the plate's prefix`);
    }
  });

  test("a file keeps within its frame budget while the canvas draws every step at step-ms", async () => {
    // A factorial long enough that its canvas holds more frames than a file may,
    // under the shipped settings.
    const { run, settings } = await built(`${FACT}!(fact 5)`, {});
    const file = animationPaces(run, settings);
    assert.ok(1 + file.reduce((sum, pace) => sum + pace.drawings, 0) <= settings.maxFrames);
    const perMorph = settings.morphMs / settings.stepMs;
    run.paces.forEach((pace, at) => {
      assert.equal(pace.drawings, Math.max(1, Math.floor(perMorph * run.demands[at]! + 0.5)), `step ${at + 1}`);
      assert.ok(pace.drawings >= file[at]!.drawings, `step ${at + 1}: the canvas draws at least as many as the file`);
    });
    assert.ok(run.count > settings.maxFrames, "a run this long is drawn with more frames than a file holds");
  });

  test("both lanes retain every semantic state when the export budget cannot hold them", async () => {
    const { run, settings } = await built(`${FACT}!(fact 2)`, { maxFrames: 1 });
    assert.ok(run.semantic.length > settings.maxFrames);
    const blocks = blocksOf(run, settings);
    assert.equal(blocks.primitives.length, run.semantic.length);
    assert.equal(blocks.count, run.semantic.length);
    for (const room of Object.values(boxesOf(run, settings))) {
      assert.ok(room.width > 0 && room.height > 0);
    }
    assert.match(blockAt(run, run.count - 1, settings), /^<svg/);
    assert.match(exportDrawing(run, run.count - 1, "graph", settings), /^<svg/);
    assert.throws(() => animationOf(run, "blocks", settings), /cannot retain .* semantic states/);
  });

  test("a video frame is the export's own drawing", async () => {
    // A video draws the run at the moments its frame rate asks for; at a moment
    // the canvas also draws, the two are one drawing.
    const { run, settings } = await built(`${FACT}!(fact 2)`, {});
    const plate = { idPrefix: "v-" };
    for (const view of OUTPUT_VIEWS) {
      for (const at of [0, 1, Math.floor(run.count / 2), run.count - 1]) {
        assert.equal(exportFrame(run, sampleAt(run, at), view, settings, plate), exportDrawing(run, at, view, settings, plate), `${view} drawing ${at}`);
      }
      // A moment between two drawings is drawn too, at the view's one-picture size.
      const between = exportFrame(run, { index: 1, amount: 0.37, duration: 16 }, view, settings, plate);
      const size = exportSize(run, view, settings);
      assert.match(between, new RegExp(`^<svg[^>]*\\swidth="${size.width}"[^>]*\\sheight="${size.height}"`), view);
    }
  });

  test("animationTiming states the frames and length animationOf draws, before drawing any", async () => {
    for (const overrides of [QUICK, {}] as const) {
      const { run, settings } = await built(`${FACT}!(fact 2)`, overrides);
      const animation = animationOf(run, "graph", settings);
      assert.deepEqual(animationTiming(run, settings), {
        frames: animation.frames.length,
        durationMs: animation.frames.reduce((sum, frame) => sum + frame.delay, 0),
      });
    }
  });

  test("scaledSize is the size scaledAnimation makes", async () => {
    const { run, settings } = await built(`${FACT}!(fact 2)`);
    const animation = animationOf(run, "graph", settings);
    fc.assert(fc.property(fc.double({ min: 0.1, max: 8, noNaN: true }), (scale) => {
      const scaled = scaledAnimation(animation, scale);
      assert.deepEqual([scaled.width, scaled.height], [...scaledSize(animation.width, animation.height, scale)]);
    }), { numRuns: 64 });
  });

  // The user found an export was not what the page draws: every export went
  // through a camera of its own, which framed each call and moved between
  // calls, where the page frames the whole run once [reported 2026-10-01].
  test("an export is the drawing the page shows at the same moment", async () => {
    for (const source of [`${FACT}!(fact 2)`, "!(bind! &kb (new-space))\n!(add-atom &kb (edge a b))\n!(add-atom &self (edge b c))\n!(match &kb (edge $x $y) (match &self (edge $y $z) $z))"]) {
      const { run, settings } = await built(source, {});
      const plate = { idPrefix: "p-", background: "none" };
      for (const at of new Set([0, 1, Math.floor(run.count / 3), Math.floor(run.count / 2), run.count - 1])) {
        assert.equal(exportDrawing(run, at, "graph", settings, plate),
          drawingOf(run, at, settings, "p-", settings.activationGlow, "none"), `graph drawing ${at} of ${source}`);
        assert.equal(exportDrawing(run, at, "blocks", settings, plate),
          blockAt(run, at, settings, "none", undefined, "p-"), `blocks drawing ${at} of ${source}`);
      }
    }
  });

  test("side by side nests the two lanes' own drawings of the same index", async () => {
    const { run, settings } = await built(`${FACT}!(fact 2)`);
    const plate = { idPrefix: "export-" };
    for (const at of [0, Math.floor(run.count / 2), run.count - 1]) {
      const drawing = exportDrawing(run, at, "side-by-side", settings, plate);
      const lanes = nestedDocuments(drawing);
      assert.equal(lanes.length, 2, `two lanes at ${at}`);
      assert.ok(!drawing.includes("<image"), "the lanes are nested, not embedded as images");
      const [graph, blocks] = lanes;
      assert.equal(graph, exportDrawing(run, at, "graph", settings, plate), `graph at ${at}`);
      assert.equal(blocks, exportDrawing(run, at, "blocks", settings, plate), `blocks at ${at}`);
    }
  });

  test("scaled, is its size at the scale, each frame nested whole in the new root", () => {
    const frames = fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 1, maxLength: 400 });
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4096 }),
        fc.integer({ min: 1, max: 4096 }),
        frames,
        fc.double({ min: 0.05, max: 4, noNaN: true }),
        (width, height, delays, scale) => {
          const animation = {
            width,
            height,
            background: "#000",
            frames: delays.map((delay, at) => ({ delay, svg: `<svg id="f${at}"/>` })),
          };
          const scaled = scaledAnimation(animation, scale);
          const [wanted, high] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
          assert.deepEqual([scaled.width, scaled.height], [wanted, high]);
          assert.deepEqual(scaled.frames.map((frame) => frame.delay), delays);
          if (wanted === width && high === height) {
            assert.equal(scaled, animation);
            return;
          }
          scaled.frames.forEach((frame, at) => {
            assert.equal(
              frame.svg,
              `<svg xmlns="http://www.w3.org/2000/svg" width="${wanted}" height="${high}" ` +
                `viewBox="0 0 ${width} ${height}"><svg id="f${at}"/></svg>`,
            );
          });
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe("a program's own settings", () => {
  test("decide the view, however late in the program they are written", async () => {
    const program = await reduced("!(+ 1 2)\n!(add-atom &mettagrapher (= (setting output view) graph))");
    assert.equal(program.settings.gifView, "graph");
  });

  test("bound the drawing of calls after the line that sets them", async () => {
    const said: string[] = [];
    const free = await reduced(`${FACT}!(fact 3)`);
    const bounded = await reduced(
      `${FACT}!(add-atom &mettagrapher (= (setting evaluation max-steps) 3))\n!(fact 3)`,
      (refusals) => said.push(...refusals),
    );
    assert.equal(bounded.settings.maxSteps, 3);
    assert.ok(bounded.frames.length < free.frames.length, `${bounded.frames.length} of ${free.frames.length}`);
    assert.equal(said.length, 1);
    assert.match(said[0] as string, /^\(fact 3\): steps: /);
  });

  test("run in a document with no call when `!` marks them, and not otherwise", async () => {
    const marked = await reduced("!(add-atom &mettagrapher (= (setting output width) 300))\n(= (f) 1)");
    assert.equal(marked.settings.width, 300);
    assert.equal(marked.frames.length, 1);
    assert.equal(marked.frames[0]?.label, "No executable calls");
    const unmarked = await reduced("(add-atom &mettagrapher (= (setting output width) 300))\n(= (f) 1)");
    assert.equal(unmarked.settings.width, DEFAULT_GRAPHER_SETTINGS.width);
  });

  test("belong to their program runtime, so independent runs resolve the same settings", async () => {
    const source = "!(add-atom &mettagrapher (= (setting output width) 300))\n!(+ 1 2)";
    for (let time = 0; time < 2; time += 1) assert.equal((await reduced(source)).settings.width, 300);
    assert.equal(settingsFromSpace(engine), DEFAULT_GRAPHER_SETTINGS);
  });

  test("are refused, path and all, when one is wrong", async () => {
    await assert.rejects(
      reduced("!(add-atom &mettagrapher (= (setting output width) 0))\n!(+ 1 2)"),
      /width must be a whole number from 1 to 4096, got 0/,
    );
  });
});

describe("renderReductionGif", () => {
  const configured = "!(add-atom &mettagrapher (= (setting output view) graph))\n!(+ 1 2)";

  /** What a program's GIF must decode to in a view: the animation's size, frames and delays. */
  async function expected(source: string, view: ExportView, overrides: SettingsOverrides = QUICK) {
    const { run, settings } = await built(source, overrides);
    const animation = animationOf(run, view, settings);
    return {
      width: Math.round(animation.width * settings.scale),
      height: Math.round(animation.height * settings.scale),
      delays: animation.frames.map((frame) => Math.round(frame.delay / 10)),
    };
  }

  test("draws the view the program names, frame for frame", async () => {
    const bytes = await renderReductionGif(configured, { settings: QUICK });
    assert.deepEqual(decoded(bytes), await expected(configured, "graph"));
  });

  test("draws the view the caller names over the program's", async () => {
    for (const view of ["blocks", "side-by-side"] as const) {
      const bytes = await renderReductionGif(configured, { view, settings: QUICK });
      assert.deepEqual(decoded(bytes), await expected(configured, view), view);
    }
  });

  test("draws at the scale the program asks for", async () => {
    const source = "!(add-atom &mettagrapher (= (setting output scale) 1.5))\n!(+ 1 2)";
    const bytes = await renderReductionGif(source, { settings: QUICK });
    const plain = await expected("!(+ 1 2)", "blocks");
    const scaled = decoded(bytes);
    assert.deepEqual([scaled.width, scaled.height], [Math.round(plain.width * 1.5), Math.round(plain.height * 1.5)]);
  });

  test("refuses a view it does not draw, by name", async () => {
    await assert.rejects(
      renderReductionGif("!(+ 1 2)", { engine, view: "sideways" as ExportView }),
      /view must be one of "blocks", "graph", "side-by-side", got "sideways"/,
    );
  });

  test("draws an irreducible native answer as the answer it returned", async () => {
    const bytes = await renderReductionGif("!(pick 5)", { settings: QUICK });
    assert.deepEqual(decoded(bytes), await expected("!(pick 5)", "blocks"));
  });
});
