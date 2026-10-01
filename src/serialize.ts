/**
 * Purpose: read a program into its top-level forms, say which of them a run
 *   evaluates, and compose a drawn graph back into atoms.
 * Assumes: the engine's own reader decides what a form is. `forms` gives the
 *   atom, the exact source text and whether `!` marked it, so nothing here
 *   re-reads the source to work that out [source 2026-09-29T08:04:09+10:00:
 *   src/serialize.ts:parseProgramTops].
 * Guarantees: `queryIndexes` is the ONE place that decides which forms are
 *   calls, because a head is addressed by its number and the browser listing
 *   them and the walk resolving them must read the same list; `splitDirectives`
 *   is the one place that decides which forms are the program; composing a
 *   graph carries its own stack, so a term is as deep as a program makes it.
 *   [tested 2026-09-26T22:52:44+10:00: test/corpus.test.ts, "heads are counted
 *   over the program's own forms, as the walk counts its calls"]
 *   `programAnswerGroups` keeps a native run's answer groups except the
 *   configuration writes' own, which are the groups the walk never draws
 *   [tested 2026-10-01T00:06:21+10:00: test/corpus.test.ts "a native run
 *   answers what the walk draws once only its configuration writes' own
 *   answers are left out", 25 generated programs; failing on a mutant that
 *   keeps every group, ai-battery-0/ai-tmp/ai-tour-corpus-mutant.log].
 */

// `exprOf` and `sym` rather than `new`: both intern, so two spellings of the
// same atom are the same object, which is what identity comparisons downstream
// rely on.
import { Expression, SpaceHandle, Sym, exprOf, sym, type Atom, type MeTTa } from "tsmetta";
import { text } from "./engine.js";
import { Graph, atomToGraph, type GraphNode } from "./model.js";

/**
 * The space a program writes its own drawing directives and settings to.
 *
 * A fixed name, because the program's own source spells it: the split and the
 * walk read this one name, so every write the split takes out of the program is
 * a write the walk performs.
 */
export const DIRECTIVE_SPACE = "&mettagrapher";

/** One parsed top-level atom, and whether source prefixed it with `!`. */
export interface TopForm {
  readonly atom: Atom;
  readonly bang: boolean;
  /**
   * The form's own source, which is how a DEFINITION is loaded: `storeForms`
   * runs it into the space it will fire in, the path the engine loads a
   * program by.
   */
  readonly source: string;
}

/**
 * A program's top-level forms.
 *
 * The engine's reader answers all three things at once: the atom, whether the
 * form is runnable, and its exact source text. Asking the reader that already
 * knows, rather than re-reading the source with a reader of our own to recover
 * the `!` prefixes and the per-form text, is both shorter and not a second
 * opinion about what MeTTa is.
 */
export function parseProgramTops(engine: MeTTa, source: string): TopForm[] {
  return engine.forms(source).map((form) => ({
    atom: form.atom,
    bang: form.kind === "runnable",
    source: form.text,
  }));
}

/** Whether one top-level atom declares an equation or a type. */
export function isDefinition(atom: Atom): boolean {
  if (!(atom instanceof Expression) || atom.items.length === 0) return false;
  const head = atom.items[0] as Atom;
  return head instanceof Sym && (text(head) === "=" || text(head) === ":");
}

/**
 * Whether one form writes to the grapher's configuration space.
 *
 * A configuration write is a DIRECTIVE, not a call: it says how to draw, not
 * what to compute. Animating one is meaningless, and running it as a traced
 * call runs it several times, because deciding what to draw evaluates the call
 * to answer it, to trace it and to derive it. A program that configured its own
 * output width therefore wrote that width three times and could not read it
 * back. So it is split off the program like any directive, and the walk
 * performs it once, where the program wrote it.
 */
export function isConfiguration(atom: Atom): boolean {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return false;
  const [head, target] = atom.items as [Atom, Atom, Atom];
  return (
    head instanceof Sym &&
    text(head) === "add-atom" &&
    (target instanceof Sym || target instanceof SpaceHandle) &&
    text(target) === DIRECTIVE_SPACE
  );
}

/**
 * A program's own forms, apart from the drawing directives in it.
 *
 * Directives are presentation, not program: the editor keeps them out of the
 * graph, so anything that has to line up with what the editor draws has to
 * split them off the same way. The walk and the editor disagreeing here would
 * leave the animation one head out of step with the canvas. A `(style ...)`
 * block only says how to draw; a configuration write also takes effect, which
 * `programReduction` sees to without numbering it among the program's forms.
 * The content forms are the very objects given, in their order.
 */
