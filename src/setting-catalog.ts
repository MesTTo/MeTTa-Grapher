/**
 * Purpose: the one description of every setting a program may write: the name
 *   it writes, the field it sets, its default, the bounds the engine checks it
 *   against, what it does in one sentence, and which drawings or pages read it,
 *   so the workspace can show the same list a reader would otherwise assemble
 *   from `docs/settings.md` and the source.
 * Assumes: `DEFAULT_GRAPHER_SETTINGS` is the fallback every setting is derived
 *   from, and the numeric maxima and motion ranges are the ones
 *   `src/settings.ts` and `src/substitution.ts` check against.
 * Guarantees: every path in `SETTING_PATHS` has exactly one row here, and
 *   applying a row's default to the defaults answers the defaults unchanged
 *   [tested 2026-12-08T09:00:00+00:00: test/setting-catalog.test.ts].
 * Fails when: a row names a field that is not a simple value, which
 *   `settingValue` refuses rather than showing as `[object Object]`.
 * Decides: the wording of each setting's terse documentation, and the group a
 *   reader finds it under; the controls themselves are the panel's.
 */

import { activationGlow, type ActivationGlow } from "./activation.js";
import { MAX_ZOOM } from "./field.js";
import {
  DEFAULT_GRAPHER_SETTINGS,
  MAX_DIMENSION,
  MAX_EVENTS,
  MAX_FRAMES,
  MAX_GROWTH_LIMIT,
  MAX_MILLISECONDS,
  MAX_STEPS,
  OUTPUT_VIEWS,
  grapherSettings,
  type GrapherSettings,
} from "./settings.js";
import {
  SUBSTITUTION_MOTION_RANGES,
  substitutionMotion,
  type SubstitutionMotion,
} from "./substitution.js";

/** A value the panel can show and write back. */
export type SettingValue = number | string | boolean | null;

/** What applying a changed setting costs the workspace. */
export type SettingEffect =
  /** The picture the canvas has already laid out changes, so it is recorded again. */
  | "run"
  /** The same drawing is painted with the new value. */
  | "paint"
  /** The canvas does not read it; an export or a player page made later does. */
  | "later"
  /** The canvas reads it as it plays, so the next frame uses the new value. */
  | "live";

/** One of the names a choice setting may take. */
export interface SettingChoice {
  readonly value: string;
  readonly label: string;
}

/** One setting, described for both the reader and the panel. */
export interface SettingSpec {
  /** The path a program writes, `FAMILY KEY`. */
  readonly path: string;
  /** The field this setting sets, in `GrapherSettings` or in the nested policy. */
  readonly field: string;
  /** The policy holding the field, when it is not one of `GrapherSettings`'s own. */
  readonly nested?: "activationGlow" | "substitutionMotion";
  readonly group: string;
  readonly label: string;
  /** The terse documentation shown under the control. */
  readonly about: string;
  /** Which drawings, files or pages read it. */
  readonly where: string;
  readonly effect: SettingEffect;
  readonly kind: "number" | "whole" | "boolean" | "choice";
  /** Whether the setting may be `auto`, which is no value at all. */
  readonly optional?: true;
  readonly choices?: readonly SettingChoice[];
  readonly least?: number;
  readonly most?: number;
  readonly openLeast?: boolean;
  readonly openMost?: boolean;
  readonly step?: number;
  readonly unit?: string;
}

const VIEWS: readonly SettingChoice[] = OUTPUT_VIEWS.map((value) => ({
  value,
  label: value === "side-by-side" ? "Side by side" : value === "graph" ? "Graph" : "Blocks",
}));
const EDITOR_VIEWS: readonly SettingChoice[] = [
  { value: "graph", label: "Graph" },
  { value: "blocks", label: "Blocks" },
];

/** The groups, in the order the panel shows them. */
export const SETTING_GROUPS = [
  "Animation",
  "Evaluation",
  "Activation glow",
  "Substitution motion",
  "Output",
  "Editor",
  "Playback",
] as const;

/** A whole number of drawing units. */
function whole(step = 1): Pick<SettingSpec, "kind" | "step"> {
  return { kind: "whole", step };
}

/** A number that may be fractional. */
function real(step = 0.01): Pick<SettingSpec, "kind" | "step"> {
  return { kind: "number", step };
}

/**
 * A row for one field of a substitution motion, bounded by the same range the
 * checker applies.
 */
