/**
 * Purpose: hold each defining rule of src/rules.metta to the native form it
 *   defines, the engine's own equation matcher to firing exactly one of them on
 *   every call a rule is for, `matchedSites` to reading a gap as the run it
 *   took and a cons cell as its first item and the run of the rest, the
 *   regions' path maps to the places those sites name, the walk to drawing
 *   each native form as its rules firing and a
 *   program's rest-pattern equation as the engine fires it, and both lanes to
 *   carrying a run as its siblings together.
 * Assumes: TSMeTTa 0.0.1-alpha.2 runs an equation whose head holds a gap by
 *   its own matcher and splices a gap written in its body [source:
 *   tsmetta@0.0.1-alpha.2 _runtime/engine/spaces/segment_matching.pl,
 *   metta_seq_head_match and metta_seq_instantiate]; a rule is run under a head
 *   of its own, `def-<form>-<arity>`, typed to evaluate exactly the arguments
 *   `EVALUATED_FIRST` says the native evaluates and to pass the rest as
 *   written, and fired as the walk fires it: its body, instantiated, is handed
 *   to `eval` as the term it makes, which evaluates that term afresh, where the
 *   body compiled once would close a lambda over a bound variable's value as
 *   data (src/rules.metta).
 * Owns resources: one engine per test, disposed after it
 *   [source 2026-09-29T08:04:09+10:00: test/rules.test.ts finally clauses].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, Sym, exprOf, sym, variable, type Atom } from "tsmetta";
import { definingRules, matchedSites, probedRewrites, rewrites, type Site } from "../src/analysis.js";
import { boundPath, writtenPath, type Gap } from "../src/regions.js";
import { canonicalText } from "../src/canonical.js";
import { open, text } from "../src/engine.js";
import { EVALUATED_FIRST } from "../src/reduce-walk.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { reductionTrace } from "../src/reduction.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import type { RouteRecord } from "../src/substitution.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blocksOf, runOf } from "../src/workspace/run.js";

type Engine = Awaited<ReturnType<typeof open>>;

/** What the engine answers for a term, in its order, variables named by first appearance. */
function answersOf(engine: Engine, atom: Atom): string[] {
  return engine
    .evalStatus(atom)
    .filter((row) => row.status !== "empty")
    .map((row) => canonicalText(text(row.answer)));
}

/** The head a rule runs under: its form's name and the number of arguments it is written with. */
function runName(head: string, arity: number): string {
  return `def-${head}-${arity}`;
}

/** The forms the rules define. */
const DEFINED: ReadonlySet<string> = new Set(EVALUATED_FIRST.keys());

/** A term with every call of a form the rules define renamed to the head its rule runs under. */
function renamed(atom: Atom): Atom {
  if (!(atom instanceof Expression)) return atom;
  const items = atom.items.map(renamed);
  const [head] = atom.items;
  if (head instanceof Sym && DEFINED.has(head.name)) items[0] = sym(runName(head.name, atom.items.length - 1));
  return exprOf(items);
}

/**
 * Load the defining rules into the engine's own space under heads of their
 * own, each declared to pass its arguments as the native passes them, each
 * body evaluated as the term it instantiates to.
 */
function loadRules(engine: Engine): void {
  const declarations = [...EVALUATED_FIRST].flatMap(([head, arities]) =>
    [...arities].map(([arity, evaluated]) => {
      const parameters = Array.from({ length: arity }, (_unused, index) =>
        evaluated.includes(index + 1) ? "%Undefined%" : "Atom");
      return `(: ${runName(head, arity)} (-> ${parameters.join(" ")} %Undefined%))`;
    }));
  const rules = definingRules(engine).map(([lhs, rhs]) =>
    text(exprOf([sym("="), renamed(lhs), exprOf([sym("eval"), renamed(rhs)])])));
  engine.run([...declarations, ...rules].join("\n"));
}

/** A frame's own terms: the ones its focus names, without the stored atoms drawn beside them. */
function own(frame: ReductionFrame): readonly Atom[] {
  const [offset, count] = frame.focus ?? [0, frame.frontier.length];
  return frame.frontier.slice(offset, offset + count);
}

