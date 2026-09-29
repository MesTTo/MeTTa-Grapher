/**
 * Purpose: hold every drawing the canvas plays to changing gradually: no node
 *   or block appears, disappears, or changes its opacity by more than half
 *   between two consecutive drawings, in either lane, the drawings where one
 *   step ends and the next begins included, so nothing is drawn in fewer than
 *   two frames. A recorded fork may duplicate an identity at full strength:
 *   its predecessor is the parent at the corresponding atom path. A parent
 *   replaced by visible copies is accounted for by those copies, once; a
 *   parent still drawn remains subject to the opacity check [tested
 *   2026-09-29T02:07:00+10:00: "fork predecessors account for each retired
 *   parent once and still detect lost or unrelated ink", 200 cases, and the
 *   four programs in `FORK_CONTINUITY_REGRESSIONS`].
 * Assumes: `runOf` paces a run as the workspace does, by time alone, and the
 *   workspace draws it through the run's camera [source
 *   2026-09-27T09:16:12+10:00: src/workspace/run.ts `runOf`, `frameAt` and
 *   `blockAt`, and src/workspace/app.ts, which draws a card with the "run"
 *   camera].
 * Owns resources: one engine per run, through `settledSource`, which disposes
 *   it however the run ends [source 2026-09-27T09:16:12+10:00: test/programs.ts
 *   `settledSource`, its `finally`].
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { interpolate, type Placement } from "../src/frames.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { sampleAt } from "../src/workspace/model.js";
import { blockAt, frameAt, runOf } from "../src/workspace/run.js";
import { PROGRAMS, settledSource } from "./programs.js";
import { DRAWING_REGRESSIONS, FORK_CONTINUITY_REGRESSIONS } from "./drawing-regressions.js";
import { BLOCK_CARRY_PROGRAMS } from "./block-carry-programs.js";

/** A cut: more than this share of a node's opacity between two drawings. */
const CUT = 0.5;

/** The identity the block renderer pairs, with unassigned identities kept apart. */
const blockKey = (block: Primitive): string => `${block.kind}:${block.identity === "" ? block.key : block.identity}`;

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
  // A node renamed where a step ends is one node: the same text in the same place.
  const same = (x: Placement, y: Placement): boolean =>
    Math.hypot(x.x - y.x, x.y - y.y) < 1 && x.label === y.label && JSON.stringify(x.texts.map((t) => t.text)) === JSON.stringify(y.texts.map((t) => t.text));
  for (const x of went) {
    const at = came.findIndex((y) => same(x, y));
    if (at >= 0) { came.splice(at, 1); continue; }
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
  test(`${name}: no node or block is cut in or out between two drawings`, async () => {
    const run = runOf(await settledSource(source), settings);
    // What the block lane draws, less the editor's hit targets, which are laid
    // over a settled drawing alone and never seen.
    const blocks = (drawing: number): readonly Primitive[] => {
      let drawn: readonly Primitive[] = [];
      blockAt(run, drawing, settings, "none", (primitives) => { drawn = primitives; }, "run");
      return drawn.filter((primitive) => primitive.kind !== "hit");
    };
    const found: string[] = [];
    let was = frameAt(run, 0, settings, "run").nodes;
    let wasBlocks = blocks(0);
    for (let drawing = 1; drawing < run.count; drawing++) {
      const now = frameAt(run, drawing, settings, "run").nodes;
      const nowBlocks = blocks(drawing);
      const step = sampleAt(run, drawing)!.index;
      const births = sampleAt(run, drawing - 1)?.index === step ? [] : run.frames[step]!.bag?.born ?? [];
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
    }
    assert.deepEqual(found.slice(0, 8), []);
  });
}