function motionRow(key: keyof SubstitutionMotion, about: string, step = 0.01): SettingSpec {
  const range = SUBSTITUTION_MOTION_RANGES[key];
  return {
    path: `substitution ${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    field: key,
    nested: "substitutionMotion",
    group: "Substitution motion",
    label: words(key),
    about,
    where: "This canvas, exports and players",
    effect: "run",
    ...(range.whole === true ? whole() : real(step)),
    least: range.least,
    ...(Number.isFinite(range.most) ? { most: range.most } : {}),
    ...(range.openLeast ? { openLeast: true } : {}),
    ...(range.openMost ? { openMost: true } : {}),
  };
}

/** A field's name in words, for a label. */
function words(key: string): string {
  const spaced = key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const ANIMATION: readonly SettingSpec[] = [
  {
    path: "animation frames-per-step",
    field: "framesPerStep",
    group: "Animation",
    label: "Frames per step",
    about:
      "Frames one morph is drawn over, or auto to pace by time. A step whose values take several hop-lengths lasts that many morphs.",
    where: "This canvas, exports and players",
    effect: "run",
    ...whole(),
    optional: true,
    least: 1,
    most: MAX_FRAMES,
    unit: "frames",
  },
  {
    path: "animation hold-ms",
    field: "holdMs",
    group: "Animation",
    label: "Hold each state",
    about: "How long every settled state is held before the next transition.",
    where: "This canvas, exports and players",
    effect: "run",
    kind: "number",
    least: 0,
    most: MAX_MILLISECONDS,
    step: 10,
    unit: "ms",
  },
  {
    path: "animation step-ms",
    field: "stepMs",
    group: "Animation",
    label: "Step",
    about: "How many milliseconds automatic pacing gives one frame.",
    where: "This canvas, exports and players",
    effect: "run",
    kind: "number",
    least: 1,
    most: MAX_MILLISECONDS,
    step: 1,
    unit: "ms",
  },
  {
    path: "animation morph-ms",
    field: "morphMs",
    group: "Animation",
    label: "Morph",
    about:
      "How long one transition takes, or each hop-length of one whose values take several.",
    where: "This canvas, exports and players",
    effect: "run",
    kind: "number",
    least: 0,
    most: MAX_MILLISECONDS,
    step: 10,
    unit: "ms",
  },
];

const EVALUATION: readonly SettingSpec[] = [
  {
    path: "evaluation max-steps",
    field: "maxSteps",
    group: "Evaluation",
    label: "Max steps",
    about: "The explanatory frames one call is drawn in before its answer.",
    where: "This canvas's recordings",
    effect: "run",
    ...whole(),
    least: 1,
    most: MAX_STEPS,
  },
  {
    path: "evaluation max-events",
    field: "maxEvents",
    group: "Evaluation",
    label: "Max events",
    about: "The recorded events expanded into explanatory detail for one call.",
    where: "This canvas's recordings",
    effect: "run",
    ...whole(),
    least: 1,
    most: MAX_EVENTS,
  },
  {
    path: "evaluation show-pruned",
    field: "showPruned",
    group: "Evaluation",
    label: "Show pruned branches",
    about: "Whether branches confirmed empty are drawn.",
    where: "This canvas's recordings",
    effect: "run",
    kind: "boolean",
  },
];

const ACTIVATION: readonly SettingSpec[] = [
  {
    path: "activation expansion",
    field: "expansion",
    nested: "activationGlow",
    group: "Activation glow",
    label: "Expansion",
    about: "How far the glow reaches past the active expression.",
    where: "This canvas, exports and players",
    effect: "paint",
    ...real(0.1),
    least: 0,
    openLeast: true,
  },
  {
    path: "activation blur",
    field: "blur",
    nested: "activationGlow",
    group: "Activation glow",
    label: "Blur",
    about: "How soft the edge of the glow is.",
    where: "This canvas, exports and players",
    effect: "paint",
    ...real(0.05),
    least: 0,
  },
  {
    path: "activation opacity",
    field: "opacity",
    nested: "activationGlow",
    group: "Activation glow",
    label: "Opacity",
    about: "How strongly the glow shows.",
    where: "This canvas, exports and players",
    effect: "paint",
    ...real(0.01),
    least: 0,
    most: 1,
  },
];

const SUBSTITUTION: readonly SettingSpec[] = [
  motionRow(
    "curveDistanceRatio",
    "How far a route bows from the straight line between its ends, as a share of that line.",
  ),
  motionRow("curveMinBend", "The least a route bows, in drawing units.", 0.5),
  motionRow("curveMaxBend", "The most a route bows; it may not be less than the minimum.", 0.5),
  motionRow("fanSpacing", "How far apart the routes filling one variable's holes are bent.", 0.5),
  motionRow(
    "overlapPadding",
    "How far a route must leave the two outlines it joins before it is drawn.",
    0.5,
  ),
  motionRow("strokeWidth", "The width of a route's line.", 0.05),
  motionRow("targetStrokeWidth", "The width of the ring where a route lands.", 0.05),
  motionRow("targetGlowStart", "When the landing ring begins to glow, as a share of the hop."),
  motionRow("targetGlowExitFraction", "How long the landing ring fades out, as a share of the hop."),
  motionRow("routeOpacity", "The opacity of a route's line."),
  motionRow("sourceOpacity", "The opacity of the ring where a route starts."),
  motionRow("materializeScaleStart", "The size a travelling value starts at, as a share of its own.", 0.05),
  motionRow("materializeMoveStart", "When a travelling value begins to move, as a share of the hop."),
  motionRow("fanoutSplitStartRatio", "When a run of values starts to fan out, as a share of the hop."),
  motionRow(
    "fanoutSplitEndRatio",
    "When a run of values finishes fanning out; it may not be before it starts.",
  ),
  motionRow("arrowLengthRatio", "An arrow's length as a share of its route."),
  motionRow("arrowMinLength", "The shortest an arrow may be.", 0.5),
  motionRow("arrowMaxLength", "The longest an arrow may be; it may not be less than the minimum.", 0.5),
  motionRow("arrowWidthRatio", "An arrow's width as a share of its length."),
  motionRow("arrowRevealStart", "When an arrow starts to appear, as a share of the hop."),
  motionRow("enterFraction", "How much of a hop a value takes to enter."),
  motionRow("exitFraction", "How much of a hop a value takes to leave."),
  motionRow(
    "arrivalStagger",
    "How long each value waits behind the one before it, as a share of a hop.",
  ),
  motionRow("pathSamples", "How many points a route's curve is sampled at.", 1),
];

const OUTPUT: readonly SettingSpec[] = [
  {
    path: "output view",
    field: "gifView",
    group: "Output",
    label: "View",
    about: "The view a GIF of a whole run is drawn in.",
    where: "Command-line GIFs and presentations",
    effect: "later",
    kind: "choice",
    choices: VIEWS,
  },
  {
    path: "output width",
    field: "width",
    group: "Output",
    label: "Width",
    about: "The stage's width in pixels before it is allowed to grow.",
    where: "Command-line GIFs, players and presentations",
    effect: "later",
    ...whole(),
    least: 1,
    most: MAX_DIMENSION,
    unit: "px",
  },
  {
    path: "output scale",
    field: "scale",
    group: "Output",
    label: "Scale",
    about:
      "How many pixels a GIF or a player draws per stage pixel; width times scale must be at most 4096.",
    where: "Command-line GIFs, players and presentations",
    effect: "later",
    ...real(0.1),
    least: 0,
    openLeast: true,
  },
  {
    path: "output max-frames",
    field: "maxFrames",
    group: "Output",
    label: "Max frames",
    about:
      "The most frames an exported animation may have; steps are paced shorter to fit. An export with more settled states is refused.",
    where: "This canvas's block lane and exported animations",
    effect: "run",
    ...whole(),
    least: 1,
    most: MAX_FRAMES,
  },
  {
    path: "output min-scale",
    field: "minScale",
    group: "Output",
    label: "Minimum node size",
    about:
      "The smallest a node is drawn; a stage that would draw smaller grows instead. 0 turns the floor off.",
    where: "This canvas, exports and players",
    effect: "run",
    ...real(0.01),
    least: 0,
    most: MAX_ZOOM,
  },
  {
    path: "output max-stage-growth",
    field: "maxStageGrowth",
    group: "Output",
    label: "Max stage growth",
    about:
      "How many times its nominal width a stage may grow to keep nodes at the minimum size.",
    where: "This canvas, exports and players",
    effect: "run",
    ...real(0.1),
    least: 1,
    most: MAX_GROWTH_LIMIT,
  },
];

const EDITOR: readonly SettingSpec[] = [
  {
    path: "editor view",
    field: "editorView",
    group: "Editor",
    label: "View",
    about: "The view an editor opens a program in; it is checked, and not yet read by the workspace.",
    where: "Nothing yet",
    effect: "later",
    kind: "choice",
    choices: EDITOR_VIEWS,
  },
];

const PLAYBACK: readonly SettingSpec[] = [
  {
    path: "playback autoplay",
    field: "autoplay",
    group: "Playback",
    label: "Autoplay",
    about: "Whether a player page starts on its own.",
    where: "Player pages",
    effect: "later",
    kind: "boolean",
  },
  {
    path: "playback loop",
    field: "loop",
    group: "Playback",
    label: "Loop",
    about: "Whether continuous playback starts again at the end, rather than stopping on the last drawing.",
    where: "This canvas and player pages",
    effect: "live",
    kind: "boolean",
  },
];

/** Every setting, in the panel's order. */
export const SETTING_CATALOG: readonly SettingSpec[] = [
  ...ANIMATION,
  ...EVALUATION,
  ...ACTIVATION,
  ...SUBSTITUTION,
  ...OUTPUT,
  ...EDITOR,
  ...PLAYBACK,
];

/** The rows under one group's heading. */
export function settingGroups(): readonly { readonly group: string; readonly rows: readonly SettingSpec[] }[] {
  return SETTING_GROUPS.map((group) => ({
    group,
    rows: SETTING_CATALOG.filter((spec) => spec.group === group),
  })).filter(({ rows }) => rows.length > 0);
}

/** The value one setting has in a resolved policy. */
export function settingValue(settings: GrapherSettings, spec: SettingSpec): SettingValue {
  if (spec.nested === "activationGlow") {
    return settings.activationGlow[spec.field as keyof ActivationGlow];
  }
  if (spec.nested === "substitutionMotion") {
    return settings.substitutionMotion[spec.field as keyof SubstitutionMotion];
  }
  const value = settings[spec.field as keyof GrapherSettings];
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean" || value === null) {
    return value;
  }
  throw new TypeError(`setting ${spec.path} is not a simple value`);
}

/** What a setting is when nothing has changed it. */
export function defaultSettingValue(spec: SettingSpec): SettingValue {
  return settingValue(DEFAULT_GRAPHER_SETTINGS, spec);
}

/** A value as the panel says it. */
export function settingText(spec: SettingSpec, value: SettingValue): string {
  if (value === null) return "auto";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (spec.kind === "choice" && spec.choices !== undefined) {
    return spec.choices.find((choice) => choice.value === value)?.label ?? String(value);
  }
  return spec.unit === undefined ? String(value) : `${String(value)} ${spec.unit}`;
}

/** The bounds a setting accepts, in prose. */
export function rangeText(spec: SettingSpec): string {
  if (spec.kind === "boolean") return "True or False";
  if (spec.kind === "choice" && spec.choices !== undefined) {
    return `One of ${spec.choices.map((choice) => choice.label).join(", ")}`;
  }
  if (spec.least === undefined && spec.most === undefined) return "";
  const kind = spec.kind === "whole" ? "a whole number" : "a number";
  const least = spec.least ?? Number.NEGATIVE_INFINITY;
  const most = spec.most ?? Number.POSITIVE_INFINITY;
  const auto = spec.optional === true ? ", or auto" : "";
  if (least === Number.NEGATIVE_INFINITY) return `${kind} at most ${most}${auto}`;
  const floor = spec.openLeast === true ? `greater than ${least}` : `at least ${least}`;
  if (most === Number.POSITIVE_INFINITY) return `${kind} ${floor}${auto}`;
  if (spec.openLeast !== true && spec.openMost !== true) {
    return `${kind} from ${least} through ${most}${auto}`;
  }
  return `${kind} ${floor} and ${spec.openMost === true ? "less than" : "at most"} ${most}${auto}`;
}

/** A nested policy's number, refused with the setting's own path in the message. */
function numberOf(spec: SettingSpec, value: SettingValue): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`(setting ${spec.path}) must be a number, got ${String(value)}`);
  }
  return value;
}

/**
 * The whole policy with the values given for the rows given, checked once.
 *
 * One check rather than one per row, so a pair whose order is being changed
 * together — a bend's minimum and maximum — is judged on what was typed, not
 * on the half-changed state between the two fields.
 */
export function settingsFromValues(
  base: GrapherSettings,
  values: ReadonlyMap<string, SettingValue>,
): GrapherSettings {
  const top: Record<string, unknown> = {};
  const glow: Record<string, number> = {};
  const motion: Record<string, number> = {};
  for (const spec of SETTING_CATALOG) {
    if (!values.has(spec.path)) continue;
    const value = values.get(spec.path) as SettingValue;
    if (spec.nested === "activationGlow") glow[spec.field] = numberOf(spec, value);
    else if (spec.nested === "substitutionMotion") motion[spec.field] = numberOf(spec, value);
    else top[spec.field] = value;
  }
  const glowChanged = Object.keys(glow).length > 0;
  const motionChanged = Object.keys(motion).length > 0;
  const resolvedGlow = { ...base.activationGlow, ...glow };
  return grapherSettings({
    ...base,
    ...(top as Partial<GrapherSettings>),
    ...(glowChanged
      ? { activationGlow: activationGlow(resolvedGlow.expansion, resolvedGlow.blur, resolvedGlow.opacity) }
      : {}),
    ...(motionChanged
      ? { substitutionMotion: substitutionMotion({ ...base.substitutionMotion, ...motion }) }
      : {}),
  });
}

/** The rows whose values differ between two policies. */
export function changedSettings(
  before: GrapherSettings,
  after: GrapherSettings,
): readonly SettingSpec[] {
  return SETTING_CATALOG.filter(
    (spec) => !Object.is(settingValue(before, spec), settingValue(after, spec)),
  );
}
