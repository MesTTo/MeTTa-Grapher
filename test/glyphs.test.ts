/**
 * Purpose: hold the notation a head is drawn in: no two names draw alike,
 *   every name the table maps is one TSMeTTa defines, `|->` is drawn λ in both
 *   lanes and measured by the λ it draws, a node and a block keep the atom's
 *   own text as their name and key, and the belt and a travelling value draw a
 *   name as the node holding it does.
 * Assumes: an engine boots, to say which heads it defines and to reduce the
 *   catalog's fold example, whose closure is written `(|-> ($x) ...)`.
 * Owns resources: one engine per test that reduces, disposed however it ends.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import fc from "fast-check";
import { Expression, Sym, sym, variable, type Atom, type MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { blockStage } from "../src/animation.js";
import { SITE_SETTINGS, type BlockBox } from "../src/blocks.js";
import { GLYPHS, displayGlyph, learnHeads, learnTokens, roleOf } from "../src/color.js";
import { open, text } from "../src/engine.js";
import { CHAR_W, MIN_W, PAD_X, displayText, drawnText, shorten, textUnits } from "../src/layout.js";
import { atomToGraph } from "../src/model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { substitutionRecords } from "../src/substitution.js";
import { trayView } from "../src/tray.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { stepDrawing } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, blocksOf, drawingOf, runOf } from "../src/workspace/run.js";

/** An engine with the palette taught from it, as the workspace teaches one before drawing. */
async function drawingEngine(): Promise<MeTTa> {
  const engine = await open();
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
  return engine;
}

