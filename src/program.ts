/**
 * Purpose: record one native program run, then compose its frames with stored
 * atoms, waiting calls and completed answers.
 * Guarantees: recordProgram executes the complete source before drawing begins.
 * Every state cell uses that run's handle and its recorded value at the frame
 * [source 2026-09-29T08:04:09+10:00: src/program.ts:programReduction, withNames].
 * Owns resources: callers own engines and spaces; occurrence keys and field
 * cursors live only for this program's frame construction
 * [source 2026-09-29T08:04:09+10:00: src/program.ts:analyseProgram].
 * Guarded by: JavaScript run-to-completion; this module never awaits
 * [source 2026-09-29T08:04:09+10:00: src/program.ts:programReduction, analyseProgram].
 * Decides: FIELD_LIMIT and FIELD_SPACES bound the background field;
 * COLLECTED_UNITS bounds only the status label, never the answer bag.
 * [source 2026-09-29T08:04:09+10:00: src/record-field.ts:RecordedField;
 * src/program.ts:collectedLabel]
 */
import {
  Expression,
  SpaceHandle,
  Sym,
  byCodePoint,
  mapTerm,
  sym,
  type Atom,
  type MeTTa,
  type Space,
} from "tsmetta";
import { Closures } from "./closures.js";
import { canonicalAtom } from "./canonical.js";
import { quoted, text } from "./engine.js";
import { fitting, graphemes, textUnits } from "./layout.js";
import { framesInProgram, laneCount } from "./payload.js";
import {
  DEFAULT_MAX_EVENTS,
  frame,
  renamedFrame,
  type AtomPath,
  type Collected,
  type ReductionFrame,
} from "./reduce-model.js";
import { atomKey, heldArguments } from "./reduce-walk.js";
import { RecordedField, type FieldEntry } from "./record-field.js";
import { holdingOf, recordProgram, type RecordedProgram } from "./record-program.js";
export { FIELD_LIMIT, FIELD_SPACES, LIBRARY_SPACE } from "./record-field.js";
import { installRecorder, type RecordedEvent } from "./record-run.js";
import { reductionFromRecord, renamedWords, selfSpelled, type ReductionOptions } from "./reduction.js";
import { cellsOf, isStateCell, stateCell, subtermAt } from "./regions.js";
import { slotOf } from "./cells.js";
import {
  headIndex,
  isConfiguration,
  programTops,
  queryIndexes,
  runs,
  splitDirectives,
  type TopForm,
} from "./serialize.js";
/**
 * How long the status line's list of a call's answers may run, in cells, the
 * ellipsis included.
 */
export const COLLECTED_UNITS = 60;

/** One call waiting its turn: its program slot and the atom it will run. */
type Standing = readonly [key: string, atom: Atom];

/**
 * Put a program's own forms into the space they will run in.
 *
 * A DEFINITION is loaded by RUNNING its source, `runStatus(source, space)`,
 * which is how a program run from its file loads it, and its `&self` then
 * fires in the space it was run into [measured: `(= (children-of $p) (match
 *   &self (parent $p $c) $c))` run into `&pg-program` this way answers
 *   `value:bob` there; command=`node ai-tmp/program/probe1.mjs`; fixture=a bare
 *   engine with `(parent tom bob)` beside it;
 *   commit=b3a16c331043c09c2d490155a1191abe49699ae5]. `Space.add` of the same
 * equation, read back out of one space and stored in another, fires its `&self`
 * in the space it was added to as well on TSMeTTa 0.0.1-alpha.2
 * [measured 2026-09-26T23:39:29+10:00: ai-tmp/ai-probe-isolation-restore.mjs];
 * running the source keeps a definition on the path the engine loads a
 * program by.
 *
 * A `!`-marked form here is a call being stored as DATA rather than run, so it
 * is added: running it would perform the very call this is not performing.
 * Forms are batched by kind in source ORDER, so the space holds them in the
 * order the program wrote them, which is the order they are drawn in.
 */
