/**
 * Purpose: project a completed reduction into the canonical JSON value the
 *   regression tests record and compare (`test/reduction-record.ts`,
 *   `test/program-record.ts`).
 * Assumes: `Reduction` records preserve engine order and every atom is an
 *   interned TSMeTTa value [source 2026-09-27T09:16:12+10:00: src/reduction.ts
 *   `reductionTrace`, which keeps the engine's answers in the order
 *   `evalStatus` gave them, and tsmetta@0.0.1-alpha.2 dist/atom.d.ts `Atom`].
 * Guarantees: engine-numbered variables are canonical in atoms, labels, and
 *   missing-channel messages; array order and duplicate answers are preserved
 *   [tested 2026-09-27T09:12:48+10:00:
 *   test/reduction.test.ts "every recorded reduction is reproduced exactly"
 *   and test/program.test.ts, against test/fixtures/reduction-expected.json
 *   and program-expected.json].
 * Fails when: a caller passes a record which violates the public reduction
 *   model. This projection does not invent defaults for malformed records
 *   [source 2026-09-27T09:16:12+10:00: src/reduce-json.ts
 *   `reductionFrameRecord`, which reads every field as given].
 * Decides: JSON uses `null` for absent frame focus and slots rather than
 *   omitting them. `locals`, `names`, `held`, `lit`, `tried`, `fetched`,
 *   `verdicts`, `born`, `writes` and `aliases` are left out where a frame has no binder, names its
 *   heads by position, holds no argument, lights nothing of its own, tried
 *   nothing, carries no copy out of a space, judges no candidate, forks no
 *   head, writes no state and names none,
 *   so a record of such a frame reads as it did before any of them existed
 *   [source 2026-09-28T17:54:28+10:00: src/reduce-json.ts
 *   `reductionFrameRecord`].
 *   A binding's `run` and `at` are left out where it has neither, as one
 *   subterm written where its value stands has, so such a record reads as it
 *   did before rest patterns were drawn.
 */

import type { Atom } from "tsmetta";
import { canonicalAtom, canonicalText } from "./canonical.js";
import { text } from "./engine.js";
import type { FrameKind, Reduction, ReductionFrame } from "./reduce-model.js";
import type { Binding } from "./substitution.js";

/** The controls one recorded reduction case runs under. */
export interface ReductionFixtureOptions {
  readonly maxSteps: number;
  readonly showPruned: boolean;
  readonly maxEvents: number;
  readonly maxInferences: number;
}

/** One self-contained program and query, a case of `fixtures/reduction.json`. */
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
  readonly run?: number;
  readonly at?: readonly number[];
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
  readonly names?: readonly string[];
  readonly collected: readonly ReductionCollectedRecord[];
  readonly turns: readonly (readonly [string, number])[];
  readonly spaces: readonly (readonly [string, string])[];
  readonly matches: readonly ReductionMatchRecord[];
  readonly locals?: readonly { call: number; bindings: readonly ReductionBindingRecord[]; holes: readonly ReductionBindingRecord[] }[];
  readonly moves: readonly (readonly [number, readonly number[], readonly number[]])[];
  /**
   * Per advancing head, where inside it the rewrite happened.
   *
   * Recorded because it is what the drawing pairs frames by, and a record that
   * left it out would never compare that pairing.
   */
  readonly redexes: readonly (readonly [number, readonly number[], readonly number[] | null])[];
  /** Every argument a form in the frame takes as written, as `[head, path]`. */
  readonly held?: readonly (readonly [number, readonly number[]])[];
  /** What the step into the frame lights, as `[head, path]` into the frame before it. */
  readonly lit?: readonly (readonly [number, readonly number[]])[];
  /** Each value the step tried against a pattern that refused it, as `[head, value, pattern]`. */
  readonly tried?: readonly (readonly [number, readonly number[], readonly number[]])[];
  /**
   * Each copy of a stored atom the step carries onto a pattern, as `[head,
   * space, text, after, pattern, lands]` (`ReductionFrame.fetched`).
   */
  readonly fetched?: readonly (readonly [number, string, string, number, readonly number[], number])[];
  readonly verdicts?: ReductionFrame["verdicts"];
  readonly born?: ReductionFrame["born"];
  /** Each value the step writes into a state, as `[head, value, state]` (`ReductionFrame.writes`). */
  readonly writes?: readonly (readonly [number, readonly number[], string])[];
  /** Each token the step binds to a state, as `[token, state]`. */
  readonly aliases?: readonly (readonly [string, string])[];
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
    ...(binding.run === undefined ? {} : { run: binding.run }),
    ...(binding.at === undefined ? {} : { at: [...binding.at] }),
  };
}

/**
 * One frame in the recorded JSON shape.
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
    ...(current.names === null ? {} : { names: [...current.names] }),
    collected: current.collected.map((item) => ({
      key: item.key,
      atom: reductionAtomText(item.atom),
      lane: item.lane,
      lanes: item.lanes,
    })),
    turns: current.turns.map(([slot, distance]) => [slot, distance]),
    spaces: current.spaces.map(([slot, name]) => [slot, name]),
    ...(current.locals.length === 0 ? {} : { locals: current.locals.map(local => ({
      call: local.call, bindings: local.bindings.map(bindingRecord), holes: local.holes.map(bindingRecord),
    })) }),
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
    ...(current.held.length === 0 ? {} : { held: current.held.map(([head, path]) => [head, [...path]]) }),
    ...(current.lit.length === 0 ? {} : { lit: current.lit.map(([head, path]) => [head, [...path]]) }),
    ...(current.tried.length === 0 ? {} : {
      tried: current.tried.map(([head, value, pattern]) => [head, [...value], [...pattern]]),
    }),
    ...(current.fetched.length === 0 ? {} : {
      fetched: current.fetched.map(([head, atom, pattern, lands]) =>
        [head, atom.space, canonicalText(atom.text), atom.after, [...pattern], lands]),
    }),
    ...(current.verdicts.length === 0 ? {} : {
      verdicts: current.verdicts.map(one => ({ ...one, atom: { ...one.atom, text: canonicalText(one.atom.text) } })),
    }),
    ...(current.born.length === 0 ? {} : { born: current.born }),
    ...(current.writes.length === 0 ? {} : {
      writes: current.writes.map(([head, value, state]) => [head, [...value], state]),
    }),
    ...(current.aliases.length === 0 ? {} : {
      aliases: current.aliases.map(([token, state]) => [token, state]),
    }),
  };
}

/** The complete public reduction value in the recorded JSON shape. */
export function reductionRecord(reduction: Reduction): ReductionRecord {
  return {
    query: reductionAtomText(reduction.query),
    answers: reduction.answers.map(reductionAtomText),
    boundaryOnly: reduction.boundaryOnly,
    missing: reduction.missing.map(canonicalText),
    frames: reduction.frames.map(reductionFrameRecord),
  };
}