describe("the notation a head is drawn in", () => {
  test("no two names are drawn alike, and every name mapped is one the engine defines", async () => {
    const engine = await open();
    try {
      const heads = engineHeads(engine);
      const glyphs = [...GLYPHS.values()];
      assert.equal(new Set(glyphs).size, glyphs.length, "two names map to one glyph");
      for (const glyph of glyphs) {
        assert.ok(!GLYPHS.has(glyph), `${glyph} is both a glyph and a name the table maps`);
        assert.ok(!heads.has(glyph), `${glyph} is the spelling of a head the engine defines`);
      }
      // `->` is the arrow of MeTTa's function types, which the engine reads in
      // every (: f (-> A B)) rather than defining as a head of its own.
      for (const name of GLYPHS.keys()) {
        if (name !== "->") assert.ok(heads.has(name), `${name} is drawn in a notation but the engine defines no ${name}`);
      }
      for (const [name, glyph] of [["|->", "λ"], ["implies", "⇒"], ["forall", "∀"], ["empty", "∅"], ["sqrt-math", "√"]]) {
        assert.equal(displayGlyph(name as string), glyph);
      }
      assert.equal(roleOf("|->"), "binder", "|-> binds its parameters as let binds its pattern");
    } finally {
      engine.dispose();
    }
  });

  test("|-> is drawn as λ in both lanes and measured by the text it draws", async () => {
    const engine = await drawingEngine();
    try {
      const example = CATALOG.find((one) => one.id === "fold");
      assert.ok(example, "the catalog has the fold example");
      const run = runOf(reduceWorkspace(engine, example.source, () => {}), DEFAULT_GRAPHER_SETTINGS);
      // The graph lane: every node holding |-> draws λ, and is as wide as λ is.
      const lambdas = run.frames.flatMap((frame) => frame.nodes.filter((node) => node.name === "|->"));
      assert.ok(lambdas.length > 0, "the fold example draws its lambda");
      for (const node of lambdas) {
        assert.equal(node.text, "λ");
        assert.equal(node.role, "binder");
        assert.equal(node.width, (node.scale ?? 1) * Math.max(MIN_W, textUnits("λ") * CHAR_W + PAD_X));
        assert.ok(!node.key.includes("λ"), "a node's key is not its drawing");
      }
      const graph = drawingOf(run, stepDrawing(run, 0), DEFAULT_GRAPHER_SETTINGS, "glyphs");
      assert.match(graph, />λ<\/text>/);
      assert.doesNotMatch(graph, />\|-&gt;<\/text>/);
      // The block lane: the same, a block as wide as λ's cells.
      const plan = blocksOf(run, DEFAULT_GRAPHER_SETTINGS);
      const glyphs = plan.primitives.flat().filter((primitive) => primitive.kind === "text" && primitive.text === "λ");
      assert.ok(glyphs.length > 0, "the block lane draws λ");
      for (const glyph of glyphs) {
        assert.equal(glyph.role, "binder");
        assert.ok(!glyph.key.includes("λ") && !glyph.identity.includes("λ"), "a block's key is not its drawing");
      }
      const leaves: BlockBox[] = [];
      const pending = blockStage(run.semantic).staged.frames.flatMap((frame) => frame.boxes);
      while (pending.length > 0) {
        const box = pending.pop() as BlockBox;
        if (box.kind === "atom" && box.text === "λ") leaves.push(box);
        pending.push(...box.children);
      }
      assert.ok(leaves.length > 0);
      for (const box of leaves) {
        const cells = textUnits("λ") + (box.container !== null ? 1 : 0);
        assert.ok(Math.abs(box.w - cells * SITE_SETTINGS.unitWidth * box.scale) < 1e-9, `λ's block is ${box.w} wide`);
      }
      assert.match(blockAt(run, stepDrawing(run, 0), DEFAULT_GRAPHER_SETTINGS), />λ<\/text>/);
    } finally {
      engine.dispose();
    }
  });

  test("a node and a whole atom keep the atom's own names, and draw each in its notation", () => {
    const names = [...GLYPHS.keys(), "fact", "$x", "42", "\"and\""];
    const glyphs = new Set(GLYPHS.values());
    const atomOf = (name: string): Atom =>
      name.startsWith("$") ? variable(name.slice(1)) : sym(name);
    const tree: fc.Arbitrary<Atom> = fc.letrec<{ atom: Atom }>((pick) => ({
      atom: fc.oneof(
        { depthSize: "small", withCrossShrink: true },
        fc.constantFrom(...names).map(atomOf),
        fc.array(pick("atom"), { minLength: 1, maxLength: 4 }).map((items) => new Expression(items)),
      ),
    })).atom;
    /** The atom with every symbol renamed to its glyph, spelled by the engine's own printer. */
    const glyphed = (atom: Atom): Atom =>
      atom instanceof Expression
        ? new Expression(atom.items.map((item) => glyphed(item)))
        : atom instanceof Sym
          ? sym(displayGlyph(text(atom)))
          : atom;
    fc.assert(
      fc.property(tree, (atom) => {
        const graph = atomToGraph([atom]);
        for (const node of graph.nodes.values()) {
          if (node.kind !== "symbol") continue;
          // The name is the atom's own spelling, which the drawing is made
          // from and never replaced by.
          assert.ok(names.includes(node.name), `a node is named ${node.name}`);
          assert.ok(!glyphs.has(node.name), `a node is named ${node.name}, a glyph its atom does not spell`);
          assert.equal(displayText(node), shorten(displayGlyph(node.name)));
        }
        // A whole atom drawn as text is the engine's spelling of the same atom
        // with each symbol in its notation, and a string or a variable as it is.
        assert.equal(drawnText(atom), shorten(text(glyphed(atom))));
      }),
      { numRuns: 300 },
    );
  });

  test("the belt draws an answer as its nodes draw it, in the answer's role", () => {
    const answer = (atom: Atom, key: string) => ({ key, atom, lane: 0, lanes: 1 });
    const lambda = new Expression([sym("|->"), new Expression([variable("x")]), new Expression([sym("*"), variable("x"), sym("2")])]);
    const tray = trayView([answer(lambda, "a"), answer(sym("and"), "b")]);
    assert.ok(tray !== null);
    const [first, second] = tray.items;
    assert.equal(first?.text, "(λ ($x) (× $x 2))");
    assert.equal(first?.role, "paren");
    assert.equal(second?.text, "∧");
    assert.equal(second?.role, "operator");
  });

  test("a travelling value is drawn as the node it leaves", () => {
    const [times] = substitutionRecords([{ name: "f", value: sym("*"), path: [1] }]);
    assert.equal(times?.value, "×");
    const lambda = new Expression([sym("|->"), new Expression([variable("x")]), variable("x")]);
    const [closure] = substitutionRecords([{ name: "g", value: lambda, path: [1] }]);
    assert.equal(closure?.value, "(λ ($x) $x)");
    assert.ok(closure?.shape?.nodes.some((node) => node.text === "λ"), "the value travels as the little graph it is, λ at its head");
  });
});
