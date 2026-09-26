/**
 * Purpose: resolve every case in `fixtures/settings-cases.json`, in the shape of
 *   `fixtures/settings-expected.json`.
 * Assumes: the caller hands in a booted engine; each case is read from its own
 *   named space, cleared before and after, so no case sees another's equations.
 * Guarantees: a refusal is recorded as the fact that the case was refused, not
 *   as its message.
 */

import { readFileSync } from "node:fs";
import type { MeTTa } from "tsmetta";
import { canonicalAtom } from "../src/canonical.js";
import { storedAtoms, text } from "../src/engine.js";
import { compareText } from "../src/text.js";
import {
  DEFAULT_GRAPHER_SETTINGS,
  settingsFromSpace,
  settingsToJson,
} from "../src/settings.js";
import type { Recorded } from "./fixture.js";

export const CASES = (
  JSON.parse(
    readFileSync(new URL("./fixtures/settings-cases.json", import.meta.url), "utf8"),
  ) as { cases: Record<string, readonly string[]> }
).cases;

export interface SettingsAnswer {
  readonly stored: readonly string[];
  readonly refused: boolean;
  readonly isDefault: boolean;
  readonly settings: Record<string, unknown> | null;
}

/** What the port makes of one case, and the message if it refused it. */
export function settingsAnswer(
  engine: MeTTa,
  spaceName: string,
  sources: readonly string[],
): readonly [SettingsAnswer, string | null] {
  const space = engine.space(spaceName);
  space.clear();
  try {
    if (sources.length > 0) space.add(...sources.map((source) => engine.parse(source)));
    // Canonicalised, because the engine names an author's variable from its own
    // counter and the two bindings count differently; which occurrences are one
    // variable is the fact, and the number is not.
    const stored = storedAtoms(engine, spaceName)
      .map((atom) => text(canonicalAtom(atom)))
      .sort(compareText);
    try {
      const settings = settingsFromSpace(engine, spaceName);
      return [
        {
          stored,
          refused: false,
          isDefault: settings === DEFAULT_GRAPHER_SETTINGS,
          settings: settingsToJson(settings),
        },
        null,
      ];
    } catch (error) {
      return [
        { stored, refused: true, isDefault: false, settings: null },
        (error as Error).message,
      ];
    }
  } finally {
    space.clear();
  }
}

/** Every case, in the shape the frozen record is written in. */
export function settingsAnswers(engine: MeTTa): Record<string, SettingsAnswer> {
  const out: Record<string, SettingsAnswer> = {};
  let index = 0;
  for (const [name, sources] of Object.entries(CASES)) {
    const [answer] = settingsAnswer(engine, `&pg-settings-${index}`, sources);
    index += 1;
    out[name] = answer;
  }
  return out;
}

/** The file this module records, for `npm run record`. */
export const RECORDED: Recorded = {
  "settings-expected.json": (engine) => settingsAnswers(engine),
};
