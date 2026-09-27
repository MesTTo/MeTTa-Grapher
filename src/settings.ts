/**
 * Purpose: resolve every rendering policy from ordinary equations in a MeTTa
 *   space, so a program states how it is drawn in the language it is written in.
 * Assumes: a setting is an equation with the head `(setting FAMILY KEY)`, stored
 *   directly in the named space; the space is read through the engine rather
 *   than through a host door, so what is resolved is what the engine holds
 *   [source 2026-09-27T12:03:02+10:00: src/settings.ts `settingsFromSpace`
 *   reads the space's stored atoms and evaluates each setting in the engine].
 * Guarantees: only equations in the selected space override the typed defaults;
 *   a missing setting falls back, and an empty, ambiguous, unknown or ill-typed
 *   one is refused with the setting path in the message. Every value returned
 *   has been through the same checks the defaults were [tested
 *   2026-09-27T12:01:45+10:00: test/settings.test.ts over
 *   test/fixtures/settings-cases.json, each case compared as the answer or the
 *   refusal it recorded, and "an override is checked like anything else"].
 * Fails when: a setting evaluates to no answer or to more than one, names a
 *   family or key nothing reads, or evaluates to the wrong kind of value
 *   [tested 2026-09-27T12:01:45+10:00: test/settings.test.ts, the cases of
 *   test/fixtures/settings-cases.json and the "is refused by name" tests].
 * Decides: the bounds a resolved setting must fall inside, which are what stops
 *   a program asking for an image nobody can look at.
 * [tested 2026-09-26T23:54:46+10:00: test/settings.test.ts]
 */

import { Expression, Grounded, Sym, byCodePoint, type Atom, type MeTTa, type Space } from "tsmetta";
import { DEFAULT_ACTIVATION_GLOW, activationGlow, type ActivationGlow } from "./activation.js";
import { answers, numberOf, quoted, storedAtoms, text } from "./engine.js";
import {
  MAX_STAGE_GROWTH,
  MAX_ZOOM,
  MIN_SCALE,
  PACK_EFFORT,
  CAMERA_RELEASE,
} from "./field.js";
import {
  DEFAULT_HOLD_MS,
  DEFAULT_MAX_FRAMES,
  DEFAULT_MORPH_MS,
  DEFAULT_STEP_MS,
} from "./gif.js";
import {
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  ProgressCurve,
  SettleCurve,
  compileProgressCurve,
  compileSettleCurve,
} from "./motion.js";
import { DEFAULT_MAX_EVENTS, DEFAULT_MAX_INFERENCES, DEFAULT_MAX_STEPS } from "./reduce-model.js";
import { DIRECTIVE_SPACE } from "./serialize.js";
import { DEFAULT_SUBSTITUTION_MOTION, substitutionMotion, type SubstitutionMotion } from "./substitution.js";

/** The largest a side of a picture may be, which is the most a width is allowed. */
export const MAX_DIMENSION = 4096;

/** The views a picture of a whole run is written in: either lane alone, or both side by side. */
export const OUTPUT_VIEWS = ["blocks", "graph", "side-by-side"] as const;
export type OutputView = (typeof OUTPUT_VIEWS)[number];
const MAX_FRAMES = 360;
const MAX_STEPS = 10_000;
const MAX_EVENTS = 10_000_000;
const MAX_INFERENCES = 1_000_000_000;
const MAX_MILLISECONDS = 60_000;
/**
 * Past this the image stops being one anyone can look at: the stage is already
 * allowed to be sixteen times the nominal one in each direction.
 */
const MAX_GROWTH_LIMIT = 16;

