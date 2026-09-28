/**
 * Purpose: hold every drawing to showing a closure as the lambda it was made
 *   from: no settled drawing of either lane carries a name TSMeTTa generated
 *   for a compiled lambda, the value a program holds is drawn as its
 *   `(|-> Params Body)` form with each captured value in place of the variable
 *   it captured, and the answers a program reports are still the engine's.
 * Assumes: TSMeTTa names a compiled lambda `lambda_` followed by the first 16
 *   hexadecimal digits of the `variant_sha1` digest of its content, which is
 *   `GENERATED` below and which the first test checks against the engine's
 *   own answers [source: tsmetta@0.0.1-alpha.2
 *   _runtime/engine/translator/special_forms.pl lambda_content_name/3, lines
 *   1363-1366]; the text of a lane's drawing at a settled index holds every
 *   label that lane draws in the transition either side of it, since a drawing
 *   in flight only blends the two settled turns it lies between: the graph
 *   lane's `run.prepared` at the turns `sampleAt` names, and the block lane's
 *   primitives, routes and regions at the turns `plan.samples` names, paced
 *   from the same settings so an index is one picture in both
 *   [source 2026-09-27T05:36:06+10:00: src/workspace/run.ts `interpolated` and
 *   `blocksOf`, src/workspace/model.ts `sampleAt`, src/animation.ts
 *   `blockDrawing`, `blockPrimitivesAt` and `blockSceneAt`].
 * Fails when: nothing ties a closure to one form the walk holds, which is a
 *   closure with a capture that a space stores or a trace calls, or one of
 *   several a call answers, or when the engine names something else after a
 *   closure, as its specializer names the equation it stores for a function
 *   called with a lambda. TSMeTTa 0.0.1-alpha.2 cannot read a closure back,
 *   and whether a drawing shows the specializer's equations is undecided, so
 *   those places run as todo tests saying what blocks them, and report the
 *   day that changes [source 2026-09-29T01:04:43+10:00:
 *   test/closure-drawing.test.ts REFUSED and NAMED].
 * Owns resources: two engines per place and reading, one reducing and one
 *   answering, disposed once its four programs are reduced, however that ends
 *   [source 2026-09-29T01:04:43+10:00: test/closure-drawing.test.ts drawing.dispose
 *   and answering.dispose in finally].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, Var, alphaEqual, exprOf, substitute, type Atom, type MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { open, text } from "../src/engine.js";
import { programReduction, type ProgramRun } from "../src/program.js";
import { restored } from "../src/reduce-isolation.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { stepDrawing } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, drawingOf, runOf } from "../src/workspace/run.js";
import { CASES } from "./catalog-record.js";
import { sourceTodo } from "./catalog-pending.js";
import { PROGRAMS } from "./programs.js";

/**
 * A predicate name TSMeTTa generated for a compiled lambda, as
 * `lambda_content_name/3` makes one:
 *
 *     lambda_content_name(FullArgs, Body, Function) :-
 *         lambda_digest(lambda(FullArgs, Body), Digest),
 *         sub_atom(Digest, 0, 16, _, Prefix),
 *         atom_concat(lambda_, Prefix, Function).
 *
 * where `lambda_digest/2` is `variant_sha1/2`, whose digest SWI-Prolog writes
 * as lowercase hexadecimal.
 */
const GENERATED = /lambda_[0-9a-f]{16}/;

/** An engine with the palette taught from it, as the workspace teaches one before drawing. */
async function drawingEngine(): Promise<MeTTa> {
  const engine = await open();
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
  return engine;
}

/**
 * Every settled drawing of both lanes, as the SVG text a reader is shown.
 *
 * Settled state `k` is drawing `stepDrawing(run, k)` in either lane, where
 * `interpolated` in src/workspace/run.ts lands with nothing left to blend.
 */