/** The terms a program's walk ends its last query on. */
function finalAnswers(frames: readonly ReductionFrame[]): string[] {
  const last = [...frames].reverse().find((frame) => frame.label === "completed answer frontier");
  assert.ok(last !== undefined, "no frame completes the answer frontier");
  return own(last).map((atom) => canonicalText(text(atom)));
}

const numbers = fc.array(fc.integer({ min: 0, max: 9 }), { maxLength: 4 }).map((items) => `(${items.join(" ")})`);
const data = fc
  .array(fc.constantFrom("1", "2", "a", "b", "(q 1)", "(q b)"), { maxLength: 4 })
  .map((items) => `(${items.join(" ")})`);

/** A `let*` whose later pairs read the ones before them, with patterns that match, destructure, fail and answer twice or never. */
const lets = fc
  .tuple(
    fc.constantFrom("($v0 3)", "($v0 (superpose (1 2)))", "((pair $v0 $w0) (pair 1 2))", "((pair $v0 $w0) 3)", "($v0 (empty))"),
    fc.nat({ max: 2 }),
  )
  .map(([first, later]) => {
    const pairs = [first, ...Array.from({ length: later }, (_unused, index) => `($v${index + 1} (+ $v${index} 1))`)];
    const bound = Array.from({ length: later + 1 }, (_unused, index) => `$v${index}`);
    return `(let* (${pairs.join(" ")}) (t ${bound.join(" ")}))`;
  });

/**
 * Calls of every spelling each rule is for, with bodies, tests and functions
 * that answer once, several times and not at all, and lists of every length
 * down to none.
 */
const calls = fc.oneof(
  fc.tuple(numbers, fc.constantFrom("(+ $x 1)", "(* $x $x)", "(if (> $x 4) (empty) (+ $x 10))", "(superpose ($x (+ $x 1)))"))
    .map(([list, body]) => `(map-atom ${list} $x ${body})`),
  fc.tuple(data, fc.constantFrom("(q $x)", "$x", "(superpose ($x (r $x)))", "(empty)", "(if (== $x a) (empty) (q $x))"))
    .map(([list, body]) => `(map-atom ${list} $x ${body})`),
  fc.tuple(numbers, fc.constantFrom("(|-> ($z) (* $z 10))", "twice", "(|-> ($z) (superpose ($z 0)))", "(superpose (twice (|-> ($z) (+ $z 1))))"))
    .map(([list, fn]) => `(map-atom ${list} ${fn})`),
  fc.tuple(numbers, fc.constantFrom("(> $x 3)", "(superpose (True False))", "(superpose (False nonbool))", "(empty)", "(if (> $x 5) True nonbool)"))
    .map(([list, test]) => `(filter-atom ${list} $x ${test})`),
  fc.tuple(data, fc.constantFrom("(== $x a)", "(== $x (q 1))"))
    .map(([list, test]) => `(filter-atom ${list} $x ${test})`),
  fc.tuple(numbers, fc.constantFrom("(|-> ($z) (> $z 2))", "big", "(|-> ($z) (superpose (False True)))", "(superpose (big (|-> ($z) (< $z 3))))"))
    .map(([list, fn]) => `(filter-atom ${list} ${fn})`),
  fc.tuple(numbers, fc.constantFrom("0", "5", "(+ 1 2)"), fc.constantFrom("(+ $a $x)", "($a $x)", "(superpose ((+ $a $x) (* $a $x)))", "(if (> $x 6) (empty) (+ $a $x))"))
    .map(([list, seed, body]) => `(foldl-atom ${list} ${seed} $a $x ${body})`),
  fc.tuple(numbers, fc.constantFrom("0", "7"), fc.constantFrom("+", "(|-> ($a $b) ($a $b))", "(|-> ($a $b) (superpose ((+ $a $b) $a)))", "(superpose (+ *))"))
    .map(([list, seed, fn]) => `(foldl-atom ${list} ${seed} ${fn})`),
  lets,
);

/** Definitions the generated calls name: a function to map and a test to filter with. */
const HELPERS = "(= (twice $n) (* 2 $n))\n(= (big $n) (> $n 5))";

