/**
 * Purpose: reconstruct closure values from their native creation records.
 * Assumes: definitions give the compiler's full parameter list, and a partial
 * value carries the prefix captured by that particular closure construction
 * [source 2026-09-29T08:04:09+10:00: src/record-observer.ts:lambda/6;
 * tsmetta@0.0.1-alpha.2 translator/special_forms.pl:translate_special_dl].
 * Guarantees: no evaluation, output alignment or variable renaming chooses a
 * closure's source. Learned values are keyed by the exact decoded Atom.
 * [source 2026-09-29T01:59:30+10:00: tsmetta@0.0.1-alpha.2
 * translator/special_forms.pl:translate_special_dl('|->',...);
 * src/record-analysis.ts:Recording]
 */
import { Expression, Sym, Var, exprOf, substitute, sym, type Atom } from "tsmetta";
import { isLambda } from "./lambda.js";
import type { RecordedEvent } from "./record-run.js";

/** One native value and the source attached to its creation or specialization. */
export type Learned = readonly [value: Atom, form: Atom];

/**
 * Closure conversion retains source and captures, as DrRacket's recon-value
 * does. The native partial constructor supplies the capture prefix; a function
 * definition cannot supply its length, since several closure constructions can
 * share one compiled function.
 * [source: racket/htdp@8d36209050f8d0d0df2f86aa13fbc7c5d698a91a,
 * htdp-lib/stepper/private/reconstruct.rkt:109-131]
 */
export class Closures {
  readonly #definitions = new Map<Atom, { readonly parameters: readonly Atom[]; readonly body: Atom }>();
  readonly #forms = new Map<Atom, Atom>();

  /** Learn exact native constructions before a drawing budget removes detail. */
  observe(events: readonly RecordedEvent[]): void {
    for (const event of events) {
      if (event.kind === "closure") this.define(event.name, event.parameters, event.body);
      else if (event.kind === "spelling") this.learn([[event.name, event.base]]);
      else if (event.kind === "exit" && isLambda(event.term)) this.learn([[event.value, event.term]]);
    }
  }

  /** The first observed spelling of the same native value remains its spelling. */
  learn(entries: readonly Learned[]): void {
    for (const [value, form] of entries) {
      if (value !== form && !this.#forms.has(value)) this.#forms.set(value, form);
    }
  }

  /** Retain the compiler's own parameter list and source body. */
  define(name: Atom, parameters: readonly Atom[], body: Atom): void {
    if (!this.#definitions.has(name)) this.#definitions.set(name, { parameters, body });
  }

  #formOf(atom: Atom): Atom | undefined {
    const exact = this.#forms.get(atom);
    if (exact !== undefined) return exact;
    const partial = atom instanceof Expression && atom.items.length === 3 &&
      atom.items[0] instanceof Sym && atom.items[0].name === "partial" &&
      atom.items[1] instanceof Sym && atom.items[2] instanceof Expression ? atom : null;
    const definition = this.#definitions.get(partial?.items[1] ?? atom);
    if (definition === undefined) return undefined;
    const values = partial === null ? [] : (partial.items[2] as Expression).items;
    const bound = definition.parameters.slice(0, values.length);
    if (bound.length !== values.length || !bound.every(parameter => parameter instanceof Var)) {
      throw new Error("a native closure capture does not fit its recorded parameter prefix");
    }
    const bindings = Object.fromEntries(bound.map((parameter, index) => [(parameter as Var).name, values[index]!]));
    return substitute(exprOf([sym("|->"), exprOf(definition.parameters.slice(values.length)), definition.body]), bindings);
  }

  /**
   * Reconstruct every contained value, including closures captured by closures.
   * Time and space: O(N+B), N distinct visited atoms and B atoms introduced by
   * reconstruction, plus substitution over each introduced closure body.
   * An explicit stack also handles deeply nested data and generated sources.
   */
  drawn(atom: Atom): Atom {
    if (this.#forms.size === 0 && this.#definitions.size === 0) return atom;
    const rebuilt = new Map<Atom, Atom>();
    const replacement = new Map<Atom, Atom>();
    const active = new Set<Atom>();
    const stack: [Atom, boolean][] = [[atom, false]];
    while (stack.length > 0) {
      const [current, expanded] = stack.pop()!;
      if (rebuilt.has(current)) continue;
      if (!expanded) {
        if (active.has(current)) throw new Error("native closure provenance contains a reconstruction cycle");
        const form = this.#formOf(current);
        if (form !== undefined) {
          active.add(current);
          replacement.set(current, form);
          stack.push([current, true], [form, false]);
        } else if (current instanceof Expression) {
          active.add(current);
          stack.push([current, true]);
          for (let index = current.items.length - 1; index >= 0; index--) stack.push([current.items[index]!, false]);
        } else rebuilt.set(current, current);
        continue;
      }
      const form = replacement.get(current);
      if (form !== undefined) rebuilt.set(current, rebuilt.get(form)!);
      else {
        const expression = current as Expression;
        const items = expression.items.map(child => rebuilt.get(child)!);
        rebuilt.set(current, items.every((item, index) => item === expression.items[index]) ? current : exprOf(items));
      }
      active.delete(current);
    }
    return rebuilt.get(atom)!;
  }
}
