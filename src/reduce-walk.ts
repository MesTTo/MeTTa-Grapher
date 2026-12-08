/**
 * Purpose: expand recorded reductions into the shared drawing-frame contract.
 * Assumes: native events supply each value, binding and occurrence identity
 * [source 2026-09-29T08:04:09+10:00: src/record-analysis.ts:Recording].
 * Guarantees: frame construction evaluates no MeTTa term and accepts no engine.
 * Argument policies arrive as metadata captured by the native type reader.
 * [source 2026-09-29T01:59:30+10:00: src/record-analysis.ts:Recording;
 * src/record-run.ts:recordedHolding]
 */
import { Atom, Expression, Sym, exprOf } from "tsmetta";
import * as analysis from "./analysis.js";
import { atomKey, canonicalAtom } from "./canonical.js";
import { Closures } from "./closures.js";
import { isLambda } from "./lambda.js";
import { text } from "./engine.js";
import { frame, pathState, stepsCut, type AtomPath, type Born, type CandidateVerdict, type FrameKind, type LocalMove, type Match, type PathState, type ReductionFrame, type StoredRef } from "./reduce-model.js";
import type { Binding } from "./substitution.js";
export { atomKey } from "./canonical.js";


/** One term a single visible rewrite produces, and what performed it. */
export interface Successor {
  /** The whole term after the rewrite. */
  readonly atom: Atom;
  /** Where inside the term the rewrite happened. */
  readonly at: AtomPath;
  /**
   * Where the thing that replaced the redex STOOD in it, when the rewrite
   * promoted a subterm rather than computing a value.
   *
   * `(if True X 1)` becomes `X`, and `X` was already there: it is the same term
   * moved, and everything else the form held is discarded. A grounded call is
   * the other kind -- `(* 1 1)` becomes `1` and that `1` is a new value the
   * engine computed, however much it looks like an operand -- and answers null.
   * Only the walk can tell them apart, and a drawing that guessed from the text
   * cannot: both look like a form whose answer is spelled the same as one of
   * its children.
   */
  readonly promoted: AtomPath | null;
  /** The equation or binder pattern drawn beside the term. */
  readonly instance: Atom | null;
  /** What the rewrite bound and where each value sat. */
  readonly bindings: readonly Binding[];
  /** Where each value stands after the body replaced the call. */
  readonly carried: readonly Binding[];
  /** The instance with its variables filled. */
  readonly bound: Atom | null;
  /** What the visible step did. */
  readonly label: string;
  /** The word used for what is taking values. */
  readonly subject: string;
  /**
   * Where an in-place binder keeps the pattern it binds and the body it hands
   * over, as paths into the whole term, so the binding is drawn inside the
   * call rather than as a rule instance beside it.
   */
  readonly local: readonly [AtomPath, AtomPath] | null;
  /**
   * Every subterm the rewrite carried to a new place: where it stood in the
   * term and where it stands in what the term became. `bindings` and `carried`
   * pair up into the values an equation carries; this is what a rewrite the
   * walk builds itself carries, such as a `let*` handing its value and body to
   * the `let` it expands into.
   */
  readonly moves: readonly LocalMove[];
  /**
   * How a binder whose values stand outside the scope they are bound in takes
   * them in, relative to the binder form at `at`, and null for any other step.
   * An embedded child prefixes these paths into its parent.
   */
  readonly swallow: Swallow | null;
  /**
   * How a `match` reads its space for the answer this successor stands for,
   * relative to the match form at `at`, and null for any other step.
   */
  readonly fetch: Fetch | null;
  /**
   * Each value the step writes into a state, by its path and the state as the
   * term names it, and each token it binds to a state.
   */
  readonly writes: readonly (readonly [value: AtomPath, state: Atom])[];
  readonly aliases: readonly (readonly [token: Atom, state: Atom])[];
}

/**
 * How a binder takes in values standing outside the scope they are bound in,
 * relative to the binder form: a lambda's arguments, which stand beside the
 * lambda they are applied to, and a `case` key, which stands beside the rows it
 * is tried against. Each value is taken into its pattern and leaves its slot,
 * as Alligator Eggs' alligator eats the family beside her and Visual Lambda's
 * bubble covers its argument (the 2026-09-27 lambda survey, design A, which
 * the user chose). A `let` or `chain` binds a value its own form holds, and
 * takes nothing in.
 */
interface Swallow {
  /** Each pattern and the argument position of the value it takes, as `binderPlaces` pairs them. */
  readonly pairs: readonly (readonly [pattern: AtomPath, value: number])[];
  /** Where rows tried in turn stand, or null. */
  readonly list: AtomPath | null;
  /** The rows the engine tried and refused before the one it took, first to last. */
  readonly refused: readonly number[];
  /** What the step that takes the values in says it did. */
  readonly label: string;
}

/**
 * How a `match` reads its space, for the answer one successor stands for: the
 * verdicts for every candidate, in the order the space holds them,
 * and the atom it takes with the pattern as that atom binds it, the program's
 * own variables kept; `taken` is null for a match that takes nothing, which a
 * recorded failure ends on. The copy lands `onto` the form's
 * pattern, its [2], whose bindings then fill its `template`, its [3], which
 * takes the form's place; a read of a state lands its copy onto the form
 * itself, `[]`, with no template, the value it lands as being the answer.
 */
interface Fetch {
  readonly verdicts: readonly CandidateVerdict[];
  readonly taken: { readonly atom: StoredRef; readonly bound: Atom } | null;
  readonly onto: AtomPath;
  readonly template: AtomPath | null;
}

type SuccessorOptions = Partial<Omit<Successor, "atom">>;

export function successor(atom: Atom, options: SuccessorOptions = {}): Successor {
  return {
    atom,
    at: [],
    promoted: null,
    instance: null,
    bindings: [],
    carried: [],
    bound: null,
    label: "reduce the active expression",
    subject: "equation",
    local: null,
    moves: [],
    swallow: null,
    fetch: null,
    writes: [],
    aliases: [],
    ...options,
  };
}

