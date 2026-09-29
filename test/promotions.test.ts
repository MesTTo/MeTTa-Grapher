/**
 * Purpose: check recorded value promotions by identity, dimensions and paint
 *   order over generated programs and catalog recordings, in both lanes.
 * Owns resources: settledSource releases each program's engine before drawing
 *   [source 2026-09-29T22:14:46+10:00: test/programs.ts settledSource].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { blockDrawingAt } from "../src/animation.js";
import { pathBounds, pathKey, structuralPath, type Primitive } from "../src/blocks.js";
import { interpolate, prepareFrame, type Placement } from "../src/frames.js";
import { compacted, playerPayload } from "../src/payload.js";
import { cellsOf } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";
import { real } from "./arbitraries.js";

const inside = (path: readonly (string | number)[], root: readonly (string | number)[]): boolean =>
  root.length <= path.length && root.every((part, i) => String(part) === String(path[i]));
const close = (actual: number, wanted: number, label: string): void =>
  assert.ok(Math.abs(actual - wanted) < 1e-6, `${label}: ${actual} != ${wanted}`);
const shape = (one: Pick<Placement, "points" | "scale">): number[] => [
  Math.max(...one.points.map(p => p[0])) - Math.min(...one.points.map(p => p[0])),
  Math.max(...one.points.map(p => p[1])) - Math.min(...one.points.map(p => p[1])), one.scale,
];

/** The oracle reads redex paths and retained keys, not Frame.promotions.
 * Time: O(S R A (N + P)), S steps, R redexes, A samples, N graph and P block
 * nodes, excluding the production layout/render costs exercised here.
 */
async function check(source: string, amounts: readonly number[]): Promise<number> {
  const run = runOf(await settledSource(source), settings), blocks = blocksOf(run, settings);
  let checked = 0;
  for (let index = 1; index < run.semantic.length; index++) {
    const semantic = run.semantic[index]!, cells = cellsOf(semantic);
    const before = prepareFrame(run.frames[index - 1]!), after = prepareFrame(run.frames[index]!);
    for (const [head, at, from] of semantic.redexes) {
      if (from === null || from.length <= at.length || !inside(from, at)) continue;
      const cell = cells[(semantic.focus?.[0] ?? 0) + head]!;
      const call = before.slots.find(n => n.cell === cell && n.at!.join() === at.join());
      const value = after.slots.find(n => n.cell === cell && n.at!.join() === at.join());
      const original = before.slots.find(n => n.key === value?.key);
      if (!call || !original || call.key === original.key || !inside(original.at!, at)) continue;
      const kept = after.slots.filter(n => n.cell === cell && inside(n.at!, at));
      const was = new Map(before.slots.map(n => [n.key, n]));
      const valueInk = blocks.primitives[index]!.filter(n => n.kind !== "hit" && inside(structuralPath(n.key) ?? [], [cell, ...at]));
      const oldInk = new Map(blocks.primitives[index - 1]!.map(n => [`${n.kind}:${n.identity}`, n]));
      const sourceInk = new Set(blocks.primitives[index - 1]!.filter(n => inside(structuralPath(n.key) ?? [], [cell, ...from]))
        .map(n => `${n.kind}:${n.identity}`));
      for (const node of kept) {
        const old = was.get(node.key)!;
        assert.ok(old, "the recorded whole value retains every node");
        shape({ points: node.points, scale: node.scale ?? 1 }).forEach((n, i) =>
          close(n, shape({ points: old.points, scale: old.scale ?? 1 })[i]!, `${source}: settled ${node.key} axis ${i}`));
      }
      for (const amount of amounts) {
        const drawing = interpolate(before, after, amount);
        assert.equal(new Set(drawing.nodes.map(n => n.key)).size, drawing.nodes.length, `${source}: duplicate graph identity`);
        const nodes = new Map(drawing.nodes.map((node, layer) => [node.key, { node, layer }]));
        const callLayer: number = nodes.get(call.key)?.layer ?? -1;
        for (const node of kept) {
          const old = was.get(node.key)!, drawn = nodes.get(node.key)?.node;
          assert.ok(drawn, `${source}: a promoted node vanished`);
          shape(drawn).forEach((n, i) => close(n, shape({ points: old.points, scale: old.scale ?? 1 })[i]!,
            `${source} step ${index} ${node.key}@${amount} axis ${i}`));
          assert.equal(drawn.opacity, 1, `${source}: promoted value faded`);
          assert.ok(callLayer < nodes.get(node.key)!.layer, `${source}: value is under its redex`);
        }
        const retired: Placement | undefined = nodes.get(call.key)?.node;
        if (amount > 0 && amount < .9) {
          assert.ok(retired, `${source}: the call disappeared before the morph finished`);
          close(retired.opacity, 1 - amount, `${source}: call leaves over the whole morph`);
        }
        let drawnInk: readonly Primitive[] = [];
        blockDrawingAt(blocks, { index, amount, duration: 0 }, undefined, ink => { drawnInk = ink; });
        const ink = new Map<string, { node: Primitive; layer: number }[]>();
        drawnInk.forEach((node, layer) => {
          const key = `${node.kind}:${node.identity}`, group = ink.get(key) ?? [];
          group.push({ node, layer }); ink.set(key, group);
        });
        const root = pathKey([cell, ...at]);
        const oldCall = blocks.primitives[index - 1]!.find(n => n.kind === "path" && n.key === `b:${root}`);
        const oldLayer = oldCall ? ink.get(`${oldCall.kind}:${oldCall.identity}`)?.[0]?.layer ?? -1 : -1;
        if (oldCall && amount > 0 && amount < 1) {
          const target = blocks.primitives[index]!.find(n => n.kind === "path" && n.key === `b:${root}`);
          if (target) {
            const copies = ink.get(`path:${oldCall.identity}`) ?? [], progress = blocks.progressCurve.at(amount);
            assert.equal(copies.length, 1, `${source}: the morphing call has one contour identity`);
            const call = copies[0]!.node;
            close(call.w, oldCall.w + (target.w - oldCall.w) * progress, `${source}: call morphs toward settled value width`);
            close(call.h, oldCall.h + (target.h - oldCall.h) * progress, `${source}: call morphs toward settled value height`);
            const opacity = oldCall.opacity * (1 - progress) + (oldCall.identity === target.identity ? target.opacity * progress : 0);
            close(call.opacity, opacity, `${source}: obsolete call fades through the whole step`);
          }
        }
        for (const node of valueInk) {
          const key = `${node.kind}:${node.identity}`;
          if (!sourceInk.has(key)) continue;
          const old = oldInk.get(key)!, copies = ink.get(key) ?? [];
          assert.equal(copies.length, 1, `${source}: value ${key} has ${copies.length} placements`);
          const drawn = copies[0]!.node;
          if (node.kind === "text") {
            close(drawn.size, old.size, `${source}: ${key} font @${amount}`);
            close(drawn.textScaleX ?? 1, old.textScaleX ?? 1, `${source}: ${key} glyph aspect @${amount}`);
          } else {
            const a = pathBounds(drawn), b = pathBounds(old);
            close(a[2] - a[0], b[2] - b[0], `${source}: ${key} width @${amount}`);
            close(a[3] - a[1], b[3] - b[1], `${source}: ${key} height @${amount}`);
          }
          if (oldCall?.identity !== node.identity) assert.ok(oldLayer < copies[0]!.layer, `${source}: value block is under its redex`);
          close(drawn.opacity, old.opacity, `${source}: value block opacity @${amount}`);
        }
      }
      const drawn = interpolate(before, after, .6);
      interpolate(before, after, 1); interpolate(before, after, .1);
      assert.deepEqual(interpolate(before, after, .6), drawn, "reverse seeking is independent of sample order");
      checked++;
    }
  }
  assert.ok(checked > 0, `${source}: no recorded promotion checked`);
  return checked;
}