/** What a picture of a program is drawn as, and how the run is evaluated. */
export interface GrapherSettings {
  readonly gifView: OutputView;
  readonly editorView: "graph" | "blocks";
  readonly width: number;
  readonly scale: number;
  /**
   * How many frames one morph is drawn over, or null for as many as it needs;
   * a step whose values take several hop-lengths, a binding and then the holes
   * it fills, lasts that many morphs.
   */
  readonly framesPerStep: number | null;
  readonly maxFrames: number;
  readonly maxSteps: number;
  readonly maxEvents: number;
  /**
   * The engine steps ONE evidence channel may spend on one call. The derivation
   * is meta-interpreted and searches, so a call that compiles something and then
   * runs it does not return at all without a bound. A channel that reaches the
   * bound costs detail and says so, exactly as one that exceeds `maxEvents` does.
   */
  readonly maxInferences: number;
  readonly showPruned: boolean;
  /**
   * How long the packer may search for the arrangement that draws the forms
   * largest, in DETERMINISTIC steps rather than seconds, so the same program
   * packs the same way on a fast machine and a slow one. The greedy placement is
   * the incumbent, so a smaller budget costs how large the drawing is and never
   * the drawing itself; 0 takes the greedy answer.
   */
  readonly packEffort: number;
  /** The smallest a node is drawn, and how far the stage may grow to reach it. */
  readonly minScale: number;
  readonly maxStageGrowth: number;
  readonly holdMs: number;
  readonly stepMs: number;
  readonly morphMs: number;
  /**
   * How much the camera may zoom back IN from one turn to the next. It pulls OUT
   * at once, because not pulling out crops. 1 holds the whole run at its widest
   * moment; a large number is a raw per-turn fit, which snaps.
   */
  readonly cameraRelease: number;
  /**
   * How much a form that is NOT the call being reduced drifts toward the middle
   * of what is on screen once a neighbour arrives or leaves. 1 is the damped
   * settling `field.drifted` describes; 0 holds everything still and moves only
   * what the active call lands on, so the gap a call leaves when it answers
   * stands open for the rest of the run.
   */
  readonly drift: number;
  readonly autoplay: boolean;
  readonly loop: boolean;
  readonly progressCurve: ProgressCurve;
  /** How a form TRAVELS, which may overshoot where the progress curve may not. */
  readonly settleCurve: SettleCurve;
  readonly activationGlow: ActivationGlow;
  readonly substitutionMotion: SubstitutionMotion;
}

const DEFAULTS: GrapherSettings = {
  gifView: "blocks",
  editorView: "graph",
  width: 720,
  scale: 1,
  framesPerStep: null,
  maxFrames: DEFAULT_MAX_FRAMES,
  maxSteps: DEFAULT_MAX_STEPS,
  maxEvents: DEFAULT_MAX_EVENTS,
  maxInferences: DEFAULT_MAX_INFERENCES,
  showPruned: false,
  packEffort: PACK_EFFORT,
  minScale: MIN_SCALE,
  maxStageGrowth: MAX_STAGE_GROWTH,
  holdMs: DEFAULT_HOLD_MS,
  stepMs: DEFAULT_STEP_MS,
  morphMs: DEFAULT_MORPH_MS,
  cameraRelease: CAMERA_RELEASE,
  drift: 1,
  autoplay: true,
  loop: false,
  progressCurve: DEFAULT_PROGRESS_CURVE,
  settleCurve: DEFAULT_SETTLE_CURVE,
  activationGlow: DEFAULT_ACTIVATION_GLOW,
  substitutionMotion: DEFAULT_SUBSTITUTION_MOTION,
};

/** A whole number in range, refused by name rather than clamped. */
function wholeNumber(name: string, value: number, maximum: number): void {
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`${name} must be a whole number from 1 to ${maximum}, got ${value}`);
  }
}

function milliseconds(name: string, value: number, positive = false): void {
  const lower = positive ? 1 : 0;
  if (!Number.isFinite(value) || value < lower || value > MAX_MILLISECONDS) {
    throw new RangeError(
      `${name} must be a finite number from ${lower} to ${MAX_MILLISECONDS}, ` +
        `got ${quoted(value)}`,
    );
  }
}

function inRange(name: string, value: number, least: number, most: number): void {
  if (!Number.isFinite(value) || value < least || value > most) {
    throw new RangeError(`${name} must be a number from ${least} to ${most}, got ${value}`);
  }
}

/**
 * One settings value, checked.
 *
 * Every way a settings value is made goes through here, so a value resolved from
 * a program's equations has been through exactly the checks the defaults were.
 */