/** Validate the completed record's explanatory bounds. */
export function validateReductionOptions(
  maxSteps: unknown,
  showPruned: unknown,
  maxEvents: unknown,
  stepOver: unknown,
): asserts maxSteps is number {
  if (!Number.isInteger(maxSteps) || (maxSteps as number) < 1) {
    throw new RangeError(`maxSteps must be a positive integer, got ${String(maxSteps)}`);
  }
  if (typeof showPruned !== "boolean") {
    throw new TypeError(`showPruned must be boolean, got ${typeof showPruned}`);
  }
  if (!Number.isInteger(maxEvents) || (maxEvents as number) < 1) {
    throw new RangeError(`maxEvents must be a positive integer, got ${String(maxEvents)}`);
  }
  // A head is named by a symbol, and a symbol's text is never empty, so a name
  // that is not a non-empty string names nothing a call can be drawn as.
  if (!Array.isArray(stepOver) || stepOver.some((one) => typeof one !== "string" || one === "")) {
    throw new TypeError(`stepOver must be a list of head names, got ${JSON.stringify(stepOver)}`);
  }
}

/** Whether two atoms are equal after engine-variable canonicalisation. */
export function sameAtom(first: Atom, second: Atom): boolean {
  return atomKey(first) === atomKey(second);
}

/** Keep a state unless it puts exactly what the preceding state put on screen. */
function appendState(states: PathState[], state: PathState): void {
  const previous = states.at(-1);
  if (previous === undefined) {
    states.push(state);
    return;
  }
  const sameMatch =
    previous.match === null || state.match === null
      ? previous.match === null && state.match === null
      : sameAtom(previous.match, state.match);
  const unchanged = sameMatch && sameAtom(previous.atom, state.atom);
  // A substitution changes the semantic relation beside a stationary call, a
  // tried pattern refuses a value, a copy is carried out of a space and a
  // step lights a form, writes a state or names one, even when the two atoms
  // themselves have not changed.
  if (!unchanged || state.kind === "substitute" || state.tried.length > 0 || state.fetched.length > 0 ||
    state.verdicts.length > 0 || state.fork !== null ||
    state.lit.length > 0 || state.writes.length > 0 || state.aliases.length > 0) {
    states.push(state);
  }
}

/**
 * One atom as it goes on screen, without the engine's process-local numbering.
 *
 * The same program drew `(f $_10 1)` on its first run and `(f $_20 1)` on its
 * second, changing even the width of its space box
 * [reported 2026-09-03].
 */
export function readable(atom: Atom): Atom {
  return canonicalAtom(atom);
}

/** Replace one path and rebuild its ancestors without consuming call stack. */
export function replaceAt(atom: Atom, path: AtomPath, replacement: Atom): Atom {
  if (path.length === 0) return replacement;
  const ancestors: [Expression, number][] = [];
  let current = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) {
      throw new TypeError("replacement path descends through a non-expression");
    }
    const child = current.items[index];
    if (!Number.isInteger(index) || index < 0 || child === undefined) {
      throw new RangeError(`replacement path has no child ${index}`);
    }
    ancestors.push([current, index]);
    current = child;
  }
  let rebuilt = replacement;
  for (let at = ancestors.length - 1; at >= 0; at -= 1) {
    const [parent, index] = ancestors[at] as [Expression, number];
    const items = [...parent.items];
    items[index] = rebuilt;
    rebuilt = exprOf(items);
  }
  return rebuilt;
}

/** The symbol heading an expression. */
export function headName(atom: Atom): string | null {
  if (!(atom instanceof Expression) || atom.items.length === 0) return null;
  const head = atom.items[0];
  return head instanceof Sym ? head.name : null;
}

/**
 * Where a local binder keeps the value it binds, and each pattern it may bind
 * that value to with the body the binding is for, as paths into the form.
 *
 * `let` and `chain` have one pattern. `case` and `switch` have one per row and
 * bind the first row the engine matches, which is asked of the engine, not
 * decided here. Every one of them evaluates its value before anything binds,
 * whatever its type says about the argument: `chain` is `let` with pattern and
 * value exchanged, which the engine translates through `let`'s own clause and
 * reads its pattern from the second argument [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/special_forms.pl lines 832-833,
 * `translate_special_dl(chain, Args, ...) :- translate_let_dl(Args, ...)`,
 * explained at lines 790-794, "CHAIN IS LET"; and line 1806,
 * `lambda_binder_form([chain, _, Pattern, _], Pattern)`], and `case` and
 * `switch` translate their key before `translate_case` tries the rows in order,
 * committing to the first whose pattern matches [source: the same file, lines
 * 722-747 and 769-778, and _runtime/engine/translator/runtime.pl lines 373-383,
 * `Goal = (Decide -> Then ; Next)`]. A `case` row whose pattern is `Empty` is
 * taken out of the rows and answers only for a key with no answers [source:
 * runtime.pl lines 366-371, `case_default_pair`], which the engine's own choice
 * of row already says. TSMeTTa 0.0.1-alpha.2 types them `(-> Atom Variable Atom
 * %Undefined%)` and `(-> Atom Expression %Undefined%)`
 * [tested 2026-09-27T01:28:15+10:00: ai-tmp/ai-binding-probe-case.mjs].
 *
 * A lambda applied to its arguments, `((|-> Params Body) Args...)`, is `let`
 * with the parameters for the pattern: each parameter binds the argument at
 * its place, each argument evaluated first, and the body is handed over.
 * TSMeTTa applies a written lambda head itself, compiling it once and calling
 * the closure [source: tsmetta@0.0.1-alpha.2
 * _runtime/engine/translator/lowering.pl lines 904-922, case 3b], and gives a
 * lambda no type, `(get-type (|-> ($x) (+ $x 1)))` answering `%Undefined%`, so
 * no argument is held [measured 2026-09-27T04:14:35+10:00:
 * ai-tmp/ai-probe-lambda-heads.mjs]. Without it, a lambda the walk carries was
 * a call it could only jump over, and a lambda one returns had its answer drawn
 * as the closure's name.
 */
