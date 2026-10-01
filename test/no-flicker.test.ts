/**
 * Purpose: reject discontinuities in every emitted SVG paint operation in
 *   both lanes, including faint silhouettes, shadows, masks, labels and routes.
 *   Every catalog and recorded program is checked at each drawing and step
 *   boundary; adaptive subdivision distinguishes a fade from a nonzero cut.
 *   The older half-opacity node/block check remains as a pacing guard.
 *   A recorded fork may duplicate an identity at full strength:
 *   its predecessor is the parent at the corresponding atom path. A parent
 *   replaced by visible copies is accounted for by those copies, once; a
 *   parent still drawn remains subject to the opacity check [tested
 *   2026-09-29T02:07:00+10:00: "fork predecessors account for each retired
 *   parent once and still detect lost or unrelated ink", 200 cases, and the
 *   four programs in `FORK_CONTINUITY_REGRESSIONS`].
 *   Only recorded fork origins or a binding's source at departure license
 *   a change of paint identity [source 2026-09-29T22:51:49+10:00:
 *   `bagCopies`, `interpolateSubstitutions`, `svg-ink.ts:opacityCuts`].
 *   So does a node a step replaces where it stood, at the step's first
 *   drawing, where what replaces it starts on its place, outline, glyphs and
 *   strength, and the line into it takes over the line into the node it
 *   replaces (`replacements`) [assumed 2026-10-06T14:23:09+11:00, not run on
 *   this commit: fitted carry narrow step 4 and wide step 2].
 * Assumes: `runOf` paces a run as the workspace does, by time alone [source
 *   2026-09-27T09:16:12+10:00: src/workspace/run.ts `runOf`, `frameAt` and
 *   `blockAt`]. The workspace draws a run through the run's camera [source
 *   2026-10-01T01:23:19+10:00: src/workspace/app/drawing.ts `paintProgram`,
 *   which draws a card with the "run" camera].
 * Owns resources: one engine per run, through `settledSource`, which disposes
 *   it however the run ends [source 2026-09-27T09:16:12+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fc from "fast-check";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { graphFrameSvg, interpolate, type Frame, type Placement } from "../src/frames.js";
import { blockDrawingAt } from "../src/animation.js";
import { bagCopies } from "../src/bag-drawing.js";
import { cellsOf, rewrittenRedexes } from "../src/regions.js";
import { interpolateSubstitutions, type SubstitutionPlacement } from "../src/substitution.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt, type Run } from "../src/workspace/model.js";
import { blockAt, blocksOf, drawnAt, frameAt, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";
import { DRAWING_REGRESSIONS, FORK_CONTINUITY_REGRESSIONS } from "./drawing-regressions.js";
import { BLOCK_CARRY_PROGRAMS } from "./block-carry-programs.js";
import { inkOpacities, opacityCuts } from "./svg-ink.js";

// Rendering a program is synchronous. Give the runner an event-loop turn to
// publish its verdict before starting the next program's engine and drawings.
afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));

/** A cut: more than this share of a node's opacity between two drawings. */
const CUT = 0.5;

/** The identity the block renderer pairs, with unassigned identities kept apart. */
const blockKey = (block: Primitive): string => `${block.kind}:${block.identity === "" ? block.key : block.identity}`;

/** The three paint representations of one recorded binding's departing copy. */
function bindingBirth(key: string, routes: readonly SubstitutionPlacement[]): boolean {
  return routes.some(one => one.prepare > .999999 && one.progress < .000001 && [
    ["mg-sub-value", one.sourceKey, one.targetKey],
    ["token", JSON.stringify([one.sourceKey, one.targetKey])],
    ["token", JSON.stringify(["shared", one.sourceKey, one.value])],
  ].some(identity => key.startsWith(`/${JSON.stringify(identity)}/`)));
}

