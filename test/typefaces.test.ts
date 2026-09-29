/**
 * Purpose: hold the typefaces to what every drawing assumes of them: each
 *   bundled face is the cut the table names, advances the one cell, and has a
 *   glyph for every character a drawing writes from a table; every role is set
 *   in the face its three rules give it; every text a drawing sets names a
 *   bundled face; and the cell widths are the faces' advance at the sizes text
 *   is drawn at.
 * Assumes: fonts/ holds the faces, read here with opentype.js 2.0.0, and an
 *   engine boots, to draw the catalog's factorial in both lanes
 *   [tested 2026-09-29T17:34:02+10:00: test/typefaces.test.ts, all eleven tests].
 * Owns resources: one engine, disposed however the test ends
 *   [source 2026-09-29T18:25:43+10:00: test/typefaces.test.ts finally blocks].
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import fc from "fast-check";
import opentype, { type Font } from "opentype.js";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { SITE_SETTINGS, TEAL_SETTINGS } from "../src/blocks.js";
import {
  FACES,
  GLYPHS,
  PLAIN_FACE,
  ROLE_STYLES,
  faceOf,
  learnHeads,
  learnTokens,
  type NodeRole,
} from "../src/color.js";
import { open } from "../src/engine.js";
import { blockStage } from "../src/animation.js";
import { faceFile, standalone } from "../src/fonts-node.js";
import { graphPage, graphSvg } from "../src/graph.js";
import { CHAR_W, MAX_TEXT, NODE_FONT, displayText, shorten, textUnits } from "../src/layout.js";
import { atomToGraph, type GraphNode } from "../src/model.js";
import { DEFAULT_GRAPHER_SETTINGS } from "../src/settings.js";
import { ruleLabel } from "../src/rule-label.js";
import { ADVANCE, faceAttributes, faceDeclarations, facesIn, type Face } from "../src/typefaces.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { stepDrawing } from "../src/workspace/model.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blockAt, blocksOf, drawingOf, exportDrawing, runOf } from "../src/workspace/run.js";

/** A bundled face's file, parsed. */
function parsed(face: Face): Font {
  const bytes = readFileSync(faceFile(face));
  return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

const FONTS: ReadonlyMap<Face, Font> = new Map(FACES.map((face) => [face, parsed(face)]));

/**
 * Every character a drawing writes out of a table rather than out of a
 * program: each glyph `displayGlyph` draws a head as, a list's and a dot's
 * marks, the ellipsis a shortened label keeps its ends round, and the
 * printable ASCII every spelling and caption is made of.
 */
function tabled(): string[] {
  const node = (kind: GraphNode["kind"]): GraphNode => ({ kind, name: "" }) as unknown as GraphNode;
  const written = [
    ...GLYPHS.values(),
    ruleLabel(1023456789),
    displayText(node("list")),
    displayText(node("dot")),
    shorten("x".repeat(MAX_TEXT + 1)),
    String.fromCharCode(...Array.from({ length: 0x7f - 0x20 }, (_, at) => 0x20 + at)),
  ];
  return [...new Set(written.flatMap((text) => [...text]))];
}

describe("the bundled faces", () => {
  test("fonts/ holds exactly the faces the roles are set in, and their licence", () => {
    const shipped = readdirSync(new URL("../../fonts/", import.meta.url)).sort();
    assert.deepEqual(shipped, [...FACES.map((face) => face.file), "LICENSE"].sort());
    const licence = readFileSync(new URL("../../fonts/LICENSE", import.meta.url), "utf8");
    assert.match(licence, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(licence, /Reserved Font Name "Monaspace"/);
  });

  test("every bundled face is the family, weight and style its file is named for", () => {
    for (const [face, font] of FONTS) {
      assert.equal(font.names.windows.fontFamily["en"], face.family, face.file);
      assert.equal(font.tables.os2.usWeightClass, face.weight, face.file);
      // OS/2 fsSelection bit 0 is ITALIC [source: https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fsselection].
      assert.equal((font.tables.os2.fsSelection & 1) === 1, face.style === "italic", face.file);
    }
  });

  test("every glyph of every bundled face advances ADVANCE ems", () => {
    for (const [face, font] of FONTS) {
      const widths = new Set<number>();
      for (let at = 0; at < font.glyphs.length; at += 1) {
        widths.add((font.glyphs.get(at).advanceWidth ?? Number.NaN) / font.unitsPerEm);
      }
      assert.deepEqual([...widths], [ADVANCE], `${face.file} advances ${[...widths].join(", ")} ems`);
    }
  });

  test("every character a drawing writes from a table is in every bundled face", () => {
    const characters = tabled();
    for (const glyph of ["λ", "⇒", "∀", "∅", "√"]) assert.ok(characters.includes(glyph), glyph);
    for (const [face, font] of FONTS) {
      const missing = characters.filter((character) => font.tables.cmap.glyphIndexMap[character.codePointAt(0) as number] === undefined);
      assert.deepEqual(missing, [], `${face.file} has no glyph for ${missing.join(" ")}`);
    }
  });

  test("a label is as wide in every bundled face as its cells say", () => {
    const characters = tabled();
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...characters), { maxLength: MAX_TEXT }), fc.constantFrom(...FACES), (chosen, face) => {
        const label = chosen.join("");
        const drawn = (FONTS.get(face) as Font).getAdvanceWidth(label, NODE_FONT);
        assert.ok(Math.abs(drawn - textUnits(label) * CHAR_W) < 1e-9, `${JSON.stringify(label)} in ${face.file}: ${drawn}`);
      }),
      { numRuns: 500 },
    );
  });
});