export function binderPlaces(atom: Expression): BinderPlaces | null {
  const head = atom.items[0];
  if (head !== undefined && isLambda(head)) {
    const parameters = head.items[1];
    if (!(parameters instanceof Expression) || parameters.items.length !== atom.items.length - 1) {
      return null;
    }
    return {
      values: parameters.items.map((_parameter, at) => at + 1),
      rows: [{
        pairs: parameters.items.map((_parameter, at): readonly [AtomPath, number] => [[0, 1, at], at + 1]),
        region: [0, 1],
        body: [0, 2],
      }],
      list: null,
      label: "apply the lambda to its arguments",
      taking: parameters.items.length === 1
        ? "take the argument into the parameter"
        : "take the arguments into the parameters",
    };
  }
  const name = headName(atom);
  const binding = "hand the body what the pattern bound";
  if (name === "let" && atom.items.length === 4) {
    return { values: [2], rows: [{ pairs: [[[1], 2]], region: [1], body: [3] }], list: null, label: binding, taking: "" };
  }
  if (name === "chain" && atom.items.length === 4) {
    return { values: [1], rows: [{ pairs: [[[2], 1]], region: [2], body: [3] }], list: null, label: binding, taking: "" };
  }
  const rows = atom.items[2];
  if ((name !== "case" && name !== "switch") || atom.items.length !== 3 || !(rows instanceof Expression)) {
    return null;
  }
  // A row that is not a (pattern body) pair is not one `translate_case` reads,
  // so the form is left to the engine whole.
  if (!rows.items.every((row) => row instanceof Expression && row.items.length === 2)) return null;
  return {
    values: [1],
    rows: rows.items.map((_row, index): BinderRow => ({
      pairs: [[[2, index, 0], 1]],
      region: [2, index, 0],
      body: [2, index, 1],
    })),
    list: [2],
    label: binding,
    taking: "take the key into the pattern of the row it matches",
  };
}

/** One way a local binder binds, as paths into the form. */
interface BinderRow {
  /** Each pattern and the argument position of the value it binds, in binding order. */
  readonly pairs: readonly (readonly [pattern: AtomPath, value: number])[];
  /** Where the patterns stand as written, which the drawing fills in place. */
  readonly region: AtomPath;
  /** The body the bindings are handed to. */
  readonly body: AtomPath;
}

/** What `binderPlaces` finds in a binder form. */
interface BinderPlaces {
  /** The argument positions evaluated before anything binds, whatever the rows. */
  readonly values: readonly number[];
  readonly rows: readonly BinderRow[];
  /** Where rows tried in turn stand, for `case` and `switch`; null for a binder of one row. */
  readonly list: AtomPath | null;
  /** What the step that hands the body over says it did. */
  readonly label: string;
  /** What the step that takes values in from outside the scope says it did (`Swallow`). */
  readonly taking: string;
}

/**
 * What each native form a defining rule is drawn for evaluates before it
 * acts, by the number of arguments it is written with: the positions
 * evaluated, every other one passed as written.
 *
 * `let*` evaluates nothing before TSMeTTa rewrites it into nested `let`s
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/special_forms.pl
 * lines 847-850, `letstar_to_rec_let/3`]. The spellings of `map-atom`,
 * `filter-atom` and `foldl-atom` with a variable and a body translate their
 * list, and `foldl-atom` its seed after it, then close over the variables and
 * body [source: special_forms.pl lines 953-968, the `translate_special_dl`
 * clauses for each, and the comment above them, measured there on 2026-08-30:
 * `(map-atom (cdr-atom (a b)) $y (q $y))` answers `((q b))`]. The spellings
 * with a function evaluate their list and their function before any item,
 * keeping every answer of the function, one pass over the list for each:
 * `(map-atom (1 2) (superpose (twice thrice)))` answers `(2 4)` and `(3 6)`,
 * never a function per item [measured 2026-09-28T10:33:32+10:00:
 * ai-tmp/wt-binding/ai-tmp/ai-rules/ai-operator-once.mjs]; a lambda written
 * there is compiled as written [source: _runtime/engine/metta/control.pl
 * lines 2147-2175, `collection_operator`]. `foldl-atom`'s takes its seed as
 * written: `(foldl-atom
 * (cdr-atom (1 2 3)) (seed) (|-> ($a $x) (+ $a $x)))` answers `(Error (+
 * (seed) 2) ...)` where the variable spelling answers 105 [measured
 * 2026-09-28T02:23:01+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-spellings.mjs].
 * The engine's types do not say it: `let*` answers `%Undefined%`, and a
 * collection form's first type is its variable spelling's, which read for the
 * function spelling held the list the engine evaluates [measured
 * 2026-09-28T02:21:52+10:00: ai-tmp/wt-binding/ai-tmp/ai-rules/ai-native-types.mjs].
 */
export const EVALUATED_FIRST: ReadonlyMap<string, ReadonlyMap<number, readonly number[]>> = new Map([
  ["let*", new Map([[2, []]])],
  ["map-atom", new Map([[3, [1]], [2, [1, 2]]])],
  ["filter-atom", new Map([[3, [1]], [2, [1, 2]]])],
  ["foldl-atom", new Map([[5, [1, 2]], [3, [1, 3]]])],
]);

/** The subterm at a path, which the caller knows is there. */
function subtermAt(atom: Atom, path: AtomPath): Atom {
  let current = atom;
  for (const index of path) current = (current as Expression).items[index] as Atom;
  return current;
}

/** Whether `path` is `prefix` or lies under it. */
function under(path: AtomPath, prefix: AtomPath): boolean {
  return prefix.length <= path.length && prefix.every((step, depth) => path[depth] === step);
}

/**
 * The binder form with each value taken into its pattern and out of its slot,
 * where every path of the form went, and what the step carries.
 *
 * `relocate` is total over the form: a path under a taken value goes where the
 * value lands, a path at or under a pattern is gone, since the value replaces
 * it, and every other path keeps its place, less one index for each taken slot
 * before it. The moves are read off it: each value into its pattern; each
 * largest part no pattern lies in whose place the removal shifts, which
 * `stepCarries` carries whole since it is unchanged; and each shifted part a
 * pattern lies in, the list of a `case`'s rows and the row taken, which it
 * carries by its root alone since its content changed, so the list keeps its
 * identity without claiming the place of the pattern the value replaced
 * (`carryOver` takes a whole carry's every node and a changed one's root).
 * Time: O(n) over the form's n subterms.
 */
