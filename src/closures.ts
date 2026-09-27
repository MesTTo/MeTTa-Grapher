/**
 * Purpose: draw a closure as the lambda form it was made from, with each
 *   captured value written in place of the variable it captured, and never as
 *   the predicate name TSMeTTa compiled the lambda to.
 * Assumes: TSMeTTa names a compiled lambda by a digest of its content, so one
 *   lambda form evaluates to one closure value in every job of one engine
 *   [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/special_forms.pl
 *   lines 1032-1037, "The NAME is the content", and lambda_content_name/3 at
 *   lines 1363-1366] [tested 2026-09-27T05:36:59+10:00: test/closures.test.ts
 *   "one lambda form evaluates to one closure in two separate jobs"]; atoms are
 *   interned, so a `Map` keyed by `alphaCanonical` atoms is keyed by structure up
 *   to the spelling of variables [source: tsmetta@0.0.1-alpha.2
 *   dist/matching.d.ts `alphaCanonical`, dist/atom.d.ts lines 7-17].
 * Guarantees: `drawn` replaces whole subterms the table holds and returns every
 *   other atom unchanged, the same object; every entry is an engine value paired
 *   with a form the walk held where that value stood, either because evaluating
 *   the form answered the value (`meet`) or because the value is the one answer
 *   of a term the walk reconstructed to the form (`alignment`, which the caller
 *   commits only then); `alignment` answers null rather than any entry when the
 *   two terms differ anywhere but at a lambda form, and at one where the value
 *   is neither the closure the engine made from it, which `meet` has put in
 *   the table, nor TSMeTTa's `(partial Name (Values))` of one that captured
 *   values: a name the program wrote stands for no lambda.
 *   [tested 2026-09-28T01:23:42+10:00: test/closures.test.ts,
 *   test/closure-drawing.test.ts, test/swallow.test.ts]
 * Fails when: nothing ties a closure to one form the walk held: a closure with
 *   a capture that a space stores or a trace calls, or one of several such
 *   closures one call answers, where each answer aligns with either lambda.
 *   TSMeTTa 0.0.1-alpha.2 has no door that reads a closure back, so such a
 *   closure is drawn as the engine spells it [measured 2026-09-27T04:24:48+10:00:
 *   ai-tmp/ai-probe-lambda-issues.mjs]. A program that inspects a closure
 *   through an `Atom`-typed parameter, `(get-metatype $f)`, is walked with the
 *   written form there, which reads `Expression` where the closure reads
 *   `Grounded`, because a closure with a capture crosses to the host as a
 *   `(partial ...)` expression that goes back in as data, and a name compiled in
 *   one speculative job does not apply in the next [measured
 *   2026-09-27T04:29:09+10:00: ai-tmp/ai-probe-lambda-dangle.mjs].
 *   A name the engine makes from a closure's is not a closure and is drawn as
 *   the engine spells it: the specializer stores a function called with a
 *   lambda as `apply-to_Spec_[lambda_<hex>]`, and one called with a closure
 *   that captured a value with a body calling `(lambda_<hex> $c)` [measured
 *   2026-09-27T05:28:44+10:00: ai-tmp/ai-probe-lambda-frames.mjs].
 * Decides: the first form learned for a value is the one drawn. Lambdas that
 *   differ only in their variables' spelling compile to one closure, and a later
 *   spelling does not move an earlier drawing.
 */

import { Expression, Sym, Var, alphaCanonical, alphaEqual, exprOf, isGround, type Atom } from "tsmetta";
import { isLambda } from "./lambda.js";

/**
 * Whether an atom is a function value that captured arguments, as TSMeTTa
 * spells one when it reaches the host: `(partial Name (Values))`, a lambda
 * compiled with the values it captured or a function applied to fewer
 * arguments than it takes [source: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/translator/special_forms.pl line 1063, `( Captured == []
 *   -> Out = Function ; Out = partial(Function, Captured) )`, and line 1970,
 *   `Out = partial(Fun, AVs)` for an incomplete application].
 */
function captured(atom: Atom): boolean {
  if (!(atom instanceof Expression) || atom.items.length !== 3) return false;
  const [head, name, values] = atom.items;
  return head instanceof Sym && head.name === "partial" && name instanceof Sym && values instanceof Expression;
}