export function splitDirectives(
  forms: readonly TopForm[],
): { content: TopForm[]; directives: string[] } {
  const content: TopForm[] = [];
  const directives: string[] = [];
  for (const form of forms) {
    const items = form.atom instanceof Expression ? form.atom.items : [];
    const head = items[0];
    if (head instanceof Sym && text(head) === "style") {
      directives.push(...items.slice(1).map((child) => text(child)));
    } else if (isConfiguration(form.atom)) {
      directives.push(text(items[2] as Atom));
    } else {
      content.push(form);
    }
  }
  return { content, directives };
}

/**
 * The answer groups a native run of a program gives its own forms.
 *
 * TSMeTTa's `load` and `run` answer one group per form `!` marks, in source
 * order. The walk performs each configuration write where the program wrote
 * it and never draws or numbers it, so no drawing answers one, and comparing
 * a drawing with every group the engine answered compared unlike things: a
 * program setting `evaluation show-pruned` answered one `True` more natively
 * than drawn. This leaves out exactly the groups of the forms `isConfiguration`
 * calls configuration writes and keeps the rest in order.
 *
 * Refuses groups that do not number the marked forms, since they could not
 * then be paired with the forms that answered them.
 * Time: O(F) over the program's F top-level forms.
 */
export function programAnswerGroups<T>(tops: readonly TopForm[], groups: readonly T[]): T[] {
  const marked = tops.filter((form) => form.bang);
  if (groups.length !== marked.length) {
    throw new RangeError(`the engine answered ${groups.length} groups for ${marked.length} forms marked with !`);
  }
  return groups.filter((_group, at) => !isConfiguration((marked[at] as TopForm).atom));
}

/**
 * Assertion forms whose FIRST argument is the computation, not the assertion.
 *
 * PeTTa's own examples are "the semantics documentation and the test suite at
 * the same time" [source 2026-09-26T23:08:52+10:00:
 * https://github.com/MesTTo/MeTTa/blob/749f5864a9cd84863fb177e0c1e985b14ab3772e/examples/README.md#L3-L5],
 * and 246 of the 271 of them TSMeTTa reads end on `!(test <form> <expected>)`
 * [measured 2026-09-26T23:08:49+10:00:
 *   ai-tmp/comments-proof/ai-comments-corpus.mjs, nothing run]. Animating the
 * wrapper draws the comparison and hides the program.
 */
export const ASSERTION_WRAPPERS: readonly string[] = [
  "test",
  "assertEqual",
  "assertEqualToResult",
];

/**
 * The computation an assertion is about, or the atom itself.
 *
 * Unwrapping repeats because the wrappers nest: a program writes
 * `!(test (assertEqual (+ 1 2) (- 6 3)) True)` and the computation being shown
 * is two layers in.
 */
export function tracedClaim(atom: Atom): Atom {
  let current = atom;
  while (
    current instanceof Expression &&
    current.items.length >= 2 &&
    current.items[0] instanceof Sym &&
    ASSERTION_WRAPPERS.includes(text(current.items[0] as Atom))
  ) {
    current = current.items[1] as Atom;
  }
  return current;
}

/**
 * Whether source-order evaluation runs one form of a program, given whether
 * `!` marked any form of it.
 *
 * A program that marks anything with `!` is taken at its word: only the marked
 * forms run, and everything else is a definition to load. A program that marks
 * nothing runs every non-definition atom.
 */
export function runs(form: TopForm, explicit: boolean): boolean {
  return form.bang || (!explicit && !isDefinition(form.atom));
}

/**
 * Which of a program's forms source-order evaluation runs as calls, and whether
 * `!` marked them.
 *
 * `forms` are the program's own, as `splitDirectives` leaves them, so neither a
 * directive nor a configuration write is ever counted as a call or decides
 * whether the program is marked. This is the ONE place that decides, because a
 * head is addressed by its number: the browser that lists a program's heads and
 * the walk that resolves the number a browser sends must be reading the same
 * list.
 */
export function queryIndexes(forms: readonly TopForm[]): { indexes: number[]; explicit: boolean } {
  const explicit = forms.some((form) => form.bang);
  const indexes: number[] = [];
  forms.forEach((form, index) => {
    if (runs(form, explicit)) indexes.push(index);
  });
  return { indexes, explicit };
}

/**
 * Which form one head NUMBER names, and whether `!` marked the program.
 *
 * A head number counts the queries, not the forms, because that is how a reader
 * counts them and how a browser lists them. `undefined` means the last, which
 * is what a program's own final `!` line asks about.
 */
export function headIndex(
  forms: readonly TopForm[],
  head?: number,
): { index: number; explicit: boolean } {
  const { indexes, explicit } = queryIndexes(forms);
  if (indexes.length === 0) {
    throw new RangeError("source has no query; add a non-definition atom");
  }
  if (head === undefined) {
    return { index: indexes[indexes.length - 1] as number, explicit };
  }
  if (!Number.isInteger(head) || head < 0 || head >= indexes.length) {
    throw new RangeError(
      `source has ${indexes.length} queries, so head ${head} is out of range`,
    );
  }
  return { index: indexes[head] as number, explicit };
}

