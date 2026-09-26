/**
 * Purpose: compile a program's own animation timing into a curve the drawing
 *   can read without the engine.
 * Assumes: `animation-progress` and `animation-settle` are pure and answer one
 *   finite number for each input from 0 through 1.
 * Guarantees: a compiled curve starts at exactly 0, ends at exactly 1, and is
 *   read by the same piecewise-linear interpolation wherever it is read.
 * Fails when: a program's law answers more than once, answers something that is
 *   not a finite number, or does not start and end where a timing law has to.
 *   A number is what `numberOf` in `./engine.js` reads as one, an integer, a
 *   float or a rational such as `(math-rational 1 2)`, and never a symbol
 *   spelled like one, such as `.5` or `0x0` [tested 2026-09-26T23:54:46+10:00:
 *   test/motion.test.ts "a law's answer is a number only where MeTTa made one"].
 * Decides: `SETTLE_OVERSHOOT`, how far past its destination a form may travel.
 * [source: https://www.w3.org/TR/2024/WD-css-easing-2-20240829/#linear-easing-function-output]
 */

import { Expression, Sym, float, type Atom, type MeTTa } from "tsmetta";
import { numberOf, quoted, storedAtoms, text } from "./engine.js";

/** The law that times a step: how far through it the drawing is. */
export const ANIMATION_PROGRESS = "animation-progress";

/**
 * The second law: how a form TRAVELS, as opposed to how everything else about a
 * step is timed. It is separate because it is allowed to overshoot, and
 * overshooting a colour or an opacity is meaningless where overshooting a
 * position is the whole point of it.
 */
export const ANIMATION_SETTLE = "animation-settle";

/** How many points a law is compiled to. */
export const CURVE_SAMPLE_COUNT = 65;

const ENDPOINT_TOLERANCE = 1e-9;

/**
 * How far past its destination a form may travel before coming back. Enough to
 * read as give, little enough that nothing looks thrown: the default law
 * overshoots by 4.7%.
 */
export const SETTLE_OVERSHOOT = 0.35;

/** The checks both laws share: finite, bounded, and pinned at each end. */
function validated(
  samples: readonly number[],
  name: string,
  low: number,
  high: number,
): number[] {
  if (samples.length < 2) {
    throw new TypeError("samples must hold at least two numbers");
  }
  const normalized = samples.map((value, index) => {
    if (!Number.isFinite(value)) {
      throw new TypeError(
        `${name} sample ${index} must be a finite number, got ${quoted(value)}`,
      );
    }
    if (value < low - ENDPOINT_TOLERANCE || value > high + ENDPOINT_TOLERANCE) {
      throw new RangeError(
        `${name} sample ${index} must be from ${low} to ${high}, ` +
          `got ${quoted(float(value))}`,
      );
    }
    return Math.min(high, Math.max(low, value));
  });
  const first = normalized[0] as number;
  const last = normalized[normalized.length - 1] as number;
  if (Math.abs(first) > ENDPOINT_TOLERANCE) {
    throw new RangeError(`the first ${name} sample must be 0, got ${quoted(float(first))}`);
  }
  if (Math.abs(last - 1) > ENDPOINT_TOLERANCE) {
    throw new RangeError(`the last ${name} sample must be 1, got ${quoted(float(last))}`);
  }
  normalized[0] = 0;
  normalized[normalized.length - 1] = 1;
  return normalized;
}

/**
 * A timing law compiled to samples and read by linear interpolation.
 *
 * Both laws are READ the same way and differ only in what they are allowed to
 * be, so the reading is here and the validation is in each. They stay separate
 * types because a settle law may go past 1 and a progress law may not, and
 * nothing that takes one should accept the other.
 */
abstract class SampledCurve {
  readonly samples: readonly number[];

  protected constructor(samples: readonly number[]) {
    this.samples = samples;
  }

  /** The law's value at one bounded clock reading. */
  at(amount: number): number {
    if (!Number.isFinite(amount)) {
      throw new TypeError(`amount must be a finite number, got ${quoted(amount)}`);
    }
    const bounded = Math.min(1, Math.max(0, amount));
    const position = bounded * (this.samples.length - 1);
    const left = Math.min(this.samples.length - 2, Math.floor(position));
    const fraction = position - left;
    const before = this.samples[left] as number;
    const after = this.samples[left + 1] as number;
    return before + (after - before) * fraction;
  }

  /** The compact form a renderer is handed. */
  toJSON(): number[] {
    return [...this.samples];
  }
}

