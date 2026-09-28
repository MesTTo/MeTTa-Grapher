/**
 * Purpose: pin the reduction semantics to their recorded frame streams and
 *   exercise the structural, resource-bound, and isolation contracts the frame
 *   stream relies on.
 * Assumes: `fixtures/reduction.json` is the input and
 *   `fixtures/reduction-expected.json` what `reduction-record.ts` answered for
 *   it when `npm run record` last ran [source 2026-09-27T07:41:19+10:00:
 *   test/reduction-record.ts, which reads reduction.json and writes the other].
 * Guarantees: every recorded case runs in a fresh engine; canonical JSON includes
 *   every public field; deep replacement is stack-safe; a photograph puts every
 *   space and the reader's classes back, in order, after a body that returns or
 *   throws; a one-job channel leaves no write behind; a walk the engine plans
 *   as writing nothing draws what a photographed walk draws; repeated source
 *   variables are realigned; a step budget keeps the authoritative answer,
 *   set down without the step of a frame it no longer follows [tested
 *   2026-09-27T08:00:08+10:00: node --test build/test/reduction.test.js].
 * Owns resources: each engine is disposed in a `finally` path [source
 *   2026-09-27T07:41:19+10:00: test/reduction.test.ts `withEngine`, and the
 *   `finally` of each test that opens its own].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EffectClass,
  Expression,
  G,
  alphaEqual,
  effectRank,
  exprOf,
  sym,
  termVars,
  type Atom,
  type MeTTa,
} from "tsmetta";
import fc from "fast-check";
import { readerTokens, register } from "../src/analysis.js";
import { open, storedAtoms, text } from "../src/engine.js";
import { runForEffects, storeForms } from "../src/program.js";
import { deriveSync, restored, speculated } from "../src/reduce-isolation.js";
import {
  reductionRecord,
  type ReductionFrameRecord,
  type ReductionRecord,
} from "../src/reduce-json.js";
import {
  DEFAULT_MAX_STEPS,
  frame,
  stepsCut,
  type PathState,
  type Reduction,
} from "../src/reduce-model.js";
import { withinBudget } from "../src/reduce-trace.js";
import {
  aliasedEquation,
  atomKey,
  contractions,
  enginePath,
  proofPath,
  replaceAt,
  structuralBindings,
  uniqueAtoms,
} from "../src/reduce-walk.js";
import { reductionTrace } from "../src/reduction.js";
import { parseProgramTops, splitDirectives } from "../src/serialize.js";
import type { Binding } from "../src/substitution.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { readFixture } from "./fixture.js";
import { PROGRAMS } from "./programs.js";
import { sourceTodo } from "./catalog-pending.js";
import { FIXTURES, reductionAnswer } from "./reduction-record.js";

const EXPECTED = readFixture<Record<string, ReductionRecord>>("reduction-expected.json");

async function withEngine<T>(body: (engine: MeTTa) => T): Promise<T> {
  const engine = await open();
  try {
    return body(engine);
  } finally {
    engine.dispose();
  }
}

function assertPath(path: readonly number[], where: string): void {
  for (const index of path) {
    assert.ok(Number.isInteger(index) && index >= 0, `${where}: invalid child ${index}`);
  }
}

function assertFrameInvariants(current: ReductionFrameRecord, where: string): void {
  const callCount = current.frontier.length - current.matches.length;
  assert.ok(callCount >= 0, `${where}: more matches than frontier atoms`);
  if (current.focus !== null) {
    const [offset, count] = current.focus;
    assert.ok(Number.isInteger(offset) && offset >= 0, `${where}: invalid focus offset`);
    assert.ok(Number.isInteger(count) && count >= 0, `${where}: invalid focus count`);
    assert.ok(offset + count <= callCount, `${where}: focus exceeds call heads`);
  }
  if (current.slots !== null) {
    assert.equal(current.slots.length, current.frontier.length, `${where}: slot count`);
  }
  current.collected.forEach((item, index) => {
    assert.ok(item.lanes >= 1, `${where}.collected[${index}]: no lanes`);
    assert.ok(
      Number.isInteger(item.lane) && item.lane >= 0 && item.lane < item.lanes,
      `${where}.collected[${index}]: invalid lane`,
    );
  });
  current.matches.forEach((match, index) => {
    assert.ok(
      Number.isInteger(match.path) && match.path >= 0,
      `${where}.matches[${index}]: invalid path identity`,
    );
    assert.ok(
      Number.isInteger(match.call) && match.call >= 0 && match.call < callCount,
      `${where}.matches[${index}]: invalid call head`,
    );
    match.bindings.forEach((binding, bindingIndex) =>
      assertPath(binding.path, `${where}.matches[${index}].bindings[${bindingIndex}]`),
    );
    match.carried.forEach((binding, bindingIndex) =>
      assertPath(binding.path, `${where}.matches[${index}].carried[${bindingIndex}]`),
    );
  });
  current.moves.forEach(([head, origin, landing], index) => {
    assert.ok(
      Number.isInteger(head) && head >= 0 && head < callCount,
      `${where}.moves[${index}]: invalid call head`,
    );
    assertPath(origin, `${where}.moves[${index}].origin`);
    assertPath(landing, `${where}.moves[${index}].landing`);
  });
}

function assertReductionInvariants(record: ReductionRecord, where: string): void {
  assert.ok(record.frames.length >= 2, `${where}: missing boundary frames`);
  const first = record.frames[0];
  const last = record.frames.at(-1);
  assert.ok(first !== undefined && last !== undefined);
  assert.equal(first.kind, "query", `${where}: first frame`);
  assert.equal(last.kind, "answer", `${where}: last frame`);
  assert.deepEqual(first.frontier, [record.query], `${where}: query frontier`);
  assert.deepEqual(last.frontier, record.answers, `${where}: answer frontier`);
  assert.equal(record.boundaryOnly, record.frames.length === 2, `${where}: boundaryOnly`);
  record.frames.forEach((current, index) =>
    assertFrameInvariants(current, `${where}.frames[${index}]`),
  );
}

function atomAt(atom: Atom, path: readonly number[]): Atom {
  let current = atom;
  for (const index of path) {
    assert.ok(current instanceof Expression, "path descends through a leaf");
    const child = current.items[index];
    assert.ok(child !== undefined, `path has no child ${index}`);
    current = child;
  }
  return current;
}

function nested(depth: number, leaf: Atom): readonly [Atom, readonly number[]] {
  let atom = leaf;
  const path: number[] = [];
  for (let level = 0; level < depth; level += 1) {
    atom = exprOf([sym("wrap"), G(level), atom]);
    path.push(2);
  }
  return [atom, path];
}

/** Every space the engine lists, by name and digest, in one comparable string. */
function digests(engine: MeTTa): string {
  return engine
    .spaces()
    .map((identity) => {
      const space = engine.space(identity);
      let digest: string;
      try {
        digest = space.digest();
      } catch {
        digest = "no digest";
      }
      return `${space.name}=${digest}`;
    })
    .sort()
    .join("\n");
}

