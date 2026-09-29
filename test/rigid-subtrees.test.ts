/**
 * Purpose: hold the rule a rewrite is animated by, in both lanes: a subtree the
 *   step did not change is carried as one block with its parent, fitting as a
 *   whole when it enters a block slot while its glyphs retain their proportions,
 *   and only what the step changed animates; a local binder (let, chain, case) binds inside
 *   its own call without ever opening a rule box; and a `let*` fires its
 *   defining rule beside the call.
 * Assumes: the run says what each step did, independently of either lane's
 *   identity code: `redexes` where it rewrote (below a redex a position is no
 *   longer the same position), `stepCarries` which subterms it carried and to
 *   where, within a cell and across cells, and
 *   the binding groups and the copies a `match` carries onto its pattern,
 *   whose holes the substitution lane animates by design, each with
 *   everything under it, which for a rest pattern's gap is the marker and
 *   variable the landing run covers
 *   [source 2026-09-27T17:29:20+10:00: src/reduce-model.ts `redexes` and
 *   `moves`; src/regions.ts `stepCarries` and `bindingGroups`].
 * Owns resources: an engine of its own for each catalog example and recorded
 *   program, through `settledSource`, and one engine shared by the generated
 *   binder programs, which register nothing a later program could read;
 *   each is disposed however its programs end [source
 *   2026-09-27T17:29:20+10:00: test/programs.ts `settledSource` and this
 *   file's `after`].
 */

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fc from "fast-check";
import { Expression, type Atom, type MeTTa } from "tsmetta";
import { engineHeads, readerTokens } from "../src/analysis.js";
import { blockDrawing, type BlockPlan } from "../src/animation.js";
import { structuralPath, type Primitive } from "../src/blocks.js";
import { atomKey } from "../src/canonical.js";
import { learnHeads, learnTokens } from "../src/color.js";
import { open, text } from "../src/engine.js";
import type { Placement } from "../src/frames.js";
import type { AtomPath, ReductionFrame } from "../src/reduce-model.js";
import { bindingGroups, cellsOf, fetchGroups, stepCarries } from "../src/regions.js";
import { DEFAULT_GRAPHER_SETTINGS as settings } from "../src/settings.js";
import { cellOf } from "../src/stage.js";
import { CATALOG } from "../src/workspace/catalog.js";
import { reduceWorkspace } from "../src/workspace/reduce.js";
import { blocksOf, frameAt, runOf } from "../src/workspace/run.js";
import { stepDrawings, type Run } from "../src/workspace/model.js";
import { PROGRAMS, settledSource } from "./programs.js";
import { DRAWING_REGRESSIONS } from "./drawing-regressions.js";
import { BLOCK_CARRY_PROGRAMS } from "./block-carry-programs.js";

/** A subtree a step carries: where it stood, where it stands, and what says so. */
interface Carried {
  readonly from: readonly [string, AtomPath];
  readonly to: readonly [string, AtomPath];
  readonly why: string;
}

function subterm(atom: Atom | undefined, path: AtomPath): Atom | undefined {
  let current = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) return undefined;
    current = current.items[index];
  }
  return current;
}

const prefixOf = (prefix: AtomPath, path: AtomPath): boolean =>
  prefix.length <= path.length && prefix.every((step, at) => path[at] === step);

/**
 * Every subtree the step from `was` to `now` leaves as it was, read off the run
 * alone.
 *
 * A subtree at the same position in the same cell, equal on both sides and not
 * inside anything the step rewrote, is untouched; below a redex a position is
 * not the same position any more, so equality there would be coincidence. A
 * subterm the run says it CARRIED -- a promotion, a move, a rule body replacing
 * its call -- is the same subtree at its new place, and so is each part of a
 * `let*` the step expanded, read off the two terms by what `let*` means rather
 * than off anything the walk records, since the walk recording nothing is the
 * failure this has to catch: `(let* ((P V) R...) B)` becomes
 * `(let P V (let* (R...) B))`, one unfolding of the engine's recursive clause
 * [source: tsmetta@0.0.1-alpha.2 _runtime/engine/translator/runtime.pl lines
 * 24-25, `letstar_to_rec_let`]. `P`, `V`, every later pair and `B` are the
 * parts carried; the form itself becomes the `let`, and the inner `let*` is a
 * form the rewrite built around the rest, so its head is new rather than the
 * `let*` carried down.
 *
 * Two things change a subtree without the step having changed it, and a
 * subtree holding either is left to the rule deciding it, while what stands
 * beside them is still held to this one: a hole a binding is filling, on
 * either side of the step, which the substitution lane animates; and a slot
 * the step before rewrote, whose container settles now, which is the slot's
 * and not the subtree's (docs/journal/2026-09-04, "the container belongs to
 * the SLOT").
 */