test("generated recorded promotions keep value dimensions and paint above the morphing call in both lanes", async context => {
  const wrap = [(v: string) => `(if True ${v} (9 8))`, (v: string) => `(let $long 7 (values $long ${v}))`,
    (v: string) => `(car-atom (${v} (9 8)))`, (v: string) => `(case a ((a ${v}) (b (9 8))))`];
  const value = fc.oneof(fc.integer({ min: -99, max: 99 }).map(String),
    fc.constantFrom("True", "answer", "𝔘", "&self", '"words"'),
    fc.array(fc.integer({ min: -99, max: 99 }), { maxLength: 5 }).map(values => `(${values.join(" ")})`));
  let checked = 0;
  await fc.assert(fc.asyncProperty(value,
    fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 2 }), real(0, 1),
    async (written, operator, depth, amount) => {
      let value = written;
      for (let i = 0; i < depth; i++) value = `(1 ${value} 2)`;
      checked += await check(`!${wrap[operator]!(value)}`, [0, .01, .25, .5, .75, 1, amount]);
    }), { seed: 290953, numRuns: 60 });
  context.diagnostic(`${checked} recorded promotions across 60 generated programs`);
});

for (const id of ["factorial", "let-star", "stdlib-atomops"]) test(`${id}: every recorded promotion satisfies the same geometry and layer property`, async context => {
  const example = CATALOG.find(one => one.id === id)!;
  context.diagnostic(`${await check(example.source, [0, .01, .25, .5, .75, 1])} recorded promotions`);
});

test("computed maplist keeps its consumed list distinct from the newly computed answer", async () => {
  const example = CATALOG.find(one => one.id === "stdlib-lambda")!;
  const run = runOf(await settledSource(example.source), settings);
  const step = 22, before = run.frames[step - 1]!, after = run.frames[step]!;
  assert.deepEqual(run.semantic[step]!.redexes, [[0, [], null]], "the reported drawing range is a computed result");
  assert.equal(after.promotions, undefined);
  const input = before.nodes.filter(n => n.cell === "h2" && n.at![0] === 2);
  assert.ok(input.length > 0);
  assert.ok(input.every(n => !after.nodes.some(other => other.key === n.key)), "no consumed input identity hands off to the computed list");
});

test("compacted player payloads retain the same promotion references", async () => {
  const run = runOf(await settledSource("!(if True (1 2 3) (4 5))"), settings);
  const payload = playerPayload([], run.frames, [], { settings, syntheticBoundary: false });
  const compact = compacted(payload);
  let checked = 0;
  run.frames.forEach((frame, i) => {
    for (const [j, promotion] of (frame.promotions ?? []).entries()) {
      const origin = run.frames[i - 1]!.nodes.findIndex(n => n.key === promotion.redex);
      const value = frame.nodes.findIndex(n => n.key === promotion.value);
      assert.deepEqual(compact.frames[i]!.promotions![j], {
        redex: compact.frames[i - 1]!.nodes[origin]!.key, value: compact.frames[i]!.nodes[value]!.key,
      });
      checked++;
    }
  });
  assert.ok(checked > 0);
});