/** The reader's custom classes, in the order it tries them. */
function customClasses(engine: MeTTa): string[] {
  return readerTokens(engine)
    .filter(([, , origin]) => origin === "custom")
    .map(([pattern, constructor]) => `${pattern} ${constructor.name}`);
}

/** A walk as text, every atom canonical, so two walks of one call compare. */
function pathText(path: readonly PathState[]): string {
  const bindings = (held: readonly Binding[]): unknown =>
    held.map(({ name, value, path: at }) => [name, atomKey(value), at]);
  return JSON.stringify(
    path.map((state) => [
      state.kind,
      state.label,
      atomKey(state.atom),
      state.match === null ? null : atomKey(state.match),
      bindings(state.bindings),
      bindings(state.carried),
      bindings(state.holes),
      state.moves,
      state.promoted,
      state.redex,
    ]),
  );
}

test("every recorded reduction is reproduced exactly", async () => {
  assert.deepEqual(
    Object.keys(EXPECTED).sort(),
    FIXTURES.cases.map((fixture) => fixture.name).sort(),
    "case names and recorded names",
  );
  for (const fixture of FIXTURES.cases) {
    const actual = await reductionAnswer(fixture);
    const expected = EXPECTED[fixture.name];
    assert.ok(expected !== undefined, `${fixture.name}: nothing recorded`);
    assert.deepEqual(actual, expected, fixture.name);
    assertReductionInvariants(actual, fixture.name);
  }
});

