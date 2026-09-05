/**
 * Purpose: derive every answer the belt gives for the cases in
 *   `fixtures/tray-cases.json`, in one shape, so the test and the probe that
 *   compared this against the Python ask for exactly the same things.
 * Assumes: the caller hands in a booted engine, because an answer is named as
 *   source text.
 * Guarantees: the shape here is the shape of `fixtures/tray-expected.json`,
 *   which is what the Python answered.
 * [source: ai-tmp/port/tray_py.py, which writes the same document from
 *   `pettagrapher/anim.py`; commit=c568b7aab1052238009960a966be6b62a57d97bf]
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "metta-node";
import type { Collected } from "../src/reduce-model.js";
import {
  magnifiedTray,
  trayItemWidth,
  trayLanes,
  trayNote,
  trayView,
  type Tray,
  type TrayOptions,
} from "../src/tray.js";

export interface TrayCase extends TrayOptions {
  readonly items: readonly (readonly [string, string, number, number])[];
}

export interface Cases {
  readonly cases: Record<string, TrayCase>;
  readonly growths: readonly number[];
  readonly notes: readonly (readonly [number, number])[];
}

export const CASES = JSON.parse(
  readFileSync(new URL("./fixtures/tray-cases.json", import.meta.url), "utf8"),
) as Cases;

/** What the Python answered for all of them, frozen. */
export const EXPECTED = JSON.parse(
  readFileSync(new URL("./fixtures/tray-expected.json", import.meta.url), "utf8"),
) as Record<string, Record<string, unknown>>;

/** A number spelled the way Python spells it in a dictionary key. */
function numberKey(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

export function collectedOf(engine: MeTTa, each: TrayCase): Collected[] {
  return each.items.map(([key, source, lane, lanes]) => ({
    key,
    atom: engine.parse(source),
    lane,
    lanes,
  }));
}

export function optionsOf(each: TrayCase): TrayOptions {
  return {
    ...(each.x === undefined ? {} : { x: each.x }),
    ...(each.bottom === undefined ? {} : { bottom: each.bottom }),
    ...(each.width === undefined ? {} : { width: each.width }),
    ...(each.band === undefined ? {} : { band: each.band }),
  };
}

/** One case's belt, and the same belt at each magnification. */
export function trayAnswers(
  engine: MeTTa,
  name: string,
  each: TrayCase,
): Record<string, Tray | null> {
  const view = trayView(collectedOf(engine, each), optionsOf(each));
  const answers: Record<string, Tray | null> = { [name]: view };
  if (view !== null) {
    for (const growth of CASES.growths) {
      answers[`${name}@${numberKey(growth)}`] = magnifiedTray(view, growth);
    }
  }
  return answers;
}

/** Every answer, in the shape the frozen record is written in. */
export function beltAnswers(engine: MeTTa): Record<string, unknown> {
  const views: Record<string, Tray | null> = {};
  for (const [name, each] of Object.entries(CASES.cases)) {
    Object.assign(views, trayAnswers(engine, name, each));
  }
  const lanes: Record<string, readonly number[]> = {};
  for (const count of [1, 2, 4, 6, 8, 12, 40]) {
    for (const band of [0, 60, 158.4, 300, 1000]) {
      lanes[`${count}@${numberKey(band)}`] = [...trayLanes(count, band)];
    }
  }
  return {
    views,
    notes: Object.fromEntries(
      CASES.notes.map(([items, count]) => [`${items},${count}`, trayNote(items, count)]),
    ),
    lanes,
    widths: Object.fromEntries(
      ["a", "abc", "ππ", "\u{1d518}", "x".repeat(60), ""].map((label) => [
        label,
        trayItemWidth(label),
      ]),
    ),
  };
}
