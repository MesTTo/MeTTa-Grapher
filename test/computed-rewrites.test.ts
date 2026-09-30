/**
 * Purpose: verify computed rewrite origins and convergence across the catalog
 *   and generated nested calls in both drawing lanes, and that neither lane
 *   changes the size of what a rewrite takes away or brings: a graph redex
 *   root the step consumes turns into the answer made anew at full size,
 *   and what goes into it keeps its own [reported 2026-09-30 13:52 and 14:02];
 *   an answer a binding landed on the redex root is handed over from its
 *   token and does not turn [tested 2026-09-30T20:31:34+10:00: runtime step
 *   16, ai-tmp/ai-probe-turning.mjs in wt-perf].
 * Assumes: a redex whose term is unchanged marks a fork rather than a
 *   computation, so only rewrittenRedexes are checked [source
 *   2026-09-30T10:23:00+10:00: src/regions.ts rewrittenRedexes].
 * Owns resources: one child per catalog program releases its run and native
 *   engine before the next program starts; settledSource disposes each engine
 *   before rendering [source 2026-09-30T02:32:00+10:00:
 *   test/room-inputs.test.ts child process pattern and test/programs.ts settledSource].
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import fc from "fast-check";
import { blockDrawingAt } from "../src/animation.js";
import { bagMotion } from "../src/bag-drawing.js";
import { pathKey, SITE_SETTINGS, structuralPath, type Primitive } from "../src/blocks.js";
import { DEPARTURE, interpolate } from "../src/frames.js";
import { cellsOf, rewrittenRedexes, stepCarries } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import type { Run } from "../src/workspace/model.js";
import { blocksOf, runOf } from "../src/workspace/run.js";
import { settledSource } from "./programs.js";

const beneath = (path: readonly (number | string)[], root: readonly (number | string)[]): boolean =>
  root.length <= path.length && root.every((part, i) => String(part) === String(path[i]));
const named = (one: Primitive): string => `${one.kind}:${one.identity || one.key}`;
const position = (one: Primitive): readonly [number, number] => one.kind === "path"
  ? [one.tx + one.w / 2, one.ty + one.h / 2] : [one.x, one.y];
const close = (actual: number, expected: number, label: string): void =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: ${actual} != ${expected}`);
/** One ink drawn at its settled size: a glyph's font size, a backing's width and height. */
const sameSize = (drawn: Primitive, settled: Primitive, label: string): void => {
  if (drawn.kind === "text") close(drawn.size, settled.size, `${label}, font size`);
  if (drawn.kind === "path") {
    close(drawn.w, settled.w, `${label}, width`);
    close(drawn.h, settled.h, `${label}, height`);
  }
};

type Drawn = ReturnType<typeof interpolate>["nodes"][number];

/** A step's graph drawings, which every redex the step rewrote is read in. */
interface GraphStep {
  readonly visible: ReadonlySet<string>;
  /** Each node's settled outline either side of the step, by key. */
  readonly was: ReadonlyMap<string, { readonly points: readonly (readonly [number, number])[] }>;
  readonly now: ReadonlyMap<string, { readonly points: readonly (readonly [number, number])[] }>;
  readonly samples: readonly { readonly amount: number; readonly travel: number;
    readonly byKey: ReadonlyMap<string, Drawn>; readonly paint: ReadonlyMap<string, number>;
    readonly lift: ReadonlyMap<string, number> }[];
}

/** A step's block drawings, likewise shared by its redexes. */
interface BlockStep {
  readonly was: ReadonlyMap<string, Primitive>;
  readonly now: ReadonlyMap<string, Primitive>;
  readonly wasPaths: readonly (readonly [Primitive, readonly string[]])[];
  readonly nowPaths: readonly (readonly [Primitive, readonly string[]])[];
  readonly kept: ReadonlySet<string>;
  readonly original: ReadonlySet<string>;
  readonly wasTexts: ReadonlySet<string>;
  readonly visible: ReadonlySet<string>;
  readonly samples: readonly { readonly amount: number; readonly distance: number;
    readonly byIdentity: ReadonlyMap<string, readonly Primitive[]>; readonly lift: ReadonlyMap<string, number> }[];
}

/** First value per key, as `find` over the same list answers. */
function firstBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T> {
  const found = new Map<K, T>();
  for (const item of items) if (!found.has(key(item))) found.set(key(item), item);
  return found;
}