/** A bounded monotone timing law. */
export class ProgressCurve extends SampledCurve {
  constructor(samples: readonly number[]) {
    const normalized = validated(samples, "progress", 0, 1);
    for (let index = 1; index < normalized.length; index += 1) {
      const previous = normalized[index - 1] as number;
      const current = normalized[index] as number;
      if (current + ENDPOINT_TOLERANCE < previous) {
        throw new RangeError(
          `progress samples must not move backwards; sample ${index - 1} is ` +
            `${quoted(float(previous))} and sample ${index} is ` +
            `${quoted(float(current))}`,
        );
      }
    }
    super(normalized);
  }
}

/**
 * How a form TRAVELS between two frames, overshoot allowed.
 *
 * The same shape as a progress curve and deliberately not the same type: a
 * settle law may go past 1 and come back, and everything a progress curve times
 * -- an opacity, a colour blend, how far one outline has become another -- is
 * meaningless past its end. So position gets this and the rest keeps the
 * monotone law.
 */
export class SettleCurve extends SampledCurve {
  constructor(samples: readonly number[]) {
    super(validated(samples, "settle", -SETTLE_OVERSHOOT, 1 + SETTLE_OVERSHOOT));
  }
}

const smootherstep = (amount: number): number =>
  amount * amount * amount * (amount * (amount * 6 - 15) + 10);

/** The default step timing. */
export const DEFAULT_PROGRESS_CURVE = new ProgressCurve(
  Array.from({ length: CURVE_SAMPLE_COUNT }, (_unused, index) =>
    smootherstep(index / (CURVE_SAMPLE_COUNT - 1)),
  ),
);

/**
 * The default settle law: the step response of a damped spring, normalised to
 * start at 0 and end at 1.
 *
 * Damping 0.65 of critical and a frequency that puts the single overshoot at
 * 4.7% two thirds of the way through, so a form that moves arrives with give in
 * it rather than stopping dead, and settles well inside the step rather than
 * still wobbling when the next one starts.
 *
 * Plain arithmetic, because there is no program in it. Stating a policy in the
 * language is worth an engine crossing; computing a constant is not.
 */
export const SETTLE_DAMPED = 3.9;
export const SETTLE_FREQUENCY = 4.559;
export const SETTLE_PHASE = 0.8556;
export const SETTLE_NORMAL = 1.0202083616529332;

/** The law the samples below were derived from, kept so they can be checked. */
export function dampedSpring(amount: number): number {
  return (
    (1 -
      Math.exp(-SETTLE_DAMPED * amount) *
        (Math.cos(SETTLE_FREQUENCY * amount) +
          SETTLE_PHASE * Math.sin(SETTLE_FREQUENCY * amount))) /
    SETTLE_NORMAL
  );
}

/**
 * The default travel law, as its 65 samples rather than as the arithmetic.
 *
 * `Math.exp` is not required to be correctly rounded, so two runtimes can
 * disagree in its last place [source 2026-09-26T23:08:52+10:00:
 * https://tc39.es/ecma262/#sec-math.exp, "implementation-approximated"], and a
 * curve derived at load time would then differ between them in its last bits.
 * Those samples travel in the editor payload, so a page drawn in one runtime
 * would not compare byte for byte against a page drawn in another.
 *
 * A default law is a CONSTANT of the design rather than a computation, so it is
 * written out. `dampedSpring` stays beside it and the test holds the two
 * together, so the table cannot drift from the law it states. The values are
 * `dampedSpring` at the 65 even amounts as V8 computes it, the runtime this
 * package is built and tested on; they were CPython's until sample 4, where
 * `math.exp` and V8's `Math.exp(-0.24375)` differ in the last place, was set
 * to V8's [measured 2026-09-27T02:02:49+10:00: V8's dampedSpring against the
 * table, 64 of 65 equal and sample 4 one unit in the last place].
 */
