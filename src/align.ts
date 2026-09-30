/**
 * Purpose: align two terms drawn as trees, so a node keeps one identity across
 *   a rewrite in every lane that draws it.
 * Assumes: Tree marks and child lists describe valid roots in argument order
 *   [source 2026-09-30T01:36:11+10:00: src/align.ts Tree and pair].
 * Guarantees: pair proposes correspondence from drawn structure; rewritten
 *   imposes recorded carries inside a rewrite and returns the newly produced
 *   nodes. Key spelling supplies no ancestry [source
 *   2026-09-30T01:36:11+10:00: src/align.ts pair and rewritten].
 */

/**
 * One frame read as a tree: what each node is, its children in order, and the
 * nodes with no parent.
 *
 * Every one of these comes from what the frame STATES rather than from the
 * shape of its keys, because a key is an identity that outlives a rewrite: once
 * a lifted subtree keeps the keys it had, `h0.1.1` can be the child of `h0` and
 * reading the dots says otherwise.
 */
export interface Tree {
  /** Each node's mark: its text, and the role that says what it IS. */
  readonly marks: ReadonlyMap<string, readonly [string, string]>;
  readonly children: ReadonlyMap<string, readonly string[]>;
  readonly roots: readonly string[];
}

/** One subtree's keys, the root first, in child order. */
export function descendants(tree: Tree, key: string): string[] {
  const collected = [key];
  for (let index = 0; index < collected.length; index += 1) {
    collected.push(...(tree.children.get(collected[index] as string) ?? []));
  }
  return collected;
}

/**
 * Give every DISTINCT subtree across these trees one number.
 *
 * Two subtrees are the same subtree exactly when they get the same number, so
 * comparing them costs an integer test rather than a walk. The table is keyed
 * by the structure itself -- a node's mark and the numbers of its children --
 * so this is exact and not a digest: nothing collides, because nothing is
 * hashed down to a fixed width.
 *
 * This is hash-consing, the sharing a term-rewriting system does to make equal
 * terms identical [source: Filliatre and Conchon, "Type-Safe Modular
 * Hash-Consing", 2006], and it is here because the search below for a
 * contracted subtree asks whether the term that replaced a redex equals any of
 * the redex's descendants. Building each of those subtrees as a value cost a
 * walk apiece, so one alignment grew quadratically in the size of the tree.
 * Numbered once, bottom up, the whole numbering is one pass and every
 * comparison after it is constant.
 *
 * Depth as DATA, because a term is as deep as a program makes it and a peano
 * example builds 2,500 nested `S`.
 */
export function numbering(...trees: readonly Tree[]): Map<string, number>[] {
  const table = new Map<string, number>();
  const numbers: Map<string, number>[] = [];
  for (const tree of trees) {
    const into = new Map<string, number>();
    for (const root of tree.roots) {
      const stack: [string, boolean][] = [[root, false]];
      while (stack.length > 0) {
        const [key, expanded] = stack.pop() as [string, boolean];
        if (!expanded) {
          if (into.has(key)) continue;
          const kids = tree.children.get(key) ?? [];
          if (kids.length > 0) {
            stack.push([key, true]);
            for (let at = kids.length - 1; at >= 0; at -= 1) {
              stack.push([kids[at] as string, false]);
            }
            continue;
          }
        }
        const mark = tree.marks.get(key) as readonly [string, string];
        const kids = tree.children.get(key) ?? [];
        // The signature is the structure itself, written out. A separator that
        // cannot occur in a mark keeps two different structures from spelling
        // the same key.
        const signature = `${JSON.stringify(mark)}\u0000${kids
          .map((child) => into.get(child) as number)
          .join(",")}`;
        let number = table.get(signature);
        if (number === undefined) {
          number = table.size;
          table.set(signature, number);
        }
        into.set(key, number);
      }
    }
    numbers.push(into);
  }
  return numbers;
}

/**
 * Carry a whole surviving subtree's keys over, one node for one node.
 *
 * Depth as DATA: the tree is as deep as the term.
 */
export function transplant(
  before: Tree,
  after: Tree,
  beforeKey: string,
  afterKey: string,
  found: Map<string, string>,
): void {
  const pending: [string, string][] = [[beforeKey, afterKey]];
  while (pending.length > 0) {
    const [beforeAt, afterAt] = pending.pop() as [string, string];
    found.set(afterAt, beforeAt);
    const beforeKids = before.children.get(beforeAt) ?? [];
    const afterKids = after.children.get(afterAt) ?? [];
    const shared = Math.min(beforeKids.length, afterKids.length);
    for (let at = 0; at < shared; at += 1) {
      pending.push([beforeKids[at] as string, afterKids[at] as string]);
    }
  }
}

/** Reconcile a recorded rewrite after heuristic alignment.
 * Equal operands are not evidence that a computed answer is one of them.
 * Only recorded carries survive inside the rewritten subtree; its root may
 * keep its identity when it remains the same kind of drawing node.
 * Time/space: O(N + R), N paired nodes, R result nodes.
 * [source 2026-09-30T01:36:11+10:00:
 * docs/journal/2026-09-06-a-workspace-you-can-work-in.md, selection is not computation]
 */
