/**
 * Purpose: boot metta-node and read a program's reduction out of it.
 * Assumes: a MeTTa Kernel checkout is reachable, either through `METTA_PATH` or
 *   beside the installed `metta-node` package.
 * Guarantees: `text` renders an atom the way MeTTa spells it rather than the
 *   way JavaScript does; `open` resolves the engine root explicitly; a booted
 *   engine is disposed by `using` or by the caller.
 * Fails when: no checkout can be found, which throws rather than booting an
 *   engine whose library is not the one the program was written against.
 * Owns resources: the `MeTTa` instance `open` returns. The caller disposes it.
 */

import { existsSync } from "node:fs";
import { realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Expression, Grounded, metta, type Atom, type MeTTa, type TraceEvent } from "metta-node";

/** Where the engine's own Prolog lives inside a MeTTa Kernel checkout. */
const ENGINE_MARKER = join("engine", "metta.pl");

/**
 * The checkout the engine lives in.
 *
 * Resolved here rather than left to the package, because metta-node installed
 * as a `file:` dependency is a SYMLINK, so its `prepack` never runs, the
 * bundled `_runtime/` is never written, and its fallback search resolves
 * against the consumer's root: booting from this package reported
 * `/home/user/Dev/pettagrapher is not a MeTTa Kernel checkout`
 * [2026-09-05, ai-notes/ai-issues.md].
 *
 * `METTA_PATH` first, because that is the variable the engine and the Python
 * package already read and a checkout named there is the one the caller means.
 */
export function engineRoot(): string {
  const named = process.env["METTA_PATH"];
  if (named !== undefined && named !== "") {
    const root = resolve(named);
    if (!existsSync(join(root, ENGINE_MARKER))) {
      throw new Error(
        `METTA_PATH names ${root}, which has no ${ENGINE_MARKER}. It has to be ` +
          `a MeTTa Kernel checkout, because that is where the engine and the ` +
          `library a program is written against both live.`,
      );
    }
    return root;
  }
  // `extensions/node` inside the checkout, so the checkout is two above it.
  // Through the real path, since the package is reached by a symlink.
  const installed = realpathSync(
    dirname(fileURLToPath(import.meta.resolve("metta-node"))),
  );
  for (const candidate of [
    join(installed, "..", "..", ".."),
    join(installed, "..", ".."),
    join(installed, ".."),
  ]) {
    const root = resolve(candidate);
    if (existsSync(join(root, ENGINE_MARKER))) return root;
  }
  throw new Error(
    `no MeTTa Kernel checkout above ${installed}. Set METTA_PATH to the one ` +
      `holding ${ENGINE_MARKER}.`,
  );
}

/** A booted engine, on the checkout `engineRoot` found. */
export async function open(root: string = engineRoot()): Promise<MeTTa> {
  return metta({ root });
}

/**
 * An atom as MeTTa spells it.
 *
 * The engine reads and answers `True` as a grounded HOST value, and each
 * binding prints its own language: pymetta writes `True`, metta-node writes
 * `true`. MeTTa's own spelling is `True` -- 335 uses against 78 across the
 * example corpus, 38 against 13 in the engine's own library -- so a drawing
 * that reads `true` is showing JavaScript rather than the program
 * [measured 2026-09-05]. Everything drawn goes through here.
 *
 * Written out structurally rather than by fixing up `String(atom)`, because a
 * boolean is usually INSIDE something: a program's own
 * `(test (assertEqual (+ 40 2) 42) True)` came back spelled `true` while the
 * whole string was left alone, since only the nested atom was a boolean.
 *
 * Depth as DATA, like every other walk over a term here.
 */
export function text(atom: unknown): string {
  if (typeof atom === "boolean") return atom ? "True" : "False";
  if (atom instanceof Grounded && typeof atom.value === "boolean") {
    return atom.value ? "True" : "False";
  }
  if (!(atom instanceof Expression)) return String(atom);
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
    out.push(
      step instanceof Grounded && typeof step.value === "boolean"
        ? step.value
          ? "True"
          : "False"
        : String(step),
    );
  }
  return out.join("");
}

/**
 * Every atom a space is holding, synchronously.
 *
 * metta-node's ask doors -- `eval`, `match`, `atoms`, `ask` -- are ASYNC, and
 * its own documentation says the fence outright: iterating one synchronously
 * walks the yield protocol rather than the answers, so `[...space.atoms()]`
 * hands back request objects. Its `run`, `runOne`, `forms` and `trace` doors
 * are synchronous, and this pipeline is a batch: it reads a program, traces it,
 * lays it out and draws it, and never streams. So the port asks through the
 * synchronous doors and stays synchronous, rather than colouring every layer
 * from the drawing down to the palette with `await`.
 */
export function storedAtoms(engine: MeTTa, space: string): Atom[] {
  const collected = engine.runOne(engine.parse(`(collapse (get-atoms ${space}))`));
  return collected instanceof Expression ? [...collected.items] : [];
}

/** One step the engine took: a call opening, or a call answering. */
export interface Step {
  readonly depth: number;
  readonly kind: "call" | "exit";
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
 * same one with the answer standing in its place. Both bindings emit exactly
 * this, and on the example corpus 219 of 241 programs trace identically
 * character for character once the boolean spelling above and the engine's own
 * mount point are accounted for [measured 2026-09-05].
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