function carriedBy(was: ReductionFrame, now: ReductionFrame, next: ReductionFrame | undefined): Carried[] {
  const cellsWas = cellsOf(was);
  const cellsNow = cellsOf(now);
  const termWas = new Map(cellsWas.map((cell, at) => [cell, was.frontier[at] as Atom]));
  const termNow = new Map(cellsNow.map((cell, at) => [cell, now.frontier[at] as Atom]));
  const offset = now.focus?.[0] ?? 0;
  const rewritten = new Map<string, AtomPath[]>();
  for (const [head, at] of now.redexes) {
    const cell = cellsNow[offset + head];
    if (cell !== undefined) rewritten.set(cell, [...(rewritten.get(cell) ?? []), at]);
  }
  const busy = new Map<string, AtomPath[]>();
  const mark = (cell: string, path: AtomPath): void => { busy.set(cell, [...(busy.get(cell) ?? []), path]); };
  const holes = new Map<string, AtomPath[]>();
  for (const [frame, after] of [[was, now], [now, next], [next, undefined]] as const) {
    if (frame === undefined) continue;
    for (const group of [...bindingGroups(frame), ...fetchGroups(frame, after)]) {
      for (const hole of group.holes) {
        mark(group.into, hole.at ?? hole.path);
        holes.set(group.into, [...(holes.get(group.into) ?? []), hole.at ?? hole.path]);
      }
    }
  }
  for (const [head, at] of was.redexes) {
    const cell = cellsWas[(was.focus?.[0] ?? 0) + head];
    if (cell !== undefined) mark(cell, at);
  }
  // A place holds something busy, or lies inside a hole a value lands in.
  const holds = ([cell, path]: readonly [string, AtomPath]): boolean =>
    (busy.get(cell) ?? []).some((spot) => prefixOf(path, spot)) ||
    (holes.get(cell) ?? []).some((hole) => prefixOf(hole, path));
  const same = (a: Atom | undefined, b: Atom | undefined): boolean =>
    a !== undefined && b !== undefined && atomKey(a) === atomKey(b);
  const found: Carried[] = [];
  for (const [cell, before] of termWas) {
    const after = termNow.get(cell);
    if (after === undefined) continue;
    const redexes = rewritten.get(cell) ?? [];
    const pending: AtomPath[] = [[]];
    while (pending.length > 0) {
      const path = pending.pop() as AtomPath;
      if (redexes.some((redex) => redex.length < path.length && prefixOf(redex, path))) continue;
      const x = subterm(before, path);
      const y = subterm(after, path);
      const untouched = same(x, y) && !redexes.some((redex) => redex.length === path.length && prefixOf(redex, path));
      if (untouched && !holds([cell, path])) {
        found.push({ from: [cell, path], to: [cell, path], why: "untouched" });
        continue;
      }
      if (x instanceof Expression && y instanceof Expression && x.items.length === y.items.length) {
        for (let index = 0; index < x.items.length; index += 1) pending.push([...path, index]);
      }
    }
  }
  // What the run says the step carried: promotions, the walk's moves, a rule
  // body replacing its call, a branch, a join and a store, each held here
  // where it arrives whole, which is where both lanes carry everything inside.
  for (const [fromCell, from, toCell, to, whole] of stepCarries(was, now)) {
    if (whole) found.push({ from: [fromCell, from], to: [toCell, to], why: fromCell === toCell ? "carried" : `carried from ${fromCell}` });
  }
  return found.filter(({ from, to }) => !holds(from) && !holds(to));
}

/** Where a primitive is drawn. */
const spot = (primitive: Primitive): readonly [number, number] =>
  primitive.kind === "path" ? [primitive.tx, primitive.ty] : [primitive.x, primitive.y];

/**
 * A lane's own primitives under one subtree, by kind and path inside the
 * subtree, less the box a slot draws round a leaf that stands in it: a leaf
 * has a glyph at its own path, and a backing at the same path is its slot's
 * container, not the leaf's (a hole's pill is the hole's, and its glyph is
 * drawn bold).
 */
