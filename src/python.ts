/**
 * Purpose: answer the questions this port has to answer the way PYTHON answers
 *   them, rather than the way JavaScript would.
 * Assumes: nothing here reads state, and every function is total.
 * Guarantees: each one reproduces a named CPython behaviour and says which.
 *   Sorting is by code point, rounding is half to even, reading a number out of
 *   text is `float`'s grammar over any decimal digit, and naming a value in a
 *   refusal is `repr`.
 * Fails when: `roundHalfEven` is handed something that is not finite. The other
 *   three are total; text they cannot read answers null and the caller decides.
 * Decides: that these live together rather than beside whichever module first
 *   needed one. Ten modules ask for one, from the palette to the packer, and
 *   the alternative was `color.ts` importing the arrangement solver in order to
 *   quote a name in an error message.
 * [tested: build/test/python.test.js; commit=fedd0fbf382036ce46290d6a8a6becaa3a51806c]
 */

/** JavaScript string ordering made explicit rather than locale dependent. */
/**
 * Two strings by CODE POINT, which is the order Python sorts them in.
 *
 * JavaScript's default sort compares UTF-16 code units, so an astral character
 * sorts before one in the basic plane and the two languages disagree about the
 * order of a list of names.
 */
export function compareText(left: string, right: string): number {
  if (left === right) return 0;
  const a = [...left];
  const b = [...right];
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const ac = (a[index] as string).codePointAt(0) as number;
    const bc = (b[index] as string).codePointAt(0) as number;
    if (ac !== bc) return ac - bc;
  }
  return a.length - b.length;
}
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

/**
 * A string as Python's `repr` writes it, which is how every `{x!r}` in the
 * Python this was ported from quotes a value inside a refusal.
 *
 * A refusal is compared by its MESSAGE -- the exception class differs between
 * the two languages and the message is what a client is told -- so a message
 * that quotes a name has to quote it the same way. Single quotes unless the
 * string holds one and no double quote; backslash, the quote and the three
 * whitespace escapes by name; everything unprintable by code, in the shortest
 * of the three widths CPython uses.
 *
 * Printable is Python's own definition: not `Cc`, `Cf`, `Cs`, `Co`, `Cn`, `Zl`,
 * `Zp` or `Zs`, with the space itself the one exception. `\p{C}` and `\p{Z}`
 * are exactly those eight categories.
 * [source: CPython Objects/unicodeobject.c `unicode_repr`, and
 *   `Py_UNICODE_ISPRINTABLE`; commit=fedd0fbf382036ce46290d6a8a6becaa3a51806c]
 */
const UNPRINTABLE = /[\p{C}\p{Z}]/u;

/**
 * A float as Python writes it, which is not how JavaScript writes one.
 *
 * The digits agree -- both languages print the shortest decimal that reads back
 * as the same double -- and the PRESENTATION does not. Python goes to
 * exponential form outside `-4 <= exponent <= 15` and JavaScript outside
 * `-6 <= exponent <= 20`, Python writes at least two exponent digits with an
 * explicit sign, Python always leaves a fractional digit, and the three
 * non-finite values are `inf`, `-inf` and `nan` rather than `Infinity`,
 * `-Infinity` and `NaN`. So `1e-5` is `1e-05` there and `0.00001` here, `1e15`
 * is `1000000000000000.0` there and `1000000000000000` here.
 *
 * `toExponential()` with no argument is the shortest round-trip form by
 * specification, so the digits come from there and only the presentation is
 * rebuilt.
 * [source: CPython `float_repr_style` short repr, and ECMA-262
 *   Number.prototype.toExponential; commit=fedd0fbf382036ce46290d6a8a6becaa3a51806c]
 */