function settledDrawings(frames: readonly ReductionFrame[]): { readonly where: string; readonly svg: string }[] {
  const run = runOf(frames, DEFAULT_GRAPHER_SETTINGS);
  const drawings: { where: string; svg: string }[] = [];
  for (let settled = 0; settled < run.semantic.length; settled += 1) {
    const index = stepDrawing(run, settled);
    drawings.push({ where: `graph ${settled}`, svg: drawingOf(run, index, DEFAULT_GRAPHER_SETTINGS, "closures") });
    drawings.push({ where: `blocks ${settled}`, svg: blockAt(run, index, DEFAULT_GRAPHER_SETTINGS) });
  }
  return drawings;
}

/** Where a settled drawing of either lane draws a generated lambda name. */
function namedDrawings(frames: readonly ReductionFrame[]): string[] {
  return settledDrawings(frames)
    .filter(({ svg }) => GENERATED.test(svg))
    .map(({ where, svg }) => `${where}: ${GENERATED.exec(svg)?.[0] ?? ""}`);
}

test("TSMeTTa names a compiled closure by the pattern no drawing may carry", async () => {
  const engine = await open();
  try {
    for (const source of ["(|-> ($x) (+ $x 1))", "(let $k 3 (|-> ($x) (* $x $k)))", "(|-> ($x) (|-> ($y) (+ $x $y)))"]) {
      const answers = engine.evalStatus(engine.parse(source)).map((row) => row.answer);
      assert.equal(answers.length, 1, source);
      const [closure] = answers as [Atom];
      const name = closure instanceof Expression ? closure.items[1] : closure;
      assert.match(text(name), new RegExp(`^${GENERATED.source}$`), `${source} answered ${text(closure)}`);
    }
  } finally {
    engine.dispose();
  }
});

test("no settled drawing of a catalog example, a test program or a teaching case draws a generated lambda name", async (t) => {
  const runs: [string, string][] = [
    ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
    ...Object.entries(PROGRAMS),
    ...CASES.map((example): [string, string] => [`the ${example.id} teaching case`, example.source]),
  ];
  const engine = await drawingEngine();
  try {
    for (const [name, source] of runs) await t.test(name, { todo: sourceTodo(source, "closure") }, () => {
      assert.deepEqual(namedDrawings(reduceWorkspace(engine, source, () => {})), []);
    });
  } finally {
    engine.dispose();
  }
});

/** One generated program that builds a closure and puts it where a drawing can reach it. */
interface ClosureProgram {
  readonly source: string;
  /** The lambda as the drawing must show the value the program holds, its capture written in. */
  readonly drawn: string;
  /**
   * Whether the program holds the closure as a value, which a drawing then
   * shows as the lambda, rather than applying it straight away, which a
   * drawing then shows applied with its parameters filled by the arguments.
   * A lambda heading a tuple, as `superpose` and `collapse` hold one, is data,
   * so a held lambda counts wherever it is drawn.
   */
  readonly held: boolean;
}

/**
 * One place a closure reaches a drawing from: the lambda it builds, given the
 * text of what the lambda closes over, and the program putting it there.
 *
 * A capture is a variable the lambda's body reads from outside it, bound by a
 * `let` around the call or by the parameter of the function returning the
 * lambda, and without one the body holds the number itself. Both readings are
 * one lambda text with `$k` or the number in the same place, so each place is
 * written once.
 */
interface Place {
  readonly lambda: (operation: string, closed: string) => string;
  readonly program: (lambda: string, captured: number | null) => { readonly source: string; readonly held: boolean };
}

const MAPPED = (operation: string, closed: string): string => `(|-> ($x) (${operation} $x ${closed}))`;

