// Purpose: measure candidate-grid and persistent-extent placement on identical inputs.
// Assumes: the selected build contains placement.js and its compactest function.
// Guarantees: each receipt includes the selected anchor and obstacle-coordinate reads.
// [source 2026-09-29T11:05:42+10:00: src/placement.ts:compactest]
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = await readFile(resolve(process.argv[2] ?? "build", "src/placement.js"), "utf8");
// The benchmark exposes the same private function in old and current builds.
const { measuredCompactest, place } = await import(`data:text/javascript;base64,${Buffer.from(`${source}\nexport { compactest as measuredCompactest };`).toString("base64")}`);
const cases = [8, 16, 32, 64, 128].map(count => ({
  id: `diagonal-${count}`,
  target: [count / 2, count / 2], scale: [800, 372], within: [-1, -1, count + 1, count + 1],
  boxes: Array.from({ length: count }, (_, index) => [index, index, index + .4, index + .4]),
  extents: Array.from({ length: 4 }, (_, frame) => [frame, [-.25, -.25, .25, .25]]),
  contents: Array.from({ length: 4 }, (_, frame) => [frame, [0, 0, count, count]]),
  room: { size: [800, 372], pad: [36, 58] },
  expected: [count / 2, count / 2],
}));
if (process.argv[3]) cases.push({ id: process.argv[3], ...JSON.parse(await readFile(process.argv[3], "utf8")) });
for (const row of cases) {
  let coordinateReads = 0;
  const boxes = row.boxes.map(box => box.slice());
  // Getters belong to the actual arrays passed to the placement function.
  for (const [index, box] of boxes.entries()) for (let axis = 0; axis < 4; axis++) {
    const value = row.boxes[index][axis];
    Object.defineProperty(box, axis, { get() { coordinateReads++; return value; } });
  }
  const start = performance.now();
  const point = measuredCompactest(row.target, row.boxes, row.scale, row.within,
    new Map(row.extents), new Map(row.contents), row.room);
  const elapsedMs = performance.now() - start;
  assert.deepEqual(measuredCompactest(row.target, boxes, row.scale, row.within,
    new Map(row.extents), new Map(row.contents), row.room), point);
  if (row.expected) assert.deepEqual(point, row.expected);
  console.log(JSON.stringify({ id: row.id, boxes: boxes.length, frames: row.extents.length, coordinateReads, elapsedMs, point }));
}

// Vary the number of independent shapes and the duration of each unchanged
// shape separately. Clear targets isolate obstacle construction from search.
for (const count of [32, 64, 128]) for (const frames of [16, 64, 256]) {
  let coordinateReads = 0;
  const occupants = Array.from({ length: count }, (_, index) => ({
    key: `o${index}`, target: { of: null, at: [index * 20, 0] },
    extents: new Map(Array.from({ length: frames }, (_, frame) => {
      const extent = [-2, -2, 2, 2];
      extent.forEach((value, axis) => Object.defineProperty(extent, axis, { get() { coordinateReads++; return value; } }));
      return [frame, extent];
    })),
  }));
  const start = performance.now();
  const anchors = place(occupants, 1, [800, 372]);
  const elapsedMs = performance.now() - start;
  assert.deepEqual([...anchors.values()], occupants.map(one => one.target.at));
  console.log(JSON.stringify({ id: `lifetimes-${count}-${frames}`, occupants: count, frames, coordinateReads, elapsedMs }));
}

if (process.argv[4]) {
  const placements = JSON.parse(await readFile(process.argv[4], "utf8"));
  for (const [index, row] of placements.entries()) {
    const occupants = row.occupants.map(one => ({ ...one, extents: new Map(one.extents) }));
    const start = performance.now();
    const anchors = place(occupants, row.gap, row.scale, new Map(), row.room);
    assert.deepEqual([...anchors], row.anchors);
    console.log(JSON.stringify({ id: `captured-${index}`, occupants: occupants.length,
      frames: occupants.reduce((sum, one) => sum + one.extents.size, 0), elapsedMs: performance.now() - start }));
  }
}
