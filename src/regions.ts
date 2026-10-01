/**
 * Purpose: say which box every form of a run belongs in, and which subterms
 *   each step carries from one cell into another, so both lanes draw the same
 *   containment and keep the same identities from the same frames.
 * Assumes: a frame names its heads through `slots`, or has them numbered `h0`,
 *   `h1` here; a call cell's branch is written after a `~` and a matched equation's
 *   mark begins with `m` [source 2026-09-27T09:16:12+10:00: `cellsOf` below,
 *   src/payload.ts `framesInProgram`, which writes `<slot>~<name>` and
 *   `<slot>~m<path>`, and src/cells.ts `callCell`].
 * Guarantees: a space is a box, a hyperpose is a box INSIDE the space its call
 *   addresses, and a rule being matched is a box beside the call. The answer is
 *   the same whatever order the keys arrive in, and a box whose space is not
 *   known stands on the stage rather than being dropped, so a branch is never
 *   placed into a box that does not exist [tested 2026-09-27T08:55:09+10:00:
 *   test/regions.test.ts].
 * Decides: a call and the branches it becomes SHARE one box, because they are
 *   the same thing at two moments and giving each its own reserves the same
 *   content twice [tested 2026-09-27T08:55:09+10:00: test/regions.test.ts].
 * `stepCarries` answers what the walk records and pairs each other cell a step
 *   made with what the step used up only where the two terms bear it out,
 *   uniquely and whole on one side, up to the spelling of variables
 *   [tested 2026-09-27T09:12:48+10:00: test/step-carries.test.ts, every step
 *   of the 8 catalog examples and the 16 recorded programs and 1,200
 *   generated steps].
 *   A join's whole-cell redex also names a retained collection destination;
 *   the consumed item cells remain distinct through their ordered carries
 *   [tested 2026-09-29T21:33:04+10:00: test/step-carries.test.ts,
 *   ai-battery-0/ai-tmp/ai-regressions-202-focused.log].
 *   A whole carried subtree owns every destination under it; only partial
 *   carries leave descendants independent [source
 *   2026-09-29T08:04:09+10:00: src/regions.ts:stepCarries destination trie].
 * `rewrittenRedexes` keeps each recorded redex whose term changed, up to the
 *   spelling of variables, so a fork point is not read as a computation, and
 *   keeps it once however often the trace names it [tested
 *   2026-09-30T10:26:04+10:00: test/computed-rewrites.test.ts,
 *   stdlib-minimal-metta step 74 in both lanes; assumed
 *   2026-10-06T14:23:09+11:00, not run on this commit:
 *   test/visual-continuity.test.ts "duplicate trace evidence does not change a
 *   replacement in either view"].
 * `probeGroups`, `litPlaces` and `lambdaAround` read what both lanes draw of a
 *   step from its frame alone: each value a `case` tried against a row that
 *   refused it, the forms the step lights, and the lambda a fill crosses into
 *   [tested 2026-09-28T01:23:42+10:00: test/swallow.test.ts, the probe, the
 *   lit forms and the capture drawn in both lanes].
 * `fetchGroups` carries taken copies from their stored cells onto each
 *   alternative's pattern; candidate verdicts remain in the field
 *   [tested 2026-09-28T23:13:51+10:00: test/match-walk.test.ts, taken-copy
 *   routes and separate landing heads in both lanes].
 * A state's value has one cell, `stateCell`, in a box of its own, `state:`
 *   and its handle; `storedCell` finds it by its store as the frame names it,
 *   as it finds a space's atoms, and `stepCarries` carries each value a step
 *   writes into a state from its form into that cell, whole
 *   [tested 2026-09-28T20:03:20+10:00: test/state-walk.test.ts "each state
 *   holds what the engine says it holds, from the step that makes it, and
 *   each write and read carries its value", 24 generated programs of one to
 *   three states].
 */

import { byCodePoint, Expression, type Atom } from "tsmetta";
import { alphaKey } from "tsmetta/matching";
import { callCell, compareMarks, slotOf } from "./cells.js";
import {
  Region,
} from "./field.js";
import { atomKey } from "./canonical.js";
import { isLambda } from "./lambda.js";
import type { AtomPath, ReductionFrame, StoredRef } from "./reduce-model.js";
import { substitutionRecords, type BindingRecord } from "./substitution.js";

/**
 * What every head on screen is called, one name per frontier head.
 *
 * A frame that names no slots is numbered here rather than by each caller, so
 * the fallback naming is in one place and every reader of a frame agrees on
 * what its heads are called.
 */
export function cellsOf(semantic: ReductionFrame): readonly string[] {
  return (
    semantic.slots ?? semantic.frontier.map((_atom, position) => `h${position}`)
  );
}

/** How a state's cell key begins (`stateCell`). */
const STATE_CELL = "v:";

/** The cell a state's value is drawn in, by the handle the engine made for the state. */
export function stateCell(handle: string): string {
  return `${STATE_CELL}${handle}`;
}

/**
 * Whether a cell draws what a state holds: one cell per state the program
 * makes (`stateCell`), in the state's own box (`withNames` in
 * src/program.ts). It is the state's value, not a graph of the program's, so
 * it is read, written and carried as the state's and never taken out of it.
 */
export function isStateCell(cell: string): boolean {
  return cell.startsWith(STATE_CELL);
}

/** Rule instances and the exact call positions they replace, from trace provenance.
 * Time/space: O(matches + redexes + output); repeated evidence is one destination.
 * [tested 2026-09-27T03:05:04+10:00: test/visual-continuity.test.ts]
 */
