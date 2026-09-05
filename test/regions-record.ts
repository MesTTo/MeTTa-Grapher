/**
 * Purpose: derive every answer the region layer gives for the cases in
 *   `fixtures/regions-cases.json`, in one shape, so the test and the probe that
 *   compared this against the Python ask for exactly the same things.
 * Assumes: the caller hands in a booted engine, because a frame names its
 *   frontier as source text.
 * Guarantees: the shape here is the shape of `fixtures/regions-expected.json`,
 *   which is what the Python answered.
 * [source: ai-tmp/port/regions_py.py, which writes the same document from
 *   `pettagrapher/anim.py`; commit=a77a364a3d166c1c81dee28e930b798516a7c1ea]
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import type { Region } from "../src/field.js";
import { frame, type FrameKind, type ReductionFrame } from "../src/reduce-model.js";
import {
  activeSlots,
  cellOrder,
  compareCells,
  fanFrames,
  fannedCells,
  focusSlots,
  programRegions,
  regionsOf,
} from "../src/regions.js";
import { compareText } from "../src/python.js";

export interface FrameRecord {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly spaces?: readonly (readonly [string, string])[];
  readonly turns?: readonly (readonly [string, number])[];
}

export interface Cases {
  readonly runs: Record<string, readonly FrameRecord[]>;
  readonly keySets: Record<
    string,
    readonly [readonly string[], readonly (readonly [string, string])[]]
  >;
  readonly cells: readonly string[];
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/regions-cases.json", import.meta.url), "utf8"),
) as Cases;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/regions-expected.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

function regionRecord(region: Region): unknown {
  return {
    key: region.key,
    label: region.label,
    style: region.style,
    split: region.split,
    children: region.children.map((child) => regionRecord(child)),
  };
}

export function frameOf(engine: MeTTa, record: FrameRecord): ReductionFrame {
  return frame(
    record.frontier.map((source) => engine.parse(source)),
    record.kind,
    record.label,
    {
      focus: record.focus,
      slots: record.slots,
      spaces: record.spaces ?? [],
      turns: record.turns ?? [],
    },
  );
}

export function runAnswer(frames: readonly ReductionFrame[]): unknown {
  const { regions, places, cells } = programRegions(frames);
  return {
    regions: regions.map((region) => regionRecord(region)),
    places: places.map((mapping) => Object.fromEntries(mapping)),
    cells: cells.map((one) => [...one]),
    fanned: [...fannedCells(frames)].sort(compareText),
    fanFrames: [...fanFrames(frames)].sort((left, right) => left - right),
    focus: frames.map((one) => [...focusSlots(one)].sort(compareText)),
    active: frames.map((one) => [...activeSlots(one)].sort(compareText)),
  };
}

/** Every answer, in the shape the frozen record is written in. */
export function regionAnswers(engine: MeTTa): Record<string, unknown> {
  const runs: Record<string, unknown> = {};
  for (const [name, records] of Object.entries(CASES.runs)) {
    runs[name] = runAnswer(records.map((record) => frameOf(engine, record)));
  }
  const keySets: Record<string, unknown> = {};
  for (const [name, [keys, pairs]] of Object.entries(CASES.keySets)) {
    keySets[name] = regionsOf(new Set(keys), new Map(pairs)).map((region) =>
      regionRecord(region),
    );
  }
  return {
    runs,
    keySets,
    cellOrder: Object.fromEntries(CASES.cells.map((cell) => [cell, [...cellOrder(cell)]])),
    cellsSorted: [...CASES.cells].sort(compareCells),
  };
}
