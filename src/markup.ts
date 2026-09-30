/**
 * Purpose: a drawing as keyed markup, so a page can repaint only what changed
 *   between two drawings while a file still gets the whole string.
 * Guarantees: `serialize` writes a tree as its open tags, leaves and close
 *   tags in order, which is the string each lane wrote before it built trees:
 *   every drawing digests as it did [tested 2026-09-30T12:38:39+10:00:
 *   tools/drawing-time.mjs, every drawing of nine catalog programs and 400 of
 *   subset-sum identical to b9a520c's];
 *   `keyed` gives each child a key no sibling shares.
 * Decides: a leaf is any string of markup, of any number of elements, so a
 *   lane keeps every string it writes; the tree says which parts of the
 *   drawing can change on their own.
 */

/** A leaf, the markup of zero or more elements, or an element whose children are keyed. */
export type Markup = string | MarkupBranch;

/** One element written as its open tag, its keyed children and its close tag. */
export interface MarkupBranch {
  readonly open: string;
  readonly children: readonly MarkupChild[];
  readonly close: string;
}

/** A child and the key a later drawing's child of the same part is found by. */
export type MarkupChild = readonly [key: string, markup: Markup];

/** The whole string. Time: O(C), C characters written. */
export function serialize(markup: Markup): string {
  if (typeof markup === "string") return markup;
  return markup.open + serializeChildren(markup.children) + markup.close;
}

/** Children written one after another, as their element writes them. */
export function serializeChildren(children: readonly MarkupChild[]): string {
  let written = "";
  for (const [, child] of children) written += serialize(child);
  return written;
}

/**
 * Children in order, each under its key; a key given again is made distinct by
 * how many times it has been given, so two identical keys stay two children in
 * their order. A leaf with no markup is dropped, since it draws nothing.
 * Time: O(K), K children.
 */
export function keyed(entries: Iterable<readonly [string, Markup]>): MarkupChild[] {
  const children: MarkupChild[] = [];
  const given = new Map<string, number>();
  for (const [key, markup] of entries) {
    if (markup === "") continue;
    const count = given.get(key) ?? 0;
    given.set(key, count + 1);
    children.push([count === 0 ? key : `${key}\u0000${count}`, markup]);
  }
  return children;
}