/**
 * A completed promotion leaves transparent outgoing ink under the arriving
 * block's structural key. A fork copies the visible occurrence at that place.
 * Build the index once: O(W) time/space for W prior primitives, then O(1) per
 * copied primitive instead of scanning that drawing for each fork fragment.
 * [measured 2026-09-29T06:07:13+10:00: ai-battery-1/ai-tmp/ai-fork-ink.jsonl,
 * drawing 168 holds transparent `if` and opaque `superpose` at [h1,0]]
 */
function blockParents(blocks: readonly Primitive[]): Map<string, Primitive> {
  const parents = new Map<string, Primitive>();
  for (const block of blocks) {
    const path = structuralPath(block.key);
    if (path === null) continue;
    const key = JSON.stringify([block.kind, block.key[0], ...path]);
    if (block.opacity > (parents.get(key)?.opacity ?? -1)) parents.set(key, block);
  }
  return parents;
}

/**
 * Expand predecessor occurrences along recorded fork edges. A copied parent
 * still drawn keeps its own comparison; otherwise its children consume it.
 * Keeping that retired parent too counts one lineage as both a copy and an
 * exit. Ordinary keyed joins consume their predecessor once; forks extend
 * that to many children [source 2026-09-29T01:56:11+10:00:
 * https://github.com/d3/d3-selection/blob/5b8ae69528513834c97dd84949dce8d4a0babc13/src/selection/data.js `bindKey`].
 * Time/space: O(W + N + C), previous, current and copied occurrences.
 */
function forkPredecessors<T>(
  was: readonly T[], now: readonly T[],
  copies: readonly { parent: T; child: T }[], key: (one: T) => string,
): T[] {
  const retained = new Set(now.map(key));
  const copied = new Set(copies.map(one => one.parent));
  return [...was.filter(one => !copied.has(one) || retained.has(key(one))), ...copies.map(one => one.child)];
}

/**
 * Each node a step replaces where it stood, at a place the run records the
 * step changing: the root of a redex it rewrote (`rewrittenRedexes`), or a
 * hole a value landed in on the step before (a route of the frame before) or
 * any place under it, since a value lands over its hole part for part, as a
 * copy a `match` lays over its pattern binds each variable under it. The node
 * there before the step, which the frame after does not draw, pairs with the
 * node the frame after makes anew there. Found from recorded paths and the
 * frames' key sets, not from the emergence record the renderer draws from, as
 * test/computed-rewrites.test.ts finds a rewrite's origin [source
 * 2026-09-29T16:45:17+00:00: the record's computed-origin-verification-method].
 * Time: O(N·L + R), N nodes in the two frames, L the places values landed
 * in and R recorded places.
 */
function replacements(run: Run, step: number): (readonly [origin: string, arrival: string])[] {
  const before = run.frames[step - 1]!, after = run.frames[step]!, state = run.semantic[step]!;
  const cells = cellsOf(state);
  const rewritten = rewrittenRedexes(run.semantic[step - 1], state).map(([head, at]) => [cells[(state.focus?.[0] ?? 0) + head], at] as const);
  const landed = (before.substitutions ?? []).filter((route) => route.drawing !== undefined && route.phase !== "source" &&
    route.into !== undefined && route.targetPath !== undefined).map((route) => [route.into, route.targetPath!] as const);
  const kept = new Set(after.nodes.map((node) => node.key));
  const had = new Set(before.nodes.map((node) => node.key));
  const went = before.nodes.filter((node) => node.at !== undefined && !kept.has(node.key));
  const came = new Map(after.nodes.filter((node) => node.at !== undefined && !had.has(node.key))
    .map((node) => [JSON.stringify([node.cell, ...node.at!]), node.key] as const));
  const replaced = (node: Frame["nodes"][number]): boolean =>
    rewritten.some(([cell, at]) => node.cell === cell && JSON.stringify(node.at) === JSON.stringify(at)) ||
    landed.some(([cell, at]) => node.cell === cell && at.every((part, depth) => node.at![depth] === part));
  return went.filter(replaced).flatMap((node) => {
    const arrival = came.get(JSON.stringify([node.cell, ...node.at!]));
    return arrival === undefined ? [] : [[node.key, arrival] as const];
  });
}