export function storeForms(
  engine: MeTTa,
  space: Space,
  forms: readonly TopForm[],
): void {
  let batch: TopForm[] = [];
  const flush = (): void => {
    if (batch.length === 0) return;
    if ((batch[0] as TopForm).bang) space.add(...batch.map((form) => form.atom));
    else engine.runStatus(batch.map((form) => form.source).join("\n"), space);
    batch = [];
  };
  for (const form of forms) {
    if (batch.length > 0 && (batch[0] as TopForm).bang !== form.bang) flush();
    batch.push(form);
  }
  flush();
}

/**
 * Which atomspace a call addresses.
 *
 * The first space it names, which is what a reader sees: `(match &kb ...)` is a
 * question about `&kb` however deeply the reference is buried. A call that
 * names none is about the program's own space, normally displayed as `&self`.
 *
 * A space is named by the engine's handle for it, which its reader makes of a
 * name only where a space of that name is registered: `&counter`, a token a
 * program bound to a state, and `&state-#0`, a state's own handle, are
 * symbols, and a call reading or writing a state stands in the space it runs
 * in [measured 2026-09-28T17:37:13+10:00: ai-tmp/ai-state/ai-kinds.mjs].
 * Read by spelling, `(change-state! &counter 5)` stood in a box of its own
 * named `&counter`.
 */
function callSpace(atom: Atom, own: string): string {
  const pending: Atom[] = [atom];
  // Breadth first, with the read head as an index rather than a shift, so the
  // walk stays linear in the size of the term.
  for (let at = 0; at < pending.length; at += 1) {
    const current = pending[at] as Atom;
    if (current instanceof Expression) {
      pending.push(...current.items);
      continue;
    }
    if (current instanceof SpaceHandle) return text(current);
  }
  return own;
}

/**
 * The run's frames with what the program made drawn as the program knows it:
 * each state in the field, a cell of its own (`stateCell`) holding what it
 * holds, in a box of its own (`regionOf` in src/regions.ts), from the frame
 * whose step makes it on; and each state or space a token names drawn by that
 * token from the frame whose step binds it on.
 *
 * What a state holds at a frame is the last value written into it
 * (`ReductionFrame.writes`), folded over the frames in order. The engine has
 * already completed the run, so the record supplies each earlier value.
 *
 * A token names nothing until its `bind!` has run (`ReductionFrame.aliases`),
 * so what it names is drawn by its handle, `&state-#0`, up to that step and by
 * the token from it on, in the terms and the label. A state's box, which
 * appears with the state, is named the same way. A space's box stands from the
 * first frame a call waiting on it is drawn in, and those calls spell it by
 * the token, so a space, its atoms and each copy read out of it are named by
 * the first token the run binds to it throughout. The handle stays the key of
 * a state's cell and of its box, and what the records name a state by.
 *
 * Each call stands in the box of the space it addresses when its turn comes,
 * `boxes`, by slot, on every frame: a call waiting its turn is drawn in the
 * space it will address, and a call never changes boxes.
 *
 * The cells go before everything else a frame holds, so each head a frame's
 * records count from its focus is still that head.
 * Time: O(F·(A + S)) over F frames of A atoms each and the S states the run
 * makes.
 */
