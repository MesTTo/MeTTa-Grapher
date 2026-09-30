/**
 * Purpose: answer which block primitives stand at a structural path, or at or
 *   under it, in one primitive array, in the array's own order, without
 *   scanning the array for every question.
 * Assumes: neither a primitive array nor the paths of its primitives change
 *   after the array is first queried; blockPlan, landedPrimitives and
 *   blockDrawingAt replace arrays rather than editing them [source
 *   2026-09-29T06:45:08+10:00: src/animation.ts blockPlan, landedPrimitives and
 *   blockDrawingAt].
 * Guarantees: `primitivesUnder(ink, path)` is exactly
 *   `ink.filter(p => beneath(p.at ?? [], path))` and `primitivesAt` the same
 *   with the path's own length, `primitivesUnderSpan` the primitives under any
 *   path a span covers, each in input order with every duplicate kept
 *   [tested 2026-09-30T11:08:44+10:00: test/primitive-index.test.ts against
 *   those filters over 500 generated primitive arrays and queries each].
 * Owns resources: a WeakMap keeps each array's index only while the array is
 *   reachable; no key or path cache outlives its array.
 */
import type { Primitive } from "./blocks.js";

/**
 * The paths a span covers: the one subterm, or each sibling of a run of
 * `run` siblings starting at the path's last index; none for a run with no path.
 */
export function spanPaths(path: readonly number[], run?: number): (readonly number[])[] {
  if (run === undefined) return [path];
  const first = path.at(-1);
  if (first === undefined) return [];
  return Array.from({ length: run }, (_unused, index) => [...path.slice(0, -1), first + index]);
}

/** One primitive in an index: its child-index path below its cell, and its place in the array. */
export interface IndexedPrimitive {
  readonly primitive: Primitive;
  readonly at: readonly number[];
  readonly order: number;
}

/** One path prefix: the prefixes one component longer, what stands at or under it, and what stands exactly at it. */
export interface PrimitiveBranch {
  readonly children: Map<string, PrimitiveBranch>;
  readonly under: IndexedPrimitive[];
  readonly own: IndexedPrimitive[];
}

const indexes = new WeakMap<readonly Primitive[], PrimitiveBranch>();

/**
 * The component trie of an array's structural paths, made once per array.
 *
 * Prefix lookup follows the component trie of Mnemonist TrieMap.set/get
 * [source 2026-09-29T06:45:08+10:00:
 * https://github.com/Yomguithereal/mnemonist/blob/b92dfa0e61e0032cdcb3718b5a05f46ab41c71d7/trie-map.js].
 * Each prefix also holds its descendants in input order: traversing child maps
 * instead would reorder overlapping ink and lose duplicate primitives.
 * Time and space: O(L), L path components in the array; each primitive's
 * path is read from the primitive and referenced once per ancestor.
 */
export function primitiveIndex(primitives: readonly Primitive[]): PrimitiveBranch {
  const existing = indexes.get(primitives);
  if (existing !== undefined) return existing;
  const root: PrimitiveBranch = { children: new Map(), under: [], own: [] };
  for (const [order, primitive] of primitives.entries()) {
    const path = primitive.at;
    if (path === null) continue;
    const entry: IndexedPrimitive = { primitive, at: path.slice(1).map(Number), order };
    let node = root;
    for (const component of path) {
      let child = node.children.get(component);
      if (child === undefined) {
        child = { children: new Map(), under: [], own: [] };
        node.children.set(component, child);
      }
      child.under.push(entry);
      node = child;
    }
    node.own.push(entry);
  }
  indexes.set(primitives, root);
  return root;
}

/** The branch a non-empty path names, or undefined where nothing stands at or under it. Time: O(d), d its length. */
export function branchAt(primitives: readonly Primitive[], path: readonly (string | number)[]): PrimitiveBranch | undefined {
  let node: PrimitiveBranch | undefined = primitiveIndex(primitives);
  for (const component of path) node = node?.children.get(String(component));
  return node;
}

/**
 * Every primitive at or under a path, in input order. The empty path holds
 * every primitive, a pathless one included, as `beneath` answers for it.
 * Time: O(d + k), d the path's length and k the primitives returned, after the index.
 */
export function primitivesUnder(primitives: readonly Primitive[], path: readonly (string | number)[]): readonly Primitive[] {
  if (path.length === 0) return primitives;
  return (branchAt(primitives, path)?.under ?? []).map(({ primitive }) => primitive);
}

/** Every primitive exactly at a non-empty path, in input order. Time: O(d + k). */
export function primitivesAt(primitives: readonly Primitive[], path: readonly (string | number)[]): readonly Primitive[] {
  if (path.length === 0) return primitives.filter((primitive) => (primitive.at ?? []).length === 0);
  return (branchAt(primitives, path)?.own ?? []).map(({ primitive }) => primitive);
}

/**
 * Every primitive at or under any path a span covers, in input order: under
 * one subterm, or under each sibling of a run. Siblings' prefixes are
 * disjoint, so nothing is returned twice.
 * Time: O(r d + k log k), r the run's siblings and k the primitives returned.
 */
export function primitivesUnderSpan(
  primitives: readonly Primitive[],
  prefix: readonly (string | number)[],
  root: readonly number[],
  run?: number,
): readonly Primitive[] {
  const spans = spanPaths(root, run);
  if (spans.length === 1) return primitivesUnder(primitives, [...prefix, ...spans[0]!]);
  return spans
    .flatMap((one) => [...prefix, ...one].length === 0 ? primitives.map((primitive, order) => ({ primitive, order }))
      : branchAt(primitives, [...prefix, ...one])?.under ?? [])
    .sort((a, b) => a.order - b.order)
    .map(({ primitive }) => primitive);
}