const PLACES: Readonly<Record<string, Place>> = {
  "bound by let and mapped": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `!${around(captured, `(let $f ${lambda} (map-atom (1 2 3) $f))`)}`, held: true }),
  },
  "passed to map-atom": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `!${around(captured, `(map-atom (1 2 3) ${lambda})`)}`, held: true }),
  },
  "passed to filter-atom": {
    lambda: (operation, closed) => `(|-> ($x) (< (${operation} $x ${closed}) 12))`,
    program: (lambda, captured) => ({ source: `!${around(captured, `(filter-atom (1 2 3 4) ${lambda})`)}`, held: true }),
  },
  "passed to foldl-atom": {
    lambda: (operation, closed) => `(|-> ($a $x) (+ $a (${operation} $x ${closed})))`,
    program: (lambda, captured) => ({ source: `!${around(captured, `(foldl-atom (1 2 3) 0 ${lambda})`)}`, held: true }),
  },
  "passed to a function the program defines": {
    lambda: MAPPED,
    program: (lambda, captured) => ({
      source: `(= (apply-to $g $v) ($g $v))\n!${around(captured, `(apply-to ${lambda} 5)`)}`,
      held: false,
    }),
  },
  "stored in a space as written": {
    lambda: MAPPED,
    program: (lambda, captured) => ({
      source: `!${around(captured, `(add-atom &self (cell ${lambda}))`)}\n!(match &self (cell $g) ($g 5))`,
      held: true,
    }),
  },
  "stored in a space as a value": {
    lambda: MAPPED,
    program: (lambda, captured) => ({
      source: `!${around(captured, `(let $f ${lambda} (add-atom &self (cell $f)))`)}\n!(match &self (cell $g) ($g 5))`,
      held: true,
    }),
  },
  "returned from a function": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `${made(captured, lambda)}\n!${making(captured)}`, held: true }),
  },
  "returned from a function and applied": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `${made(captured, lambda)}\n!(${making(captured)} 5)`, held: false }),
  },
  "returned by an outer lambda": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `!${around(captured, `(let $outer (|-> ($z) ${lambda}) ($outer 0))`)}`, held: true }),
  },
  "collected by collapse": {
    lambda: MAPPED,
    program: (lambda, captured) => ({
      source: `!${around(captured, `(collapse (superpose (${lambda} (|-> ($y) $y))))`)}`,
      held: true,
    }),
  },
  "offered by superpose": {
    lambda: MAPPED,
    program: (lambda, captured) => ({
      source: `!${around(captured, `(superpose (${lambda} (|-> ($y) $y)))`)}`,
      held: true,
    }),
  },
  "the answer itself": {
    lambda: MAPPED,
    program: (lambda, captured) => ({ source: `!${around(captured, lambda)}`, held: true }),
  },
};

/** The query with `$k` bound around it when the lambda captures it. */
function around(captured: number | null, query: string): string {
  return captured === null ? query : `(let $k ${captured} ${query})`;
}

/** The function returning the lambda, taking `$k` when the lambda captures it. */
function made(captured: number | null, lambda: string): string {
  return `(= (make${captured === null ? "" : " $k"}) ${lambda})`;
}

/** The call of that function. */
function making(captured: number | null): string {
  return `(make${captured === null ? "" : ` ${captured}`})`;
}

/** One closure program built at one place, closing over `captured` or over the number `constant`. */
function closureProgram(place: string, operation: string, captured: number | null, constant: number): ClosureProgram {
  const at = PLACES[place];
  if (at === undefined) throw new RangeError(`there is no place called ${place}`);
  return {
    ...at.program(at.lambda(operation, captured === null ? String(constant) : "$k"), captured),
    drawn: at.lambda(operation, String(captured ?? constant)),
  };
}

/** A lambda form a term holds, with the arguments it is applied to when it heads an expression. */
interface HeldLambda {
  readonly lambda: Expression;
  readonly applied: readonly Atom[] | null;
}

/** Every lambda form inside some atoms. */
function lambdasIn(atoms: readonly Atom[]): HeldLambda[] {
  const found: HeldLambda[] = [];
  const pending: (readonly [Atom, readonly Atom[] | null])[] = atoms.map((atom) => [atom, null] as const);
  while (pending.length > 0) {
    const [atom, applied] = pending.pop() as readonly [Atom, readonly Atom[] | null];
    if (!(atom instanceof Expression)) continue;
    if (atom.items.length === 3 && text(atom.items[0] as Atom) === "|->") found.push({ lambda: atom, applied });
    atom.items.forEach((item, at) => pending.push([item, at === 0 ? atom.items.slice(1) : null]));
  }
  return found;
}

/**
 * A lambda form with each parameter that is a variable replaced by the
 * argument at its place: in its parameters and its body where `body` says, as
 * the step binding them draws it, and in its parameters alone otherwise, as the
 * step taking the arguments in draws it before they fill the body.
 */