/** Every cut between two consecutive drawings, spelt for the assertion message. */
function cuts(was: readonly Placement[], now: readonly Placement[], drawing: number): string[] {
  const byKey = (nodes: readonly Placement[]): Map<string, Placement[]> => {
    const found = new Map<string, Placement[]>();
    for (const node of nodes) found.set(node.key, [...(found.get(node.key) ?? []), node]);
    return found;
  };
  const before = byKey(was), after = byKey(now);
  const went: Placement[] = [], came: Placement[] = [];
  const found: string[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    // A key drawn twice is a node leaving and one arriving under it: pair the
    // nearest first, and what is left over went or came.
    const a = before.get(key) ?? [], b = after.get(key) ?? [];
    const pairs = a.flatMap((x) => b.map((y) => [Math.hypot(x.x - y.x, x.y - y.y), x, y] as const)).sort((p, q) => p[0] - q[0]);
    const usedA = new Set<Placement>(), usedB = new Set<Placement>();
    for (const [, x, y] of pairs) {
      if (usedA.has(x) || usedB.has(y)) continue;
      usedA.add(x); usedB.add(y);
      if (Math.abs(y.opacity - x.opacity) > CUT) found.push(`drawing ${drawing}: ${key} from ${x.opacity.toFixed(2)} to ${y.opacity.toFixed(2)}`);
    }
    went.push(...a.filter((x) => !usedA.has(x) && x.opacity > CUT));
    came.push(...b.filter((y) => !usedB.has(y) && y.opacity > CUT));
  }
  for (const x of went) {
    found.push(`drawing ${drawing}: ${x.key} went from ${x.opacity.toFixed(2)}`);
  }
  for (const y of came) found.push(`drawing ${drawing}: ${y.key} came at ${y.opacity.toFixed(2)}`);
  return found;
}

/**
 * Every cut between two consecutive block drawings. A block is keyed by its
 * kind and the identity a transition pairs it by. One key drawn twice, a value
 * travelling while the copy it becomes waits hidden where it lands, is paired
 * so the copies move least in all and then change strength least, the
 * assignment problem solved exactly (`pairing`), so a hidden copy is never
 * taken for the block that is seen. Paired nearest first, a hole's `$a` and the
 * `$sum` waiting hidden 10 units right of it swapped partners once the camera
 * panned more than 5 units a drawing, and read as cut in and out each drawing
 * although neither changed.
 */
function blockCuts(was: readonly Primitive[], now: readonly Primitive[], drawing: number): string[] {
  const byKey = (blocks: readonly Primitive[]): Map<string, Primitive[]> => {
    const found = new Map<string, Primitive[]>();
    for (const block of blocks) {
      const key = blockKey(block);
      found.set(key, [...(found.get(key) ?? []), block]);
    }
    return found;
  };
  const before = byKey(was), after = byKey(now);
  const found: string[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key) ?? [], b = after.get(key) ?? [];
    const usedA = new Set<Primitive>(), usedB = new Set<Primitive>();
    for (const [x, y] of pairing(a, b)) {
      usedA.add(x); usedB.add(y);
      if (Math.abs(x.opacity - y.opacity) > CUT) found.push(`drawing ${drawing}: ${key} from ${x.opacity.toFixed(2)} to ${y.opacity.toFixed(2)}`);
    }
    for (const x of a) if (!usedA.has(x) && x.opacity > CUT) found.push(`drawing ${drawing}: ${key} went from ${x.opacity.toFixed(2)}`);
    for (const y of b) if (!usedB.has(y) && y.opacity > CUT) found.push(`drawing ${drawing}: ${key} came at ${y.opacity.toFixed(2)}`);
  }
  return found;
}