test("each defining rule answers what the native form answers", async () => {
  const engine = await open();
  try {
    engine.run(HELPERS);
    loadRules(engine);
    fc.assert(
      fc.property(calls, (call) => {
        const written = engine.parse(call);
        assert.deepEqual(answersOf(engine, renamed(written)), answersOf(engine, written), call);
      }),
      { numRuns: 300, seed: 2811 },
    );
  } finally {
    engine.dispose();
  }
});

test("the engine's equation matcher fires exactly one defining rule on each call a rule is for", async () => {
  const engine = await open();
  try {
    const rules = definingRules(engine);
    // Every argument settled, as the walk has them when it asks.
    const settled = fc.oneof(
      fc.tuple(numbers, fc.constantFrom("$x (+ $x 1)", "(|-> ($z) $z)")).map(([list, rest]) => `(map-atom ${list} ${rest})`),
      fc.tuple(numbers, fc.constantFrom("$x (> $x 1)", "big")).map(([list, rest]) => `(filter-atom ${list} ${rest})`),
      fc.tuple(numbers, fc.constantFrom("0 $a $x (+ $a $x)", "0 +")).map(([list, rest]) => `(foldl-atom ${list} ${rest})`),
      fc.array(fc.constantFrom("($v 3)", "((pair $v $w) (pair 1 2))"), { maxLength: 3 }).map((pairs) => `(let* (${pairs.join(" ")}) (t $v))`),
    );
    fc.assert(
      fc.property(settled, (source) => {
        const call = engine.parse(source);
        const fired = probedRewrites(engine, call, rules);
        assert.equal(fired.length, 1, `${source}: ${fired.length} rules fire`);
        const [rewrite] = fired as [(typeof fired)[number]];
        // Read in the call's own variables, so its head is the call itself.
        assert.equal(text(rewrite.matched), text(call), source);
        const list = (call as Expression).items[1] as Expression;
        const [lhs] = rules[rewrite.index] as readonly [Atom, Atom];
        const emptyRule = ((lhs as Expression).items[1] as Expression).items.length === 0;
        assert.equal(emptyRule, list.items.length === 0, `${source}: fired ${text(lhs)}`);
      }),
      { numRuns: 200, seed: 2812 },
    );
  } finally {
    engine.dispose();
  }
});

test("a firing comes back in the call's own variables, a rule's own body variable as the rule writes it", async () => {
  const engine = await open();
  try {
    const rules = definingRules(engine);
    const [mapped] = probedRewrites(engine, engine.parse("(map-atom (1 2 3) $y (+ $y 1))"), rules);
    assert.equal(text(mapped?.contractum as Atom), "(cons-atom ((|-> ($y) (+ $y 1)) 1) (map-atom (2 3) $y (+ $y 1)))");
    const [folded] = probedRewrites(engine, engine.parse("(foldl-atom (1 2) 0 +)"), rules);
    assert.equal(text(folded?.contractum as Atom), "(let $next (+ 0 1) (foldl-atom (2) $next +))");
    // unify-mod's rewrites are read the same way.
    const [kept] = rewrites(engine, engine.parse("(keep (q $z))"), [[engine.parse("(keep $e)"), engine.parse("(wrap $e)")]]);
    assert.equal(text(kept?.contractum as Atom), "(wrap (q $z))");
  } finally {
    engine.dispose();
  }
});

/** A site as `matchedSites` reports it, in a shape both sides of the comparison share. */
type ShownSite = readonly unknown[];

/** One site: its variable's name, what stands there, where, and a gap's run and a moved variable's written place only where there. */
function shownSite(name: string, value: string, path: readonly number[], run: number | undefined, at: readonly number[]): ShownSite {
  const moved = at.join() !== path.join();
  return [name, value, [...path], ...(run === undefined && !moved ? [] : [run]), ...(moved ? [[...at]] : [])];
}

