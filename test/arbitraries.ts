/**
 * Purpose: the real numbers property tests draw over a range that touches or
 *   crosses zero, uniform over the range rather than over the doubles in it.
 * Decides: such a range is drawn with `real`. fast-check's `double` spreads its
 *   draws over the doubles it can represent, and between 1e-308 and 1 there
 *   are a thousand binades, so a range reaching zero is drawn almost entirely
 *   at zero: 691 of 1,000 draws on [0, 1) under seed 927 are below 1e-100
 *   [measured 2026-09-27T07:32:26+10:00: fc.sample]. A range of positive
 *   numbers keeps `double`, which spreads it over its binades about evenly and
 *   favours the two at its ends, as a scale, a ratio or a magnitude wants
 *   [measured 2026-09-27T07:44:43+10:00: fc.sample, seed 927, 2,000 draws each:
 *   154 to 200 in every inner binade of [0.05, 20] and 395 and 221 at its ends,
 *   24 to 50 in every inner binade of [1e-6, 1e6] and 338 and 211 at its
 *   ends]; and a test of printing or a codec keeps it for every kind of
 *   double.
 */

import fc from "fast-check";

/**
 * A real uniform in [0, 1), all 53 bits of it, from two unbiased integers, as
 * fast-check's documentation gives it [source: dubzzz/fast-check
 * website/docs/core-blocks/arbitraries/primitives/number.md, "Uniformly
 * distribute 64-bit floating-point numbers": `fc.double` does not uniformly
 * distribute the generated values in the requested range].
 */
export const unit: fc.Arbitrary<number> = fc.noBias(
  fc.tuple(fc.integer({ min: 0, max: (1 << 26) - 1 }), fc.integer({ min: 0, max: (1 << 27) - 1 }))
    .map(([high, low]) => (high * 2 ** 27 + low) * 2 ** -53),
);

/**
 * A real in [min, max]: uniform over the range, and one draw in eight an end of
 * it, or zero where the range crosses it, which are the values a property most
 * often breaks at.
 */
export function real(min: number, max: number): fc.Arbitrary<number> {
  const edges = min < 0 && 0 < max ? [min, 0, max] : [min, max];
  return fc.oneof(
    { arbitrary: unit.map((t) => min + (max - min) * t), weight: 7 },
    { arbitrary: fc.constantFrom(...edges), weight: 1 },
  );
}