/**
 * The pairing of a key's copies in two drawings that moves them least in all,
 * and among those changes their strength least: every one-to-one pairing of
 * the smaller side into the larger, tried, since a key is drawn only a few
 * times; more than eight copies of one key is refused rather than guessed at.
 * Time: O(n!/(n-m)!) pairings for m copies against n.
 */
function pairing(a: readonly Primitive[], b: readonly Primitive[]): (readonly [Primitive, Primitive])[] {
  const flipped = a.length > b.length;
  const [few, many] = flipped ? [b, a] : [a, b];
  if (many.length > 8) throw new Error(`one key is drawn ${many.length} times`);
  let best: { distance: number; change: number; pairs: (readonly [Primitive, Primitive])[] } | null = null;
  const used = new Set<number>();
  const chosen: (readonly [Primitive, Primitive])[] = [];
  const choose = (index: number, distance: number, change: number): void => {
    if (index === few.length) {
      if (best === null || distance < best.distance - 1e-9 || (Math.abs(distance - best.distance) <= 1e-9 && change < best.change)) {
        best = { distance, change, pairs: [...chosen] };
      }
      return;
    }
    const x = few[index] as Primitive;
    many.forEach((y, at) => {
      if (used.has(at)) return;
      used.add(at);
      chosen.push(flipped ? [y, x] : [x, y]);
      choose(index + 1, distance + Math.hypot(x.x - y.x, x.y - y.y), change + Math.abs(x.opacity - y.opacity));
      chosen.pop();
      used.delete(at);
    });
  };
  choose(0, 0, 0);
  return (best as { pairs: (readonly [Primitive, Primitive])[] } | null)?.pairs ?? [];
}

test("a block that vanishes or jumps in opacity is a cut, and a hidden copy where it stands is not", () => {
  const block = (identity: string, opacity: number, x = 0): Primitive =>
    ({ kind: "text", key: `t:[${identity}]`, identity, opacity, x, y: 0, text: identity } as unknown as Primitive);
  assert.deepEqual(blockCuts([block("a", 1)], [], 7), ["drawing 7: text:a went from 1.00"]);
  assert.deepEqual(blockCuts([block("a", 0.9)], [block("a", 0.2)], 7), ["drawing 7: text:a from 0.90 to 0.20"]);
  assert.deepEqual(blockCuts([block("a", 0), block("a", 1)], [block("a", 1)], 7), []);
  assert.deepEqual(blockCuts([block("a", 1)], [block("a", 0.6, 40)], 7), []);
  // A hidden copy 10 right of the one seen, both panned 6 left: neither changed,
  // though each stands nearer the other's next place than its own.
  assert.deepEqual(blockCuts([block("a", 1, 0), block("a", 0, 10)], [block("a", 1, -6), block("a", 0, 4)], 7), []);
});

test("the SVG oracle catches faint cuts, inherited alpha, pattern strokes and opaque mask holes", () => {
  const draw = (alpha: number) => `<svg><defs><pattern id="h"><path d="M0 0L1 1" fill="none" stroke="cyan"/></pattern><mask id="m"><rect fill="white" width="10" height="10"/><rect data-ink='["hole"]' fill="black" opacity="${alpha}" width="3" height="3"/></mask></defs><g opacity=".5"><path data-ink='["shadow"]' d="M0 0H10V10H0Z" opacity="${alpha}"/><path data-ink='["hatch"]' d="M0 0H10V10H0Z" fill="url(#h)" mask="url(#m)"/></g></svg>`;
  const cut = (t: number) => inkOpacities(draw(t < .441 ? .037 : 0));
  const smooth = (t: number) => inkOpacities(draw(Math.max(0, .45 - t)));
  assert.ok(opacityCuts(cut, .43, cut(.43), .5, cut(.5)).some(one => one.includes("shadow")));
  assert.ok(opacityCuts(cut, .43, cut(.43), .5, cut(.5)).some(one => one.includes("hole")));
  assert.deepEqual(opacityCuts(smooth, .43, smooth(.43), .5, smooth(.5)), []);
  assert.equal(inkOpacities(draw(.1)).get('/["hatch"]/fill/pattern/path:0/stroke'), .5);
  const transient = (t: number) => inkOpacities(draw(t > .45 && t < .55 ? .037 : 0));
  assert.ok(opacityCuts(transient, .4, transient(.4), .6, transient(.6)).some(one => one.includes("shadow")));
  const closing = (t: number) => inkOpacities(`<svg><line data-ink='["line"]' x2="${Math.max(0, .5 - t)}" stroke="black"/></svg>`);
  assert.deepEqual(opacityCuts(closing, .4, closing(.4), .6, closing(.6)), []);
});

