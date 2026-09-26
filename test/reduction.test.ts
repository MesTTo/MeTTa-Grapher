/**
 * Purpose: pin the TypeScript reduction semantics to the frozen Python oracle
 *   and exercise the structural, resource-bound, and isolation contracts the
 *   frame stream relies on.
 * Assumes: `test/fixtures/reduction.json` and
 *   `reduction-expected.json` were produced together by the Python oracle, and
 *   `METTA_PATH` names the reference PeTTa checkout when it is set.
 * Guarantees: every oracle case runs in a fresh engine; canonical JSON includes
 *   every public field; deep replacement is stack-safe; isolation restores
 *   successful and failed callbacks; repeated source variables are realigned.
 * Fails when: the reference engine checkout is unavailable.
 * Owns resources: each engine is disposed in a `finally` path.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  Expression,
  G,
  alphaEqual,
  exprOf,
  sym,
  termVars,
  type Atom,
  type MeTTa,
} from "tsmetta";
import fc from "fast-check";
import { open, storedAtoms, text } from "../src/engine.js";
import {
  reductionRecord,
  type ReductionFixtures,
  type ReductionFrameRecord,
  type ReductionRecord,
} from "../src/reduce-json.js";
import { frame, type Reduction } from "../src/reduce-model.js";
import { withinBudget } from "../src/reduce-trace.js";
import {
  aliasedEquation,
  atomKey,
  contractions,
  replaceAt,
  structuralBindings,
} from "../src/reduce-walk.js";
import {
  emptied,
  isolated,
  reductionTrace,
} from "../src/reduction.js";

function readJson<T>(name: string): T {
  return JSON.parse(
    readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"),
  ) as T;
}

const FIXTURES = readJson<ReductionFixtures>("reduction.json");
const EXPECTED = readJson<Record<string, ReductionRecord>>(
  "reduction-expected.json",
);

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

test("every fixed reduction is identical to the frozen Python value", async () => {
  assert.deepEqual(
    Object.keys(EXPECTED).sort(),
    FIXTURES.cases.map((fixture) => fixture.name).sort(),
    "fixture and oracle case names",
  );
  for (const fixture of FIXTURES.cases) {
    const actual = await withEngine((engine) => {
      if (fixture.program.length > 0) engine.run(fixture.program);
      return reductionRecord(
        reductionTrace(
          engine,
          engine.parse(fixture.query),
          fixture.options,
        ),
      );
    });
    const expected = EXPECTED[fixture.name];
    assert.ok(expected !== undefined, `${fixture.name}: no Python answer`);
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

test("isolation restores every caller space on success and failure", async () => {
  await withEngine((engine) => {
    const base = engine.space("&reduction-test-base");
    const sibling = engine.space("&reduction-test-sibling");
    const kept = engine.parse("(kept 1)");
    const siblingAtom = engine.parse("(sibling 2)");
    base.add(kept);
    sibling.add(siblingAtom);
    const baseDigest = base.digest();
    const siblingDigest = sibling.digest();

    const returned = isolated(engine, base, (scratch) => {
      assert.deepEqual(storedAtoms(engine, scratch.name).map(text), ["(kept 1)"]);
      scratch.add(engine.parse("(scratch-only 3)"));
      base.add(engine.parse("(must-not-leak 4)"));
      sibling.delete(siblingAtom);
      engine.space("&reduction-created-success").add(engine.parse("(temporary 5)"));
      return 17;
    });
    assert.equal(returned, 17);
    assert.equal(base.digest(), baseDigest);
    assert.equal(sibling.digest(), siblingDigest);
    assert.ok(
      !engine.spaces().some((identity) =>
        engine.space(identity).name === "&reduction-created-success"),
    );

    assert.throws(
      () => isolated(engine, base, () => {
        base.add(engine.parse("(must-not-leak 6)"));
        sibling.delete(siblingAtom);
        engine.space("&reduction-created-failure").add(engine.parse("(temporary 7)"));
        throw new Error("planted callback failure");
      }),
      /planted callback failure/,
    );
    assert.equal(base.digest(), baseDigest);
    assert.equal(sibling.digest(), siblingDigest);
    assert.ok(
      !engine.spaces().some((identity) =>
        engine.space(identity).name === "&reduction-created-failure"),
    );

    emptied(engine, base);
    assert.deepEqual(storedAtoms(engine, base.name), []);
    emptied(engine, sibling);
    base.release();
    sibling.release();
  });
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
        const answer = frame([sym("done")], "answer", "completed");
        const missing: string[] = [];
        const bounded = withinBudget([...explanatory, answer], maxSteps, missing);
        const cut = explanatory.length + 1 > maxSteps + 1;

        assert.equal(bounded.at(-1), answer);
        assert.ok(bounded.length <= maxSteps + 1);
        assert.deepEqual(
          missing,
          cut ? [`steps: the visual reduction was cut at max_steps=${maxSteps}`] : [],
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

    // A write never reaches an ancestor, so draining what the space merely
    // READS could never finish.
    emptied(engine, child);
    assert.equal(child.size, 0);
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

    const reduction = reductionTrace(engine, engine.parse("(double 21)"), {
      maxInferences: 1_000,
    });
    assert.deepEqual(reduction.answers.map(text), ["42"]);
  });
});

test("a space whose name extends the scratch's keeps its name in every label", async () => {
  await withEngine((engine) => {
    engine.run("!(bind! &pettagrapher-scratch-1x (new-space))");
    engine.drainOutput();
    engine.drainStderr();

    const reduction = reductionTrace(
      engine,
      engine.parse("(add-atom &pettagrapher-scratch-1x (a b))"),
    );
    const opening = reduction.frames[0];
    assert.ok(opening !== undefined);
    assert.equal(opening.kind, "query");
    // The label names what the frontier holds. Renaming the scratch back to
    // the caller's space by substring turned `&pettagrapher-scratch-1x` into
    // `&selfx`, so the label named a space the program never had.
    assert.equal(opening.label, `evaluate ${atomKey(opening.frontier[0] as Atom)}`);
  });
});

test("a channel gives back an engine declaration and keeps a published fact", async () => {
  await withEngine((engine) => {
    // A DECLARATION. `(kind dispatch-policy symbol symbol term)` is in `&metta`,
    // so the engine validates this row and refuses a second one. A channel that
    // left its own copy behind broke the caller's own next run of the same call.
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
    engine.run("(: size (-> Atom Atom %Undefined%))");
    engine.run(
      '(= (size (box $n) (unit cm)) (if (> $n 1000) (Refuse "too big") (noeval (cm $n))))',
    );
    engine.run("(= (size (box $n) (unit cm)) (noeval (meters (/ $n 100))))");
    engine.run("!(add-translator-rule! size)");
    engine.drainOutput();
    engine.drainStderr();

    reductionTrace(engine, engine.parse("(size (box 5000) (unit cm))"));
    engine.drainOutput();
    engine.drainStderr();
    assert.ok(
      storedAtoms(engine, "&metta")
        .map(text)
        .some((held) => held.startsWith("(translator-rule-refusal size")),
      "the refusal the run published is still readable from &metta",
    );
  });
});