test("the JSON projection includes and canonicalizes every public field", async () => {
  await withEngine((engine) => {
    const query = engine.parse("(q $_7 $_7 $_9)");
    const answer = engine.parse("(answer $_12)");
    const equation = engine.parse("(= (q $_20) (answer $_20))");
    const value = engine.parse("(pair $_31 $_31)");
    const reduction: Reduction = {
      query,
      answers: [answer, answer],
      boundaryOnly: false,
      missing: ["trace $_41 then $_42 and $_41"],
      frames: [
        frame([query, equation], "substitute", "bind $_51 to $_52 and $_51", {
          focus: [0, 1],
          slots: ["call", "rule"],
          collected: [{ key: "answer:0", atom: answer, lane: 1, lanes: 2 }],
          turns: [["call", 3]],
          spaces: [["call", "&self"]],
          matches: [{
            path: 4,
            call: 0,
            atom: equation,
            bindings: [{ name: "x", value, path: [1] }],
            carried: [{ name: "x", value, path: [2, 1] }],
            holes: [{ name: "x", value, path: [1, 1] }],
          }],
          moves: [[0, [1], [2, 1]]],
          redexes: [[0, [2, 1], [2]]],
        }),
      ],
    };

    assert.deepEqual(reductionRecord(reduction), {
      query: "(q $_0 $_0 $_1)",
      answers: ["(answer $_0)", "(answer $_0)"],
      boundaryOnly: false,
      missing: ["trace $_0 then $_1 and $_0"],
      frames: [{
        frontier: ["(q $_0 $_0 $_1)", "(= (q $_0) (answer $_0))"],
        kind: "substitute",
        label: "bind $_0 to $_1 and $_0",
        focus: [0, 1],
        slots: ["call", "rule"],
        collected: [{ key: "answer:0", atom: "(answer $_0)", lane: 1, lanes: 2 }],
        turns: [["call", 3]],
        spaces: [["call", "&self"]],
        matches: [{
          path: 4,
          call: 0,
          atom: "(= (q $_0) (answer $_0))",
          bindings: [{ name: "x", value: "(pair $_0 $_0)", path: [1] }],
          carried: [{ name: "x", value: "(pair $_0 $_0)", path: [2, 1] }],
          holes: [{ name: "x", value: "(pair $_0 $_0)", path: [1, 1] }],
        }],
        moves: [[0, [1], [2, 1]]],
        redexes: [[0, [2, 1], [2]]],
      }],
    });
  });
});

test("all resource controls reject invalid runtime values", async () => {
  await withEngine((engine) => {
    const query = engine.parse("(+ 1 2)");
    assert.throws(() => reductionTrace(engine, query, { maxSteps: 0 }), RangeError);
    assert.throws(() => reductionTrace(engine, query, { maxSteps: 1.5 }), RangeError);
    assert.throws(
      () => reductionTrace(engine, query, { showPruned: "yes" as unknown as boolean }),
      TypeError,
    );
    assert.throws(() => reductionTrace(engine, query, { maxEvents: 0 }), RangeError);
    assert.throws(() => reductionTrace(engine, query, { maxInferences: 0 }), RangeError);
  });
});

test("a photograph puts every space back in the order it held, on success and on failure", async () => {
  await withEngine((engine) => {
    const base = engine.space("&reduction-test-base");
    const sibling = engine.space("&reduction-test-sibling");
    base.add(...["(kept 1)", "(kept 2)", "(kept 3)"].map((source) => engine.parse(source)));
    const siblingAtom = engine.parse("(sibling 2)");
    sibling.add(siblingAtom);
    const order = storedAtoms(engine, base.name).map(text);
    const siblingDigest = sibling.digest();
    const listed = (name: string): boolean =>
      engine.spaces().some((identity) => engine.space(identity).name === name);

    const returned = restored(engine, base, () => {
      // A row out of the middle and one on the end, so the order has to come
      // back as well as the rows.
      base.delete(engine.parse("(kept 2)"));
      base.add(engine.parse("(must-not-leak 4)"));
      sibling.delete(siblingAtom);
      engine.space("&reduction-created-success").add(engine.parse("(temporary 5)"));
      return 17;
    });
    assert.equal(returned, 17);
    assert.deepEqual(storedAtoms(engine, base.name).map(text), order);
    assert.equal(sibling.digest(), siblingDigest);
    assert.ok(!listed("&reduction-created-success"));

    assert.throws(
      () => restored(engine, base, () => {
        base.add(engine.parse("(must-not-leak 6)"));
        sibling.delete(siblingAtom);
        engine.space("&reduction-created-failure").add(engine.parse("(temporary 7)"));
        throw new Error("planted callback failure");
      }),
      /planted callback failure/,
    );
    assert.deepEqual(storedAtoms(engine, base.name).map(text), order);
    assert.equal(sibling.digest(), siblingDigest);
    assert.ok(!listed("&reduction-created-failure"));
    base.release();
    sibling.release();
  });
});