export function grapherSettings(fields: Partial<GrapherSettings> = {}): GrapherSettings {
  const settings: GrapherSettings = { ...DEFAULTS, ...fields };
  if (!(OUTPUT_VIEWS as readonly string[]).includes(settings.gifView)) {
    throw new RangeError(
      `gifView must be one of ${OUTPUT_VIEWS.map((view) => quoted(view)).join(", ")}, got ${quoted(settings.gifView)}`,
    );
  }
  if (!["graph", "blocks"].includes(settings.editorView)) {
    throw new RangeError(`editorView must be "graph" or "blocks", got ${quoted(settings.editorView)}`);
  }
  wholeNumber("width", settings.width, MAX_DIMENSION);
  if (!Number.isFinite(settings.scale) || settings.scale <= 0) {
    throw new RangeError(
      `scale must be a finite number greater than 0, got ${quoted(settings.scale)}`,
    );
  }
  wholeNumber("scaled width", Math.round(settings.width * settings.scale), MAX_DIMENSION);
  // A floor above the zoom cap can never be reached, and a growth limit below 1
  // would shrink the very thing it is asked to protect; both are mistakes worth
  // naming rather than silently doing nothing.
  inRange("minScale", settings.minScale, 0, MAX_ZOOM);
  inRange("maxStageGrowth", settings.maxStageGrowth, 1, MAX_GROWTH_LIMIT);
  if (settings.framesPerStep !== null) {
    wholeNumber("framesPerStep", settings.framesPerStep, MAX_FRAMES);
  }
  wholeNumber("maxFrames", settings.maxFrames, MAX_FRAMES);
  wholeNumber("maxSteps", settings.maxSteps, MAX_STEPS);
  wholeNumber("maxEvents", settings.maxEvents, MAX_EVENTS);
  wholeNumber("maxInferences", settings.maxInferences, MAX_INFERENCES);
  for (const name of ["showPruned", "autoplay", "loop"] as const) {
    if (typeof settings[name] !== "boolean") {
      throw new TypeError(`${name} must be a boolean, got ${typeof settings[name]}`);
    }
  }
  milliseconds("holdMs", settings.holdMs);
  milliseconds("stepMs", settings.stepMs, true);
  milliseconds("morphMs", settings.morphMs);
  if (!Number.isFinite(settings.packEffort) || settings.packEffort < 0) {
    throw new RangeError(
      `packEffort must be a number of at least 0, got ${settings.packEffort}`,
    );
  }
  inRange("drift", settings.drift, 0, 1);
  if (!Number.isFinite(settings.cameraRelease) || settings.cameraRelease < 1) {
    throw new RangeError(
      `cameraRelease must be a finite number of at least 1, got ${settings.cameraRelease}`,
    );
  }
  if (!(settings.progressCurve instanceof ProgressCurve)) {
    throw new TypeError("progressCurve must be a ProgressCurve");
  }
  if (!(settings.settleCurve instanceof SettleCurve)) {
    throw new TypeError("settleCurve must be a SettleCurve");
  }
  // Checked rather than trusted, because the glow and the motion arrive as
  // plain objects from a payload as often as they arrive from here.
  activationGlow(
    settings.activationGlow.expansion,
    settings.activationGlow.blur,
    settings.activationGlow.opacity,
  );
  substitutionMotion(settings.substitutionMotion);
  return settings;
}

export const DEFAULT_GRAPHER_SETTINGS: GrapherSettings = grapherSettings();

/** The grouped names a program writes, for diagnostics and for the browser. */
export function settingsToJson(settings: GrapherSettings): Record<string, unknown> {
  return {
    output: {
      view: settings.gifView,
      width: settings.width,
      scale: settings.scale,
      maxFrames: settings.maxFrames,
      packEffort: settings.packEffort,
    },
    editor: { view: settings.editorView },
    animation: {
      framesPerStep: settings.framesPerStep,
      holdMs: settings.holdMs,
      stepMs: settings.stepMs,
      morphMs: settings.morphMs,
      cameraRelease: settings.cameraRelease,
      drift: settings.drift,
      progressCurve: [...settings.progressCurve.samples],
      settleCurve: [...settings.settleCurve.samples],
    },
    evaluation: {
      maxSteps: settings.maxSteps,
      maxEvents: settings.maxEvents,
      maxInferences: settings.maxInferences,
      showPruned: settings.showPruned,
    },
    playback: { autoplay: settings.autoplay, loop: settings.loop },
    activationGlow: { ...settings.activationGlow },
    substitutionMotion: { ...settings.substitutionMotion },
  };
}

