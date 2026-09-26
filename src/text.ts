/**
 * Purpose: read a number out of directive text.
 * Assumes: nothing here reads state.
 * Guarantees: `parseNumber` is total, and text it cannot read answers null so
 *   the caller decides.
 */

/**
 * A number read the way Python's `float` reads one, or null where it refuses.
 *
 * `Number` is not that function. It reads `0x10` as 16, `0b101` as 5, `0o17` as
 * 15, `""` as 0 and `null` as 0, all of which `float` refuses; and it refuses
 * `1_000`, which `float` reads as 1000 because Python allows one underscore
 * between digits. Every one of those can arrive here: a visual directive names
 * a size as an ATOM, and a mapper answers with one.
 *
 * `inf` and `nan` are left unmatched rather than spelled out. Python reads them
 * and every caller then rejects them as not finite, so refusing here reaches the
 * same answer by the same two steps.
 * [source: https://docs.python.org/3/reference/lexical_analysis.html#floating-point-literals
 *   and the `float()` constructor's own grammar; commit=fedd0fbf382036ce46290d6a8a6becaa3a51806c]
 */
const PYTHON_FLOAT =
  /^[+-]?(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?$/;

/** Every decimal digit, which is not the same set as `0` to `9`. */
const DECIMAL_DIGITS = /\p{Nd}/gu;
const ONE_DECIMAL_DIGIT = /^\p{Nd}$/u;

/**
 * What one decimal digit is worth, from the runtime's own Unicode tables.
 *
 * `float` accepts ANY decimal digit and converts it, so `١٢٣`
 * reads as 123 and a drawing that refused it would size a node differently from
 * the Python. JavaScript exposes the `Nd` property as a predicate and not as a
 * value, so the value is recovered from where the digit sits: every maximal run
 * of `Nd` code points is a whole number of ten-digit sets, ascending from zero,
 * so the digit is its distance from the run's start modulo ten. Checked over
 * all 1,114,112 code points: 71 runs, every length a multiple of ten, every
 * digit equal to that distance, longest run 50
 * [measured 2026-09-05 against Python's `unicodedata`].
 *
 * Derived rather than tabulated, so it stays true as Unicode grows.
 */
function digitValue(code: number): number {
  let start = code;
  while (start > 0 && ONE_DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) {
    start -= 1;
  }
  return (code - start) % 10;
}

export function parseNumber(source: string): number | null {
  const said = source.trim().replace(DECIMAL_DIGITS, (digit) => {
    const code = digit.codePointAt(0) as number;
    return code >= 0x30 && code <= 0x39 ? digit : String(digitValue(code));
  });
  if (!PYTHON_FLOAT.test(said)) return null;
  return Number(said.replaceAll("_", ""));
}
