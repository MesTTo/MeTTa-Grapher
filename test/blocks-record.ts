/**
 * Purpose: derive every answer the block lane gives for the cases in
 *   `fixtures/blocks-cases.json`, in one shape, so the test and the probe that
 *   compared this against the Python ask for exactly the same things.
 * Assumes: the caller hands in a booted engine, because every case names its
 *   forms as source text.
 * Guarantees: the shape here is the shape of `fixtures/blocks-expected.json`,
 *   which is what the Python answered; a field name that differs only in case
 *   would read as a difference in what was drawn, so the Python probe writes
 *   these names too.
 * [source: ai-tmp/port/blocks_py.py, which writes the same document from
 *   `pettagrapher/blocks.py`; commit=adcaff1ed4915122b17ec6c2e219a72bfab64d80]
 */

import { readFileSync } from "node:fs";
import type { Atom, MeTTa } from "metta-node";
import {
  DEPARTURE,
  FONT,
  SITE_SETTINGS,
  blockSvg,
  boxMarks,
  bounds,
  boxesToPrimitives,
  identities,
  interpolate,
  leaving,
  placeProgram,
  roundedRectPath,
  settings,
  stageProgram,
  structuralPath,
  union,
  type BlockBox,
  type Primitive,
  type Turn,
  type ViewBox,
} from "../src/blocks.js";
import {
  Region,
} from "../src/field.js";
import { compareText } from "../src/python.js";

export interface RegionRecord {
  readonly key: string;
  readonly label: string;
  readonly style: string;
  readonly split: boolean;
  readonly children: readonly RegionRecord[];
}

export interface RunCase {
  readonly turns: readonly (readonly (readonly [string, string])[])[];
  readonly places: readonly Record<string, string>[];
  readonly regions: readonly RegionRecord[];
  readonly width?: number;
  readonly height?: number;
  readonly minScale?: number;
  readonly maxGrowth?: number;
  /** What the run said each turn did, as block positions. */
  readonly rewrites?: readonly (readonly {
    readonly at: readonly (number | string)[];
    readonly from: readonly (number | string)[];
  }[])[];
}

export interface Cases {
  readonly programs: Record<string, readonly string[]>;
  readonly rects: readonly (readonly [number, number, number])[];
  readonly runs: Record<string, RunCase>;
  readonly amounts: readonly number[];
  readonly keys: readonly string[];
  readonly refusals: Record<string, RunCase>;
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/blocks-cases.json", import.meta.url), "utf8"),
) as Cases;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/blocks-expected.json", import.meta.url), "utf8"),
) as Record<string, Record<string, unknown>>;