export function ruleReplacements(before: ReductionFrame, after: ReductionFrame): [string, string, readonly number[]][] {
  const was = cellsOf(before), now = cellsOf(after);
  const [offset, count] = before.focus ?? [0, was.length];
  const targets = new Map<string, Map<string, readonly number[]>>();
  for (const [head, path] of after.redexes) {
    const cell = now[(after.focus?.[0] ?? 0) + head];
    if (cell === undefined) continue;
    const paths = targets.get(cell) ?? new Map<string, readonly number[]>();
    paths.set(JSON.stringify(path), path); targets.set(cell, paths);
  }
  const here = new Set(now);
  return before.matches.flatMap((match, index) => {
    const instance = was[offset + count - before.matches.length + index];
    const call = was[offset + match.call];
    if (instance === undefined || call === undefined || here.has(instance)) return [];
    return [...(targets.get(call)?.values() ?? [])].map(path => [instance, call, path] as [string, string, readonly number[]]);
  });
}

/**
 * One subterm a step carries: the cell and path it stood at, the cell and path
 * it stands at, and whether it arrives whole, the same term up to the spelling
 * of its variables, so that everything inside it is carried with it.
 */
export type Carry = readonly [string, AtomPath, string, AtomPath, boolean];

/** The subterm at a path, or undefined where the path leaves the term. */
export function subtermAt(atom: Atom | undefined, path: AtomPath): Atom | undefined {
  let current = atom;
  for (const index of path) {
    if (!(current instanceof Expression)) return undefined;
    current = current.items[index];
  }
  return current;
}

/**
 * The redexes a step rewrote: each recorded redex whose term changed.
 *
 * A `branch` state records the position it forked at as a redex while its term
 * stays as it was, so a redex whose cell stood before with the same term at the
 * same path, up to the spelling of variables as `stepCarries` compares, marks
 * where the step forked rather than what it computed. Nothing inside it was
 * consumed or produced, and its forms keep their identities; stdlib-minimal-metta
 * step 74 forks `(match &self (edge a $y) (found $y))` this way.
 * A redex the trace names twice is one rewrite, as repeated evidence is one
 * destination in `ruleReplacements`: the block lane made a rewrite of each,
 * and collapse's fifth frame rewrote h1 into itself a second time.
 * Time: O(R h), R redexes, h the size of a redex's term, `alphaKey` being linear.
 */
export function rewrittenRedexes(before: ReductionFrame | undefined, after: ReductionFrame): ReductionFrame["redexes"] {
  const distinct = [...new Map(after.redexes.map((redex) => [JSON.stringify(redex), redex])).values()];
  if (before === undefined) return distinct;
  const was = cellsOf(before), now = cellsOf(after);
  const termWas = new Map(was.map((cell, at) => [cell, before.frontier[at] as Atom]));
  const offset = after.focus?.[0] ?? 0;
  return distinct.filter(([head, at]) => {
    const cell = now[offset + head];
    const stood = cell === undefined ? undefined : subtermAt(termWas.get(cell), at);
    const stands = subtermAt(after.frontier[offset + head], at);
    return stood === undefined || stands === undefined || alphaKey(stood) !== alphaKey(stands);
  });
}

/** The equations a frame draws beside its calls: the last heads of its focus, one per match. */
function equationCells(frame: ReductionFrame): Set<string> {
  const cells = cellsOf(frame);
  const [offset, count] = frame.focus ?? [0, cells.length];
  return new Set(cells.slice(offset + count - frame.matches.length, offset + count));
}

/** One subtree of a cell's term: where it stands, what it is up to the spelling of its variables, and how tall it is. */
interface Subtree {
  readonly cell: string;
  readonly path: AtomPath;
  readonly key: string;
  readonly height: number;
  /** This subtree's half-open interval in its forest's preorder traversal. */
  readonly index: number;
  readonly end: number;
}

/**
 * Every subtree of some cells' terms, in document order: the cells as given,
 * a parent before its children, a leaf 1 tall. Depth as data, since a term is
 * as deep as a program makes it.
 * Time: O(N·h) for N nodes of height at most h, `alphaKey` being linear in
 * the subtree it keys.
 */
function subtreesOf(cells: readonly (readonly [string, Atom])[]): Subtree[] {
  const found: Subtree[] = [];
  for (const [cell, term] of cells) {
    const order: { atom: Atom; path: AtomPath; parent: number }[] = [];
    const stack: [Atom, AtomPath, number][] = [[term, [], -1]];
    while (stack.length > 0) {
      const [atom, path, parent] = stack.pop()!;
      const at = order.length;
      order.push({ atom, path, parent });
      if (atom instanceof Expression) {
        for (let index = atom.items.length - 1; index >= 0; index -= 1) stack.push([atom.items[index]!, [...path, index], at]);
      }
    }
    // A child is after its parent in document order, so walking backwards
    // settles every child's height and interval end before its parent's.
    const heights = order.map(() => 1);
    const ends = order.map((_, index) => index + 1);
    for (let at = order.length - 1; at > 0; at -= 1) {
      const parent = order[at]!.parent;
      heights[parent] = Math.max(heights[parent]!, heights[at]! + 1);
      ends[parent] = Math.max(ends[parent]!, ends[at]!);
    }
    const offset = found.length;
    order.forEach(({ atom, path }, at) => found.push({ cell, path, key: alphaKey(atom),
      height: heights[at]!, index: offset + at, end: offset + ends[at]! }));
  }
  return found;
}

