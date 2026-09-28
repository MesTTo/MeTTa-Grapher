/**
 * Purpose: reduce a whole program, one `!` call after another in source order,
 *   into the semantic frames every drawing layer consumes, with the calls that
 *   have not run yet still on screen and the answers landing on the belt.
 * Assumes: `reductionTrace` leaves every space as it found it, so a call's
 *   effects have to be applied here; `engine.spaces()` is the whole registry a
 *   program can reach; a stored equation carries engine-numbered variables
 *   that differ from run to run [tested 2026-09-27T00:48:32+10:00: test/reduction.test.ts "a
 *   photograph puts every space back in the order it held, on success and on
 *   failure"].
 * Guarantees: every frame is the WHOLE program; a call that refuses comes off
 *   the line with its reason and the calls after it still run; a call's writes
 *   are on screen in the frame that answers rather than a beat later; and
 *   nothing this module draws is a space this package or the engine owns. A
 *   write to `&mettagrapher` the program runs takes effect where the program
 *   wrote it, before the calls after it, and is never drawn or numbered among
 *   the calls. [tested 2026-09-26T22:52:44+10:00: test/program.test.ts over the
 *   configuration cases in test/fixtures/program-cases.json]
 *   Each form is read as MeTTa reads a program, with the tokens the forms
 *   before it bound (`readSources`), and a token one program binds reaches no
 *   program after it; a state a token names is drawn by the token from the
 *   step that binds it, and a space by its token throughout, whether or not
 *   that step is animated; each call stands in the box of the space it
 *   addresses when its turn comes, on every frame; each state is drawn as a
 *   cell of its own holding the last value written into it, from the step
 *   that makes it (`withNames`) [tested
 *   2026-09-28T20:08:40+10:00: test/program.test.ts "a form is read with the
 *   tokens the forms before it bound, as MeTTa reads a program", "a token one
 *   program binds is read in no program after it" and "a space the engine
 *   made is drawn by the token bound to it, animated or not, and a call on
 *   it stands in its box throughout"; test/state-walk.test.ts].
 *   A closure in a space, on the belt or in a call's frames is drawn as the
 *   lambda it was made from wherever one of the program's walks met that
 *   lambda, through one table the calls share, while `answers` keeps the
 *   engine's own atoms [tested 2026-09-27T05:36:59+10:00: test/closure-drawing.test.ts].
 *   A frame's `held` names what every call on screen takes as written, a call
 *   waiting its turn as when its turn comes, read with the types in force
 *   before the call's effects for the frames it ran in and after them for the
 *   frames it leaves, and nothing of a stored atom's [tested
 *   2026-09-27T18:38:33+10:00: test/held-edges.test.ts "is held while its call
 *   waits as when its turn comes" and "nowhere else"].
 * Fails when: the source holds no call, or no call in it reduces. Both refuse
 *   rather than answering an empty animation [tested 2026-09-27T11:19:08+10:00:
 *   test/program.test.ts "a program with no call at all" and "a program whose
 *   only call refuses"].
 * Owns resources: none. The per-engine field cache below is keyed weakly by
 *   engine [source: src/program.ts `readings`, a WeakMap keyed by engine].
 * Guarded by: JavaScript run-to-completion. The field cache is read and written
 *   inside one synchronous walk, and nothing here awaits [source
 *   2026-09-27T11:25:47+10:00: src/program.ts holds no await, and `readings`
 *   is read and written only in `heldAtoms`].
 * Decides: `FIELD_LIMIT`, `FIELD_SPACES` and `LIBRARY_SPACE` are the drawing's
 *   own bounds on how much of an atomspace reaches a finite canvas, and
 *   `COLLECTED_UNITS` how much of a call's answers the status line spells out.
 * [tested 2026-09-27T02:06:10+10:00: test/program.test.ts]
 */