/**
 * Whether evaluating a term could bind one of its variables.
 *
 * Every variable outside a lambda form can be; one inside cannot, because a
 * lambda is a value and nothing inside it is evaluated until it is applied,
 * and TSMeTTa's own type for `|->` holds both its parameters and its body
 * unevaluated, `(-> Expression Atom %Undefined%)` [measured
 * 2026-09-27T03:36:34+10:00: ai-tmp/ai-probe-lambda-reflect.mjs].
 *
 * Time: one visit per subterm outside every lambda form.
 */
export function solvesFor(atom: Atom): boolean {
  const pending: Atom[] = [atom];
  while (pending.length > 0) {
    const current = pending.pop() as Atom;
    if (isLambda(current)) continue;
    if (current instanceof Expression) pending.push(...current.items);
    else if (!isGround(current)) return true;
  }
  return false;
}

/** Whether a lambda form stands anywhere in an atom. Time: one visit per subterm outside the lambdas. */
export function holdsLambda(atom: Atom): boolean {
  const pending: Atom[] = [atom];
  while (pending.length > 0) {
    const current = pending.pop() as Atom;
    if (isLambda(current)) return true;
    if (current instanceof Expression) pending.push(...current.items);
  }
  return false;
}

/** One entry the table would learn: an engine value and the form it is drawn as. */
export type Learned = readonly [value: Atom, form: Atom];

/**
 * Whether each subterm of an atom holds no variable, found in one bottom-up
 * pass on an explicit stack. Time and space: one entry per distinct subterm.
 */
function groundness(atom: Atom): Map<Atom, boolean> {
  const ground = new Map<Atom, boolean>();
  const stack: [Atom, boolean][] = [[atom, false]];
  while (stack.length > 0) {
    const [current, expanded] = stack.pop() as [Atom, boolean];
    if (ground.has(current)) continue;
    if (!(current instanceof Expression)) {
      ground.set(current, isGround(current));
    } else if (expanded) {
      ground.set(current, current.items.every((child) => ground.get(child) === true));
    } else {
      stack.push([current, true]);
      for (const child of current.items) stack.push([child, false]);
    }
  }
  return ground;
}

/**
 * What each closure value the engine answered is drawn as.
 *
 * DrRacket's stepper draws a closure the same way: every closure it runs is
 * wrapped at creation in a record of its source and the values of its free
 * variables, and `recon-value` draws the closure by rebuilding that source
 * under those values [source: racket/htdp 8d36209050f8d0d0df2f86aa13fbc7c5d698a91a
 * htdp-lib/stepper/private/annotate.rkt lines 318-356 and reconstruct.rkt
 * lines 109-131]. TSMeTTa keeps no such record where a host can read it, so the
 * table holds what the walk saw instead: the form it held where the value
 * stood.
 */
export class Closures {
  /** Each value, alpha-canonical, and the form drawn for it. */
  readonly #forms = new Map<Atom, Atom>();
  /**
   * The heads of the values held here that have a variable, which a lookup
   * canonicalises to find: only a subterm under one of these heads can be one.
   */
  readonly #openHeads = new Set<Atom>();
  /** The lambda forms whose own value the engine has already been asked for. */
  readonly #met = new Set<Atom>();