function blocksUnder(primitives: readonly Primitive[], [cell, path]: readonly [string, AtomPath]): Map<string, Primitive> {
  const root = [cell, ...path.map(String)];
  const glyphs = new Map<string, Primitive>();
  for (const primitive of primitives) {
    if (primitive.kind === "text") glyphs.set(primitive.key.slice(2), primitive);
  }
  const found = new Map<string, Primitive>();
  for (const primitive of primitives) {
    if (primitive.kind === "hit") continue;
    const at = structuralPath(primitive.key);
    if (at === null || at.length < root.length || !root.every((part, index) => at[index] === part)) continue;
    const glyph = glyphs.get(primitive.key.slice(2));
    if (primitive.kind === "path" && glyph !== undefined && glyph.role !== "variable" && glyph.text !== "()") continue;
    found.set(`${primitive.kind} ${at.slice(root.length).join(",")}`, primitive);
  }
  return found;
}

/** Every way the block lane draws a carried subtree as anything but one block moving. */
function blockBreaks(plan: BlockPlan, turn: number, carried: readonly Carried[]): string[] {
  const broken: string[] = [];
  const was = plan.primitives[turn - 1] as readonly Primitive[];
  const now = plan.primitives[turn] as readonly Primitive[];
  for (const [at, sample] of plan.samples.entries()) {
    if (sample.index !== turn) continue;
    const index = at + 1;
    let visible: readonly Primitive[] = [];
    blockDrawing(plan, index, "none", (primitives) => { visible = primitives; });
    const drawn = new Map(visible.map((primitive) => [primitive.key, primitive]));
    for (const { from, to, why } of carried) {
      const old = blocksUnder(was, from);
      const fresh = blocksUnder(now, to);
      const where = `drawing ${index}, ${why} ${from.join(":")} -> ${to.join(":")}`;
      let delta: readonly [number, number] | null = null;
      // Shapes, glyphs and anchors share one scale under the user's 16:30
      // uniform-fit ruling (2026-09-29-values-fit-their-slots.md).
      // An untouched block only translates.
      const glyph = [...fresh].find(([part, p]) => p.kind === "text" && old.has(part) && drawn.has(p.key));
      const leavingGlyph = glyph && old.get(glyph[0])!;
      const shownGlyph = glyph && drawn.get(glyph[1].key)!;
      const glyphScale = why === "untouched" || !shownGlyph || !leavingGlyph ? 1 : shownGlyph.size / leavingGlyph.size;
      const backing = [...fresh].find(([part, p]) => p.kind === "path" && old.has(part) && drawn.has(p.key));
      const leavingBox = backing && old.get(backing[0])!;
      const shownBox = backing && drawn.get(backing[1].key)!;
      const sx = why === "untouched" ? 1 : shownBox && leavingBox ? shownBox.w / leavingBox.w : glyphScale;
      const sy = why === "untouched" ? 1 : shownBox && leavingBox ? shownBox.h / leavingBox.h : glyphScale;
      assert.ok(Number.isFinite(sx) && sx > 0 && Number.isFinite(sy) && sy > 0,
        `${where}: the carried backing has no measurable positive fit`);
      if (Math.abs(sx - sy) > 1e-6 || Math.abs(sx - glyphScale) > 1e-6) {
        broken.push(`${where}: backing and glyphs disagree on their uniform scale: ${sx}, ${sy}, ${glyphScale}`);
      }
      for (const [part, arriving] of fresh) {
        const leaving = old.get(part);
        const shown = drawn.get(arriving.key);
        if (leaving === undefined) { broken.push(`${where}: ${part} has nothing it came from`); continue; }
        if (shown === undefined) { broken.push(`${where}: ${part} is not drawn`); continue; }
        // A glyph spelled anew, a variable renamed on the way, crossfades its
        // spelling, and both spellings travel with the rest.
        const respelled = shown.kind === "text" && leaving.kind === "text" && shown.text !== leaving.text;
        const companion = drawn.get(`${leaving.key}:x`);
        if (!respelled && shown.opacity < 1 - 1e-9) broken.push(`${where}: ${part} fades to ${shown.opacity.toFixed(3)}`);
        if (!respelled && drawn.has(`${arriving.key}:x`)) broken.push(`${where}: ${part} crosses over rather than moving`);
        if (shown.kind === "text" && (Math.abs((shown.textScaleX ?? 1) - (leaving.textScaleX ?? 1)) > 1e-6 ||
          Math.abs(shown.size / leaving.size - glyphScale) > 1e-6)) {
          broken.push(`${where}: ${part} changes proportions or leaves its common glyph scale`);
        }
        if (shown.kind === "path") {
          const numbers = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
          const original = (leaving.path.match(numbers) ?? []).map(Number);
          const fitted = (shown.path.match(numbers) ?? []).map(Number);
          if (shown.path.replace(numbers, "#") !== leaving.path.replace(numbers, "#") ||
            fitted.some((value, i) => Math.abs(value - original[i]! * (i % 2 ? sy : sx)) > .02)) {
            broken.push(`${where}: ${part} changes shape outside its common fit`);
          }
        }
        const [x0, y0] = spot(leaving);
        const [x1, y1] = spot(shown);
        const moved: readonly [number, number] = [x1 - x0 * sx, y1 - y0 * sy];
        if (respelled && companion !== undefined) {
          const [x2, y2] = spot(companion);
          if (Math.abs(x2 - x1) > 1e-6 || Math.abs(y2 - y1) > 1e-6) broken.push(`${where}: ${part}'s old spelling stays behind`);
        }
        if (delta === null) delta = moved;
        else if (Math.abs(moved[0] - delta[0]) > 1e-6 || Math.abs(moved[1] - delta[1]) > 1e-6) {
          broken.push(`${where}: ${part} moves by ${moved.map((v) => v.toFixed(2))} where the rest move by ${delta.map((v) => v.toFixed(2))}`);
        }
      }
    }
  }
  return broken;
}

