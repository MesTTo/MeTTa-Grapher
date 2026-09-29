/**
 * Purpose: verify recorded reductions, retained native effects and pure frame operations.
 * Guarantees: the complete program differential compares answers and every owned
 * space and state with an independent native run; drawings keep duplicate answers
 * [source 2026-09-29T08:04:09+10:00: test/reduction.test.ts program differential;
 * test/record-cases.ts:nativeContents].
 * Owns resources: each native engine is disposed on success and failure.
 * [source 2026-09-29T02:25:44+10:00: src/reduction.ts:reductionTrace;
 * test/record-cases.ts:nativeContents]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Expression, G, exprOf, mapTerm, metta, sym, type Atom, type MeTTa } from "tsmetta";
import fc from "fast-check";
import { readerTokens } from "../src/analysis.js";
import { open, storedAtoms, text } from "../src/engine.js";
import { programReduction } from "../src/program.js";
import { reductionRecord, type ReductionFrameRecord, type ReductionRecord } from "../src/reduce-json.js";
import { frame, stepsCut, type Reduction } from "../src/reduce-model.js";
import { withinBudget } from "../src/reduce-budget.js";
import { atomKey, replaceAt } from "../src/reduce-walk.js";
import { renamedWords, reductionTrace } from "../src/reduction.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { engineService } from "../src/workspace/service.js";
import { nativeContents } from "./record-cases.js";
import { readFixture } from "./fixture.js";
import { PROGRAMS } from "./programs.js";
import { FIXTURES, reductionAnswer } from "./reduction-record.js";

const EXPECTED = readFixture<Record<string, ReductionRecord>>("reduction-expected.json");

test("renaming printed handles agrees with structural renaming and preserves literal data", () => {
  const renames = new Map([["&child", "&self"], ["&state-#0", "&cell"], ["&state-#01", "&other"]]);
  const rename = renamedWords(renames);
  const names = fc.constantFrom(...renames.keys(), "&children", "&state-#012");
  fc.assert(fc.property(fc.array(fc.tuple(names, fc.string(), fc.boolean()), { maxLength: 30 }), rows => {
    const term = exprOf(rows.map(([name, value, nested]) => {
      const item = exprOf([sym(name), G(`${name} ${value} ${name}`)]);
      return nested ? exprOf([sym("held"), item]) : item;
    }));
    const expected = mapTerm(term, leaf => leaf.kind === "symbol" && renames.has(text(leaf))
      ? sym(renames.get(text(leaf))!) : leaf);
    assert.equal(rename(text(term)), text(expected));
  }), { seed: 2909178, numRuns: 500 });
  assert.equal(rename('; &child "unterminated\n(&child "&child" "open &child'),
    '; &child "unterminated\n(&self "&child" "open &child');
});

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
  assert.equal(record.boundaryOnly, record.missing.length > 0, `${where}: boundaryOnly`);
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

function customClasses(engine: MeTTa): string[] {
  return readerTokens(engine)
    .filter(([, , origin]) => origin === "custom")
    .map(([pattern, constructor]) => `${pattern} ${constructor.name}`);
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

test("a program's own space is drawn as &self and a space whose name extends it keeps its name", async () => {
  await withEngine((engine) => {
    const program = engine.space("&reduction-program");
    engine.runStatus("(= (children-of $p) (match &self (parent $p $c) $c))\n(parent tom bob)", program);
    // The native record names the equation it fired with `&self` resolved to the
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

function publishedRefusal(engine: MeTTa): boolean {
  return storedAtoms(engine, "&metta")
    .map(text)
    .some((held) => held.startsWith("(translator-rule-refusal size"));
}

test("the recorded program pipeline agrees with the native runtime over the program and catalog corpus", async t => {
  for (const [name, source] of [...Object.entries(PROGRAMS), ...CATALOG.map(one => [one.id, one.source] as const)]) {
    await t.test(name, async () => {
      const native = await metta({ actor: "program-differential" });
      const observed = await metta({ actor: "program-differential" });
      try {
        const answers = native.runStatus(source).flatMap(group => group.filter(row => row.status !== "empty").map(row => text(row.answer)));
        const run = programReduction(observed, observed.self, source);
        assert.deepEqual(run.refusals, [], name);
        assert.deepEqual(run.answers.map(text), answers, name);
        assert.deepEqual(nativeContents(observed), nativeContents(native), name);
        assert.deepEqual(run.frames.at(-1)?.collected.map(one => text(one.atom)), answers, name);
      } finally { observed.dispose(); native.dispose(); }
    });
  }
});

test("a recorded query retains each write in every space, cell and token table", async () => {
  await withEngine(engine => {
    engine.runStatus("!(import! &self (library lib_statistics))");
    const cell = engine.state(G(1));
    for (const call of [
      "(add-atom &self (learned 7))", "(bind! &recorded-bound (new-space))",
      "(add-atom &metta (recorded-row 1))", "(register-token! \"#[a-z]+\" tag)",
    ]) assert.deepEqual(reductionTrace(engine, engine.parse(call)).missing, []);
    const changed = reductionTrace(engine, exprOf([sym("change-state!"), cell.handle, G(2)]));
    assert.deepEqual(changed.missing, []);
    assert.ok(storedAtoms(engine, "&self").map(text).includes("(learned 7)"));
    assert.ok(storedAtoms(engine, "&metta").map(text).includes("(recorded-row 1)"));
    assert.deepEqual(customClasses(engine), ["#[a-z]+ tag"]);
    assert.deepEqual(reductionTrace(engine, exprOf([sym("get-state"), cell.handle])).answers.map(text), ["2"]);
    assert.deepEqual(reductionTrace(engine, engine.parse("(stats-mean (1 2))")).answers.map(text), ["3r2"]);
  });
});

test("a host operation executes exactly once regardless of its declared effect", async () => {
  await withEngine(engine => {
    const counts = [0, 0];
    engine.op(function hostdouble(n: number): number { counts[0]!++; return n * 2; });
    engine.op(function puredouble(n: number): number { counts[1]!++; return n * 2; }, { effect: "pureStructural" });
    for (const call of ["(hostdouble 21)", "(puredouble 21)"]) {
      const run = reductionTrace(engine, engine.parse(call));
      assert.deepEqual(run.answers.map(text), ["42"]);
      assert.deepEqual(run.missing, []);
    }
    assert.deepEqual(counts, [1, 1]);
  });
});

test("a service isolates reader classes while one program retains its own class edits in native order", async () => {
  const engine = await open();
  try {
    const service = engineService(engine);
    const alone = await service.reduce("!(+ 1 2)");
    await service.reduce('!(register-token! "[0-9]+" nat)');
    assert.deepEqual((await service.reduce("!(+ 1 2)")).layout.semantic, alone.layout.semantic);
    assert.deepEqual(customClasses(engine), []);
    engine.runStatus('!(register-token! "[0-9]+" nat)\n!(register-token! "#[a-z]+" tag)');
    assert.deepEqual(customClasses(engine), ["#[a-z]+ tag", "[0-9]+ nat"]);
    programReduction(engine, engine.self, '!(register-token! "[0-9]+" num)\n!(register-token! "@[a-z]+" at)\n!(unregister-token! "#[a-z]+")');
    assert.deepEqual(customClasses(engine), ["@[a-z]+ at", "[0-9]+ num"]);
  } finally { engine.dispose(); }
});

test("a nonlinear native pattern never fabricates a rejected answer", async () => {
  await withEngine(engine => {
    engine.runStatus("(= (f (pair $x $x)) bad)");
    const run = reductionTrace(engine, engine.parse("(f (pair 1 2))"));
    assert.deepEqual(run.missing, []);
    assert.ok(run.answers.every(answer => text(answer) !== "bad"));
    assert.ok(run.frames.every(frame => frame.frontier.every(atom => text(atom) !== "bad")));
  });
});

test("removing an equation changes the next recorded call and installing it again changes it back", async () => {
  await withEngine(engine => {
    engine.runStatus("(= (double $x) (* 2 $x))");
    assert.deepEqual(reductionTrace(engine, engine.parse("(double 21)")).answers.map(text), ["42"]);
    reductionTrace(engine, engine.parse("(remove-atom &self (= (double $x) (* 2 $x)))"));
    const absent = reductionTrace(engine, engine.parse("(double 21)"));
    assert.deepEqual(absent.answers.map(text), ["(double 21)"]);
    assert.deepEqual(absent.missing, []);
    engine.runStatus("(= (double $x) (* 2 $x))");
    assert.deepEqual(reductionTrace(engine, engine.parse("(double 21)")).answers.map(text), ["42"]);
  });
});

test("an inherited space reads its parent's rows and retains writes only in its own front store", async () => {
  await withEngine(engine => {
    engine.runStatus("!(add-atom &recorded-parent (edge a b))\n!(new-space &recorded-child (inherits &recorded-parent))\n!(add-atom &recorded-child (edge b c))");
    const child = engine.space("&recorded-child");
    assert.equal(child.size, 1);
    assert.equal(reductionTrace(engine, engine.parse("(match &recorded-child (edge $x $y) ($x $y))")).answers.length, 2);
    assert.equal(child.size, 1);
    assert.deepEqual(reductionTrace(engine, engine.parse("(add-atom &recorded-child (edge c d))")).answers.map(text), ["True"]);
    assert.equal(child.size, 2);
    assert.equal(engine.space("&recorded-parent").size, 1);
  });
});

test("the actual run retains engine declarations and translator refusal publications", async () => {
  await withEngine(engine => {
    const declared = reductionTrace(engine, engine.parse("(add-atom &metta (dispatch-policy demo NoMatchEnum NoMatchFail))"));
    assert.deepEqual(declared.missing, []);
    assert.ok(storedAtoms(engine, "&metta").map(text).includes("(dispatch-policy demo NoMatchEnum NoMatchFail)"));
    defineRefusingSize(engine);
    const published = reductionTrace(engine, engine.parse("(size (box 5000) (unit cm))"));
    assert.deepEqual(published.missing, []);
    assert.ok(publishedRefusal(engine));
  });
});