/**
 * The subtrees a step made that are subtrees it used up, each pair a carry.
 *
 * GumTree's top-down phase [source: Falleri et al., "Fine-grained and accurate
 * source code differencing", ASE 2014, Algorithm 1]: subtrees are taken
 * greatest height first, two are paired only where the pairing is not
 * ambiguous, and nothing inside a paired subtree is paired again. The same
 * here is the same up to the spelling of variables, TSMeTTa's `alphaKey`, since
 * a stored atom is its argument renamed. Where GumTree hands several equal
 * candidates to a later phase, they are left unpaired here, and what they name
 * fades rather than flies to a guess. A carry moves a used cell whole or fills a made cell
 * whole, where GumTree keeps leaves out of this phase altogether: a part of one
 * term equal to a part of another is a coincidence of spelling, as when the
 * engine stored `(= (f3_Spec_[+] $a $b) (if ...))` beside a call holding an
 * `if` of its own, while a join's items and a hand-over are leaves whole. A
 * subtree still held by the cell it was used up in stayed there.
 * Matched subtrees exclude exactly their preorder intervals. Those intervals
 * never overlap, so marking every accepted subtree visits at most N nodes.
 * This is the descendant exclusion in GumTree's unique-mapping pass
 * [source 2026-09-29T06:56:32+10:00:
 * https://github.com/GumTreeDiff/gumtree/blob/2b39184e032ea16c23846e0a9e3bc99d190b1bf1/core/src/main/java/com/github/gumtreediff/matchers/heuristic/gt/AbstractSubtreeMatcher.java].
 * Time: O(N·h) over the N nodes of both sides, h their height, including
 * subtree keys. Grouping and interval marking take O(N) time and space.
 */
function sameSubtrees(
  used: readonly (readonly [string, Atom, Atom | undefined])[],
  made: readonly (readonly [string, Atom])[],
): (readonly [string, AtomPath, string, AtomPath])[] {
  const kept = new Map(used.map(([cell, , after]) => [cell, new Set(after === undefined ? [] : subtreesOf([[cell, after]]).map((tree) => tree.key))]));
  const byHeight = (trees: readonly Subtree[]): Map<number, Subtree[]> => {
    const grouped = new Map<number, Subtree[]>();
    for (const tree of trees) {
      const group = grouped.get(tree.height);
      if (group === undefined) grouped.set(tree.height, [tree]);
      else group.push(tree);
    }
    return grouped;
  };
  const sources = subtreesOf(used.map(([cell, term]) => [cell, term] as const));
  const targets = subtreesOf(made);
  const from = byHeight(sources.filter((tree) => !kept.get(tree.cell)!.has(tree.key)));
  const to = byHeight(targets);
  const pairedFrom = new Uint8Array(sources.length), pairedTo = new Uint8Array(targets.length);
  const byKey = (trees: readonly Subtree[], paired: Uint8Array): Map<string, Subtree[]> => {
    const grouped = new Map<string, Subtree[]>();
    for (const tree of trees) if (paired[tree.index] === 0) {
      const group = grouped.get(tree.key);
      if (group === undefined) grouped.set(tree.key, [tree]);
      else group.push(tree);
    }
    return grouped;
  };
  const found: (readonly [string, AtomPath, string, AtomPath])[] = [];
  for (const height of [...from.keys()].filter((height) => to.has(height)).sort((a, b) => b - a)) {
    const targets = byKey(to.get(height)!, pairedTo);
    for (const [key, sources] of byKey(from.get(height)!, pairedFrom)) {
      const matching = targets.get(key);
      if (matching === undefined || matching.length !== 1 || sources.length !== 1) continue;
      const source = sources[0]!, target = matching[0]!;
      if (source.path.length !== 0 && target.path.length !== 0) continue;
      found.push([source.cell, source.path, target.cell, target.path]);
      pairedFrom.fill(1, source.index, source.end);
      pairedTo.fill(1, target.index, target.end);
    }
  }
  return found;
}

/**
 * Every subterm a step carries to a new place, whichever lane draws it.
 *
 * Identity across a rewrite is what the run says the rewrite did, never a
 * guess from spelling: a shared-element transition names the element on both
 * sides, as Framer Motion's `layoutId` and Flutter's `Hero` do, and pairing by
 * text alone flew an unrelated atom across the picture (the graph lane refuses
 * it for that). What the run records is taken as it stands, even where the two
 * subterms differ, as a rule body does once its holes are filled, since the
 * lanes pair the roots of what differs:
 * - within a cell, a redex promoting a subterm to where the redex stood, and a
 *   move the walk recorded (a `let*` unfolding, a binder handing over its body,
 *   `case` choosing a row);
 * - a rule body replacing the call it matched (`ruleReplacements`);
 * - a branch the step made, promoted from the path the walk recorded of the one
 *   call the step before focused on, or of the one call among several that
 *   holds there what the branch holds.
 * Read off the frames' structure where the terms bear it out: consumed calls
 * becoming, in order, the items of one list the step made, as `collapse`
 * gathers its alternatives, alike ones included. A caller still present
 * after the join stays outside the gathered bag. Any other
 * cell the step made (an alternative handed its call's value, an atom
 * `add-atom` stored) is matched against the calls the step used up,
 * `sameSubtrees`, and takes only what the two terms bear out. A cell whose
 * root the walk says was computed is new, and an equation the step drew beside
 * its call is the match rather than a carry, on either side.
 * Without these, two-spaces' `(item away)` and collapse's `upto` branch faded
 * out where they stood and back in where they went [measured
 * 2026-09-27T05:07:48+10:00: ai-tmp/ai-probe-readded.mjs].
 * Whole carried subtrees own every destination below them. A rule body that
 * enters its call therefore supplies the values inside it, even when the
 * walk also records where the call's arguments occur in that body.
 * Time: O(C + R + M + N·h + P): C cells, R redexes, M moves, the N nodes, h
 * tall, of the calls the step used up and the cells it made, and P components
 * in the carry destination paths. Resolving destinations uses O(P) space.
 */