test("only a recorded binding's copy may appear at its source when the flight starts", () => {
  fc.assert(fc.property(fc.string(), fc.string(), fc.string(), (sourceKey, targetKey, value) => {
    const one = { sourceKey, targetKey, value, prepare: 1, progress: 0 } as SubstitutionPlacement;
    for (const id of [["mg-sub-value", sourceKey, targetKey], ["token", JSON.stringify([sourceKey, targetKey])],
      ["token", JSON.stringify(["shared", sourceKey, value])]]) {
      const key = `/${JSON.stringify(id)}/glyph/fill`;
      assert.ok(bindingBirth(key, [one]));
      assert.ok(!bindingBirth(key, [{ ...one, sourceKey: sourceKey + "unrelated" }]));
      assert.ok(!bindingBirth(key, [{ ...one, prepare: .5 }]));
      assert.ok(!bindingBirth(key, [{ ...one, progress: .01 }]));
    }
  }), { seed: 30001, numRuns: 200 });
});

test("fork predecessors account for each retired parent once and still detect lost or unrelated ink", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 24 }), fc.boolean(), fc.double({ min: 0, max: 0.49, noNaN: true }),
    (count, retained, faded) => {
      const node = (key: string, opacity = 1): Placement => ({
        key, x: 0, y: 0, opacity, points: [], scale: 1, fill: "", fillOpacity: 1,
        border: "", borderOpacity: 1, role: "symbol", texts: [{ text: "parent", color: "", opacity: 1 }],
        active: false, control: false, label: "", labelOpacity: 0,
      });
      const parent = node("parent"), unrelated = node("unrelated");
      const children = Array.from({ length: count }, (_, index) => node(`child${index}`));
      const copies = children.map(child => ({ parent, child: { ...parent, key: child.key } }));
      const was = [parent, unrelated], now = [...(retained ? [parent] : []), unrelated, ...children];
      const checked = forkPredecessors(was, now, copies, one => one.key);
      assert.deepEqual(cuts(checked, now, 1), []);
      assert.equal(checked.length, now.length);

      // A copy that loses strength still compares against the full parent.
      const fading = now.map(one => one.key === children[0]!.key ? { ...one, opacity: faded } : one);
      assert.ok(cuts(checked, fading, 1).some(one => one.includes(`${children[0]!.key} from 1.00`)));
      const lost = now.filter(one => one !== unrelated);
      assert.deepEqual(cuts(forkPredecessors(was, lost, copies, one => one.key), lost, 1), ["drawing 1: unrelated went from 1.00"]);
      assert.deepEqual(cuts(checked, [...now, node("unrecorded")], 1), ["drawing 1: unrecorded came at 1.00"]);

      // No observed copy means no exception for a retired parent.
      if (!retained) assert.deepEqual(cuts(forkPredecessors(was, [unrelated], [], one => one.key), [unrelated], 1),
        ["drawing 1: parent went from 1.00"]);
      else assert.ok(cuts(checked, now.map(one => one === parent ? { ...one, opacity: faded } : one), 1)
        .includes(`drawing 1: parent from 1.00 to ${faded.toFixed(2)}`));
    }), { seed: 29091, numRuns: 200 });
});

