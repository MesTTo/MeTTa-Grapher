/**
 * Purpose: boot TSMeTTa and read a program's reduction out of it.
 * Assumes: `host` knows where the engine's tree is. Nothing here reads a file,
 *   a path or an environment variable, so this module is the same in Node and
 *   in a browser [source 2026-09-29T08:04:09+10:00: src/host.ts:host;
 *   src/engine.ts:engineRoot].
 * Guarantees: `text` renders an atom the way MeTTa spells it rather than the
 *   way JavaScript does, `spelledText` the same with each leaf through the
 *   speller its caller gives, and `quoted` spells a host value the same way;
 *   `numberOf` answers a number only for an atom the MeTTa reader made a number;
 *   `open` resolves the engine root explicitly; a booted engine is disposed by
 *   `using` or by the caller [source 2026-09-29T08:04:09+10:00:
 *   src/engine.ts:text, spelledText, quoted, numberOf, open, using].
 * Fails when: the installed runtime is missing or the requested root cannot boot
 *   [source 2026-09-29T08:04:09+10:00: src/engine.ts:open].
 * Owns resources: the `MeTTa` instance `open` returns. The caller disposes it
 *   [source 2026-09-29T08:04:09+10:00: src/engine.ts:open, using].
 */

import {
  Atom,
  Expression,
  Grounded,
  Rational,
  metta,
  toAtom,
  type MeTTa,
  type Space,
  type Term,
  type TraceEvent,
} from "tsmetta";
import { host } from "./host.js";

/**
 * The installed runtime location, or null to use TSMeTTa's own default.
 */
export function engineRoot(): string | null {
  return host().root();
}

/**
 * A booted engine, on the runtime the host selected.
 *
 * A null root is OMITTED rather than passed. TSMeTTa reads the option as
 * `options.root ?? <its own>`, so handing it an empty string would be taken as
 * a real path and boot would look for `engine/metta.pl` under the current
 * directory.
 */
export async function open(root: string | null = engineRoot()): Promise<MeTTa> {
  // Loading the drawing's atom formatter must not construct the native observer.
  const { installRecorder } = await import("./record-run.js");
  const engine = await (root === null ? metta() : metta({ root }));
  try {
    installRecorder(engine);
    return engine;
  } catch (error) {
    engine.dispose();
    throw error;
  }
}

/**
 * An atom as MeTTa spells it.
 *
 * The engine reads and answers `True` as a grounded HOST value, which TSMeTTa
 * prints the way JavaScript does, `true`. MeTTa's own spelling is `True` --
 * 338 uses against 70 in the PeTTa v0.8.0 examples, 143 against 6 in
 * TSMeTTa's own library -- so a drawing that reads `true` is showing
 * JavaScript rather than the program [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T5 and T6, counting whole-word
 * spellings in the text of every form TSMeTTa reads from those files].
 * Everything drawn goes through here.
 *
 * Written out structurally rather than by fixing up `String(atom)`, because a
 * boolean is usually INSIDE something: a program's own
 * `(test (assertEqual (+ 40 2) 42) True)` came back spelled `true` while the
 * whole string was left alone, since only the nested atom was a boolean.
 *
 * Depth as DATA, like every other walk over a term here.
 */
export function text(atom: unknown): string {
  return spelledText(atom, (_leaf, spelled) => spelled);
}

/**
 * An atom as MeTTa spells it, with every leaf written as `spell` answers for
 * it, being handed the leaf and its spelling. A drawing writes a name in its
 * notation through this, so there is no second printer to disagree with `text`
 * about the rest.
 */
export function spelledText(
  atom: unknown,
  spell: (leaf: Atom, spelled: string) => string,
): string {
  if (typeof atom === "boolean") return atom ? "True" : "False";
  if (!(atom instanceof Expression)) {
    return atom instanceof Atom ? spell(atom, leafText(atom)) : String(atom);
  }
  // A string on the stack is a literal to emit, an atom is one to render.
  const out: string[] = [];
  const work: (Atom | string)[] = [atom];
  while (work.length > 0) {
    const step = work.pop() as Atom | string;
    if (typeof step === "string") {
      out.push(step);
      continue;
    }
    if (step instanceof Expression) {
      out.push("(");
      work.push(")");
      for (let at = step.items.length - 1; at >= 0; at -= 1) {
        work.push(step.items[at] as Atom);
        if (at > 0) work.push(" ");
      }
      continue;
    }
    out.push(spell(step, leafText(step)));
  }
  return out.join("");
}