/** Elevation moves a whole cell, so a rewrite is measured in its cell's coordinates. */
function graphStep(run: Run, index: number): GraphStep {
  const first = run.prepared[index - 1]!, second = run.prepared[index]!;
  // A completed binding has already covered its obsolete hole. Only ink
  // present at the preceding endpoint can now be consumed visibly.
  const endpoint = interpolate(run.prepared[Math.max(0, index - 2)]!, first, 1, undefined, 1);
  return {
    visible: new Set(endpoint.nodes.map(n => n.key)),
    was: new Map(first.slots.map(slot => [slot.key, slot])),
    now: new Map(second.slots.map(slot => [slot.key, slot])),
    samples: ([[.05, 0], [DEPARTURE / 2, DEPARTURE / 2], [DEPARTURE * .95, DEPARTURE]] as const).map(([amount, travel]) => {
      const drawing = interpolate(first, second, amount, undefined, travel);
      assert.equal(new Set(drawing.nodes.map(n => n.key)).size, drawing.nodes.length, `step ${index}: duplicate identity @${amount}`);
      const lifts = firstBy(drawing.bag ?? [], one => one.cell);
      return { amount, travel, byKey: new Map(drawing.nodes.map(n => [n.key, n])),
        paint: new Map(drawing.nodes.map((n, order) => [n.key, order])),
        lift: new Map([...lifts].map(([cell, one]) => [cell, one.lift * one.unit])) };
    }),
  };
}

/** The same for blocks, with every primitive's structural path read once. */
function blockStep(plan: ReturnType<typeof blocksOf>, index: number): BlockStep {
  const was = plan.primitives[index - 1]!, now = plan.primitives[index]!;
  let preceding: readonly Primitive[] = [];
  blockDrawingAt(plan, index === 1 ? null : { index: index - 1, amount: 1, duration: 0 }, undefined, ink => { preceding = ink; });
  const samples = [0, .1, .2].map(amount => {
    const progress = plan.progressCurve.at(amount);
    let ink: readonly Primitive[] = [];
    blockDrawingAt(plan, { index, amount, duration: 0 }, undefined, drawn => { ink = drawn; });
    const byIdentity = new Map<string, Primitive[]>();
    for (const node of ink) {
      const key = named(node), group = byIdentity.get(key) ?? [];
      group.push(node); byIdentity.set(key, group);
    }
    const lifts = firstBy(bagMotion(plan.bags[index - 1], plan.bags[index], progress), one => one.cell);
    return { amount, distance: Math.min(1, progress / DEPARTURE), byIdentity,
      lift: new Map([...lifts].map(([cell, one]) => [cell, one.lift * SITE_SETTINGS.fontSize * plan.scale * 2])) };
  });
  const parsed = (ink: readonly Primitive[]) => ink.filter(n => n.kind !== "hit").map(n => [n, structuralPath(n.key) ?? []] as const);
  return {
    was: firstBy(was, n => n.key), now: firstBy(now, n => n.key),
    wasPaths: parsed(was), nowPaths: parsed(now),
    kept: new Set(now.map(named)), original: new Set(was.map(named)),
    wasTexts: new Set(was.filter(n => n.kind === "text").map(n => n.identity)),
    visible: new Set(preceding.filter(n => n.opacity > .02).map(named)),
    samples,
  };
}

/** The oracle uses recorded positions and retained identities, independently
 * of emergence metadata. A step's drawings are made once and read for each
 * redex it rewrote. Time: O(S (A W + R (N + P) D)), S steps, A samples,
 * W the cost of one drawing, R redexes a step rewrote, N graph nodes,
 * P primitives and D path length, beyond the production layout.
 * Space: O(A (N + P)) per step.
 */