function withNames(
  walked: readonly ReductionFrame[],
  boxes: ReadonlyMap<string, string>,
  events: readonly RecordedEvent[],
  moments: readonly number[],
  initial: readonly (readonly [string, Atom])[],
  closures: Closures,
): ReductionFrame[] {
  const frames = walked;
  const values = new Map<string, Atom>();
  const existing = new Map(initial);
  let cursor = 0;
  const stored = frames.map((current, index): ReductionFrame => {
    const aliases: (readonly [string, string])[] = [];
    while (cursor < events.length && events[cursor]!.id <= moments[index]!) {
      const event = events[cursor++]!;
      if (!("term" in event) || !(event.term instanceof Expression)) continue;
      if (event.kind === "written" || event.kind === "read") values.set(text(event.term.items[0]), closures.drawn(event.term.items[1]!));
      else if (event.kind === "alias") aliases.push([text(event.term.items[0]), text(event.term.items[1])]);
    }
    for (const atom of current.frontier) mapTerm(atom, leaf => {
      const name = text(leaf), value = existing.get(name);
      if (value !== undefined && !values.has(name)) values.set(name, closures.drawn(value));
      return leaf;
    });
    if (aliases.length > 0) current = { ...current, aliases: [...current.aliases, ...aliases] };
    const offset = current.focus?.[0] ?? 0;
    for (const [head, value, handle] of current.writes) {
      // The value is where the step found it, in the frame before, in the
      // cell the head keeps across its step.
      const before = frames[index - 1];
      const cell = cellsOf(current)[offset + head];
      const at = before === undefined || cell === undefined ? -1 : cellsOf(before).indexOf(cell);
      const written = at < 0 ? undefined : subtermAt(before?.frontier[at], value);
      if (written === undefined) {
        throw new Error(`frame ${index} writes ${handle} from head ${head} at ${JSON.stringify(value)}, which the frame before does not hold`);
      }
    }
    if (values.size === 0) return current;
    const made = [...values.keys()];
    const [focusOffset, count] = current.focus ?? [0, current.frontier.length];
    return {
      ...current,
      frontier: [...made.map((handle) => values.get(handle) as Atom), ...current.frontier],
      slots: [...made.map(stateCell), ...cellsOf(current)],
      spaces: [...made.map((handle) => [stateCell(handle), handle] as const), ...current.spaces],
      focus: [focusOffset + made.length, count],
    };
  });
  const given = new Map<string, string>();
  for (const one of stored) for (const [token, handle] of one.aliases) if (!given.has(handle)) given.set(handle, token);
  const spaceName = (name: string): string => (values.has(name) ? name : given.get(name) ?? name);
  const tokens = new Map<string, Atom>();
  let named = { words: renamedWords(new Map()), atom: (value: Atom): Atom => value };
  return stored.map((current) => {
    if (current.aliases.length > 0) {
      for (const [token, handle] of current.aliases) tokens.set(handle, sym(token));
      const words = renamedWords(new Map([...tokens].map(([handle, token]) => [handle, text(token)] as const)));
      named = { words, atom: (value) => handlesRenamed(value, tokens) };
    }
    const stateName = (name: string): string => {
      const token = tokens.get(name);
      return token instanceof Sym ? token.name : name;
    };
    const calls = new Set(cellsOf(current).map(slotOf).filter((slot) => boxes.has(slot)));
    const spaces = [
      ...current.spaces.map(([slot, name]) => [slot, isStateCell(slot) ? stateName(name) : spaceName(name)] as const),
      ...[...calls].map((slot) => [slot, spaceName(boxes.get(slot) as string)] as const),
    ].sort((left, right) => byCodePoint(left[0], right[0]) || byCodePoint(left[1], right[1]));
    return {
      ...renamedFrame(current, named.atom, named.words),
      spaces,
      fetched: current.fetched.map(([head, ref, pattern, lands]) =>
        [head, { ...ref, space: values.has(ref.space) ? stateName(ref.space) : spaceName(ref.space) }, pattern, lands] as const),
      verdicts: current.verdicts.map(verdict => ({ ...verdict, atom: {
        ...verdict.atom, space: spaceName(verdict.atom.space),
      } })),
    };
  });
}

/** A term with each state or space handle `renames` holds replaced by the atom it maps to. */
function handlesRenamed(value: Atom, renames: ReadonlyMap<string, Atom>): Atom {
  if (renames.size === 0) return value;
  return mapTerm(value, (leaf) => (leaf instanceof Sym || leaf instanceof SpaceHandle ? renames.get(leaf.name) ?? leaf : leaf));
}

/**
 * Which space each stored atom on screen belongs to: the space it was read out
 * of, which cannot be recovered from the atom, `(parent tom bob)` naming no
 * space at all. Which space a call stands in is decided once for the whole run
 * (`withNames`), since a call waiting its turn stands in the space it will
 * address when its turn comes, which the forms before it decide.
 */