export function stepCarries(before: ReductionFrame | undefined, after: ReductionFrame): Carry[] {
  if (before === undefined) return [];
  const was = cellsOf(before), now = cellsOf(after);
  const termWas = new Map(was.map((cell, at) => [cell, before.frontier[at] as Atom]));
  const termNow = new Map(now.map((cell, at) => [cell, after.frontier[at] as Atom]));
  const found: Carry[] = [];
  const seen = new Set<string>();
  const carry = (fromCell: string, from: AtomPath, toCell: string, to: AtomPath): void => {
    const key = JSON.stringify([fromCell, from, toCell, to]);
    if (!termWas.has(fromCell) || !termNow.has(toCell) || seen.has(key)) return;
    seen.add(key);
    const stood = subtermAt(termWas.get(fromCell), from), stands = subtermAt(termNow.get(toCell), to);
    found.push([fromCell, from, toCell, to, stood !== undefined && stands !== undefined && alphaKey(stood) === alphaKey(stands)]);
  };
  const offset = after.focus?.[0] ?? 0;
  const focusedBefore = before.focus === null ? [] : was.slice(before.focus[0], before.focus[0] + before.focus[1]);
  const existed = new Set(was);
  // A cell the step made whose content the walk accounts for.
  const accounted = new Set<string>();
  for (const [head, at, promoted] of after.redexes) {
    const cell = now[offset + head];
    if (cell === undefined) continue;
    if (existed.has(cell)) {
      if (promoted !== null) carry(cell, promoted, cell, at);
      continue;
    }
    if (promoted === null) {
      if (at.length === 0) accounted.add(cell);
      continue;
    }
    const branched = subtermAt(termNow.get(cell), at);
    const parents = focusedBefore.length === 1 ? focusedBefore
      : focusedBefore.filter((parent) => {
        const held = subtermAt(termWas.get(parent), promoted);
        return held !== undefined && branched !== undefined && alphaKey(held) === alphaKey(branched);
      });
    if (parents.length !== 1) continue;
    carry(parents[0]!, promoted, cell, at);
    accounted.add(cell);
  }
  for (const [head, from, to] of after.moves) {
    const cell = now[offset + head];
    if (cell !== undefined) carry(cell, from, cell, to);
  }
  // A value the step writes into a state is carried from where it stood in
  // its form into the state's cell, as an atom `add-atom` stores is carried
  // into the cell the step makes for it, and it is all that cell holds.
  for (const [head, value, handle] of after.writes) {
    const cell = now[offset + head];
    if (cell === undefined) continue;
    carry(cell, value, stateCell(handle), []);
    accounted.add(stateCell(handle));
  }
  for (const [instance, call, path] of ruleReplacements(before, after)) carry(instance, [2], call, path);
  const rules = equationCells(before), instances = equationCells(after);
  const reduced = after.redexes.map(([head]) => now[offset + head]).filter((cell): cell is string => cell !== undefined && existed.has(cell));
  const used = [...new Set([...focusedBefore, ...reduced])].filter((cell) => !rules.has(cell));
  let made = now.filter((cell) => !existed.has(cell) && !instances.has(cell) && !accounted.has(cell));
  const consumed = focusedBefore.filter(cell => !termNow.has(cell) && !rules.has(cell));
  if (consumed.length > 0) {
    // A collection may replace its retained caller. Its explicit whole-cell
    // redex names that destination even though the cell already existed.
    const gathered = after.kind === "join-pass" ? after.redexes.flatMap(([head, path]) =>
      path.length === 0 ? [now[offset + head]!] : []) : [];
    for (const cell of new Set([...made, ...gathered])) {
      const list = termNow.get(cell);
      if (!(list instanceof Expression) || list.items.length !== consumed.length) continue;
      consumed.forEach((from, index) => {
        const stood = termWas.get(from);
        if (stood !== undefined && alphaKey(stood) === alphaKey(list.items[index]!)) carry(from, [], cell, [index]);
      });
      accounted.add(cell);
    }
    made = made.filter((cell) => !accounted.has(cell));
  }
  if (made.length > 0) {
    for (const [fromCell, from, toCell, to] of sameSubtrees(
      used.map((cell) => [cell, termWas.get(cell)!, termNow.get(cell)] as const),
      made.map((cell) => [cell, termNow.get(cell)!] as const),
    )) carry(fromCell, from, toCell, to);
  }
  // Resolve destination ownership before either lane assigns identities.
  // An enclosing whole carry supersedes nested claims; at one exact path the
  // later claim wins, so the rule body follows the moves it accounts for.
  // lib_random's map-atom body otherwise claimed each variable twice, once
  // from its argument and once from the rule that actually supplies it
  // [source 2026-09-29T00:57:27+10:00:
  // ai-tmp/ai-bag-evidence/ai-random-continuity.json].
  interface Destination { carry: Carry | null; children: Map<number, Destination> }
  const destinations = new Map<string, Destination>();
  for (const carry of found) {
    const cell = carry[2];
    let node: Destination = destinations.get(cell) ?? { carry: null, children: new Map() };
    destinations.set(cell, node);
    for (const index of carry[3]) {
      let child: Destination | undefined = node.children.get(index);
      if (child === undefined) { child = { carry: null, children: new Map() }; node.children.set(index, child); }
      node = child;
    }
    node.carry = carry;
  }
  const selected = new Set<Carry>(), pending = [...destinations.values()];
  while (pending.length > 0) {
    const node = pending.pop()!;
    if (node.carry !== null) selected.add(node.carry);
    if (!node.carry?.[4]) pending.push(...node.children.values());
  }
  return found.filter(carry => selected.has(carry));
}

/**
 * The slots the call being reduced occupies in one frame.
 *
 * A branch suffix is stripped, because a branch of a hyperpose call IS that
 * call.
 */
export function activeSlots(semantic: ReductionFrame): Set<string> {
  const slots = semantic.slots;
  if (semantic.focus === null || slots === null) {
    return new Set((slots ?? []).map(slotOf));
  }
  const [offset, count] = semantic.focus;
  return new Set(
    slots.slice(offset, offset + count).map(slotOf),
  );
}

/**
 * The cells the call this frame is about occupies, keeping branch names.
 *
 * `activeSlots` strips a branch suffix; the barrier is drawn across the actual
 * heads, so it needs the names as they are.
 */
export function focusSlots(semantic: ReductionFrame): Set<string> {
  const cells = cellsOf(semantic);
  if (semantic.focus === null) return new Set(cells);
  const [offset, count] = semantic.focus;
  return new Set(cells.slice(offset, offset + count));
}