const SETTLE_SAMPLES: readonly number[] = [
  0.0, 0.004124262386402407, 0.015844713954868986, 0.03419286441484003,
  0.05825655605159471, 0.08718104112176751, 0.12016946100393869, 0.15648279178624086,
  0.1954393179623642, 0.23641369273236315, 0.2788356401103728, 0.3221883506686897,
  0.3660066193334866, 0.40987477022474783, 0.45342441013108536, 0.49633204885465415,
  0.5383166213748657, 0.5791369435812398, 0.6185891302318696, 0.6565040008181943,
  0.6927444961701273, 0.7272031259267956, 0.7597994644337772, 0.7904777102124152,
  0.8192043218834054, 0.8459657413166664, 0.8707662128223872, 0.8936257053927256,
  0.9145779433473998, 0.9336685492259862, 0.9509533014008258, 0.9664965076521642,
  0.9803694948459911, 0.9926492138790759, 1.0034169581986199, 1.0127571934592021,
  1.0207564952405506, 1.0275025912093083, 1.0330835036594874, 1.03758678800291,
  1.0410988624958433, 1.043704424274624, 1.045485946624887, 1.0465232523197778,
  1.0468931578262528, 1.0466691831894284, 1.0459213224574821, 1.0447158695985796,
  1.0431152949818119, 1.0411781676415397, 1.0389591187145786, 1.0365088416282806,
  1.0338741248211294, 1.0310979129925235, 1.028219393101914, 1.0252741015665505,
  1.022294049339259, 1.0193078617806233, 1.0163409304716882, 1.0134155743420394,
  1.0105512077123173, 1.007764513068541, 1.005069616596944, 1.0024782647113772,
  1.0,
];

export const DEFAULT_SETTLE_CURVE = new SettleCurve(SETTLE_SAMPLES);

/** Whether one stored atom is an equation defining the named law. */
function progressHead(atom: Atom, name: string = ANIMATION_PROGRESS): boolean {
  if (!(atom instanceof Expression) || atom.items.length === 0) return false;
  const first = atom.items[0] as Atom;
  if (first instanceof Sym && text(first) === name) {
    throw new RangeError(`${name} must be an equation, got stored fact ${text(atom)}`);
  }
  if (!(atom.items.length === 3 && first instanceof Sym && text(first) === "=")) {
    return false;
  }
  const head = atom.items[1] as Atom;
  if (
    !(
      head instanceof Expression &&
      head.items.length > 0 &&
      head.items[0] instanceof Sym &&
      text(head.items[0] as Atom) === name
    )
  ) {
    return false;
  }
  if (head.items.length !== 2) {
    throw new RangeError(`${name} must take one progress argument, got ${text(head)}`);
  }
  return true;
}

/** The program's own law, evaluated once per sample. */
function sampleCurve<C extends SampledCurve>(
  engine: MeTTa,
  policy: string,
  name: string,
  build: new (samples: readonly number[]) => C,
): C {
  const samples: number[] = [];
  for (let index = 0; index < CURVE_SAMPLE_COUNT; index += 1) {
    const amount = index / (CURVE_SAMPLE_COUNT - 1);
    let answered: Atom;
    try {
      // `runOne` is the synchronous door AND the one that insists on exactly
      // one answer, which is what a timing law has to give.
      answered = engine.runOne(
        engine.parse(`(${name} ${amount})`),
        engine.space(policy),
      );
    } catch (error) {
      throw new RangeError(
        `${policy} (${name} ${amount}) must answer exactly once: ` +
          `${(error as Error).message}`,
      );
    }
    const value = numberOf(answered);
    if (value === null || !Number.isFinite(value)) {
      throw new TypeError(
        `${policy} (${name} ${amount}) must answer a finite number, ` +
          `got ${text(answered)}`,
      );
    }
    samples.push(value);
  }
  try {
    return new build(samples);
  } catch (error) {
    (error as Error).message = `${policy} ${name}: ${(error as Error).message}`;
    throw error;
  }
}

/**
 * The program's own timing law, or the default one.
 *
 * A program that writes `(= (animation-progress $t) ...)` is stating policy,
 * and reading it means evaluating it, so that path goes through the engine. The
 * DEFAULT is arithmetic with no program in it, so it is arithmetic here.
 */
export function compileProgressCurve(engine: MeTTa, configuration: string): ProgressCurve {
  const stated = storedAtoms(engine, configuration).some((atom) => progressHead(atom));
  return stated
    ? sampleCurve(engine, configuration, ANIMATION_PROGRESS, ProgressCurve)
    : DEFAULT_PROGRESS_CURVE;
}

/** The program's own motion law, or the default one. */
export function compileSettleCurve(engine: MeTTa, configuration: string): SettleCurve {
  const stated = storedAtoms(engine, configuration).some((atom) =>
    progressHead(atom, ANIMATION_SETTLE),
  );
  return stated
    ? sampleCurve(engine, configuration, ANIMATION_SETTLE, SettleCurve)
    : DEFAULT_SETTLE_CURVE;
}