/** One atom that is not an expression, as MeTTa spells it. */
function leafText(atom: Atom): string {
  return atom instanceof Grounded && typeof atom.value === "boolean"
    ? atom.value
      ? "True"
      : "False"
    : String(atom);
}

/**
 * A host value as MeTTa writes it, for a refusal to name what it was handed.
 *
 * Made an atom by TSMeTTa's `toAtom`, so a string is a MeTTa string literal and
 * an array an expression, then spelled by `text`: `"720"` is the string and
 * `720` the number, and a float the host cannot tell from an integer is passed
 * as `float(value)`. `toAtom` rather than `tsmetta/convert`'s `project`, which
 * would also spell a plain object by its fields, because `project` is not part
 * of the atom algebra the browser bundle carries (`tools/browser/tsmetta.js`).
 */
export function quoted(value: unknown): string {
  return text(toAtom(value as Term));
}

/**
 * The number a number atom holds, or null for any other atom.
 *
 * The MeTTa reader decides what a number is: `12`, `-3` and `1.5e3` are
 * numbers, and `0x10`, `1_000` and `.5` are symbols, as a string such as `"12"`
 * is a string. An integer past a double's exact range and a rational, `3r2`
 * from `stats-mean`, are numbers by their value.
 */
export function numberOf(atom: unknown): number | null {
  if (!(atom instanceof Grounded)) return null;
  const value: unknown = atom.value;
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Rational) return value.valueOf();
  return null;
}

/**
 * Read storage through the native atoms job, without evaluating a MeTTa query.
 * [source 2026-09-29T03:37:25+10:00: test/record-cases.ts:nativeContents;
 * tsmetta@0.0.1-alpha.2 dist/space.js:atoms]
 */
export function storedAtoms(engine: MeTTa, space: string): Atom[] {
  return engine.engine.start(["atoms", engine.space(space).reference]).syncAll().map(event => {
    if (event.kind !== "answer") throw new Error(`native atoms job returned ${event.kind}`);
    return event.atom;
  });
}

/**
 * Every answer the engine gives for one term, in one space.
 *
 * An `empty` row is the engine saying there was NO answer, and it is dropped so
 * that the count here is the count of answers. A `not-reducible` row is kept,
 * because a term that does not reduce IS its own answer: `nosuchthing` answers
 * `not-reducible:nosuchthing` [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T7].
 */
export function answers(engine: MeTTa, term: Atom, space?: Space): Atom[] {
  const rows = space === undefined ? engine.evalStatus(term) : engine.evalStatus(term, space);
  return rows.filter((row) => row.status !== "empty").map((row) => row.answer);
}

/** One step the engine recorded, including a call that produced no answer. */
export interface Step {
  readonly depth: number;
  readonly kind: "call" | "exit" | "fail";
  readonly term: string;
  readonly answer?: string;
}

/**
 * What the engine did while running a program, and whether that is all of it.
 *
 * `stopped` names the bound that cut the recording, because a bounded trace
 * that does not admit to being a prefix is worse than the failure it replaced:
 * a drawing of it would end mid-reduction and say the program did.
 */
export interface Trace {
  readonly steps: readonly Step[];
  readonly stopped: string | null;
  readonly truncated: boolean;
}

/**
 * What the engine did while running `source`, as text.
 *
 * The event model is the Byrd box: a call opens at a depth and exits at the
 * same one with the answer standing in its place.
 */
export function trace(engine: MeTTa, source: string, maxEvents = 10_000): Trace {
  const events = engine.trace(source, { maxEvents });
  return {
    steps: events.map(written),
    stopped: events.stopped,
    truncated: events.truncated,
  };
}

function written(event: TraceEvent): Step {
  const step: Step = { depth: event.depth, kind: event.kind, term: text(event.term) };
  return event.kind === "exit" ? { ...step, answer: text(event.answer) } : step;
}
