/**
 * Purpose: retain an indexed frame sequence while computing only requested entries.
 * Assumes: source values and the mapping remain immutable for the sequence lifetime.
 * Guarantees: each successful mapping runs once; iteration and array methods see every index.
 * Owns resources: cached values live only as long as the returned array.
 * [tested: test/workspace-lazy.test.ts; commit=43fa2a8b8e1c473a765edcd3d30863f2da93925f]
 */

/** Time: O(n) indexing plus the cost of accessed entries. Space: O(n + accessed values).
 * Demand-driven mapping follows Immutable.js Seq, retaining native array indexing.
 * [source: https://github.com/immutable-js/immutable-js/blob/686b8baf1dc825419f5ded2968b48e3432644aff/src/Seq.js]
 */
export function lazyMap<T, U>(source: readonly T[], map: (value: T, index: number) => U): readonly U[] {
  const result: U[] = new Array(source.length);
  for (let index = 0; index < source.length; index += 1) {
    Object.defineProperty(result, index, {
      enumerable: true, configurable: true,
      get() {
        const value = map(source[index]!, index);
        Object.defineProperty(result, index, { value, enumerable: true, configurable: false, writable: false });
        return value;
      },
    });
  }
  return result;
}
