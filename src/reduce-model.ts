/**
 * Purpose: describe one completed TSMeTTa reduction and every visual state used
 *   to explain it.
 * Assumes: atoms and bindings are immutable values, and `Match.call` indexes
 *   only the call heads which precede equation instances in a frontier
 *   [source 2026-09-27T09:16:12+10:00: tsmetta@0.0.1-alpha.2 dist/atom.d.ts
 *   `Atom`, "every atom is interned and frozen"; src/substitution.ts
 *   `Binding`, whose fields are readonly; src/regions.ts `bindingGroups` and
 *   src/payload.ts `framesInProgram`, which put the instances after the
 *   calls].
 * Guarantees: answers remain authoritative; equation matches keep stable path
 *   identities and their own bindings; every optional field has one concrete
 *   default, which `frame` and `pathState` fill in [source
 *   2026-09-27T09:16:12+10:00: `Reduction.answers`, which src/reduction.ts
 *   `reductionTrace` returns as the engine answered; `Match.path` and
 *   `Match.bindings`; `frame` and `pathState` below].
 * Fails when: a caller constructs a record directly and violates the frontier,
 *   match-index, or path-position relationships documented below: a match
 *   naming a head its frame does not have is refused, and a path that leaves
 *   its term names nothing [source 2026-09-27T09:16:12+10:00: src/regions.ts
 *   `bindingGroups`, which throws RangeError for such a match, and
 *   `subtermAt`, which answers undefined off the term].
 * Decides: records are readonly interfaces built as object literals. A missing
 *   value is `null`; an empty collection is an empty readonly array [source
 *   2026-09-27T09:16:12+10:00: src/reduce-model.ts, the interfaces below and
 *   the defaults `frame` and `pathState` spread first].
 */

import type { Atom } from "tsmetta";
import type { Binding } from "./substitution.js";

/** A binder's values and holes share the call's coordinate system. */
export interface LocalBinding {
  readonly call: number;
  readonly bindings: readonly Binding[];
  readonly holes: readonly Binding[];
}

/** What one visual state says happened. */
export type FrameKind =
  | "query"
  | "rule"
  | "substitute"
  | "bind"
  | "reduce"
  | "branch"
  | "parallel"
  | "join-wait"
  | "join-pass"
  | "prune"
  | "answer";

/** A child-index path from the root of one atom. */
export type AtomPath = readonly number[];

/**
 * An atom stored in a space, named as the program's field names it: the
 * space's label, the atom's text as the field spells it, and how many atoms
 * spelled alike that space holds after it. What a step reads out of a space,
 * as a `match` reads a fact; the field gives each such atom a cell of its own,
 * `s<n>:<text>`, which a drawing finds from these three. Counted from the end,
 * since the field shows the last atoms of each space, in the order it holds
 * them.
 */
export interface StoredRef {
  readonly space: string;
  readonly text: string;
  readonly after: number;
}

/**
 * A copy of a taken stored atom, carried onto a pattern while the space keeps
 * its atom. Refusals are verdicts in place and never travelling copies.
 */
export interface Fetched {
  readonly atom: StoredRef;
  /** Where the pattern stands in the state before the step. */
  readonly pattern: AtomPath;
}

/** An engine verdict, with paths relative to the pattern and stored atom. */
export interface CandidateVerdict {
  readonly atom: StoredRef;
  readonly pattern: AtomPath;
  readonly kind: "taken" | "near" | "refused";
  readonly witnesses: readonly AtomPath[];
}

/** Every child of a split, including the child retaining its parent's slot. */
export interface Born {
  /** Child head in this frame, before its equation instances. */
  readonly head: number;
  /** Parent head in the preceding frame, before its equation instances. */
  readonly from: number;
  /** The term within the parent which produced these alternatives. */
  readonly at: AtomPath;
}

/** One rewrite-local movement, before a frontier-head index is attached. */
export type LocalMove = readonly [from: AtomPath, to: AtomPath];

/** One value movement in a complete frontier. */
export type Move = readonly [head: number, from: AtomPath, to: AtomPath];

/**
 * One settled answer, on the belt it came off.
 *
 * `lane` is the observed completion position within a parallel call, and
 * `lanes` is how many ways that call ran. TSMeTTa's public trace carries no
 * branch identity, so a lane is observation order, not a claim about which
 * source branch produced it [source: tsmetta@0.0.1-alpha.2 dist/metta.d.ts
 * `TraceEvent`, lines 131-144: seq, time, depth, kind, term and an exit's
 * answer].
 */