function groundedValue(atom: Atom, path: string): unknown {
  if (!(atom instanceof Grounded)) {
    throw new TypeError(`${path} must evaluate to a grounded value, got ${text(atom)}`);
  }
  return atom.value;
}

/**
 * A number as MeTTa makes one, read by `numberOf`: an integer, a float or a
 * rational, so `(math-rational 3 2)` is 1.5 and the symbol `.5` is refused
 * [tested 2026-09-26T23:54:46+10:00: test/settings.test.ts "a number setting
 * is the number MeTTa made, of every kind, and nothing spelled like one"].
 */
function readNumber(atom: Atom, path: string): number {
  const value = numberOf(atom);
  if (value === null) {
    throw new TypeError(`${path} must evaluate to a number, got ${text(atom)}`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`${path} must evaluate to a finite number, got ${text(atom)}`);
  }
  return value;
}

/**
 * A whole number.
 *
 * Judged by its value rather than by the atom's kind: a setting written
 * `720.0` is the number 720 and passes, and `720.5` is refused
 * [measured 2026-09-26T22:45:34+10:00:
 * ai-tmp/comments-proof/ai-comments-claims.mjs T16].
 * The engine does tell the two spellings apart, handing `720.0` back as a
 * `FloatAtom` [tested 2026-09-26T23:56:54+10:00: ai-tmp/ai-analysis-probe-float.mjs].
 */
function readWholeNumber(atom: Atom, path: string): number {
  const value = groundedValue(atom, path);
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new TypeError(`${path} must evaluate to a whole number, got ${text(atom)}`);
  }
  return value;
}

function readBoolean(atom: Atom, path: string): boolean {
  const value = groundedValue(atom, path);
  if (typeof value !== "boolean") {
    throw new TypeError(`${path} must evaluate to True or False, got ${text(atom)}`);
  }
  return value;
}

/** One of a fixed set of names, written as a symbol or as a string. */
function readChoice(...choices: readonly string[]): (atom: Atom, path: string) => string {
  return (atom, path) => {
    const value = atom instanceof Sym ? text(atom) : groundedValue(atom, path);
    if (typeof value !== "string" || !choices.includes(value)) {
      throw new RangeError(`${path} must evaluate to one of ${choices.join(", ")}, got ${text(atom)}`);
    }
    return value;
  };
}

/** A whole number, or the symbol `auto` for as many as it needs. */
function readOptionalWholeNumber(atom: Atom, path: string): number | null {
  if (atom instanceof Sym && text(atom) === "auto") return null;
  return readWholeNumber(atom, path);
}

type Reader = (atom: Atom, path: string) => unknown;

const SETTING_SPECS: ReadonlyMap<string, readonly [keyof GrapherSettings, Reader]> = new Map([
  ["output view", ["gifView", readChoice(...OUTPUT_VIEWS)]],
  ["output width", ["width", readWholeNumber]],
  ["output scale", ["scale", readNumber]],
  ["output max-frames", ["maxFrames", readWholeNumber]],
  ["output min-scale", ["minScale", readNumber]],
  ["output max-stage-growth", ["maxStageGrowth", readNumber]],
  ["output pack-effort", ["packEffort", readNumber]],
  ["editor view", ["editorView", readChoice("graph", "blocks")]],
  ["animation frames-per-step", ["framesPerStep", readOptionalWholeNumber]],
  ["animation hold-ms", ["holdMs", readNumber]],
  ["animation step-ms", ["stepMs", readNumber]],
  ["animation morph-ms", ["morphMs", readNumber]],
  ["animation camera-release", ["cameraRelease", readNumber]],
  ["animation drift", ["drift", readNumber]],
  ["evaluation max-steps", ["maxSteps", readWholeNumber]],
  ["evaluation max-events", ["maxEvents", readWholeNumber]],
  ["evaluation max-inferences", ["maxInferences", readWholeNumber]],
  ["evaluation show-pruned", ["showPruned", readBoolean]],
  ["playback autoplay", ["autoplay", readBoolean]],
  ["playback loop", ["loop", readBoolean]],
] as [string, [keyof GrapherSettings, Reader]][]);

const ACTIVATION_SPECS: ReadonlyMap<string, keyof ActivationGlow> = new Map([
  ["expansion", "expansion"],
  ["blur", "blur"],
  ["opacity", "opacity"],
] as [string, keyof ActivationGlow][]);