function spacesOf(field: readonly FieldEntry[]): (readonly [string, string])[] {
  return field.map(([key, , name]) => [key, name] as const).sort(
    (left, right) => byCodePoint(left[0], right[0]) || byCodePoint(left[1], right[1]),
  );
}

/** What the status line says once a call has come off the line. */
function collectedLabel(collected: readonly Collected[]): string {
  const count = collected.length;
  // Measured in the cells every text width is, and cut between grapheme
  // clusters so no answer is cut through a character.
  const spelled = collected.map((item) => atomKey(item.atom)).join(", ");
  const joined =
    textUnits(spelled) > COLLECTED_UNITS
      ? `${fitting(graphemes(spelled), COLLECTED_UNITS - 1).join("")}…`
      : spelled;
  // At least one lane by construction: `laneCount` answers `max(1, ...)`.
  let lanes = 1;
  for (const item of collected) lanes = Math.max(lanes, item.lanes);
  const parallel = lanes < 2 ? "" : ` across ${lanes} lanes in observed order`;
  return `${count} answer${count === 1 ? "" : "s"}${parallel}: ${joined}`;
}

/** The controls for explaining a completed call. */
export interface ProgramBounds {
  /** Explanatory frames before the authoritative final answer. */
  readonly maxSteps: number;
  /** Whether confirmed empty branches should be drawn. */
  readonly showPruned: boolean;
  /** Maximum recorded events expanded into explanatory detail. */
  readonly maxEvents: number;
  /** The heads whose calls are drawn in one step, their equations still firing. */
  readonly stepOver: readonly string[];
}

/** What a program walk accepts beside the source. */
export interface ProgramOptions {
  /**
   * One call to animate, counted among the program's queries, or every call.
   *
   * The rest of the program is still drawn around it and still holds still,
   * which is what the corpus browser asks for when a single head is selected.
   */
  readonly head?: number | null;
  readonly maxSteps?: number;
  readonly showPruned?: boolean;
  readonly maxEvents?: number;
  /**
   * The heads whose calls are drawn in one step: the equation each fires still
   * matches and shows what it bound, and its answer replaces the call in that
   * same step, with nothing of the body between.
   */
  readonly stepOver?: readonly string[];
  /**
   * The bounds, captured before each call, replacing the values above.
   *
   * A program that writes its own drawing bounds into `&mettagrapher`
   * configures the calls that follow the line that wrote it. Reading the policy
   * once before the program ran left a program unable to configure itself at
   * all, so this is a callback rather than a value: the caller's own settings
   * resolver runs again between calls, sees what the last call stored, and the
   * next call's recorded explanation uses it.
   */
  readonly bounds?: () => ProgramBounds;
  /** Read final presentation settings while the complete run is still recording. */
  readonly recorded?: () => void;
}

/** What one whole program did, in the form every drawing layer reads. */
export interface ProgramRun {
  /** Every frame of the whole program, in order. */
  readonly frames: readonly ReductionFrame[];
  /**
   * The engine's answers, call by call, as the engine gives them. The tray
   * draws each one with its closures drawn as lambdas.
   */
  readonly answers: readonly Atom[];
  /**
   * Why a call refused, one message per refusal, in call order.
   *
   * Native evaluation errors and analysis limits travel with the drawing,
   * each spelled `<atom>: <why>`.
   */
  readonly refusals: readonly string[];
  /**
   * Whether every call's recorded explanation is complete.
   *
   * False when any call's reduction came back as its BOUNDARY alone -- the
   * query frame and the answer frame, with nothing between them -- which is
   * what a resource bound stopping the semantic walk leaves. `playerPayload`'s
   * `syntheticBoundary` option carries the same fact negated.
   */
  readonly complete: boolean;
}

