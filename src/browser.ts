/**
 * Purpose: the surface a BROWSER can hold, which is the drawing and everything
 *   under it.
 * Assumes: a bundler resolves `./host.default.js` to `./host.browser.js`
 *   through `package.json`'s `browser` field, and hands `tsmetta` the atom
 *   algebra rather than the whole package. `tools/bundle-browser.mjs` does
 *   both and checks that it did [source 2026-09-27T12:28:30+10:00:
 *   package.json `browser`; tools/bundle-browser.mjs `browserView` and its
 *   refusal when host.browser.js is missing or host.default.js is in].
 * Guarantees: nothing reachable from here reads a file, a path or an
 *   environment, and nothing reachable from here boots an engine. That is not a
 *   claim about intent: `tools/bundle-browser.mjs` refuses to write a bundle
 *   holding any input outside `build/src`, the browser shims, TSMeTTa's
 *   browser build and the drawing's own packages (`tools/bundle-inputs.mjs`),
 *   and `test/browser.test.ts` runs the bundle where no Node API is in scope
 *   and checks that the engine-side modules stayed out [tested
 *   2026-09-27T12:26:52+10:00: test/browser.test.ts "nothing from Node is in
 *   scope where it runs" and "only the modules a browser can hold went in"].
 * Fails when: a module added here reaches the reducer, the corpus reader, the
 *   rasterizer or the request checks. The bundle refuses to build rather than
 *   carrying a `require` a browser cannot run [source
 *   2026-09-27T12:28:30+10:00: tools/bundle-browser.mjs `unexpected` and
 *   `FORBIDDEN`].
 * Decides: that the package surface is this plus the engine-side modules, so
 *   there is one list of exports and `index.js` re-exports it whole. A name
 *   here is a name there.
 * [tested 2026-09-27T12:26:52+10:00: test/browser.test.ts]
 */

