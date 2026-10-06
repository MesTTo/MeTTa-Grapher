/**
 * Purpose: hold examples/tour.metta to showing every kind of step and mark in
 *   test/tour-kinds.ts's universe in both lanes, to answering what MeTTa
 *   answers for it natively, and to opening the Examples workspace.
 * Assumes: the universe's tables name every member of the definitions they are
 *   typed over; this file checks them against the runtime values of the same
 *   definitions, the fields `frame()` fills and the keys of `BAG_COLORS` and
 *   `REGION_STYLES`.
 * Owns resources: the native-answer test disposes its engine however it ends;
 *   `tourOf` reduces in an engine `settledSource` disposes.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { BAG_COLORS } from "../src/bag-drawing.js";
import { atomKey } from "../src/canonical.js";
import { REGION_STYLES } from "../src/color.js";
import { open } from "../src/engine.js";
import { frame } from "../src/reduce-model.js";
import { parseProgramTops, programAnswerGroups } from "../src/serialize.js";
import { README_GIFS } from "../src/workspace/catalog.js";
import { OPENING } from "../src/workspace/examples.js";
import { BAG_KINDS, FIELDS, REGIONS, TOUR, tourOf, universe, unshown, type Tour } from "./tour-kinds.js";

let reduced: Promise<Tour> | undefined;
const tour = (): Promise<Tour> => reduced ??= tourOf(TOUR.source);

test("the universe is the source's own: every field a frame is built with, every bag mark and every region style has a row", () => {
  assert.deepEqual(Object.keys(FIELDS).sort(), Object.keys(frame([], "query", "")).sort());
  assert.deepEqual(Object.keys(BAG_KINDS).sort(), Object.keys(BAG_COLORS).sort());
  assert.deepEqual(Object.keys(REGIONS).sort(), Object.keys(REGION_STYLES).sort());
  for (const [name, row] of universe()) {
    const reason = "aside" in row ? row.aside : "absent" in row ? row.absent : row.shows;
    assert.ok(reason.trim().length > 0, name);
  }
});

test("the tour shows every kind of step and mark in both lanes", async () => {
  assert.deepEqual(unshown(await tour()), []);
});

test("the tour answers what MeTTa answers for it natively, less its configuration write's own answer", async () => {
  const { frames } = await tour();
  const native = await open();
  try {
    const answers = programAnswerGroups(parseProgramTops(native, TOUR.source), native.load(TOUR.source));
    assert.deepEqual(frames.at(-1)!.collected.map(({ atom }) => atomKey(atom)), answers.flatMap((group) => group.answers.map(atomKey)));
  } finally { native.dispose(); }
});

test("the tour is the first program the Examples workspace opens, and the README shows its kinds through shorter programs", () => {
  assert.deepEqual(OPENING[0], [TOUR.title, TOUR.source]);
  assert.ok(!README_GIFS.some(({ id }) => id === TOUR.id), "the README shows the tour's kinds through shorter programs");
});
