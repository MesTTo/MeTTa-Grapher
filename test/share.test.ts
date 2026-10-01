/**
 * Purpose: hold `shareFrom` to leaving a value deep-equal to what it was while
 *   making each part it repeats from the value before that value's object, and
 *   a run's laid-out frames and its block plan's turns to sharing what each
 *   repeats from the one before.
 * [assumed 2026-10-06T14:23:09+11:00, not run on this commit: node --test
 *   build/test/share.test.js; the block plan's turns]
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import fc from "fast-check";
import { shareFrom } from "../src/share.js";
import { positionGraphSpaces } from "../src/graph-frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

/**
 * Plain data as frames are made of it: JSON values, objects of them, and
 * arrays of records keyed by a string, every object on Object.prototype as
 * the layout makes them and a structured clone delivers them.
 */
const { data: generated } = fc.letrec((tie) => ({
  data: fc.oneof({ depthSize: "small", withCrossShrink: true },
    fc.jsonValue({ maxDepth: 2 }),
    fc.dictionary(fc.constantFrom("x", "y", "at", "fill", "key2"), tie("data"), { maxKeys: 4 }),
    fc.uniqueArray(fc.record({ key: fc.constantFrom("a", "b", "c", "d", "e"), value: tie("data") }),
      { selector: (one) => one.key, maxLength: 5 }),
    fc.array(tie("data"), { maxLength: 4 })),
}));
const data = generated.map((value) => structuredClone(value));

type Path = readonly (string | number)[];

/** Every path to an object or array in a value, parents before children. */
function containers(value: unknown, at: Path = []): Path[] {
  if (value === null || typeof value !== "object") return [];
  const children = Array.isArray(value) ? value.map((one, index) => [index, one] as const) : Object.entries(value);
  return [at, ...children.flatMap(([step, one]) => containers(one, [...at, step]))];
}

const get = (value: unknown, at: Path): unknown => at.reduce<unknown>((one, step) => (one as Record<string | number, unknown>)[step], value);

/** The value with one part replaced, copied along the path to it. */
function replaced(value: unknown, at: Path, by: unknown): unknown {
  if (at.length === 0) return by;
  const copy = Array.isArray(value) ? [...value] : { ...(value as Record<string, unknown>) };
  (copy as Record<string | number, unknown>)[at[0]!] = replaced((value as Record<string | number, unknown>)[at[0]!], at.slice(1), by);
  return copy;
}

test("sharing leaves the value it is given deep-equal to what it was", () => {
  fc.assert(fc.property(data, data, (previous, current) => {
    const given = structuredClone(current), kept = structuredClone(previous);
    const shared = shareFrom(previous, given);
    assert.deepStrictEqual(given, current);
    assert.deepStrictEqual(shared, current);
    assert.deepStrictEqual(previous, kept, "the value before is never written into");
  }), { seed: 20261001, numRuns: 500 });
});

test("a copy of the value before is the value before, part for part", () => {
  fc.assert(fc.property(data, (previous) => {
    const copy = structuredClone(previous);
    assert.equal(shareFrom(previous, copy), previous);
    for (const at of containers(previous).filter((one) => one.length > 0)) assert.equal(get(copy, at), get(previous, at), `at ${JSON.stringify(at)}`);
  }), { seed: 20261002, numRuns: 500 });
});

test("one part changed leaves every part off its path the value before's", () => {
  fc.assert(fc.property(data.filter((one) => containers(one).length > 1), fc.nat(), fc.jsonValue({ maxDepth: 1 }), (previous, pick, by) => {
    const inner = containers(previous).filter((one) => one.length > 0);
    const at = inner[pick % inner.length]!;
    fc.pre(!isDeepStrictEqual(get(previous, at), by));
    const current = replaced(structuredClone(previous), at, by);
    const shared = shareFrom(previous, current);
    assert.notEqual(shared, previous);
    for (const other of containers(current).filter((one) => one.length > 0)) {
      const onPath = other.length <= at.length && other.every((step, depth) => at[depth] === step);
      const beside = !onPath && !at.every((step, depth) => other[depth] === step);
      if (beside) assert.equal(get(current, other), get(previous, other), `${JSON.stringify(other)} beside the change at ${JSON.stringify(at)}`);
      if (onPath) assert.notEqual(get(current, other), get(previous, other), `${JSON.stringify(other)} holds the change`);
    }
  }), { seed: 20261003, numRuns: 500 });
});

test("records keyed by a string pair by their key, wherever they stand", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.record({ key: fc.string(), value: fc.jsonValue({ maxDepth: 2 }) }), { selector: (one) => one.key, minLength: 1 })
    .map((records) => structuredClone(records)), fc.nat(), (previous, turn) => {
      const current = structuredClone(previous);
      const shift = turn % current.length;
      const rotated = [...current.slice(shift), ...current.slice(0, shift)];
      shareFrom(previous, rotated);
      for (const one of rotated) assert.equal(one, previous.find((other) => other.key === one.key));
    }), { seed: 20261004, numRuns: 300 });
});

test("an instance of a class is kept as it is, and a cycle ends", () => {
  class Box { constructor(readonly value: number) {} }
  const previous = { box: new Box(1), map: new Map([[1, 2]]) };
  const current = { box: new Box(1), map: new Map([[1, 2]]) };
  const shared = shareFrom(previous, current);
  assert.equal(shared, current);
  assert.notEqual(current.box, previous.box);
  const loop: Record<string, unknown> = { name: "loop" };
  loop.self = loop;
  const again: Record<string, unknown> = { name: "loop" };
  again.self = again;
  shareFrom(loop, again);
  assert.equal(again.self, again);
});

for (const id of ["factorial", "join", "collapse"]) test(`${id}: a run's frames share what they repeat, laid out and placed`, async () => {
  const source = CATALOG.find((one) => one.id === id)!.source;
  const semantic = await settledSource(source);
  const run = runOf(semantic, settings);
  const placed = positionGraphSpaces(run.frames, semantic, settings.substitutionMotion, new Map());
  for (const frames of [run.frames, placed]) {
    let shared = 0;
    frames.forEach((frame, index) => {
      if (index === 0) return;
      const before = new Map(frames[index - 1]!.nodes.map((node) => [node.key, node]));
      for (const node of frame.nodes) {
        const old = before.get(node.key);
        if (old === undefined || !isDeepStrictEqual(old, node)) continue;
        assert.equal(node, old, `${id} frame ${index}: ${node.key} repeats the frame before's node`);
        shared += 1;
      }
    });
    assert.ok(shared > 0, `${id}: some node repeats`);
  }
});

for (const id of ["factorial", "join", "collapse"]) test(`${id}: a block plan's turns share the primitives they repeat`, async () => {
  const run = runOf(await settledSource(CATALOG.find((one) => one.id === id)!.source), settings);
  const turns = blocksOf(run, settings).primitives;
  let shared = 0;
  turns.forEach((turn, index) => {
    if (index === 0) return;
    const before = new Map(turns[index - 1]!.map((primitive) => [primitive.key, primitive]));
    for (const primitive of turn) {
      const old = before.get(primitive.key);
      if (old === undefined || !isDeepStrictEqual(old, primitive)) continue;
      assert.equal(primitive, old, `${id} turn ${index}: ${primitive.key} repeats the turn before's primitive`);
      shared += 1;
    }
  });
  assert.ok(shared > 0, `${id}: some primitive repeats`);
});