function swallowed(
  form: Expression,
  pairs: readonly (readonly [pattern: AtomPath, value: number])[],
): { readonly atom: Expression; readonly relocate: (path: AtomPath) => AtomPath | null; readonly moves: LocalMove[] } {
  const taken = new Map(pairs.map(([pattern, value]) => [value, pattern] as const));
  const patterns = pairs.map(([pattern]) => pattern);
  const shift = (index: number): number => index - [...taken.keys()].filter((value) => value < index).length;
  const shifted = (path: AtomPath): AtomPath => (path.length === 0 ? path : [shift(path[0] as number), ...path.slice(1)]);
  const relocate = (path: AtomPath): AtomPath | null => {
    if (path.length === 0) return path;
    const pattern = taken.get(path[0] as number);
    if (pattern !== undefined) return [...shifted(pattern), ...path.slice(1)];
    if (patterns.some((one) => under(path, one))) return null;
    return shifted(path);
  };
  let filled: Atom = form;
  for (const [pattern, value] of pairs) filled = replaceAt(filled, pattern, form.items[value] as Atom);
  const atom = exprOf((filled as Expression).items.filter((_item, index) => !taken.has(index)));
  const moves: LocalMove[] = pairs.map(([pattern, value]): LocalMove => [[value], shifted(pattern)]);
  const pending: AtomPath[] = form.items
    .map((_item, index): AtomPath => [index])
    .filter(([index]) => !taken.has(index as number) && shift(index as number) !== index);
  while (pending.length > 0) {
    const path = pending.pop() as AtomPath;
    if (!patterns.some((one) => under(one, path))) {
      moves.push([path, shifted(path)]);
      continue;
    }
    if (patterns.some((one) => under(path, one))) continue;
    moves.push([path, shifted(path)]);
    (subtermAt(form, path) as Expression).items.forEach((_item, index) => pending.push([...path, index]));
  }
  return { atom, relocate, moves };
}

/**
 * The binder form with the row at `row` of the list at `list` dropped, and each
 * later row moved up a place, as whole moves.
 * Time: O(r) over the list's r rows.
 */
function withoutRow(form: Expression, list: AtomPath, row: number): { readonly atom: Expression; readonly moves: LocalMove[] } {
  const rows = subtermAt(form, list) as Expression;
  const atom = replaceAt(form, list, exprOf(rows.items.filter((_one, index) => index !== row))) as Expression;
  const moves = rows.items
    .slice(row + 1)
    .map((_one, offset): LocalMove => [[...list, row + 1 + offset], [...list, row + offset]]);
  return { atom, moves };
}

/**
 * Which argument positions of a form the engine holds unevaluated: every one
 * but a local binder's value, whose patterns and bodies its own translation
 * holds whatever its type declares (`binderPlaces`), and otherwise the ones
 * the head's type declares. `chain` declares its pattern a `Variable`, and
 * read off the type that position was evaluated, so every `chain` holding its
 * pattern's variable looked like a question about that variable.
 *
 * A form `EVALUATED_FIRST` names holds every argument but the ones it names.
 * Read off its type instead, `let*`'s `%Undefined%` held nothing, and the walk
 * reduced a value inside its list of pairs in place [measured
 * 2026-09-27T05:26:51+10:00: ai-tmp/ai-probe-lambda-letstar.mjs].
 */
function heldPositions(
  form: Expression,
  positions: (head: Atom) => ReadonlySet<number>,
): ReadonlySet<number> {
  const evaluated = EVALUATED_FIRST.get(headName(form) ?? "")?.get(form.items.length - 1);
  if (evaluated !== undefined) {
    return new Set([...form.items.keys()].filter((index) => index > 0 && !evaluated.includes(index)));
  }
  const places = binderPlaces(form);
  if (places === null) return positions(form.items[0] as Atom);
  return new Set([...form.items.keys()].filter((index) => index > 0 && !places.values.includes(index)));
}

/**
 * Every argument a form inside `atom` takes as written, as its path in `atom`:
 * the positions `heldPositions` says the walk leaves to their form rather than
 * reducing first, for every form at every depth, so a drawing can tell which
 * parts wait for the form around them. `(if (> $a 0) (* $a 2) 1)` holds
 * `[2]` and `[3]`, its two branches, and nothing inside them.
 * Time: O(n) over the n subterms of `atom`, with one captured-metadata lookup
 * per expression head.
 */
export function heldArguments(
  atom: Atom,
  positionsOf: (head: Atom) => ReadonlySet<number>,
): AtomPath[] {
  const held: AtomPath[] = [];
  const pending: [Atom, AtomPath][] = [[atom, []]];
  while (pending.length > 0) {
    const [current, path] = pending.pop() as [Atom, AtomPath];
    if (!(current instanceof Expression) || current.items.length === 0) continue;
    const positions = heldPositions(current, positionsOf);
    current.items.forEach((item, index) => {
      const at = [...path, index];
      if (positions.has(index)) held.push(at);
      pending.push([item, at]);
    });
  }
  return held;
}

/**
 * One side of a rewrite as the values and positions a viewer sees.
 *
 * A value comes from one place, so the head reports the first occurrence of a
 * variable. A value goes to every place the body writes it, so the body keeps
 * every occurrence. A gap's value keeps the run it spans and a variable written
 * away from where its value stands keeps where it is written (`analysis.Site`).
 */
export function boundValues(
  foundSites: readonly analysis.Site[],
  firstOnly: boolean,
): Binding[] {
  const held: Binding[] = [];
  const seen = new Set<string>();
  for (const [variable, value, path, run, at] of foundSites) {
    const name = variable.name;
    if (firstOnly) {
      if (seen.has(name)) continue;
      seen.add(name);
    }
    held.push({
      name,
      value: canonicalAtom(value),
      path,
      ...(run === undefined ? {} : { run }),
      ...(at === undefined ? {} : { at }),
    });
  }
  return held;
}