export interface Collected {
  readonly key: string;
  readonly atom: Atom;
  readonly lane: number;
  readonly lanes: number;
}

/**
 * One equation being applied, drawn beside the call it is matching.
 *
 * A binding is a relation between two terms: the value sat in the call and
 * the variable sits in the equation. Drawing the equation in the call's own
 * place left the call off screen for exactly the frames whose whole subject
 * is where its values went, so every arrow then started at a coordinate
 * holding nothing, present in neither the frame that drew it nor the frame
 * before. A goal and the clause heads it calls are aligned the same way in
 * Logichart's Prolog diagrams, for the same reason
 * [source: https://arxiv.org/abs/0903.2207 section 2].
 */
export interface Match {
  /** Stable identity of the reduction path using this equation instance. */
  readonly path: number;
  /** Position of the call head this instance matches. */
  readonly call: number;
  /** Readable equation before binding, or the filled instance afterwards. */
  readonly atom: Atom;
  /** What this particular equation instance bound. */
  readonly bindings: readonly Binding[];
  /** Where those values stand in the term produced by the rewrite. */
  readonly carried: readonly Binding[];
  /**
   * Every hole of the instance this rewrite fills, in DOCUMENT ORDER.
   *
   * `bindings` says where a value came from in the call and `carried` where it
   * stands in the term the rewrite produces. Neither says where the holes are
   * in the equation drawn beside the call, which is what a value travels INTO,
   * and a drawing that looked for them by matching a node's text against the
   * variable's name was reading the picture rather than the run: it found them
   * in painting order, so a value filled the holes of `(= (fact $a) (if (> $a
   * 0) ...))` in whatever order the boxes happened to be laid out in rather
   * than from the top down.
   *
   * `analysis.sites` walks the equation against its own filled copy and reports
   * every occurrence in the order it is written, which is the order a reader
   * reads it, which is the order the value propagates down the term.
   */
  readonly holes: readonly Binding[];
}

/** One simultaneously visible set of terms after completed-run analysis. */
export interface ReductionFrame {
  readonly frontier: readonly Atom[];
  readonly kind: FrameKind;
  readonly label: string;
  /** The call heads this frame concerns, as `[offset, count]`. */
  readonly focus: readonly [number, number] | null;
  /** Stable program-slot identity for each frontier head. */
  readonly slots: readonly string[] | null;
  /**
   * What the frame calls each head before its equations, relative to the slot
   * of the query it draws: `""` is the slot itself and `c0` is `<slot>~c0`.
   * Null where each head is named by its position, the first the slot and the
   * rest `<slot>~1` on. A frame names its heads where a head's name has to
   * outlive its position: a collapse's gathered answer, a call on a trace's
   * stack, a branch beside the frame it was inspected from.
   */
  readonly names: readonly string[] | null;
  /** Every answer produced up to and including this frame. */
  readonly collected: readonly Collected[];
  /** Per slot, how many calls away its turn is. */
  readonly turns: readonly (readonly [string, number])[];
  /** Per slot, the atomspace it belongs to. */
  readonly spaces: readonly (readonly [string, string])[];
  /** Equations drawn after the call heads in `frontier`. */
  readonly matches: readonly Match[];
  readonly locals: readonly LocalBinding[];
  /** Where the rewrite which produced this frame moved held values. */
  readonly moves: readonly Move[];
  /**
   * Per advancing frontier head, where inside it the rewrite happened.
   *
   * The same subterm position in the frame before and in this one: what stood
   * there became what stands there. It is the run saying which term became
   * which, rather than a renderer aligning two trees to work it out. Per head
   * rather than one path, because a frame can advance several calls at once and
   * then there is no single redex to name.
   *
   * The third part is where what replaced the redex STOOD in it, when the
   * rewrite promoted a subterm rather than computing a value: `(if True X 1)`
   * becomes the `X` that was already there, and everything else the form held
   * is discarded. Null when the answer is new. Nothing downstream can tell the
   * two apart by looking -- `(* 1 1)` becomes a `1` that is spelled like an
   * operand and is not one -- so the walk says which it was.
   */
  readonly redexes: readonly (readonly [number, AtomPath, AtomPath | null])[];
  /**
   * Every argument a form in the frame's calls takes as written, as the
   * frontier position of the term it is in and its path there: what a form
   * receives unreduced, as MeTTa hands over an argument whose parameter is
   * typed `Atom` or `Expression`, and as a binder holds its pattern and body.
   * In a rule's instance, only its body is counted, the part that replaces the
   * call and is evaluated next; stored atoms are evaluated nowhere, so none of
   * theirs is.
   */
  readonly held: readonly (readonly [number, AtomPath])[];
  /**
   * What the step into this frame lights, as `[head, path]` into the frame
   * before it, the head counted as a redex's is: the binder form whose value
   * a swallow takes in, the `case` row a miss tries. Empty where the drawing
   * lights whatever the step changed.
   */
  readonly lit: readonly (readonly [number, AtomPath])[];
  /**
   * A value the step into this frame tried against a pattern that refused it,
   * as `[head, value, pattern]` into the frame before it, so the drawing can
   * carry the value out to the pattern and back.
   */
  readonly tried: readonly (readonly [number, AtomPath, AtomPath])[];
  /**
   * Each copy of a stored atom the step into this frame carries onto a
   * pattern, as `[head, atom, pattern, lands]`, the pattern a path into the
   * head, whose term the step does not change: a fact a `match` takes, laid
   * over the pattern and landing in the frame after at head `lands`,
   * where its path's pattern stands bound.
   */
  readonly fetched: readonly (readonly [head: number, atom: StoredRef, pattern: AtomPath, lands: number])[];
  /** Every candidate judged in one step, relative to this frame's call heads. */
  readonly verdicts: readonly (CandidateVerdict & { readonly head: number })[];
  readonly born: readonly Born[];
  /**
   * Each value the step into this frame writes into a state, as `[head,
   * value, state]`, the value a path into the head in the frame before: a
   * made state's first value, `new-state`'s argument, or `change-state!`'s.
   * A reduction names the state as its term does, by the handle the engine
   * made, `&state-#0`, or a token a program bound to it; a program's frames
   * name it by the handle, and draw what it holds in a cell of its own, the
   * last value written into it (`withNames` in src/program.ts).
   */
  readonly writes: readonly (readonly [head: number, value: AtomPath, state: string])[];
  /**
   * Each token the step into this frame binds to a state or a space, as
   * `[token, value]`, the value named by its handle as `writes` names a state.
   * A program's frames draw it by the token from this frame on
   * (`withNames` in src/program.ts).
   */
  readonly aliases: readonly (readonly [token: string, state: string])[];
}

