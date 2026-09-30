/**
 * Purpose: hold both lanes to the run's simultaneous verdicts, opaque forks,
 *   concurrent landings and joins, while ordered forms keep their own order.
 * Owns resources: `settledSource` disposes the engine after each reduction
 *   [source 2026-09-29T08:04:09+10:00: test/programs.ts:settledSource].
 * Assumes: the semantic run is authoritative; the independent checks below
 *   compare sampled geometry, clocks and SVG marks against its events
 *   [source 2026-09-29T08:04:09+10:00: test/bag-drawing.test.ts].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Resvg } from "@resvg/resvg-js";
import { blockDrawingAt } from "../src/animation.js";
import { bagMotion, bagDefs, bagLayers, BAG_COLORS, type BagFrame, type BagDrawing } from "../src/bag-drawing.js";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { interpolate, graphFrameSvg } from "../src/frames.js";
import { text } from "../src/engine.js";
import { stepCarries } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { interpolateSubstitutions, scheduleLength, type RouteRecord } from "../src/substitution.js";
import { blocksOf, runOf, exportDrawing } from "../src/workspace/run.js";
import { stepDrawing } from "../src/workspace/model.js";
import { nudged } from "../src/workspace/nudge.js";
import { settledSource } from "./programs.js";
import { BAG_PROGRAMS } from "./bag-programs.js";
import { svgInk } from "./svg-ink.js";

test("every projected bag mark inherits the opacity of its source ink", () => {
  fc.assert(fc.property(fc.constantFrom("born", "taken", "near", "refused", "query"),
    fc.double({ min: .001, max: 1, noNaN: true }), fc.double({ min: .001, max: 1, noNaN: true }),
    (kind, strength, opacity) => {
      const bag: BagDrawing = { cell: "source", kind, strength, lift: .3 * strength, shake: 0,
        witnesses: [[0], [1]], unit: 28, ...(kind === "query" ? { at: [0], query: 1 } : {}),
        shapes: [0, 1].map(index => ({ key: `source${index}`, path: "M0 0H30V20H0Z", x: 20 + index * 40,
          y: 30, bounds: [20 + index * 40, 30, 50 + index * 40, 50], at: [index], surface: true, opacity })) };
      const layers = bagLayers([bag]);
      const painted = svgInk(`<svg><defs>${bagDefs()}</defs>${layers.under}${layers.over}</svg>`);
      assert.ok(painted.length > 0);
      for (const ink of painted) assert.ok(ink.opacity <= strength * opacity + .002,
        `${kind} ${ink.key} brightens fading source ${opacity} to ${ink.opacity}`);
    }), { seed: 2959, numRuns: 200 });
});

test("a verdict has one clock however many candidates, and a birth keeps that clock when seeking backwards", () => {
  fc.assert(fc.property(fc.array(fc.constantFrom("taken", "near", "refused"), { minLength: 1, maxLength: 100 }),
    fc.double({ min: 0.001, max: 0.999, noNaN: true }), (kinds, amount) => {
      const verdict: BagFrame = { verdicts: kinds.map((kind, i) => ({ kind, cell: `s${i}`, witnesses: [[1], [2]] })), born: [] };
      const birth: BagFrame = { verdicts: [], born: kinds.map((_kind, i) => ({ cell: `h${i}`, from: "parent", at: [] })) };
      const judged = bagMotion(undefined, verdict, amount);
      assert.equal(judged.length, kinds.length);
      assert.ok(judged.every(one => one.strength === amount));
      assert.ok(judged.filter(one => one.kind === "taken").every(one => one.shake === 0));
      assert.equal(new Set(judged.filter(one => one.kind !== "taken").map(one => one.shake)).size, kinds.every(kind => kind === "taken") ? 0 : 1);
      const born = bagMotion(undefined, birth, amount);
      assert.ok(born.every(one => one.strength === amount && one.lift > 0 && one.shake === 0));
      assert.equal(new Set(born.map(one => one.lift)).size, 1);
      bagMotion(birth, undefined, 1 - amount);
      assert.deepEqual(bagMotion(undefined, birth, amount), born);
      assert.deepEqual(bagMotion(undefined, birth, 0), []);
      assert.deepEqual(bagMotion(birth, undefined, 1), []);
      assert.ok(bagMotion(birth, birth, amount).every(one => one.strength === 1), "a consecutive birth never loses its hatch at the boundary");
    }), { seed: 2831, numRuns: 200 });
});

test("concurrent patterns retain opposite verdicts about one stored atom and number every judgment", async () => {
  const semantic = await settledSource(BAG_PROGRAMS["parallel-match"]), run = runOf(semantic, settings), plan = blocksOf(run, settings);
  const step = semantic.findIndex(frame => frame.verdicts.length > 0);
  const graph = interpolate(run.prepared[step - 1]!, run.prepared[step]!, .6);
  const verdicts = graph.bag!.filter(one => one.kind === "taken" || one.kind === "refused");
  assert.equal(verdicts.length, 4);
  for (const cell of new Set(verdicts.map(one => one.cell))) {
    const same = verdicts.filter(one => one.cell === cell);
    assert.deepEqual(same.map(one => one.kind).sort(), ["refused", "taken"]);
    assert.deepEqual(same.map(one => one.query).sort(), [1, 2]);
    assert.equal(new Set(same.map(one => one.shake)).size, 1);
    assert.notEqual(same[0]!.shake, 0);
  }
  for (const svg of [graphFrameSvg(graph, run.width, run.height), blockDrawingAt(plan, { index: step, amount: .6, duration: 0 })]) {
    assert.equal([...svg.matchAll(/class="mg-bag-query"/g)].length, 2);
    assert.equal([...svg.matchAll(/class="mg-bag-(?:taken|refused)"/g)].length, 4);
    assert.equal([...svg.matchAll(/class="mg-verdict-mark"/g)].length, 6);
    assert.ok(svg.includes('class="mg-verdict-segment"'), "the shared outline carries a segment for each judgment");
  }
});

test("opposite judgments retain separate colours in exported pixels for any number of concurrent patterns", () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 12 }), count => {
    const drawings: BagDrawing[] = Array.from({ length: count }, (_, ordinal) => ({
      cell: "stored", kind: ordinal % 2 === 0 ? "taken" : "refused", ordinal, siblings: count,
      strength: 1, lift: 0, shake: 0, unit: 28, witnesses: [],
      shapes: [{ key: "stored", at: [], surface: true, x: 20, y: 40, path: `M0 0H${count * 20}V60H0Z`, bounds: [20, 40, 20 + count * 20, 100] }],
    }));
    const layers = bagLayers(drawings), width = count * 20 + 40;
    const pixels = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="120"><defs>${bagDefs()}</defs>${layers.under}${layers.over}</svg>`).render().pixels;
    for (let ordinal = 0; ordinal < count; ordinal++) {
      const at = (40 * width + 30 + ordinal * 20) * 4;
      const [red, green] = pixels.subarray(at, at + 2);
      assert.equal(green! > red!, ordinal % 2 === 0, `judgment ${ordinal + 1} of ${count} retains its own colour`);
    }
  }), { seed: 2833, numRuns: 40 });
});

test("independent destinations land together, while dependencies and a destination's bindings retain their order", () => {
  const route = (i: number): RouteRecord => ({
    variable: `$v${i}`, value: String(i), sourceKey: `s${i}`, targetKey: `t${i}`, cell: `s${i}`, into: `h${i}`, path: [],
    glyphColor: "#ffffff", originX: 0, originY: i * 30, targetX: 100, targetY: i * 30,
    originWidth: 28, targetWidth: 28, scale: 1, bend: 6, fill: "#79c0ff", textColor: "#000000", role: "number", phase: "transfer",
  });
  fc.assert(fc.property(fc.integer({ min: 2, max: 80 }), fc.double({ min: 0, max: 1, noNaN: true }), (count, amount) => {
    const routes = Array.from({ length: count }, (_, i) => route(i));
    assert.equal(scheduleLength([], routes), 1);
    const clocks = interpolateSubstitutions([], routes.reverse(), amount).map(one => [one.reveal, one.prepare, one.progress]);
    for (const clock of clocks) assert.deepEqual(clock, clocks[0]);
    assert.ok(scheduleLength([], routes.map(one => ({ ...one, into: "one ordered destination" }))) > 1);
  }), { seed: 2832, numRuns: 100 });
});

test("both lanes judge every candidate at once and mark the places that failed", async () => {
  const semantic = await settledSource(BAG_PROGRAMS.match), run = runOf(semantic, settings), plan = blocksOf(run, settings);
  const step = semantic.findIndex(one => one.verdicts.length > 0), amount = .6;
  const graph = interpolate(run.prepared[step - 1]!, run.prepared[step]!, settings.progressCurve.at(amount));
  assert.deepEqual(graph.bag?.map(one => one.kind).sort(), ["near", "refused", "taken", "taken"]);
  assert.equal(new Set(graph.bag?.map(one => one.strength)).size, 1);
  const near = graph.bag!.find(one => one.kind === "near")!, refused = graph.bag!.find(one => one.kind === "refused")!;
  assert.notEqual(near.shake, 0);
  assert.equal(near.shake, refused.shake);
  const shape = near.shapes[0]!;
  const moved = nudged(graph, new Map([[shape.key, { dx: 17, dy: -11 }]]));
  const shifted = moved.bag!.find(one => one.cell === near.cell)!.shapes.find(one => one.key === shape.key)!;
  assert.deepEqual([shifted.x, shifted.y], [shape.x + 17, shape.y - 11]);
  assert.deepEqual(shifted.bounds, [shape.bounds[0] + 17, shape.bounds[1] - 11, shape.bounds[2] + 17, shape.bounds[3] - 11]);
  assert.equal(nudged(graph, new Map()), graph);
  for (const svg of [graphFrameSvg(graph, run.width, run.height), blockDrawingAt(plan, { index: step, amount, duration: 0 })]) {
    for (const kind of ["taken", "near", "refused"] as const) {
      assert.ok(svg.includes(`class="mg-bag-${kind}"`));
      assert.ok(svg.includes(`stroke="${BAG_COLORS[kind]}"`));
    }
    assert.equal([...svg.matchAll(/class="mg-verdict-mark"/g)].length, 4);
    assert.deepEqual([...svg.matchAll(/class="mg-match-witness" data-path="([^"]*)"/g)].map(one => one[1]).sort(), ["1.0", "1.1", "2"]);
    assert.ok(svg.includes('class="mg-match-tie"'));
    assert.ok(svg.includes('class="mg-verdict-glow"'));
    assert.ok(svg.includes('@media (prefers-reduced-motion: reduce)'));
    assert.ok(!svg.includes('data-cell="s1:(other ignored)"'));
  }
});

test("every match copy starts intact at its parent, rises with its siblings, and lands on the raised pattern", async () => {
  const semantic = await settledSource(BAG_PROGRAMS.match), run = runOf(semantic, settings), plan = blocksOf(run, settings);
  const fork = semantic.findIndex(one => one.born.length > 0), carry = semantic.findIndex(one => one.fetched.length > 0);
  const births = run.frames[fork]!.bag!.born;
  assert.equal(births.length, 2);
  let parentBlocks: readonly Primitive[] = [];
  blockDrawingAt(plan, { index: fork - 1, amount: 1, duration: 0 }, "none", one => { parentBlocks = one; });
  for (const amount of [0, .15, .5, 1]) {
    const drawn = interpolate(run.prepared[fork - 1]!, run.prepared[fork]!, amount);
    let blocks: readonly Primitive[] = [];
    const svg = blockDrawingAt(plan, { index: fork, amount, duration: 0 }, "none", one => { blocks = one; });
    for (const birth of births) {
      const nodes = run.prepared[fork]!.slots.filter(one => one.cell === birth.cell);
      assert.ok(nodes.length > 0);
      for (const slot of nodes) {
        const node = drawn.nodes.find(one => one.key === slot.key)!;
        assert.equal(node.opacity, 1, `${birth.cell}:${slot.at}`);
        if (amount === 0) {
          const parent = run.prepared[fork - 1]!.slots.find(one => one.cell === birth.from && one.at?.join() === slot.at?.join())!;
          assert.deepEqual([node.x, node.y, node.points], [parent.x, parent.y, parent.points]);
        }
      }
      const primitives = blocks.filter(one => structuralPath(one.key)?.[0] === birth.cell && one.kind !== "hit");
      assert.ok(primitives.length > 0);
      for (const primitive of primitives) {
        assert.equal(primitive.opacity, 1, primitive.key);
        if (amount === 0) {
          const path = structuralPath(primitive.key)!;
          const parent = parentBlocks.find(one => one.kind === primitive.kind && one.key[0] === primitive.key[0] && structuralPath(one.key)?.[0] === birth.from && structuralPath(one.key)?.slice(1).join() === path.slice(1).join())!;
          assert.deepEqual([primitive.x, primitive.y, primitive.tx, primitive.ty, primitive.path, primitive.text], [parent.x, parent.y, parent.tx, parent.ty, parent.path, parent.text]);
        }
      }
    }
    if (amount > 0) for (const picture of [svg, graphFrameSvg(drawn, run.width, run.height)]) {
      assert.equal([...picture.matchAll(/class="mg-bag-born"/g)].length, 2);
      assert.equal([...picture.matchAll(/class="mg-bag-shadow"/g)].length, 2);
      assert.match(picture, /fill="url\(#[^"]*mg-bag-hatch\)"/);
    }
  }
  const picture = exportDrawing(run, stepDrawing(run, fork), "side-by-side", settings);
  const ids = [...picture.matchAll(/\bid="([^"]+)"/g)].map(one => one[1]);
  assert.equal(new Set(ids).size, ids.length, "each lane owns its SVG definitions");
  for (const amount of [.1, .4, .75, 1]) {
    const graph = interpolate(run.prepared[carry - 1]!, run.prepared[carry]!, amount);
    const copies = graph.substitutions!.filter(one => one.value.startsWith("(edge"));
    assert.equal(copies.length, 2);
    assert.equal(new Set(copies.map(one => one.progress)).size, 1);
    for (const copy of copies) {
      const target = graph.nodes.find(one => one.key === copy.targetKey)!;
      assert.deepEqual([copy.targetX, copy.targetY], [target.x, target.y]);
    }
    const blocks = interpolateSubstitutions(plan.routed[carry - 1]!, plan.routed[carry]!, amount).filter(one => one.value.startsWith("(edge"));
    assert.equal(blocks.length, 2);
    assert.equal(new Set(blocks.map(one => one.progress)).size, 1);
  }
});

for (const [name, source] of Object.entries(BAG_PROGRAMS)) test(`${name} uses the same hatch and lift for every alternative`, async () => {
  const semantic = await settledSource(source), run = runOf(semantic, settings), plan = blocksOf(run, settings);
  const fork = semantic.findIndex(one => one.born.length > 1);
  assert.ok(fork > 0, `${name} has no fork`);
  const graph = interpolate(run.prepared[fork - 1]!, run.prepared[fork]!, 1);
  const count = semantic[fork]!.born.length;
  assert.equal(graph.bag?.filter(one => one.kind === "born" && one.lift > 0).length, count);
  for (const svg of [graphFrameSvg(graph, run.width, run.height), blockDrawingAt(plan, { index: fork, amount: 1, duration: 0 })]) {
    assert.equal([...svg.matchAll(/class="mg-bag-born"/g)].length, count);
    assert.equal([...svg.matchAll(/class="mg-bag-shadow"/g)].length, count);
  }
});

test("a collapse gathers its frontier together, and ordered case and let* forms never acquire fork marks", async () => {
  const frames = await settledSource("!(collapse (superpose (a b c)))");
  const joined = frames.findIndex(frame => frame.kind === "join-pass");
  assert.deepEqual(frames[joined - 1]!.frontier.map(text), ["(collapse (superpose (a b c)))", "a", "b", "c"]);
  const firstSiblings = frames.find(frame => frame.born.length === 3)!;
  assert.ok(firstSiblings, "the native choice produces three sibling identities before they gather");
  assert.equal(firstSiblings.frontier.length, 4);
  assert.equal(text(firstSiblings.frontier[0]), "(collapse (superpose (a b c)))");
  assert.deepEqual(firstSiblings.born.map(birth => text(firstSiblings.frontier[birth.head])),
    Array(3).fill("(superpose (a b c))"));
  assert.ok(firstSiblings.born.every(birth => birth.from === 1));
  assert.deepEqual(frames[joined]!.frontier.map(text), ["(a b c)"]);
  const carries = stepCarries(frames[joined - 1]!, frames[joined]!);
  assert.equal(carries.length, 3);
  assert.deepEqual(carries.map(one => one[3]), [[0], [1], [2]]);
  const run = runOf(frames, settings), plan = blocksOf(run, settings);
  for (const amount of [0, .2, .5, .8, 1]) {
    const graph = interpolate(run.prepared[joined - 1]!, run.prepared[joined]!, amount);
    for (const label of ["a", "b", "c"]) assert.ok(graph.nodes.some(one => one.texts.some(ink => ink.text === label && ink.opacity === 1) && one.opacity === 1), `${label} stays whole at ${amount}`);
    blockDrawingAt(plan, { index: joined, amount, duration: 0 }, "none", drawn => {
      for (const label of ["a", "b", "c"]) assert.ok(drawn.some(one => one.kind === "text" && one.text === label && one.opacity === 1));
    });
  }
  const empty = await settledSource("!(collapse (superpose ()))");
  assert.equal(empty.find(frame => frame.kind === "join-wait")!.frontier.length, 0);
  assert.deepEqual(empty.at(-1)!.collected.map(one => text(one.atom)), ["()"]);
  for (const source of ["!(case b ((a one) (b two) ($x other)))", "!(let* (($a 1) ($b (+ $a 2))) (+ $a $b))"]) {
    const ordered = await settledSource(source);
    assert.ok(ordered.every(frame => frame.born.length === 0 && frame.verdicts.length === 0));
  }
});