test("a photograph gives back the row that taking an added pattern out removes first", async () => {
  await withEngine((engine) => {
    const base = engine.space("&reduction-test-unify");
    base.add(engine.parse("(foo 1)"), engine.parse("(foo 2)"));
    const order = storedAtoms(engine, base.name).map(text);
    restored(engine, base, () => {
      // `Space.delete` takes the first row that UNIFIES with what it is handed,
      // so taking this back out removes `(foo 1)` before it reaches the row
      // that was added.
      engine.evalStatus(engine.parse("(add-atom &self (foo $x))"), base);
      assert.equal(storedAtoms(engine, base.name).length, 3);
    });
    assert.deepEqual(storedAtoms(engine, base.name).map(text), order);
    base.release();
  });
});

test("a photograph gives a library-importing space back its digest, and it still answers", async () => {
  await withEngine((engine) => {
    const program = engine.space("&reduction-test-library");
    engine.runStatus("!(import! &self (library lib_statistics))", program);
    const digest = program.digest();
    const first = storedAtoms(engine, program.name)[0];
    assert.ok(first !== undefined, "the library put its atoms in the space");
    restored(engine, program, () => {
      // Taking out the first row makes every row after it come out and go back
      // in, and adding the library's equations back makes the specializer
      // store residues the import never stored, which have to come out again.
      program.delete(first);
      program.add(engine.parse("(learned 7)"));
    });
    assert.equal(program.digest(), digest);
    assert.deepEqual(
      engine.evalStatus(engine.parse("(stats-mean (1 2))"), program).map((row) => text(row.answer)),
      ["3r2"],
    );
    program.release();
  });
});

test("a single-job channel leaves no write behind and sees what the program imported", async () => {
  await withEngine((engine) => {
    const program = engine.space("&reduction-test-scope");
    engine.runStatus("!(import! &self (library lib_statistics))", program);
    const cell = engine.state(G(1));
    // The matcher's space is made when the analysis registers, which every
    // scope does first; that is this package setting up, not a channel writing.
    register(engine);
    const before = digests(engine);
    const ask = (source: string): string[] =>
      engine.evalStatus(engine.parse(source), program).map((row) => text(row.answer));
    const answered = speculated(engine, () => [
      ask("(stats-mean (1 2))"),
      ask("(add-atom &self (learned 7))"),
      ask("(bind! &reduction-test-bound (new-space))"),
      ask("(add-atom &metta (reduction-test-row 1))"),
      engine.evalStatus(exprOf([sym("change-state!"), cell.handle, G(2)]), program).map((row) => text(row.answer)),
    ]);
    assert.deepEqual(answered[0], ["3r2"]);
    assert.equal(digests(engine), before);
    assert.deepEqual(
      engine.evalStatus(exprOf([sym("get-state"), cell.handle]), program).map((row) => text(row.answer)),
      ["1"],
    );
    program.release();
  });
});

test("a call that may reach a host operation is analysed under the photograph", async () => {
  await withEngine((engine) => {
    // A host operation cannot answer inside the speculative scope, whatever
    // effect its host declares for it: `oracleIO`, as it registers by default,
    // or `pureStructural`, which plans the call as pure.
    engine.op(function hostdouble(n: number): number {
      return n * 2;
    });
    engine.op(
      function puredouble(n: number): number {
        return n * 2;
      },
      { effect: "pureStructural" },
    );
    for (const call of ["(hostdouble 21)", "(puredouble 21)"]) {
      const reduction = reductionTrace(engine, engine.parse(call));
      assert.deepEqual(reduction.answers.map(text), ["42"], call);
    }
  });
});

test("an inference bound costs the analysis its detail and never the call", async () => {
  // The answers are evaluated unbounded; the bound is the analysis's budget.
  // Reached in the matcher's query or in reading the stored equations for a
  // collapse, it refused the whole call ((fact 3) under 1,600 and 800
  // inferences); every channel now records it as detail it could not draw.
  const programs: [string, string][] = [
    ["(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))", "(fact 3)"],
    ["(= (upto $k $n) (if (< $k $n) (superpose ($k (upto (+ $k 1) $n))) (empty)))", "(collapse (upto 1 4))"],
  ];
  for (const [source, query] of programs) {
    for (let bound = 1; bound <= 16384; bound *= 4) {
      await withEngine((engine) => {
        engine.runStatus(source);
        const reduction = reductionTrace(engine, engine.parse(query), { maxInferences: bound });
        assert.deepEqual(reduction.answers.map(text), [query === "(fact 3)" ? "6" : "(1 2 3)"], `${query} under ${bound}`);
        for (const line of reduction.missing) {
          assert.match(line, /^[a-z ]+: InferenceLimitError: /, `${query} under ${bound}: ${line}`);
        }
        if (bound === 16384) assert.deepEqual(reduction.missing, [], `${query} has room for every channel`);
      });
    }
  }
});