/** Build a frame, with every field it is not given at its default. */
export function frame(
  frontier: readonly Atom[],
  kind: FrameKind,
  label: string,
  options: Partial<Omit<ReductionFrame, "frontier" | "kind" | "label">> = {},
): ReductionFrame {
  return {
    frontier,
    kind,
    label,
    focus: null,
    slots: null,
    names: null,
    collected: [],
    turns: [],
    spaces: [],
    matches: [],
    locals: [],
    moves: [],
    redexes: [],
    held: [],
    lit: [],
    tried: [],
    fetched: [],
    verdicts: [],
    born: [],
    writes: [],
    aliases: [],
    ...options,
  };
}

/**
 * A frame with every atom it draws passed through `atom` and every sentence
 * and store name through `words`: its terms, the equations beside them and
 * what they bound, its locals, its answers so far, its label and the stores
 * its slots stand in.
 * Time: O(A) over the A atoms and names the frame holds.
 */
export function renamedFrame(
  held: ReductionFrame,
  atom: (value: Atom) => Atom,
  words: (value: string) => string,
): ReductionFrame {
  const binding = (one: Binding): Binding => ({ ...one, value: atom(one.value) });
  return {
    ...held,
    frontier: held.frontier.map(atom),
    label: words(held.label),
    collected: held.collected.map((one) => ({ ...one, atom: atom(one.atom) })),
    spaces: held.spaces.map(([key, name]) => [key, words(name)] as const),
    matches: held.matches.map((one) => ({
      ...one,
      atom: atom(one.atom),
      bindings: one.bindings.map(binding),
      carried: one.carried.map(binding),
      holes: one.holes.map(binding),
    })),
    locals: held.locals.map((one) => ({ ...one, bindings: one.bindings.map(binding), holes: one.holes.map(binding) })),
  };
}

/** The engine's completed answers and the visual explanation inferred from them. */
export interface Reduction {
  readonly query: Atom;
  readonly answers: readonly Atom[];
  readonly frames: readonly ReductionFrame[];
  readonly boundaryOnly: boolean;
  /** Corroborating evidence channels which refused, and why. */
  readonly missing: readonly string[];
}

