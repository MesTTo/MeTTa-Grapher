// Purpose: measure every catalog turn in both shipped whole-run cameras.
// Assumes: argv[2] is a built checkout and argv[3] is the JSON output path.
// Usage: node --expose-gc tools/drawing-occupancy.mjs <checkout> <output.json> [example-id]
// Guarantees: every settled turn is retained, including empty turns; output is
//   checkpointed after each example so an interrupted run has visible coverage.
// Fails when: a selected example cannot execute or draw, or an id is unknown.
// Owns resources: the metadata engine is disposed after each service reduction;
//   engineService owns its execution engine and withRoomInput restores the mocks
//   [source 2026-09-30T00:42:00+10:00: src/workspace/service.ts recordedReduction;
//   test/example-rooms.ts withRoomInput].
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = resolve(process.argv[2]);
const from = (path) => import(pathToFileURL(resolve(root, path)).href);
const { readExamples } = await from('tools/examples.mjs');
const { open } = await from('build/src/engine.js');
const { engineService } = await from('build/src/workspace/service.js');
const { withRoomInput, ROOM_INPUTS } = await from('build/test/example-rooms.js');
const { restoreRun, blocksOf } = await from('build/src/workspace/run.js');
const { blockSceneAt, blockDrawingAt } = await from('build/src/animation.js');
const { pathBounds } = await from('build/src/blocks.js');
const { extentOf } = await from('build/src/stage.js');
const { STAGE_WIDTH, STAGE_HEIGHT } = await from('build/src/field.js');
const { DEFAULT_GRAPHER_SETTINGS: settings } = await from('build/src/settings.js');
const union = (a, b) => a === null ? b : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const rect = (r) => [r.x, r.y, r.x + r.width, r.y + r.height];
const median = (xs) => { if (xs.length === 0) return 0; const ys = [...xs].sort((a, b) => a - b); const at = Math.floor(ys.length / 2); return ys.length % 2 ? ys[at] : (ys[at - 1] + ys[at]) / 2; };
const occupancy = (span, scale, room, pixels) => {
  const fit = Math.min(pixels[0] / room[0], pixels[1] / room[1]);
  const width = span === null ? 0 : (span[2] - span[0]) * scale * fit / pixels[0];
  const height = span === null ? 0 : (span[3] - span[1]) * scale * fit / pixels[1];
  return { width, height, area: width * height };
};
const lessons = readExamples(root).filter(one => process.argv[4] === undefined || one.id === process.argv[4]);
if (lessons.length === 0) throw new Error(`No catalog example matches ${process.argv[4]}`);
const rows = [];
// Time: semantic execution and both layouts, then one geometry pass per turn.
// Space: retained output for all measured turns, plus one live program's layouts.
for (const lesson of lessons) {
  // Metadata reflection preloads libraries, so it must use the service's separate
  // engine. Reflecting on the execution engine changes the stored forms drawn by
  // imports [measured 2026-09-30T00:39:43+10:00: ai-tmp/ai-measurement-path.json].
  const { layout } = await withRoomInput(ROOM_INPUTS[0], async () => {
    const engine = await open();
    try { return await engineService(engine).reduce(lesson.source, settings); }
    finally { engine.dispose(); }
  });
  const run = restoreRun(layout), plan = blocksOf(run, settings), semantic = run.semantic;
  const graphRoom = [run.frames[0]?.stage?.width ?? STAGE_WIDTH, run.frames[0]?.stage?.height ?? STAGE_HEIGHT];
  const blockRoom = [plan.canvas[2], plan.canvas[3]];
  const turns = [];
  for (let index = 0; index < semantic.length; index++) {
    const frame = run.frames[index];
    let graph = null, graphInk = null;
    for (const node of frame.nodes) { const b = extentOf(node); graphInk = union(graphInk, [b[0], b[2], b[1], b[3]]); }
    graph = graphInk;
    for (const region of frame.regions ?? []) graph = union(graph, rect(region));
    const sample = index === 0 ? null : { index, amount: 1, duration: 0 };
    const scene = blockSceneAt(plan, sample, 'run');
    let blocks = null, blockInk = null;
    let glyphSize = null;
    blockDrawingAt(plan, sample, 'none', primitives => {
      for (const p of primitives) {
        if (p.opacity <= .02 || p.kind === 'hit') continue;
        if (p.kind === 'path' && p.dataPath !== null) blockInk = union(blockInk, pathBounds(p));
        if (p.kind === 'text') glyphSize = glyphSize === null ? p.size : Math.min(glyphSize, p.size);
      }
    }, 'run');
    blocks = blockInk;
    for (const region of scene.regions) if ((region.opacity ?? 1) > .02) blocks = union(blocks, rect(region));
    const graphScale = frame.still.scale, blockScale = scene.camera[0];
    turns.push({ index, label: semantic[index].label ?? null, frontier: semantic[index].frontier.map(String),
      graph: { span: graph, ink: graphInk, scale: graphScale, ...occupancy(graph, graphScale, graphRoom, [run.width, run.height]) },
      blocks: { span: blocks, ink: blockInk, scale: blockScale, glyphSize, ...occupancy(blocks, blockScale, blockRoom, [plan.width, plan.height]) },
      exportScale: plan.stageWidth / plan.views[index][2] });
  }
  const summaries = {};
  for (const lane of ['graph', 'blocks']) {
    const nonempty = turns.filter(t => t[lane].span !== null);
    let all = null;
    for (const t of nonempty) all = union(all, t[lane].span);
    const witness = all === null ? [] : all.map((edge, axis) => nonempty.find(t => t[lane].span[axis] === edge)?.index);
    summaries[lane] = { median: Object.fromEntries(['width', 'height', 'area'].map(k => [k, median(nonempty.map(t => t[lane][k]))])),
      min: nonempty.length === 0 ? null : nonempty.reduce((a, b) => a[lane].area < b[lane].area ? a : b).index,
      union: all, witness };
  }
  rows.push({ id: lesson.id, title: lesson.title, count: semantic.length, graphRoom, blockRoom,
    graphPixels: [run.width, run.height], blockPixels: [plan.width, plan.height], blockStageScale: plan.scale,
    whole: plan.whole, summaries, turns });
  writeFileSync(process.argv[3], JSON.stringify({ measured: new Date().toISOString(), root,
    measurement: 'SVG viewport pixels with default xMidYMid meet', input: ROOM_INPUTS[0], rows }, null, 2) + '\n');
  console.log(JSON.stringify({ id: lesson.id, turns: turns.length, graph: summaries.graph.median.area, blocks: summaries.blocks.median.area, blocksRoom: blockRoom }));
  globalThis.gc?.();
}