function check(run: Run, lane: "graph" | "blocks"): number {
  const semantic = run.semantic;
  const blocks = lane === "blocks" ? blocksOf(run, settings) : undefined;
  let checked = 0;
  for (let index = 1; index < semantic.length; index++) {
    const state = semantic[index]!, cells = cellsOf(state), carries = stepCarries(semantic[index - 1], state);
    const before = run.frames[index - 1]!, after = run.frames[index]!;
    let graph: GraphStep | undefined, block: BlockStep | undefined;
    for (const [head, at] of rewrittenRedexes(semantic[index - 1], state)) {
      const cell = cells[(state.focus?.[0] ?? 0) + head]!;
      const root = before.nodes.find(n => n.cell === cell && n.at!.join() === at.join());
      const result = after.nodes.find(n => n.cell === cell && n.at!.join() === at.join());
      if (root === undefined) {
        assert.ok(!cellsOf(semantic[index - 1]!).includes(cell),
          `${cell} step ${index} redex ${at.join()}: an existing cell has no drawn redex`);
        continue; // A fork has no previous placement of its own.
      }
      const carry = carries.find(([, , into, to]) => into === cell && to.join() === at.join());
      const oldValue = result === undefined ? undefined : before.nodes.find(n => n.key === result.key);
      const promoted = carry !== undefined && carry[4] && carry[0] === cell &&
        carry[1].length > at.length && beneath(carry[1], at) && oldValue !== undefined &&
        oldValue.cell === cell && oldValue.at!.length > at.length && beneath(oldValue.at!, at);
      if (promoted) continue;
      const context = `${cell} step ${index} redex ${at.join()} (${root.text})`;
      if (lane === "graph") {
        graph ??= graphStep(run, index);
        if (result !== undefined) assert.equal(before.emerges?.[result.key], root.key, `${context}: replacement origin`);
        const kept = new Set(after.nodes.map(n => n.key));
        // An answer a binding landed on the redex root is handed over from the
        // value's token, not made there: `(get-state $cell)` answers the value
        // its state holds, carried onto the call by that value's route, which
        // already hides the call's node (runtime step 16).
        const handedOver = before.substitutions?.some(route => route.drawing !== undefined && route.into === cell &&
          route.targetPath?.join() === at.join() && route.phase !== "source") ?? false;
        // A root the step consumes, replaced by an answer made anew, is drawn
        // as that answer: one node turning from the redex's outline into its.
        const turning = !handedOver && result !== undefined && !kept.has(root.key) && !before.nodes.some(n => n.key === result.key);
        const into = turning ? result!.key : root.key;
        const consumed = before.nodes.filter(n => n.cell === cell && beneath(n.at!, at) && !kept.has(n.key) && graph!.visible.has(n.key));
        for (const { amount, travel, byKey, paint, lift: lifts } of graph.samples) {
          const lift = lifts.get(cell) ?? 0;
          const turned = turning ? byKey.get(result!.key) : undefined;
          if (turning) {
            assert.ok(turned, `${context}: the redex root is not drawn turning into ${result!.key} @${amount}`);
            const from = graph.was.get(root.key)!.points, to = graph.now.get(result!.key)!.points;
            turned.points.forEach(([x, y], i) => {
              close(x, from[i]![0] + ((to[i] ?? from[i]!)[0] - from[i]![0]) * amount, `${context}: turning outline x ${i} @${amount}`);
              close(y, from[i]![1] + ((to[i] ?? from[i]!)[1] - from[i]![1]) * amount, `${context}: turning outline y ${i} @${amount}`);
            });
            close(turned.opacity, 1, `${context}: the turning root is drawn whole @${amount}`);
          }
          // What goes into the redex converges where the node it goes into is drawn.
          const towards = turned === undefined ? root : { x: turned.x, y: turned.y + lift };
          for (const old of consumed) {
            if (turning && old.key === root.key) continue;
            const node = byKey.get(old.key);
            assert.ok(node, `${context}: consumed ${old.key} vanished before convergence`);
            // It goes into the redex's node, so it paints beneath that node.
            if (old.key !== into && paint.has(into)) {
              assert.ok(paint.get(old.key)! < paint.get(into)!, `${context}: ${old.key} paints above ${into} @${amount}`);
            }
            for (const axis of ["x", "y"] as const) close(node[axis] + (axis === "y" ? lift : 0), old[axis] + (towards[axis] - old[axis]) * travel / DEPARTURE,
              `${context}: ${old.key} converges at redex ${axis} @${amount}`);
            if (turning) graph.was.get(old.key)!.points.forEach(([x, y], i) => {
              close(node.points[i]![0], x, `${context}: ${old.key} keeps its size going in, x ${i} @${amount}`);
              close(node.points[i]![1], y, `${context}: ${old.key} keeps its size going in, y ${i} @${amount}`);
            });
          }
          if (travel === 0 && result !== undefined && !before.nodes.some(n => n.key === result.key)) {
            const node = byKey.get(result.key)!;
            close(node.x, root.x, `${context}: result starts at redex x`);
            close(node.y + lift, root.y, `${context}: result starts at redex y`);
          }
        }
      } else {
        block ??= blockStep(blocks!, index);
        const path = [cell, ...at], key = pathKey(path);
        const glyph = block.was.get(`t:${pathKey([...path, 0])}`) ?? block.was.get(`t:${key}`);
        const box = block.was.get(`b:${key}`);
        assert.ok(glyph?.kind === "text" || box?.kind === "path", `${context}: missing block origin`);
        const point = glyph ? [glyph.x, glyph.y] : [box!.tx + box!.w / 2, box!.ty + box!.h / 2];
        const consumed = block.wasPaths.filter(([n, at]) => beneath(at, path) && !block!.kept.has(named(n)) && block!.visible.has(named(n))).map(([n]) => n);
        const produced = block.nowPaths.filter(([n, at]) => beneath(at, path) && !block!.original.has(named(n))).map(([n]) => n);
        const resultGlyph = block.now.get(`t:${key}`);
        const landed = before.substitutions?.some(route => route.drawing !== undefined && route.into === cell &&
          route.targetPath !== undefined && beneath(at, route.targetPath) && route.phase !== "source");
        if (carry === undefined && !landed && !root.leaf && result?.leaf && resultGlyph) {
          assert.ok(!block.wasTexts.has(resultGlyph.identity), `${context}: computed value took an operand identity`);
        }
        for (const { amount, distance, byIdentity, lift: lifts } of block.samples) {
          const lift = lifts.get(cell) ?? 0;
          for (const old of consumed) {
            const matches = byIdentity.get(named(old)) ?? [];
            assert.equal(matches.length, 1, `${context}: consumed ${named(old)} appears once`);
            const origin = position(old), drawn = position(matches[0]!);
            for (const [i, axis] of ["x", "y"].entries()) close(drawn[i]! + (i === 1 ? lift : 0), origin[i]! +
              (point[i]! - origin[i]!) * distance, `${context}: ${named(old)} converges at redex ${axis}`);
            sameSize(matches[0]!, old, `${context}: ${named(old)} leaves at its own size @${amount}`);
          }
          for (const fresh of produced) {
            const node = byIdentity.get(named(fresh))?.[0];
            assert.ok(node, `${context}: result has no starting placement`);
            sameSize(node, fresh, `${context}: ${named(fresh)} arrives at its own size @${amount}`);
            if (amount !== 0) continue;
            const drawn = position(node);
            close(drawn[0], point[0]!, `${context}: ${named(fresh)} starts at redex x`);
            close(drawn[1] + lift, point[1]!, `${context}: ${named(fresh)} starts at redex y`);
          }
        }
      }
      checked++;
    }
  }
  return checked;
}

