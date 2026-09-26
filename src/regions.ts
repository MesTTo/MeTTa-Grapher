/**
 * Purpose: say which box every form of a run belongs in, so both lanes draw the
 *   same containment from the same frames.
 * Assumes: a frame names its heads through `slots`, or has them numbered `h0`,
 *   `h1` here; a cell's branch is written after a `~` and a matched equation's
 *   mark begins with `m`.
 * Guarantees: a space is a box, a hyperpose is a box INSIDE the space its call
 *   addresses, and a rule being matched is a box beside the call. The answer is
 *   the same whatever order the keys arrive in, and a box whose space is not
 *   known stands on the stage rather than being dropped, so a branch is never
 *   placed into a box that does not exist.
 * Decides: a call and the branches it becomes SHARE one box, because they are
 *   the same thing at two moments and giving each its own reserves the same
 *   content twice.
 * [tested 2026-09-26T23:16:32+10:00: test/regions.test.ts]
 */

import { byCodePoint } from "tsmetta";
import {
  Region,
} from "./field.js";
import { atomKey } from "./canonical.js";
import type { ReductionFrame } from "./reduce-model.js";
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
 * The slots the call being reduced occupies in one frame.
 *
 * A branch suffix is stripped, because a branch of a hyperpose call IS that
 * call.
 */
export function activeSlots(semantic: ReductionFrame): Set<string> {
  const slots = semantic.slots;
  if (semantic.focus === null || slots === null) {
    return new Set((slots ?? []).map((slot) => slot.split("~")[0] as string));
  }
  const [offset, count] = semantic.focus;
  return new Set(
    slots.slice(offset, offset + count).map((slot) => slot.split("~")[0] as string),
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
  const at = cell.indexOf("~");
  const slot = at < 0 ? cell : cell.slice(0, at);
  const branch = at < 0 ? "" : cell.slice(at + 1);
  const digits = slot.startsWith("h") ? slot.slice(1) : "";
  if (digits !== "" && /^[0-9]+$/.test(digits)) return [0, Number(digits), branch];
  return [1, 0, cell];
}

/** `cellOrder` as a comparison: element by element, the text by code point. */
export function compareCells(left: string, right: string): number {
  const a = cellOrder(left);
  const b = cellOrder(right);
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return byCodePoint(a[2], b[2]);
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
  const at = cell.indexOf("~");
  const slot = at < 0 ? cell : cell.slice(0, at);
  const mark = at < 0 ? "" : cell.slice(at + 1);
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
        "space",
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
      const slot = cell.split("~")[0] as string;
      parents.set(region, `space:${spaces.get(slot) ?? "&self"}`);
    }
  });
  const keys = new Set<string>();
  for (const mapping of places) for (const region of mapping.values()) keys.add(region);
  return { regions: regionsOf(keys, parents), places, cells: named };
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
