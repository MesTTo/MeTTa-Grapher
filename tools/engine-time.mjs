// Purpose: measure engine crossings for the eight workspace catalog programs.
// Assumes: the selected build directory contains the compiled workspace modules.
// Owns resources: the metadata engine and temporary method instrumentation,
// released even when a catalog program fails; the service owns run engines.
// [source 2026-09-28T22:43:59+10:00: photograph-dominates record measurement,
// ai-tmp/wt-survey/ai-tmp/ai-probe-survey-read-census.mjs]
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const build = resolve(process.argv[2] ?? "build");
const fromBuild = (path) => import(pathToFileURL(resolve(build, path)).href);
const [{ open }, { engineService }, { CATALOG }] = await Promise.all([
  fromBuild("src/engine.js"), fromBuild("src/workspace/service.js"), fromBuild("src/workspace/catalog.js"),
]);
const bootStart = performance.now();
const engine = await open();
const coldBootMs = performance.now() - bootStart;
const restore = [];
try {
  const service = engineService(engine);
  service.ready();
  const table = new Map();
  const callerOf = (depth) => new Error().stack.split("\n").slice(3, 3 + depth)
    .map((line) => line.trim().replace(/^at /, "").replace(/ \(file:.*\/build\/src\//, "@")
      .replace(/:\d+:\d+\)$/, "").replace(/\.js/, "")).join(" < ");
  for (const [target, name, depth] of [
    [Object.getPrototypeOf(engine), "runOne", 3], [Object.getPrototypeOf(engine), "evalStatus", 2],
    [Object.getPrototypeOf(engine), "trace", 2], [Object.getPrototypeOf(engine), "runStatus", 2],
    [Object.getPrototypeOf(engine.engine), "start", 2],
  ]) {
    const original = target[name];
    restore.push(() => { target[name] = original; });
    target[name] = function(...args) {
      const key = `${name} from ${callerOf(depth)}`;
      const start = performance.now();
      try { return original.apply(this, args); }
      finally {
        const row = table.get(key) ?? { calls: 0, ms: 0 };
        row.calls += 1;
        row.ms += performance.now() - start;
        table.set(key, row);
      }
    };
  }
  const boots = [];
  const originalBoot = engine.constructor.boot;
  restore.push(() => { engine.constructor.boot = originalBoot; });
  engine.constructor.boot = async function(...args) {
    const start = performance.now();
    try { return await originalBoot.apply(this, args); }
    finally { boots.push(performance.now() - start); }
  };
  const start = performance.now();
  // The original census covers the introductory workspace, whose lessons now
  // carry opening=true; older builds predate that field and contain only eight.
  const examples = CATALOG.some(example => example.opening === true)
    ? CATALOG.filter(example => example.opening === true) : CATALOG;
  for (const example of examples) {
    const before = performance.now();
    await service.reduce(example.source);
    console.log(JSON.stringify({ example: example.title, ms: performance.now() - before }));
  }
  const totalMs = performance.now() - start;
  const rows = [...table].map(([caller, row]) => ({ caller, ...row })).sort((a, b) => b.ms - a.ms);
  // This retains the original census definition: nested instrumented doors can
  // overlap, so accountedMs is attribution time and is not elapsed CPU time.
  console.log(JSON.stringify({ coldBootMs, programBootMs: boots, totalMs, accountedMs: rows.reduce((n, row) => n + row.ms, 0), rows }));
} finally {
  for (const release of restore.reverse()) release();
  engine.dispose();
}
