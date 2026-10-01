/**
 * Purpose: hold the program walk to its recorded answers, and to the promises
 *   the walk makes about every frame it draws.
 * Assumes: `fixtures/program-expected.json` is what `program-record.ts` answered
 *   for the programs in `fixtures/program-cases.json` when `npm run record` last
 *   ran, one engine per program [tested 2026-09-27T11:19:08+10:00: every case
 *   here matched the file, which the run at 2026-09-27T11:11:47+10:00 left
 *   unchanged].
 * Guarantees: every case is recomputed here rather than read, so the assertions
 *   below are about this package's own answers; the two derivations of what
 *   reaches the tray are checked against each other; and what a frozen record
 *   cannot say -- that a call's effects are applied, that a definition is
 *   stored where it fires, that a form is read with the tokens bound before
 *   it and no later program's, and that a space the engine made is drawn by
 *   its token with each call on it in its box -- is said against a live engine
 *   [tested 2026-09-27T11:19:08+10:00: `before` fills the records from
 *   `programAnswers`; "the belt only grows, and the run's answers are what is
 *   on it"; "each call's effects are applied, so the next call can see them"
 *   and "a definition is stored where it fires, and a call is stored as data";
 *   tested 2026-09-28T20:08:40+10:00: the three token tests].
 * Owns resources: one engine per case in `before`, each disposed by
 *   `programAnswers`, and one for each test that opens its own, disposed in
 *   that test's `finally` [source 2026-09-27T11:25:47+10:00:
 *   test/program-record.ts `programAnswers`; each `await open()` here].
 */

import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import fc from "fast-check";
import { open, storedAtoms, text } from "../src/engine.js";
import { graphemes, textUnits } from "../src/layout.js";
import {
  COLLECTED_UNITS,
  FIELD_LIMIT,
  FIELD_SPACES,
  LIBRARY_SPACE,
  programReduction,
  storeForms,
} from "../src/program.js";
import type { ReductionFrameRecord } from "../src/reduce-json.js";
import type { ReductionFrame } from "../src/reduce-model.js";
import { isInfrastructure } from "../src/record-field.js";
import { cellsOf } from "../src/regions.js";
import { programForms } from "../src/serialize.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { engineService } from "../src/workspace/service.js";
import {
  CASES,
  PROGRAM_SPACE,
  programAnswers,
  type ProgramRecord,
  type ProgramRunRecord,
} from "./program-record.js";
import { readFixture } from "./fixture.js";

const EXPECTED = readFixture<Record<string, ProgramRecord>>("program-expected.json");

/** Every case as this package answers it, computed once for the whole file. */
const RECORDS: Record<string, ProgramRecord> = {};

before(async () => {
  Object.assign(RECORDS, await programAnswers());
});

function walked(name: string): ProgramRunRecord {
  const record = RECORDS[name];
  assert.ok(record !== undefined, `${name}: no record`);
  assert.ok(!("refused" in record), `${name}: the walk refused`);
  return record;
}

/** The field entries of one frame: a stored atom's slot names the atom. */
function fieldSlots(frame: ReductionFrameRecord): string[] {
  return (frame.slots ?? []).filter((slot) => slot.startsWith("s"));
}

describe("what the program walk answers", () => {
  test("the case table and the frozen answers name the same programs", () => {
    assert.deepEqual(Object.keys(EXPECTED).sort(), Object.keys(CASES).sort());
    assert.deepEqual(Object.keys(RECORDS).sort(), Object.keys(CASES).sort());
  });

  for (const name of Object.keys(CASES)) {
    test(name, () => {
      assert.deepEqual(RECORDS[name], EXPECTED[name]);
    });
  }
});

