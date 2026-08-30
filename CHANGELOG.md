# Changelog

All notable user-facing changes to pettagrapher are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- Version 0.4 targets the Python API on PeTTa's `petta` branch and requires
  Python 3.12. Core Atom and Space types come from the curated `metta` root;
  no package code imports the hidden `metta.atoms` module.

- Packaging names the private `pymetta` runtime, removes the unused `affine`
  package, and produces a targeted error when the PeTTa checkout is absent.

- Whole-program parsing delegates Atom construction to `metta.forms()`.
  Pettagrapher retains only the document-level `!` marker locator and refuses
  when its top-level slices disagree with PeTTa, including the distinct
  `!;comment` and `! ;comment` cases.

- Editor evaluation now uses `Space.copy()`, `add()`, `eval(atom)`, and
  `derivation(atom)`. Explicit queries run in source order, preserve earlier query
  side effects inside the request scratch, and never stringify parsed atoms
  back into executable source.

- Live directive reads are backed by `Space.subscribe(..., on="both")`.
  Browser polling reads a cached snapshot that is recomputed only after the
  directive space changes. `EditorServer.close()` cancels that standing query
  before closing its `m.pool(workers=1)` worker.

- Graph nodes retain the original Atom for unchanged leaves and expression
  heads. Display text no longer changes `Symbol("42")` into a number or an
  opaque Grounded value into a Symbol during an in-memory round trip.

- JSON carries typed Atom metadata for portable leaves. Custom Grounded
  values and live handles receive an explicit type-and-text fallback for
  display in another process. Source export refuses values whose display text
  PeTTa would read as a different Atom.

- `reduction_page()` accepts an Atom directly, spaces are traversed through
  their collection protocol, and derivation pages render the public
  `Truncated` proof node.

- Reductions now execute to completion before visual analysis. Completed
  PeTTa answers remain authoritative, firing equations supply hollow rule-body
  silhouettes, an extra frame moves each bound value into every matching hole,
  and the following frame materializes each value with its semantic shape.
  Nondeterministic results widen one frontier. A completed public trace fills in recursive
  calls and nondeterministic exits hidden inside control-form proof steps.
  `show_pruned` optionally retains calls with no exit and empty `superpose`
  branches. The editor and direct GIF renderer consume the same analysed
  frames.

- Substitutions now appear as branch-preserving in-canvas motion in Graph
  playback, Blocks playback, standalone pages, and direct GIF output. Solid
  curves start at a keyed source handoff and run to each hollow variable node's
  highlighted existing border, carrying the value along that exact route. A
  keyed value remains one token while those routes overlap, then fans into
  destination copies only after their centers visibly separate. Arrowheads scale
  with route length so short transfers remain subordinate to their nodes. Each
  route reveals from source to destination and its head appears on arrival.
  A travelling token uses the bound Atom's semantic glyph color and the target
  renderer's typography while retaining the destination container background.
  Target borders brighten once on arrival and decay once during handoff. The
  next frame grows Blocks values from size zero and morphs Graph holes into the
  values' normal semantic shapes. Dashed variable-net guides are no longer
  rendered.
  No separate binding card or caption is rendered, and the motion metadata
  does not alter the PeTTa frontier.

- Blocks no longer cross-fade whole layouts or interpolate corners along
  diagonal paths. Same-topology outlines align their closed contours. Different
  topologies switch inside an interpolated, non-collapsing root container, so
  incompatible cubic control points never twist together and the active value
  remains inside the structure. Removed
  descendants shrink into their nearest structural parent before new
  descendants grow from it, so two complete layouts never overlap. Interrupted
  playback continues from the geometry already painted instead of jumping to a
  pending frame. `(setting blocks axis-order)`, `(setting
  blocks axis-split)`, `(setting blocks content-exit-end)`, `(setting blocks
  content-enter-start)`, `(setting blocks topology-exit-end)`, and `(setting
  blocks topology-enter-start)` configure the axis, content, and contour
  handoff schedules.