export { activationGlow, DEFAULT_ACTIVATION_GLOW, type ActivationGlow } from "./activation.js";
export {
  descendants,
  numbering,
  pair,
  transplant,
  type Tree,
} from "./align.js";
export {
  MAX_TOTAL_PIXELS,
  blockAnimation,
  blockDrawing,
  blockPlan,
  blockStage,
  milliseconds,
  pacing,
  positiveInteger,
  renderScale,
  tokenWidth,
  withinPixelBudget,
  type BlockAnimation,
  type BlockPlan,
  type BlockRecord,
  type BlockSpot,
  type BlockStageOptions,
  type BlockStaging,
  type BlockView,
  type Pacing,
  type PacingFields,
} from "./animation.js";
export {
  DEPARTURE as BLOCK_DEPARTURE,
  FONT,
  SITE_SETTINGS,
  TEAL_SETTINGS,
  blockSvg,
  boxMarks,
  boxesToPrimitives,
  bounds,
  build as buildBlock,
  frameSvg,
  identities,
  interpolate as interpolateBlocks,
  leaving as blockLeaving,
  pathKey,
  placeProgram,
  roundedBackingPath,
  roundedRectPath,
  settings as blockSettings,
  slotKey,
  stageProgram,
  structuralPath,
  union,
  type BlockBox,
  type BlockSettings,
  type Primitive,
  type StageOptions,
  type StagedFrame,
  type Staging,
  type Turn,
  type ViewBox,
} from "./blocks.js";
export { canonicalAtom, canonicalText } from "./canonical.js";
export {
  ANSWER_COLOR,
  CANVAS_BG,
  DARK,
  GLYPHS,
  LITERAL_ROLES,
  PALETTE,
  REGION_STYLES,
  ROLE_STYLES,
  RUNNING_BG,
  TRAY_BORDER,
  atomRole,
  colorFor,
  displayGlyph,
  heatColor,
  learnHeads,
  learnTokens,
  lerpColor,
  nodeRole,
  regionStyleRecords,
  roleOf,
  roleStyleRecords,
  semanticGlyphColor,
  semanticTokenTextColor,
  type NodeColor,
  type NodeRole,
  type NodeStyle,
  type RegionStyle,
  type TokenSurface,
} from "./color.js";
export { completionsFor, knownSymbols, STDLIB } from "./completions.js";
export {
  CAMERA_RELEASE,
  FORM_GAP,
  MAX_STAGE_GROWTH,
  MAX_ZOOM,
  MIN_SCALE,
  PACK_EFFORT,
  REGION_LABEL,
  REGION_MIN,
  REGION_PAD,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  arrange,
  box as regionBox,
  hugged,
  magnified,
  Arrangement,
  Form,
  Region as RegionNode,
  Step as ArrangementStep,
  type ArrangeOptions,
  type Bounds,
  type RegionBox,
} from "./field.js";
export {
  DEPARTURE,
  DEFAULT_STAGE,
  ease,
  graphFrameSvg,
  interpolate,
  interpolateRegions,
  interpolateTray,
  leaving,
  prepareFrame,
  rankedPairs,
  regionsSvg,
  traySvg,
  type DrawnFrame,
  type Frame,
  type FrameEdge,
  type FrameNode,
  type Placement,
  type Region,
  type Viewport as FrameViewport,
} from "./frames.js";
export {
  DEFAULT_HOLD_MS,
  DEFAULT_MAX_FRAMES,
  DEFAULT_MORPH_MS,
  DEFAULT_STEP_MS,
  stepPaces,
  transitionSamples,
  type Pace,
  type PacingOptions,
  type TransitionSample,
} from "./gif.js";
export {
  FOCUS_BELOW,
  anchored,
  atPosition,
  fittedCameras,
  functionNames,
  propagationTrails,
  reductionGraphFrames,
  rekey,
  reservedWidths,
  stateValues,
  targetFills,
  trayOrigins,
  treeOf,
  type GraphFramesOptions,
} from "./graph-frames.js";
export {
  PLAIN,
  graphPage,
  graphSvg,
  number,
  traceFrame,
  type StaticState,
  type TraceFrame,
  type TraceFrameOptions,
  type TraceNode,
} from "./graph.js";
export {
  CHAR_W,
  GAP,
  HEAD_GAP,
  MAX_TEXT,
  MIN_W,
  NODE_H,
  PAD_X,
  ROW,
  displayText,
  layout,
  nodeWidth,
  shorten,
  textUnits,
  type LayoutOptions,
} from "./layout.js";
export {
  Graph,
  atomToGraph,
  heads,
  type AddOptions,
  type GraphNode,
  type NodeKind,
  type ScaleOf,
} from "./model.js";
export {
  ANIMATION_PROGRESS,
  ANIMATION_SETTLE,
  CURVE_SAMPLE_COUNT,
  DEFAULT_PROGRESS_CURVE,
  DEFAULT_SETTLE_CURVE,
  ProgressCurve,
  SETTLE_OVERSHOOT,
  SettleCurve,
  compileProgressCurve,
  compileSettleCurve,
} from "./motion.js";
export {
  compacted,
  framesInProgram,
  laneCount,
  playerPayload,
  requireTraceEvent,
  safeJson,
  type PlayerPayload,
  type TraceEvent,
} from "./payload.js";
export { roundHalfEven } from "./rounding.js";
export {
  activeSlots,
  bindingGroups,
  cellOrder,
  cellsOf,
  compareCells,
  fanFrames,
  fannedCells,
  focusSlots,
  programRegions,
  regionOf,
  regionsOf,
  type BindingGroup,
  type ProgramRegions,
} from "./regions.js";
export {
  ASSERTION_WRAPPERS,
  DIRECTIVE_SPACE,
  composeAtom,
  fromSource,
  graphToAtoms,
  headIndex,
  isConfiguration,
  isDefinition,
  parseLeaf,
  parseProgramTops,
  programForms,
  queryIndexes,
  splitDirectives,
  toSource,
  tracedClaim,
  type LeafOf,
  type TopForm,
} from "./serialize.js";
export {
  DEFAULT_GRAPHER_SETTINGS,
  SETTING_PATHS,
  grapherSettings,
  overrideSettings,
  settingsFromSpace,
  settingsToJson,
  type GrapherSettings,
  type SettingsOverrides,
} from "./settings.js";
export { pointsAttr, sampleShape, shapePoints, type Point } from "./shapes.js";
export {
  ACTIVE_PULL,
  CALL_SCALE,
  PENDING_DIM,
  PENDING_PULL,
  PENDING_STEP,
  STATIC_DIM,
  STATIC_PULL,
  STATIC_SCALE,
  cellOf,
  extentOf,
  firingSlots,
  frameScales,
  hugged as huggedFrame,
  measure,
  pullsFor,
  receded,
  segments,
  stage,
  type StagedRun,
  type StageOptions as StagePassOptions,
} from "./stage.js";
export {
  DEFAULT_SUBSTITUTION_MOTION,
  fanoutTokens,
  geometryRecords,
  interpolateSubstitutions,
  miniature,
  outgoingSubstitutionTargets,
  substitutionOverlaySvg,
  substitutionRecords,
  tokenOpacityOf,
  trailArc,
  type Binding,
  type BindingRecord,
  type DrawnNode,
  type MatchGroup,
  type Miniature,
  type RouteRecord,
  type SubstitutionMotion,
  type SubstitutionPlacement,
  type TrailHop,
} from "./substitution.js";
export { escapeAttr, escapeText, xmlVisible } from "./svg.js";
export {
  TRAY_BUDGET,
  TRAY_GAP,
  TRAY_ITEM_HEIGHT,
  TRAY_LANE_HEIGHT,
  TRAY_LANE_MIN,
  TRAY_MARGIN,
  TRAY_PADDING,
  TRAY_TEXT_SIZE,
  magnifiedTray,
  trayItemWidth,
  trayLabel,
  trayLanes,
  trayNote,
  trayView,
  type Tray,
  type TrayItem,
  type TrayOptions,
} from "./tray.js";
export { variableLinks } from "./variables.js";
export {
  MAX_SCALE as VIEW_MAX_SCALE,
  MIN_SCALE as VIEW_MIN_SCALE,
  initialViewport,
  pan as panViewport,
  toScreen,
  toWorld,
  viewport,
  zoomAt,
  type Viewport,
} from "./viewport.js";
export {
  Block,
  Constraint,
  SEPARATION_SLACK,
  Solver,
  Variable,
  removeOverlaps,
  type Rect,
} from "./vpsc.js";
export { numberOf, quoted, text } from "./engine.js";