test("a program that imports a library draws the library's answer", async () => {
  await withEngine((engine) => {
    const program = engine.space("&reduction-test-imports");
    engine.runStatus("!(import! &self (library lib_statistics))", program);
    const reduction = reductionTrace(engine, engine.parse("(stats-mean (1 2))"), { space: program });
    assert.deepEqual(reduction.answers.map(text), ["3r2"]);
    program.release();

    // The workspace reduces a document the same way, in a space of its own. In
    // a browser the answer still stops at the worker's wire, whose codec cannot
    // carry a rational: TSMeTTa carries one only on a host's own engine
    // transport, not between two realms, and how to cross waits on a decision.
    const refusals: string[] = [];
    const frames = reduceWorkspace(
      engine,
      "!(import! &self (library lib_statistics))\n!(stats-mean (1 2))\n",
      (seen) => refusals.push(...seen),
    );
    assert.deepEqual(frames.at(-1)?.collected.map(({ atom }) => text(atom)), ["True", "3r2"]);
    // No call is refused. TSMeTTa's derivation of the mean refuses with
    // `Unknown procedure: apply:lambda_...` where evaluation answers `3r2`
    // (ai-tmp/ai-isolation-tsmetta-issues.md), and a refusing derivation costs
    // the drawing that channel's detail and nothing more.
    for (const reason of refusals) {
      assert.match(reason, /^\(stats-mean \(1 2\)\): derivation: /, reason);
    }
  });
});

test("a program's reader class does not outlive it in the workspace's one engine", async () => {
  await withEngine((engine) => {
    const drawn = (source: string): string =>
      JSON.stringify(reduceWorkspace(engine, source).map((item) => item.label));
    const alone = drawn("!(+ 1 2)");
    reduceWorkspace(engine, '!(register-token! "[0-9]+" nat)');
    assert.equal(drawn("!(+ 1 2)"), alone);
    assert.deepEqual(customClasses(engine), []);
    assert.equal(text(engine.parse("12")), "12");
  });
});

test("the reader's classes come back in the order the reader tries them", async () => {
  await withEngine((engine) => {
    engine.runStatus('!(register-token! "[0-9]+" nat)\n!(register-token! "#[a-z]+" tag)');
    const before = customClasses(engine);
    assert.deepEqual(before, ["#[a-z]+ tag", "[0-9]+ nat"], "newest first");
    // A class replaced with another constructor, which also moves it first; a
    // class added; and a class taken away.
    reduceWorkspace(
      engine,
      '!(register-token! "[0-9]+" num)\n!(register-token! "@[a-z]+" at)\n!(unregister-token! "#[a-z]+")',
    );
    assert.deepEqual(customClasses(engine), before);
  });
});

test("a walk the engine plans as writing nothing draws the same in snapshots as under a photograph", async (t) => {
  // The claim `callIsolation` rests on for a walk: a call whose effect plan
  // ranks below `writesState` has no step that needs an earlier step's write,
  // so walking it with each step in its own discarded snapshot draws what a
  // walk sharing its writes under a photograph draws.
  const programs = [
    ...Object.entries(PROGRAMS),
    ...CATALOG.map(({ id, source }) => [id, source] as const),
  ];
  let compared = 0;
  for (const [name, source] of programs) {
    await t.test(name, { todo: sourceTodo(source, "isolation") }, () => withEngine((engine) => {
      const space = engine.space("&reduction-walks");
      const scoped = <T>(body: () => T): T => speculated(engine, body);
      const photographed = <T>(body: () => T): T => restored(engine, space, body);
      for (const form of splitDirectives(parseProgramTops(engine, source)).content) {
        if (!form.bang) {
          storeForms(engine, space, [form]);
          continue;
        }
        const call = form.atom;
        if (effectRank(space.effectPlan(call).effect) < effectRank(EffectClass.writesState)) {
          const answers = scoped(() => engine.evalStatus(call, space))
            .filter((row) => row.status === "value")
            .map((row) => row.answer);
          for (const answer of uniqueAtoms(answers)) {
            const walk = (isolate: <T>(body: () => T) => T): string =>
              pathText(isolate(() => enginePath(engine, space, call, answer, DEFAULT_MAX_STEPS)));
            assert.equal(walk(scoped), walk(photographed), `${name}: ${text(call)} to ${text(answer)}`);
            compared += 1;
          }
          for (const proof of scoped(() => deriveSync(engine, space, call))) {
            const walk = (isolate: <T>(body: () => T) => T): string => {
              const path = isolate(() => proofPath(engine, space, proof, DEFAULT_MAX_STEPS));
              return path === null ? "no step for its own call" : pathText(path);
            };
            assert.equal(walk(scoped), walk(photographed), `${name}: the proof of ${text(call)}`);
            compared += 1;
          }
        }
        runForEffects(engine, space, form);
      }
    }));
  }
  assert.ok(compared > 0, "some call in the programs is planned as writing nothing");
});

