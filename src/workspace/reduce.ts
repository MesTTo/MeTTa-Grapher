/**
 * Purpose: reduce an editable document, including documents with no active calls.
 * Owns resources: one temporary space per reduction, released on every exit.
 * Guarantees: named-space effects are restored between programs and reruns.
 * [source: restored; commit=25688ea0aeeb8437e26cc73f9e5475def94f82e6]
 */
import type { MeTTa } from "tsmetta";
import { programReduction } from "../program.js";
import { restored } from "../reduce-isolation.js";
import { frame, type ReductionFrame } from "../reduce-model.js";
import { parseProgramTops, splitDirectives } from "../serialize.js";
import { asides } from "./transfer.js";

let minted = 0;
export function reduceWorkspace(engine: MeTTa, source: string, report?: (refusals: readonly string[]) => void): readonly ReductionFrame[] {
  asides(source);
  const forms = splitDirectives(parseProgramTops(engine, source)).content;
  if (!forms.some((form) => form.bang)) {
    return [frame(forms.map((form) => form.atom), "query", "No executable calls", {
      slots: forms.map((_form, index) => `s${index}`),
      spaces: forms.map((_form, index) => [`s${index}`, "&self"] as const),
    })];
  }
  const space = engine.space(`&ws-${++minted}`);
  try {
    return restored(engine, space, () => {
      const result = programReduction(engine, space, source);
      report?.(result.refusals);
      return result.frames;
    });
  }
  finally { space.release(); }
}