/** One state along one answer's reduction path. */
export interface PathState {
  readonly atom: Atom;
  readonly kind: FrameKind;
  readonly label: string;
  readonly bindings: readonly Binding[];
  /** The equation instance drawn beside `atom`, when one is matching it. */
  readonly match: Atom | null;
  /** Where this state's bound values stand after the rewrite. */
  readonly carried: readonly Binding[];
  /** Every hole of the instance this rewrite fills, in document order. */
  readonly holes: readonly Binding[];
  /** Movements local to this state's atom. */
  readonly moves: readonly LocalMove[];
  /** Where what replaced the redex stood in it, when a subterm was promoted. */
  readonly promoted: AtomPath | null;
  /**
   * Where inside `atom` the rewrite that produced this state happened.
   *
   * The walk works this out while it looks for the successor -- `inside`
   * prefixes the index as it comes back up the term -- and it used to be
   * dropped here. It is the run's own account of WHICH subterm became which,
   * so a drawing does not have to align two trees and guess.
   */
  readonly redex: AtomPath | null;
  /**
   * What the step into this state lights, as paths into the state before it:
   * the binder form whose value it takes in, the row it tries. Empty leaves the
   * drawing to light whatever the step changed.
   */
  readonly lit: readonly AtomPath[];
  /**
   * A value the step into this state tried against a pattern that refused it,
   * as the value's path and the pattern's in the state before it: a `case`
   * row the key does not match.
   */
  readonly tried: readonly (readonly [value: AtomPath, pattern: AtomPath])[];
  /** Each copy of a stored atom the step into this state carries onto a pattern of the state before. */
  readonly fetched: readonly Fetched[];
  readonly verdicts: readonly CandidateVerdict[];
  /** Explicit alternative identity at a split; equal terms may fork too. */
  readonly fork: string | null;
  /** Each value the step into this state writes into a state, by its path in the state before and the state as the term names it. */
  readonly writes: readonly (readonly [value: AtomPath, state: Atom])[];
  /** Each token the step into this state binds to a state. */
  readonly aliases: readonly (readonly [token: Atom, state: Atom])[];
}

/** Build a path state, with every field it is not given at its default. */
export function pathState(
  atom: Atom,
  kind: FrameKind,
  label: string,
  options: Partial<Omit<PathState, "atom" | "kind" | "label">> = {},
): PathState {
  return {
    atom,
    kind,
    label,
    bindings: [],
    match: null,
    carried: [],
    holes: [],
    moves: [],
    redex: null,
    promoted: null,
    lit: [],
    tried: [],
    fetched: [],
    verdicts: [],
    fork: null,
    writes: [],
    aliases: [],
    ...options,
  };
}

/**
 * The engine's measured public-trace detail bound.
 *
 * Here rather than in `reduction.ts`, which is where it was, because
 * `settings.ts` reads it for the default of its `maxEvents` field and that one
 * import was the whole of what put the reducer -- and with it TSMeTTa's
 * engine, `acorn` and five Node builtins -- inside the import graph of the
 * drawing. Moving it moved `settings`, `stage`, `payload`, `animation` and
 * `graph-frames` from unreachable to reachable in a browser bundle, measured at
 * 26 modules against 31 [measured 2026-09-05, tools/bundle-browser.mjs].
 */
export const DEFAULT_MAX_EVENTS = 10_000;

/**
 * The engine steps and inferences a reduction may spend by default, beside
 * `DEFAULT_MAX_EVENTS` for the same reason: the reducer's defaults and the
 * settings' defaults are one pair of numbers, read by both.
 *
 * The steps bound stops a drawing that would not end; the engine's inference
 * bound already stops a run that would not. It is set above the longest walk
 * a finite call in the catalog or the tests takes: with each native form
 * drawn as its defining rules firing, `(stats-mean (1 2))` over the
 * statistics library walks 389 frames, cut at the 300 this was [measured
 * 2026-09-28T02:53:01+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-budget.mjs,
 * 389 frames at 1,000, 3,000 and 10,000 alike, in 0.4 s].
 */
export const DEFAULT_MAX_STEPS = 1000;
export const DEFAULT_MAX_INFERENCES = 2_000_000;

/**
 * What a reduction carries when the step bound cut it short, naming the bound
 * as a program sets it, `(setting evaluation max-steps)`.
 */
export function stepsCut(maxSteps: number): string {
  return `steps: the visual reduction was cut at max-steps ${maxSteps}`;
}
