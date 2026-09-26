/**
 * Purpose: reduce an editable document, including documents with no active calls,
 *   and say which settings the program's own `(setting ...)` equations resolved to.
 * Owns resources: one temporary space per reduction, released on every exit.
 * Guarantees: a document runs what `!` marks and nothing else; named-space
 *   effects and the reader classes a program registers are restored between
 *   programs and reruns [tested 2026-09-27T00:50:13+10:00: test/reduction.test.ts "a program's
 *   reader class does not outlive it in the workspace's one engine"]; a
 *   program's evaluation bounds are read from `&mettagrapher` before each
 *   call, so a line that sets them governs the calls after it; and the
 *   settings returned are the ones that space held when the run ended, read
 *   before the restoration undoes them.
 *   [tested 2026-09-26T22:52:44+10:00: test/export-views.test.ts, "a program's
 *   own settings"]
 * Fails when: a setting the program wrote is empty, ambiguous, unknown or of the
 *   wrong kind, which is refused with its path rather than drawn with a default.
 * [source: restored; commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]
 */
import type { MeTTa } from "tsmetta";
import { programReduction, runForEffects } from "../program.js";
import { restored } from "../reduce-isolation.js";
import { frame, type ReductionFrame } from "../reduce-model.js";
import { DIRECTIVE_SPACE, isConfiguration, parseProgramTops, splitDirectives } from "../serialize.js";
import { DEFAULT_GRAPHER_SETTINGS, settingsFromSpace, type GrapherSettings } from "../settings.js";
import { asides } from "./transfer.js";

/** A document reduced, and the settings its own equations resolved to by its end. */
export interface ReducedProgram {
  readonly frames: readonly ReductionFrame[];
  readonly settings: GrapherSettings;
}

let minted = 0;

/**
 * A document reduced as the workspace reduces it, with the settings the program
 * gave itself over `base`.
 */
export function reduceProgram(
  engine: MeTTa,
  source: string,
  report?: (refusals: readonly string[]) => void,
  base: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
): ReducedProgram {
  asides(source);
  const tops = parseProgramTops(engine, source);
  const forms = splitDirectives(tops).content;
  const space = engine.space(`&ws-${++minted}`);
  try {
    return restored(engine, space, () => {
      const resolved = (): GrapherSettings => settingsFromSpace(engine, DIRECTIVE_SPACE, base);
      if (!forms.some((form) => form.bang)) {
        // No call is marked, so the only lines that run are the configuration
        // writes `!` marks, and the drawing is the document as it stands.
        const refusals: string[] = [];
        for (const form of tops) {
          if (!form.bang || !isConfiguration(form.atom)) continue;
          const why = runForEffects(engine, space, form);
          if (why !== null) refusals.push(why);
        }
        report?.(refusals);
        const idle = frame(forms.map((form) => form.atom), "query", "No executable calls", {
          slots: forms.map((_form, index) => `s${index}`),
          spaces: forms.map((_form, index) => [`s${index}`, "&self"] as const),
        });
        return { frames: [idle], settings: resolved() };
      }
      const result = programReduction(engine, space, source, {
        bounds: () => {
          const now = resolved();
          return {
            maxSteps: now.maxSteps,
            showPruned: now.showPruned,
            maxEvents: now.maxEvents,
            maxInferences: now.maxInferences,
          };
        },
      });
      report?.(result.refusals);
      return { frames: result.frames, settings: resolved() };
    });
  } finally {
    space.release();
  }
}

/** A document's settled frames, as the workspace reduces it. */
export function reduceWorkspace(
  engine: MeTTa,
  source: string,
  report?: (refusals: readonly string[]) => void,
): readonly ReductionFrame[] {
  return reduceProgram(engine, source, report).frames;
}