describe("the cell", () => {
  test("a node's cell and a block's are the faces' advance at the size each is drawn", () => {
    assert.equal(CHAR_W, NODE_FONT * ADVANCE);
    for (const palette of [SITE_SETTINGS, TEAL_SETTINGS]) {
      assert.equal(palette.unitWidth, palette.fontSize * ADVANCE);
    }
  });
});

describe("the face a role is set in", () => {
  /** The palette's seven kinds of atom, the literals one kind. */
  const KINDS: readonly (readonly NodeRole[])[] = [
    ["variable"], ["number", "string", "boolean"], ["operator"], ["control"], ["binder"], ["function"], ["symbol"],
  ];
  /** The special forms: the heads the language reserves. */
  const RESERVED = new Set<NodeRole>(["control", "binder", "parallel", "join", "async"]);

  test("every role is set in the face its three rules give it", () => {
    for (const [role, style] of Object.entries(ROLE_STYLES) as [NodeRole, (typeof ROLE_STYLES)[NodeRole]][]) {
      assert.ok(FACES.includes(style.face), `${role}'s face is not bundled`);
      assert.equal(style.face.weight === 700, RESERVED.has(role), `${role} is bold exactly when it is a special form`);
      assert.equal(style.face.style === "italic", role === "variable", `${role} is italic exactly when it is a variable`);
      assert.equal(faceOf(role), style.face);
    }
    const faces = KINDS.map((kind) => {
      const within = new Set(kind.map((role) => ROLE_STYLES[role].face.file));
      assert.equal(within.size, 1, `${kind.join(", ")} share one face`);
      return [...within][0];
    });
    assert.equal(new Set(faces).size, KINDS.length, `the seven kinds have seven faces: ${faces.join(", ")}`);
    assert.equal(faceOf("list"), PLAIN_FACE);
    assert.equal(faceOf("dot"), PLAIN_FACE);
  });

  test("every text a drawing of either lane sets names a bundled face", async () => {
    const engine = await open();
    try {
      learnHeads(engineHeads(engine));
      learnTokens(readerTokens(engine));
      const example = CATALOG.find((one) => one.id === "factorial");
      assert.ok(example);
      const run = runOf(reduceWorkspace(engine, example.source, () => {}), DEFAULT_GRAPHER_SETTINGS);
      const attributes = FACES.map((face) => faceAttributes(face));
      const drawings: [string, string][] = [];
      for (let step = 0; step < run.semantic.length; step += 1) {
        const index = stepDrawing(run, step);
        drawings.push([`graph ${step}`, drawingOf(run, index, DEFAULT_GRAPHER_SETTINGS, "faces")]);
        drawings.push([`blocks ${step}`, blockAt(run, index, DEFAULT_GRAPHER_SETTINGS)]);
      }
      drawings.push(["side by side", exportDrawing(run, stepDrawing(run, 1), "side-by-side", DEFAULT_GRAPHER_SETTINGS)]);
      for (const [where, svg] of drawings) {
        const texts = svg.match(/<text [^>]*>/g) ?? [];
        assert.ok(texts.length > 0, where);
        for (const text of texts) {
          assert.ok(attributes.some((named) => text.includes(named)), `${where} sets text in no bundled face: ${text}`);
        }
      }
    } finally {
      engine.dispose();
    }
  });

  test("a name the run writes equations for is set in a function's face in both lanes", async () => {
    const engine = await open();
    try {
      learnHeads(engineHeads(engine));
      learnTokens(readerTokens(engine));
      const example = CATALOG.find((one) => one.id === "factorial");
      assert.ok(example);
      const run = runOf(reduceWorkspace(engine, example.source, () => {}), DEFAULT_GRAPHER_SETTINGS);
      const nodes = run.frames.flatMap((frame) => frame.nodes.filter((node) => node.name === "fact"));
      assert.ok(nodes.length > 0);
      for (const node of nodes) assert.equal(node.role, "function");
      const glyphs = blocksOf(run, DEFAULT_GRAPHER_SETTINGS).primitives.flat().filter((one) => one.kind === "text" && one.text === "fact");
      assert.ok(glyphs.length > 0);
      for (const glyph of glyphs) assert.equal(glyph.role, "function");
      assert.match(blockAt(run, 0, DEFAULT_GRAPHER_SETTINGS), new RegExp(`${faceAttributes(ROLE_STYLES.function.face)}>fact</text>`));
      // The staged boxes say so too, which is what a hosted player is handed.
      const boxes = blockStage(run.semantic).staged.frames.flatMap((frame) => frame.boxes);
      const named: string[] = [];
      const pending = [...boxes];
      while (pending.length > 0) {
        const box = pending.pop()!;
        if (box.text === "fact") named.push(box.role);
        pending.push(...box.children);
      }
      assert.ok(named.length > 0 && named.every((role) => role === "function"), named.join(", "));
    } finally {
      engine.dispose();
    }
  });

  test("a standalone drawing carries exactly the faces it names", () => {
    // Named on a text, as a drawing names one, or in a style sheet, as a page
    // sets its own text.
    const naming = fc.subarray([...FACES], { minLength: 0 }).chain((named) =>
      fc.tuple(fc.constant(named), fc.array(fc.boolean(), { minLength: named.length, maxLength: named.length })));
    fc.assert(
      fc.property(naming, ([named, onText]) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">` +
          named.map((face, at) => onText[at]
            ? `<text ${faceAttributes(face)}>a</text>`
            : `<style>.f${at} { ${faceDeclarations(face)} }</style><text class="f${at}">a</text>`).join("") + "</svg>";
        const carried = standalone(svg);
        assert.deepEqual(facesIn(svg, FACES), named);
        const rules = carried.match(/@font-face\{[^}]*\}/g) ?? [];
        assert.equal(rules.length, named.length);
        for (const face of named) {
          const rule = rules.find((one) => one.includes(`font-family:"${face.family}";font-weight:${face.weight};font-style:${face.style}`));
          assert.ok(rule, `no rule for ${face.file}`);
          const data = /base64,([A-Za-z0-9+/=]+)\)/.exec(rule)?.[1] ?? "";
          assert.ok(Buffer.from(data, "base64").equals(readFileSync(faceFile(face))), `${face.file} is not carried whole`);
        }
      }),
      { numRuns: 20 },
    );
  });

  test("every text the static drawing sets names a bundled face, and its page carries the face its title is in", async () => {
    const engine = await open();
    try {
      learnHeads(engineHeads(engine));
      learnTokens(readerTokens(engine));
      const atoms = [engine.parse("(+ 1 2)")];
      const one = [...atomToGraph(atoms).nodes.values()].find((node) => node.name === "1");
      assert.ok(one);
      const drawn = graphSvg(atoms, {
        directives: [engine.parse('(label + "sum")')],
        state: { selection: new Set(), primary: null, labels: new Map([[one.id, ["3", false] as const]]) },
      });
      const texts = drawn.match(/<text [^>]*>/g) ?? [];
      // The operator, the two numbers, the label a directive gives and the result.
      assert.equal(texts.length, 5, texts.join("\n"));
      const attributes = FACES.map((face) => faceAttributes(face));
      for (const text of texts) assert.ok(attributes.some((named) => text.includes(named)), `sets text in no bundled face: ${text}`);
      // No node of a sum is in the plain face, and the page's title still is.
      const bare = graphSvg(atoms);
      assert.ok(!bare.includes(faceAttributes(PLAIN_FACE)));
      const page = standalone(graphPage(atoms, "a sum"));
      assert.ok(page.includes(`@font-face{font-family:"${PLAIN_FACE.family}";font-weight:${PLAIN_FACE.weight};font-style:${PLAIN_FACE.style};`), "the page does not carry its title's face");
    } finally {
      engine.dispose();
    }
  });
});