import {
  EffectClass,
  Expression,
  MettaError,
  SpaceHandle,
  Sym,
  byCodePoint,
  effectRank,
  mapTerm,
  sym,
  type Atom,
  type MeTTa,
  type Space,
} from "tsmetta";
import { ANALYSIS_SPACE, generated } from "./analysis.js";
import { canonicalAtom } from "./canonical.js";
import { Closures } from "./closures.js";
import { quoted, storedAtoms, text } from "./engine.js";
import { fitting, graphemes, textUnits } from "./layout.js";
import { framesInProgram, laneCount } from "./payload.js";
import {
  frame,
  renamedFrame,
  type AtomPath,
  type Collected,
  type Reduction,
  type ReductionFrame,
} from "./reduce-model.js";
import { atomKey, heldArguments, heldByIdentity, machineVariables } from "./reduce-walk.js";
import { effectsOf, isInfrastructure } from "./reduce-isolation.js";
import { reductionTrace, renamedWords, selfSpelled, type ReductionOptions } from "./reduction.js";
import { cellsOf, isStateCell, stateCell, subtermAt } from "./regions.js";
import { slotOf } from "./cells.js";
import {
  DIRECTIVE_SPACE,
  headIndex,
  isConfiguration,
  programTops,
  queryIndexes,
  runs,
  splitDirectives,
  tracedClaim,
  type TopForm,
} from "./serialize.js";

/**
 * How many of a space's atoms are drawn behind the calls. A space can hold a
 * bajillion atoms and a canvas cannot, so the most recent are shown: those are
 * the ones the program has just been working with.
 */
export const FIELD_LIMIT = 32;

/**
 * The library space, which every program has and no program wrote. It holds the
 * engine's own definitions, so drawing a box round it would draw a box round
 * the language.
 */
export const LIBRARY_SPACE = "&metta";

/**
 * How many spaces are drawn at once. Each is a box on a finite canvas, and a
 * program that binds more gets its own space, which is where a program that
 * says nothing about spaces puts everything, and the fullest of the rest.
 */
export const FIELD_SPACES = 4;

/**
 * How long the status line's list of a call's answers may run, in cells, the
 * ellipsis included.
 */
export const COLLECTED_UNITS = 60;

/** One atom of the drawn field: its key, the atom, and the space holding it. */
type FieldEntry = readonly [key: string, atom: Atom, space: string];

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

/** The name an equation or declaration DEFINES, if it defines one. */
function defines(atom: Atom): string | null {
  if (!(atom instanceof Expression)) return null;
  const items = atom.items;
  if (items.length < 2) return null;
  const head = text(items[0] as Atom);
  if (head !== "=" && head !== ":") return null;
  let defined = items[1] as Atom;
  if (defined instanceof Expression && defined.items.length > 0) {
    defined = defined.items[0] as Atom;
  }
  return defined instanceof Expression ? null : text(defined);
}

/**
 * Whether this atom is one the ENGINE defined, rather than the program.
 *
 * A specialization is stored as an ordinary equation whose head is a name the
 * specializer minted, so what marks it is the NAME, and the names come from the
 * engine's own table rather than from their shape: `(origin-of ...)` is the
 * reflection that cannot tell one from the function it specializes.
 */
function engineWritten(atom: Atom, made: ReadonlySet<string>): boolean {
  if (made.size === 0) return false;
  const defined = defines(atom);
  return defined !== null && made.has(defined);
}

/**
 * The last read of each space, by engine and name, with the content hash it was
 * read at.
 *
 * A space is read once per head to draw it, and the same head reads it twice,
 * while a space can hold far more atoms than the `FIELD_LIMIT` it shows. The
 * engine's own content hash is one crossing and settles whether the last read
 * still stands.
 *
 * Keyed by ENGINE as well as by name. Two engines in one process hold their own
 * `&self`, and a digest is over content, so a name-only cache would answer the
 * second engine with the first engine's atoms as soon as the two agreed on
 * content.
 */
const readings = new WeakMap<MeTTa, Map<string, readonly [string, readonly Atom[]]>>();

/** The atoms one space is drawn from, re-read only when it has changed. */
function heldAtoms(engine: MeTTa, name: string): readonly Atom[] {
  let digest: string;
  try {
    digest = engine.space(name).digest();
  } catch (error) {
    // A space holding a live host object has no content hash, so it is read
    // every time rather than cached against nothing.
    if (!(error instanceof MettaError)) throw error;
    return storedAtoms(engine, name).slice(-FIELD_LIMIT);
  }
  let cache = readings.get(engine);
  if (cache === undefined) {
    cache = new Map();
    readings.set(engine, cache);
  }
  const seen = cache.get(name);
  if (seen !== undefined && seen[0] === digest) return seen[1];
  const atoms = storedAtoms(engine, name).slice(-FIELD_LIMIT);
  cache.set(name, [digest, atoms]);
  return atoms;
}

/**
 * Which spaces get a box, when a program has bound more than fit: `own`, the
 * program's space, and the fullest of the others, a tie going to the name the
 * program gave the space (`named`), else the engine's.
 */
