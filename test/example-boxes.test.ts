/**
 * Purpose: hold every example's reserved room to the room its run takes, so the
 *   workspace lays an example out where it will stay before the example runs.
 * Owns resources: every engine booted here is disposed however its test ends.
 * [source 2026-09-29T01:04:43+10:00: test/example-boxes.test.ts engine.dispose in each finally]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { engineService } from "../src/workspace/service.js";
import { CATALOG, reservedBox } from "../src/workspace/catalog.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { boxesOf, restoreRun, type Boxes } from "../src/workspace/run.js";
import { exampleTodo } from "./catalog-pending.js";

/** What the worker's reduce and the page's restoreRun make of one source, in each view. */
async function measured(service: ReturnType<typeof engineService>, source: string): Promise<Boxes> {
  return boxesOf(restoreRun((await service.reduce(source, DEFAULT_GRAPHER_SETTINGS)).layout), DEFAULT_GRAPHER_SETTINGS);
}

test("every example reserves the room its drawing takes in each view", async () => {
  const engine = await open();
  try {
    const service = engineService(engine);
    for (const lesson of CATALOG) {
      assert.ok(lesson.boxes !== undefined, `${lesson.id} has no recorded boxes: run npm run record`);
      assert.deepEqual(lesson.boxes, await measured(service, lesson.source), `${lesson.id}'s recorded boxes are stale: run npm run record`);
    }
  } finally { engine.dispose(); }
});

// A page's worker runs all its programs in one engine, in whatever order the
// page asks for them, so a room recorded once holds only if no program's room
// depends on what ran before it. test/catalog.test.ts runs cases both ways and
// holds their answers; this holds the examples' rooms, including examples
// that register reader tokens. reduceWorkspace restores the reader classes
// as well as the spaces between programs.
test("an example's room does not depend on what the engine ran before it", async (t) => {
  const alone: Boxes[] = [];
  for (const lesson of CATALOG) {
    const engine = await open();
    try { alone.push(await measured(engineService(engine), lesson.source)); } finally { engine.dispose(); }
  }
  const forward = CATALOG.map((_, index) => index);
  for (const [direction, order] of [["forward", forward], ["reverse", [...forward].reverse()]] as const) {
    const engine = await open();
    try {
      const service = engineService(engine);
      for (const [at, index] of order.entries()) await t.test(`${direction}: ${CATALOG[index]!.id}`, { todo: exampleTodo(CATALOG[index]!.id, `rooms-${direction}`) }, async () => {
        const before = order.slice(0, at).map((earlier) => CATALOG[earlier]!.id).join(", ") || "nothing";
        assert.deepEqual(await measured(service, CATALOG[index]!.source), alone[index], `${CATALOG[index]!.id} after ${before}`);
      });
    } finally { engine.dispose(); }
  }
});

test("a reserved room belongs to the exact source it was recorded from", () => {
  const sources = new Set(CATALOG.map((lesson) => lesson.source));
  for (const lesson of CATALOG) {
    assert.deepEqual(reservedBox(lesson.source, "graph"), lesson.boxes?.graph, lesson.id);
    assert.deepEqual(reservedBox(lesson.source, "blocks"), lesson.boxes?.blocks, lesson.id);
  }
  fc.assert(fc.property(
    fc.constantFrom(...CATALOG), fc.nat(), fc.string({ minLength: 1 }), fc.constantFrom("graph" as const, "blocks" as const),
    (lesson, at, typed, view) => {
      const cut = at % (lesson.source.length + 1);
      const edited = lesson.source.slice(0, cut) + typed + lesson.source.slice(cut);
      if (!sources.has(edited)) assert.equal(reservedBox(edited, view), undefined, `${lesson.id} edited at ${cut}`);
    },
  ), { seed: 2828, numRuns: 500 });
});
