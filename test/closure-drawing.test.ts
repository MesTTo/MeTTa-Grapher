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
 * Owns resources: two fresh engines per program, one recording and one native
 *   oracle. Both are disposed after the comparison; spaces are never restored.
 * [source 2026-09-29T01:21:35+10:00: src/record-run.ts:recordCall]
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Expression, MettaError, Var, alphaEqual, exprOf, metta, substitute, type Atom, type MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { open, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { stepDrawing } from "../src/workspace/model.js";
import { blockAt, drawingOf, runOf } from "../src/workspace/run.js";
import { CASES } from "./catalog-record.js";
import { PROGRAMS, settledSource } from "./programs.js";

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
 * Every settled drawing of both lanes, as the SVG text a reader is shown, one
 * at a time: a library program's settled drawings run past a gigabyte of text
 * together, which held at once took the file past Node's default heap
 * [tested 2026-09-30T19:59:00+10:00: gate morph-8d5bc28, the file aborted at
 * 4 GB after 1356 s]. stdlib-queue-fold's 97 are 1002 MiB in the graph lane,
 * the largest 13.6 MiB, and 479 MiB in blocks, and made one at a time the
 * program peaks at 2.91 GiB resident [measured 2026-09-30T20:45:28+10:00:
 * ai-tmp/ai-probe-closure-sizes.mjs on 8d5bc28 in wt-perf].
 *
 * Settled state `k` is drawing `stepDrawing(run, k)` in either lane, where
 * `interpolated` in src/workspace/run.ts lands with nothing left to blend.
 * Space: one drawing's text at a time, beside the run.
 */
function* settledDrawings(frames: readonly ReductionFrame[]): Generator<{ readonly where: string; readonly svg: string }> {
  const run = runOf(frames, DEFAULT_GRAPHER_SETTINGS);
  for (let settled = 0; settled < run.semantic.length; settled += 1) {
    const index = stepDrawing(run, settled);
    yield { where: `graph ${settled}`, svg: drawingOf(run, index, DEFAULT_GRAPHER_SETTINGS, "closures") };
    yield { where: `blocks ${settled}`, svg: blockAt(run, index, DEFAULT_GRAPHER_SETTINGS) };
  }
}

/** Where a settled drawing of either lane draws a generated lambda name. */
function namedDrawings(frames: readonly ReductionFrame[]): string[] {
  const named: string[] = [];
  for (const { where, svg } of settledDrawings(frames)) {
    const name = GENERATED.exec(svg)?.[0];
    if (name !== undefined) named.push(`${where}: ${name}`);
  }
  return named;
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
  for (const [name, source] of runs) {
    await t.test(name, async () => assert.deepEqual(namedDrawings(await settledSource(source)), []));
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
  /** Native eta expansion can leave a named function partially applied. */
  readonly deferred?: boolean;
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
  readonly program: (lambda: string, captured: number | null) => { readonly source: string; readonly held: boolean; readonly deferred?: boolean };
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
    // Native translate_clause_impl/4 eta-expands a captured lambda's equation.
    // make now takes k AND x, so (make 4) returns (partial make (4)); its body
    // has not run and no lambda value was created by that call.
    program: (lambda, captured) => ({ source: `${made(captured, lambda)}\n!${making(captured)}`, held: true, deferred: captured !== null }),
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
  readonly refusals: readonly string[];
  readonly expectedError: string | null;
  readonly values: readonly string[];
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
  const results: DrawnProgram[] = [];
  for (const [operation, value, constant] of samples) {
    const drawing = await drawingEngine();
    try {
      const answering = await metta();
      try {
        const program = closureProgram(place, operation, captures ? value : null, constant);
        let expected: string[] = [];
        let expectedError: string | null = null;
        try {
          expected = answering.runStatus(program.source).flatMap(group => group.filter(row => row.status !== "empty").map(row => text(row.answer)));
        } catch (error) {
          if (!(error instanceof MettaError)) throw error;
          expectedError = String(error);
        }
        const reduced = programReduction(drawing, drawing.self, program.source);
        results.push({
          program,
          drawn: drawing.parse(program.drawn) as Expression,
          allowed: lambdasIn([
            ...drawing.forms(program.source).map(({ atom }) => atom),
            ...drawing.forms(program.source.replaceAll("$k", String(value))).map(({ atom }) => atom),
          ]).map(({ lambda }) => lambda),
          lambdas: drawnLambdas(reduced.frames),
          named: namedDrawings(reduced.frames),
          answers: reduced.answers.map(text),
          values: reduced.frames.at(-1)!.collected.map(one => text(one.atom)),
          refusals: reduced.refusals,
          expected, expectedError,
        });
      } finally { answering.dispose(); }
    } finally { drawing.dispose(); }
  }
  return results;
}

for (const place of Object.keys(PLACES)) {
  for (const captures of [false, true]) {
    const reading = `${place}, ${captures ? "capturing a value" : "capturing nothing"}`;
    test(`a closure ${reading}, follows native creation, application and failure`, async () => {
      for (const { program, drawn, allowed, lambdas, answers, expected, expectedError, refusals, values } of await drawnPrograms(place, captures)) {
        assert.deepEqual(answers, expected, program.source);
        if (expectedError === null) assert.deepEqual(refusals, [], program.source);
        else assert.ok(refusals.some(why => why.endsWith(expectedError)), `${program.source}: ${refusals}`);
        const applications = applicationsIn(lambdas);
        for (const held of lambdas) {
          assert.ok(
            allowedIn(allowed, applications, held),
            `${program.source} drew ${text(held.lambda)}, which the program neither wrote nor makes by filling in $k or the arguments it is applied to`,
          );
        }
        if (program.deferred) {
          assert.deepEqual(values, expected, "a deferred named function must retain its actual partial value");
        } else if (expectedError === null) assert.ok(
          lambdas.some(({ lambda }) => {
            if (program.held) return alphaEqual(lambda, drawn);
            return applications.some((args) => {
              const filled = withArguments(drawn, args);
              return filled !== null && alphaEqual(lambda, filled);
            });
          }),
          `${program.source} never drew ${program.drawn} ${program.held ? "as a value" : "applied with its parameters filled"}`,
        );
      }
    });
    test(`a closure ${reading}, draws no name TSMeTTa compiled`, async () => {
      for (const { program, named: where } of await drawnPrograms(place, captures)) {
        assert.deepEqual(where, [], program.source);
      }
    });
  }
}