/** The one motion field counted rather than measured. */
const WHOLE_MOTION_FIELDS: ReadonlySet<string> = new Set(["path-samples"]);

const SUBSTITUTION_SPECS: ReadonlyMap<string, keyof SubstitutionMotion> = new Map([
  ["curve-distance-ratio", "curveDistanceRatio"],
  ["curve-min-bend", "curveMinBend"],
  ["curve-max-bend", "curveMaxBend"],
  ["fan-spacing", "fanSpacing"],
  ["overlap-padding", "overlapPadding"],
  ["stroke-width", "strokeWidth"],
  ["target-stroke-width", "targetStrokeWidth"],
  ["target-glow-start", "targetGlowStart"],
  ["target-glow-exit-fraction", "targetGlowExitFraction"],
  ["route-opacity", "routeOpacity"],
  ["source-opacity", "sourceOpacity"],
  ["source-anchor-ratio", "sourceAnchorRatio"],
  ["materialize-scale-start", "materializeScaleStart"],
  ["materialize-move-start", "materializeMoveStart"],
  ["fanout-split-start-ratio", "fanoutSplitStartRatio"],
  ["fanout-split-end-ratio", "fanoutSplitEndRatio"],
  ["arrow-length-ratio", "arrowLengthRatio"],
  ["arrow-min-length", "arrowMinLength"],
  ["arrow-max-length", "arrowMaxLength"],
  ["arrow-width-ratio", "arrowWidthRatio"],
  ["arrow-reveal-start", "arrowRevealStart"],
  ["trail-opacity", "trailOpacity"],
  ["trail-ghost-opacity", "trailGhostOpacity"],
  ["enter-fraction", "enterFraction"],
  ["exit-fraction", "exitFraction"],
  ["arrival-stagger", "arrivalStagger"],
  ["path-samples", "pathSamples"],
] as [string, keyof SubstitutionMotion][]);

/** Every `(setting FAMILY KEY)` a program may write, spelled `FAMILY KEY`. */
export const SETTING_PATHS: readonly string[] = [
  ...SETTING_SPECS.keys(),
  ...[...ACTIVATION_SPECS.keys()].map((key) => `activation ${key}`),
  ...[...SUBSTITUTION_SPECS.keys()].map((key) => `substitution ${key}`),
];

/**
 * The family and key one stored atom sets, or null if it sets none.
 *
 * A stored FACT spelled like a setting is refused rather than ignored: writing
 * `(setting output width 900)` instead of the equation is the mistake this
 * catches, and ignoring it would silently draw at the default.
 */
function settingPath(atom: Atom): readonly [string, string] | null {
  if (!(atom instanceof Expression) || atom.items.length === 0) return null;
  const first = atom.items[0] as Atom;
  if (first instanceof Sym && text(first) === "setting") {
    throw new RangeError(`settings must be equations, got stored fact ${text(atom)}`);
  }
  if (
    !(
      atom.items.length === 3 &&
      first instanceof Sym &&
      text(first) === "=" &&
      atom.items[1] instanceof Expression
    )
  ) {
    return null;
  }
  const head = atom.items[1] as Expression;
  if (
    head.items.length === 0 ||
    !(head.items[0] instanceof Sym && text(head.items[0] as Atom) === "setting")
  ) {
    return null;
  }
  if (
    head.items.length !== 3 ||
    !head.items.slice(1).every((child) => child instanceof Sym)
  ) {
    throw new RangeError(
      `setting heads must be (setting FAMILY KEY), got ${text(head)}`,
    );
  }
  return [text(head.items[1] as Atom), text(head.items[2] as Atom)];
}

/** Whether two compiled laws are the same law, which is their samples. */
function sameCurve(left: { samples: readonly number[] }, right: { samples: readonly number[] }): boolean {
  return (
    left.samples.length === right.samples.length &&
    left.samples.every((value, index) => value === right.samples[index])
  );
}

/**
 * Every setting a program declared, merged over the fallback.
 *
 * The space is read through the engine -- `(collapse (get-atoms &name))` for
 * what is stored and `evalStatus` for what each setting evaluates to -- because
 * a setting may be COMPUTED: `(= (setting output width) (twice 160))` is 320
 * only if something evaluates it, and the thing that should evaluate a MeTTa
 * expression is MeTTa.
 */