/**
 * A term and a pattern made from it, with the sites `matchedSites` must read,
 * in document order: each chosen subterm becomes a variable, in each
 * expression at most one chosen run of siblings, possibly none of them,
 * becomes a gap, and a chosen expression of one item or more becomes a cons
 * cell, its first item and a variable for the run of the rest, as TSMeTTa
 * matches a written `(cons X $t)`, so every site is known by construction.
 */
function abstracted(engine: Engine): fc.Arbitrary<{ pattern: Atom; filled: Atom; sites: ShownSite[] }> {
  const tree = fc.letrec<{ node: string }>((self) => ({
    node: fc.oneof(
      { depthSize: "small" },
      fc.constantFrom("1", "2", "a", "b", "()"),
      fc.array(self("node"), { minLength: 1, maxLength: 4 }).map((items) => `(f ${items.join(" ")})`),
    ),
  })).node;
  return fc.tuple(tree, fc.infiniteStream(fc.nat({ max: 99 }))).map(([source, stream]) => {
    const filled = engine.parse(source);
    const next = (): number => stream.next().value as number;
    const sites: ShownSite[] = [];
    let counter = 0;
    const walk = (atom: Atom, path: readonly number[], at: readonly number[]): Atom => {
      if (path.length > 0 && next() % 5 === 0) {
        const name = `v${counter++}`;
        sites.push(shownSite(name, text(atom), path, undefined, at));
        return variable(name);
      }
      if (!(atom instanceof Expression) || atom.items.length === 0) return atom;
      const count = atom.items.length;
      if (path.length > 0 && next() % 6 === 0) {
        const head = walk(atom.items[0] as Atom, [...path, 0], [...at, 1]);
        const name = `c${counter++}`;
        sites.push(shownSite(name, text(exprOf(atom.items.slice(1))), [...path, 1], count - 1, [...at, 2]));
        return exprOf([sym("cons"), head, variable(name)]);
      }
      const start = next() % 3 === 0 ? next() % (count + 1) : -1;
      const length = start < 0 ? 0 : next() % (count - start + 1);
      const items: Atom[] = [];
      const gap = (): void => {
        const name = `g${counter++}`;
        sites.push(shownSite(name, text(exprOf(atom.items.slice(start, start + length))), [...path, start], length, [...at, items.length]));
        items.push(exprOf([sym(":seg"), variable(name)]));
      };
      for (let index = 0; index < count;) {
        if (index === start) {
          gap();
          if (length > 0) {
            index += length;
            continue;
          }
        }
        items.push(walk(atom.items[index] as Atom, [...path, index], [...at, items.length]));
        index += 1;
      }
      if (start === count) gap();
      return exprOf(items);
    };
    return { pattern: walk(filled, [], []), filled, sites };
  });
}

test("matchedSites reads a gap as the run it took, and every other variable where it stands", async () => {
  const engine = await open();
  try {
    const shown = ([name, value, path, run, at]: Site): ShownSite => shownSite(name.name, text(value), path, run, at ?? path);
    fc.assert(
      fc.property(abstracted(engine), ({ pattern, filled, sites }) => {
        const found = matchedSites(pattern, filled);
        assert.deepEqual(found.map(shown), sites, `${text(pattern)} against ${text(filled)}`);
        // The gaps those sites write, as src/regions.ts gapsIn reads them off
        // the holes, carry every written place to where it stands and back.
        const gaps = new Map<string, Gap>(found.flatMap(([, , path, run, at]) => run === undefined ? [] : [[
          JSON.stringify((at ?? path).slice(0, -1)),
          { index: (at ?? path).at(-1)!, run, shift: (at ?? path).at(-1)! - path.at(-1)! },
        ] as const]));
        for (const [variable, , path, run, at] of found) {
          const written = at ?? path;
          const stands = run === 0 ? [...path.slice(0, -1), path.at(-1)! - 0.5] : [...path];
          assert.deepEqual(boundPath(written, gaps), stands, `${variable.name} written at ${written.join()} in ${text(pattern)}`);
          if (run === undefined) assert.deepEqual(writtenPath(path, gaps), [...written], `${variable.name} at ${path.join()} in ${text(filled)}`);
        }
      }),
      { numRuns: 400, seed: 2813 },
    );
    // A written cons cell is the list cell TSMeTTa compiles it to: its first
    // item and the run of the rest, its `cons` standing nowhere; one the
    // filled term still writes as a cons is read place for place.
    assert.deepEqual(matchedSites(engine.parse("(f (cons $h $t))"), engine.parse("(f (1 (2 3)))")).map(shown),
      [["h", "1", [1, 0], undefined, [1, 1]], ["t", "((2 3))", [1, 1], 1, [1, 2]]]);
    assert.deepEqual(matchedSites(engine.parse("(f (cons $h $t))"), engine.parse("(f (cons 7 ()))")).map(shown),
      [["h", "7", [1, 1]], ["t", "()", [1, 2]]]);
    // Two gaps in one expression leave the split undecided, so nothing below it is read.
    assert.deepEqual(matchedSites(engine.parse("(f (:seg $l) x (:seg $r))"), engine.parse("(f 1 x 2 x 3)")), []);
  } finally {
    engine.dispose();
  }
});

