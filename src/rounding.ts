/**
 * Purpose: round a finite number to the nearest integer, or write it to a
 *   number of decimals, a tie going to the even neighbour either way.
 * Guarantees: `roundHalfEven` answers an integer and never negative zero;
 *   `fixedHalfEven` writes the decimal nearest the double's exact value, a tie
 *   to the even last digit, with no trailing zeros and never `-0`.
 *   [tested 2026-09-30T11:19:18+10:00: test/rounding.test.ts, against exact
 *   BigInt arithmetic on the double's own bits]
 * Fails when: the value is not finite, which is refused rather than rounded.
 * Time: O(L) in the digits written; trailing zeros come off by a character scan
 *   3 to 4 times faster than the two regular expressions it replaced, with the
 *   same output [measured 2026-09-30T11:16:57+10:00: ai-tmp/ai-round-bench.mjs,
 *   400,000 values].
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

/**
 * `value` to `places` decimals, a tie going to the even last digit, written
 * without trailing zeros.
 *
 * The double's EXACT value is what is rounded, as IEEE 754's roundTiesToEven
 * rounds it. `toFixed` does too, except that it breaks a tie upward, and ICU's
 * formatter rounds the shortest decimal that reads back as the double instead,
 * so 9.865, stored as 9.86500000000000021..., is 9.87 here and 9.86 there.
 * A tie at `places` decimals is `value * 10^places` landing on a half, which
 * happens exactly when `value * 2^(places + 1)`, an exact product, is an odd
 * integer: 10^places brings no factor of two the double lacks. Only then is the
 * even neighbour chosen here; every other value is `toFixed`'s.
 * [source 2026-09-27T01:55:10+10:00: https://tc39.es/ecma262/2025/#sec-number.prototype.tofixed,
 *  "If there are two such n, pick the larger n"]
 * [source: IEEE 754-2019 section 4.3.1, roundTiesToEven]
 */
export function fixedHalfEven(value: number, places: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`a rounded value must be finite, got ${value}`);
  }
  if (!Number.isInteger(places) || places < 0 || places > 100) {
    throw new RangeError(`decimal places must be a whole number from 0 to 100, got ${places}`);
  }
  const doubled = value * 2 ** (places + 1);
  let written: string;
  if (Number.isInteger(doubled) && Math.abs(doubled % 2) === 1) {
    // value * 10^places is exactly (doubled * 5^places) / 2, an odd numerator:
    // the candidates are the whole numbers either side of it, and the even one wins.
    const halves = BigInt(doubled) * 5n ** BigInt(places);
    const below = (halves - 1n) / 2n;
    const nearest = below % 2n === 0n ? below : below + 1n;
    const magnitude = (nearest < 0n ? -nearest : nearest).toString().padStart(places + 1, "0");
    const whole = magnitude.slice(0, magnitude.length - places);
    const fraction = magnitude.slice(magnitude.length - places);
    written = `${nearest < 0n || (nearest === 0n && value < 0) ? "-" : ""}${whole}${places > 0 ? `.${fraction}` : ""}`;
  } else {
    written = value.toFixed(places);
  }
  // Trailing zeros of a fraction, then a bare point, come off; a character scan
  // does what two regular expressions per call did, on every coordinate drawn.
  if (written.includes(".")) {
    let end = written.length;
    while (written.charCodeAt(end - 1) === 48) end -= 1;
    if (written.charCodeAt(end - 1) === 46) end -= 1;
    written = written.slice(0, end);
  }
  return written === "-0" ? "0" : written;
}