function withArguments(lambda: Expression, args: readonly Atom[], body = true): Atom | null {
  const parameters = lambda.items[1];
  if (!(parameters instanceof Expression) || parameters.items.length !== args.length) return null;
  const bindings: Record<string, Atom> = {};
  parameters.items.forEach((parameter, at) => {
    if (parameter instanceof Var) bindings[parameter.name] = args[at] as Atom;
  });
  return body
    ? substitute(lambda, bindings)
    : exprOf([lambda.items[0] as Atom, substitute(parameters, bindings), lambda.items[2] as Atom]);
}

/**
 * Whether a drawing may hold a lambda: one the program wrote or makes by
 * filling in `$k`, or such a lambda with its parameters filled by arguments the
 * program applies a lambda to, since the step applying a lambda binds its
 * parameters in place as `let` binds its pattern:
 * `((|-> ($z) (|-> ($x) (+ $x $z))) 0)` passes through
 * `((|-> (0) (|-> ($x) (+ 0 $x))))`. Before that, the step taking the
 * arguments in draws them in the parameters' places with the body as written,
 * the arguments gone from after the lambda:
 * `((|-> ($x) (+ $x 1)) 5)` passes through `((|-> (5) (+ $x 1)))`. The
 * arguments are the ones the drawing applies some lambda to, which is where
 * those steps took them from.
 */
function allowedIn(allowed: readonly Expression[], applications: readonly (readonly Atom[])[], { lambda }: HeldLambda): boolean {
  return allowed.some((one) => {
    if (alphaEqual(lambda, one)) return true;
    return applications.some((args) => [true, false].some((body) => {
      const filled = withArguments(one, args, body);
      return filled !== null && alphaEqual(lambda, filled);
    }));
  });
}

/** The arguments every lambda a drawing applies is applied to. */
function applicationsIn(lambdas: readonly HeldLambda[]): (readonly Atom[])[] {
  return lambdas.flatMap(({ applied }) => (applied === null || applied.length === 0 ? [] : [applied]));
}

/** Every lambda form a frame draws, in its terms, its equations and its belt. */
function drawnLambdas(frames: readonly ReductionFrame[]): HeldLambda[] {
  return lambdasIn(frames.flatMap((frame) => [...frame.frontier, ...frame.collected.map(({ atom }) => atom)]));
}

/**
 * A program reduced in a space of its own and every space put back afterwards,
 * as the workspace reduces one (`reduceProgram` in src/workspace/reduce.ts),
 * with the answers the walk reports beside its frames.
 */
function reducedProgram(engine: MeTTa, source: string, name: string): ProgramRun {
  const space = engine.space(name);
  try {
    return restored(engine, space, () => programReduction(engine, space, source));
  } finally {
    space.release();
  }
}

/** The answers the engine gives the same source in a space of its own, in the order it gives them. */
function engineAnswers(engine: MeTTa, source: string, name: string): string[] {
  const space = engine.space(name);
  try {
    return restored(engine, space, () => engine.run(source, space).flatMap((group) => group.answers.map(text)));
  } finally {
    space.release();
  }
}

/** The places whose program is refused rather than drawn, each with why. */
const REFUSED: Readonly<Record<string, string>> = {
  "stored in a space as a value, capturing a value":
    "TSMeTTa hands the host a closure with a capture as an expression that does not go back, so the space cannot be put back and the program is refused",
};

/**
 * The places where a drawing still carries a name TSMeTTa compiled, each with
 * what blocks it.
 */
const NAMED: Readonly<Record<string, string>> = {
  "passed to a function the program defines, capturing nothing":
    "TSMeTTa's specializer stores the function specialized for the compiled lambda in the program's space, under a name holding the lambda's, and whether a drawing shows the specializer's equations is undecided",
  "passed to a function the program defines, capturing a value":
    "TSMeTTa's specializer stores the function specialized for the closure in the program's space, its body calling the compiled lambda by name, whether a drawing shows the specializer's equations is undecided, and TSMeTTa cannot read a closure back",
  ...REFUSED,
  "returned from a function and applied, capturing a value":
    "the engine's trace, drawn after the walk, calls the compiled lambda by its name with the captured value as its first argument, and TSMeTTa cannot read a closure back",
  "offered by superpose, capturing a value":
    "two answers each align with either lambda, and TSMeTTa cannot read a closure back to say which is which",
};

