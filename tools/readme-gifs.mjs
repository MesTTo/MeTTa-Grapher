// Purpose: export the README demonstrations from live catalog evaluations.
// Owns resources: one TSMeTTa engine, disposed even if rendering fails.
// Guarantees: GIFs use the workspace renderer and every frame of each run.
// [tested: npm run docs:gifs and Pillow decoding of docs/media/*.gif; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open, text } from "../build/src/engine.js";
import { engineHeads, readerTokens } from "../build/src/analysis.js";
import { learnHeads, learnTokens, CANVAS_BG } from "../build/src/color.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../build/src/settings.js";
import { encodeGif } from "../build/src/raster.js";
import { CATALOG } from "../build/src/workspace/catalog.js";
import { reduceWorkspace } from "../build/src/workspace/reduce.js";
import { runOf, blockAt, drawingOf, drawingSize } from "../build/src/workspace/run.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, "docs", "media");
await mkdir(output, { recursive: true });
// The view is the independent axis: the two factorial exports show the same run.
const demos = [
  ["factorial", "graph"], ["factorial", "blocks"],
  ["pattern-equation", "graph"], ["nested-calls", "blocks"],
  ["superpose", "graph"], ["collapse", "blocks"],
  ["let-star", "graph"], ["case", "blocks"],
  ["space-write", "graph"], ["two-spaces", "graph"],
  ["map-function", "blocks"], ["fold", "graph"],
];
const settings = { ...DEFAULT_GRAPHER_SETTINGS, framesPerStep: 10, morphMs: 500, holdMs: 180 };
const engine = await open();
const records = [];
try {
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
  for (const [id, view] of demos) {
    const example = CATALOG.find((one) => one.id === id);
    assert.ok(example, id);
    const semantic = reduceWorkspace(engine, example.source, (refusals) => assert.deepEqual(refusals, []));
    const answers = semantic.at(-1).collected.map(({ atom }) => text(atom));
    const run = runOf(semantic, settings, 720);
    const size = drawingSize(run, view, settings);
    const frames = Array.from({ length: run.count }, (_, at) => ({
      svg: view === "blocks" ? blockAt(run, at, settings, CANVAS_BG) : drawingOf(run, at, settings, `${id}-`, undefined, CANVAS_BG),
      delay: at === run.count - 1 ? 1200 : at === 0 ? 800 : run.durations[at],
    }));
    const bytes = await encodeGif({ frames, ...size, background: CANVAS_BG });
    const file = `${id}-${view}.gif`;
    await writeFile(join(output, file), bytes);
    records.push({ file, example: id, source: example.source, view, answers, frames: run.count,
      ...size, bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") });
    console.log(`${file}: ${run.count} frames, ${Math.round(bytes.length / 1024)} KiB`);
  }
} finally { engine.dispose(); }
await writeFile(join(output, "manifest.json"), JSON.stringify({ generator: "npm run docs:gifs", records }, null, 2) + "\n");