function pythonFloatText(value: number): string {
  if (Number.isNaN(value)) return "nan";
  if (value === Infinity) return "inf";
  if (value === -Infinity) return "-inf";
  // `(-0).toExponential()` is `"0e+0"`, with the sign gone, and Python writes
  // negative zero as `-0.0`.
  if (Object.is(value, -0)) return "-0.0";
  const [mantissa, exponentText] = value.toExponential().split("e") as [string, string];
  const exponent = Number(exponentText);
  if (exponent < -4 || exponent > 15) {
    const sign = exponent < 0 ? "-" : "+";
    return `${mantissa}e${sign}${String(Math.abs(exponent)).padStart(2, "0")}`;
  }
  const negative = mantissa.startsWith("-");
  const digits = (negative ? mantissa.slice(1) : mantissa).replace(".", "");
  const point = exponent + 1;
  let written: string;
  if (point <= 0) written = `0.${"0".repeat(-point)}${digits}`;
  else if (point >= digits.length) written = `${digits}${"0".repeat(point - digits.length)}.0`;
  else written = `${digits.slice(0, point)}.${digits.slice(point)}`;
  return negative ? `-${written}` : written;
}

/**
 * A value as Python's `repr` writes it, for the kinds a refusal can name.
 *
 * `float` is the caller saying the Python holds a float there, which JavaScript
 * cannot tell: it has one number type, so an integral value that Python holds
 * as `4.0` and writes as `4.0` is written here as `4`. Where the Python
 * converts before it reports -- a curve sample, which is `float(value)` before
 * the bound is checked -- the caller says so and the two agree; where it
 * reports the value it was HANDED, an integral float is the one shape this
 * cannot reproduce, and it is stated rather than hidden.
 */
export function pythonRepr(value: unknown, as: "auto" | "float" = "auto"): string {
  if (typeof value === "string") return pythonStringRepr(value);
  if (typeof value === "boolean") return value ? "True" : "False";
  if (value === null || value === undefined) return "None";
  if (typeof value === "number") {
    return as === "float" || !Number.isInteger(value)
      ? pythonFloatText(value)
      : String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((each) => pythonRepr(each, as)).join(", ")}]`;
  }
  return String(value);
}

function pythonStringRepr(text: string): string {
  const quote = text.includes("'") && !text.includes('"') ? '"' : "'";
  let out = quote;
  for (const character of text) {
    const code = character.codePointAt(0) as number;
    if (character === quote || character === "\\") out += `\\${character}`;
    else if (character === "\t") out += "\\t";
    else if (character === "\n") out += "\\n";
    else if (character === "\r") out += "\\r";
    else if (character === " " || (code > 0x1f && code < 0x7f)) out += character;
    else if (code < 0x7f || UNPRINTABLE.test(character)) {
      const hex = code.toString(16);
      if (code < 0x100) out += `\\x${hex.padStart(2, "0")}`;
      else if (code < 0x10000) out += `\\u${hex.padStart(4, "0")}`;
      else out += `\\U${hex.padStart(8, "0")}`;
    } else out += character;
  }
  return out + quote;
}

/** Every decimal digit, which is not the same set as `0` to `9`. */
const DECIMAL_DIGITS = /\p{Nd}/gu;
const ONE_DECIMAL_DIGIT = /^\p{Nd}$/u;

/**
 * What one decimal digit is worth, from the runtime's own Unicode tables.
 *
 * `float` accepts ANY decimal digit and converts it, so `\u0661\u0662\u0663`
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

export function pythonFloat(source: string): number | null {
  const said = source.trim().replace(DECIMAL_DIGITS, (digit) => {
    const code = digit.codePointAt(0) as number;
    return code >= 0x30 && code <= 0x39 ? digit : String(digitValue(code));
  });
  if (!PYTHON_FLOAT.test(said)) return null;
  return Number(said.replaceAll("_", ""));
}

/**
 * Python's `round`, including ties to even.
 *
 * Shared with the block lane, whose corner radius is `round(radius)` on a
 * scaled float: `Math.round` breaks a tie upward and Python breaks it to even,
 * so 12.5 rounds to 13 one way and 12 the other.
 */
export function roundHalfEven(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`a rounded value must be finite, got ${value}`);
  }
  const below = Math.floor(value);
  const fraction = value - below;
  // Python's `round` answers an int and there is no negative zero among them:
  // `round(-0.0)` is `0`, where `Math.floor(-0)` is `-0`.
  if (fraction < 0.5) return below === 0 ? 0 : below;
  if (fraction > 0.5) return below + 1;
  return below % 2 === 0 ? below : below + 1;
}