  /** Draw every value the evaluation of this lambda form answers as the form, asking once. */
  meet(form: Expression, evaluate: () => readonly Atom[]): void {
    if (this.#met.has(form)) return;
    this.#met.add(form);
    for (const value of evaluate()) this.#learn(value, form);
  }

  /** Commit what an alignment found. */
  learn(entries: readonly Learned[]): void {
    for (const [value, form] of entries) this.#learn(value, form);
  }

  #learn(value: Atom, form: Atom): void {
    const key = alphaCanonical(value);
    if (key === alphaCanonical(form) || this.#forms.has(key)) return;
    this.#forms.set(key, form);
    // A value with a variable is an expression, since a leaf with one is the
    // variable itself and no closure is that.
    if (!isGround(key) && key instanceof Expression) this.#openHeads.add(key.items[0] as Atom);
  }

  /** The form a value is drawn as, when the table holds it. */
  #formOf(atom: Atom, ground: boolean): Atom | undefined {
    const exact = this.#forms.get(atom);
    if (exact !== undefined || ground || !(atom instanceof Expression)) return exact;
    if (!this.#openHeads.has(atom.items[0] as Atom)) return undefined;
    return this.#forms.get(alphaCanonical(atom));
  }

  /**
   * The atom as it is drawn: every value the table holds replaced by its form.
   *
   * Rebuilt bottom-up on an explicit stack, since a term is as deep as a
   * program makes it, and an atom holding nothing the table knows comes back as
   * itself. Time: one visit per subterm, plus an `alphaCanonical` of each
   * subterm with a variable under the head of a value held here that has one.
   */
  drawn(atom: Atom): Atom {
    if (this.#forms.size === 0) return atom;
    const rebuilt = new Map<Atom, Atom>();
    const ground = new Map<Atom, boolean>();
    const stack: [Atom, boolean][] = [[atom, false]];
    while (stack.length > 0) {
      const [current, expanded] = stack.pop() as [Atom, boolean];
      if (rebuilt.has(current)) continue;
      if (!(current instanceof Expression)) {
        const leaf = isGround(current);
        ground.set(current, leaf);
        rebuilt.set(current, this.#formOf(current, leaf) ?? current);
        continue;
      }
      if (!expanded) {
        stack.push([current, true]);
        for (let at = current.items.length - 1; at >= 0; at -= 1) {
          stack.push([current.items[at] as Atom, false]);
        }
        continue;
      }
      const whole = current.items.every((child) => ground.get(child) === true);
      ground.set(current, whole);
      const form = this.#formOf(current, whole);
      if (form !== undefined) {
        rebuilt.set(current, form);
        continue;
      }
      const items = current.items.map((child) => rebuilt.get(child) as Atom);
      rebuilt.set(
        current,
        items.every((item, at) => item === current.items[at]) ? current : exprOf(items),
      );
    }
    return rebuilt.get(atom) as Atom;
  }

  /**
   * What drawing `value` as `held` would teach, or null when the two differ
   * anywhere but at a lambda form `held` holds.
   *
   * `held` is the walk's term and `value` the engine's value for the same
   * position. Where `held` holds a lambda and `value` something the table does
   * not already draw as that lambda, the entry pairs them. A caller commits the
   * entries only when `value` is the one value of the term the walk
   * reconstructed to `held`: with two closures at one position every lambda
   * aligns with both, and pairing them would draw one closure as the other's
   * lambda. Variables outside the lambdas compare up to one consistent
   * renaming, since `held` and `value` come from different jobs, which number
   * the engine's variables apart.
   *
   * Time: one visit per subterm of each term to find which hold no variable,
   * one per subterm pair outside the lambdas, and an `alphaCanonical` of each
   * engine subterm with a variable under the head of a value held here that
   * has one.
   */
  alignment(held: Atom, value: Atom): Learned[] | null {
    const learned: Learned[] = [];
    const heldGround = groundness(held);
    const valueGround = groundness(value);
    // The renaming, both ways, so two variables of `held` never meet one of `value`.
    const forward = new Map<string, string>();
    const backward = new Map<string, string>();
    const pending: [Atom, Atom][] = [[held, value]];
    while (pending.length > 0) {
      const [walked, answered] = pending.pop() as [Atom, Atom];
      if (walked === answered && heldGround.get(walked) === true) continue;
      const known = this.#formOf(answered, valueGround.get(answered) === true);
      if (known !== undefined) {
        if (alphaEqual(known, walked)) continue;
        return null;
      }
      if (isLambda(walked)) {
        // A lambda the engine answered as data is the same lambda or a
        // different term, never a closure of this one.
        if (isLambda(answered)) {
          if (!alphaEqual(walked, answered)) return null;
        } else if (captured(answered)) {
          // A closure that captured values, which no door of the engine reads
          // back to the lambda it came from, stands for this one on its shape.
          learned.push([answered, walked]);
        } else {
          // Any other closure of this lambda is the one the engine made from
          // this form, which `meet` puts in the table and the lookup above
          // finds. What reaches here is not one: a name the program wrote,
          // `pair` in `(pair 1 2)`, where the walk still holds the
          // application `((|-> ($a $b) (pair $a $b)) 1 2)` that makes it.
          return null;
        }
        continue;
      }
      if (walked instanceof Var || answered instanceof Var) {
        if (!(walked instanceof Var && answered instanceof Var)) return null;
        const to = forward.get(walked.name);
        const from = backward.get(answered.name);
        if ((to !== undefined && to !== answered.name) || (from !== undefined && from !== walked.name)) {
          return null;
        }
        forward.set(walked.name, answered.name);
        backward.set(answered.name, walked.name);
        continue;
      }
      if (
        walked instanceof Expression &&
        answered instanceof Expression &&
        walked.items.length === answered.items.length
      ) {
        for (let at = 0; at < walked.items.length; at += 1) {
          pending.push([walked.items[at] as Atom, answered.items[at] as Atom]);
        }
        continue;
      }
      if (walked !== answered) return null;
    }
    return learned;
  }
}