export function settingsFromSpace(
  engine: MeTTa,
  settingsSpace: string = DIRECTIVE_SPACE,
  fallback: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
): GrapherSettings {
  if (!settingsSpace.startsWith("&")) {
    throw new RangeError(
      `a settings space must be a MeTTa space name starting with &, got ${quoted(settingsSpace)}`,
    );
  }
  const declared: (readonly [string, string])[] = [];
  const seen = new Set<string>();
  for (const atom of storedAtoms(engine, settingsSpace)) {
    const path = settingPath(atom);
    if (path === null) continue;
    const [family, key] = path;
    const known =
      SETTING_SPECS.has(`${family} ${key}`) ||
      (family === "substitution" && SUBSTITUTION_SPECS.has(key)) ||
      (family === "activation" && ACTIVATION_SPECS.has(key));
    if (!known) {
      throw new RangeError(
        `unsupported ${settingsSpace} setting (setting ${family} ${key})`,
      );
    }
    if (seen.has(`${family} ${key}`)) continue;
    seen.add(`${family} ${key}`);
    declared.push(path);
  }
  const progressCurve = compileProgressCurve(engine, settingsSpace);
  const settleCurve = compileSettleCurve(engine, settingsSpace);
  if (
    declared.length === 0 &&
    sameCurve(progressCurve, fallback.progressCurve) &&
    sameCurve(settleCurve, fallback.settleCurve)
  ) {
    return fallback;
  }

  const space: Space = engine.space(settingsSpace);
  const changes: Record<string, unknown> = {};
  const glow: Record<string, number> = {};
  const motion: Record<string, number> = {};
  declared.sort(
    (left, right) => byCodePoint(left[0], right[0]) || byCodePoint(left[1], right[1]),
  );
  for (const [family, key] of declared) {
    const path = `(setting ${family} ${key})`;
    const found = answers(engine, engine.parse(path), space);
    if (found.length !== 1) {
      throw new RangeError(
        `${settingsSpace} ${path} must evaluate to exactly one value, got ${found.length}`,
      );
    }
    const answer = found[0] as Atom;
    if (family === "substitution") {
      motion[SUBSTITUTION_SPECS.get(key) as string] = WHOLE_MOTION_FIELDS.has(key)
        ? readWholeNumber(answer, path)
        : readNumber(answer, path);
    } else if (family === "activation") {
      glow[ACTIVATION_SPECS.get(key) as string] = readNumber(answer, path);
    } else {
      const [field, read] = SETTING_SPECS.get(`${family} ${key}`) as readonly [
        keyof GrapherSettings,
        Reader,
      ];
      changes[field] = read(answer, path);
    }
  }
  const resolvedGlow = { ...fallback.activationGlow, ...glow };
  return grapherSettings({
    ...fallback,
    ...(changes as Partial<GrapherSettings>),
    progressCurve,
    settleCurve,
    activationGlow: activationGlow(
      resolvedGlow.expansion,
      resolvedGlow.blur,
      resolvedGlow.opacity,
    ),
    substitutionMotion: { ...fallback.substitutionMotion, ...motion },
  });
}

/**
 * What a caller may hand `overrideSettings`: any field, or nothing for it.
 *
 * Spelled out rather than `Partial`, because a caller builds this from flags and
 * arguments that are `undefined` when they were not given, and under
 * `exactOptionalPropertyTypes` an omitted property and one written as
 * `undefined` are different types.
 */
export type SettingsOverrides = {
  [Field in keyof GrapherSettings]?: GrapherSettings[Field] | undefined;
};

/**
 * Explicit values over resolved ones.
 *
 * An override left out is `undefined` and changes nothing. `null` is a VALUE
 * here, which is how `framesPerStep` is set back to automatic, so leaving an
 * override out and setting it to `null` are two different requests.
 */
export function overrideSettings(
  settings: GrapherSettings,
  overrides: SettingsOverrides = {},
): GrapherSettings {
  const changes: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(overrides)) {
    if (value !== undefined) changes[name] = value;
  }
  if (Object.keys(changes).length === 0) return settings;
  return grapherSettings({ ...settings, ...(changes as Partial<GrapherSettings>) });
}
