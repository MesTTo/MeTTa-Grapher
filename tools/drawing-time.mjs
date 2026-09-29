// Purpose: measure each phase of making and drawing a program (engine boot, recording, layout, the
//   worker codec, the graph lane, the block plan and the block lane) as the program grows, one JSON
//   row per program, so a cost model can be fitted across sizes rather than read off one example.
// Usage: node --expose-gc tools/drawing-time.mjs <checkout> [--repeats R] [--samples K] <program>...
//   where each program is a catalog id or a family `branches|depth|width:<from>..<to>`.
// Assumes: <checkout>/build holds compiled modules; nothing else is running in this process.
// Guarantees: a row names S semantic states, D drawings, graph nodes and block primitives per turn
//   (mean and max), SVG characters per sampled drawing, retained heap after collection, and for
//   each phase the minimum over R repeats of wall and CPU milliseconds. Per-drawing phases draw K
//   drawings spread evenly over the run, always including the first and the last, and fold every
//   drawing into a digest, so two builds compare on the same work.
// Fails when: a program reports diagnostics or cannot be drawn; the row is not written.
// Owns resources: one execution engine per repeat, disposed on every outcome.
// Decides: each family grows one quantity. branches:k searches the 2^k selections of k numbers
//   (examples/subset-sum.metta's program), depth:n is factorial n (examples/factorial.metta's rule),
//   width:n maps one call over an n-item list. K defaults to 120 drawings and R to 1.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  return Number(value);
};
const repeats = option("--repeats", 1), samples = option("--samples", 120);
const [checkout, ...programs] = args;
if (checkout === undefined || programs.length === 0) throw new Error("Usage: node --expose-gc tools/drawing-time.mjs <checkout> [--repeats R] [--samples K] <program>...");
const root = resolve(checkout);
const load = (path) => import(pathToFileURL(resolve(root, "build", path)).href);
const [{ open }, { reduceWorkspace }, run, { pack, unpack }, { DEFAULT_GRAPHER_SETTINGS: settings }] = await Promise.all([
  load("src/engine.js"), load("src/workspace/reduce.js"), load("src/workspace/run.js"),
  load("src/workspace/codec.js"), load("src/settings.js"),
]);

const NUMBERS = [3, 10, 17, 8, 5, 12, 7, 4];
const cons = (items) => items.reduceRight((tail, item) => `(:: ${item} ${tail})`, "()");
const FAMILIES = {
  branches: (k) => `${readFileSync(resolve(root, "examples/subset-sum.metta"), "utf8")
    .replace(/\(= \(task\) .*\)\n/, `(= (task) ${cons(NUMBERS.slice(0, k))})\n`)}`,
  depth: (n) => `(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact ${n})\n`,
  width: (n) => `!(map-atom (${Array.from({ length: n }, (_, i) => i + 1).join(" ")}) $x (* $x 2))\n`,
};

/** Every program named on the command line, families expanded, as [name, source]. */
function expand(name) {
  const family = /^(\w+):(\d+)\.\.(\d+)$/.exec(name);
  if (family === null) return [[name, readFileSync(resolve(root, "examples", `${name}.metta`), "utf8")]];
  const make = FAMILIES[family[1]];
  if (make === undefined) throw new RangeError(`no family ${family[1]}; the families are ${Object.keys(FAMILIES).join(", ")}`);
  const sizes = [];
  for (let size = Number(family[2]); size <= Number(family[3]); size++) sizes.push(size);
  return sizes.map((size) => [`${family[1]}:${size}`, make(size)]);
}

/** Wall and CPU milliseconds of one call, and its value. */
function timed(work) {
  const cpu = process.cpuUsage(), wall = performance.now();
  const value = work();
  const used = process.cpuUsage(cpu);
  return { value, wallMs: performance.now() - wall, cpuMs: (used.user + used.system) / 1000 };
}

/** K drawing indices spread evenly over D, including the first and the last. */
const spread = (count) => [...new Set(Array.from({ length: Math.min(samples, count) },
  (_, i) => Math.round(i * (count - 1) / Math.max(1, Math.min(samples, count) - 1))))];

const mean = (values) => values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;

for (const [name, source] of programs.flatMap(expand)) {
  const best = {};
  const keep = (phase, { wallMs, cpuMs }) => {
    const was = best[phase];
    best[phase] = was === undefined ? { wallMs, cpuMs } : { wallMs: Math.min(was.wallMs, wallMs), cpuMs: Math.min(was.cpuMs, cpuMs) };
  };
  let row = null;
  for (let repeat = 0; repeat < repeats; repeat++) {
    globalThis.gc?.();
    const cpu = process.cpuUsage(), wall = performance.now();
    const engine = await open();
    const booted = process.cpuUsage(cpu);
    keep("boot", { wallMs: performance.now() - wall, cpuMs: (booted.user + booted.system) / 1000 });
    let semantic, diagnostics = [];
    try {
      const recorded = timed(() => reduceWorkspace(engine, source, (messages) => { diagnostics = messages; }));
      keep("record", recorded);
      semantic = recorded.value;
    } finally { engine.dispose(); }
    if (diagnostics.length > 0) throw new Error(`${name}: ${diagnostics.join("; ")}`);
    const laid = timed(() => run.layoutOf(semantic, settings)); keep("layout", laid);
    const wire = timed(() => unpack(structuredClone(pack(laid.value)))); keep("codec", wire);
    const one = run.restoreRun(wire.value);
    const at = spread(one.count);
    const digest = createHash("sha256");
    let graphChars = 0, blockChars = 0;
    keep("graph", timed(() => { for (const i of at) { const svg = run.drawingOf(one, i, settings, name); graphChars += svg.length; digest.update(svg); } }));
    const plan = timed(() => run.blocksOf(one, settings)); keep("blockPlan", plan);
    keep("blocks", timed(() => { for (const i of at) { const svg = run.blockAt(one, i, settings); blockChars += svg.length; digest.update(svg); } }));
    globalThis.gc?.();
    const nodes = one.frames.map((frame) => frame.nodes.length);
    const primitives = plan.value.primitives.map((turn) => turn.length);
    row = { name, states: semantic.length, drawings: one.count, sampled: at.length,
      graphNodes: { mean: +mean(nodes).toFixed(1), max: Math.max(...nodes) },
      blockPrimitives: { mean: +mean(primitives).toFixed(1), max: Math.max(...primitives) },
      graphCharsPerDrawing: Math.round(graphChars / at.length), blockCharsPerDrawing: Math.round(blockChars / at.length),
      retainedMiB: +(process.memoryUsage().heapUsed / 2 ** 20).toFixed(1), digest: digest.digest("hex").slice(0, 16) };
  }
  const round = ({ wallMs, cpuMs }) => ({ wallMs: +wallMs.toFixed(1), cpuMs: +cpuMs.toFixed(1) });
  const phases = Object.fromEntries(Object.entries(best).map(([phase, value]) => [phase, round(value)]));
  const perDrawing = (phase) => +(best[phase].cpuMs / row.sampled).toFixed(3);
  console.log(JSON.stringify({ ...row, repeats, phases, graphCpuMsPerDrawing: perDrawing("graph"), blockCpuMsPerDrawing: perDrawing("blocks") }));
}