/**
 * Where each part of one value goes, from where it sat to one place it
 * stands: the value whole, or a run of siblings item by item, into the list
 * its projection is or the run it splices into. `(map-atom (1 2 3) $y ...)`'s
 * run `2 3` at [1, 1] goes into the list `(2 3)` at [2, 2, 1] as [1, 1] to
 * [2, 2, 1, 0] and [1, 2] to [2, 2, 1, 1].
 * Time: O(r) over the run's r items.
 */
function valueMoves(from: Binding, to: Binding): LocalMove[] {
  if (from.run === undefined && to.run === undefined) return [[from.path, to.path]];
  const items = from.run ?? (to.run as number);
  const place = (binding: Binding, item: number): AtomPath =>
    binding.run === undefined
      ? [...binding.path, item]
      : [...binding.path.slice(0, -1), (binding.path.at(-1) as number) + item];
  return Array.from({ length: items }, (_unused, item): LocalMove => [place(from, item), place(to, item)]);
}

/** Add the visible rule, substitution, binding, and firing states of a rewrite. */
export function rewriteStates(
  states: PathState[],
  current: Atom,
  found: Successor,
): void {
  if (found.fetch !== null) {
    fetchStates(states, current, found, found.fetch);
    return;
  }
  if (found.local !== null && found.bound !== null && found.swallow !== null) {
    swallowStates(states, current, found, found.local, found.swallow);
    return;
  }
  if (found.local !== null && found.bound !== null) {
    const [pattern, body] = found.local;
    // Keep the binder while its value fills the pattern and then the body.
    // The runtime already supplied the bound pattern and body; no evaluation
    // or substitution by spelling happens in the drawing.
    let filledBody = found.atom;
    for (const index of found.at) filledBody = (filledBody as Expression).items[index]!;
    const filled = replaceAt(replaceAt(current, pattern, found.bound), body, filledBody);
    const holes = boundValues(analysis.sites(current, filled), false);
    appendState(states, pathState(current, "substitute", "bind the pattern and propagate into the body", {
      bindings: found.bindings, holes,
    }));
    appendState(states, pathState(filled, "bind", "materialize the local binding"));
    appendState(states, pathState(found.atom, "reduce", found.label, { redex: found.at, promoted: body }));
    return;
  }
  // Every hole of the equation this rewrite fills, in the order it is written.
  // The equation and its filled copy are the same term, so walking one against
  // the other says where each value LANDS -- which the drawing used to look for
  // by matching a node's text against the variable's name, and so found in
  // painting order rather than from the top down. The filled copy is the
  // equation as the engine instantiates it, a gap spliced to its run, which
  // `matchedSites` reads.
  const holes =
    found.instance === null || found.bound === null
      ? []
      : boundValues(analysis.matchedSites(found.instance, found.bound), false);
  if (found.instance !== null) {
    appendState(
      states,
      pathState(current, "rule", `match against ${atomKey(found.instance)}`, {
        match: found.instance,
        fork: atomKey(found.instance),
      }),
    );
    if (found.bindings.length > 0) {
      appendState(
        states,
        pathState(
          current,
          "substitute",
          `move the call's values into the ${found.subject}'s variables`,
          {
            bindings: found.bindings,
            match: found.instance,
            carried: found.carried,
            holes,
          },
        ),
      );
    }
    if (found.bound !== null) {
      appendState(
        states,
        pathState(current, "bind", `materialize the bound ${found.subject}`, {
          match: found.bound,
        }),
      );
    }
  }
  const moves: (readonly [AtomPath, AtomPath])[] = [];
  for (const binding of found.bindings) {
    for (const carried of found.carried) {
      // A rule's body replaces the call whole, carried out of the rule drawn
      // beside it (`ruleReplacements`), so a body that is one variable's value,
      // `(= (foldl-atom () $acc $a $x $body) $acc)`, already brings that value
      // to the call's place, and a move of the call's own copy there would land
      // a second value in one place.
      if (found.instance !== null && carried.path.join() === found.at.join()) continue;
      if (binding.name === carried.name) moves.push(...valueMoves(binding, carried));
    }
  }
  moves.push(...found.moves);
  appendState(
    states,
    pathState(
      found.atom,
      found.instance === null ? "reduce" : "rule",
      found.label,
      // `at` is where the record places the rewrite, prefixed into the
      // way back up. Recording it is the difference between a drawing knowing
      // which subterm became which and having to align two trees to guess.
      { moves, redex: found.at, promoted: found.promoted, writes: found.writes, aliases: found.aliases },
    ),
  );
}

/**
 * The steps of a binder that takes its values in from outside its scope.
 *
 * First each row the engine refused, tried and dropped in turn, the way HtDP's
 * `cond` drops a false first clause in a step of its own and DrRacket's stepper
 * draws it [source: https://htdp.org/2020-8-1/Book/i1-2.html, rule condfalse,
 * "the first cond-line disappears, leaving the rest of the lines intact"]; the
 * step lights the row and the key and records the key tried against the row's
 * pattern. Then the values taken into their patterns, each leaving its slot,
 * with the binder form lit; then the fills, which leave each pattern for every
 * other occurrence at once, since each variable's first hole is now where its
 * value already stands; the bound form; and the body handed over. Every path
 * after the taking is read off `swallowed`'s one relocation, so the fills, the
 * body and the moves cannot disagree about where anything went.
 */