function shownSpaces(engine: MeTTa, names: readonly string[], own: string, named: ReadonlyMap<string, string>): string[] {
  if (names.length <= FIELD_SPACES) return [...names];
  const others = names.filter((name) => name !== own);
  const populated = others.map((name): readonly [number, string] => {
    try {
      // Counted rather than READ: `size` is one crossing and decodes nothing,
      // where reading the atoms to count them decoded every one of a growing
      // space on every head.
      return [engine.space(name).size, name];
    } catch (error) {
      if (!(error instanceof MettaError)) throw error;
      return [0, name];
    }
  });
  // The fullest spaces, a tie on the count going to the name read first, then
  // back into the engine's own sorted order so the boxes are laid out the same
  // way whichever ones were chosen.
  const ranked = [...populated].sort(
    (left, right) => right[0] - left[0] || byCodePoint(named.get(left[1]) ?? left[1], named.get(right[1]) ?? right[1]),
  );
  const room = names.includes(own) ? FIELD_SPACES - 1 : FIELD_SPACES;
  const chosen = new Set([own, ...ranked.slice(0, room).map(([, name]) => name)]);
  return names.filter((name) => chosen.has(name));
}

/** Every name these spaces DEFINE, which is what can have been generated. */
function definedHeads(engine: MeTTa, names: readonly string[]): Set<string> {
  const heads = new Set<string>();
  for (const name of names) {
    let atoms: readonly Atom[];
    try {
      atoms = heldAtoms(engine, name);
    } catch (error) {
      if (!(error instanceof MettaError)) throw error;
      continue;
    }
    for (const atom of atoms) {
      const defined = defines(atom);
      if (defined !== null) heads.add(defined);
    }
  }
  return heads;
}

/**
 * Every atomspace the program has, and what is in it, newest last.
 *
 * Keyed by what the atom IS, so an atom that stays in the space keeps its place
 * in the field for the whole run and an atom a call adds appears where there is
 * room, rather than everything shuffling each time the space grows.
 *
 * Reading only `&self` drew nothing at all for a program whose content is in a
 * space it bound: `ch19-spaces-backed-by-anything` leaves `&self` empty and
 * puts all nine atoms in `&family-parent` and `&family-child`.
 *
 * A space is named as the PROGRAM names it. A program is usually reduced in a
 * space of its own, which the engine names something of its own: labelling
 * boxes with the engine's handle put a different name on the same box every
 * time the same program was drawn.
 *
 * A closure the space holds is drawn as the lambda it was made from, when a
 * walk of the program met that lambda: `(cell lambda_a691890b47ffa3ea)` is
 * drawn `(cell (|-> ($x) (* $x 2)))`.
 */
function programField(engine: MeTTa, space: Space, closures: Closures, named: ReadonlyMap<string, string>): FieldEntry[] {
  const own = space.name === "" ? "&self" : space.name;
  // The matcher's own space is this library's, not the program's: it holds the
  // declaration a rewrite is read through and nothing a program wrote.
  // `isInfrastructure` is the one word for it and the engine's own spaces, and
  // the grapher's configuration is hidden too, since it says how to draw the
  // rest.
  const hidden = new Set([LIBRARY_SPACE, ANALYSIS_SPACE, DIRECTIVE_SPACE]);
  if (own !== "&self") {
    // The program is running in a space of its own, which IS its `&self`. The
    // engine root is still registered and holds whatever the last program left
    // in it, which is nothing this program said.
    hidden.add("&self");
  }
  let names: string[];
  try {
    names = engine
      .spaces()
      .map((identity) => engine.space(identity).name)
      .filter((name) => !hidden.has(name) && !isInfrastructure(name));
  } catch (error) {
    if (!(error instanceof MettaError)) throw error;
    names = [own];
  }
  if (names.length === 0) names = [own];
  const shown = shownSpaces(engine, names, own, named);
  // What the engine wrote for itself while the program ran, asked about the
  // heads this field actually holds. `lib_reflect` answers per name, and a
  // program defines few enough of them that one pass over the field is cheap.
  const made = generated(engine, definedHeads(engine, shown));
  const field: FieldEntry[] = [];
  const seen = new Map<string, number>();
  for (const name of shown) {
    const label = name === own ? "&self" : name;
    let atoms: readonly Atom[];
    try {
      atoms = heldAtoms(engine, name);
    } catch (error) {
      if (!(error instanceof MettaError)) throw error;
      continue;
    }
    for (const atom of atoms) {
      if (engineWritten(atom, made)) continue;
      // A stored equation carries the machine names the engine gave its
      // variables, and those differ from run to run: drawing them made the same
      // program render differently twice. Read them as a reader would.
      const [readable] = machineVariables(canonicalAtom(closures.drawn(atom)));
      const spelled = text(readable);
      const count = (seen.get(spelled) ?? 0) + 1;
      seen.set(spelled, count);
      field.push([`s${count}:${spelled}`, readable, label]);
    }
  }
  return field;
}

