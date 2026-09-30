/**
 * Purpose: hand a value the parts it repeats from the value before it, so a
 *   sequence of values that each repeat most of the one before, a run's laid-out
 *   frames, holds every repeated part once.
 * Assumes: both values are plain data, objects, arrays and primitives, and
 *   nothing mutates a part once it is shared; an instance of a class is kept as
 *   it is and never compared.
 * Guarantees: `shareFrom(previous, current)` leaves `current` deep-equal to what
 *   it was, prototypes included, and makes every part of it that is so equal to
 *   its partner in `previous` that partner: a field's partner is the field of
 *   the same name, an element's the element with the same `key` where the
 *   elements of both arrays have string keys, none twice, and the element at
 *   the same index otherwise. It answers `previous` when the whole is
 *   deep-equal to it [assumed 2026-10-06T14:23:09+11:00, not run on this
 *   commit: test/share.test.ts].
 * Decides: `current` is changed in place, its fields and elements replaced by
 *   their partners, rather than copied, so sharing a frame costs no second copy
 *   of it while the worker still holds the first.
 * [source: https://immerjs.github.io/immer/, "Unchanged parts of a data tree
 *   don't need to be copied and are shared in memory with older versions of the
 *   same state"; the pairing by key is a keyed list's, https://react.dev/learn/rendering-lists#rules-of-keys]
 */

type Plain = Record<string, unknown> | unknown[];

/** An object literal or an array, which is all this compares; anything else is kept by identity. */
function plain(value: unknown): value is Plain {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return Array.isArray(value) || prototype === Object.prototype || prototype === null;
}

const keyOf = (value: unknown): string | undefined =>
  plain(value) && !Array.isArray(value) && typeof value.key === "string" ? value.key : undefined;

/** Whether every element has a key of its own, which is what pairing by key needs. */
const distinct = (keys: readonly (string | undefined)[]): keys is string[] =>
  keys.every((key) => key !== undefined) && new Set(keys).size === keys.length;

/**
 * `current` with each part deep-equal to its partner in `previous` replaced by
 * that partner, or `previous` itself where the two are deep-equal throughout.
 * Time: O(C + P) for C and P parts in `current` and `previous`, each part
 * visited once through `done`. Space: O(C) for `done` and the recursion, which
 * is as deep as the data.
 */
export function shareFrom<T>(previous: T, current: T): T {
  const done = new Map<object, unknown>();
  function visit(before: unknown, now: unknown): unknown {
    if (Object.is(before, now) || !plain(now) || !plain(before) || Object.getPrototypeOf(now) !== Object.getPrototypeOf(before)) return now;
    const seen = done.get(now);
    if (seen !== undefined) return seen;
    // Held while its parts are visited, so a cycle back to it is left as it is.
    done.set(now, now);
    let same: boolean;
    if (Array.isArray(now)) {
      const old = before as unknown[];
      const keys = now.map(keyOf), oldKeys = old.map(keyOf);
      const partners = distinct(keys) && distinct(oldKeys) ? new Map(old.map((one, index) => [oldKeys[index]!, one])) : null;
      same = now.length === old.length;
      for (let index = 0; index < now.length; index++) {
        const partner = partners === null ? old[index] : partners.get(keys[index]!);
        if (partner !== undefined) now[index] = visit(partner, now[index]);
        if (now[index] !== old[index]) same = false;
      }
    } else {
      const old = before as Record<string, unknown>, fields = Object.keys(now);
      same = fields.length === Object.keys(old).length;
      for (const field of fields) {
        if (!Object.hasOwn(old, field)) { same = false; continue; }
        now[field] = visit(old[field], now[field]);
        if (now[field] !== old[field]) same = false;
      }
    }
    const result = same ? before : now;
    done.set(now, result);
    return result;
  }
  return visit(previous, current) as T;
}