test("each native form is drawn as its defining rules firing, one per item and one for the empty list, ending on the engine's answer", async () => {
  const engine = await open();
  try {
    const rules = new Set(definingRules(engine).map(([lhs, rhs]) => canonicalText(text(exprOf([sym("="), lhs, rhs])))));
    engine.run(HELPERS);
    const items = fc.array(fc.integer({ min: 0, max: 9 }), { maxLength: 3 });
    const drawn = fc.oneof(
      fc.tuple(items, fc.constantFrom("$x (+ $x 1)", "(|-> ($z) (* $z 10))", "twice"))
        .map(([list, rest]) => ({ call: `(map-atom (${list.join(" ")}) ${rest})`, items: list.length })),
      fc.tuple(items, fc.constantFrom("$x (> $x 4)", "big"))
        .map(([list, rest]) => ({ call: `(filter-atom (${list.join(" ")}) ${rest})`, items: list.length })),
      fc.tuple(items, fc.constantFrom("0 $a $x (+ $a $x)", "0 +"))
        .map(([list, rest]) => ({ call: `(foldl-atom (${list.join(" ")}) ${rest})`, items: list.length })),
      fc.nat({ max: 3 }).map((count) => {
        // Each pair reads the one before it, so every pair binds.
        const pairs = Array.from({ length: count }, (_unused, index) => index === 0 ? "($v0 3)" : `($v${index} (+ $v${index - 1} 2))`);
        return { call: `(let* (${pairs.join(" ")}) (t ${pairs.map((_pair, index) => `$v${index}`).join(" ")}))`, items: count };
      }),
    );
    fc.assert(
      fc.property(drawn, ({ call, items: count }) => {
        const frames = reductionTrace(engine, engine.parse(call)).frames;
        const fired = frames.flatMap((frame) =>
          frame.kind === "rule" ? frame.matches.map((match) => canonicalText(text(match.atom))).filter((rule) => rules.has(rule)) : []);
        assert.equal(fired.length, count + 1, `${call}: ${fired.join(" / ")}`);
        assert.deepEqual(finalAnswers(frames), answersOf(engine, engine.parse(call)), call);
      }),
      { numRuns: 60, seed: 2814 },
    );
  } finally {
    engine.dispose();
  }
});

test("a program's equation with a rest pattern fires as the engine fires it, its body spliced", async () => {
  const engine = await open();
  try {
    const frames = reduceWorkspace(engine, "(= (rest-of ($h (:seg $t))) (wrap $t (:seg $t)))\n!(rest-of (a b c))");
    const shown = frames.flatMap((frame) => frame.frontier.map((atom) => text(atom)));
    assert.ok(shown.includes("(= (rest-of (a b c)) (wrap (b c) b c))"), shown.join(" / "));
    assert.ok(!shown.some((one) => one.includes("(:seg (b c))")), "a term the engine never makes was drawn");
    assert.deepEqual(finalAnswers(frames), ["(wrap (b c) b c)"]);
  } finally {
    engine.dispose();
  }
});

