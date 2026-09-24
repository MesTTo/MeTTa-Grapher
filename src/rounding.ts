/**
 * Purpose: round a finite number to the nearest integer, ties to even.
 * Guarantees: the answer is an integer and never negative zero.
 * Fails when: the value is not finite, which is refused rather than rounded.
 */

/**
 * The nearest integer, a tie going to the even neighbour.
 *
 * IEEE 754's default rounding, roundTiesToEven. `Math.round` breaks every tie
 * upward, so a run of halves drifts up by half a unit each; to even, the ties
 * split between the two directions. 12.5 is 12 and 13.5 is 14, where
 * `Math.round` answers 13 and 14.
 * [source: IEEE 754-2019 section 4.3.1, roundTiesToEven]
 */
export function roundHalfEven(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`a rounded value must be finite, got ${value}`);
  }
  const below = Math.floor(value);
  const fraction = value - below;
  // `Math.floor(-0)` is `-0`, and an integer answer has no use for its sign.
  if (fraction < 0.5) return below === 0 ? 0 : below;
  if (fraction > 0.5) return below + 1;
  return below % 2 === 0 ? below : below + 1;
}