test("a fork copies visible settled ink when a promotion left a transparent predecessor at the same place", () => {
  fc.assert(fc.property(fc.boolean(), fc.double({ min: 0, max: 0.49, noNaN: true }), (reverse, faded) => {
    const ghost = { kind: "text", key: "t:[parent,0]", identity: "old", opacity: 0, text: "if", x: 0, y: 0 } as Primitive;
    const parent = { ...ghost, identity: "live", opacity: 1, text: "∪" } as Primitive;
    const rows = reverse ? [parent, ghost] : [ghost, parent];
    const selected = blockParents(rows).get(JSON.stringify(["text", "t", "parent", "0"]));
    assert.equal(selected, parent);
    const child = { ...parent, key: "t:[child,0]", identity: "child" } as Primitive;
    const before = forkPredecessors(rows, [parent, child], [{ parent, child }], blockKey);
    assert.deepEqual(blockCuts(before, [parent, child], 1), []);
    assert.ok(blockCuts(before, [parent, { ...child, opacity: faded }], 1).length > 0);
  }), { seed: 290933, numRuns: 100 });
});

const RUNS: [string, string][] = [
  ...Object.entries(BLOCK_CARRY_PROGRAMS).map(([name, source]): [string, string] => [`fitted carry ${name}`, source]),
  ["annotated-answer identity regression", DRAWING_REGRESSIONS.annotated],
  ...Object.entries(FORK_CONTINUITY_REGRESSIONS),
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
];

