/**
 * Purpose: project a completed reduction into the canonical JSON value shared
 *   by the Python oracle, the TypeScript probe, and the regression tests.
 * Assumes: `Reduction` records preserve engine order and every atom is an
 *   interned metta-node value.
 * Guarantees: every public field is explicit; engine-numbered variables are
 *   canonical in atoms, labels, and missing-channel messages; array order and
 *   duplicate answers are preserved.
 * Fails when: a caller passes a record which violates the public reduction
 *   model. This projection does not invent defaults for malformed records.
 * Decides: JSON uses `null` for absent frame focus and slots, matching the
 *   Python dataclasses rather than omitting optional-looking fields.
 */

import type { Atom } from "metta-node";
import { canonicalAtom, canonicalText } from "./canonical.js";
import { text } from "./engine.js";
import type { FrameKind, Reduction, ReductionFrame } from "./reduce-model.js";
import type { Binding } from "./substitution.js";

/** Controls stored with one cross-runtime oracle fixture. */
export interface ReductionFixtureOptions {
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxEvents: number;
  readonly maxInferences: number;
}

/** One self-contained program and query used by both oracle probes. */
export interface ReductionFixture {
  readonly name: string;
  readonly program: string;
  readonly query: string;
  readonly options: ReductionFixtureOptions;
}

export interface ReductionFixtures {
  readonly cases: readonly ReductionFixture[];
}

export interface ReductionBindingRecord {
  readonly name: string;
  readonly value: string;
  readonly path: readonly number[];
}

export interface ReductionCollectedRecord {
  readonly key: string;
  readonly atom: string;
  readonly lane: number;
  readonly lanes: number;
}

export interface ReductionMatchRecord {
  readonly path: number;
  readonly call: number;
  readonly atom: string;
  readonly bindings: readonly ReductionBindingRecord[];
  readonly carried: readonly ReductionBindingRecord[];
  readonly holes: readonly ReductionBindingRecord[];
}

export interface ReductionFrameRecord {
  readonly frontier: readonly string[];
  readonly kind: FrameKind;
  readonly label: string;
  readonly focus: readonly [number, number] | null;
  readonly slots: readonly string[] | null;
  readonly collected: readonly ReductionCollectedRecord[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
  readonly matches: readonly ReductionMatchRecord[];
  readonly moves: readonly (readonly [number, readonly number[], readonly number[]])[];
  /**
   * Per advancing head, where inside it the rewrite happened.
   *
   * Recorded because it is what the drawing pairs frames by, and a record that
   * leaves it out compares two languages that were both handed nothing.
   */
  readonly redexes: readonly (readonly [number, readonly number[], readonly number[] | null])[];
}

export interface ReductionRecord {
  readonly query: string;
  readonly answers: readonly string[];
  readonly boundaryOnly: boolean;
  readonly missing: readonly string[];
  readonly frames: readonly ReductionFrameRecord[];
}

/** Render one atom after removing process-local engine variable numbers. */
export function reductionAtomText(atom: Atom): string {
  return text(canonicalAtom(atom));
}

function bindingRecord(binding: Binding): ReductionBindingRecord {
  return {
    name: binding.name,
    value: reductionAtomText(binding.value),
    path: [...binding.path],
  };
}

/**
 * One frame in the Python oracle's JSON shape.
 *
 * Its own function because the frame is what the layers ABOVE a reduction hand
 * around: a program walk answers frames without a `Reduction` around them, and
 * projecting them through a synthetic one to reach this shape would be a second
 * copy of every field.
 */
export function reductionFrameRecord(current: ReductionFrame): ReductionFrameRecord {
  return {
    frontier: current.frontier.map(reductionAtomText),
    kind: current.kind,
    label: canonicalText(current.label),
    focus: current.focus === null ? null : [current.focus[0], current.focus[1]],
    slots: current.slots === null ? null : [...current.slots],
    collected: current.collected.map((item) => ({
      key: item.key,
      atom: reductionAtomText(item.atom),
      lane: item.lane,
      lanes: item.lanes,
    })),
    turns: current.turns.map(([slot, distance]) => [slot, distance]),
    spaces: current.spaces.map(([slot, name]) => [slot, name]),
    matches: current.matches.map((match) => ({
      path: match.path,
      call: match.call,
      atom: reductionAtomText(match.atom),
      bindings: match.bindings.map(bindingRecord),
      carried: match.carried.map(bindingRecord),
      holes: match.holes.map(bindingRecord),
    })),
    moves: current.moves.map(([head, origin, landing]) => [
      head,
      [...origin],
      [...landing],
    ]),
    redexes: current.redexes.map(([head, path, promoted]) => [
      head,
      [...path],
      promoted === null ? null : [...promoted],
    ]),
  };
}

/** The complete public reduction value in the Python oracle's JSON shape. */
export function reductionRecord(reduction: Reduction): ReductionRecord {
  return {
    query: reductionAtomText(reduction.query),
    answers: reduction.answers.map(reductionAtomText),
    boundaryOnly: reduction.boundaryOnly,
    missing: reduction.missing.map(canonicalText),
    frames: reduction.frames.map(reductionFrameRecord),
  };
}