/**
 * Which atomspace a call addresses.
 *
 * The first space it names, which is what a reader sees: `(match &kb ...)` is a
 * question about `&kb` however deeply the reference is buried. A call that
 * names none is about `&self`, which is where a program that says nothing about
 * spaces puts everything.
 *
 * A space is named by the engine's handle for it, which its reader makes of a
 * name only where a space of that name is registered: `&counter`, a token a
 * program bound to a state, and `&state-#0`, a state's own handle, are
 * symbols, and a call reading or writing a state stands in the space it runs
 * in [measured 2026-09-28T17:37:13+10:00: ai-tmp/ai-state/ai-kinds.mjs].
 * Read by spelling, `(change-state! &counter 5)` stood in a box of its own
 * named `&counter`.
 */
function callSpace(atom: Atom): string {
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
  return "&self";
}

/**
 * The run's frames with what the program made drawn as the program knows it:
 * each state in the field, a cell of its own (`stateCell`) holding what it
 * holds, in a box of its own (`regionOf` in src/regions.ts), from the frame
 * whose step makes it on; and each state or space a token names drawn by that
 * token from the frame whose step binds it on.
 *
 * A call's walk runs in a snapshot of the engine, which numbers what it makes
 * on from where the engine stands, so a state or a space the walk made is not
 * the one the call's own run made: `sameAs` names the run's handle for each of
 * the walk's that a token reaches, and every frame is read with the run's.
 *
 * What a state holds at a frame is the last value written into it
 * (`ReductionFrame.writes`), folded over the frames in order, since a call's
 * walk leaves nothing behind in the engine, the states it makes included, so
 * the engine cannot be asked what one held part way through.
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
  sameAs: ReadonlyMap<string, Atom>,
  boxes: ReadonlyMap<string, string>,
): ReductionFrame[] {
  const byRun = renamedWords(new Map([...sameAs].map(([made, run]) => [made, text(run)] as const)));
  const frames = sameAs.size === 0 ? walked : walked.map((one) => ({
    ...renamedFrame(one, (value) => handlesRenamed(value, sameAs), byRun),
    writes: one.writes.map(([head, value, state]) => [head, value, byRun(state)] as const),
    aliases: one.aliases.map(([token, state]) => [token, byRun(state)] as const),
    fetched: one.fetched.map(([head, ref, pattern, lands]) =>
      [head, { ...ref, space: byRun(ref.space), text: byRun(ref.text) }, pattern, lands] as const),
    verdicts: one.verdicts.map(verdict => ({ ...verdict, atom: {
      ...verdict.atom, space: byRun(verdict.atom.space), text: byRun(verdict.atom.text),
    } })),
  }));
  const values = new Map<string, Atom>();
  const stored = frames.map((current, index): ReductionFrame => {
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
      values.set(handle, written);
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
 * Each symbol a form was written with where the loader now reads an atom in
 * its place, with that atom: the tokens that have been bound, read off the
 * form as written and as the program reads it, place by place.
 * Time: O(n) over the n places the two share.
 */
function tokensRead(written: Atom, read: Atom): (readonly [string, Atom])[] {
  const found: (readonly [string, Atom])[] = [];
  const pending: (readonly [Atom, Atom])[] = [[written, read]];
  while (pending.length > 0) {
    const [was, now] = pending.pop() as readonly [Atom, Atom];
    if (was instanceof Sym && !(now instanceof Sym && now.name === was.name)) found.push([was.name, now]);
    else if (was instanceof Expression && now instanceof Expression && was.items.length === now.items.length) {
      was.items.forEach((item, index) => pending.push([item, now.items[index] as Atom]));
    }
  }
  return found;
}