/**
 * Calls in source order, then everything else by name.
 *
 * A stable order is what makes the arrangement reproducible; a call's number is
 * what makes it read in the order the program is written in.
 */
export function cellOrder(cell: string): readonly [number, number, string] {
  const call = callCell(cell);
  return call === null ? [1, 0, cell] : [0, call[0], call[1]];
}

/**
 * `cellOrder` as a comparison: element by element, a call's marks in the order
 * they were made and any other cell's text by code point.
 */
export function compareCells(left: string, right: string): number {
  const a = cellOrder(left);
  const b = cellOrder(right);
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[0] === 0 ? compareMarks(a[2], b[2]) : byCodePoint(a[2], b[2]);
}

/**
 * Which box a form belongs in.
 *
 * A branch of a hyperpose call is in that call's own box, because the branches
 * run at the same time and the box drawn round them is what says so. The
 * equation a call is MATCHING gets a box of its own, because it is the one thing
 * on screen that is not part of the program: it is the rule firing, drawn beside
 * the call the way a graph-rewriting tool draws a rule beside the graph it
 * rewrites. Everything else is in the box of the space it lives in.
 */
export function regionOf(
  cell: string,
  spaces: ReadonlyMap<string, string>,
  fan: ReadonlySet<string>,
): string {
  if (isStateCell(cell)) return `state:${cell.slice(STATE_CELL.length)}`;
  const slot = slotOf(cell);
  const mark = callCell(cell)?.[1] ?? "";
  if (fan.has(cell)) return `parallel:${slot}`;
  if (mark.startsWith("m")) return `rule:${slot}`;
  return `space:${spaces.get(slot) ?? "&self"}`;
}

/**
 * Which frames show a call's BRANCHES, as opposed to its answers.
 *
 * The reduction writes one frame holding the branches and then one frame per
 * completion observed, each holding the answers so far. Only the first is a fan.
 * The completions are a growing list, and drawing a pane per entry says six
 * things ran when what is on screen is two answers; it also puts a branch and an
 * answer in one placement cell, whose sizes then fight and collapse the scale.
 */
export function fanFrames(frames: readonly ReductionFrame[]): Set<number> {
  const fanned = new Set<number>();
  frames.forEach((semantic, index) => {
    if (semantic.kind !== "parallel") return;
    if (index > 0 && (frames[index - 1] as ReductionFrame).kind === "parallel") return;
    fanned.add(index);
  });
  return fanned;
}

/**
 * Every cell that belongs to a hyperpose box, over the whole run.
 *
 * A call and the branches it becomes are the same thing at two moments, so they
 * share one box and one allocation of room. Giving the space room for the call
 * AND the fan room for its branches reserves the same content twice.
 */
export function fannedCells(frames: readonly ReductionFrame[]): Set<string> {
  const cells = new Set<string>();
  for (const index of fanFrames(frames)) {
    const semantic = frames[index] as ReductionFrame;
    if (semantic.focus === null || semantic.slots === null) continue;
    const [offset, count] = semantic.focus;
    if (count < 2) continue;
    for (const cell of semantic.slots.slice(offset, offset + count)) cells.add(cell);
  }
  return cells;
}

/** One box that lives inside a space: a hyperpose fan, or a rule. */
function innerRegion(key: string): Region {
  if (key.startsWith("rule:")) return new Region(key, "rule", "rule");
  return new Region(key, "hyperpose", "parallel", true);
}

/**
 * The tree of boxes these region keys name.
 *
 * Takes the KEYS rather than the forms, because both lanes ask this same
 * question and only one of them has forms to ask it with.
 */
export function regionsOf(
  keys: Iterable<string>,
  spaces: ReadonlyMap<string, string> = new Map(),
): Region[] {
  /** The boxes that live inside another box, by the box they live in. */
  const inner = new Map<string, string[]>();
  const seen: string[] = [];
  for (const key of keys) {
    const at = key.indexOf(":");
    const kind = at < 0 ? key : key.slice(0, at);
    if (kind === "parallel" || kind === "rule") {
      const parent = spaces.get(key) ?? "";
      const held = inner.get(parent);
      if (held === undefined) inner.set(parent, [key]);
      else held.push(key);
    } else if (!seen.includes(key)) {
      seen.push(key);
    }
  }
  for (const parent of inner.keys()) {
    if (parent !== "" && !seen.includes(parent)) seen.push(parent);
  }
  const made: Region[] = [];
  for (const key of [...seen].sort(byCodePoint)) {
    const at = key.indexOf(":");
    const name = at < 0 ? "" : key.slice(at + 1);
    made.push(
      new Region(
        key,
        name,
        key.startsWith("state:") ? "state" : "space",
        false,
        [...new Set(inner.get(key) ?? [])]
          .sort(byCodePoint)
          .map((child) => innerRegion(child)),
      ),
    );
  }
  // A box whose space is not known stands on the stage rather than being
  // dropped, so a branch is never placed into a box that does not exist.
  for (const orphan of [...new Set(inner.get("") ?? [])].sort(byCodePoint)) {
    made.push(innerRegion(orphan));
  }
  return made;
}

/** The boxes, the box each cell is in per frame, and the cell names used. */
export interface ProgramRegions {
  readonly regions: Region[];
  readonly places: Map<string, string>[];
  readonly cells: (readonly string[])[];
}

/**
 * The boxes a run's forms live in, the box each cell is in per frame, and the
 * cell names used.
 *
 * Both lanes ask this of the same frames and must get the same answer: a space
 * is a box, and a hyperpose is a box inside the space its call belongs to.
 * Deriving it separately in each lane is what let the graph lane draw a fan as
 * panes while the block lane drew the same fan as a stack, and what let the
 * block lane look a branch cell `h3~b0` up in a table keyed `h3`, put every
 * branch of every fan in `&self`, and draw one box where there were two.
 */