/**
 * Reduce a whole program, one `!` call after another, in source order.
 *
 * A program is a sequence of calls, and this walks them the way TSMeTTa's own
 * `run` does: one answer group per `!` directive, in order, each call seeing
 * what the calls before it left behind. Every frame drawn is the WHOLE program,
 * so the calls that have not run yet stay on screen while the current one
 * reduces.
 *
 * Only a SETTLED answer reaches the tray. The steps a call passes through on
 * the way are reductions, not results: what lands is what the call answered,
 * which is the term it stopped reducing at. The call then leaves the program,
 * so the last frame shows every answer the program produced, in order, and
 * nothing still waiting to run.
 *
 * The engine and the space are separate arguments because TSMeTTa separates
 * them: a `Space` is a name and a store, and every ask goes through the surface
 * that owns it.
 */
export function programReduction(
  engine: MeTTa,
  space: Space,
  source: string,
  options: ProgramOptions = {},
): ProgramRun {
  return analyseProgram(programRecord(engine, space, source, options), options);
}

/**
 * Run a whole program once and record it as `programReduction` draws it.
 *
 * recordProgram executes the complete source once. The recorded field advances
 * through its mutations while each call's explanation is assembled.
 *
 * A configuration write, `!(add-atom &mettagrapher ...)`, is not a call and is
 * not drawn: it is performed where the program wrote it, so the calls after it
 * run under what it set, and it is not numbered among the program's forms, so
 * the calls keep the numbers the editor gives them. One written after the last
 * call is performed as well, since it changes no call and the drawing's
 * settings are the whole program's.
 */
export function programRecord(
  engine: MeTTa,
  space: Space,
  source: string,
  options: Pick<ProgramOptions, "head" | "maxEvents" | "bounds" | "recorded"> = {},
): RecordedProgram {
  installRecorder(engine);
  const tops = programTops(engine, source);
  const forms = splitDirectives(tops).content;
  const { indexes, explicit } = queryIndexes(forms);
  if (indexes.length === 0) {
    throw new RangeError("source has no query; add a non-definition atom");
  }
  if (options.head !== null && options.head !== undefined) headIndex(forms, options.head);
  const content = new Set(forms);
  const nativeForms = tops.map(form => ({ ...form,
    bang: content.has(form) || isConfiguration(form.atom) ? runs(form, explicit) : form.bang,
  }));
  return recordProgram(engine, space,
    nativeForms.map(form => `${form.bang ? "!" : ""}${form.source}`).join("\n"), nativeForms, options.bounds, options.recorded,
    options.maxEvents ?? DEFAULT_MAX_EVENTS);
}