- Radial active-expression halos are replaced by softly blurred, slightly
  expanded copies of the active nodes' own silhouettes. `ActivationGlow` and
  `(setting activation expansion|blur|opacity)` configure the effect across
  standalone playback and direct Graph GIF frames.

- Play now begins from the editor's current graph and viewport inside the
  existing SVG canvas. Graph and Blocks keep one playback index, the source
  panel stays visible, and Stop animates back to the editable layout before
  restoring node interaction. The first Play click starts playback. Space plus
  left-drag temporarily pans Graph or Blocks during playback, wheel zoom remains
  available, and both views ease back to automatic framing after release.

- The editor is now one structural workspace with fine and major grid lines,
  a persistent left insert/edit sidebar, and a playback transport below the
  same canvas. Editing controls dim in place while a reduction plays, and the
  MeTTaLingo site palette is the single editor palette. Graph and Blocks retain
  the same grid scale and colors.

- Direct GIF output accepts `scale`, including the CLI spelling `--scale 2`,
  to multiply output resolution without changing semantic states or timing.
  Analysis `max_steps`, trace `max_events`, and raster `max_frames` are
  separate limits.

- Rendering policy is now parameterized by ordinary equations in the
  `&mettagrapher` space. Output resolution and view, editor view, animation
  pacing, semantic-analysis limits, playback behavior, and substitution
  geometry share one validated `GrapherSettings` value across Graph, Blocks,
  standalone pages, direct GIFs, and the server. Explicit API or CLI values
  override equations; absent equations use typed defaults; invalid, empty,
  ambiguous, or unknown settings are errors. The same space also replaces
  `&grapher` as the default home for live node directives.

- Standalone reduction pages and direct GIFs now execute preceding explicit
  `!` forms in source order before resolving `&mettagrapher` and analysing the
  final query. Definitions remain data, while deliberate setup side effects
  affect the same discarded scratch used for the reduction.

- GIF playback now targets 20 ms samples across each 550 ms morph, holds
  settled states for 120 ms, and permits up to 360 frames by default. A tight
  frame budget reduces spatial samples while preserving total morph duration.
  Budgets too small to retain every semantic state fail instead of dropping
  reduction steps.

- PeTTa parallel and asynchronous forms have distinct semantic roles. A
  `hyperpose` reduction starts all source lanes together and accumulates the
  public completion stream without fabricating branch identity from PeTTa's
  flat concurrent trace. Optional isolated `eval_status()` diagnostics retain
  confirmed empty lanes, while completed `eval()` answers remain authoritative.

- Graph and block output now follows MeTTaLingo's current palette, semantic
  shapes, straight segmented OKLab wires, profile-based nesting, and pulled
  block outlines. The same visual pipeline supplies static pages, the editor,
  and reduction frames.

- Served `shade-by` and `size-by` directives evaluate `(FUNC node)` through
  the one PeTTa worker. Explicit `shade` and `size` values override mapper
  values, matching MeTTaLingo.

- Test discovery follows `extensions/python`, `METTA_PYTHON`, `METTA_PATH`,
  and `MeTTa(metta_path=...)`. It still refuses to fall through to another
  checkout.

### Added

- `gif()` returns GIF89a bytes directly inside Python, and `save_gif()` writes
  them atomically. Source, Atom, and Atom-sequence inputs support `blocks`,
  `graph`, and `side-by-side` views without a server or browser.

- `python -m pettagrapher gif` renders a source file or stdin directly to a
  bounded GIF.

- `GrapherSettings`, `ActivationGlow`, `SubstitutionMotion`,
  `settings_from_space()`, and their
  default values expose the validated Python representation behind
  `&mettagrapher` equations.

- Regression coverage for Atom-backed graph identity, custom JSON fallbacks,
  PeTTa query-marker semantics, source-ordered queries, copied base equations,
  Atom evaluation inputs, rule silhouettes, substitution transfer frames, nondeterministic
  frontiers, direct GIF bytes and pacing, visual mapper evaluation,
  semantic directive matching, and subscription cleanup.