/** A number spelled the way Python spells it in a dictionary key. */
function numberKey(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

function boxRecord(box: BlockBox): unknown {
  return {
    kind: box.kind,
    path: [...box.path],
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    depth: box.depth,
    text: box.text,
    color: box.color,
    orient: box.orient,
    fill: box.fill,
    outline: box.outline,
    headerException: box.headerException,
    children: box.children.map((child) => boxRecord(child)),
    rightProfile: box.rightProfile.map((row) => ({ x: row.x, h: row.h })),
    leftProfile: box.leftProfile.map((row) => ({ x: row.x, h: row.h })),
    role: box.role,
    scale: box.scale,
    identity: box.identity,
    contained: box.contained,
  };
}

function marksRecord(boxes: readonly BlockBox[]): unknown {
  const [names, contained] = boxMarks(boxes);
  return [Object.fromEntries(names), contained];
}

export function regionOf(record: RegionRecord): Region {
  return new Region(
    record.key,
    record.label,
    record.style,
    record.split,
    record.children.map((child) => regionOf(child)),
  );
}

/** What a refusal says, or the answer when there is not one. */
function refusal(body: () => unknown): { error: string | null } {
  try {
    body();
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  return { error: null };
}

export function turnsOf(engine: MeTTa, each: RunCase): Turn[] {
  return each.turns.map((turn) =>
    turn.map(([cell, source]) => [cell, engine.parse(source)] as readonly [string, Atom]),
  );
}

export function placesOf(each: RunCase): Map<string, string>[] {
  return each.places.map((mapping) => new Map(Object.entries(mapping)));
}

/** One program's boxes, what they draw, and what they are called. */
export function programAnswer(atoms: readonly Atom[], palette: string): unknown {
  const chosen = settings(palette);
  const boxes = placeProgram(atoms, chosen);
  const keyed = placeProgram(
    atoms,
    chosen,
    atoms.map((_atom, index) => `p${index}`),
  );
  return {
    boxes: boxes.map((box) => boxRecord(box)),
    keyed: keyed.map((box) => boxRecord(box)),
    primitives: boxesToPrimitives(boxes, chosen).map((one) => ({ ...one })),
    bounds: [...bounds(boxes, chosen)],
    svg: blockSvg(atoms, { palette }),
    marks: marksRecord(boxes),
  };
}

/** One run staged, named, and every step of it blended. */
export function runAnswer(turns: readonly Turn[], each: RunCase): unknown {
  // What the run said each turn did, which is what the identities are filled in
  // from where the alignment finds nothing. Passed here as well as at runtime,
  // or the comparison covers a path neither side ever takes.
  const rewrites = (each.rewrites ?? []).map((turn) =>
    turn.map((one) => ({ at: [...one.at], from: [...one.from] })),
  );
  const staged = stageProgram(
    turns,
    placesOf(each),
    each.regions.map((one) => regionOf(one)),
    {
      ...(each.width === undefined ? {} : { width: each.width }),
      ...(each.height === undefined ? {} : { height: each.height }),
      ...(each.minScale === undefined ? {} : { minScale: each.minScale }),
      ...(each.maxGrowth === undefined ? {} : { maxGrowth: each.maxGrowth }),
    },
    rewrites,
  );
  const [names, held] = identities(turns, rewrites);
  const drawings = staged.frames.map((frame) => boxesToPrimitives(frame.boxes));
  const tweens: Record<string, unknown> = {};
  for (let index = 0; index < drawings.length - 1; index += 1) {
    for (const amount of CASES.amounts) {
      tweens[`${index}@${numberKey(amount)}`] = interpolate(
        drawings[index] as Primitive[],
        drawings[index + 1] as Primitive[],
        amount,
      ).map((one) => ({ ...one }));
    }
  }
  return {
    stage: [...staged.stage],
    scale: staged.scale,
    frames: staged.frames.map((frame, index) => ({
      boxes: frame.boxes.map((box) => boxRecord(box)),
      cells: [...frame.cells],
      regions: frame.regions,
      marks: marksRecord(frame.boxes),
      primitives: (drawings[index] as Primitive[]).map((one) => ({ ...one })),
    })),
    names: names.map((one) => Object.fromEntries(one)),
    held: held.map((one) => [...one].sort(compareText)),
    tweens,
  };
}

/** Every answer, in the shape the frozen record is written in. */
export function blockAnswers(engine: MeTTa): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  out["settings"] = { site: { ...settings("site") }, teal: { ...settings("teal") } };
  out["settings refused"] = refusal(() => settings("sepia"));
  out["rects"] = Object.fromEntries(
    CASES.rects.map(([w, h, r]) => [`${w}x${h}r${r}`, roundedRectPath(w, h, r)]),
  );

  const programs: Record<string, unknown> = {};
  for (const [name, sources] of Object.entries(CASES.programs)) {
    const atoms = sources.map((source) => engine.parse(source));
    for (const palette of ["site", "teal"]) {
      programs[`${name}@${palette}`] = programAnswer(atoms, palette);
    }
  }
  out["programs"] = programs;
  out["place_program refused"] = refusal(() =>
    placeProgram([engine.parse("(a b)")], SITE_SETTINGS, ["one", "two"]),
  );

  const runs: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES.runs)) {
    runs[name] = runAnswer(turnsOf(engine, each), each);
  }
  out["runs"] = runs;

  const refusals: Record<string, unknown> = {};
  for (const [name, each] of Object.entries(CASES.refusals)) {
    refusals[name] = refusal(() =>
      stageProgram(
        turnsOf(engine, each),
        placesOf(each),
        each.regions.map((one) => regionOf(one)),
      ),
    );
  }
  out["refusals"] = refusals;

  out["keys"] = Object.fromEntries(CASES.keys.map((key) => [key, structuralPath(key)]));
  out["leaving"] = Object.fromEntries(
    CASES.amounts.map((amount) => [numberKey(amount), leaving(amount)]),
  );
  out["departure"] = DEPARTURE;
  out["font"] = FONT;
  const view = (values: readonly [number, number, number, number]): ViewBox => values;
  out["union"] = [
    [...union(view([0, 0, 10, 10]), view([5, 5, 10, 10]))],
    [...union(view([-4.5, 2.25, 3, 3]), view([10, -1, 1, 1]))],
    [...union(view([0, 0, 1, 1]), view([0, 0, 1, 1]))],
  ];
  out["empty bounds"] = [...bounds([])];
  return out;
}
