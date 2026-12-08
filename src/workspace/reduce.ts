/**
 * Purpose: record and reduce an editable document, including documents with no
 *   active calls, and say which settings the program's own `(setting ...)`
 *   equations resolved to.
 * Assumes: the caller supplies the program's engine and owns its lifetime
 *   [source 2026-09-29T08:04:09+10:00: src/workspace/service.ts:recordedReduction].
 * Guarantees: the document runs in the engine's native root space, retaining
 *   its effects. The workspace service supplies a fresh engine per program.
 *   Settings are read before each call and again after the complete run.
 *   [source 2026-09-29T00:11:02+10:00: src/workspace/service.ts:engineService]
 *   `reduceProgram` draws the record `recordDocument` makes, so a reader of
 *   that record, the command line's trace, reads the run the drawing shows.
 * Fails when: a setting the program wrote is empty, ambiguous, unknown or of the
 *   wrong kind, which is refused with its path rather than drawn with a default
 *   [source 2026-09-29T08:04:09+10:00: src/settings.ts:settingsFromSpace].
 */
import type { MeTTa } from "tsmetta";
import { analyseProgram, programRecord } from "../program.js";
import { recordProgram, type RecordedProgram } from "../record-program.js";
import { frame, type ReductionFrame } from "../reduce-model.js";
import { DIRECTIVE_SPACE, parseProgramTops, splitDirectives } from "../serialize.js";
import { DEFAULT_GRAPHER_SETTINGS, settingsFromSpace, type GrapherSettings } from "../settings.js";
import { asides } from "./transfer.js";

/** A document reduced, and the settings its own equations resolved to by its end. */
export interface ReducedProgram {
  readonly frames: readonly ReductionFrame[];
  readonly settings: GrapherSettings;
}

/** A document's one run, and the settings its own equations resolved to by its end. */
export interface RecordedDocument {
  readonly recorded: RecordedProgram;
  /** Whether the document makes a call; a record without one holds its loading alone. */
  readonly calls: boolean;
  readonly settings: GrapherSettings;
}

/**
 * A document run once and recorded as the workspace draws it, each call under
 * the bounds the program's settings give as the call begins, over `base`.
 */
export function recordDocument(
  engine: MeTTa,
  source: string,
  base: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
): RecordedDocument {
  asides(source);
  const tops = parseProgramTops(engine, source);
  const calls = splitDirectives(tops).content.some((form) => form.bang);
  const space = engine.self;
  const resolved = (): GrapherSettings => settingsFromSpace(engine, DIRECTIVE_SPACE, base);
  let settings = base;
  const completed = (): void => { settings = resolved(); };
  const recorded = calls
    ? programRecord(engine, space, source, {
      recorded: completed,
      bounds: () => {
        const now = resolved();
        return {
          maxSteps: now.maxSteps,
          showPruned: now.showPruned,
          maxEvents: now.maxEvents,
          stepOver: now.stepOver,
        };
      },
    })
    : recordProgram(engine, space, source, tops, undefined, completed);
  // `completed` has run by now, inside the recording, so this is the end's.
  return { recorded, calls, settings };
}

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
  const { recorded, calls, settings } = recordDocument(engine, source, base);
  if (!calls) {
    report?.(recorded.forms.flatMap(form => form.failure === null ? [] : [form.failure]));
    const forms = splitDirectives(recorded.written).content;
    const idle = frame(forms.map((form) => form.atom), "query", "No executable calls", {
      slots: forms.map((_form, index) => `s${index}`),
      spaces: forms.map((_form, index) => [`s${index}`, "&self"] as const),
    });
    return { frames: [idle], settings };
  }
  const result = analyseProgram(recorded);
  report?.(result.refusals);
  return { frames: result.frames, settings };
}

/** A document's settled frames, as the workspace reduces it. */
export function reduceWorkspace(
  engine: MeTTa,
  source: string,
  report?: (refusals: readonly string[]) => void,
): readonly ReductionFrame[] {
  return reduceProgram(engine, source, report).frames;
}