/** One generated program as it was drawn and answered, reduced once for both checks that read it. */
interface DrawnProgram {
  readonly program: ClosureProgram;
  /** The lambda the program's closure must be drawn as, its capture written in. */
  readonly drawn: Expression;
  /** The lambdas the program wrote or makes by filling in `$k`. */
  readonly allowed: readonly Expression[];
  readonly lambdas: readonly HeldLambda[];
  readonly named: readonly string[];
  readonly answers: readonly string[];
  /** The answers the engine gives the same source on its own. */
  readonly expected: readonly string[];
}

const reductions = new Map<string, Promise<readonly DrawnProgram[]>>();

/**
 * Four programs built at one place, from a fixed sample of operations and
 * numbers, each reduced once and shared by the two checks of the reading.
 */
function drawnPrograms(place: string, captures: boolean): Promise<readonly DrawnProgram[]> {
  const reading = `${place}, ${captures}`;
  let reduced = reductions.get(reading);
  if (reduced === undefined) {
    reduced = reduceAll(place, captures);
    reductions.set(reading, reduced);
  }
  return reduced;
}

async function reduceAll(place: string, captures: boolean): Promise<readonly DrawnProgram[]> {
  const samples = fc.sample(
    fc.tuple(fc.constantFrom("+", "*", "-"), fc.integer({ min: 2, max: 9 }), fc.integer({ min: 1, max: 9 })),
    { seed: 20260927, numRuns: 4 },
  );
  const drawing = await drawingEngine();
  const answering = await open();
  try {
    return samples.map(([operation, value, constant], run): DrawnProgram => {
      const program = closureProgram(place, operation, captures ? value : null, constant);
      const reduced = reducedProgram(drawing, program.source, `&closures-${run}`);
      return {
        program,
        drawn: drawing.parse(program.drawn) as Expression,
        allowed: lambdasIn([
          ...drawing.forms(program.source).map(({ atom }) => atom),
          ...drawing.forms(program.source.replaceAll("$k", String(value))).map(({ atom }) => atom),
        ]).map(({ lambda }) => lambda),
        lambdas: drawnLambdas(reduced.frames),
        named: namedDrawings(reduced.frames),
        answers: reduced.answers.map(text),
        expected: engineAnswers(answering, program.source, `&answers-${run}`),
      };
    });
  } finally {
    drawing.dispose();
    answering.dispose();
  }
}

for (const place of Object.keys(PLACES)) {
  for (const captures of [false, true]) {
    const reading = `${place}, ${captures ? "capturing a value" : "capturing nothing"}`;
    const refused = REFUSED[reading];
    const named = NAMED[reading];
    test(`a closure ${reading}, is drawn as its lambda`, refused === undefined ? {} : { todo: refused }, async () => {
      for (const { program, drawn, allowed, lambdas, answers, expected } of await drawnPrograms(place, captures)) {
        const applications = applicationsIn(lambdas);
        for (const held of lambdas) {
          assert.ok(
            allowedIn(allowed, applications, held),
            `${program.source} drew ${text(held.lambda)}, which the program neither wrote nor makes by filling in $k or the arguments it is applied to`,
          );
        }
        assert.ok(
          lambdas.some(({ lambda }) => {
            if (program.held) return alphaEqual(lambda, drawn);
            return applications.some((args) => {
              const filled = withArguments(drawn, args);
              return filled !== null && alphaEqual(lambda, filled);
            });
          }),
          `${program.source} never drew ${program.drawn} ${program.held ? "as a value" : "applied with its parameters filled"}`,
        );
        assert.deepEqual(answers, expected, program.source);
      }
    });
    test(`a closure ${reading}, draws no name TSMeTTa compiled`, named === undefined ? {} : { todo: named }, async () => {
      for (const { program, named: where } of await drawnPrograms(place, captures)) {
        assert.deepEqual(where, [], program.source);
      }
    });
  }
}