export function programRegions(frames: readonly ReductionFrame[]): ProgramRegions {
  const fan = fannedCells(frames);
  const named = frames.map((semantic) => cellsOf(semantic));
  const places = frames.map((semantic, index) => {
    const spaces = new Map(semantic.spaces);
    const mapping = new Map<string, string>();
    for (const cell of named[index] as readonly string[]) {
      mapping.set(cell, regionOf(cell, spaces, fan));
    }
    return mapping;
  });
  // A fan's box, and a rule's, belong INSIDE the box of the space the call
  // addresses: that is where the fan is running, and where the rule is stored.
  const parents = new Map<string, string>();
  frames.forEach((semantic, index) => {
    const spaces = new Map(semantic.spaces);
    for (const [cell, region] of places[index] as Map<string, string>) {
      if (!region.startsWith("parallel:") && !region.startsWith("rule:")) continue;
      const slot = slotOf(cell);
      parents.set(region, `space:${spaces.get(slot) ?? "&self"}`);
    }
  });
  const keys = new Set<string>();
  for (const mapping of places) for (const region of mapping.values()) keys.add(region);
  return { regions: regionsOf(keys, parents), places, cells: named };
}

/**
 * Per frame, the name each state's box is drawn with, by the box: the name
 * the frame gives the state beside its cell, its handle until a token names it
 * and the token after (`withNames` in src/program.ts). A box is keyed by the
 * handle, which outlives the naming, so both lanes label it per frame.
 * Time: O(S) per frame over its S slots.
 */
export function stateLabels(frames: readonly ReductionFrame[]): Map<string, string>[] {
  return frames.map((semantic) => new Map(semantic.spaces.flatMap(([slot, name]) =>
    isStateCell(slot) ? [[regionOf(slot, new Map(), new Set()), name] as const] : [])));
}

/**
 * One match's bindings, and the two cells they move between.
 *
 * One group per match that bound something, naming the cell holding the call the
 * values came out of and the cell holding the equation instance they go into.
 * Both ends are named per match rather than once for the frame: `(coin)` matches
 * `(= (coin) Heads)` and `(= (coin) Tails)` at the same time, and a context
 * belongs to one of them.
 */
export interface BindingGroup {
  readonly from: string;
  readonly into: string;
  readonly bindings: readonly BindingRecord[];
  /**
   * What this rewrite leaves standing in the term it produces. Not geometry: it
   * is the reason a binding two frames later is the SAME value carried on rather
   * than a value that happens to be spelled the same.
   */
  readonly carried: readonly BindingRecord[];
  /**
   * Every hole of the instance this match fills, in DOCUMENT ORDER.
   *
   * Where a value goes, said by the run rather than found by matching a node's
   * text against the variable's name. The order is the order the equation is
   * written, which is the order a reader reads it, which is the order the value
   * propagates down the term.
   */
  readonly holes: readonly BindingRecord[];
  /**
   * The cell the frame after draws the value in once it has landed, where
   * that is not `into`: a copy a `match` takes lands in the alternative its
   * answer is (`ReductionFrame.fetched`).
   */
  readonly landsIn?: string;
}

/**
 * What each match on this frame bound, and the two cells it moves between.
 *
 * The instances are the last cells inside the focus, in `matches` order, which
 * is the order `framesInProgram` names them in.
 */
export function bindingGroups(semantic: ReductionFrame): BindingGroup[] {
  if (semantic.matches.length === 0 && semantic.locals.length === 0) return [];
  const cells = cellsOf(semantic);
  const [offset, count] = semantic.focus ?? [0, cells.length];
  const first = offset + count - semantic.matches.length;
  // Named rather than indexed, so a match that points outside its own frame is a
  // hard error rather than a group whose two ends are `undefined` and whose
  // values are then routed nowhere.
  const named = (at: number): string => {
    const cell = cells[at];
    if (cell === undefined) {
      throw new RangeError(`a match names head ${at}, and this frame has ${cells.length}`);
    }
    return cell;
  };
  const groups: BindingGroup[] = [];
  for (const local of semantic.locals) {
    const cell = named(offset + local.call);
    groups.push({ from: cell, into: cell, bindings: substitutionRecords(local.bindings),
      carried: [], holes: substitutionRecords(local.holes) });
  }
  semantic.matches.forEach((match, position) => {
    if (match.bindings.length === 0) return;
    groups.push({
      from: named(offset + match.call),
      into: named(first + position),
      bindings: substitutionRecords(match.bindings),
      carried: substitutionRecords(match.carried),
      holes: substitutionRecords(match.holes),
    });
  });
  return groups;
}

/**
 * A gap as the expression it is written in holds it: its index there, the run
 * of siblings it took, and how many places written before it stand nowhere in
 * the term it matched, the `cons` of a written `(cons X $t)` (src/analysis.ts
 * `consTail`), none for a `(:seg $v)`.
 */
export interface Gap {
  readonly index: number;
  readonly run: number;
  readonly shift: number;
}

/**
 * The gaps a step's holes write in one cell, keyed by the path of the
 * expression each is written in. A hole carrying a run is a gap, written at its
 * `at` where the binding says so and at its `path` otherwise, its shift the
 * places between the two. One gap an expression, which is all
 * `analysis.matchedSites` aligns (record gap-aware-sites).
 */
export function gapsIn(groups: readonly BindingGroup[], cell: string): ReadonlyMap<string, Gap> {
  return new Map(groups.filter((group) => group.into === cell).flatMap((group) => group.holes ?? [])
    .filter((hole) => hole.run !== undefined)
    .map((hole) => {
      const written = hole.at ?? hole.path;
      return [JSON.stringify(written.slice(0, -1)),
        { index: written.at(-1)!, run: hole.run!, shift: written.at(-1)! - hole.path.at(-1)! }] as const;
    }));
}

