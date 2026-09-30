/**
 * Purpose: require exact reservations for examples whose room repeats under
 *   changed clock and seed inputs, and no reserved room for the rest; compare
 *   service history under fixed external inputs for every catalog lesson.
 * Owns resources: every engine booted here is disposed however its test ends.
 * [source 2026-09-29T01:04:43+10:00: test/example-boxes.test.ts engine.dispose in each finally]
 * Guarded by: tests run sequentially because withRoomInput temporarily owns
 *   Date.now and MeTTa.boot. Lazy measurements retain only room dimensions.
 * [source 2026-09-30T01:23:57+10:00: measurement/catalogHistories below and test/example-rooms.ts]
 * Guarantees: the focused thin-forms regression measures its room alone,
 *   inside and after both complete catalog orders under identical inputs.
 *   Its room alone is Graph 909x455 and Blocks 785x493: 2042b0d measured
 *   Blocks 678x409 before block-room's rooms reached it, and integrating the
 *   two at 1faeb70 gives 785x493 [measured 2026-09-30T20:40:02+10:00:
 *   ai-tmp/ai-probe-room.mjs in wt-perf over 2042b0d, 06b53ef, 1faeb70 and
 *   8d5bc28, built in wt-value-grows/ai-battery-0].
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import { open } from "../src/engine.js";
import { MeTTa } from "tsmetta";
import { atomKey } from "../src/canonical.js";
import { engineService } from "../src/workspace/service.js";
import { CATALOG, reservedBox, type Lesson } from "../src/workspace/catalog.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { boxesOf, restoreRun, type Boxes } from "../src/workspace/run.js";
import { measureRooms, roomAt, ROOM_INPUTS, withRoomInput } from "./example-rooms.js";

const measurements = new Map<string, ReturnType<typeof measureRooms>>();
function measurement(lesson: Lesson): ReturnType<typeof measureRooms> {
  let result = measurements.get(lesson.id);
  if (result === undefined) {
    result = measureRooms(lesson.source);
    measurements.set(lesson.id, result);
  }
  return result;
}

const thinForms = CATALOG.find(({ id }) => id === "stdlib-thin-forms")!;
interface History {
  readonly direction: string;
  readonly order: readonly number[];
  readonly rooms: readonly Boxes[];
  readonly afterThinForms: Boxes;
}
let histories: Promise<readonly History[]> | undefined;

/** One source under the same external inputs, isolating service history from time and chance. */
async function measured(service: ReturnType<typeof engineService>, source: string): Promise<Boxes> {
  return withRoomInput(ROOM_INPUTS[0], async () =>
    boxesOf(restoreRun((await service.reduce(source, DEFAULT_GRAPHER_SETTINGS)).layout), DEFAULT_GRAPHER_SETTINGS));
}

/**
 * Share complete histories between the catalog and focused regression checks.
 * Time: 2(n + 1) reductions and layouts, n = catalog lessons. Space: 2(n + 1)
 * room pairs, plus one live reduction and layout; no completed runs are kept.
 */
function catalogHistories(): Promise<readonly History[]> {
  return histories ??= (async () => {
    const result: History[] = [];
    const forward = CATALOG.map((_, index) => index);
    for (const [direction, order] of [["forward", forward], ["reverse", [...forward].reverse()]] as const) {
      const engine = await open();
      try {
        const service = engineService(engine), rooms: Boxes[] = [];
        for (const index of order) rooms.push(await measured(service, CATALOG[index]!.source));
        const afterThinForms = await measured(service, thinForms.source);
        result.push({ direction, order, rooms, afterThinForms });
      } finally { engine.dispose(); }
    }
    return result;
  })();
}

test("every example reserves its reproducible room or no room when external inputs change its size", async () => {
  const recorded = JSON.parse(readFileSync(new URL("../../examples/boxes.json", import.meta.url), "utf8")) as { id: string }[];
  const reserved: string[] = [];
  for (const lesson of CATALOG) {
    const { samples, reservation } = await measurement(lesson);
    if (reservation !== undefined) reserved.push(lesson.id);
    assert.deepEqual(lesson.boxes, reservation, `${lesson.id}'s reservation differs under the recorded input perturbation: run npm run record`);
    for (const view of ["graph", "blocks"] as const) {
      assert.deepEqual(reservedBox(lesson.source, view), reservation?.[view], `${lesson.id}: ${view}`);
      for (const sample of samples) assert.ok(Object.values(sample[view]).every((side) => Number.isFinite(side) && side > 0), `${lesson.id}: ${view}`);
    }
  }
  assert.deepEqual(recorded.map(({ id }) => id), reserved);
});