function swallowStates(
  states: PathState[],
  current: Atom,
  found: Successor,
  [, bodyAt]: readonly [AtomPath, AtomPath],
  swallow: Swallow,
): void {
  const at = found.at;
  const whole = (path: AtomPath): AtomPath => [...at, ...path];
  let form = subtermAt(current, at) as Expression;
  let before = current;
  let dropped = 0;
  const list = swallow.list;
  // A row's index once the rows before it that were dropped are gone.
  const lift = (path: AtomPath): AtomPath =>
    list !== null && path.length > list.length && under(path, list)
      ? [...list, (path[list.length] as number) - dropped, ...path.slice(list.length + 1)]
      : path;
  for (const row of swallow.refused) {
    if (list === null) break;
    const now = row - dropped;
    const pattern: AtomPath = [...list, now, 0];
    const value = (swallow.pairs[0] as readonly [AtomPath, number])[1];
    const refused = atomKey(subtermAt(form, pattern));
    // The key is tried against the row's pattern on a step of its own, the
    // term standing still while a copy of the key goes out to the pattern and
    // back, and the row falls away on the next: on one step the row faded out
    // before the copy came back.
    appendState(states, pathState(before, "reduce", `try the key against ${refused}`, {
      lit: [whole([...list, now]), whole([value])],
      tried: [[whole([value]), whole(pattern)]],
    }));
    const next = withoutRow(form, list, now);
    const after = replaceAt(before, at, next.atom);
    appendState(states, pathState(after, "reduce", `${refused} does not match: drop its row`, {
      moves: next.moves.map(([from, to]): LocalMove => [whole(from), whole(to)]),
    }));
    form = next.atom;
    before = after;
    dropped += 1;
  }
  const taking = swallowed(form, swallow.pairs.map(([pattern, value]) => [lift(pattern), value] as const));
  const taken = replaceAt(before, at, taking.atom);
  appendState(states, pathState(taken, "reduce", swallow.label, {
    moves: taking.moves.map(([from, to]): LocalMove => [whole(from), whole(to)]),
    lit: [at],
  }));
  const moved = (path: AtomPath): AtomPath => {
    const place = taking.relocate(lift(path.slice(at.length)));
    if (place === null) throw new Error(`a binder's value or body at ${JSON.stringify(path)} went nowhere`);
    return whole(place);
  };
  const bindings = found.bindings.map((binding) => ({ ...binding, path: moved(binding.path) }));
  const body = moved(bodyAt);
  let filledBody = found.atom;
  for (const index of at) filledBody = (filledBody as Expression).items[index]!;
  const filled = replaceAt(taken, body, filledBody);
  // Each variable's first hole is where its value now stands, so its fills
  // leave from there; the rest are the body's.
  const holes = [
    ...bindings,
    ...boundValues(analysis.sites(taken, filled), false),
  ];
  appendState(states, pathState(taken, "substitute", "bind the pattern and propagate into the body", {
    bindings, holes,
  }));
  appendState(states, pathState(filled, "bind", "materialize the local binding"));
  appendState(states, pathState(found.atom, "reduce", found.label, { redex: at, promoted: body }));
}

/**
 * The steps of a `match` reading its space, for the answer `found` stands for.
 *
 * First every candidate is judged in place in one step. Multiple taken atoms
 * then fork by their stored occurrence identity, before any copy travels.
 * A copy of each taken atom is carried onto its fork's pattern, the
 * space keeping the atom, on a step that changes no term, as a rule's values
 * fly on its substitute step; the pattern standing bound, the copy landed on
 * it; each binding filling the template from where its value now stands in
 * the pattern, as a lambda's does once its argument is in its parameter; and
 * the filled template handed over in the match's place. Each step up to the
 * binding lights the pattern. A match that takes nothing ends on its verdicts.
 */
function fetchStates(states: PathState[], current: Atom, found: Successor, fetch: Fetch): void {
  const at = found.at;
  const patternAt: AtomPath = [...at, ...fetch.onto];
  const pattern = subtermAt(current, patternAt);
  if (fetch.verdicts.length > 0) {
    appendState(states, pathState(current, "reduce", `judge ${fetch.verdicts.length} candidates together`, {
      lit: [patternAt],
      verdicts: fetch.verdicts.map(one => ({ ...one, pattern: patternAt })),
    }));
  }
  const taken = fetch.taken;
  if (taken === null) return;
  if (fetch.verdicts.filter(one => one.kind === "taken").length > 1) {
    appendState(states, pathState(current, "branch", "fork the taken alternatives together", {
      fork: JSON.stringify(taken.atom), redex: at,
    }));
  }
  appendState(states, pathState(current, "substitute", `copy ${taken.atom.text} onto ${atomKey(pattern)}`, {
    lit: [patternAt],
    fetched: [{ atom: taken.atom, pattern: patternAt }],
  }));
  // A read lands its copy as its answer, which takes the form's place; the
  // walk goes on from there.
  if (fetch.template === null) {
    appendState(states, pathState(found.atom, "reduce", found.label, { lit: [patternAt], redex: at, promoted: null }));
    return;
  }
  const templateAt: AtomPath = [...at, ...fetch.template];
  const bound = replaceAt(current, patternAt, taken.bound);
  appendState(states, pathState(bound, "bind", `${taken.atom.text} matches the pattern`, { lit: [patternAt] }));
  let template = found.atom;
  for (const index of at) template = (template as Expression).items[index]!;
  const filled = replaceAt(bound, templateAt, template);
  // Each variable's first hole is the place in the pattern its value now
  // stands in, so its fills leave from there; the rest are the template's.
  const bindings = boundValues(analysis.sites(pattern, taken.bound), true).map((binding) => ({
    ...binding,
    path: [...patternAt, ...binding.path],
    ...(binding.at === undefined ? {} : { at: [...patternAt, ...binding.at] }),
  }));
  if (bindings.length > 0) {
    const holes = [...bindings, ...boundValues(analysis.sites(bound, filled), false)];
    appendState(states, pathState(bound, "substitute", "bind the pattern and propagate into the template", {
      bindings, holes,
    }));
    appendState(states, pathState(filled, "bind", "materialize the filled template"));
  }
  appendState(states, pathState(found.atom, "reduce", found.label, { redex: at, promoted: templateAt }));
}