/**
 * Where a path written in a pattern stands once its gaps have taken their runs.
 * A gap written at index g of its expression stands for the run of r siblings
 * it took, from g, so every sibling written after it moves r - 1 places along
 * with everything under it; a gap that took none keeps a place of its own, half
 * a place before the sibling that takes its index. Every sibling of a gap with
 * a shift s stands s places nearer the front, and one written in those s
 * places, a cons cell's `cons`, half a place before the first that stands.
 * Time: O(d) for a path d deep.
 */
export function boundPath(written: readonly number[], gaps: ReadonlyMap<string, Gap>): number[] {
  return written.map((index, depth) => {
    const gap = gaps.get(JSON.stringify(written.slice(0, depth)));
    if (gap === undefined) return index;
    if (index < gap.shift) return -0.5;
    if (index > gap.index) return index - gap.shift + gap.run - 1;
    return index === gap.index && gap.run === 0 ? index - gap.shift - 0.5 : index - gap.shift;
  });
}

/**
 * Where the node at a bound path was written, or null for a sibling of a run,
 * which its gap took whole and which was written as no node: `boundPath`'s
 * inverse everywhere else.
 * Time: O(d) for a path d deep.
 */
export function writtenPath(bound: readonly number[], gaps: ReadonlyMap<string, Gap>): number[] | null {
  const written: number[] = [];
  for (const index of bound) {
    const gap = gaps.get(JSON.stringify(written));
    if (gap === undefined) written.push(index);
    else if (index < gap.index - gap.shift) written.push(index + gap.shift);
    else if (index < gap.index - gap.shift + gap.run) return null;
    else written.push(index - gap.run + 1 + gap.shift);
  }
  return written;
}

/**
 * A bind step's moves within the patterns it binds, in the shape `stepCarries`
 * gives a step's other moves: where a written pattern and the term it binds
 * count places differently (`writtenPath`), each bound subterm comes from the
 * subterm written where it stands. A run's siblings, written as no node, come
 * from none, and a part written in no place of the bound term, a cons cell's
 * `cons`, goes. Paired by place instead, a cons cell's `cons` was the bound
 * list's first item and that item's hole was nothing, so the value parked in
 * the hole took the `cons`'s identity [measured 2026-10-01T16:19:43+10:00:
 * ai-tmp/ai-probe-turn-ids.mjs on 967d238, fitted carry recursive turns 2 and
 * 3].
 * Time: O(N·d), N nodes of the bound terms and d their depth.
 */
export function bindMoves(before: ReductionFrame | undefined, after: ReductionFrame): Carry[] {
  if (before === undefined || after.kind !== "bind") return [];
  const groups = bindingGroups(before);
  const termWas = new Map(cellsOf(before).map((cell, at) => [cell, before.frontier[at] as Atom]));
  const found: Carry[] = [];
  cellsOf(after).forEach((cell, index) => {
    const gaps = gapsIn(groups, cell);
    if (gaps.size === 0) return;
    const visit = (term: Atom, at: readonly number[]): void => {
      const written = writtenPath(at, gaps);
      if (written !== null && written.join() !== at.join()) {
        const stood = subtermAt(termWas.get(cell), written);
        if (stood !== undefined) found.push([cell, written, cell, at, alphaKey(stood) === alphaKey(term)]);
      }
      if (term instanceof Expression) term.items.forEach((child, place) => visit(child, [...at, place]));
    };
    visit(after.frontier[index] as Atom, []);
  });
  return found;
}

/**
 * Each value the step into this frame tried against a pattern that refused it
 * (`ReductionFrame.tried`), as a group of that one value whose one hole is the
 * pattern, in the cell it was tried in: a drawing carries a copy of the value
 * out to the pattern and back. The step that tries changes no term, so the
 * paths it read in the frame before are this frame's too.
 */
export function probeGroups(semantic: ReductionFrame): BindingGroup[] {
  if (semantic.tried.length === 0) return [];
  const cells = cellsOf(semantic);
  const offset = semantic.focus?.[0] ?? 0;
  return semantic.tried.flatMap(([head, value, pattern]): BindingGroup[] => {
    const cell = cells[offset + head];
    const term = semantic.frontier[offset + head];
    const atom = term === undefined ? undefined : subtermAt(term, value);
    if (cell === undefined || atom === undefined) return [];
    const [tried] = substitutionRecords([{ name: "tried", value: atom, path: value }]) as [BindingRecord];
    return [{ from: cell, into: cell, bindings: [tried], carried: [], holes: [{ ...tried, path: pattern }] }];
  });
}

/**
 * The cell a frame draws a stored atom in (`StoredRef`), or null where it does
 * not draw it: of the cells holding an atom of that space spelled alike, in
 * the order the field lists them, the one with `after` more of them after it.
 * A state's store holds one value, its one cell, so a copy read out of a
 * state is found by the store alone, as the frame names it.
 * Time: O(C) over the frame's C cells.
 */
export function storedCell(semantic: ReductionFrame, ref: StoredRef): string | null {
  const spaces = new Map(semantic.spaces);
  const alike = cellsOf(semantic).filter((cell) => {
    if ((spaces.get(cell) ?? "&self") !== ref.space) return false;
    if (isStateCell(cell)) return true;
    const stored = /^s\d+:/.exec(cell);
    return stored !== null && cell.slice(stored[0].length) === ref.text;
  });
  return alike[alike.length - 1 - ref.after] ?? null;
}

/**
 * Each copy of a stored atom the step into this frame carries onto a pattern
 * (`ReductionFrame.fetched`), as a group of that one atom, whole, going out of
 * its cell in the field into the one hole that is the pattern, landing in `next`, the
 * frame after, in the head `lands` names. A copy whose atom this frame does
 * not draw, or whose landing `next` does not, is left out, since there is
 * nothing to carry it from or to.
 */
