// Purpose: say which kinds of step and mark the README's GIFs show between
//   them, each in the one lane its GIF draws, which kinds none shows, and the
//   catalog's lessons that would show the rest, chosen greedily for the most
//   kinds a step, so the README's GIFs can be held to every kind there is.
// Assumes: `npm run build` has compiled src/ and test/tour-kinds.ts, and
//   examples/readme.json lists the README's GIFs as { id, view } in order.
// Guarantees: a kind counts as shown by a GIF only where some step of its
//   lesson records it and the GIF's lane draws it there (test/tour-kinds.ts
//   shownIn); a lesson the workspace cannot lay out is listed with why and
//   offered for nothing. A pick's steps are printed beside it: the README's
//   GIFs draw ten frames a step within maxFrames, so a run of more than 36
//   steps is drawn faster than its own pace.
// Usage: node tools/readme-kinds.mjs [--json <path>]; it writes nothing else.
// Time: one recording and layout of each lesson, the catalog's few minutes.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG } from "../build/src/workspace/catalog.js";
import { shownIn, tourOf, universe } from "../build/test/tour-kinds.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readme = JSON.parse(readFileSync(join(root, "examples", "readme.json"), "utf8"));
const kinds = universe().filter(([, row]) => !("aside" in row) && !("absent" in row)).map(([name]) => name);

// Each lesson's kinds in each lane, and how many steps its run takes.
const lessons = new Map();
for (const lesson of CATALOG) {
  try {
    const tour = await tourOf(lesson.source);
    lessons.set(lesson.id, { steps: tour.frames.length, shown: shownIn(tour) });
  } catch (error) {
    lessons.set(lesson.id, { why: `does not lay out: ${error.message.split("\n")[0]}` });
  }
  process.stderr.write(".");
}
process.stderr.write("\n");

const covered = new Set();
for (const { id, view } of readme) {
  const measured = lessons.get(id);
  if (measured === undefined) throw new Error(`examples/readme.json names ${id}, which is not a lesson`);
  for (const kind of measured.shown?.[view] ?? []) covered.add(kind);
}
const missing = kinds.filter((kind) => !covered.has(kind));

// Greedy weighted set cover over the lessons' lanes: the most uncovered kinds
// a step first, each pick's kinds then counted as covered.
const picks = [];
const left = new Set(missing);
while (left.size > 0) {
  let best = null;
  for (const [id, measured] of lessons) {
    if (measured.shown === undefined) continue;
    for (const view of ["graph", "blocks"]) {
      const gains = [...measured.shown[view]].filter((kind) => left.has(kind));
      const score = gains.length / measured.steps;
      if (gains.length > 0 && (best === null || score > best.score)) best = { id, view, gains, score, steps: measured.steps };
    }
  }
  if (best === null) break;
  picks.push(best);
  for (const kind of best.gains) left.delete(kind);
}

console.log(`${kinds.length} kinds; the README's ${readme.length} GIFs show ${covered.size}.`);
for (const kind of missing) console.log(`  missing: ${kind}`);
console.log(`${picks.length} lessons would show ${missing.length - left.size} of them:`);
for (const { id, view, gains, steps } of picks) console.log(`  ${id} (${view}, ${steps} steps): ${gains.join("; ")}`);
for (const kind of left) console.log(`  no lesson short enough shows: ${kind}`);
const flag = process.argv.indexOf("--json");
if (flag >= 0) {
  const byLesson = Object.fromEntries([...lessons].map(([id, { steps, shown, why }]) =>
    [id, { steps, why, graph: shown === undefined ? undefined : [...shown.graph], blocks: shown === undefined ? undefined : [...shown.blocks] }]));
  writeFileSync(process.argv[flag + 1], JSON.stringify({ kinds, covered: [...covered], missing, picks, lessons: byLesson }, null, 2) + "\n");
}