/** Pick the highest-priority event represented by simultaneously advanced paths. */
export function frameLabel(
  states: readonly PathState[],
  widened: boolean,
  final: boolean,
): readonly [FrameKind, string] {
  if (final) return ["answer", "completed answer frontier"];
  if (widened) return ["branch", `branch into ${states.length} alternatives`];
  const priority: readonly FrameKind[] = [
    "substitute",
    "bind",
    "rule",
    "reduce",
    "prune",
    "parallel",
    "answer",
    "query",
    "branch",
  ];
  for (const kind of priority) {
    const state = states.find((candidate) => candidate.kind === kind);
    if (state !== undefined) return [kind, state.label];
  }
  return ["reduce", "reduce the active expression"];
}

/** Refine existing classes; equality can split a class, never join two.
 * Time: O(P + A + H log H), P = paths, A = encoded atom and fork bytes,
 * H = resulting heads. Space: O(P + A).
 */
function refinePaths(groups: readonly (readonly number[])[], states: readonly PathState[]): number[][] {
  const refined: number[][] = [];
  for (const group of groups) {
    const split = new Map<string, number[]>();
    for (const index of group) {
      const state = states[index]!;
      const key = JSON.stringify([atomKey(state.atom), state.fork]);
      const members = split.get(key) ?? [];
      members.push(index);
      split.set(key, members);
    }
    refined.push(...split.values());
  }
  return refined.sort((a, b) => a[0]! - b[0]!);
}

/**
 * Advance all answer paths together, emitting one frame per visible change.
 *
 * A path exceeding the frame budget is cut but still ends at the engine's own
 * answer, with the reason in `missing`, where refusing the whole call would
 * lose the drawing of every call whose walk runs past the budget.
 */