test("replaceAt walks and rebuilds a term 2,500 levels deep", () => {
  const leaf = sym("leaf");
  const replacement = sym("replacement");
  const [original, path] = nested(2_500, leaf);
  const replaced = replaceAt(original, path, replacement);

  assert.equal(atomAt(original, path), leaf);
  assert.equal(atomAt(replaced, path), replacement);
  let current = replaced;
  for (let level = 2_499; level >= 0; level -= 1) {
    assert.ok(current instanceof Expression);
    assert.equal(current.items[0], sym("wrap"));
    assert.equal(text(current.items[1]), String(level));
    current = current.items[2] as Atom;
  }
  assert.equal(current, replacement);
});

test("replaceAt preserves every sibling for generated depths and leaves the input intact", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 256 }), fc.nat(), (depth, seed) => {
      const leaf = sym(`leaf-${seed}`);
      const replacement = sym(`replacement-${seed}`);
      const [original, path] = nested(depth, leaf);
      const replaced = replaceAt(original, path, replacement);
      assert.equal(atomAt(original, path), leaf);
      assert.equal(atomAt(replaced, path), replacement);

      let current = replaced;
      for (let level = depth - 1; level >= 0; level -= 1) {
        assert.ok(current instanceof Expression);
        assert.equal(current.items[0], sym("wrap"));
        assert.equal(text(current.items[1]), String(level));
        current = current.items[2] as Atom;
      }
      assert.equal(current, replacement);
    }),
    { numRuns: 200, seed: 0x5eed },
  );
});

test("a step budget always retains the authoritative final answer", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 40 }),
      fc.integer({ min: 0, max: 120 }),
      (maxSteps, explanatoryCount) => {
        const explanatory = Array.from({ length: explanatoryCount }, (_unused, index) =>
          frame([G(index)], "reduce", `step ${index}`),
        );
        // What the step into the answer did, which is true only behind the
        // frame it followed: a cut sets the answer down without it.
        const step = { redexes: [[0, [], [1]]], moves: [[0, [1], [2]]] } as const;
        const answer = frame([sym("done")], "answer", "completed", step);
        const missing: string[] = [];
        const bounded = withinBudget([...explanatory, answer], maxSteps, missing);
        const cut = explanatory.length + 1 > maxSteps + 1;

        assert.deepEqual(bounded.at(-1), cut ? frame([sym("done")], "answer", "completed") : answer);
        assert.ok(bounded.length <= maxSteps + 1);
        assert.deepEqual(
          missing,
          cut ? [stepsCut(maxSteps)] : [],
        );
        assert.deepEqual(
          bounded.slice(0, -1),
          cut ? explanatory.slice(0, maxSteps) : explanatory,
        );
      },
    ),
    { numRuns: 200, seed: 0xb0d6e7 },
  );
});

test("an uneven repeated-variable instance is realigned to its stored equation", async () => {
  await withEngine((engine) => {
    const stored = engine.parse(
      "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))",
    );
    engine.run(text(stored));
    const split = engine.parse(
      "(= (fact $a) (if (> $a 0) (* $a (fact (- $b 1))) 1))",
    );
    assert.equal(termVars(split).length, 2, "the reproduction starts with split names");

    const repaired = aliasedEquation(engine, engine.self, split);
    assert.ok(repaired !== null, "the stored equation supplies the source aliasing");
    assert.equal(termVars(repaired).length, 1);
    assert.ok(alphaEqual(repaired, stored));
  });
});