/** Every top-level form of a program, refusing a source that has none. */
export function programTops(engine: MeTTa, source: string): TopForm[] {
  const forms = parseProgramTops(engine, source);
  if (forms.length === 0) {
    throw new RangeError("source must contain at least one top-level MeTTa atom");
  }
  return forms;
}

/** A program's own forms, with its directives and configuration writes split off. */
export function programForms(engine: MeTTa, source: string): TopForm[] {
  return splitDirectives(programTops(engine, source)).content;
}

/**
 * How a node's own name reads as an atom when the node retains none.
 *
 * A node built from a program keeps the atom it was built from; one whose name
 * a person typed has to be read, and only the engine's reader can say what
 * `1.0e-9` or `"a b"` is. Supplied rather than imported so that composing a
 * graph that was never edited needs no engine at all.
 */
export type LeafOf = (name: string) => Atom | null;

/** Read exactly one non-expression atom from `source`, or answer null. */
export function parseLeaf(engine: MeTTa, source: string): Atom | null {
  let forms;
  try {
    forms = engine.forms(source);
  } catch (error) {
    // Only a source the reader could not read. Anything else is this package
    // being wrong, and swallowing it here would draw the node as a plain symbol
    // and say nothing.
    if ((error as { code?: string }).code !== "ERR_METTA_ENGINE") throw error;
    return null;
  }
  const only = forms[0];
  if (forms.length !== 1 || only === undefined) return null;
  if (only.kind === "runnable" || only.atom instanceof Expression) return null;
  return only.atom;
}

/**
 * The atom one node and everything under it spells, depth as DATA.
 *
 * Post-order over an explicit stack, for the reason every other walk here is: a
 * term is as deep as a program makes it, and `ch12` builds 2,500 nested `S`.
 */
export function composeAtom(
  graph: Graph,
  nodeId: string,
  leafOf: LeafOf = () => null,
): Atom | null {
  const node = graph.nodes.get(nodeId);
  if (node === undefined) return null;
  // The node, and whether its children have already been pushed.
  const stack: [GraphNode, boolean][] = [[node, false]];
  const composed = new Map<string, Atom | null>();
  while (stack.length > 0) {
    const [current, expanded] = stack.pop() as [GraphNode, boolean];
    const kids = graph.sortedChildren(current.id);
    if (!expanded && kids.length > 0) {
      stack.push([current, true]);
      for (let at = kids.length - 1; at >= 0; at -= 1) {
        stack.push([kids[at] as GraphNode, false]);
      }
      continue;
    }
    const children: Atom[] = [];
    for (const child of kids) {
      const atom = composed.get(child.id);
      if (atom !== null && atom !== undefined) children.push(atom);
    }
    if (current.kind === "list") {
      composed.set(current.id, exprOf(children));
      continue;
    }
    if (current.kind === "dot") {
      composed.set(
        current.id,
        children.length === 0
          ? null
          : children.length === 1
            ? (children[0] as Atom)
            : exprOf(children),
      );
      continue;
    }
    const retained =
      current.atom !== null && text(current.atom) === current.name
        ? current.atom
        : leafOf(current.name);
    const leaf = retained ?? sym(current.name);
    composed.set(
      current.id,
      children.length > 0 ? exprOf([leaf, ...children]) : leaf,
    );
  }
  return composed.get(nodeId) ?? null;
}

/** Each parentless node that composes, with the atom it composes to. */
function headAtoms(graph: Graph, leafOf: LeafOf): [GraphNode, Atom][] {
  const found: [GraphNode, Atom][] = [];
  for (const head of graph.heads()) {
    const atom = composeAtom(graph, head.id, leafOf);
    if (atom !== null) found.push([head, atom]);
  }
  return found;
}

/** One atom per parentless node, in graph insertion order. */
export function graphToAtoms(graph: Graph, leafOf: LeafOf = () => null): Atom[] {
  return headAtoms(graph, leafOf).map(([, atom]) => atom);
}

/**
 * A graph written back out as a program.
 *
 * Each head is spelled by the atom itself, and a head source marked `!` keeps
 * its marker, because that is the difference between a program that runs it and
 * one that stores it.
 */
export function toSource(graph: Graph, leafOf: LeafOf = () => null): string {
  return headAtoms(graph, leafOf)
    .map(([head, atom]) => (head.bang ? `!${text(atom)}` : text(atom)))
    .join("\n");
}

/** A whole program parsed and laid out as an editable graph. */
export function fromSource(engine: MeTTa, source: string): Graph {
  const forms = parseProgramTops(engine, source);
  return atomToGraph(
    forms.map((form) => form.atom),
    { bangs: forms.map((form) => form.bang) },
  );
}