export function fetchGroups(
  semantic: ReductionFrame,
  next: ReductionFrame | undefined,
): BindingGroup[] {
  const transfers: BindingGroup[] = [];
  if (semantic.fetched.length === 0) return transfers;
  const cells = cellsOf(semantic);
  const offset = semantic.focus?.[0] ?? 0;
  const after = next === undefined ? [] : cellsOf(next);
  const afterOffset = next?.focus?.[0] ?? 0;
  for (const [head, ref, pattern, lands] of semantic.fetched) {
    const into = cells[offset + head];
    const from = storedCell(semantic, ref);
    const atom = from === null ? undefined : semantic.frontier[cells.indexOf(from)];
    if (into === undefined || from === null || atom === undefined) continue;
    const [copy] = substitutionRecords([{ name: "stored", value: atom, path: [] }]) as [BindingRecord];
    const group = { from, into, bindings: [copy], carried: [], holes: [{ ...copy, path: pattern }] };
    const landsIn = after[afterOffset + lands];
    if (landsIn === undefined) continue;
    transfers.push(landsIn === into ? group : { ...group, landsIn });
  }
  return transfers;
}

/**
 * The cell and path of each form the step into this frame lights of its own
 * accord (`ReductionFrame.lit`), read into the frame before it: a head a step
 * keeps is the same cell on both sides of it.
 */
export function litPlaces(semantic: ReductionFrame): (readonly [string, AtomPath])[] {
  if (semantic.lit.length === 0) return [];
  const cells = cellsOf(semantic);
  const offset = semantic.focus?.[0] ?? 0;
  return semantic.lit.flatMap(([head, at]): (readonly [string, AtomPath])[] => {
    const cell = cells[offset + head];
    return cell === undefined ? [] : [[cell, at]];
  });
}

/**
 * Where in a frame the innermost lambda form holding a position of a cell
 * stands, or null where no lambda holds it: what a fill into that position
 * crosses into, read from the frame's own terms.
 * Time: O(depth of the position) per ask.
 */
export function lambdaAround(semantic: ReductionFrame): (cell: string, at: AtomPath) => AtomPath | null {
  const terms = new Map(cellsOf(semantic).map((cell, index) => [cell, semantic.frontier[index]] as const));
  return (cell, at) => {
    for (let depth = at.length - 1; depth >= 0; depth -= 1) {
      const prefix = at.slice(0, depth);
      const form = subtermAt(terms.get(cell), prefix);
      if (form !== undefined && isLambda(form)) return prefix;
    }
    return null;
  };
}

/**
 * Which cell each equation instance came OUT of, as `[instance, stored]`.
 *
 * An equation is an atom of the program and is already on screen, drawn in the
 * box of the space it lives in. The instance beside the call is that same atom
 * being applied, so a frame holding both holds one equation twice, and a reader
 * has to align two pictures by eye to see that they are the same thing
 * [reported 2026-09-06, `fact` at rule 4]. This pair is what says so, and it
 * lets the drawing grow one out of the other instead of fading a second copy in
 * beside it.
 *
 * Matched by the ATOM, which is the engine's own identity for a term: while an
 * instance is still the equation the two cells hold the same term, and the
 * moment its variables are filled they do not. That window is exactly the one
 * where the instance is arriving, which is when a birth has somewhere to come
 * from; after it, the filled instance is not the stored atom and says so by
 * matching nothing.
 *
 * Only a cell OUTSIDE the focus can be the stored one. The focus is the call
 * this frame is about together with the instances applied to it, and an
 * instance is not where another instance came from.
 *
 * A space holding the same equation twice gives two cells the atom cannot tell
 * apart, and the first wins. Nothing can tell them apart: they are the same
 * term, and an instance growing out of either says the same true thing.
 */
export function instancesOf(semantic: ReductionFrame): (readonly [string, string])[] {
  if (semantic.matches.length === 0) return [];
  const cells = cellsOf(semantic);
  const [offset, count] = semantic.focus ?? [0, cells.length];
  const first = offset + count - semantic.matches.length;
  const stored = new Map<string, string>();
  cells.forEach((cell, at) => {
    if (at >= offset && at < offset + count) return;
    const atom = semantic.frontier[at];
    if (atom === undefined) return;
    const key = atomKey(atom);
    if (!stored.has(key)) stored.set(key, cell);
  });
  const found: (readonly [string, string])[] = [];
  semantic.matches.forEach((match, position) => {
    const cell = cells[first + position];
    const from = stored.get(atomKey(match.atom));
    if (cell === undefined || from === undefined) return;
    found.push([cell, from] as const);
  });
  return found;
}

/**
 * Which firing each box is, frame by frame, for boxes that fire more than once.
 *
 * A box present in a frame and absent in the one before has just begun, so
 * counting those beginnings counts the firings. A recursion matches its
 * equation again at every level and the box is drawn in the same place each
 * time -- the side is chosen once per call, deliberately, because a box that
 * moves between frames reads as motion the program did not make
 * [docs/journal/2026-09-03] -- so the count is the only thing that can say a
 * firing is the third rather than the first.
 *
 * A box that fires once is left out: a program matching one equation once has
 * nothing to count and should not be made to look as though it has.
 */
export function firings(
  perFrame: readonly (readonly { readonly key: string; readonly style: string }[])[],
  style = "rule",
): Map<string, number>[] {
  const begun = new Map<string, number>();
  let before = new Set<string>();
  const turns: Map<string, number>[] = [];
  for (const regions of perFrame) {
    const present = new Set(
      regions.filter((region) => region.style === style).map((region) => region.key),
    );
    const turn = new Map<string, number>();
    for (const key of present) {
      if (!before.has(key)) begun.set(key, (begun.get(key) ?? 0) + 1);
      turn.set(key, begun.get(key) as number);
    }
    before = present;
    turns.push(turn);
  }
  for (const turn of turns) {
    for (const key of [...turn.keys()]) {
      if ((begun.get(key) ?? 0) < 2) turn.delete(key);
    }
  }
  return turns;
}