export function rewritten(after: Tree, root: string, origin: string, retainRoot: boolean,
  found: Map<string, string>, carried: ReadonlyMap<string, string>): string[] {
  const nodes = descendants(after, root);
  for (const key of nodes) {
    const source = carried.get(key);
    if (source === undefined) found.delete(key);
    else found.set(key, source);
  }
  if (!found.has(root) && retainRoot && ![...found.values()].includes(origin)) found.set(root, origin);
  return nodes.filter(key => !found.has(key));
}

/**
 * Map each key of the AFTER subtree onto the BEFORE node it came from.
 *
 * Three cases, and they are the three things a reduction step does to a
 * subtree. It leaves it alone, so the two are the same value and map across one
 * for one. It rewrites it in place, so the head and arity survive and the
 * children are paired off. Or it CONTRACTS it to one of its own descendants,
 * which is what `(if True X 1)` -> `X` does, and then the descendant that
 * survived is the one the whole after-subtree came from. Anything else is a
 * subtree with no predecessor.
 */
export function pair(
  before: Tree,
  after: Tree,
  beforeKey: string,
  afterKey: string,
  found: Map<string, string>,
  emerged: Map<string, string>,
  numbers?: readonly Map<string, number>[],
): void {
  // Numbered once for the whole pair of trees, then carried down: a caller
  // aligning many roots against many roots should hand the same numbering to
  // every one of them rather than pay for it again.
  const counted = numbers ?? numbering(before, after);
  const was = counted[0] as Map<string, number>;
  const now = counted[1] as Map<string, number>;
  if (was.get(beforeKey) === now.get(afterKey)) {
    transplant(before, after, beforeKey, afterKey, found);
    return;
  }
  const kidsBefore = before.children.get(beforeKey) ?? [];
  const kidsAfter = after.children.get(afterKey) ?? [];
  if (kidsBefore.length === 0 && kidsAfter.length === 0) {
    // A HOLE FILLED is the same node with new content. The `$a` in `(fact $a)`
    // and the 3 that lands in it are one node, which is what makes the value
    // arrive in the slot that was waiting rather than replace it, and it is why
    // this is decided before the contraction search: a leaf did not contract to
    // anything, it took a value.
    found.set(afterKey, beforeKey);
    return;
  }
  // A CONTRACTION is looked for BEFORE a head rewrite, because an exact match
  // with a descendant is the stronger evidence: it says this whole subtree
  // stood here a moment ago, where same-role-and-arity only says two nodes look
  // alike. `(if False (+ nevercalled 42) (if (== 2 0) X finish))` selecting its
  // else arm is both -- the two `if`s share a role and an arity -- and reading
  // it as a head rewrite paired `False` with `==`, the `+` subtree with `f2`
  // and the whole surviving `if` with `finish`, so the discarded arm flew
  // across the picture onto the arm that survived and the edges between them
  // stretched over everything in the way
  // [reported 2026-09-03, ch05/06-specializecyclic.metta].
  const wanted = now.get(afterKey);
  const inside = descendants(before, beforeKey);
  const contracted = inside
    .slice(1)
    .find((candidate) => was.get(candidate) === wanted);
  if (contracted !== undefined) {
    transplant(before, after, contracted, afterKey, found);
    // What a contraction throws away is everything between the redex and the
    // part of it that survived: `if`, its condition and its unused arm. They
    // fade where they stand while the part that survived splits off and moves,
    // which is the child coming OUT of the parent rather than the parent eating
    // it.
    return;
  }
  const sameRole =
    (before.marks.get(beforeKey) as readonly [string, string])[1] ===
    (after.marks.get(afterKey) as readonly [string, string])[1];
  if (kidsBefore.length > 0 && sameRole && kidsBefore.length === kidsAfter.length) {
    // SAME ROLE AND SAME ARITY is the same node with its head rewritten, so the
    // arguments underneath it are paired rather than thrown away: `(f a b)` ->
    // `(g a b)` changes one glyph and keeps `a` and `b`. Only the head's text
    // may differ here; a change of role is a change of what the node IS and
    // falls through to the search below.
    found.set(afterKey, beforeKey);
    for (let at = 0; at < kidsBefore.length; at += 1) {
      pair(
        before,
        after,
        kidsBefore[at] as string,
        kidsAfter[at] as string,
        found,
        emerged,
        counted,
      );
    }
    return;
  }
  // Nothing of this subtree survived. This is the whole of a rewrite span at one
  // place: what stood here is L \ K and goes, what stands here now is R \ K and
  // arrives, and the two are glued at this position. So the redex collapses into
  // the term that replaced it AND that term is produced from where the redex
  // was, rather than fading up already in place.
  for (const key of descendants(after, afterKey)) emerged.set(key, beforeKey);
}
