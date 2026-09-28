// Purpose: measure subtree lookup work and elapsed time as a block drawing grows.
// Assumes: the selected build directory contains the compiled drawing modules.
// Guarantees: every query's output contributes to the receipt; input key reads
// expose repeated full scans independently of host load.
// [source 2026-09-29T06:45:08+10:00: src/animation.ts: blockPlan queries each backing]
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const build = resolve(process.argv[2] ?? "build");
const [{ blockBindingDrawing }, { makePrimitive, pathKey, SITE_SETTINGS }] = await Promise.all([
  import(pathToFileURL(resolve(build, "src/binding-drawing.js")).href),
  import(pathToFileURL(resolve(build, "src/blocks.js")).href),
]);
for (const count of [16, 64, 256, 1024]) {
  let keyReads = 0;
  const cell = `stored:(record ${"payload,".repeat(32)})`;
  const primitives = Array.from({ length: count }, (_, index) => {
    const at = pathKey([cell, index]);
    return [
      makePrimitive({ kind: "path", key: `b:${at}`, tx: index * 20, ty: 0, w: 18, h: 16 }),
      makePrimitive({ kind: "text", key: `t:${at}`, text: String(index), x: index * 20 + 9, y: 8, size: SITE_SETTINGS.fontSize }),
      makePrimitive({ kind: "hit", key: `h:${at}`, x: index * 20, y: 0, w: 18, h: 16 }),
    ].map((primitive) => {
      const key = primitive.key;
      Object.defineProperty(primitive, "key", { enumerable: true, get() { keyReads++; return key; } });
      return Object.freeze(primitive);
    });
  }).flat();
  Object.freeze(primitives);
  let glyphs = 0;
  let originSum = 0;
  const start = performance.now();
  for (let index = 0; index < count; index++) {
    const drawing = blockBindingDrawing(primitives, cell, [index]);
    assert.ok(drawing);
    glyphs += drawing.ink.filter((primitive) => primitive.kind === "text").length;
    originSum += drawing.x;
  }
  const elapsedMs = performance.now() - start;
  assert.equal(glyphs, count);
  assert.equal(originSum, 10 * count * (count - 1) + 9 * count);
  console.log(JSON.stringify({ count, primitives: primitives.length, keyReads, elapsedMs, glyphs, originSum }));
}