test("a nonlinear pattern cannot bind one variable to two unequal values", async () => {
  await withEngine((engine) => {
    engine.run("(= (f (pair $x $x)) bad)");
    const pattern = engine.parse("(pair $x $x)");
    const subject = engine.parse("(pair 1 2)");

    assert.equal(structuralBindings(engine, engine.self, pattern, subject), null);
    assert.deepEqual(
      contractions(engine, engine.self, engine.parse("(f (pair 1 2))")),
      [],
      "the visual walk must not fabricate the engine-rejected answer bad",
    );
  });
});

test("a call that removes its own equations leaves the engine's tracer usable", async () => {
  await withEngine((engine) => {
    engine.run("!(import! &self (library lib_spaces))");
    engine.run("(= (double $x) (* 2 $x))");
    engine.drainOutput();
    engine.drainStderr();

    reductionTrace(engine, engine.parse("(remove-all-atoms &self)"));
    engine.drainOutput();
    engine.drainStderr();

    // The engine's own trace teardown unwraps every predicate it wrapped and
    // then retracts its session, and the unwrap FAILS for a predicate the
    // traced call abolished, so the session stays armed and every later trace
    // in the process refuses. What is pinned here is that a later call still
    // gets its trace, not the spelling of the refusal.
    const later = reductionTrace(engine, engine.parse("(double 21)"));
    assert.deepEqual(later.answers.map(text), ["42"]);
    assert.deepEqual(
      later.missing.filter((reason) => /No permission to trace/.test(reason)),
      [],
    );
    assert.ok(
      engine.trace("!(double 21)", { maxEvents: 100 }).length > 0,
      "the caller's own trace door still records events",
    );
  });
});

test("an inherited space keeps its own front store and gains none of its parent's", async () => {
  await withEngine((engine) => {
    engine.run("!(add-atom &reduction-parent (edge a b))");
    engine.run("!(new-space &reduction-child (inherits &reduction-parent))");
    engine.run("!(add-atom &reduction-child (edge b c))");
    engine.drainOutput();
    engine.drainStderr();
    const child = engine.space("&reduction-child");
    assert.equal(child.size, 1, "the child owns one atom and reads the other");

    const reduction = reductionTrace(
      engine,
      engine.parse("(match &reduction-child (edge $x $y) ($x $y))"),
    );
    assert.equal(reduction.answers.length, 2, "the match reads through the chain");
    assert.equal(child.size, 1, "restoring the child must not give it its parent's rows");

    // A walk that writes to the child is put back from what the child OWNS: a
    // write never reaches an ancestor, so deleting a row it only reads through
    // its parent would never succeed.
    const written = reductionTrace(engine, engine.parse("(add-atom &reduction-child (edge c d))"));
    assert.deepEqual(written.answers.map(text), ["True"]);
    assert.equal(child.size, 1, "putting the child back must not give it its parent's rows");
    assert.equal(engine.space("&reduction-parent").size, 1);
  });
});

test("the analysis inference budget is never charged to the restoration", async () => {
  await withEngine((engine) => {
    engine.run("(= (double $x) (* 2 $x))");
    for (let index = 0; index < 40; index += 1) {
      engine.run(`(fact ${String(index)})`);
    }
    engine.drainOutput();
    engine.drainStderr();

    // Clearing a space this size is engine work in its own right and costs
    // more than the budget below, so a budget that reached the restoration
    // would refuse it rather than the analysis.
    const gauge = engine.space("&reduction-clear-cost");
    gauge.add(...Array.from({ length: 40 }, (_, index) => engine.parse(`(fact ${String(index)})`)));
    const scope = engine.limits({ inferences: 1_000 });
    try {
      assert.throws(() => { gauge.clear(); });
    } finally {
      scope.release();
    }
    gauge.clear();
    gauge.release();

    // A call that writes, so its walks run under a photograph, and whose write
    // is out of the middle of the space: putting it back takes every row after
    // it out and in again, which costs more than the budget below. It asks no
    // equation of the matcher, whose own question would not fit the budget.
    const order = storedAtoms(engine, "&self").map(atomKey);
    const reduction = reductionTrace(engine, engine.parse("(remove-atom &self (fact 0))"), {
      maxInferences: 1_000,
    });
    assert.deepEqual(reduction.answers.map(text), ["True"]);
    // By key: an equation taken out and added back is numbered afresh.
    assert.deepEqual(storedAtoms(engine, "&self").map(atomKey), order);
  });
});