/**
 * Forms' source, each text a form's, read as the program reads them at this
 * point: through the engine's loader, which replaces every token a `bind!` has
 * registered with the atom bound to it, as MeTTa reads a program
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/metta/control.pl `'bind!'`,
 * "replaced with an atom during the parsing of the rest of the program", and
 * `substitute_bound_tokens`]. `engine.forms` reads with no token at all, and
 * a read left `&k` a symbol that `get-state` then refused, where the loader
 * reads `(get-state &state-#0)` [measured 2026-09-28T18:06:47+10:00:
 * ai-tmp/ai-state/ai-quote-read.mjs]. Each is read quoted, so nothing in it
 * runs, in the program's own space, whose `&self` the loader reads as that
 * space and which is spelled `&self` again (`selfSpelled`).
 * Time: one loader run over the texts.
 */
function readSources(engine: MeTTa, space: Space, sources: readonly string[]): Atom[] {
  if (sources.length === 0) return [];
  const groups = engine.run(sources.map((one) => `!(quote ${one})`).join("\n"), space);
  return sources.map((one, index) => {
    const answers = groups[index]?.answers ?? [];
    const [atom] = answers;
    if (answers.length !== 1 || atom === undefined) {
      throw new Error(`the loader read ${quoted(one)} as ${answers.length} atoms`);
    }
    return selfSpelled(atom, space, engine.self);
  });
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

/** The four resource bounds one call runs under. */
export interface ProgramBounds {
  /** Explanatory frames before the authoritative final answer. */
  readonly maxSteps: number;
  /** Whether confirmed empty branches should be drawn. */
  readonly showPruned: boolean;
  /** Maximum public trace events retained for corroborating detail. */
  readonly maxEvents: number;
  /** Engine inferences available to derivation and visual path analysis. */
  readonly maxInferences: number;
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
  readonly maxInferences?: number;
  /**
   * The four bounds, re-read before EACH call, replacing the four above.
   *
   * A program that writes its own trace policy into `&mettagrapher`
   * configures the calls that follow the line that wrote it. Reading the policy
   * once before the program ran left a program unable to configure itself at
   * all, so this is a callback rather than a value: the caller's own settings
   * resolver runs again between calls, sees what the last call stored, and the
   * next call runs under it.
   */
  readonly bounds?: () => ProgramBounds;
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
   * Three things refuse and all three land here, each spelled `<atom>: <why>`:
   * a call whose reduction refused, a form the program could not store or run
   * for its effects, and a corroborating channel that refused inside a call
   * that otherwise answered. The last costs DETAIL rather than the call, and it
   * travels with the drawing so a three-frame animation of a program that ran
   * for six seconds says why it is three frames.
   */
  readonly refusals: readonly string[];
  /**
   * Whether every call ran, or a bound stopped the walk.
   *
   * False when any call's reduction came back as its BOUNDARY alone -- the
   * query frame and the answer frame, with nothing between them -- which is
   * what a resource bound stopping the semantic walk leaves. `playerPayload`'s
   * `syntheticBoundary` option carries the same fact negated.
   */
  readonly complete: boolean;
}

/** Whether a thrown value is a call refusing, not this package failing. */
function refused(error: unknown): boolean {
  // A refusal is a `MettaError` from the engine or a `RangeError` from this
  // package's own checks. A channel that refuses AND leaves a space unrestored
  // arrives as one AggregateError from the isolation's cleanup, and both halves
  // are still refusals.
  if (error instanceof MettaError || error instanceof RangeError) return true;
  return (
    error instanceof AggregateError &&
    error.errors.length > 0 &&
    error.errors.every((held: unknown) => refused(held))
  );
}

/** One refusal as a run records it: the subject, the class, the reason. */
function refusal(subject: Atom, error: unknown): string {
  const named = error instanceof Error ? error : new Error(String(error));
  return `${text(subject)}: ${named.name}: ${named.message}`;
}

function sameDigests(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((held, at) => held === right[at]);
}

/**
 * Run one form for its effects where the program is running, as its `!` line
 * runs, answering why it refused, or null when it did not.
 *
 * The form's `&self` resolves to the space it is evaluated in: over the 96
 * programs of the catalog, the teaching cases and the test programs,
 * evaluating each built form leaves every space holding what it holds after
 * rewriting that `&self` to the space's handle first
 * [measured 2026-09-27T00:03:19+10:00: ai-tmp/ai-probe-isolation-rehome.mjs].
 */
export function runForEffects(engine: MeTTa, space: Space, form: TopForm): string | null {
  try {
    engine.evalStatus(form.atom, space);
    return null;
  } catch (error) {
    if (!(error instanceof MettaError)) throw error;
    return refusal(form.atom, error);
  }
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
 * The answers and their order are the engine's. The only evaluation added is
 * running each call for the effects the next one may depend on, which is what
 * makes this a program run rather than a list of independent traces;
 * `reductionTrace` leaves nothing it did in this space.
 *
 * A configuration write, `!(add-atom &mettagrapher ...)`, is not a call and is
 * not drawn: it is performed where the program wrote it, so the calls after it
 * run under what it set, and it is not numbered among the program's forms, so
 * the calls keep the numbers the editor gives them. One written after the last
 * call is performed as well, since it changes no call and the drawing's
 * settings are the whole program's.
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
  const tops = programTops(engine, source);
  const forms = splitDirectives(tops).content;
  const { indexes, explicit } = queryIndexes(forms);
  if (indexes.length === 0) {
    throw new RangeError("source has no query; add a non-definition atom");
  }
  const head = options.head ?? null;
  const chosen = head === null ? indexes : [headIndex(forms, head).index];
  const last = chosen[chosen.length - 1];

  // The CALLS still to run. Everything else a program says is an atom, and an
  // atom lives in the space, so it is drawn from the space rather than from the
  // source: a definition appears when the program loads it and a fact appears
  // when a call adds it.
  const standing: Standing[] = indexes.map((position) => [
    `h${position}`,
    (forms[position] as TopForm).atom,
  ]);
  const frames: ReductionFrame[] = [];
  const collected: Collected[] = [];
  const answers: Atom[] = [];
  const refusals: string[] = [];
  // One table for the whole program, so a closure one call stores is drawn as
  // its lambda in the field of every call after it.
  const closures = new Closures();
  // The first CALL refusal, which is what a program with nothing to draw is
  // refused with. A form that could not be stored is also a refusal and also
  // travels with the run, but it is not a reason no call reduced.
  let unreduced: string | null = null;
  let boundary = false;

  // Written once so both paths ask `reductionTrace` for the same shape. An
  // option that was not given is left OFF rather than passed as undefined,
  // which is what `exactOptionalPropertyTypes` asks and what lets the reducer's
  // own defaults stand as the one place they are written.
  const asked: ReductionOptions = {
    space,
    closures,
    ...(options.maxSteps === undefined ? {} : { maxSteps: options.maxSteps }),
    ...(options.showPruned === undefined ? {} : { showPruned: options.showPruned }),
    ...(options.maxEvents === undefined ? {} : { maxEvents: options.maxEvents }),
    ...(options.maxInferences === undefined
      ? {}
      : { maxInferences: options.maxInferences }),
  };
  const bounds = options.bounds;

  // Each state or space the program has named, by its handle, the first token
  // first, and the names learned since a frame last said so, which the next
  // frame drawn says (`ReductionFrame.aliases`).
  const named = new Map<string, string>();
  let naming: (readonly [string, string])[] = [];
  const learn = (token: string, handle: Atom): void => {
    const key = text(handle);
    if (named.has(key)) return;
    named.set(key, token);
    naming.push([token, key]);
  };
  const drawn = (made: readonly ReductionFrame[]): void => {
    const [first, ...rest] = made;
    if (first === undefined) return;
    frames.push(naming.length === 0 ? first : { ...first, aliases: [...first.aliases, ...naming] }, ...rest);
    naming = [];
  };

  // What each form reads as now (`readSources`). A form that can write may
  // have bound a token, which the forms after it are read with, so once one
  // has run the forms after it are read again, and a call waiting its turn is
  // drawn as it will run; a form whose plan writes nothing leaves them as they
  // read. A token read as a state or a space names it (`tokensRead`), however
  // the form that bound it ran.
  const read = tops.map((form) => form.atom);
  const topOf = new Map(tops.map((form, index) => [form, index] as const));
  const rereadAfter = (form: TopForm, at: number): void => {
    const plan = effectsOf(space, form.atom);
    if (plan !== null && effectRank(plan.effect) < effectRank(EffectClass.writesState)) return;
    readSources(engine, space, tops.slice(at + 1).map((one) => one.source)).forEach((atom, offset) => {
      read[at + 1 + offset] = atom;
      for (const [token, value] of tokensRead((tops[at + 1 + offset] as TopForm).atom, atom)) {
        if (heldByIdentity(engine, space, value)) learn(token, value);
      }
    });
    standing.forEach(([key], index) => {
      standing[index] = [key, read[topOf.get(forms[Number(key.slice(1))] as TopForm) as number] as Atom];
    });
  };
  const ran = (form: TopForm, at: number): void => {
    const why = runForEffects(engine, space, form);
    if (why !== null) refusals.push(why);
    rereadAfter(form, at);
  };
  // The run's handle for each state a walk made and bound to a token
  // (`withNames`), read back through the token once the call has run.
  const sameAs = new Map<string, Atom>();
  // The space each call addresses when its turn comes, by slot (`withNames`).
  const boxes = new Map<string, string>();

  /**
   * What every space the program can reach is holding, right now.
   *
   * As the engine's own content DIGESTS, one call per space, which is what a
   * canonical comparison needs anyway: two reads of the same atom are two atom
   * objects and the engine renames a stored equation's variables between them,
   * so comparing the atoms as text never matches a space that holds one.
   *
   * A space holding nothing is left out, since it holds what a space never
   * listed holds. Once a walk has written to the program's own space and a
   * photograph has emptied it again, the registry lists it where it did not
   * before [measured 2026-09-27T00:25:37+10:00:
   * ai-tmp/ai-probe-isolation-import2.mjs], and counting that as a write left
   * the call's own run undone: `!(import! &self (library lib_statistics))`
   * never imported, and the `(stats-mean (1 2))` after it did not reduce.
   */
  const stored = (): string[] => {
    let names: string[];
    try {
      names = engine.spaces().map((identity) => engine.space(identity).name);
    } catch (error) {
      if (!(error instanceof MettaError)) throw error;
      return [];
    }
    const seen: string[] = [];
    for (const name of names) {
      if (isInfrastructure(name)) continue;
      try {
        const space = engine.space(name);
        if (space.size > 0) seen.push(`${name}=${space.digest()}`);
      } catch (error) {
        if (!(error instanceof MettaError)) throw error;
      }
    }
    return seen.sort(byCodePoint);
  };

  const program = new Set(forms);
  let position = -1;
  let finished = false;
  for (const [top, written] of tops.entries()) {
    const form: TopForm = { ...written, atom: read[top] as Atom };
    if (isConfiguration(form.atom)) {
      if (runs(form, explicit)) ran(form, top);
      continue;
    }
    // A `(style ...)` block only says how to draw.
    if (!program.has(written)) continue;
    position += 1;
    if (finished) continue;
    const slot = `h${position}`;
    if (!chosen.includes(position)) {
      if (explicit && form.bang) {
        boxes.set(slot, callSpace(form.atom));
        ran(form, top);
      } else storeForms(engine, space, [form]);
      continue;
    }
    const at = standing.findIndex(([key]) => key === slot);
    if (at < 0) throw new Error(`the program walk lost the call at ${slot}`);
    // The space AS IT STANDS. It grows while the program runs, so the field the
    // calls sit in fills as they add to it.
    const field = programField(engine, space, closures, named);
    const query = tracedClaim(form.atom);
    boxes.set(slot, callSpace(form.atom));
    // Read BEFORE the photograph below and outside the refusal path, because a
    // caller's resolver refusing is the caller's refusal and not this call's.
    const under: ReductionOptions = bounds === undefined ? asked : { space, closures, ...bounds() };
    // What the spaces held before the call was ANALYSED. The analysis is meant
    // to leave nothing behind; asking the spaces rather than assuming keeps
    // this right whichever way the engine settles, because a fact applied by
    // the analysis AND by the run below would put two of it in the field,
    // which reads as the program playing twice on top of itself.
    const held = stored();
    let reduction: Reduction;
    try {
      reduction = reductionTrace(engine, query, under);
    } catch (error) {
      // One call refusing is not the program failing. It answered nothing, so
      // nothing reaches the belt; it still comes off the line, and the reason
      // travels with the trace. A program whose only call refuses has nothing
      // to draw, and that refusal is raised below rather than swallowed.
      if (!refused(error)) throw error;
      const why = refusal(query, error);
      refusals.push(why);
      unreduced = unreduced ?? why;
      standing.splice(at, 1);
      // Not run again for effects: `reductionTrace` leaves nothing behind, so
      // this call raised without leaving anything, and running it a second
      // time would only report the same refusal.
      if (position === last) finished = true;
      continue;
    }
    boundary = boundary || reduction.boundaryOnly;
    // A corroborating channel that refused costs DETAIL, not the call.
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
    // reducing has its own, from `reductionTrace`, and a stored atom is
    // evaluated nowhere and has none. Read before this call's effects for the
    // frames it ran in and after them for the frames it leaves, since an
    // effect can declare a type.
    const heldWhileWaiting = (): ReadonlyMap<string, readonly AtomPath[]> => {
      const lazy = new Map<string, ReadonlySet<number>>();
      return new Map(standing.map(([key, atom]) => [key, heldArguments(engine, space, atom, lazy)] as const));
    };
    const withWaiting = (made: ReductionFrame, waiting: ReadonlyMap<string, readonly AtomPath[]>): ReductionFrame => {
      const [offset, count] = made.focus ?? [0, made.frontier.length];
      const added = (made.slots ?? []).flatMap((key, index) =>
        index >= offset && index < offset + count
          ? []
          : (waiting.get(key) ?? []).map((path): readonly [number, AtomPath] => [index - offset, path]),
      );
      return added.length === 0 ? made : { ...made, held: [...made.held, ...added] };
    };
    const waitingBefore = heldWhileWaiting();
    // The calls as they read before this call's effects, which a token it
    // binds changes in the calls after it.
    const readBefore = [...standing];
    // The names learned before this call's effects, which its first frame
    // says, apart from the ones its effects teach, which its answering frame
    // does.
    const namedEarlier = naming;
    naming = [];
    // The call has answered, so its EFFECTS have happened. `reductionTrace`
    // left nothing it did in this space; running the call here is what makes
    // `!(add-atom &self (parent tom bob))` put an atom in the field. Reading
    // the field before this ran it one call late:
    // every atom appeared in the frame after the call that added it, and the
    // last call's writes never appeared at all, because the loop broke first.
    if (sameDigests(stored(), held)) {
      const why = runForEffects(engine, space, form);
      if (why !== null) refusals.push(why);
    }
    // A token the walk bound names what the run bound it to, which the walk's
    // own frame says, so it is known before the calls after are read again.
    for (const [token, made] of reduction.frames.flatMap((one) => one.aliases)) {
      const [run] = readSources(engine, space, [token]);
      if (run === undefined) continue;
      if (text(run) !== made) sameAs.set(made, run);
      if (!named.has(text(run))) named.set(text(run), token);
    }
    rereadAfter(form, top);
    const namedByRun = naming;
    naming = namedEarlier;
    const settled = programField(engine, space, closures, named);
    const waitingAfter = heldWhileWaiting();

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

    // The field the call ran IN, and then the field it LEAVES. A call that
    // writes to a space has done so by the time it answers, so the atom it
    // added is on screen in the frame that answers rather than a beat after:
    // `!(add-atom &self (parent tom bob))` used to answer `True` over an empty
    // canvas and produce the atom only once the call had come off the line.
    // Most calls write nothing and the two fields are the same, so nothing
    // moves. The calls after it are read as it leaves them too, a token it
    // bound replaced in them on the step that answers.
    drawn(compose(reduction.frames.slice(0, -1), field, waitingBefore, readBefore));
    naming = [...naming, ...namedByRun];
    drawn(compose(reduction.frames.slice(-1), settled, waitingAfter, standing));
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
    drawn([
      withWaiting(frame(
        [
          ...settled.map(([, atom]) => atom),
          ...standing.map(([, atom]) => atom),
        ],
        "answer",
        collectedLabel(collected),
        {
          focus: [0, 0],
          slots: [
            ...settled.map(([key]) => key),
            ...standing.map(([key]) => key),
          ],
          collected: [...collected],
          turns: waiting.sort(
            (left, right) => byCodePoint(left[0], right[0]) || left[1] - right[1],
          ),
          spaces: spacesOf(settled),
        },
      ), waitingAfter),
    ]);
    if (position === last) {
      // Nothing after the last call being animated runs but a configuration
      // write. A query observes only the stored forms and earlier query side
      // effects that precede it, so the calls still on screen are calls that
      // have not run.
      finished = true;
    }
  }
  if (frames.length === 0) {
    throw new RangeError(
      unreduced ?? `no call in this program reduces: ${quoted(source)}`,
    );
  }
  // A call that never came to its turn addresses what it reads as now.
  for (const position of indexes) {
    const slot = `h${position}`;
    const at = topOf.get(forms[position] as TopForm);
    if (!boxes.has(slot) && at !== undefined) boxes.set(slot, callSpace(read[at] as Atom));
  }
  return {
    frames: withNames(frames, sameAs, boxes),
    answers,
    refusals,
    complete: !boundary,
  };
}