/**
 * Every way the graph lane draws a carried subtree as anything but one block.
 *
 * The graph draws a rule body smaller than the call it replaces, so a carried
 * subtree may change scale on the way. What it may not do is come apart: each
 * node's offset from the subtree's root is, at every drawing, one and the same
 * blend of its offset before and after, which is a translation where the two
 * agree and a translation and a scale where they differ by a scale.
 */
function graphBreaks(run: Run, turn: number, carried: readonly Carried[]): string[] {
  const broken: string[] = [];
  const was = run.prepared[turn - 1]!.slots;
  const now = run.prepared[turn]!.slots;
  const under = (slots: typeof was, [cell, path]: readonly [string, AtomPath]) =>
    new Map(slots.filter((slot) => cellOf(slot) === cell && prefixOf(path, slot.at ?? []))
      .map((slot) => [(slot.at ?? []).slice(path.length).join(","), slot] as const));
  for (const index of stepDrawings(run, turn).slice(1)) {
    const drawn = new Map<string, Placement>(frameAt(run, index, settings).nodes.map((node) => [node.key, node]));
    for (const { from, to, why } of carried) {
      const old = under(was, from);
      const fresh = under(now, to);
      if (fresh.size === 0) continue;
      const where = `drawing ${index}, ${why} ${from.join(":")} -> ${to.join(":")}`;
      const rootOld = old.get("");
      const rootNew = fresh.get("");
      // The graph draws an expression's head as its node's label, so a head
      // carried on its own has no node of its own on that side to hold.
      if (rootOld === undefined || rootNew === undefined) continue;
      const rootShown = drawn.get(rootNew.key);
      if (rootShown === undefined) {
        broken.push(`${where}: its root is not drawn`);
        continue;
      }
      const offsets: [number, number, number, number, number, number, string][] = [];
      for (const [part, arriving] of fresh) {
        const leaving = old.get(part);
        const shown = drawn.get(arriving.key);
        if (leaving === undefined) { broken.push(`${where}: node ${part} has nothing it came from`); continue; }
        if (shown === undefined) { broken.push(`${where}: node ${part} is not drawn`); continue; }
        if (shown.opacity < 1 - 1e-9) broken.push(`${where}: node ${part} fades to ${shown.opacity.toFixed(3)}`);
        offsets.push([
          leaving.x - rootOld.x, leaving.y - rootOld.y,
          arriving.x - rootNew.x, arriving.y - rootNew.y,
          shown.x - rootShown.x, shown.y - rootShown.y, part,
        ]);
      }
      // The one blend that fits every node best, then how far each is from it.
      let numerator = 0;
      let denominator = 0;
      for (const [ax, ay, bx, by, sx, sy] of offsets) {
        numerator += (sx - ax) * (bx - ax) + (sy - ay) * (by - ay);
        denominator += (bx - ax) ** 2 + (by - ay) ** 2;
      }
      const blend = denominator < 1e-12 ? 0 : numerator / denominator;
      for (const [ax, ay, bx, by, sx, sy, part] of offsets) {
        const ex = ax + (bx - ax) * blend;
        const ey = ay + (by - ay) * blend;
        if (Math.hypot(sx - ex, sy - ey) > 1e-3) {
          broken.push(`${where}: node ${part} is ${Math.hypot(sx - ex, sy - ey).toFixed(2)} off the one blend its subtree is drawn at`);
        }
      }
    }
  }
  return broken;
}