test("a program's own space is drawn as &self and a space whose name extends it keeps its name", async () => {
  await withEngine((engine) => {
    const program = engine.space("&reduction-program");
    engine.runStatus("(= (children-of $p) (match &self (parent $p $c) $c))\n(parent tom bob)", program);
    // The derivation names the equation it fired with `&self` resolved to the
    // space it ran in; the drawing spells it as the program wrote it.
    const children = reductionTrace(engine, engine.parse("(children-of tom)"), { space: program });
    const drawn = JSON.stringify(reductionRecord(children));
    assert.deepEqual(children.answers.map(text), ["bob"]);
    assert.ok(drawn.includes("(match &self (parent"), drawn);
    assert.ok(!drawn.includes("&reduction-program"), drawn);

    engine.space("&reduction-programx");
    const extended = reductionTrace(engine, engine.parse("(add-atom &reduction-programx (a b))"), {
      space: program,
    });
    const opening = extended.frames[0];
    assert.ok(opening !== undefined);
    assert.equal(opening.kind, "query");
    // The label names what the frontier holds. Renaming the program's space by
    // substring would turn `&reduction-programx` into `&selfx`, a space the
    // program never had.
    assert.equal(opening.label, `evaluate ${atomKey(opening.frontier[0] as Atom)}`);
    assert.ok(opening.label.includes("&reduction-programx"), opening.label);
    program.release();
  });
});

test("a photograph gives back an engine declaration and keeps a published fact", async () => {
  await withEngine((engine) => {
    // A DECLARATION. `(kind dispatch-policy symbol symbol term)` is in `&metta`,
    // so the engine validates this row and refuses a second one. A walk that
    // left its own copy behind broke the caller's own next run of the same
    // call; this call writes, so its walks run under a photograph.
    reductionTrace(
      engine,
      engine.parse("(add-atom &metta (dispatch-policy demo NoMatchEnum NoMatchFail))"),
    );
    engine.drainOutput();
    engine.drainStderr();
    engine.run("!(add-atom &metta (dispatch-policy demo NoMatchEnum NoMatchFail))");
    engine.drainOutput();
    engine.drainStderr();
    assert.ok(
      storedAtoms(engine, "&metta").map(text).includes("(dispatch-policy demo NoMatchEnum NoMatchFail)"),
    );

    // A published FACT. No kind row governs it and the engine publishes it once,
    // so taking it back would lose it for the rest of the process. A rule body
    // declines with `(Refuse Reason)`, the constructor TSMeTTa 0.0.1-alpha.2
    // spells with a capital; the lower-case form is an ordinary expression.
    defineRefusingSize(engine);
    restored(engine, engine.self, () =>
      engine.evalStatus(engine.parse("(size (box 5000) (unit cm))")),
    );
    assert.ok(
      publishedRefusal(engine),
      "the refusal the body published is still readable from &metta",
    );
  });
});

test("a call's analysis leaves the engine publishing what the call's own run publishes", async () => {
  await withEngine((engine) => {
    // The analysis runs this call's one-job channels in the speculative scope,
    // which discards the refusal the engine publishes and its memory of having
    // published it together, so nothing is lost for the program's own run.
    defineRefusingSize(engine);
    reductionTrace(engine, engine.parse("(size (box 5000) (unit cm))"));
    engine.drainOutput();
    engine.drainStderr();
    assert.ok(!publishedRefusal(engine), "the analysis left no refusal behind");
    engine.run("!(size (box 5000) (unit cm))");
    engine.drainOutput();
    engine.drainStderr();
    assert.ok(publishedRefusal(engine), "the call's own run published its refusal");
  });
});

/** A translator rule whose first equation refuses a box over 1000 cm. */
function defineRefusingSize(engine: MeTTa): void {
  engine.run("(: size (-> Atom Atom %Undefined%))");
  engine.run(
    '(= (size (box $n) (unit cm)) (if (> $n 1000) (Refuse "too big") (noeval (cm $n))))',
  );
  engine.run("(= (size (box $n) (unit cm)) (noeval (meters (/ $n 100))))");
  engine.run("!(add-translator-rule! size)");
  engine.drainOutput();
  engine.drainStderr();
}

/** Whether `&metta` holds the refusal the translator rule publishes. */
function publishedRefusal(engine: MeTTa): boolean {
  return storedAtoms(engine, "&metta")
    .map(text)
    .some((held) => held.startsWith("(translator-rule-refusal size"));
}
