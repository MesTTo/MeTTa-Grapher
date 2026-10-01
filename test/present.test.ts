/**
 * Purpose: hold a deck to what `mettagrapher present` promises: a press walks
 *   every settled state of every slide in order and back, a deck carried in
 *   its page draws what the package draws, and the page is one document that
 *   nothing a program or a title says can break out of.
 * Assumes: `npm run build` has written build/browser/mettagrapher.min.js,
 *   which `deckPage` inlines; the recorded programs are test/fixtures/programs.
 * Owns resources: one engine per program a deck is made from, through `deckOf`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { readDeck, pressed, lanesOf, type Place } from "../src/present.js";
import { deckOf, deckPage } from "../src/present-deck.js";
import { serialize } from "../src/markup.js";
import { OUTPUT_VIEWS } from "../src/settings.js";
import { pack } from "../src/workspace/codec.js";
import { stepDrawing } from "../src/workspace/model.js";
import { blockMarkupAt, drawingMarkupOf, restoreRun, runOf } from "../src/workspace/run.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { PROGRAMS, settledSource } from "./programs.js";

const FACTORIAL = CATALOG.find((one) => one.id === "factorial")!.source;

test("a press walks every settled state of every slide in order, and back retraces the walk", () => {
  // Each slide as the drawing indices its settled states stand at, the first
  // at 0 as a run's opening does; a step moves to the next of them, as
  // `beginStep` settles a step on the next settled drawing.
  const slides = fc.array(fc.uniqueArray(fc.integer({ min: 1, max: 400 }), { maxLength: 12 })
    .map((later) => [0, ...later.sort((a, b) => a - b)]), { minLength: 1, maxLength: 6 });
  fc.assert(fc.property(slides, (settled) => {
    const lasts = settled.map((one) => one.at(-1)!);
    const walk = (from: Place, by: -1 | 1): Place[] => {
      const visited = [from];
      for (let place = from; ;) {
        const decided = pressed(lasts, place, by);
        if (decided.kind === "none") return visited;
        const states = settled[place.slide]!;
        place = decided.kind === "slide" ? decided.place : { slide: place.slide, cursor: states[states.indexOf(place.cursor) + by]! };
        visited.push(place);
      }
    };
    const everyState = settled.flatMap((states, slide) => states.map((cursor) => ({ slide, cursor })));
    const forwards = walk({ slide: 0, cursor: 0 }, 1);
    assert.deepEqual(forwards, everyState);
    assert.deepEqual(walk(forwards.at(-1)!, -1), [...everyState].reverse());
  }), { seed: 300930, numRuns: 400 });
});

test("the lanes a view draws are the views' own lanes, both of them side by side", () => {
  assert.deepEqual(OUTPUT_VIEWS.map((view) => lanesOf(view)), OUTPUT_VIEWS.map((view) => view === "side-by-side" ? ["graph", "blocks"] : [view]));
});

test("a deck carried in its page as a packet draws what the package draws, in both lanes", async () => {
  const programs = [
    { name: "factorial", source: FACTORIAL },
    { name: "a-superpose-that-fans-and-collects", source: PROGRAMS["a-superpose-that-fans-and-collects"]! },
  ];
  const deck = await deckOf(programs);
  const carried = readDeck(JSON.parse(JSON.stringify(pack(deck))));
  assert.deepEqual(carried.slides.map((slide) => slide.name), programs.map((one) => one.name));
  for (const [index, { source }] of programs.entries()) {
    const settings = carried.slides[index]!.settings;
    const shown = restoreRun(carried.slides[index]!.layout);
    const made = runOf(await settledSource(source), settings, settings.width);
    assert.equal(shown.count, made.count);
    // Every settled state, and the middle of every step: what a press shows and passes through.
    const settled = Array.from({ length: made.semantic.length }, (_, step) => stepDrawing(made, step));
    const drawings = [...new Set(settled.flatMap((at, step) => (step === 0 ? [at] : [Math.floor((settled[step - 1]! + at) / 2), at])))];
    for (const drawing of drawings) {
      assert.equal(serialize(drawingMarkupOf(shown, drawing, settings, "p-", settings.activationGlow, "none", new Map(), "run")),
        serialize(drawingMarkupOf(made, drawing, settings, "p-", settings.activationGlow, "none", new Map(), "run")), `${programs[index]!.name} graph drawing ${drawing}`);
      assert.equal(serialize(blockMarkupAt(shown, drawing, settings, "none", undefined, "run", "p-")),
        serialize(blockMarkupAt(made, drawing, settings, "none", undefined, "run", "p-")), `${programs[index]!.name} block drawing ${drawing}`);
    }
  }
});

test("the page is one document holding everything it runs, whatever a program or its title says", async () => {
  // A program's own strings are carried in the packet: this one writes the
  // sequences that would end a script element or open a comment in one.
  const hostile = '!(let $x "</script><!-- & é" $x)\n';
  const deck = await deckOf([{ name: "</script><b>", source: hostile }], { title: "</title><script>alert(1)</script>" });
  const page = await deckPage(deck);
  assert.equal(page.match(/<script\b/g)?.length, 3, "the bundle, the packet and the call");
  assert.equal(page.match(/<\/script>/g)?.length, 3);
  // The markup around the scripts loads nothing: the bundle's own code may
  // write an href into a drawing, which is not the page asking for anything.
  assert.doesNotMatch(page.replace(/<script\b[^>]*>[^]*?<\/script>/g, ""), /\s(?:src|href)=/, "nothing is loaded from outside the page");
  assert.match(page, /<title>&lt;\/title&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/);
  assert.match(page, /@font-face\{[^}]*src:url\(data:font\/otf;base64,/);
  const packet = /<script id="deck-packet" type="application\/json">([^<]*)<\/script>/.exec(page)?.[1];
  assert.ok(packet !== undefined, "the packet is one text run with no markup in it");
  const carried = readDeck(JSON.parse(packet));
  assert.equal(carried.title, "</title><script>alert(1)</script>");
  assert.equal(carried.slides[0]!.name, "</script><b>");
});

test("a deck refuses what it cannot present, by name", async () => {
  await assert.rejects(deckOf([]), /a deck needs at least one program/);
  await assert.rejects(deckOf([{ name: "one", source: FACTORIAL }], { view: "sideways" as never }), /view must be one of/);
  assert.throws(() => readDeck(pack({ title: "empty", view: "graph", heads: [], tokens: [], slides: [] })), /at least one slide/);
});
