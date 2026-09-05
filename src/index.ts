/**
 * Purpose: the package's public surface.
 * Assumes: a host is installed, which in Node happens by importing this.
 * Guarantees: everything re-exported here is proven against the Python this
 *   was ported from, program for program over PeTTa's own examples.
 * Decides: that this is `./browser.js` plus the modules a browser cannot hold
 *   -- the analysis channel, the corpus reader, the host seam, the rasterizer,
 *   the request checks and booting an engine -- rather than a second list of
 *   the same names. A browser build takes `./browser.js` as its entry.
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
  relativeTo,
  rewrites,
  sites,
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
export { engineRoot, open, storedAtoms, trace, type Step, type Trace } from "./engine.js";
export { useHost, type Host, type Installed } from "./host.js";
export {
  FIELD_LIMIT,
  FIELD_SPACES,
  LIBRARY_SPACE,
  programReduction,
  storeForms,
  type ProgramBounds,
  type ProgramOptions,
  type ProgramRun,
} from "./program.js";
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