/** Every break of the rule over a whole run, in both lanes, capped for the message. */
function breaks(semantic: readonly ReductionFrame[]): string[] {
  const run = runOf(semantic, settings);
  const plan = blocksOf(run, settings);
  const found: string[] = [];
  for (let turn = 1; turn < semantic.length; turn += 1) {
    const carried = carriedBy(semantic[turn - 1] as ReductionFrame, semantic[turn] as ReductionFrame, semantic[turn + 1]);
    for (const problem of blockBreaks(plan, turn, carried)) found.push(`blocks, turn ${turn}: ${problem}`);
    for (const problem of graphBreaks(run, turn, carried)) found.push(`graph, turn ${turn}: ${problem}`);
  }
  return found;
}

let engine: MeTTa;
before(async () => {
  engine = await open();
  learnHeads(engineHeads(engine));
  learnTokens(readerTokens(engine));
});
after(() => engine.dispose());

const reduced = (source: string): readonly ReductionFrame[] => reduceWorkspace(engine, source);

const RUNS: [string, string][] = [
  ...Object.entries(BLOCK_CARRY_PROGRAMS).map(([name, source]): [string, string] => [`fitted carry ${name}`, source]),
  ["random-library copied-subtree regression", DRAWING_REGRESSIONS.random],
  ...CATALOG.map((example): [string, string] => [`the ${example.id} example`, example.source]),
  ...Object.entries(PROGRAMS),
];

for (const [name, source] of RUNS) {
  test(`${name}: every subtree a step leaves alone is drawn as one block in both lanes`, async () => {
    assert.deepEqual(breaks(await settledSource(source)).slice(0, 12), []);
  });
}

/** A small value: a digit, or one arithmetic step over two. */
const value: fc.Arbitrary<string> = fc.oneof(
  fc.integer({ min: 1, max: 9 }).map(String),
  fc.tuple(fc.constantFrom("+", "*", "-"), fc.integer({ min: 1, max: 9 }), fc.integer({ min: 1, max: 9 }))
    .map(([op, a, b]) => `(${op} ${a} ${b})`),
);

/** One local binder whose body reads what it binds. */
const binder: fc.Arbitrary<string> = fc.oneof(
  fc.tuple(value, fc.constantFrom("+", "*")).map(([v, op]) => `(let $x ${v} (${op} $x $x))`),
  fc.tuple(value, value).map(([a, b]) => `(let (pair $x $y) (pair ${a} ${b}) (+ $x $y))`),
  fc.tuple(value, fc.constantFrom("+", "*")).map(([v, op]) => `(chain ${v} $y (${op} $y 1))`),
  fc.tuple(value, value).map(([a, b]) => `(case (pair ${a} ${b}) (((pair $a $b) (+ $a $b)) ($z 0)))`),
);

/** A binder alone, or beside a sibling the binder's steps must leave standing. */
const program: fc.Arbitrary<string> = fc.oneof(
  binder,
  fc.tuple(binder, value).map(([b, v]) => `(pair ${b} ${v})`),
  fc.tuple(value, binder).map(([v, b]) => `(pair ${v} ${b})`),
).map((call) => `!${call}`);

test("a generated local binder binds inside its call, never in a rule box, and moves only what it changes", () => {
  fc.assert(fc.property(program, (source) => {
    const semantic = reduced(source);
    for (const frame of semantic) assert.deepEqual(frame.matches, [], `${source}: a binder opened a rule instance`);
    const plan = blocksOf(runOf(semantic, settings), settings);
    for (const turn of plan.regions) {
      assert.ok(turn.every((region) => region.style !== "rule"), `${source}: a binder drew a rule box`);
    }
    assert.deepEqual(breaks(semantic).slice(0, 12), [], source);
  }), { seed: 927, numRuns: 24, verbose: 1 });
});

/** A `let*`, alone or beside a sibling, which fires its defining rules (src/rules.metta). */
const starred: fc.Arbitrary<string> = fc.tuple(value, value, fc.boolean()).map(([a, b, beside]) => {
  const call = `(let* (($x ${a}) ($y (+ $x ${b}))) (* $x $y))`;
  return `!${beside ? `(pair ${call} 1)` : call}`;
});

test("a generated let* fires its defining rules beside the call, and each step moves only what it changes", () => {
  fc.assert(fc.property(starred, (source) => {
    const semantic = reduced(source);
    assert.ok(semantic.some((frame) => frame.matches.some((match) => text(match.atom).startsWith("(= (let* "))), `${source}: no rule fires`);
    assert.deepEqual(breaks(semantic).slice(0, 12), [], source);
  }), { seed: 928, numRuns: 12, verbose: 1 });
});