describe("what every frame of a walk promises", () => {
  test("each frame names one slot per head and focuses inside its own calls", () => {
    for (const [name, record] of Object.entries(RECORDS)) {
      if ("refused" in record) continue;
      record.frames.forEach((frame, index) => {
        const where = `${name}.frames[${index}]`;
        assert.ok(frame.slots !== null, `${where}: no slots`);
        assert.equal(frame.slots.length, frame.frontier.length, `${where}: slot count`);
        assert.ok(frame.focus !== null, `${where}: no focus`);
        const [offset, count] = frame.focus;
        assert.ok(
          offset >= 0 && offset + count <= frame.frontier.length,
          `${where}: focus reaches past the frontier`,
        );
        // A program frame is `[the calls before, this call, the equations
        // matching it, the calls after]`, so the equation instances sit INSIDE
        // the focus rather than joining the calls waiting their turn.
        assert.ok(
          count >= frame.matches.length,
          `${where}: an equation instance is outside the focus`,
        );
      });
    }
  });

  test("the belt only grows, and the run's answers are what is on it", () => {
    for (const [name, record] of Object.entries(RECORDS)) {
      if ("refused" in record) continue;
      let carried: ProgramRunRecord["frames"][number]["collected"] = [];
      record.frames.forEach((frame, index) => {
        const where = `${name}.frames[${index}]`;
        assert.ok(frame.collected.length >= carried.length, `${where}: the belt shrank`);
        assert.deepEqual(
          frame.collected.slice(0, carried.length),
          carried,
          `${where}: the belt was rewritten`,
        );
        carried = frame.collected;
      });
      // `answers` is accumulated by the walk and this is read off the last
      // frame's belt, so the two are independent derivations of one fact.
      assert.deepEqual(
        record.answers,
        carried.map((item) => item.atom),
        `${name}: the answers are not the belt`,
      );
    }
  });

  test("the case-table background excludes unreferenced engine stores", () => {
    for (const [name, record] of Object.entries(RECORDS)) {
      if ("refused" in record) continue;
      for (const frame of record.frames) {
        for (const [slot, space] of frame.spaces) {
          assert.notEqual(space, LIBRARY_SPACE, `${name}: ${slot} is in the library`);
          assert.ok(!isInfrastructure(space), `${name}: ${slot} is engine infrastructure`);
          assert.ok(
            !space.startsWith("&mettagrapher-"),
            `${name}: ${slot} is in ${space}, which is this port's own`,
          );
        }
      }
    }
  });

  test("the case-table background stays within four spaces and thirty-two atoms of each", () => {
    for (const [name, record] of Object.entries(RECORDS)) {
      if ("refused" in record) continue;
      record.frames.forEach((frame, index) => {
        const where = `${name}.frames[${index}]`;
        const holding = new Map(frame.spaces);
        const drawn = new Map<string, number>();
        for (const slot of fieldSlots(frame)) {
          const space = holding.get(slot);
          assert.ok(space !== undefined, `${where}: ${slot} is in no space`);
          drawn.set(space, (drawn.get(space) ?? 0) + 1);
        }
        assert.ok(drawn.size <= FIELD_SPACES, `${where}: ${drawn.size} spaces drawn`);
        for (const [space, count] of drawn) {
          assert.ok(count <= FIELD_LIMIT, `${where}: ${count} atoms of ${space}`);
        }
      });
    }
  });

  test("a bound that stopped a walk is what `complete` reports", () => {
    const cut = Object.entries(RECORDS).filter(
      ([, record]) => !("refused" in record) && !record.complete,
    );
    const whole = Object.entries(RECORDS).filter(
      ([, record]) => !("refused" in record) && record.complete,
    );
    assert.ok(cut.length > 0, "no case reports a call reduced to its boundary");
    assert.ok(whole.length > 0, "no case reports a whole walk");
  });

  test("an irreducible call contributes its native answer and the program carries on", () => {
    const record = walked("a call that refuses, and the program carries on");
    assert.deepEqual(record.refusals, []);
    assert.deepEqual(record.answers, ["(pick 5)", "42"]);
    assert.ok(record.frames.length > 0);
  });

  test("naming one head animates that call and draws the rest around it", () => {
    const every = walked("every call of three");
    const one = walked("one head of three");
    assert.ok(one.frames.length < every.frames.length);
    assert.deepEqual(one.answers, ["42"]);
    // The calls that are not being animated are still on screen: the first
    // frame holds every one of them.
    const opening = one.frames[0] as ReductionFrameRecord;
    assert.deepEqual(
      (opening.slots ?? []).filter((slot) => slot.startsWith("h")),
      ["h1", "h2", "h3"],
    );
  });
});

