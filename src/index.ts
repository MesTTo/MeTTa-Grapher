/**
 * Purpose: the package's public surface.
 * Assumes: a host is installed, which in Node happens by importing this.
 * Guarantees: everything re-exported here is proven against the Python this
 *   was ported from, program for program over PeTTa's own examples.
 */

export { activationGlow, DEFAULT_ACTIVATION_GLOW, type ActivationGlow } from "./activation.js";
export {
  ANALYSIS_SPACE,
  MatcherUnavailable,
  bindingsOf,
  carriedOf,
  engineHeads,
  generated,
  readerTokens,
  register,
  relativeTo,
  rewrites,
  sites,
  type Rewrite,
  type Site,
} from "./analysis.js";
export {
  descendants,
  numbering,
  pair,
  transplant,
  type Tree,
} from "./align.js";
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
export { bySlug, read, scan, summary, type Example } from "./corpus.js";
export { engineRoot, open, storedAtoms, text, trace, type Step, type Trace } from "./engine.js";
export {
  DEFAULT_HOLD_MS,
  DEFAULT_MAX_FRAMES,
  DEFAULT_MORPH_MS,
  DEFAULT_STEP_MS,
  framesPerStep,
  type PacingOptions,
} from "./gif.js";
export { graphPage, graphSvg, number, PLAIN, type StaticState } from "./graph.js";
export { useHost, type Host, type Installed } from "./host.js";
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
  type Tray,
  type TrayItem,
  type Viewport,
} from "./frames.js";
export {
  encodeGif,
  encodeSvgAnimation,
  gifEncoder,
  nodeSvgRasterizer,
  type GifEncoderLib,
  type SvgAnimation,
  type SvgFrame,
  type SvgRasterizer,
} from "./raster.js";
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
export { pointsAttr, sampleShape, shapePoints, type Point } from "./shapes.js";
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
export {
  Block,
  Constraint,
  SEPARATION_SLACK,
  Solver,
  Variable,
  removeOverlaps,
  type Rect,
} from "./vpsc.js";