/** Build both lanes' frame input from a complete record, even after engine disposal. */
export function analyseProgram(recorded: RecordedProgram, options: Omit<ProgramOptions, "bounds" | "recorded"> = {}): ProgramRun {
  const { source, written: tops, space } = recorded;
  const forms = splitDirectives(tops).content;
  const { indexes, explicit } = queryIndexes(forms);
  const head = options.head ?? null;
  const chosen = head === null ? indexes : [headIndex(forms, head).index];
  const occurrencesByPosition = new Map(recorded.forms.map(form => [form.entry.position, form]));

  // The CALLS still to run. Everything else a program says is an atom, and an
  // atom lives in the space, so it is drawn from the space rather than from the
  // source: a definition appears when the program loads it and a fact appears
  // when a call adds it.
  const standing: Standing[] = indexes.map((position) => [
    `h${position}`,
    (forms[position] as TopForm).atom,
  ]);
  const frames: ReductionFrame[] = [];
  const moments: number[] = [];
  const collected: Collected[] = [];
  const answers: Atom[] = [];
  const refusals: string[] = [];
  // One table for the whole program, so a closure one call stores is drawn as
  // its lambda in the field of every call after it.
  const closures = new Closures();
  let boundary = false;

  // Written once so both paths analyse the record with the same bounds. An
  // option that was not given is left OFF rather than passed as undefined,
  // which is what `exactOptionalPropertyTypes` asks and what lets the reducer's
  // own defaults stand as the one place they are written.
  const asked: ReductionOptions = {
    closures,
    ...(options.maxSteps === undefined ? {} : { maxSteps: options.maxSteps }),
    ...(options.showPruned === undefined ? {} : { showPruned: options.showPruned }),
    ...(options.maxEvents === undefined ? {} : { maxEvents: options.maxEvents }),
    ...(options.stepOver === undefined ? {} : { stepOver: options.stepOver }),
  };

  // Each state or space the program has named, by its handle, the first token
  // first, and the names learned since a frame last said so, which the next
  // frame drawn says (`ReductionFrame.aliases`).
  const named = new Map<string, string>();
  for (const event of recorded.events) if (event.kind === "alias" && event.term instanceof Expression) {
    const handle = text(event.term.items[1]);
    if (!named.has(handle)) named.set(handle, text(event.term.items[0]));
  }
  const field = new RecordedField(recorded, closures, named);
  const self = field.self;
  const drawn = (made: readonly ReductionFrame[], moment: number): void => {
    frames.push(...made);
    moments.push(...made.map(() => moment));
  };

  // Waiting forms use the tokens captured at this native source boundary.
  const read = tops.map((form) => form.atom);
  const topOf = new Map(tops.map((form, index) => [form, index] as const));
  const reread = (atoms: readonly Atom[]): void => {
    atoms.forEach((atom, index) => { read[index] = canonicalAtom(selfSpelled(atom, space, self)); });
    standing.forEach(([key], index) => {
      standing[index] = [key, read[topOf.get(forms[Number(key.slice(1))] as TopForm) as number] as Atom];
    });
  };
  // The space each call addresses when its turn comes, by slot (`withNames`).
  const boxes = new Map<string, string>();

  const program = new Set(forms);
  let position = -1;
  for (const [top, written] of tops.entries()) {
    const occurrence = occurrencesByPosition.get(top);
    if (occurrence === undefined) break;
    reread(occurrence.before.read);
    const form: TopForm = { ...written, atom: read[top] as Atom };
    if (isConfiguration(form.atom)) {
      continue;
    }
    // A `(style ...)` block only says how to draw.
    if (!program.has(written)) continue;
    position += 1;
    const slot = `h${position}`;
    if (!chosen.includes(position)) {
      if (runs(form, explicit)) boxes.set(slot, callSpace(form.atom, self.name));
      continue;
    }
    const at = standing.findIndex(([key]) => key === slot);
    if (at < 0) throw new Error(`the program walk lost the call at ${slot}`);
    // The space AS IT STANDS. It grows while the program runs, so the field the
    // calls sit in fills as they add to it.
    const query = form.atom;
    boxes.set(slot, callSpace(form.atom, self.name));
    // Read before execution and outside the refusal path, because a
    // caller's resolver refusing is the caller's refusal and not this call's.
    const under: ReductionOptions = occurrence.before.bounds === undefined ? asked : { closures, ...occurrence.before.bounds };
    const reduction = reductionFromRecord(query, occurrence.answers, occurrence.events,
      occurrence.before.holding, space, self, under, occurrence.failure);
    boundary = boundary || reduction.boundaryOnly;
    // A drawing bound limits explanation, while the recorded run is complete.
    for (const reason of reduction.missing) refusals.push(`${text(query)}: ${reason}`);
    // How far each call still standing is from its own turn, which is what says
    // where the attention belongs.
    const remaining = chosen.slice(chosen.indexOf(position));
    const turns = new Map<string, number>();
    remaining.forEach((other, distance) => {
      const key = `h${other}`;
      if (standing.some(([standingKey]) => standingKey === key)) turns.set(key, distance);
    });
    // What each call still waiting its turn takes as written, so a call's
    // lines are held while it waits as they are once its turn comes; the call
    // reducing has its own captured metadata, and a stored atom is
    // evaluated nowhere and has none. Read before this call's effects for the
    // frames it ran in and after them for the frames it leaves, since an
    // effect can declare a type.
    const heldWhileWaiting = (holding: typeof occurrence.before.holding): ReadonlyMap<string, readonly AtomPath[]> =>
      new Map(standing.map(([key, atom]) => [key, heldArguments(atom, holdingOf(holding))] as const));
    const withWaiting = (made: ReductionFrame, waiting: ReadonlyMap<string, readonly AtomPath[]>): ReductionFrame => {
      const [offset, count] = made.focus ?? [0, made.frontier.length];
      const added = (made.slots ?? []).flatMap((key, index) =>
        index >= offset && index < offset + count
          ? []
          : (waiting.get(key) ?? []).map((path): readonly [number, AtomPath] => [index - offset, path]),
      );
      return added.length === 0 ? made : { ...made, held: [...made.held, ...added] };
    };
    const waitingBefore = heldWhileWaiting(occurrence.before.holding);
    // The calls as they read before this call's effects, which a token it
    // binds changes in the calls after it.
    const readBefore = [...standing];
    reread(occurrence.after.read);
    const waitingAfter = heldWhileWaiting(occurrence.after.holding);

    const compose = (
      shown: readonly ReductionFrame[],
      around: readonly FieldEntry[],
      waiting: ReadonlyMap<string, readonly AtomPath[]>,
      calls: readonly Standing[],
    ): ReductionFrame[] =>
      framesInProgram(
        shown,
        [...around, ...calls.slice(0, at)],
        calls.slice(at + 1),
        slot,
        collected,
        turns,
        spacesOf(around),
      ).map((made) => withWaiting(made, waiting));

    // Every frame sees the native occurrences alive at its causal event.
    // The final frame also updates waiting forms with the tokens now bound.
    for (let index = 0; index < reduction.frames.length - 1; index++) {
      const moment = Math.min(occurrence.end, Math.max(occurrence.entry.id, reduction.moments[index]!));
      drawn(compose([reduction.frames[index]!], field.at(moment), waitingBefore, readBefore), moment);
    }
    const settled = field.at(occurrence.end);
    drawn(compose(reduction.frames.slice(-1), settled, waitingAfter, standing), occurrence.end);
    const lanes = laneCount(reduction.frames);
    reduction.answers.forEach((answer, index) => {
      collected.push({ key: `${slot}#${index}`, atom: closures.drawn(answer), lane: index % lanes, lanes });
    });
    answers.push(...reduction.answers);
    standing.splice(at, 1);
    const following = chosen.slice(chosen.indexOf(position) + 1);
    const waiting: (readonly [string, number])[] = [];
    following.forEach((other, distance) => {
      const key = `h${other}`;
      if (standing.some(([standingKey]) => standingKey === key)) waiting.push([key, distance]);
    });
    // The final tray belongs to the completed program, including definitions
    // and presentation settings following its last executable query.
    const moment = head === null && following.length === 0 ? recorded.events.at(-1)?.id ?? occurrence.end : occurrence.end;
    const arrived = field.at(moment);
    drawn([
      withWaiting(frame(
        [
          ...arrived.map(([, atom]) => atom),
          ...standing.map(([, atom]) => atom),
        ],
        "answer",
        collectedLabel(collected),
        {
          focus: [0, 0],
          slots: [
            ...arrived.map(([key]) => key),
            ...standing.map(([key]) => key),
          ],
          collected: [...collected],
          turns: waiting.sort(
            (left, right) => byCodePoint(left[0], right[0]) || left[1] - right[1],
          ),
          spaces: spacesOf(arrived),
        },
      ), waitingAfter),
    ], moment);
  }
  if (frames.length === 0) {
    const failed = recorded.forms.find(form => form.failure !== null);
    throw new RangeError(
      failed === undefined ? `no call in this program reduces: ${quoted(source)}` : `source stopped before the selected call: ${failed.failure}`,
    );
  }
  if (recorded.failure !== null && !refusals.some(reason => reason.includes(recorded.failure!))) {
    refusals.push(recorded.failure);
    boundary = true;
  }
  // A call that never came to its turn addresses what it reads as now.
  for (const position of indexes) {
    const slot = `h${position}`;
    const at = topOf.get(forms[position] as TopForm);
    if (!boxes.has(slot) && at !== undefined) boxes.set(slot, callSpace(read[at] as Atom, self.name));
  }
  return {
    frames: withNames(frames, boxes, recorded.events, moments, recorded.states, closures),
    answers,
    refusals,
    complete: !boundary,
  };
}