// The service gives each program its own engine, including counters and reader
// registrations. A recorded room must therefore survive any service history.
// Both sweeps also compare externally variable programs under identical inputs.
test("an example's room does not depend on what the engine ran before it", async (t) => {
  const alone: Boxes[] = [];
  for (const lesson of CATALOG) alone.push((await measurement(lesson)).samples[0]);
  for (const { direction, order, rooms } of await catalogHistories()) {
    for (const [at, index] of order.entries()) await t.test(`${direction}: ${CATALOG[index]!.id}`, async () => {
      const lesson = CATALOG[index]!, actual = rooms[at]!;
      if ((await measurement(lesson)).reservation === undefined) {
        for (const view of ["graph", "blocks"] as const) {
          assert.equal(reservedBox(lesson.source, view), undefined, `${lesson.id}: ${view}`);
          assert.ok(Object.values(actual[view]).every((side) => Number.isFinite(side) && side > 0), `${lesson.id}: ${view}`);
        }
      }
      const before = order.slice(0, at).map((earlier) => CATALOG[earlier]!.id).join(", ") || "nothing";
      assert.deepEqual(actual, alone[index], `${lesson.id} after ${before}`);
    });
  }
});

test("stdlib-thin-forms has the same room alone and after each complete catalog history", async (t) => {
  const { samples, reservation } = await measurement(thinForms);
  assert.deepEqual(samples[0], { graph: { width: 909, height: 455 }, blocks: { width: 785, height: 493 } });
  assert.equal(reservation, undefined, "elapsed time changes a visible value's width");
  t.diagnostic(`alone: ${JSON.stringify(samples[0])}`);
  for (const { direction, order, rooms, afterThinForms } of await catalogHistories()) {
    const at = order.findIndex(index => CATALOG[index]!.id === thinForms.id);
    assert.deepEqual(rooms[at], samples[0], `${thinForms.id} inside the ${direction} catalog`);
    assert.deepEqual(afterThinForms, samples[0], `${thinForms.id} after the complete ${direction} catalog`);
    t.diagnostic(`after ${direction} catalog (${order.length} lessons): ${JSON.stringify(afterThinForms)}`);
  }
});

test("clock and seed perturbations reach each engine and restore their controls after success and failure", async () => {
  const originalBoot = MeTTa.boot, originalClock = Date.now;
  const source = CATALOG.find(({ id }) => id === "stdlib-the-clock-and-the-command-line")!.source;
  assert.deepEqual(await roomAt(source, ROOM_INPUTS[0]), await roomAt(source, ROOM_INPUTS[0]));
  // A changing value can still fit the same room; effect spelling is no veto.
  assert.ok((await measureRooms("!(> (current-time) 1700000000.0)")).reservation);
  const draws = async (input: (typeof ROOM_INPUTS)[number], program: string) => withRoomInput(input, async () => {
    const engine = await open();
    try {
      const { layout, diagnostics } = await engineService(engine).reduce(program);
      assert.deepEqual(diagnostics, []);
      return layout.semantic.at(-1)!.collected.map(({ atom }) => atomKey(atom));
    }
    finally { engine.dispose(); }
  });
  for (const program of ["!(random-int 0 1000000000)", "!(current-time)", "!(elapsed (+ 1 2))"]) {
    const firstDraw = await draws(ROOM_INPUTS[0], program);
    assert.deepEqual(await draws(ROOM_INPUTS[0], program), firstDraw);
    assert.notDeepEqual(await draws(ROOM_INPUTS[1], program), firstDraw);
  }
  assert.equal((await measurement(thinForms)).reservation, undefined,
    "elapsed seconds are visible during the run even when its final answer discards them");
  assert.equal(MeTTa.boot, originalBoot);
  assert.equal(Date.now, originalClock);
  await assert.rejects(roomAt("!(", ROOM_INPUTS[1]));
  assert.equal(MeTTa.boot, originalBoot);
  assert.equal(Date.now, originalClock);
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
