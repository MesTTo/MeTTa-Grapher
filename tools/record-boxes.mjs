// Purpose: reserve rooms only when two recordings under different clocks and
//   random seeds give identical Graph and Blocks dimensions; list the other
//   lessons and measured rooms in examples/README.md.
// Assumes: npm run build has compiled test/example-rooms.ts and src/.
// Guarantees: every lesson is measured, its source is unchanged, and every
//   reservation belongs to that source's digest. Both artifacts are written
//   only after all measurements succeed and only when their text changes.
// [source 2026-09-29T03:18:10+10:00: test/example-boxes.test.ts repeats the
//   perturbation and asserts the exact reservation partition]
// Owns resources: measureRooms owns and disposes its engines and temporary
//   external-input controls; this module retains only measured dimensions.
// [source 2026-09-29T03:18:10+10:00: test/example-rooms.ts roomAt]

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { digest, readExamples } from "./examples.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { measureRooms, ROOM_INPUTS } = await import(pathToFileURL(join(root, "build", "test", "example-rooms.js")).href);
const boxes = [];
const variable = [];
for (const one of readExamples(root)) {
  try {
    const { samples, reservation } = await measureRooms(one.source);
    if (reservation !== undefined) boxes.push({ id: one.id, sha256: digest(one.source), ...reservation });
    else variable.push(`| [${one.title}](${one.id}.metta) | ${samples.map((rooms) => `${rooms.graph.width} × ${rooms.graph.height}`).join(" → ")} | ${samples.map((rooms) => `${rooms.blocks.width} × ${rooms.blocks.height}`).join(" → ")} |`);
  } catch (error) {
    throw new Error(`examples/${one.id}.metta did not record: ${error.message}`, { cause: error });
  }
}
const readme = readFileSync(join(root, "examples", "README.md"), "utf8");
const marker = /<!-- rooms:start -->[\s\S]*?<!-- rooms:end -->/;
if (!marker.test(readme)) throw new Error("examples/README.md has no room table markers");
const table = [
  "<!-- rooms:start -->", "",
  `Measured inputs: ${ROOM_INPUTS.map(({ now, tickMs, seed }) => `Date.now starts at ${now}, advances ${tickMs} ms per read, random seed = ${seed}`).join("; ")}.`, "",
  "| Lesson without a reservation | Graph, first input → second input | Blocks, first input → second input |",
  "|---|---|---|", ...variable, "", "<!-- rooms:end -->",
].join("\n");
for (const [file, text] of [
  ["boxes.json", `${JSON.stringify(boxes, null, 2)}\n`],
  ["README.md", readme.replace(marker, () => table)],
]) {
  const target = join(root, "examples", file);
  if (!existsSync(target) || readFileSync(target, "utf8") !== text) {
    writeFileSync(target, text);
    console.log(`rewrote examples/${file}`);
  } else console.log(`unchanged examples/${file}`);
}
console.log(`${boxes.length} reproducible rooms reserved; ${variable.length} lessons placed with their runs`);
