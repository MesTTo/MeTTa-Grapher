/**
 * Purpose: measure an example's Graph and Blocks rooms under two clock
 *   schedules and random seeds before permitting a source-digest reservation.
 * Owns resources: each measurement boots and disposes its own service engine;
 *   temporary Date.now and MeTTa.boot mocks are restored on success and error,
 *   and their histories release the completed engines and clock samples.
 * [tested 2026-09-29T12:14:42+10:00: test/room-inputs.test.ts,
 *   ai-battery-1/ai-tmp/ai-room-regression-152-after-test.log]
 * Guarded by: callers await measurements sequentially; Node isolates test
 *   files and tools/record-fixtures.mjs isolates recorder modules by process.
 * [source 2026-09-29T03:18:10+10:00: measureRooms below and tools/record-fixtures.mjs recordAll]
 * Decides: reservations require exact room equality at both ROOM_INPUTS.
 *   This is a measured regression contract over those inputs, not a proof of
 *   equality for every possible clock, seed or external resource.
 * [source 2026-09-29T03:18:10+10:00: examples/README.md reproducibility rule]
 */
import { mock } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { MeTTa } from "tsmetta";
import { open } from "../src/engine.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { engineService } from "../src/workspace/service.js";
import { boxesOf, restoreRun, type Boxes } from "../src/workspace/run.js";

export interface RoomInput {
  readonly now: number;
  readonly tickMs: number;
  readonly seed: number;
}

/**
 * Whole and fractional seconds expose timestamp widths; a ticking clock also
 * exposes durations, which two frozen clocks would both report as zero.
 * [source 2026-09-29T20:49:14+10:00: tsmetta@0.0.1-alpha.2
 * _runtime/engine/metta/runtime.pl:metta_elapsed reads get_time twice]
 * [measured 2026-09-29T21:38:54+10:00: ai-battery-0/ai-tmp/
 * ai-thin-room-203.json, thin-forms rooms 909x455 and 975x488, no reservation]
 */
export const ROOM_INPUTS = [
  { now: 1800000000123, tickMs: 0, seed: 1 },
  { now: 1800000000000, tickMs: 1, seed: 2 },
] as const satisfies readonly RoomInput[];

/**
 * The production service under one explicit external input, with source intact.
 * Seeding every boot also reaches a service that boots a fresh engine per run.
 * A seed belongs inside each native engine, not on the host that creates it.
 * The published engine_context seam installs this scope around every held
 * goal, including the persistent home used by synchronous queries. The scope
 * saves and restores SWI's generator as the engine's with-seed does.
 * [source 2026-09-29T03:26:46+10:00: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/ext_points.pl engine_context/1 and
 *   _runtime/engine/metta/control.pl metta_host_hold and metta_with_seed]
 */
export async function withRoomInput<T>(input: RoomInput, body: () => Promise<T>): Promise<T> {
  const originalBoot = MeTTa.boot.bind(MeTTa);
  let clockReads = 0;
  const clock = mock.method(Date, "now", () => input.now + clockReads++ * input.tickMs);
  const boot = mock.method(MeTTa, "boot", async (...args: Parameters<typeof MeTTa.boot>) => {
    const engine = await originalBoot(...args);
    try {
      engine.registerProlog({ source: `
:- metta_extension(catalog_room_inputs, []).
:- multifile seam:engine_context/1.
:- meta_predicate catalog_room_seed(+, 0).
seam:engine_context(user:catalog_room_seed(${input.seed})).
catalog_room_seed(Seed, Goal) :-
    random_property(state(Saved)),
    setup_call_cleanup(set_random(seed(Seed)), call(Goal), set_random(state(Saved))).
` });
      return engine;
    } catch (error) { engine.dispose(); throw error; }
  });
  try { return await body(); }
  finally {
    boot.mock.restore(); clock.mock.restore();
    // restore() changes behaviour but keeps calls, including resolved boot
    // promises. This global tracker outlives every room measurement.
    // [source 2026-09-29T12:02:11+10:00: Node.js 22.22.1
    // https://nodejs.org/download/release/v22.22.1/docs/api/test.html#ctxresetcalls]
    boot.mock.resetCalls(); clock.mock.resetCalls();
  }
}

/** A worker result's room under one controlled input, with no source rewrite. */
export async function roomAt(source: string, input: RoomInput): Promise<Boxes> {
  return withRoomInput(input, async () => {
    const engine = await open();
    try {
      const { layout } = await engineService(engine).reduce(source, DEFAULT_GRAPHER_SETTINGS);
      return boxesOf(restoreRun(layout), DEFAULT_GRAPHER_SETTINGS);
    } finally { engine.dispose(); }
  });
}

/**
 * Two reductions and layouts per lesson, independent of previous programs.
 * Time: 2 * (engine boot + native reduction + layout + room measurement).
 * Space: one live run and engine at a time, plus two pairs of room dimensions.
 */
export async function measureRooms(source: string): Promise<{ readonly samples: readonly [Boxes, Boxes]; readonly reservation: Boxes | undefined }> {
  const samples = [await roomAt(source, ROOM_INPUTS[0]), await roomAt(source, ROOM_INPUTS[1])] as const;
  return { samples, reservation: isDeepStrictEqual(...samples) ? samples[0] : undefined };
}