describe("what a frozen record cannot say", () => {
  test("a program's own space is always drawn, and a tie among the rest goes to the name read first", async () => {
    // Five spaces of thirty atoms each outweigh the program's own, which holds
    // two facts; ranked by size alone its own space was dropped.
    const engine = await open();
    try {
      const atoms = Array.from({ length: 30 }, (_, index) => `(x ${index})`).join(" ");
      const spaces = ["e", "d", "c", "b", "a"]
        .map((name) => `!(bind! &${name} (new-space))\n!(add-atom &${name} (superpose (${atoms})))`)
        .join("\n");
      const run = programReduction(engine, engine.space(PROGRAM_SPACE), `(fact 1)\n(fact 2)\n${spaces}\n!(+ 1 2)`);
      const last = run.frames.at(-1) as unknown as ReductionFrameRecord;
      const holding = new Map(last.spaces);
      const drawn = new Set(fieldSlots(last).map((slot) => holding.get(slot)));
      assert.deepEqual([...drawn].sort(), ["&a", "&b", "&c", "&self"]);
    } finally {
      engine.dispose();
    }
  });

  test("the status line spells a call's answers in at most its width of cells, never cutting a character", async () => {
    // Forty wide characters are eighty cells, and forty families forty ZWJ
    // sequences of five code points each; counted by code point either would
    // be cut where the line is not full, or through a character.
    const engine = await open();
    try {
      for (const answer of ["漢".repeat(40), "👨‍👩‍👧".repeat(40), "\u{1d518}".repeat(70)]) {
        const run = programReduction(engine, engine.space(PROGRAM_SPACE), `!(superpose ("${answer}" "${answer}"))`);
        const labels = run.frames.map((frame) => frame.label).filter((label) => label.startsWith("2 answers"));
        assert.ok(labels.length > 0, "no frame names the answers");
        const spelled = graphemes(`"${answer}", "${answer}"`);
        for (const label of labels) {
          const listed = label.slice(label.indexOf(": ") + 2);
          assert.ok(textUnits(listed) <= COLLECTED_UNITS, `${textUnits(listed)} cells: ${listed}`);
          assert.ok(listed.endsWith("…"), listed);
          const kept = graphemes(listed.slice(0, -1));
          assert.deepEqual(kept, spelled.slice(0, kept.length), "a character was cut");
          assert.ok(textUnits(listed.slice(0, -1)) + textUnits(spelled[kept.length] as string) > COLLECTED_UNITS - 1, "the line stopped short of its width");
        }
      }
    } finally {
      engine.dispose();
    }
  });

  test("each call's effects are applied, so the next call can see them", async () => {
    const engine = await open();
    try {
      const space = engine.space(PROGRAM_SPACE);
      const run = programReduction(
        engine,
        space,
        "(base 1)\n!(add-atom &self (learned 7))\n!(match &self (learned $v) $v)",
      );
      assert.deepEqual(run.answers.map(text), ["True", "7"]);
      // The write survives drawing and is present in the program's own space.
      assert.ok(
        storedAtoms(engine, PROGRAM_SPACE).map(text).includes("(learned 7)"),
        "the first call's write did not reach the program's own space",
      );
    } finally {
      engine.dispose();
    }
  });

  test("a definition is stored where it fires, and a call is stored as data", async () => {
    const engine = await open();
    try {
      const space = engine.space("&pg-store");
      const source = "(parent tom bob)\n(= (children-of $p) (match &self (parent $p $c) $c))\n!(later)";
      storeForms(engine, space, programForms(engine, source));
      assert.deepEqual(
        engine
          .evalStatus(engine.parse("(children-of tom)"), space)
          .map((row) => `${row.status}:${text(row.answer)}`),
        ["value:bob"],
        "an equation added rather than run compiles its `&self` somewhere else",
      );
      // The `!` form is DATA here: storing a program's own forms must not
      // perform the calls the walk has not reached yet.
      assert.ok(storedAtoms(engine, "&pg-store").map(text).includes("(later)"));
    } finally {
      engine.dispose();
    }
  });

  test("no specializer residue is drawn in a space, its type declaration no more than its equation, though the engine reads that declaration", async () => {
    const engine = await open();
    try {
      const run = programReduction(engine, engine.space(PROGRAM_SPACE),
        "(: double (-> Number Number))\n(= (double $x) (* $x 2))\n(: apply (-> (-> $a $b) $a $b))\n(= (apply $f $x) ($f $x))\n!(apply double 21)");
      assert.deepEqual(run.answers.map(text), ["42"]);
      // The engine specialized apply for double and stored the residue and its
      // type declaration in the program's space, which its type lookups read.
      assert.ok(storedAtoms(engine, PROGRAM_SPACE).map(text).some((atom) => atom.includes("_Spec_")),
        "nothing was specialized, so the drawing has no residue to leave out");
      for (const [index, frame] of run.frames.entries()) {
        const stored = (frame.slots ?? []).flatMap((slot, at) => (slot.startsWith("s") ? [text(frame.frontier[at]!)] : []));
        assert.equal(stored.filter((atom) => atom.startsWith("(: apply ")).length, 1, `frame ${index}: ${stored.join(" | ")}`);
        assert.equal(stored.filter((atom) => atom.startsWith("(= (apply ")).length, 1, `frame ${index}: ${stored.join(" | ")}`);
      }
    } finally {
      engine.dispose();
    }
  });

  test("a program with no call, and a head that names none, are refused", async () => {
    const engine = await open();
    try {
      const space = engine.space("&pg-refusals");
      assert.throws(
        () => programReduction(engine, space, "(= (f $x) $x)"),
        {
          name: "RangeError",
          message: "source has no query; add a non-definition atom",
        },
      );
      assert.throws(
        () => programReduction(engine, space, "!(+ 1 2)", { head: 4 }),
        { name: "RangeError", message: "source has 1 queries, so head 4 is out of range" },
      );
    } finally {
      engine.dispose();
    }
  });

  test("a form is read with the tokens the forms before it bound, as MeTTa reads a program", async () => {
    // `bind!` registers a token the reader replaces in the rest of the
    // program [source: tsmetta@0.0.1-alpha.2 _runtime/engine/metta/control.pl
    // 'bind!']. Read once before anything ran, `&t` stayed a symbol and
    // `(+ &t 1)` answered an Error.
    const engine = await open();
    try {
      const service = engineService(engine);
      await fc.assert(fc.asyncProperty(fc.integer({ min: -50, max: 50 }), fc.integer({ min: 0, max: 9 }), async (bound, added) => {
        const frames = (await service.reduce(`!(bind! &t ${bound})\n!(+ &t ${added})\n`)).layout.semantic;
        assert.deepEqual(frames.at(-1)!.collected.map((one) => text(one.atom)), ["True", String(bound + added)]);
      }), { numRuns: 10, seed: 2809 });
    } finally {
      engine.dispose();
    }
  });

  test("a token one program binds is read in no program after it", async () => {
    const engine = await open();
    try {
      const service = engineService(engine);
      await service.reduce("!(bind! &six 6)\n!(+ &six 1)\n");
      // A write first, so the form after it is read again.
      const next = (await service.reduce("!(bind! &other 1)\n!(+ &six 1)\n")).layout.semantic;
      assert.match(text(next.at(-1)!.collected.at(-1)!.atom), /^\(Error \(\+ &six 1\)/);
    } finally {
      engine.dispose();
    }
  });

  test("a space the engine made is drawn by the token bound to it, animated or not, and a call on it stands in its box throughout", async () => {
    const engine = await open();
    try {
      const source = CATALOG.find((one) => one.id === "two-spaces")!.source;
      const engineNamed = (frame: ReductionFrame): boolean =>
        frame.frontier.some((atom) => text(atom).includes("&metta-space")) ||
        frame.spaces.some(([, name]) => name.includes("&metta-space"));
      const whole = (await engineService(engine).reduce(source)).layout.semantic;
      const bound = whole.findIndex((frame) => frame.aliases.some(([token]) => token === "&store"));
      assert.ok(bound > 0, "no step binds &store");
      // The terms name it by the token from the step that binds it on, and its
      // box and the stores of its atoms on every frame.
      assert.deepEqual(whole.slice(bound).filter(engineNamed).map((frame) => frame.label), []);
      assert.deepEqual(whole.filter((frame) => frame.spaces.some(([, name]) => name.includes("&metta-space"))).map((frame) => frame.label), []);
      // `(add-atom &store (item away))` waits in the box of the space it will
      // address, and never moves from it.
      const waiting = whole.filter((frame) => cellsOf(frame).includes("h2")).map((frame) => new Map(frame.spaces).get("h2"));
      assert.ok(waiting.length > 1 && waiting.every((name) => name === "&store"), waiting.join(" "));
      // Animating a call after the bind! alone, the bind! runs unanimated and
      // the space is named from the first frame.
      const alone = programReduction(engine, engine.space("&pg-tokens"), source, { head: 2 });
      assert.deepEqual(alone.frames.filter(engineNamed).map((frame) => frame.label), []);
      assert.ok(alone.frames[0]!.spaces.some(([, name]) => name === "&store"));
    } finally {
      engine.dispose();
    }
  });
});
