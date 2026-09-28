/**
 * Purpose: read the name a cell is drawn under, `h<n>` for the call at source
 *   position n and `h<n>~<mark>` for another head of that call, and order two
 *   marks the way they were made. `slotOf` strips only a call's branch mark;
 *   punctuation inside stored atoms is data [source 2026-09-28T23:05:21+10:00:
 *   `callCell` and `slotOf` below].
 * Guarantees: `compareMarks` is a total order that reads each run of digits as
 *   the number it spells, so a call's eleventh head, `h1~10`, comes after its
 *   third, `h1~2`, where comparing the text put it between the second, `h1~1`,
 *   and the third [tested 2026-09-27T08:55:09+10:00: test/cells.test.ts].
 */

import { byCodePoint } from "tsmetta";

/**
 * The call a cell belongs to, as its source position and its mark, or null for
 * a cell that is not a call's: `h3~c10` is call 3's head `c10`, `h3` is call
 * 3's first head, and `s1:(fact 3)` is an atom stored in a space.
 */
export function callCell(cell: string): readonly [number, string] | null {
  const at = cell.indexOf("~");
  const slot = at < 0 ? cell : cell.slice(0, at);
  if (!/^h[0-9]+$/.test(slot)) return null;
  return [Number(slot.slice(1)), at < 0 ? "" : cell.slice(at + 1)];
}

/** The source slot of a call's head; stored and state cells remain opaque.
 * [source 2026-09-28T23:05:21+10:00: `callCell` accepts only the h<n> grammar.]
 */
export function slotOf(cell: string): string {
  const call = callCell(cell);
  return call === null || call[1] === "" ? cell : cell.slice(0, cell.indexOf("~"));
}

/**
 * Two marks in the order they were made, each run of digits compared by the
 * number it spells and each other run by code point: `c2` before `c10`, `1`
 * before `m0`, the unmarked first head before both. This is Koelle's alphanum
 * ordering [source: David Koelle, "The Alphanum Algorithm",
 * http://www.davekoelle.com/alphanum.html: split into runs of digits and of
 * everything else, and compare runs of digits numerically]; digits are compared
 * by their length once leading zeros are gone, so no run is too long to order,
 * and equal values fall back to the text so the order stays total.
 * Time: O(|left| + |right|).
 */
export function compareMarks(left: string, right: string): number {
  const runs = (mark: string): string[] => mark.match(/[0-9]+|[^0-9]+/g) ?? [];
  const a = runs(left), b = runs(right);
  for (let at = 0; at < Math.min(a.length, b.length); at += 1) {
    const x = a[at] as string, y = b[at] as string;
    let order: number;
    if (/^[0-9]/.test(x) && /^[0-9]/.test(y)) {
      const p = x.replace(/^0+(?=.)/, ""), q = y.replace(/^0+(?=.)/, "");
      order = p.length - q.length || byCodePoint(p, q) || byCodePoint(x, y);
    } else {
      order = byCodePoint(x, y);
    }
    if (order !== 0) return order;
  }
  return a.length - b.length;
}
