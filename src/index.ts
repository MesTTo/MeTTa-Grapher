/**
 * Purpose: the package's public surface.
 * Assumes: the host seam supplies the platform's default unless a caller installs one
 *   [source 2026-09-29T08:04:09+10:00: src/host.ts:host; src/host.default.ts:DEFAULT_HOST].
 * Decides: that this is `./browser.js` plus the modules a browser cannot hold
 *   -- the analysis channel, the corpus reader, the host seam, the rasterizer
 *   and the GIF writer, the request checks and booting an engine -- rather than
 *   a second list of the same names. A browser build takes `./browser.js` as
 *   its entry [source 2026-09-29T08:04:09+10:00: tools/bundle-browser.mjs].
 */

export * from "./browser.js";
export {
  ANALYSIS_SPACE,
  MatcherUnavailable,
  bindingsOf,
  carriedOf,
  engineHeads,
  generated,
  readerTokens,
  register,
  rewrites,
  sites,
  type ReaderClass,
  type ReaderOrigin,
  type Rewrite,
  type Site,
} from "./analysis.js";
export {
  MAX_MAPPER_FUNCTIONS,
  MAX_MAPPER_NODES,
  directiveSources,
  emptyRequest,
  exampleDirectory,
  exampleRequest,
  firstFiniteNumber,
  mapperRequest,
  singleAtom,
  sourceRequest,
  strictJson,
  traceRequest,
  type MapperRequest,
  type TraceRequest,
} from "./requests.js";
export { bySlug, read, scan, summary, type Example } from "./corpus.js";
export { engineRoot, open, storedAtoms } from "./engine.js";
export { trace, type Step, type Trace } from "./trace.js";
export { useHost, type Host } from "./host.js";
export { deckOf, deckPage, type DeckProgram } from "./present-deck.js";
export {
  FIELD_LIMIT,
  FIELD_SPACES,
  LIBRARY_SPACE,
  analyseProgram,
  programReduction,
  storeForms,
  type ProgramBounds,
  type ProgramOptions,
  type ProgramRun,
} from "./program.js";
export { recordProgram, type RecordedProgram, type ProgramOccurrence } from "./record-program.js";
export { recordCall, recordSource, type RecordedEvent, type RecordedRun } from "./record-run.js";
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
export { renderReductionGif, type ReductionGifOptions } from "./reduction-gif.js";