for (const [name, source] of RUNS) {
  test(`${name}: every emitted paint operation is continuous between drawings`, async () => {
    const run = runOf(await settledSource(source), settings);
    const plan = blocksOf(run, settings);
    let blockSvg = "";
    // What the block lane draws, less the editor's hit targets, which are laid
    // over a settled drawing alone and never seen.
    const blocks = (drawing: number): readonly Primitive[] => {
      let drawn: readonly Primitive[] = [];
      blockSvg = blockAt(run, drawing, settings, "none", (primitives) => { drawn = primitives; }, "run");
      return drawn.filter((primitive) => primitive.kind !== "hit");
    };
    const opening = frameAt(run, 0, settings, "run");
    let was = opening.nodes;
    let wasBlocks = blocks(0);
    let wasPaint = [inkOpacities(graphFrameSvg(opening, run.width, run.height)), inkOpacities(blockSvg)];
    for (let drawing = 1; drawing < run.count; drawing++) {
      const found: string[] = [];
      const frame = frameAt(run, drawing, settings, "run");
      const now = frame.nodes;
      const nowBlocks = blocks(drawing);
      const sample = sampleAt(run, drawing)!, previous = sampleAt(run, drawing - 1);
      const step = sample.index;
      const nowPaint = [inkOpacities(graphFrameSvg(frame, run.width, run.height)), inkOpacities(blockSvg)];
      // Refining a suspected cut in one lane must not render and retain the
      // other lane at all of those extra times. Each lane still inspects the
      // same actual drawings, midpoint samples and recursive intervals.
      const caches = nowPaint.map(ink => new Map<number, Map<string, number>>([[sample.amount, ink]]));
      const paint = (amount: number, lane: number): Map<string, number> => {
        const cache = caches[lane]!;
        const held = cache.get(amount);
        if (held !== undefined) return held;
        // Drawn as the run's drawings are, its holes paced by the run's own
        // drawings of the step (`drawnAt`), so a sample between two drawings
        // is a moment of the same motion.
        const svg = lane === 0 ? graphFrameSvg(drawnAt(run, { index: step, amount, duration: 0 }, settings.substitutionMotion,
          settings.progressCurve, settings.settleCurve, run.frames[0]!.still),
        run.width, run.height) : blockDrawingAt(plan, { index: step, amount, duration: 0 }, "none", undefined, "run");
        const ink = inkOpacities(svg);
        cache.set(amount, ink);
        return ink;
      };
      const from = previous?.index === step ? previous.amount : 0;
      // A step's replacements may hand a paint identity on at its first
      // drawing only, where the replacing node starts on the replaced one's ink.
      const replaced = from === 0 ? replacements(run, step) : [];
      if (from === 0) {
        const start = [paint(0, 0), paint(0, 1)];
        const aliases: [string, string][] = [];
        for (const birth of bagCopies(run.frames[step]!.bag)) {
          for (const child of run.prepared[step]!.slots.filter(one => one.cell === birth.cell)) {
            if (run.prepared[step - 1]!.slots.some(one => one.key === child.key)) continue;
            const parent = run.prepared[step - 1]!.slots.find(one => one.cell === birth.from &&
              one.at?.join() === [...birth.at, ...(child.at ?? [])].join());
            if (parent) {
              aliases.push([JSON.stringify(["node", parent.key]), JSON.stringify(["node", child.key])]);
              if ((child.at?.length ?? 0) > 0) aliases.push([
                JSON.stringify(["edge", parent.key]).slice(0, -1) + ",",
                JSON.stringify(["edge", child.key]).slice(0, -1) + ",",
              ]);
            }
          }
          const parents = blockParents(plan.primitives[step - 1]!);
          for (const child of plan.primitives[step]!) {
            const path = structuralPath(child.key);
            if (path?.[0] !== birth.cell) continue;
            const parent = parents.get(JSON.stringify([child.kind, child.key[0], birth.from, ...birth.at.map(String), ...path.slice(1)]));
            if (parent) for (const kind of [child.kind, "path"]) for (const suffix of ["", ":surface"]) for (const prefix of ["", "h:"]) aliases.push([
              JSON.stringify(["block", kind, prefix + (parent.identity || parent.key) + suffix]).slice(0, -1) + ",",
              JSON.stringify(["block", kind, prefix + (child.identity || child.key) + suffix]).slice(0, -1) + ",",
            ]);
          }
        }
        for (const [origin, arrival] of replaced) aliases.push(
          [JSON.stringify(["node", origin]), JSON.stringify(["node", arrival])],
          [JSON.stringify(["edge", origin]).slice(0, -1) + ",", JSON.stringify(["edge", arrival]).slice(0, -1) + ","],
        );
        for (const lane of [0, 1]) {
          const before = wasPaint[lane]!, after = start[lane]!, consumed = new Set<string>();
          for (const [key, alpha] of after) {
            let origin = key;
            if (alpha > .004 && !before.has(origin)) for (const [parent, child] of aliases) {
              if (key.includes(child) && before.has(key.replace(child, parent))) { origin = key.replace(child, parent); break; }
            }
            consumed.add(origin);
            if (Math.abs(alpha - (before.get(origin) ?? 0)) > .004)
              found.push(`${lane ? "blocks" : "graph"} step ${step} opening ${key}: ${before.get(origin) ?? 0} -> ${alpha}`);
          }
          for (const [key, alpha] of before) if (!consumed.has(key) && alpha > .004)
            found.push(`${lane ? "blocks" : "graph"} step ${step} retires ${key} at ${alpha}`);
        }
        wasPaint = start;
      }
      caches.forEach((cache, lane) => cache.set(from, wasPaint[lane]!));
      for (const [lane, index] of [["graph", 0], ["blocks", 1]] as const) {
        const accounted = (key: string, amount: number, before: number, after: number): boolean => {
          if (before !== 0 || after === 0) return false;
          // A recorded value copy becomes visible over its source as flight
          // starts. It is the same source ink, not an unrelated arrival.
          const progress = lane === "graph" ? settings.progressCurve.at(amount) : amount;
          const placements = interpolateSubstitutions(run.prepared[step - 1]!.substitutions,
            run.prepared[step]!.substitutions, progress, settings.substitutionMotion, lane === "graph");
          const routes = lane === "graph" ? placements : interpolateSubstitutions(plan.routed[step - 1]!, plan.routed[step]!, amount, plan.motion);
          return bindingBirth(key, routes);
        };
        found.push(...opacityCuts(t => paint(t, index), from, wasPaint[index]!, sample.amount, nowPaint[index]!, accounted)
          .map(issue => `${lane} drawing ${drawing}, step ${step}: ${issue}`));
      }
      const births = previous?.index === step ? [] : bagCopies(run.frames[step]!.bag);
      const copies: { parent: Placement; child: Placement }[] = [];
      const blockCopies: { parent: Primitive; child: Primitive }[] = [];
      const parents = blockParents(births.length === 0 ? [] : wasBlocks);
      for (const birth of births) {
        // Count a recorded copy against its parent, not against absent ink.
        // Unrelated arrivals still have no predecessor and remain cuts.
        for (const node of run.frames[step]!.nodes.filter(one => one.cell === birth.cell)) {
          if (was.some(one => one.key === node.key)) continue;
          if ((now.find(one => one.key === node.key)?.opacity ?? 0) <= CUT) continue;
          const origin = run.frames[step - 1]!.nodes.find(one => one.cell === birth.from && one.at?.join() === [...birth.at, ...(node.at ?? [])].join());
          const parent = was.find(one => one.key === origin?.key);
          if (parent !== undefined) copies.push({ parent, child: { ...parent, key: node.key } });
        }
        for (const block of nowBlocks) {
          if (block.opacity <= CUT) continue;
          const path = structuralPath(block.key);
          if (path?.[0] !== birth.cell || wasBlocks.some(one => blockKey(one) === blockKey(block))) continue;
          const parent = parents.get(JSON.stringify([block.kind, block.key[0], birth.from, ...birth.at.map(String), ...path.slice(1)]));
          if (parent !== undefined) blockCopies.push({ parent, child: { ...parent, key: block.key, identity: block.identity } });
        }
      }
      for (const [origin, arrival] of replaced) {
        if (was.some(one => one.key === arrival) || (now.find(one => one.key === arrival)?.opacity ?? 0) <= CUT) continue;
        const parent = was.find(one => one.key === origin);
        if (parent !== undefined) copies.push({ parent, child: { ...parent, key: arrival } });
      }
      if (copies.length > 0) {
        // Provenance licenses a copy only if the renderer starts it on its
        // parent's ink. This independently rejects an opaque teleport.
        const opening = new Map(interpolate(run.prepared[step - 1]!, run.prepared[step]!, 0).nodes.map(one => [one.key, one]));
        const glyphs = (one: Placement) => one.texts.filter(text => text.opacity > 0);
        for (const { parent, child } of copies) {
          const copy = opening.get(child.key);
          assert.ok(copy !== undefined, `drawing ${drawing}: ${child.key} has no opening copy`);
          assert.ok(Math.hypot(copy.x - parent.x, copy.y - parent.y) < 1e-8, `drawing ${drawing}: ${child.key} starts away from ${parent.key}`);
          assert.equal(copy.opacity, parent.opacity, `drawing ${drawing}: ${child.key} starts at a different strength`);
          assert.deepEqual(glyphs(copy), glyphs(parent), `drawing ${drawing}: ${child.key} starts with different ink`);
          assert.equal(copy.points.length, parent.points.length);
          assert.ok(copy.points.every(([x, y], at) => Math.hypot(x - parent.points[at]![0], y - parent.points[at]![1]) < 1e-8),
            `drawing ${drawing}: ${child.key} starts with a different outline`);
        }
      }
      found.push(...cuts(forkPredecessors(was, now, copies, one => one.key), now, drawing));
      found.push(...blockCuts(forkPredecessors(wasBlocks, nowBlocks, blockCopies, blockKey), nowBlocks, drawing));
      was = now;
      wasBlocks = nowBlocks;
      wasPaint = nowPaint;
      assert.deepEqual(found.slice(0, 32), []);
    }
  });
}