/** A child bounds native and drawing lifetimes to one program. Preserve the
 * complete child's verdict if its assertion fails.
 */
async function isolated(context: TestContext, name: string): Promise<void> {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), name], { env });
    context.diagnostic(stdout.trim());
    if (stderr !== "") context.diagnostic(stderr.trim());
  } catch (error) {
    const child = error as Error & { stdout: string; stderr: string };
    throw new Error(`${child.message}\n${child.stdout}${child.stderr}`);
  }
}

const selected = process.argv[2];
if (selected !== undefined && !CATALOG.some(one => one.id === selected) && !["generated/graph", "generated/blocks"].includes(selected)) {
  throw new RangeError(`unknown computed rewrite test ${selected}`);
}
for (const example of CATALOG.filter(one => selected === undefined || one.id === selected)) {
  await test(`${example.id}: computed rewrites meet at their own redex`, async context => {
    if (selected === undefined) return isolated(context, example.id);
    const run = runOf(await settledSource(example.source), settings);
    for (const lane of ["graph", "blocks"] as const) await context.test(lane, subtest => {
      subtest.diagnostic(`${check(run, lane)} non-promotion redexes checked`);
    });
  });
  // Publish and release each completed native run before starting another.
  // [source 2026-09-30T02:17:05+10:00: test/connectors.test.ts corpus loop]
  await setImmediate();
}

for (const lane of ["graph", "blocks"] as const) {
  if (selected !== undefined && selected !== `generated/${lane}`) continue;
  await test(`generated nested arithmetic and compound replacements have redex origins in ${lane}`, async context => {
    if (selected === undefined) return isolated(context, `generated/${lane}`);
    let checked = 0;
    await fc.assert(fc.asyncProperty(fc.integer({ min: -5, max: 5 }), fc.integer({ min: 0, max: 3 }),
      fc.boolean(), async (value, depth, compound) => {
        let expression = compound ? `(atom_chars "${value}")` : `(* ${value} ${value})`;
        for (let i = 0; i < depth; i++) expression = `(cons-atom ${i} ${expression})`;
        checked += check(runOf(await settledSource(`!${expression}`), settings), lane);
        await setImmediate();
      }), { seed: 300128, numRuns: 30 });
    assert.ok(checked > 0);
    context.diagnostic(`${checked} non-promotion redexes across 30 generated programs`);
  });
}