export function combinePaths(
  query: Atom,
  answers: readonly Atom[],
  paths: readonly (readonly PathState[])[],
  maxSteps: number,
  missing: string[] | null = null,
  closures: Closures = new Closures(),
  observed?: (made: ReductionFrame, states: readonly PathState[]) => void,
  advance?: (groups: readonly (readonly number[])[], positions: readonly number[]) => ReadonlySet<number>,
): ReductionFrame[] {
  for (const path of paths) {
    if (path.length === 0) throw new RangeError("a reduction path must not be empty");
  }
  const positions = paths.map(() => 0);
  const observations = new Map<ReductionFrame, readonly PathState[]>();
  let groups: number[][] = paths.length === 0 ? [] : [paths.map((_path, index) => index)];
  const frames: ReductionFrame[] = [
    frame([readable(query)], "query", `evaluate ${atomKey(query)}`),
  ];
  let exhausted = true;

  for (let iteration = 0; iteration < maxSteps; iteration += 1) {
    const complete = paths.every(
      (path, index) => (positions[index] as number) === path.length - 1,
    );
    if (complete) {
      exhausted = false;
      break;
    }
    const previous = frames.at(-1) as ReductionFrame;
    const previousCalls = previous.frontier.length - previous.matches.length;
    // Every path's state stands on the frontier, but only a path that took a
    // step this iteration says what happened in it. A path already at its
    // answer stays where it is, and what its last step did was drawn frames
    // ago: taking that again recorded its redex, moves, match and bindings in
    // every later frame (collapse's finished 1 "promoted" [1,0] at each step
    // after it settled).
    const advanced: PathState[] = [];
    const stepped = new Set<number>();
    const selected = advance?.(groups, positions);
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index] as readonly PathState[];
      const position = positions[index] as number;
      if (position < path.length - 1 && (selected === undefined || selected.has(index))) {
        positions[index] = position + 1;
        stepped.add(index);
      }
      advanced.push(path[positions[index] as number] as PathState);
    }
    const steps = advanced.filter((_, index) => stepped.has(index));
    if (steps.length === 0) throw new Error("the event schedule left unfinished paths without a next step");

    const parents = new Map(groups.flatMap((members, head) => members.map(index => [index, head] as const)));
    const refined = refinePaths(groups, advanced);
    const calls = refined.map(members => readable(advanced[members[0]!]!.atom));
    const positionsOf = new Map(refined.flatMap((members, head) => members.map(index => [index, head] as const)));
    const children = new Map<number, number[]>();
    refined.forEach((members, head) => {
      const parent = parents.get(members[0]!)!;
      const siblings = children.get(parent) ?? [];
      siblings.push(head);
      children.set(parent, siblings);
    });
    const born: Born[] = [];
    for (const [from, siblings] of children) if (siblings.length > 1) {
      for (const head of siblings) born.push({ head, from, at: advanced[refined[head]![0]!]!.redex ?? [] });
    }
    groups = refined;
    // A class keeps the name of its first path, including across later splits.
    const names = groups.map(members => members[0] === 0 ? "" : String(members[0]));

    // One instance per (call, equation) pair, named after the lowest path using
    // it. Two equations for `(coin)` are distinct; two answers from one
    // superposed equation share the same visible instance.
    const matches: Match[] = [];
    const instances = new Map<number, Set<string>>();
    for (let pathIndex = 0; pathIndex < advanced.length; pathIndex += 1) {
      const state = advanced[pathIndex] as PathState;
      if (state.match === null || !stepped.has(pathIndex)) continue;
      const call = positionsOf.get(pathIndex)!;
      const equationKey = atomKey(state.match);
      let equations = instances.get(call);
      if (equations === undefined) {
        equations = new Set<string>();
        instances.set(call, equations);
      }
      if (equations.has(equationKey)) continue;
      equations.add(equationKey);
      matches.push({
        path: pathIndex,
        call,
        atom: readable(state.match),
        bindings: state.bindings,
        carried: state.carried,
        holes: state.holes,
      });
    }

    const frontier = [...calls, ...matches.map((match) => match.atom)];
    const sameFrontier =
      frontier.length === previous.frontier.length &&
      frontier.every(
        (atom, index) => atomKey(atom) === atomKey(previous.frontier[index] as Atom),
      );
    const locals = groups.flatMap(members => {
      const index = members.find(index => stepped.has(index) && advanced[index]!.match === null && advanced[index]!.bindings.length > 0);
      return index === undefined ? [] : [{ call: positionsOf.get(index)!, bindings: advanced[index]!.bindings, holes: advanced[index]!.holes }];
    });
    // A frame that changes no term still says something where it binds a
    // value, tries one against a pattern that refuses it, carries a copy out
    // of a space, lights a form, or writes or names a state.
    const says = born.length > 0 || steps.some((state) => state.verdicts.length > 0 || state.tried.length > 0 || state.fetched.length > 0 || state.lit.length > 0 ||
      state.writes.length > 0 || state.aliases.length > 0);
    if (sameFrontier && locals.length === 0 && !says && !matches.some((match) => match.bindings.length > 0)) continue;

    // The answers are reached where every path has ended on its answer; a
    // recorded failed path ends on the candidates which refused it.
    const final = paths.every(
      (path, index) => (positions[index] as number) === path.length - 1 && path.at(-1)?.kind === "answer",
    );
    // Widening counts calls only. An equation arriving beside one call adds a
    // frontier head without branching the computation.
    const [kind, label] = frameLabel(steps, calls.length > previousCalls, final);
    const moves: (readonly [number, AtomPath, AtomPath])[] = [];
    // Where each advancing head was rewritten, which the walk knew and used to
    // throw away. It is what says which subterm became which without anything
    // downstream aligning two trees to work it out. Paths sharing a call took
    // the same step, and it is recorded once.
    const redexes: (readonly [number, AtomPath, AtomPath | null])[] = [];
    // What each step lights and what it tried and refused, read into the frame
    // before it under the head a move's is read under.
    const lit: (readonly [number, AtomPath])[] = [];
    const tried: (readonly [number, AtomPath, AtomPath])[] = [];
    const fetched: (readonly [number, StoredRef, AtomPath, number])[] = [];
    const verdicts: ReductionFrame["verdicts"][number][] = [];
    const writes: (readonly [number, AtomPath, string])[] = [];
    const aliases: (readonly [string, string])[] = [];
    const recorded = new Set<string>();
    const once = (record: readonly unknown[]): boolean => {
      const key = JSON.stringify(record);
      if (recorded.has(key)) return false;
      recorded.add(key);
      return true;
    };
    for (const [index, state] of advanced.entries()) {
      if (!stepped.has(index)) continue;
      const head = positionsOf.get(index);
      if (head === undefined) continue;
      for (const [from, to] of state.moves) if (once(["move", head, from, to])) moves.push([head, from, to]);
      if (state.redex !== null && once(["redex", head, state.redex, state.promoted])) redexes.push([head, state.redex, state.promoted]);
      for (const path of state.lit) if (once(["lit", head, path])) lit.push([head, path]);
      for (const [value, pattern] of state.tried) if (once(["tried", head, value, pattern])) tried.push([head, value, pattern]);
      for (const [value, into] of state.writes) if (once(["write", head, value, text(into)])) writes.push([head, value, text(into)]);
      for (const [token, named] of state.aliases) if (once(["alias", text(token), text(named)])) aliases.push([text(token), text(named)]);
      for (const verdict of state.verdicts) if (once(["verdict", head, verdict])) verdicts.push({ ...verdict, head });
    }
    // A copy a step carries onto a pattern and lays over it lands in the frame
    // after, in the head holding its own path's next term, where the pattern
    // stands bound: each path is one answer, so several copies taken at once
    // land in as many alternatives. That frame's heads are its paths' next
    // states, in path order, as this one's are.
    let after: Map<number, number> | null = null;
    const following = advance?.(groups, positions);
    const nextOf = (index: number): PathState => {
      const path = paths[index] as readonly PathState[];
      const moves = following === undefined || following.has(index);
      return path[Math.min((positions[index] as number) + (moves ? 1 : 0), path.length - 1)] as PathState;
    };
    const lands = (index: number): number => {
      after ??= new Map(refinePaths(groups, paths.map((_path, other) => nextOf(other)))
        .flatMap((members, head) => members.map(path => [path, head] as const)));
      const head = after.get(index);
      if (head === undefined) throw new Error("a copy carried onto a pattern has no frame to land in");
      return head;
    };
    advanced.forEach((state, index) => {
      if (!stepped.has(index)) return;
      const head = positionsOf.get(index);
      if (head === undefined) return;
      for (const one of state.fetched) {
        const record = [head, one.atom, one.pattern, lands(index)] as const;
        if (once(["fetched", ...record])) fetched.push(record);
      }
    });
    const made = frame(frontier, kind, label, { names, matches, locals, moves, redexes, lit, tried, fetched, verdicts, born, writes, aliases });
    frames.push(made);
    if (observed !== undefined) observations.set(made, steps);
  }

  if (exhausted && missing !== null) {
    missing.push(stepsCut(maxSteps));
  }

  // Preserve answer occurrences rather than the unique call set. Duplicate
  // nondeterministic answers are still distinct completed outcomes. Each is
  // drawn as the walk drew it, a closure as its lambda.
  const finalFrontier = answers.map((answer) => readable(closures.drawn(answer)));
  const settled =
    finalFrontier.length > 0
      ? "completed answer frontier"
      : "completed with no answers";
  const last = frames.at(-1) as ReductionFrame;
  const alreadySettled =
    last.frontier.length === finalFrontier.length &&
    last.frontier.every(
      (atom, index) => atomKey(atom) === atomKey(finalFrontier[index] as Atom),
    );
  if (!alreadySettled) {
    // The answers as the engine counts them, where the paths end on each once:
    // an answer the frame before did not draw is another outcome, carried
    // from nothing the run records.
    frames.push(frame(finalFrontier, "answer", settled));
  } else if (last.kind !== "answer") {
    // The frame already draws the answers and is renamed for it, so it keeps
    // what the step into it did; rebuilt bare, the answer lost its redex.
    const answered = { ...last, kind: "answer" as const, label: settled };
    frames[frames.length - 1] = answered;
    const steps = observations.get(last);
    if (steps !== undefined) observations.set(answered, steps);
  }
  // Consumers attach native provenance to frame identity. Notify them after
  // final relabelling, so an answer cannot lose the events that produced it.
  if (observed !== undefined) for (const made of frames) {
    const steps = observations.get(made);
    if (steps !== undefined) observed(made, steps);
  }
  return frames;
}
