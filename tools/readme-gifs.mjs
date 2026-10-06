// Purpose: export the README demonstrations from live catalog evaluations.
// Owns resources: one TSMeTTa engine per example, disposed once its run is laid
//   out, even if that fails.
// Guarantees: GIFs use the workspace renderer and every frame of each run, set
//   in the bundled faces by resvg; the key to the graph view is written with
//   its text outlined in those faces, so GitHub's image of it draws them.
// [tested 2026-09-26T22:04:34+10:00: npm run docs:check, decoding every docs/media GIF against
//   the manifest this wrote]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open, text } from "../build/src/engine.js";
import { engineHeads, readerTokens } from "../build/src/analysis.js";
import { learnHeads, learnTokens, CANVAS_BG } from "../build/src/color.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../build/src/settings.js";
import { encodeGif } from "../build/src/raster.js";
import { legendSvg } from "../build/src/legend.js";
import { outlined } from "../build/src/fonts-node.js";
import { CATALOG, README_GIFS } from "../build/src/workspace/catalog.js";
import { reduceWorkspace } from "../build/src/workspace/reduce.js";
import { animationOf, runOf } from "../build/src/workspace/run.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, "docs", "media");
await mkdir(output, { recursive: true });
const previous = JSON.parse(await readFile(join(output, "manifest.json"), "utf8"));
// One engine and one run for each example, as the workspace gives each program
// its own: src/workspace/reduce.ts runs a document in its engine's root space
// and keeps its effects. Run in one engine after one another, factorial's
// block view ran over two copies of its equation and answered 6 sixteen times,
// and the tour, whose program writes a setting into &mettagrapher, could not
// be drawn a second time. The view is the independent axis: both of an
// example's exports draw its one run.
const settings = { ...DEFAULT_GRAPHER_SETTINGS, framesPerStep: 10, morphMs: 500, holdMs: 180 };
const records = [];
// The README's GIFs, a lesson's views kept together where one follows another,
// so a lesson drawn in both is one run under one heading.
const byId = new Map(CATALOG.map((lesson) => [lesson.id, lesson]));
const groups = [];
for (const { id, view } of README_GIFS) {
  const last = groups.at(-1);
  if (last !== undefined && last.example.id === id) last.views.push(view);
  else groups.push({ example: byId.get(id), views: [view] });
}
for (const { example, views } of groups) {
  const { id } = example;
  const engine = await open();
  let run, answers;
  try {
    learnHeads(engineHeads(engine));
    learnTokens(readerTokens(engine));
    const semantic = reduceWorkspace(engine, example.source, (refusals) => assert.deepEqual(refusals, []));
    answers = semantic.at(-1).collected.map(({ atom }) => text(atom));
    run = runOf(semantic, settings, 720);
  } finally { engine.dispose(); }
  for (const view of views) {
    const animation = animationOf(run, view, settings, { background: CANVAS_BG, idPrefix: `${id}-` });
    // The opening and the answer are held longer than the run holds them, so a
    // reader sees the program before it moves and the answer before it loops.
    const frames = animation.frames.map((frame, at) => ({
      ...frame,
      delay: at === animation.frames.length - 1 ? 1200 : at === 0 ? 800 : frame.delay,
    }));
    const bytes = await encodeGif({ ...animation, frames });
    const file = `${id}-${view}.gif`;
    await writeFile(join(output, file), bytes);
    records.push({ file, example: id, source: example.source, view, answers, frames: animation.frames.length,
      width: animation.width, height: animation.height, bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") });
    console.log(`${file}: ${animation.frames.length} frames, ${Math.round(bytes.length / 1024)} KiB`);
  }
}
await writeFile(join(output, "manifest.json"), JSON.stringify({ generator: "npm run docs:gifs", records }, null, 2) + "\n");
// The key to the graph view, drawn by the graph view's own writers, its text
// outlined in the faces it is set in so GitHub's image of it draws them.
await writeFile(join(output, "legend.svg"), await outlined(legendSvg()));
const readmePath = join(root, "README.md");
const readme = await readFile(readmePath, "utf8");
const start = "<!-- examples:start -->", end = "<!-- examples:end -->";
assert.ok(readme.includes(start) && readme.includes(end), "README needs its generated example boundaries");
const examples = groups.map(({ example, views }) => `### [${example.title}](examples/${example.id}.metta)\n\n${example.shows}\n\n` +
  views.map((view) => `![${example.title}, ${view} view](docs/media/${example.id}-${view}.gif)`).join("\n\n")).join("\n\n");
await writeFile(readmePath, readme.slice(0, readme.indexOf(start) + start.length) + "\n\n" + examples + "\n\n" + readme.slice(readme.indexOf(end)));
// Retire only files named by the previous generator manifest.
for (const { file } of previous.records) {
  assert.match(file, /^[a-z0-9-]+\.gif$/);
  if (!records.some((record) => record.file === file)) await rm(join(output, file), { force: true });
}