test("each spelling evaluates first exactly what EVALUATED_FIRST names", async () => {
  const engine = await open();
  try {
    engine.run("(= (seed) 100)\n(= (twice $n) (* 2 $n))\n(= (thrice $n) (* 3 $n))\n(= (pick) (superpose (twice thrice)))");
    const answer = (source: string): string[] => answersOf(engine, engine.parse(source));
    // The list, evaluated first in every spelling: (cdr-atom (0 1 2)) is (1 2).
    assert.deepEqual(answer("(map-atom (cdr-atom (0 1 2)) $y (q $y))"), ["((q 1) (q 2))"]);
    assert.deepEqual(answer("(map-atom (cdr-atom (0 1 2)) (|-> ($y) (q $y)))"), ["((q 1) (q 2))"]);
    assert.deepEqual(answer("(filter-atom (cdr-atom (0 1 2)) $y (> $y 1))"), ["(2)"]);
    assert.deepEqual(answer("(filter-atom (cdr-atom (0 1 2)) (|-> ($y) (> $y 1)))"), ["(2)"]);
    assert.deepEqual(answer("(foldl-atom (cdr-atom (0 1 2)) 0 $a $x (+ $a $x))"), ["3"]);
    assert.deepEqual(answer("(foldl-atom (cdr-atom (0 1 2)) 0 +)"), ["3"]);
    // A function spelling's function, evaluated before any item, each of its
    // answers mapped over the whole list, never a function per item.
    assert.deepEqual(answer("(map-atom (1 2) (pick))"), ["(2 4)", "(3 6)"]);
    assert.deepEqual(answer("(filter-atom (1 5) (superpose ((|-> ($z) (> $z 2)) (|-> ($z) (< $z 2)))))"), ["(5)", "(1)"]);
    assert.deepEqual(answer("(foldl-atom (1 2) 0 (superpose (+ *)))"), ["3", "0"]);
    // The seed: evaluated by the variable spelling, passed as written by the
    // function spelling, whose operator then refuses it (ts-metta-issues.md).
    assert.deepEqual(answer("(foldl-atom (1 2) (seed) $a $x (+ $a $x))"), ["103"]);
    assert.match(answer("(foldl-atom (1 2) (seed) +)")[0] ?? "", /^\(Error \(\+ \(seed\) 1\)/);
    assert.deepEqual(
      [...EVALUATED_FIRST].map(([head, arities]) => [head, [...arities]]),
      [["let*", [[2, []]]], ["map-atom", [[3, [1]], [2, [1, 2]]]], ["filter-atom", [[3, [1]], [2, [1, 2]]]], ["foldl-atom", [[5, [1, 2]], [3, [1, 3]]]]],
    );
  } finally {
    engine.dispose();
  }
});

/** The texts a route's travelling drawing carries, in the order it draws them. */
function carriedTexts(record: RouteRecord): string[] {
  return (record.drawing?.source.ink ?? []).filter((one) => one.kind === "text").map((one) => one.text);
}

test("a run travels as its siblings together, in both lanes, and lands as all of them", async () => {
  const engine = await open();
  try {
    const semantic = reduceWorkspace(engine, "!(map-atom (1 2 3) $y (+ $y 1))");
    const step = semantic.findIndex((frame) => frame.kind === "substitute");
    assert.ok(step > 0, "no step substitutes");
    const run = runOf(semantic, DEFAULT_GRAPHER_SETTINGS);
    const lanes: [string, readonly RouteRecord[]][] = [
      ["graph", run.frames[step]?.substitutions ?? []],
      ["blocks", blocksOf(run, DEFAULT_GRAPHER_SETTINGS).routed[step] ?? []],
    ];
    for (const [lane, records] of lanes) {
      const hop = records.find((record) => record.variable === "$tail" && record.sourceRun !== undefined);
      assert.ok(hop !== undefined, `${lane}: no hop takes $tail's run out of the call`);
      assert.equal(hop.sourceRun, 2, lane);
      assert.deepEqual(carriedTexts(hop), ["2", "3"], `${lane}: the run travels as ${carriedTexts(hop).join(" ")}`);
      // It lands in the gap and stands as its two siblings once landed.
      assert.equal(hop.landingRun, 2, lane);
    }
  } finally {
    engine.dispose();
  }
});
