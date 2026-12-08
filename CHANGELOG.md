# Changelog

All notable user-facing changes to MeTTaGrapher are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- The workspace's top bar has a Settings button beside Help. It opens every
  setting a program may write, grouped by what it changes, with the value in
  force, its default, the bounds it accepts, a one-line description and where
  it is read. Apply changes the canvas's own policy and records again the
  programs whose bounds or layout the change affects; nothing is written into
  a program's source. The selected program's own evaluation bounds are listed
  as overrides. The list is `src/setting-catalog.ts`, held to `SETTING_PATHS`
  and to the parser's checks by `test/setting-catalog.test.ts`.

### Changed

- `playback loop` now governs the workspace's continuous playback as well as a
  player page. It was read only by `playerPayload`, so the canvas always
  wrapped onto its opening drawing; the playback clock now stops on the last
  drawing when Loop is off. Its default remains `False`.

- The README's GIFs open on a lambda applied across a list, a fold over a
  relational query, a computed branch table, an empty alternative and several
  equations answering one call, and between them now show every kind of step
  and mark the drawings make: four more GIFs come from the tour's parts, each
  now a lesson of its own (a pruned search, a palindrome's rest pattern, a
  named state, and a second space, `&other`). `examples/readme.json` lists the
  README's GIFs in order, in place of each lesson's `views`, and
  `tools/readme-kinds.mjs` says which kinds they show and which they miss.

- The README opens on the GIFs, and shows the workspace's controls as
  recordings of the workspace, which `npm run docs:ui` makes, in place of
  paragraphs describing them; how to run it, the legend and how a drawing is
  made come after.

- The tour's source says only what it shows, beside the comments on its
  forms; the claims about it are its test's.

- THIRD-PARTY-NOTICES.md credits only other people's work: PeTTa, whose MIT
  notice stays with the examples and the engine taken from it, SWI-Prolog,
  the icons, the packages the bundles carry and the fonts. The entries for
  MesTTo's own MeTTa-Examples, MeTTa-LSP, MeTTaScript and TSMeTTa are gone,
  with the corpus's Apache licence copy, and the formatter files copied from
  MeTTa-LSP and MeTTaScript fall under the repository's MIT licence like every
  other file.

- The repository is MesTTo/MeTTa-Grapher, renamed from mettagrapher, and its
  site is at [mestto.github.io/MeTTa-Grapher](https://mestto.github.io/MeTTa-Grapher/).
  The workspace's GitHub link points there; the package and its command keep
  the name `mettagrapher`.

- The GitHub Pages site is built on this machine with act and published to
  the `gh-pages` branch, which Pages serves while the repository stays
  private. The workflow no longer runs on GitHub's runners or waits for the
  repository to be made public. See [deployment](docs/deployment.md).

- The README shows twenty GIFs of short programs, one kind of animation or a
  few that go together after another as you scroll, in place of the tour's
  two GIFs, which drew every kind in one long run. Eleven come from the
  standard-library lessons, whose recipes in `examples/corpus.json` now carry
  the views the README exports.

- The tour makes a second space, `&other`, and carries the edge `&self` lets
  go into it.

- A program's block plan shares what each turn's blocks repeat with the turn
  before, as a run's graph frames do. See
  [a long run laid out as blocks](docs/journal/2026-10-01-a-long-run-laid-out-as-blocks.md).

- An export shows what the workspace draws. A picture, a GIF and a video of a
  program, the command line's `gif` and the README's GIFs were each drawn
  through a camera of their own, which framed each call on what it drew and
  moved from call to call, while the workspace frames the whole run once and
  holds it still: at two-spaces' last drawing the two differed by 94.8% in
  scale and 701 units in place. Every drawing now goes through the
  workspace's one camera, and an export is drawn at the size the workspace
  draws it, a GIF no longer shrunk until all its frames fit a hundred million
  pixels, since each frame is encoded before the next is drawn. See
  [exports draw what the page draws](docs/journal/2026-10-01-exports-draw-what-the-page-draws.md).

- A hole a value is carried into keeps its name until the value covers it, in
  both lanes. The destination used to empty while its hop's arrow was drawn,
  so the value flew into an empty yellow ring, and in the block lane the holes
  the value would fill next lost their names at once, painted under their own
  pill. A hole now gives way only as far as the arriving value covers it, and
  a block's glyph paints over its own surfaces in every transition. See
  [a hole stays until its value covers it](docs/journal/2026-09-30-a-hole-stays-until-covered.md).

- `mettagrapher trace`, and the library's `trace`, read the run the drawing
  is made from instead of TSMeTTa's own tracer. A call is traced where the
  program's own equations rewrite it or where it reads or changes a space or
  a state, and is entered there, so `(fact (- 3 1))` traces as `(fact 2)` and
  a call backtracking hands a new argument is entered again. Wherever the
  engine's tracer read a program, the trace reads it line for line; it now
  also traces matches and the effects on spaces. `Trace` drops `truncated`,
  since `stopped` already says whether rows were left out and how many, and
  gains `refusals`, and `trace` takes no event bound of its own: a program's
  `(setting evaluation max-events)` bounds it as it bounds the drawing. See
  [the trace reads the drawn run](docs/journal/2026-10-01-the-trace-reads-the-drawn-run.md).

- The workspace's code is eleven modules under `src/workspace/app/`, one per
  concern, where it was one 2,982-line file whose `start()` held all of it; each
  module owns the state it writes, and nothing the workspace does changed. See
  [the workspace in parts](docs/journal/2026-10-01-the-workspace-in-parts.md).

- A playing card repaints only the parts of its drawing that changed. Each
  lane answers a drawing as keyed markup whose string is the one every export
  reads, and the card keeps the elements whose markup did not change, which
  cuts the renderer's work per frame by up to 2.6 ms in Chrome. Root handles
  and atom marks now land on the node they name when a layer is raised; they
  were paired by position and went to neighbouring nodes. See
  [repainting only what changed](docs/journal/2026-09-30-repainting-only-what-changed.md).

- A playing program computes each frame once. Drawing it and placing its space
  handles computed the same frame three times, and every card's position was
  rewritten each frame whether it had moved or not. Script time per frame
  falls by 23 to 27 percent in Chrome, from 9.11 to 6.66 ms for Generate,
  prune and collect's blocks; see
  [each frame drawn once](docs/journal/2026-09-30-each-frame-drawn-once.md).

- A computed value takes its operation's place without the operation
  squashing away and the answer growing out of a point. In the graph the
  operation's node turns into the answer where it stands, its outline, colour
  and label changing at full size, while the operands go into it beneath it.
  In the blocks the operation's letters move toward the answer at their own
  size and fade as the answer fades in at its own. An equal-looking operand
  still cannot lend the answer its identity. See
  [the origin fix](docs/journal/2026-09-30-computed-values-grow-at-the-redex.md)
  and [a redex turns into its answer](docs/journal/2026-09-30-a-redex-turns-into-its-answer.md).

- A value carried into a variable's hole lands on the colour it keeps. The
  hole used to open onto black and change colour again as the expression
  settled; it now opens onto the block's own colour, still outlined in its
  binding's orange. The yellow round a hole a value has landed in is one ring,
  the hole's, where the value's own outline was ringed inside it as well.

- Editing a program stops it. The first keystroke in its code pauses a
  playing program, and so does an edit made through a node. When the edited
  program's new run arrives, it opens paused on its result, and Play replays
  it from the start. An edit made through a node at one step stays on the step
  it changed. A run no longer carries on playing from wherever the old one had
  got to.

- Recorded values promoted from inside a call keep their own node sizes and
  rise above it in both views. The obsolete call morphs toward the settled
  value and disappears, its other parts going into it rather than each
  collapsing onto the value. Computed answers keep distinct identities.
  See [the promotion decision](docs/journal/2026-09-29-values-rise.md).

- Rule boxes use `ρ` in both views and exports. Repeated firings retain their
  existing counts as superscripts, `ρ¹`, `ρ²`, `ρ³`; a box firing once stays
  unnumbered. The key explains the notation, set in the bundled font.
  See [the label decision](docs/journal/2026-09-29-rho-labels.md).

- A connection retained through a rewrite stays one stroke and blends its
  endpoint colours in OKLab. Replacing factorial's condition with `True` no
  longer fades its incoming line out and back in. New and removed connections
  keep their fades. See [the connector decision](docs/journal/2026-09-29-retained-connectors.md).
- `npm test` runs at most two test files concurrently, limiting simultaneous
  native engines and drawing plans during the regression gate.
- The catalog's native answer checks, `npm run examples:check` and the
  recorded answer fixtures, still run each program as written but leave out
  the answers of its `(add-atom &mettagrapher ...)` configuration writes,
  which the drawing performs and never draws. They compared a drawing with a
  `True` it cannot have, so a shipped example could not set its own drawing
  settings. The one definition of a configuration write, `isConfiguration`,
  decides which answers go, and a generated property holds the native answers
  left equal to the walk's. See [the examples' README](examples/README.md).

### Added

- The Examples workspace opens on a tour: `examples/tour.metta`, one program
  that shows every kind of step and mark both views draw for a program this
  engine runs; only hyperpose's parallel branches, which the engine refuses,
  are left out. It writes an edge into a space and later removes one, forks
  on three colours whose matches judge every stored edge at once (taken,
  refused or near miss) and land their copies in alternatives of their own,
  prunes the branch that finds nothing, collapses the rest, recurses over a
  rest pattern, captures a value in a closure, tries a case's rows, and makes,
  names, writes and reads a state.
  `test/tour.test.ts` reads the kinds from the drawing's own definitions and
  fails, naming the kind and the view, when the tour stops showing one. See
  [a tour of every animation](docs/journal/2026-10-01-a-tour-of-every-animation.md).

- `mettagrapher present` writes one self-contained HTML page that presents
  programs step by step, a slide for each: a press plays one reduction step's
  transition as the workspace plays it and holds on the result, a program's
  last step hands on to the next, and the graph lane, the block lane or both
  are shown. The keys are the ones presentation software and clickers use. See
  [presenting a reduction](docs/journal/2026-09-30-presenting-a-reduction.md).

- Ten more lessons under Many answers. Nine come from the MeTTa-Examples
  corpus at its pinned commit:
  - nested superposes flattening into one stream
  - if and case run on every superposed condition
  - let binding each alternative before branching
  - a range built from collapsed alternatives
  - one atom stored per alternative
  - an empty alternative contributing nothing
  - once committing to the first match
  - a range made of superpose and empty, walked by forall and cut by once
  - three equations for one call, summed by foldall

  The tenth searches every selection of 3, 10 and 17 for the one summing to
  20. It is the subset-sum search from the metta-lang.dev tutorial, with three
  numbers rather than four.

  Each runs and draws in both lanes with the same answers as native MeTTa.

- Share opens an export panel beside the button rather than a drop-down list.
  It shows the drawing as it will be written and offers a picture (PNG or
  SVG), a GIF, or a video of the graph lane, the block lane or both side by
  side. Sizes are 1× to 4× for a picture or GIF, 720p to 4K for a video
  (measured on its short side), or any width. The background is the canvas
  colour or transparent. Under Advanced, a video's encoding is MP4 (H.264 or
  AV1) or WebM (VP9, the one that keeps transparency); its frame rate is 30 or
  60, its quality Standard, High or Maximum, its speed half to twice the run's,
  and it can hold the final state up to 3 seconds. Each choice says what the
  file will be (its size, length and frame count) before it is made, and one
  this browser cannot encode is marked and refused. An export runs with
  progress and a Cancel button, keeps going when the panel closes, and draws
  its progress as a ring on the Share button. The choices are kept in this
  browser. A picture can also be copied to the clipboard.

- The workspace's Steps transport plays one recorded transition and stops:
  On one plays forward and Back one reverses it in either lane, at that step's
  own duration and the selected speed. Another press finishes the active move
  immediately and starts the next, without a queue. Reduced motion keeps the
  instant step; Frames and the timeline still seek directly.

- The source field formats MeTTa with MeTTa-LSP's formatter, `formatMetta`:
  short forms stay on one line, long ones break with their arguments aligned,
  and comments stay with the code they describe. Shift+Alt+F formats the field,
  and leaving an edited field formats it before it runs. The worker keeps a
  layout only when TSMeTTa's own reader reads the same program from it, so
  formatting never changes what a program means.

- A stored equation fires by lifting one hatched copy above its source, with
  the same shadow as a bag birth, then carrying it to the rule box. The source
  holds halfway to active through the lift and flight, above other stored atoms
  and below the active expression, then fades back after arrival. Graph strength
  holds at 0.63 between its resting 0.26 and active 1; the block's backing and
  outline hold halfway lit while glyphs keep their role colours. Neither source
  swells. The user's 22:08 ruling replaces the earlier full-strength flash;
  the shared copy birth and travel remain unchanged.

- Values carried into variable slots keep one scale for backings, outlines, letters and hit
  areas. They resize logarithmically through flight, land centred at the
  largest uniform fit in the hole, stay small during reflow and regain their
  natural size afterwards. This replaces the stretched backing retained by
  the earlier uniform-lettering change, following the user's 16:30 choice.
  Bodies replacing calls travel at their own size while the expression opens
  around them, with no shrink or regrowth, following the user's 17:08 ruling.
  Each block flight runs on its own clock and easing, so sequential carries
  keep a single carry's flight time instead of being compressed by whole-step
  easing. Collect step 40 now moves its two bodies and reflows concurrently
  for 550 ms at default speed.
  A bound hole takes its value's role background and keeps an orange outline;
  numbers retain their blue text. Carried subtrees paint together, so a hole
  they cross cannot cover their backing beneath the letters. Each glyph carries
  its inherited background through motion and renaming, and separate forks
  paint as complete groups.
  The contrast property checks resting colour pairs in every block drawing
  and composited colours at settled endpoints against 4.5:1. Transient fade
  alpha is exempt because a fade traverses every contrast level; this is not
  a claim of full WCAG conformance.
  The older landing and span checks now require the centred uniform fit and
  retain their source-order assertions alongside the added role backgrounds.
- Programs execute once through TSMeTTa's native loader. A recording keeps
  each evaluation, alternative, binding and mutation; both views analyse that
  recording after execution. Equal answers keep distinct forks, and stored
  states keep the same handle through allocation, storage and later reads.
  Closures draw their recorded lambda and captures, and annotated arrow types
  use the engine's reader. The speculative walk, derivation interpreter and
  restored space photographs no longer participate in drawing.
  Worker transport retains shared records, cycles, atoms and motion curves
  through a traversal-local identity map in both directions.
  Printed handle aliases preserve quoted data and its exact stored origin.
  The whole-program differential compares drawn state cells and both lanes'
  final state boxes with the independent native allocation census.
  A transferred call the native engine leaves unreduced retains that answer;
  the browser's rollback check injects an actual worker rejection and verifies
  that both sources and the held drawing stay intact.
  The initial-load check waits for visible reserved rooms, including programs
  whose loading placeholder is outside the viewport.
  Variable-only binding bodies retain their exact compiler argument position,
  so their values travel from the binding into the body before handover.
  Placement sweeps obstacle coverage across its candidate grid, retaining
  every candidate and the existing cost and tie rules. Large grids no longer
  exceed JavaScript's function-argument limit while finding their minimum.
  Runs of unchanged extents share one obstacle calculation per overlap,
  preserving frame-key identity and the same selected anchors.
  Catalog border checks reject distant polygons by their bounds before the
  independent side test, and release each lesson after checking both lanes.
  Clock and seed measurements clear their mock histories when restoring the
  controls, releasing completed native engines on success and failure.
  The Chrome load check retains its camera and room samples before assertions,
  so a failed motion check includes the frame timings that produced it.
  Each workspace program owns a fresh native runtime. The bundled language
  metadata lets the first program start after one boot; later source edits
  acquire their own metadata engine. Drawing bounds limit the explanation
  after execution and retain its actual answers and effects; the former
  `evaluation max-inferences` setting is removed.
  See [the recorded-run journal](docs/journal/2026-09-29-one-recorded-run.md).
- Both views show every match verdict together: green checks for taken atoms,
  amber equality marks for near misses, and red crosses at structural clashes.
  Refused and near atoms shake together; reduced motion keeps the marks still.
  Alternatives fork with opaque ink, a shared hatch, lift and shadow, then
  settle as every taken copy lands in its own pattern at once. The same marks
  accompany other bag births and collapse gathers its alternatives together.
  When concurrent patterns judge the same atom differently, numbered marks
  pair each judgment with its pattern and divide the candidate's outline.
- The Examples chooser groups the standard-library catalog by topic and searches
  titles, explanations and code. Corpus-derived lessons carry pinned provenance
  and cover the browser-available PUBLIC operations reported by TSMeTTa's catalog.
  The opening workspace and README demonstrations stay at eight programs.
  Selection is a reproducible set cover; a test fails if any required operation
  loses its last shipped example. `examples:check` reports both drawing views
  and names every omitted host operation with its reason. Lessons carrying an
  exact rational over the worker wire stay outside the chooser, with their
  attributed source and reproducible refusal in `examples/blocked/`.
  Native-answer, diagnostic, closure and history checks run as ordinary tests.
  Packing fixtures use a fixed clock input so changing timestamp text cannot
  masquerade as a placement regression.
  A lesson reserves a room only when two runs under different wall clocks and
  random seeds reproduce its exact dimensions in both views. The examples README
  lists differing rooms; those cards use their actual size when the run arrives.

- Reduction records judge a match's candidates together and distinguish
  taken atoms, repeated-variable near misses and structural refusals. Taken
  alternatives have explicit birth and landing identities; separate paths
  keep separate heads when their terms later become equal.

- A state has an animation of its own in both views. Each state a program
  makes is drawn in a box of its own, solid and orange where a space's box is
  dashed and grey, holding the one value it was last written. `new-state`
  carries its argument into the new box, `change-state!` carries its value in
  over the one there, and `get-state` copies the value out of the box onto
  where it stood, the box keeping it. A state is named by the token a
  program binds to it from the step that binds it on, and by the handle the
  engine made for it before that. A function the program defines that reads
  or writes a state is drawn by its equations, and the state step it reaches
  is drawn as one. The key shows the box.
- In the block view, what a form takes as written is outlined dotted: the
  branches of an `if`, a `let`'s pattern and body, a `case`'s rows, a
  `match`'s pattern and template, each in the rhythm the graph view dots the
  line into it with, so both views mark the same parts. A part the engine
  evaluates before its form acts is drawn plain. The key shows it.
- A `match` against a space has an animation of its own in both views. Each
  stored atom whose shape could take the pattern is judged by the engine.
  A copy of each atom the pattern takes is carried onto the
  pattern and laid over it, the space keeping the atom: the parts the copy
  agrees with stay drawn under it, and each variable opens for the part of
  the copy that lands on it. The pattern then stands bound, each binding
  fills the template from where its value now stands in the pattern, and the
  filled template takes the match's place. Several atoms taken at once each
  land in the alternative their answer is, each alternative growing out of
  the match. A match that takes nothing judges its candidates together, then
  answering nothing, where a query with no answers drew nothing between its
  question and its empty answer. The engine decides which atoms are taken
  and what each binds; a match was drawn as one jump to its answer.
- The **?** button opens a key before the walkthrough: every outline, both
  kinds of line, a value on its way to the hole it fills, the yellow of a
  binding, the glow of the form a step rewrites, the boxes round a rule, a
  space and a hyperpose's branches, the answer belt, and the block view's
  block, hole and space name, each drawn as a drawing draws it beside what it
  means. The walkthrough starts from it and returns to it. The README's
  picture of the key is the same table, `keyGroups` in `src/legend.ts`.
- A space's name, `&self` and every other `&` name, has a shape of its own:
  bowed, bent in on the right and bowed out on the left, as a flowchart draws
  stored data. Its node in the graph view is drawn in that outline, and in the
  block view its name is drawn inside the same outline, unfilled, where a
  hole's pill is filled. A space's label stands in the middle of the room
  the outline leaves it, and the key reads "a space, where atoms are stored".
- Pressing a program's row in the side panel, its name or its code, frames
  that program: the camera eases until its whole graph is centred and fills
  the canvas, zooming in as readily as out, whether or not you have moved the
  camera, and a camera you had moved stays yours. Pressing one of the row's
  buttons or its transport works the program where you are looking, and moves
  the camera only as far as it takes to show the whole graph. Every move of
  the camera zooms and pans together along one path, which zooms evenly and
  draws back across a long pan rather than rushing the plane past.
- The forms TSMeTTa runs natively that have a definition in MeTTa, `let*`
  and every spelling of `map-atom`, `filter-atom` and `foldl-atom`, are drawn
  in both views as their defining rules firing, the way a program's own
  equation fires: the rule appears in a box beside the call, the call's
  parts travel into it, the rule fills in, and its body takes the call's
  place. Each rule takes its list apart with a rest pattern, `($head (:seg
  $tail))`, so a map shows each item meeting the function in turn, a fold
  each item meeting the running value, a filter each item tried and kept or
  dropped, and a `let*` a `let` for its first pair around a `let*` of the
  rest. The rules are `src/rules.metta`, held by a property to answer what
  the native forms answer. A rest pattern's run of siblings travels as one
  value and lands in its gap as all of them.
- A lambda applied to its arguments has an animation of its own in both
  views. The application lights, then each argument leaves its place and
  moves into its parameter; the value fills every occurrence in the body at
  once, binds, and the lambda opens onto its body. A lambda that a value is
  carried into from outside it, the value it captures, glows while the value
  crosses. The closure example now applies its closure, `($f 0)`, where the
  walk draws it, as well as mapping it.
- A `case` has an animation of its own in both views. Its key is tried
  against each row in turn: a copy of the key goes out to a row's pattern and
  comes back while the row and the key are lit, and a row that refuses it
  falls away before the next is tried. The row that matches takes the key
  into its pattern, and the case opens onto that row's body. The
  sequential-bindings example's `case` now has a row that refuses its key
  first. Each `ReductionFrame` records what its step lights (`lit`) and what
  it tried (`tried`).
- Every drawing is set in typefaces bundled with the package: seven cuts of
  GitHub Next's Monaspace v1.400 in `fonts/`, under the SIL Open Font License
  1.1, unmodified. Each kind of atom has a face of its own, from three rules:
  the family says what a name belongs to (Krypton for the engine's operations
  and special forms, Radon for a variable and the form that binds it, Xenon
  for a number, string or truth value, Argon for a name the program writes
  equations for, Neon for any other name and every caption), a special form
  is bold, and a variable is italic. Both lanes, the travelling values, the
  answer belt, the key in the README, the editor and every export use the
  same faces, and a character the faces lack is drawn in the system's own
  monospace.
- `|->`, TSMeTTa's lambda, is drawn as λ, and drawn as a binder, since
  applying it binds its parameters as `let` binds its pattern. `implies` is
  drawn ⇒, `forall` ∀, `empty` ∅ and `sqrt-math` √. A node is as wide as the
  sign it draws, and keeps the name the program wrote: hovering it shows that
  name, and editing it edits that name.
- `stage()` reports what its placement held (`StagedRun.packing`): each
  turn's forms and boxes with the pad their space keeps round them, and the
  union the stage is fitted to. `test/fixtures/packing-bound.json` records
  every catalog example's and recorded program's stage against the lower bound
  those turns set on any stage, so a change in how compact the placement is
  shows as a reviewed diff.
- A dotted line in the graph view leads to an argument its form takes as
  written: an `if`'s branches, a `let`'s pattern and body, and anything a
  parameter typed `Atom` receives. A solid line leads to one evaluated before
  its form acts. A call waiting its turn shows its dotted lines while it
  waits, and a line a step changes eases between the two. Each
  `ReductionFrame` lists these arguments in `held`, as `[head, path]`, and a
  recorded frame carries them where it has any.
- A key to the graph view, `docs/media/legend.svg`, drawn by the view's own
  outline and line code, sits in the README, and the workspace guide says what
  outlines and dotted lines mean.
- `renderReductionGif(source, { view, settings, engine })` renders a program's
  reduction as GIF bytes, and `mettagrapher gif <program> [out.gif] [--view …]`
  writes one from the command line. The view is the program's own
  `(setting output view)` unless the caller names one.
- A side-by-side view draws the graph and block lanes in step, each letterboxed
  into an equal cell under a caption, and shrinks to fit the pixel budget and
  4096-pixel sides.
- `docs/settings.md` lists every setting a program may write, with its range
  and default; a test holds the list and the defaults to what the parser reads.
  `SETTING_PATHS` exports the same list.
- A program's drawing fades in the first time it is shown, and appears at once
  under reduced motion.
- The guide moves the camera to what each of its steps points at, a space's
  handle included, clear of the guide itself, and stops as soon as the reader
  moves the canvas or closes the guide.
- The sidebar's resize edge has a visible grip, which a pointer or the arrow
  keys move, and the sidebar has a styled scrollbar.

### Fixed

- A space's drawing no longer shows what TSMeTTa's specializer stores in it.
  Calling a function with a function as an argument has the engine store a
  copy of it specialised for that argument, and a type declaration for the
  copy, in the program's space. The copy was left out of the drawing, but its
  declaration was drawn as a second declaration of the function it
  specialises: `(apply double 21)` drew two `(: apply ...)`. A program that
  lists or matches its own space still gets the copies, as TSMeTTa answers it.

- Switching a long program's card to the block lane no longer freezes the
  page. The page laid the run out as blocks on its own thread, which froze
  it for 44 s for demo0; the worker that records a run now lays
  it out as blocks too, and the card says it is laying them out until it can
  draw them. See
  [a long run laid out as blocks](docs/journal/2026-10-01-a-long-run-laid-out-as-blocks.md).

- A rule whose head takes a list apart with `(cons $x $xs)` carries the
  list's first item and the rest of it into `$x` and `$xs` in both lanes. The
  pattern was read item for item against the list, so the values appeared
  without travelling and the variables' nodes cut out where the rule was
  bound. See
  [cons cells as TSMeTTa matches them](docs/journal/2026-10-01-cons-cells-as-tsmetta-matches-them.md).

- A block whose colour changes in a step, as a variable's pill does becoming
  the call bound to it, blends its colours and its outline over the step in
  the block lane; it changed them at once as the step began.

- A rest pattern's variable stays hidden in the graph lane while the run that
  filled it settles; it came back at full strength for an instant with the
  line into it.

- A binding's yellow ring stays one outline in the block lane as the hole its
  value leaves gives way; it was redrawn from the hole's outline to the
  value's within an instant.

- A hole's outline closes onto the value landed in it as the value settles in
  the block lane; it jumped to the value's size in the first instant.

- Blocks no longer blink where a step starts in the block lane. A block a
  transition cross-fades was drawn as a new element as the step opened, its
  old paint dropping to nothing while the same paint rose from nothing, and a
  block whose outline settled from a morph was redrawn the same way. A
  block's paint is now keyed by what the block is, so only a real cross-over
  is two elements. See
  [block ink keyed by what it is](docs/journal/2026-10-01-block-ink-keyed-by-what-it-is.md).

- A hole no longer vanishes within a drawing as its value lands, in either
  lane. A hole gave way exactly as far as the arriving value covered it, and a
  value can cover its hole within one drawing: at the end of a block-lane
  flight, which slows into the hole, and when a graph-lane hop lands at full
  speed in the middle of a step. A hole now gives way behind its cover by at
  most a third a drawing, so what the value covers in its last drawing gives
  way under it once it has landed. See
  [a hole gives way at the pace of the drawings](docs/journal/2026-10-01-a-hole-gives-way-at-the-pace-of-the-drawings.md).

- A form a step leaves alone stays where it is in the graph lane when a rule
  instance appears in another cell. At let-star's step 8 the `(let* ...)`
  call's forms moved by up to 3.2 units as its 3 lost the width its variable
  had reserved for it.

- A program whose spaces the reader has moved is drawn step by step as it was
  before the move in the graph lane. A moved space's frames lost what frames
  gained after moving was written: a rule's copy no longer started on its
  stored equation, fact 3's 270 units from it, and nothing a firing lights was
  lit.

- A rule's stored equation lights its lines with its nodes as the rule fires
  in the graph lane. From halfway through a firing its nodes were lit while
  its lines kept their resting colour.

- A program with a long run, as a backward chainer over demo0.mm has, reaches
  the workspace page. Its card read "Data cannot be cloned, out of memory"
  once the worker had recorded it: the worker sent every frame of the run
  whole, 1552.5 MiB for demo0, though a step redraws most of what the
  frame before drew. A frame now shares with the frame before every record it
  repeats, and names the box holding its nodes once a cell rather than once a
  node, so demo0's run goes across in 57.4 MiB. See
  [a long run reaches the page](docs/journal/2026-10-01-a-long-run-reaches-the-page.md).

- A part a form takes as written keeps its dotted outline in the block lane
  while a value carried into it settles. The outline was missing from the end
  of the step the value landed in, where a paused reading rests, and faded in
  over the next step.

- The README's GIFs show each example as the workspace runs it. They were
  drawn one after another in one engine, so each ran over every earlier
  example's atoms, and factorial's block view held two copies of its equation
  and answered 6 sixteen times.

- A run of siblings landing in a gap written in the middle of a pattern, as
  `(pal ($x (:seg $middle) $x))` takes `e v e` from `(l e v e l)`, lands in a
  room of its own in the graph lane. It was laid over the holes either side of
  the gap, the hole after the gap slid across the run into its middle letter,
  and the gap's fill left two empty rings beside the list.

- `mettagrapher` runs where npm installs it. Its file now starts with the line
  npm runs a bin file with node by, so `npx mettagrapher`, as the README
  writes it, starts on Linux and macOS, where it could not. A copy of the
  build without its dependencies names the packages it cannot find and how to
  install them, where it failed with Node's module-resolution stack.

- `mettagrapher trace` prints a program whose questions are all `match`:
  TSMeTTa's tracer followed function calls alone and printed nothing for one.
  A join written as a rule traces with the matches inside it. A form the
  engine refused is named on standard error and the command fails.

- `mettagrapher index` counts one head as `1 head`, not `1 heads`.

- A command whose reader stops early, as `mettagrapher trace ... | head`
  does, ends quietly. It ended with an unhandled `EPIPE` error and its stack.

- A program whose search makes millions of steps runs and draws. The recorder
  kept every step and handed them over at once, so a backward chainer over
  demo0.mm stopped at the engine's 2 GB stack limit in the workspace and
  filled its 4 GB memory in Node. It now keeps as many steps of each call as
  the drawing reads, `max-events`, counts the rest, keeps every effect, and
  hands its record over in pieces: the demo records in 43 s with every answer
  the engine gives. An 8 GB limit cannot be set on this 32-bit engine, and was
  not needed. See
  [a recording within its budget](docs/journal/2026-10-01-a-recording-within-its-budget.md).

- Recording a program no longer changes what it computes. The recorder noted
  the calls backtracking undid from a callback SWI runs just after
  backtracking, and a garbage collection there could crash the engine or hand
  a program an unbound value: a backward chainer's test answered with an
  instantiation error. It now notes them before the next thing it records,
  where a collection is harmless. See
  [unwound calls swept at a row](docs/journal/2026-10-01-unwound-calls-swept-at-a-row.md).

- A value a transfer carries into a slot settles there on the carry's own
  clock again: it stays at the size it landed at, then widens to its own. A
  state's value, read back into the call that asked for it, was grown like a
  computed answer, and its slot widened from 290 to 321 px before the reflow
  began.

- Fading atoms keep their shadows, hatching and lettering masks at the same
  strength until the paint reaches zero. Sorting's answer frontier no longer
  drops its faint alternatives in one drawing. Rewrite glows and answer
  captions meet step boundaries continuously; short binding arrows fade as
  they lose exposed length, and a bound hole crossfades to its value's surface.
  The continuity sweep now reads every emitted SVG paint operation in both
  lanes, including masks and pattern strokes, across the catalog and recorded
  programs. Recorded origins account for copies; visual resemblance does not.

- A long program's code in the side panel scrolls into view to its end. The
  code field could scroll on its own: under the scrollbars a reader's browser
  draws, its scrollbar narrowed it, it wrapped more lines than the coloured
  text behind it, and up to 698 pixels of code hid in a scroll nobody could
  see. The field now grows with its code and never scrolls; the list scrolls
  the whole card. The Chrome check opens the catalog's longest program at
  every side width in a browser that draws scrollbars.
- A video export is no longer blurred and choppy. It used to be recorded in
  real time by `MediaRecorder` from the GIF's frames, under the GIF's own
  limits: at most 360 frames, sharing 100 million pixels among them. That made
  factorial's video 360 frames at 897 × 449, or 964 × 288 side by side, where
  the canvas plays 977 drawings. A video is now encoded frame by frame with
  WebCodecs through Mediabunny, at the chosen size and a constant frame rate.
  Its frames are sampled from the run's own timing, so a 60 fps video of
  factorial at 1080p is 1446 frames at 2158 × 1080, and it takes as long as
  drawing and encoding take rather than as long as the run plays.
- Block workspace drawings keep their natural dimensions, independent of how
  many frames an export samples. GIF, picture and video exports apply their
  own raster budget. Rooms reuse space across forms that never coexist while
  preserving each form's anchor and the fixed whole-run workspace camera.
  Empty turns no longer enlarge the block camera; both lanes use the same
  call-framing rule for exports. Placement includes the target projection so
  equal-cost rooms can retain their nearest free anchor.
  See [the room-sizing journal](docs/journal/2026-09-29-block-rooms.md).
- Chrome checks that advance the workspace clock freeze the current document
  after navigation. Native animation callbacks can no longer advance the
  playhead between the check's explicit turns.
- A collection keeps its caller cell beside the native alternatives until the
  final join. Both lanes retain its glyph identities, and the join carries
  every yielded item into that existing cell, including equal answers.
  Empty collections keep their empty waiting frontier and have no births;
  an inner empty collection leaves its surrounding caller visible.
- Room measurements compare a frozen clock with an advancing clock, so a
  duration can disqualify a fixed reservation even when the final answer
  discards it. Catalog history checks hold clock and seed inputs constant
  while comparing every lesson alone and after both catalog orders.
  A focused thin-forms check also runs after each complete catalog. Lazy
  measurements let that check run alone, and the complete suite reuses the
  same cold rooms and history observations.
- Block binding lookups index each immutable drawing once, preserving duplicate
  ink and drawing order while avoiding a full key scan for every backing.
  Carried-subtree selection marks preorder intervals and appends groups in
  place, avoiding repeated ancestor strings and growing-array copies.
- The Chrome load check judges a row press's camera move by the app's clock.
  It stepped the page through its animation frames and failed a correct move
  whenever a loaded machine left 70 to 123 ms between two frames, since one
  frame then carried half the move. It now freezes the page's frames and steps
  the app through uneven turns, one of them 123 ms, and after every turn the
  camera must be within a hundredth of a pixel of the view the move plans for
  the time given. A camera that cuts to its end, eases linearly, or eases a
  frame's worth a turn fails at the first turn. The camera's timing lives in
  one place (`moveShare`), which both the app and the check read.
- Worker transport checks await program reductions, so an asynchronous service
  is checked through its completed packets.
- The block camera includes birth badges, shadows and verdict witnesses in its
  framing. Export cameras follow their sampled bounds, keeping small leaf
  alternatives' badges visible and meeting step boundaries continuously while
  the whole-run camera stays fixed.

- Continuity verification accounts for a parent replaced by visible fork copies
  once. The previous check also counted that parent as abruptly disappearing.
  Four complete library programs and generated negative controls guard the
  distinction between a recorded split and missing drawing content.
- Graph interpolation follows the frame's identities instead of pairing new
  nodes by spelling, fixing the annotated-answer example's first-frame flicker.
  Whole carried subtrees have one origin in both lanes. A carried variable
  changing spelling keeps its combined opacity while both glyphs move together.
- Answer lettering remains visible on the workspace's transparent canvas.
- A leaf promoted into an expression keeps one graph node and one outline.
  The old leaf and new expression could share a key while drawing separately,
  leaving an edge attached to the wrong border in `lib_random`.
- Held block outlines preserve their dot-to-gap ratio at every layout scale.
  Rounding each length separately distorted the rhythm in `lib_reflect`'s
  builtins listing, although both lanes marked the correct held arguments.
- Stored atoms containing periods or other key separators keep their complete
  cell identities in both views. Floats and the documentation imported by
  `lib_derived` now lay out correctly. Graph nodes carry their cell explicitly;
  branch marks are interpreted only for call cells.
- A token a program binds with `bind!` is replaced in every form read after
  it, as MeTTa reads a program. The whole program used to be read before
  anything ran, so `(+ &six 1)` after `(bind! &six 6)` answered an error,
  `(get-state &counter)` after `(bind! &counter (new-state 0))` was refused,
  and `(change-state! &counter 5)` wrote a second state named `&counter`
  rather than the one `bind!` named. A space `(new-space)` made and `bind!`
  named was likewise a second space `add-atom` made by name. A space the
  engine made is drawn by the token bound to it, whether or not the step
  that binds it is animated, and a token one program binds reaches no
  program after it.
- A call stands in the box of the space it addresses when its turn comes,
  read with the tokens the forms before it bound. It stood in a box named for
  any `&`-name it spelled, so `(change-state! &counter 5)` stood in a box of
  its own named `&counter`.
- In the graph view a value that has landed no longer fades out and back in
  on the next step. Its travelling copy faded as the nodes it landed as faded
  in, the two together three quarters of the value's strength halfway
  through, with the hole it filled still turning into it underneath:
  "Sequential and pattern bindings" dimmed its rule's `$x` and `3` from
  drawing 110 to 130, and every other example that lands a value did the
  same. The nodes now rise under the copy while it stays whole, and the copy
  fades from over them once they are.
- In the block view a rule's box stands beside the call it fires for. It was
  given the call's own place, so the call was drawn over the equation in its
  box, as "Sequential and pattern bindings" did at step 11 and every example
  that fires a rule did somewhere. A block whose name holds a `]`, as the
  equations the engine's specializer writes do, is read back whole from its key.
- A node keeps its outline however long its label. A node was drawn from its
  outline sampled at 40 even angles about its centre, so a long label left
  each end two or three samples: from about ten cells on, the corners were
  cut from the top edge, `change-state!` drew chamfers several times their
  size, and at 24 cells a symbol, a control form and a binder all drew as the
  same pointed hexagon. Each end is now sampled at even angles of its own
  square, as it is built, so every node draws its ends as the narrowest node
  holding them does, within 0.61 units of its outline, and every role is
  drawn nearer its own outline than any other role's at every label length.
  The key draws the same samples a drawing does.
- A binding no longer draws a faded copy of its value, with a dashed arrow to
  it, where an earlier rewrite had picked the value up. Generate, prune and
  collect drew one from its 305th drawing, a 4 standing beside `(upto 2 4)`
  where the query `(upto 1 4)` had held it five steps before, a place holding
  nothing by then, so it read as an atom in the space that an arrow pointed at.
  The walk shows a carried value's way as it happens, filling every occurrence
  of its variable from the binding, so the copy only repeated that later.
- The workspace holds still while its examples load. Every example that
  finished running re-packed all the programs tallest first and snapped the
  camera to where the selected one was going while its card was still
  springing from where it had been, so on a large window the view swung by
  thousands of pixels as the examples arrived: 2,590 px at 2560 by 1440 when
  the `let*` example learnt its size, on every load since the native forms
  grew rule boxes. Each example now carries the room its drawing takes,
  recorded from its run into `examples/boxes.json` by `npm run record`, so it
  is laid out where it stays before it runs, and the camera frames the selected
  program where its card is drawn, so a card never jumps on screen. The cards
  no longer cross one another while the examples load.
- The Chrome page check, `node tools/workspace-page.mjs --check`, runs from a
  checkout at any depth. It pointed Chrome's temporary directory into the
  checkout, where Chrome binds its singleton socket, and a socket's path must
  be shorter than 108 bytes, so from a checkout path of about 60 characters
  Chrome died at startup with "Socket path too long". Chrome's temporary
  directory is now `$XDG_RUNTIME_DIR`, or the system temp directory where that
  is unset, and the profile Playwright makes for it stays in `ai-tmp/`.
- A program's own equation with a rest pattern in its head, `(= (rest-of ($h
  (:seg $t))) (wrap $t (:seg $t)))`, fires as the engine fires it, its body
  spliced: `(rest-of (a b c))` was drawn becoming `(wrap (b c) (:seg (b c)))`,
  a term the engine never makes, before jumping to `(wrap (b c) b c)`.
- An equation's body keeps the call's own variable names, `$y` rather than
  the engine's `$_0`.
- An `if` whose branches share a variable with each other selects its branch
  where the walk draws it, where it was answered in one jump.
- The function spellings of `map-atom` and `filter-atom`, and `foldl-atom`'s
  list and function, are evaluated before the form acts, as the engine
  evaluates them; the walk read the first type the engine gives them, which
  is another spelling's, and held a list the engine evaluates.
- A lambda whose body is data, `((|-> ($a $b) (pair $a $b)) 1 2)`, is walked
  and answered as the engine answers it, `(pair 1 2)`. The walk took the name
  `pair` for the closure of the lambda standing where it stood, stopped before
  its first step, and drew the application unreduced as its answer; a value
  now stands for a lambda only as the closure the engine made from it.
- Every line in the graph view ends on the borders of the nodes it joins. A
  line used to run from centre to centre and rely on the nodes painted over
  it, so it showed through every node drawn without a fill, reaching `$x`'s
  middle, and the yellow outline of a value being bound, drawn over the
  nodes, crossed the face of every node in it. A binding's arrow now leaves
  the border of the value it carries, where it used to start at the value's
  centre, and its point touches the border of the place the value lands,
  morphing from the hole to the value's outline as the destination is
  shaped; the block view's arrows end on the blocks drawn round their glyphs.
  An arrow, and every line, passes under the nodes it crosses.
- A value landing in a node is drawn under the yellow lit round that node,
  which fades once it has landed. The yellow was the node's own border, so the
  value arriving over the node covered it; in the block view the lit hole was
  recoloured among the blocks and the value landing in it covered it the same
  way.
- The node editor started from the label a node draws, so editing a
  shortened label or a sign such as × for `*` would have written the label
  into the program. It starts from the atom's own text.
- A value on the answer belt or travelling into a hole was spelled as the
  engine prints it, `*`, while the node it came from drew ×. Both now draw a
  name the way its node does.
- A stacked block whose header and a body row end at one edge could be drawn
  with a notch a corner's radius deep where they join, and a form whose
  children exactly fill the stacking cutoff could be left flat, each at some
  scales and not others: two sums of the same whole number of cells rounded
  apart, 2e-14 at the staged scale, and were compared exactly. Rows are now
  one edge when they differ by less than a billionth of their length, and a
  form's children are counted in whole cells.
- The walk reduces an argument before its form exactly where TSMeTTa does.
  An argument of a call declared `Expression` is evaluated first, so
  `(car-atom (cdr-atom ((a) (b))))` passes through `(car-atom ((b)))`, and the
  collection forms evaluate their list first, so the closure example's
  `foldl-atom` folds `(11 12 13)` after its `map-atom` has made it; both used
  to jump from the call to its answer. An argument declared `(:Atom T)`,
  `(:Expression T)`, `(Annotated Atom ...)` or a type declared `DontEvalType`
  is left to its call as the engine leaves it, where it used to be reduced
  first. A special form keeps the arguments its own translation keeps:
  `superpose` still branches over its list without reducing it whole.
- A `let*` is drawn as the recursive `let` it is. In the graph lane
  `(let* (($x 3) ($y (* $x 4))) (+ $x $y))` turns into the `let` binding `$x`
  around a smaller `let*`: the `let*` node becomes the `let`, drawn whole
  while its name changes, and the inner `let*` grows out of it. The `let*` used
  to slide down into the inner one while a `let` grew out of nothing above it,
  and `$x` hung from the list it was leaving and from the `let` it was going to
  at once. Across every rewrite in the graph lane, a node the run keeps is one
  node whatever its text now says; a node given a new parent keeps one line,
  whose parent end moves from the old parent to the new; the glow of the form
  being rewritten is drawn where its nodes are and fades with them; and a box
  keeps its extent while what leaves it fades, where the `let` handing back its
  body, its pattern and its value were drawn outside the box already refitted
  round the body.
- An expression headed by a variable, such as `($f 3)` or the collapse
  example's `($k (upto ...))`, is drawn as a list whose variable has a node of
  its own, so the graph lane carries a value into it as the block lane does,
  and the drawing keeps its shape when the variable is bound: `($k (upto ...))`
  was a node `$k` over `(upto ...)` that became a list over `1` and
  `(upto ...)`. A value taken from the head of an expression, as
  `(= (swap-head ($f $a)) ($a $f))` takes `double` from
  `(swap-head (double 5))`, leaves from the node that draws that head.
- The trails a player is handed are the graph lane's. The browser bundle's
  `propagationTrails` was a second copy, in `src/payload.ts`, that followed a
  carried value only from the node it was first picked up from, so where a
  rule body keeps its keys as it enters the call, as `upto`'s does in the
  catalog's collapse example, it drew no trail on the binding that leaves the
  node an earlier binding landed on. It is now the graph lane's one copy,
  answering new frames and writing into nothing it is given.
- A collapse draws each answer as its argument gives it, beside the collapse:
  `!(collapse (upto 1 4))` keeps `(collapse (upto 1 4))` in view while
  `(upto 2 4)` and `(upto 3 4)` run beside it, and `1`, `2` and `3` gather one
  by one until the join takes them into `(1 2 3)`. The call stack a trace
  shows used to replace the query, so both lanes drew `collapse` turning into
  `upto` and its `4` fading out and back in, and drew `2`, dropped it and
  drew it again. Every call stack a trace shows, and every branch drawn as
  pruned, now stands beside the call it ran inside, which stays as it was.
- A call with more than ten heads draws them in the block lane in the order
  they were made: a twelve-way `superpose` stacked its answers `a1 a10 a11 a2`
  because a head's mark was ordered as text, and it is now ordered with each
  run of digits read as its number.
- A form the engine reduces itself, with no equation to draw, hands over the
  part it selects in both lanes, where the graph lane faded that part out of
  the form and back in where the form stood: the runtime example's
  `(if-error (Error ...) refused answered)` becomes the `refused` that was its
  second operand. The walk asks TSMeTTa which part a form hands over by
  reducing the form with a fresh symbol standing in one part at a time, so
  `if`, `superpose`, `if-equal`, `if-error`, `return-on-error`, `and-then`,
  `atomically`, `catch`, `car-atom` and the rest are read by one rule instead of
  by name, and an answer the engine computed, as `(* 1 1)` answers `1`, is still
  drawn as new. A rule inside the part a form selects fires after the form
  selects it, an `if` nested in another call included, and a rule in an `if`'s
  condition fires before the `if`. An `if*`, which TSMeTTa does not reduce, is
  no longer drawn choosing a branch. A walk that cannot step all the way to
  its answer carries the answer from where it stood in the last term when the
  engine carried it from there. TSMeTTa has no door that names the part
  (`ts-metta-issues.md` entry 26), and asking costs 2.1% more instructions
  over the examples and test programs. A form that binds variables in the
  part it returns, as `match` does its template, is not drawn handing that
  part over as written.
- The answer frame after inserted trace, pruned-branch or `collapse` frames, or
  after the step budget cuts frames before it, no longer carries the step
  that led into the frame it used to follow: a `collapse` of a `superpose` no
  longer draws the list its join had just gathered as made anew, and a pruned
  branch's answer no longer names a place in the frame before it that is not
  there. A frame renamed as the answer keeps the step that drew it.
- In the block lane, a leaf a form hands over keeps the form's outline while it
  rises into the form's place, as a value replacing its call keeps the call's,
  where the form's outline faded out and a new one faded in:
  `(if False yes no)` becoming `no`.
- A drag from anywhere on the canvas pans it, except from a space's label or
  the root of a graph or of a set-aside graph, which move what they hold. A
  press within reach of a drawing used to start nothing, so a drag from beside
  a node, from a set-aside graph off its root, or from a graph whose edited
  source was still running left the plane where it was, and during playback
  that dead patch moved with the nodes. A press now pans once it has moved 4
  pixels, by the whole way it has come, and pauses, selects and opens nothing;
  released before that it is a click, which selects the program and opens the
  editor on the node under it, pausing that program, as a press used to.
  Escape, leaving the window or switching workspaces during a pan puts the
  plane back.
- A click opens a node's editor only over the node as it is drawn. A node's
  width already carries the drawing's magnification and the hit test applied
  it again, so on a magnified drawing a click beside a node, up to the
  magnification times its half-width from its centre, opened it.
- In the block view a box holds what it draws at every moment of a step, as
  in the graph view: a block moving or resizing no longer runs out of its
  space's box part way through, as the runtime example's call did by several
  hundred pixels while its space shrank ahead of it. A box drawn at rest is
  the same as before.
- A glyph in the block view no longer flies on its own to wherever a glyph
  spelled like it arrives. The view paired glyphs by spelling where nothing
  else paired them, which flew a call's `if`, `0` and `f4` into the equations
  the engine specialised beside it, and a nested call's answer into the next
  call's argument. What a step carries keeps its identity, and anything else
  fades with its block.
- A subterm a step carries into another cell keeps its identity in both lanes,
  where it faded out where it stood and back in where it went: an atom
  `add-atom` stores, its variables renamed and all; a `superpose` alternative
  becoming a branch, of one call or of one among several; a call's value
  handed to the `collapse` alternative holding it; and the alternatives
  `collapse` gathers into its list. A glyph whose spelling changes while its
  block moves, as a renamed variable's does, travels with the block. A new
  atom the engine writes of its own accord, such as a specialised equation,
  arrives as new rather than taking a call's leaves that happen to be spelled
  alike.
- The walk records what each step did only in that step: a path that had
  reached its answer recorded its last rewrite again in every later frame,
  and in `collapse` labelled later steps with a branch selection that had
  happened frames before.
- The workspace draws every step at `step-ms`, 20 ms a drawing, however many
  steps a program takes, and no node is cut in or out between two drawings.
  The 360-frame budget belongs to GIF and video files, which pace the same
  steps within it on their own; applied to the canvas, it drew a program as
  long as factorial at eight or nine drawings a step, about fourteen a second.
  A still export is exactly the picture on screen, and only the settled
  drawings, one a step, are kept, where every drawing was.
- A closure is drawn as the lambda it was made from, with each captured value
  written in place of the variable it captured, and never as the name TSMeTTa
  compiled it to: the fold example binds `$f` to `(|-> ($x) (+ $x 10))`, where
  it drew `lambda_858ab7a91f49b369`. That holds for a lambda bound by `let`,
  passed to `map-atom`, `filter-atom` or `foldl-atom`, returned by a function
  or by another lambda, collected by `collapse`, answered, or stored in a
  space when it captured nothing, on the belt as in the frames and in both
  views. A program's answers, `ProgramRun.answers`, are still the engine's own
  atoms. Three places still show the engine's name, because TSMeTTa
  0.0.1-alpha.2 has no way to read a closure back: the engine's trace of a
  call to a closure that captured a value, a closure that captured a value and
  was stored in a space (such a program is refused rather than drawn, since
  the space cannot be put back), and several such closures answered by one
  call. A fourth waits on whether a drawing shows the equations TSMeTTa's
  specializer stores: a function the program defines, called with a lambda,
  is stored again specialized as `apply-to_Spec_[lambda_…]`, and the space is
  drawn holding it.
- A call in operator position is reduced before the call, as the engine
  reduces it: `((make) 5)` passes through `((|-> ($x) (+ $x 1)) 5)`, where the
  walk jumped straight to `6`.
- A `let*` is expanded into `let` one pair at a time before anything in it is
  reduced, as TSMeTTa rewrites it. The walk reduced a value inside its list of
  pairs in place, so the walk to `(pair 0 1)` of
  `(let* (($u 0) ($v (superpose (2 1)))) (pair $u $v))` went through 2 and
  jumped.
- A step that carries values in sequence is paced by how many hops it takes.
  It lasts one morph per hop and is drawn over that many times the frames, so
  each beat, drawing the arrow, preparing the destination and carrying the
  value, keeps the length a single hop has. Squeezed into one morph, factorial's
  binding step gave each beat 46 ms, shorter than one of its frames, and the
  holes a value fills blinked out instead of fading. `animation frames-per-step`
  counts frames per morph, and runs over `max-frames` share the frames by
  largest remainders, so steps asking for more get more.
- The workspace draws each program through one camera for its whole run, in
  both views, so a form no step touches stays where it is on screen. Every
  step used to re-centre and re-zoom the drawing on the call being reduced,
  which moved everything in the card: collapse panned 350 units and zoomed
  from 1.5 to 2 between steps 29 and 35 with its space standing still. GIFs
  and exports still frame each step on what it holds.
- A space's box in the graph view is drawn round what it holds and no more.
  It covered the room the layout first gave its forms as well as where they
  ended up, so pattern-equation's space was 593 units wide round 163 units of
  forms and fold's reached 48 times its forms' area.
- A space's box changes smoothly. It jumped when a fading node dropped below
  2% opacity, 183 units in one drawing of pattern-equation and the view with
  it, and when an atom moved from one space to another, 306 units at once in
  two-spaces.
- A drawing whose stage had to grow to keep its nodes readable no longer runs
  down into its answer belt: the room above the belt was measured at the
  stage's size before it grew.
- A hole a value was carried into stays hidden while the next step replaces
  it. It came back at full strength for a drawing after the value had landed
  on it, then faded out under the value: runtime's `$result`.
- A line joining two nodes that both stay is never dropped while a value is
  prepared over one of them; the line from a call to the argument being filled
  blinked out for part of the step.
- A binder whose value has several answers is walked to each answer through
  that answer's own value: `(chain (superpose (3 4)) $y (got $y))` reaches
  `(got 4)` through 4, where it went through 3 and jumped.
- Clicking outside a node's inline editor commits the edit, and Escape cancels
  it. A press on the canvas used to leave the editor open, and dragging could
  select page text.
- A program keeps its place in time while the tab is hidden and, when the tab
  returns, shows the frame its elapsed time has reached. Each tick counted at
  most a quarter of a second, so a program fell behind by however long the tab
  was away. A program scrolled out of view keeps time without being drawn.
- The workspace picker's chevron is centred.
- Packing weighs the drawing's size over centring the active form by a weight
  taken from the packing's own bounds, so a smaller drawing always wins over a
  better-centred one; the fixed weight of 4096 held that only while the
  centring penalty stayed below it.
- A program that binds more spaces than fit still has its own space drawn, which
  is where a program that says nothing about spaces puts everything, and spaces
  equally full are chosen in reading order. The answers a call collected are
  spelled on the status line in at most 60 UTF-16 units, the measure every
  other text is sized in, so astral answers no longer run a third longer.
- A program's own `!(add-atom &mettagrapher (= (setting …) …))` lines take
  effect, in the workspace too. An evaluation bound applies to the calls after
  the line that sets it; the view, width, scale and pacing apply to the whole
  drawing, including lines after the last call. An unmarked write in a program
  that marks its calls stays inert, as MeTTa runs it. Configuration writes and
  `(style …)` blocks no longer count as heads in a corpus index or shift the
  numbering of the calls after them.
- A `(setting substitution …)` value outside its range is refused by name
  instead of drawn: sizes and shares must be above 0, distances and ratios at
  least 0, opacities and fractions within 0 through 1, starts below 1, each
  minimum within its maximum, a fan-out must open before it closes, and a path
  needs at least two samples.
- A call cut short by its step bound says so as a program sets the bound,
  `cut at max-steps 3`, not in the removed Python's `max_steps=3`.
- The notices the site ships cover what its bundles carry: gifenc in
  `workspace.js`, TSMeTTa in `workspace-worker.js`, and SWI-Prolog's licence
  for the WebAssembly engine under `_runtime/wasm/`.
- The examples dialog and its button say MeTTa examples, which is what they
  hold; a finished answer frame is labelled `completed answer frontier`; a
  malformed trace is reported as a TSMeTTa trace event; and a matcher that
  cannot be registered is named as `unify-mod` from TSMeTTa's
  `minimal_metta_lib`. They named PeTTa, the engine the grapher ran before
  TSMeTTa.
- The overlap solver moves a form out of the way along one axis, not two. Once
  the horizontal pass had put two forms the gap apart, rounding left them a
  hair inside it and the vertical pass pushed one a whole height down as well,
  so a stored atom beside a call dropped far below it and its space grew to
  hold it; the recorded layouts' spaces are up to 136 units shorter.
- The graph lane no longer draws one form or box over another. Holding a form
  still across a rewrite could put it where the layout had placed something
  else: factorial's and collapse's callers landed on their rule boxes, and
  two-spaces' stored atoms on each other and on the call. A node now holds
  still only against the cell it was in, so a rule body promoted into its
  caller no longer drags the caller onto the rule box, and whatever still
  lands on another form gives way the least distance that clears it, inside
  its own space.
- A rule opening beside its call keeps its box, padding and label included,
  clear of the forms around it, and the call and its neighbours no longer
  shift to make room. The layout measured a rule by its contents alone, so its
  label could sit over the form above, and the step that keeps frames apart
  then moved the call or a stored equation out of the way. In
  an-equation-firing the stored equation no longer moves at all, and in
  a-value-carried-through-two-rewrites the forms that stay put between steps
  move 16 units in all where they moved 548.
- A graph grabbed partway through a step moves exactly with the pointer. A
  graph the reader has placed is drawn with the camera it had before it was
  placed; it used to swap to an unfitted camera as the drag began and slide a
  little under the pointer.
- An inference bound on the analysis (the `evaluation max-inferences` setting)
  costs the drawing detail and never the call. Reached while the matcher asked
  which equations apply, or while reading the stored equations for a
  `collapse`, it refused the whole call although its answer was already
  computed; `!(fact 3)` refused under a bound of 1,600 or less.
- A program that imports a library draws what the library answers:
  `!(import! &self (library lib_statistics))` then `!(stats-mean (1 2))` draws
  `3r2` where it was refused. The analysis asks the program's own space rather
  than a copy of it. In the browser workspace the rational still stops at the
  worker's wire: TSMeTTa carries an exact rational only on a host's own engine
  transport, which also mints live host references, so no documented door
  carries one between the page and its worker.
- A program's `register-token!` no longer changes how the workspace reads the
  next program: after one program registered `[0-9]+`, another's `!(+ 1 2)`
  drew an error where it drew `3`.
- A state cell a program makes is drawn with the name the program's own run
  gives it, such as `&state-#0`, where the drawing counted cells its own
  analysis had made.

### Removed

- The setting `(setting animation camera-release)`, which paced the export
  camera's zoom from call to call; one camera frames every drawing now. A
  program stating it is refused as it is for any unknown setting. The browser
  bundle's `fittedCameras`, `FOCUS_BELOW`, `segments`, `CAMERA_RELEASE`,
  `MAX_TOTAL_PIXELS` and `withinPixelBudget` go with it, and `exportSize`,
  `sideBySideLayout` and `scaledSize` no longer take a frame count.

- The setting `(setting substitution source-anchor-ratio)`: an arrow now
  always starts on the border of the value it carries. A program stating it is
  refused as it is for any unknown setting. `substitution overlap-padding` now
  says how much of an arrow has to lie outside the two outlines it joins for it
  to be drawn at all.
- The settings `(setting output pack-effort)` and `(setting animation drift)`,
  which nothing reads now that every form is placed once and never settles; a
  program stating either is refused as it is for any unknown setting. With
  them go the packer's exports `arrange`, `Arrangement`, `Form`,
  `ArrangementStep`, `ArrangeOptions` and `PACK_EFFORT`.
- The Python package `mettagrapher/`, its pytest suite, `pyproject.toml`, the
  Python API guide `docs/python-api.md`, and everything that held the
  TypeScript to the Python: `tools/differential.sh`, `tools/reference/`,
  `tools/pin-reference.mjs` with the `referenceKernel` pin, and `probe/`.
  MeTTaGrapher is TypeScript on TSMeTTa alone, and MeTTa programs that call
  Python, such as `py-call`, are not supported.
- `ProgramOptions.configuration`, the `configuration` parameter of
  `queryIndexes` and `headIndex`, the space parameter of `isConfiguration`, and
  `DEFAULT_SETTINGS_SPACE`. `&mettagrapher` (`DIRECTIVE_SPACE`) is the one
  configuration space; `settingsFromSpace` still reads settings from any space
  it is given.
- `relativeTo`, which has set no import base since the port to TSMeTTa; the
  `Host` seam's `install` and the `Installed` type; `readerClasses()`.
- `FONT`, the one family list the block lane set its text in, the
  `fontFamily` and `fontWeight` of `SubstitutionDrawingOptions`, which
  `substitutionLayers` and `substitutionOverlaySvg` take, and the
  `fontFamily` argument of `primitiveSvg`: a text's face is its role's. A
  block primitive's `weight` flag is gone with them; a text primitive carries
  its `role`, and a variable's text is a hole's.

### Changed

- Hovering a state's name no longer says `holds ...`: the state's box draws
  what it holds.
- In the block view a carried value resizes during flight to fit its hole
  exactly. It lands at the slot's size, the enclosing expression makes room,
  then the value returns to its natural size. Bindings, matched copies, state
  reads and direct handovers use the same geometry, including sibling runs and
  manually placed cells. This replaces the widening wipe and fourth handover
  beat after landing; the key describes the new motion. The graph lane keeps
  its existing motion.
  Carried letters shrink uniformly, stay small through reflow, then regain
  their size. This replaces stretching them to fill the slot, which squeezed
  long values into bars; the pill still lands at the slot's exact size.
  Dependent routes fully open their holes before arrival and retire them
  beneath the opaque fitted copy during reflow. Forks retain every born copy,
  and nested rewrites preserve unchanged enclosing block identities.
  See [the motion and its checks](docs/journal/2026-09-29-values-fit-their-slots.md).
- The settings `substitution trail-opacity` and `substitution
  trail-ghost-opacity` are gone with the propagation trail they drew, and a
  program stating either is refused as naming no setting.
- Any completed press on the canvas, a click included, stops the plane
  arranging and framing itself, as a pan or a zoom already did; a cancelled
  press leaves it as it was. Switching a program between Graph and Blocks makes
  room for its new size while the plane still arranges itself.
- `(setting evaluation max-steps)` defaults to 1000 explanatory frames, where
  it was 300: with the native forms drawn as their rules firing, a finite call
  into a library, `(stats-mean (1 2))` over `lib_statistics`, is drawn in 389.
  The bound stops a drawing that would not end; the engine's inference bound
  stops a run that would not.
- A cell is what a glyph of the bundled faces advances at the size the text is
  drawn: `CHAR_W` is 7.44 at a node's 12 units, where it was 7, and the block
  lane's `unitWidth` 10.54 at its 17, where it was 10, so a label never runs
  to its box's edge. A node's text takes 6.3 percent more room, and a block,
  counted wholly in cells, is 5.4 percent wider.
- `SvgRasterizer` takes every frame of an animation at once and yields each
  raster as it is drawn. The workspace draws up to 64 frames from one image,
  which carries the faces once, so a 360-frame GIF does not load the faces
  360 times: a frame of the factorial's GIF takes 15 ms to draw where it would
  take 207 carrying them alone. Every frame of an animation names its ids
  apart from the others', so frames can share a document. A video asks for
  each frame at the moment its pace says, so a frame that took longer to draw
  no longer makes the video longer.
- The side-by-side view nests each lane as an SVG viewport of its cell, where
  it embedded each as an image, so the one set of faces the document carries
  serves both lanes.
- `mettagrapher svg` and `mettagrapher page` write a document that carries the
  faces its text names, so it draws in them wherever it is opened, and
  `docs/media/legend.svg` carries its text as outlines in those faces, since
  GitHub shows an SVG as an image, which loads no font.
- The graph lane places every form once, beside what it came out of, and
  leaves it there for as long as it is drawn: a branch where the subterm it
  was carried out of stood, a rule box beside the call it fires for, an answer
  where its call stood. A form a step does not rewrite no longer moves; every
  form used to be re-seated round the call being reduced whenever the turn
  passed and drift toward the middle when a neighbour came or went. The whole
  run is drawn at one zoom, every box at the padding it is drawn with. In the
  Generate, prune and collect example the forms now cover 19.4% of the
  workspace view where they covered 7.8%, its nodes stand 2.7% of the view
  high rather than 1.6%, its rule boxes open 2.2% of the view's width from
  their calls rather than 24.1%, and its answers are gathered from 21.1% of
  the width apart rather than 31.5%.
- An exported animation frames each call on everything that call draws and
  holds that frame while the call reduces, zooming only as the turn passes to
  the next call, where it used to fit and re-centre every turn on its own:
  Generate, prune and collect's export camera pans 4.0% of the view over the
  whole run rather than 122.9%, and zooms 7.6% rather than 101.8%.
- In the graph view an operator, a control form, a binder and the parallel
  pair each have an outline of their own, and a long name no longer stretches
  one. An operator the engine computes is chamfered, a control form such as
  `if` or `superpose` is pointed, a binder such as `let` is notched,
  `hyperpose` and `collapse` lean, and a list is square. Every
  outline is built from two ends sized by the node's height, so
  `get-metatype` or `remove-atom` lengthens only the flat middle, where a
  diamond flattened into a sliver its own label spilled out of. A variable's
  oval keeps round ends the same way, where a long name reached past an
  ellipse. The static `graphSvg` drawing draws the same outlines as the
  animation, where it kept its own copy of them.
- Everything MeTTaGrapher ships, and everything a program or a saved source can
  meet, carries its name rather than the working name `pettagrapher`: the
  browser bundle is `mettagrapher.js`, `mettagrapher.min.js` and
  `mettagrapher.meta.json`, defining the global `mettagrapher`; the page check
  writes `mettagrapher.html` and finds Chrome through `METTAGRAPHER_CHROME`; the
  analysis runs in `&mettagrapher-analysis` as `mettagrapher-fired`,
  `mettagrapher-step` and `mettagrapher_reader_tokens`; the walk's stand-ins
  and variables are `mettagrapher-mark-<n>`, `mettagrapher-argument-<n>`,
  `mettagrapher-body`, `mettagrapher-operation` and `mettagrapher-class`; and a
  form set aside on the canvas is saved as a `; @mettagrapher-aside` comment.
  A source saved before this change keeps its set-aside forms as
  `; @pettagrapher-aside` comments, which now read as ordinary comments;
  renaming the marker to `@mettagrapher-aside` brings them back. Entries below
  name what shipped when they were written.
- A binding is drawn as the language performs it, in both lanes: the value goes
  from the call into the one hole where it binds, the equation's head or the
  binder's pattern, and from there into every other occurrence of its variable
  at once. Each occurrence was filled from the one before it, which drew
  factorial's value travelling out of `(> $a 0)` into the multiplication and on
  into `(- $a 1)`. A step that binds takes two hop-lengths, where factorial's
  took four; `arrival-stagger` now spaces only values that wait on nothing, and
  `fan-spacing` bends apart the arrows leaving a binding together.
- A label is measured in the cells a monospace face draws it in, by
  `string-width`: a wide East Asian character or an emoji takes two cells, a
  combining mark none, and an astral letter such as `𝔘` one. MeTTaGrapher
  counted UTF-16 units, as MeTTaLingo's grapher does, so `漢字` was given the
  room of two narrow characters and overflowed its box while `𝔘` was given
  two. A label is shortened between grapheme clusters, so no character, a
  family emoji or an accented letter included, is cut in two.
- The engine's own variable names are taken off, and a term moved between
  spaces is respelled, by TSMeTTa's `renameVariables`, `readable` and
  `mapTerm` in place of the grapher's copies of them. Every drawing is the
  same as before; renaming a term 200,000 deep takes about half the time.
- A lambda applied to its arguments binds its parameters inside the call, the
  way `let` binds its pattern, and its body then replaces the call:
  `(apply-it (|-> ($y) (* $y 2)) 5)` passes through `((|-> ($y) (* $y 2)) 5)`,
  `((|-> (5) (* 5 2)) 5)` and `(* 5 2)` to `10`. A walk also stops on a term
  that is its answer up to how a closure is spelled, rather than reducing the
  answer's tuple further.
- `let`, `let*`, `chain` and `case` bind inside their own call instead of
  opening a rule box beside it. Each binding outlines its value where it
  stands, then forms the outline of the place it goes, then carries it there,
  and a compound value travels drawn as it was drawn at its source.
- A rewrite carries every subtree it leaves unchanged as one block with its
  parent, in both lanes: a rule body promoted into its caller, the parts of a
  `let*` unfolding into `let`, and the box of the slot a value fills keep their
  drawing and move, where they faded out and back in.
- MeTTaGrapher runs on TSMeTTa 0.0.1-alpha.2 from npm. A rule declines with
  `(Refuse Reason)`, and the grapher no longer mounts a host directory itself,
  since the engine already sees every host path under Node.
- The recorded test fixtures are written from the TypeScript by
  `npm run record` where they came from the Python; `npm run serve` serves a
  directory with Node's `node:http`, and `npm run docs:check` checks the README
  animations in Node. Nothing in the repository runs Python.
- The default settle curve's samples are exactly `dampedSpring` as V8
  computes it; its fifth sample held CPython's `math.exp`, one unit in the
  last place away.
- Both lanes write a coordinate by one rule, its exact value rounded half to
  even: two decimals in the blocks lane, six in the graph lane. The graph lane
  rounded the shortest decimal that reads back as the value instead, so the
  lanes disagreed on values such as 9.865, and writing a coordinate is now
  about three times faster.
- Reducing a program is about three times faster: the eight examples reduce in
  1.0 s where they took 3.3 s, because an analysis step that asks one question
  runs in TSMeTTa's speculative scope instead of between a photograph of every
  space and a restore.
- The browser workspace colours a literal by the engine's own reader classes,
  which its worker registers from `analysis.pl`'s text, where it used a copy of
  them. A class a program registers with `register-token!` shadows the shipped
  ones where the reader's does, so a token it claims is no longer coloured as a
  number or string. A source field is recoloured once the engine's classes
  arrive, rather than when its program first runs.
- A timing law or a number setting is read as MeTTa reads a number: a rational
  such as `(math-rational 3 2)` is accepted at its value, and a symbol spelled
  like a number, such as `.5` or `0x0`, is refused.
- `readerTokens(engine)` answers `ReaderClass` rows `[pattern, constructor,
  origin]` in the reader's lookup order, and `learnTokens` takes them; both
  types are exported.
- The workspace dropdown opens Examples by default and includes an Empty workspace.
  Create more workspaces with +. Switching preserves source, layout, camera and
  selection for the current tab, pauses playback and cancels unfinished gestures.
- Browser evaluation and graph layout run in background workers. The first program
  records alone; then up to four programs record at once, half the device's logical
  processors, or one or two on a device reporting 4 GiB of memory or less. A worker
  left idle after a burst stops, so at rest the page keeps one. The eight opening
  programs are ready about 3.6 s sooner and the first as soon as before; see
  [the pool](docs/journal/2026-09-30-a-pool-of-workers.md).
  Only viewed or selected opening programs are reduced; edits and drops reject
  stale results after a source or workspace change. Sidebar selection rebuilds
  two rows, and packing reuses observed canvas dimensions.
- The top bar's question mark opens a ten-step walkthrough with live highlights,
  keyboard dismissal and focus restoration. Canvas dragging no longer selects text.
- Graph rewrites preserve the instantiated rule body. Removed parents finish
  collapsing before surviving children move and reconnect. Rule and space boxes
  expand around their visible contents during motion. Automatic overview cameras
  include in-flight expansion while manually positioned views keep their camera.

- Graphs move by their topmost parent; separate graph grips are removed. Space
  labels still move their whole contents. Share uses an SVG icon.
- Eight executable files in examples/ supply the workspace, chooser and README.
  Their distinct mechanisms replace the larger visible gallery; its 54 cases
  remain semantic regression tests. Every selection and edit runs through TSMeTTa. Native-thread
  `hyperpose` is excluded; no recordings stand in for unsupported execution.
- The workspace has labelled keyboard controls, visible focus, larger targets,
  a stacked layout on narrow screens, and an empty-state example chooser.
  Initial framing keeps the selected program readable; manual camera changes
  persist through resize.
- The README shows GIFs generated from the canonical example files. Block exports
  use their own dimensions, and Node GIFs preserve the requested background
  across transparent margins.
- Python imports, the Node package, and the CLI are named `mettagrapher`.
  The Python API guide retains the native library documentation. A static site
  build and GitHub Pages workflow are ready for public conversion; private
  repositories skip deployment. See `docs/deployment.md` for migration and setup.

- Recursive bindings arrive at the rule head before propagating to its copies
  in graph and block views. Nested rule bodies keep their shape and identity
  while the equation wrapper fades and the enclosing expression expands.
- Graph roots and space labels are the only movement controls. Grabbing during a
  transition freezes its visible frame; cancellation restores its placement.
  Source edits invalidate held graphs, and failed transfers restore both sides.
  Cross-program calls run after the destination's setup. The header's GitHub
  mark links to the private MesTTo/mettagrapher repository.

- Workspace geometry is prepared on demand and identical outlines are sampled
  once per run. Space dragging reuses outlines and immutable ownership; block
  placement transforms only requested frames. The benchmark records drawing
  hashes alongside latency and retained heap.

- Selected sidebar titles wrap and grow to show their full text; collapsed
  titles remain one line. The top bar displays MeTTaGrapher, and each selected
  program has a Share button for source, pictures, GIFs and video.
- Graphs dropped into another space settle smoothly from their released
  positions into the destination layout, including transfers between programs.
- Evaluation notes from successfully drawn programs appear beside their source.
  The deliberately refusing opening example no longer raises a startup error toast.

- Space boxes have drag handles in graph and block views. A handle moves its
  space and nested contents without moving neighbouring spaces or the camera.
- Released atoms retain their positions. Play eases them back to the computed
  layout before advancing the animation, and Pause holds that motion midway.
  Space positions remain fixed during playback.
- Moving a graph into a space rewrites the source and reruns the affected
  programs. Calls execute in the destination context; stored atoms move there.
  Dropping onto the open canvas sets the graph aside and disables it. Save
  source and import preserve inactive fragments as MeTTa comments.
- Workspace reductions restore named-space effects between programs and edits.

- The TypeScript application now uses the published `tsmetta@0.0.1-alpha.1`
  package in Node and the browser. `npm ci` installs its bundled runtime;
  `pin-reference` provisions the old Python oracle and example corpus separately.
  Default boot no longer follows `METTA_PATH` or an unrelated local checkout.
- Trace consumers preserve TSMeTTa's explicit failure events. A truncated call
  is no longer treated as proof of failure. The analysis matcher imports the
  engine's named package, which owns its backing file and type declaration.
- The workspace includes three examples from TSMeTTa's streaming, README, and
  proof gallery programs, and releases each run's temporary program space.
  The engine package catalog stays outside program drawings. Assertion refusals
  retain the new engine's missing and excess values.

Earlier node-drag interaction, superseded by the handles above:

- Dragging a node was a force graph's drag. d3-force's mechanics were ported into
  `src/workspace/mesh.ts` -- its integrator, its link force, its crowding force
  and its alpha -- with the LAYOUT as the equilibrium instead of something to
  search for: a link rests at the length the run drew it, the crowding rests at
  the room the run left, and every node is held to where the drawing puts it.
  So a link keeps its LENGTH and lets what hangs off it turn, where the sheet of
  offset springs this replaces could stretch the picture along the hand's
  direction and nothing else: over the same drag, one hop used to take 0.5940
  of the hand's x and 0.5941 of its y, and now takes 0.4595 and 0.4070. Letting
  go while the hand is moving carries the neighbours on 2.3 to 2.7 pixels;
  letting go of a node that had been held still carries them 0.04. The picture
  eases back to the run's own drawing and arrives EXACTLY -- every node at its
  layout position, no nudges left -- where before it stayed wherever it was let
  go of, 290 pixels out, keeping a nudge on every node for good. Pressing a
  node while the picture is still easing back arms the same mesh and reheats it
  rather than starting over. A press anywhere else over a form still CARRIES
  that form, keeping its shape and staying where it is put; it holds a stiffer
  constant of its own, because a carry is a placement and the lag that makes a
  pull feel like a pull is a defect in one.

Earlier engine transition, superseded by the TSMeTTa change above:

- The engine was metta-node 0.8.0, a RELEASE rather than whichever commit a
  checkout beside this one happened to be on. `npm run pin-engine` puts that
  release on disk -- a worktree of a checkout that already has the tag, or a
  shallow clone of the public repository -- builds it and packs it, and the
  dependency is that tarball, so the lockfile carries an integrity hash. The
  release is named once, in `package.json`'s `mettaKernel`, and the Python
  suite, the differential gate and the corpus test all read it from there: two
  kernel trees in one process is SWI-Prolog refusing to load `json_codec`
  twice, which is what naming it in two places produced.

- `npm install && npm test` needs no environment. A packed metta-node carries
  the engine it mounts in `_runtime/`, so the boot finds it inside the installed
  package rather than searching for a checkout, and 594 tests run where every
  engine-touching one used to fail without `METTA_PATH`. The corpus test asks
  for a checkout of its own, because example programs are not part of any
  package.

- The workspace runs metta-node's own browser build. Five shims standing in for
  `node:fs`, `node:module`, `node:path`, `node:url` and `node:util`, and the
  3.4 MB JavaScript snapshot of the kernel tree they walked, are deleted: the
  release fetches its runtime from `_runtime/` beside the page, which is what
  the bundler copies there. Twelve programs on the plane, from navigation to
  the last drawing: 14.56 seconds on the snapshot, 7.20 on the release.

- The drawing bundle asks for `metta-node/atom`, the package's own engine-free
  entry, instead of reaching past its `exports` for `dist/atom.js`. Five files
  and 24 KB of metta-node against three files and 35 KB; 156 KiB minified
  either way.

- The gate opens the workspace in a browser: `tools/workspace-page.mjs --check`
  serves the page and its runtime, drives headless Chrome over it, and refuses
  unless the engine booted exactly once and every program on the plane was
  drawn. It fails a page that boots per program (`the engine booted 12 times
  for 12 programs`) and a page with nothing to boot from (`1 of 12 programs
  were drawn`), and passes the real one in six seconds.

### Fixed

- The first program on the plane appeared only when the last had been
  reduced. Twelve programs arriving in one tick reduced back to back as
  microtasks once the engine was up, 3.3 seconds of main thread in which
  nothing painted. They are reduced one per task now, with a paint and the
  reader's input between, and the ones in view first: the first drawing is up
  at 1.5 seconds where it was at 5.0, and the twelfth at 5.3.

- The plane opened with every drawing at the place the first one was put. The
  animation loop stopped on its very first turn: `wake` reads the clock and
  asks for a frame, a frame's timestamp is when that frame BEGAN and can
  precede that reading, and a spring handed no time at all answered "not
  moving" -- it reported whether it had integrated rather than whether the card
  was still travelling -- so the loop set itself idle with twelve cards three
  thousand units from where they belonged and never asked for another frame.
  A spring now answers from its state, and the loop clamps a stale timestamp
  forward instead of running its clock backwards.

- `npm run workspace` refused to bundle in a checkout whose `node_modules` is a
  symbolic link to another one, which a git worktree's is: the guard that keeps
  strays out of the workspace bundle named its allowed places through the link
  and esbuild reports every input at its real path, so `gifenc` -- a legitimate
  input -- was read as a stray. The guard resolves both sides now, and the test
  that holds the drawing bundle to metta-node's atom entry matches a path
  wherever it reaches `node_modules` rather than only at the front of it.

- Dragging the grid dragged a graph. A press was routed to the drawing with
  the nearest node at ANY distance, within two hundred pixels of its box, so a
  press on the grid beside a card picked the card up instead of panning. A
  press now goes to the drawing whose nearest node is within the same reach
  that says a press inside one drawing is over a form at all, and to the plane
  when none is.

- The workspace booted an engine for every program on the plane. Twelve cards
  ask for it in the same tick, and a `null` check does not survive the `await`
  between them, so twelve wasm instances were made and eleven left
  unreferenced. The promise is cached now, not the engine, and a failed boot is
  forgotten so a retry can mean something.

### Added

- `App.costs` charges two more phases: `booted`, the wait for the engine, which
  the first program on the plane pays for and the rest find ready; and
  `reduced`, each program reduced and made into a run. A cold load can now be
  split into boot, reduction and drawing from the page itself.

- Brackets are coloured by how deeply they nest, cycling five colours, with a
  closing bracket the colour of the one it closes. Matching a `)` to its `(` by
  counting is the one thing reading nested source is bad at.

- A program's source is coloured as it is typed, with the palette its drawing
  uses: a name is the same colour in the text as in the picture of it, because
  both ask the engine what it is -- including a name the program writes
  equations for, which is a function in the text exactly as it is purple in the
  picture. The tokeniser is MeTTaLSP's, whose categories mirror that project's
  TextMate grammar; the colours are not. The field is a
  transparent `<textarea>` over a coloured `<pre>`, which is how a code field is
  coloured without bringing a whole editor.

- The workspace opens with a shelf of twelve programs rather than one, each
  showing a different thing the drawing does -- a rule firing, a recursion, a
  run cut short, a fan and its collapse, a space written and then read, a call
  that refuses while its neighbours carry on. Every one is a program the test
  corpus already reduces.

- `App.step(ms)` and `App.costs`, so the plane's frame time can be measured
  rather than guessed at. The animation loop is driven by
  `requestAnimationFrame`, which is the right clock for a reader and the wrong
  one for a measurement: a headless page with no compositor hands it out once a
  second whatever the page is doing. Driven directly, twelve programs playing at
  once cost 3.87 ms a turn, of which 0.197 ms is building each drawing and
  0.378 ms is writing it to the page.

- A TypeScript port of the package, running on `metta-node` over swipl-wasm
  instead of on pymetta. Sixteen modules so far, each proven against the Python
  it came from: the engine adapter, the graph model, the tidy layout, the
  palette, the node outlines, the frame alignment, the variable canonicaliser,
  the timing laws, the activation policy, the GIF pacing, the reader, the SVG
  drawing, the overlap solver, the substitution motion, the frames between two
  settled ones, and the analysis channel that asks the engine what one rewrite
  did. All 241 example programs import to a byte-identical graph and draw a
  byte-identical SVG from either side, and the corpus index agrees on 242
  programs and 1,797 heads.

- The editor's request checks, ported: what may be asked for, and what is
  refused. Proven against the Python over 75 requests across eight kinds, each
  compared by what it answered or by the message it was refused with, with no
  differences.

- The payload layer, ported: what each match on a frame bound and the two cells
  it moves between, the link from a value the last rewrite carried on to the
  binding that takes it, how many ways one call ran, each frame drawn as the
  whole program with one call at its current step, the envelope a player reads,
  and the shortening that takes source text off the wire. Proven against the
  Python over 6 runs with no differences.

- The graph lane's stage pass, ported: the frames grouped by which call they are
  about, each form measured at the biggest it gets during that call, the whole
  run arranged once, every form moved to where the arrangement put it, each box
  drawn round what it holds, and everything that is not the call being reduced
  sunk toward the canvas. At packing effort ZERO, where neither packer searches,
  it is identical to the Python over 7 runs and 65 frames: every node position,
  every colour, every border opacity and every hugged box. At the default effort
  the two packers search differently -- there is no CP-SAT for JavaScript -- and
  which box each form is in and which boxes are drawn still agree exactly, with
  the stage the port needs held to a bound against the one the Python needed.

- The graph lane's frame builder, ported: one reduction frontier flattened to
  keyed graph slots, a width reserved for every frame of a run that shares a
  shape, what each state cell holds on the node that names it, the belt grown
  with the stage, the identities two frames are reconciled under and the values a
  rewrite carried across them, each form held still where the rewrite did not
  move it, where each arriving answer came from, the camera fitted to each turn,
  and every bound value routed from where it sat into the holes it fills. At
  packing effort ZERO, where neither packer searches, it is identical to the
  Python over 10 runs, 103 frames and 1,747 nodes: every coordinate, colour,
  camera, belt item and routed value. At the effort the pipeline asks for, where
  the two packers search differently, the keys, the parents, the edges, the
  emergences, the boxes, the belt and each routed value's two ends are identical.
  Two frame sets written by hand cover the camera framing the action when the
  whole drawing cannot be read, and a form wider than the box holding it.

- An edge's two ends are read off the edge rather than out of its composed key.
  The Python split `edge["key"]` at its first `>`, and a stored form's slot is
  named for the form, so `(= (fact $a) (if (> $a 0) ...))` put a `>` inside every
  key of that form and the edge was dropped: 4,097 edges over eight of thirty
  sampled corpus programs, and every node of those forms read as a root. No value
  of the drawing changes either way, because a stored form is identical in every
  frame that draws it.

- The block lane's animation, ported: a run's blocks laid out once, a camera
  fitted to what each turn holds, the answer belt travelling into place under the
  settle law, the values read out of one block and materialized into another, and
  the SVG of every frame between two settled ones. Proven against the Python over
  13 runs and 2,026 frames, each frame compared as the whole string it draws
  rather than as geometry, with no differences: one call, several calls beside a
  stored fact, an equation firing, a recursive call, a hyperpose that fans and
  collects, a fan whose three branches each answer on their own belt lane, two
  spaces, a belt filled with nine answers, a belt that overruns its window and
  says `+8 earlier`, answers so long the stage grows to 2136 units to hold them,
  a program magnified onto an 1128-unit stage, a conditional, and a program whose
  belt is never drawn at all.

- The block lane draws one frame at a time. `blockPlan` does a run's per-frame
  work once -- the layout, the camera each turn asks for, the answer belt, the
  values travelling between blocks and the size the image comes out at -- and
  `blockDrawing` answers one drawing of it by index, in any order and as often
  as asked. `blockAnimation` is the two together and answers exactly what it
  answered before, to the character, over all 2,167 frames of the record's
  fourteen runs. `!(fact 3)` is 342 drawings and 6.3 million characters of SVG,
  of which a workspace shows one: its plan takes 23 ms and retains 2.5 MB
  against the whole animation's 12.5 MB, one drawing takes 0.4 ms whichever
  direction it is asked for, and the plan does not grow when a run is sampled
  more finely -- at 24 frames a step the animation is 27.2 MB and the plan is
  still 2.6 MB.

- A node is picked up rather than only pointed at. Pressing one and moving takes
  it, and every node joined to it takes up a share of that travel with a lag of
  its own, so the graph comes after the hand like something on a string. A press
  that goes nowhere still opens the editor: only moving tells the two apart.
  Where a reader puts a node is kept against the node's key and applied to every
  frame that draws it, so the animation carries the change rather than putting it
  back on the next step.

- A program can be removed, and the three exports moved behind a menu on its
  card the way an algebra view puts them. The plane closes over the gap.

- Block mode in the workspace. A program is drawn as a graph or as nested
  blocks and switched between them without re-running it: the block lane's plan
  is made the first time that lane is asked for, 23 ms for a thirty-turn run,
  and one drawing off it costs 0.4 ms. Both lanes draw on the plane with no
  plate, so the grid shows through and a program's own region boxes are its only
  outline; an export asks for the plate, because a file has nothing behind it.

- The program walk, ported: a whole program reduced one `!` call after another
  in source order, each call seeing what the calls before it left behind, every
  frame drawn as the WHOLE program so the calls that have not run yet stay on
  screen, each call's answers landing on the belt as it comes off the line, and
  the atomspaces the program can reach drawn behind it. A call that refuses
  costs that call and not the program, and its reason travels with the run.
  Proven against the Python over 15 programs -- 13 that walk and 2 that are
  refused, 137 frames and 19 answers between them -- with no differences.

- The ENGINE runs in a browser. `npm run workspace` writes a bundle that boots
  metta-node over swipl-wasm's web build and evaluates client-side: `!(+ 1 2)`
  answers `3`, the analysis channel registers `unify-mod` and reads the engine's
  267 heads, and a later evaluation takes 4 ms. metta-node names the Node build
  of swipl-wasm in one `require` and finds its engine tree with four `node:fs`
  calls; `tools/bundle-engine.mjs` writes that tree as a 3.29 MB snapshot and
  `tools/browser/` answers all five, so the boot runs unchanged. This was
  recorded as an upstream blocker and it was not one.

- The workspace's plane and list are laid out the way a graphing calculator's
  are. Zoom in, zoom out, organise and frame-everything are four square buttons
  in two joined columns at the top right of the plane, and the list is a column
  of ROWS rather than a stack of cards: a numbered gutter that is also the
  show/hide, the program's name, and one line of its source, with its editor,
  transport, grains and lanes appearing only on the row being read. The list
  can be put away for the whole width of the plane and brought back.

- Every mark in the chrome is drawn geometry rather than a character.
  `src/workspace/icons.ts` carries Lucide's paths for the twenty marks the
  application uses and builds them through `createElementNS`, so no part of the
  interface depends on which font a reader's system reaches for. A test walks
  every name, and a second refuses any pictographic or geometric-shape
  character anywhere in the workspace's sources or its page.

- The chrome takes its palette from the drawings. Every node and region is
  already drawn in GitHub's dark set, so the panel's surfaces, rules, text and
  its one accent come from the same set rather than a second palette beside it.

- A workspace: many programs on one gridded plane, each drawn where it was put,
  each with its own transport. The sidebar lists them with a source editor, play
  and step, a speed from 10% to 400%, a show/hide and a focus; the plane pans and
  zooms, a program is dragged by its drawing rather than by a window around it,
  and a run is computed the first time it is wanted rather than when it is added.
  Stepping has two grains: by STEP, which is a settled state the reduction passed
  through and the only thing that can be pointed at, and by FRAME, which includes
  every drawing in flight between two of them.

- The drawing runs in a browser. `npm run bundle` writes
  `build/browser/pettagrapher.js` and `pettagrapher.min.js`: 33 of the port's
  modules, from the palette to the block animation, as one file that defines the
  global `pettagrapher` and holds no `require`, no `node:` import and nothing of
  `metta-node` but its atom algebra. The bundler refuses to WRITE a bundle that
  reaches the reducer, the corpus reader, the rasterizer or the request checks,
  so the boundary is enforced rather than described. `npm run page` writes a
  self-contained HTML document that inlines it and PLAYS a real reduction:
  three programs reduced by PeTTa, their frames handed to the page the way a
  player is handed a payload, and every frame between two settled ones
  interpolated and drawn in the browser on the run's own pacing. Opened over
  `file://` in Chrome, all 736 drawings are what the Python drew, nine of them
  compared as whole strings and the rest by digest; `npm test` makes the same
  comparison with the bundle loaded in a context that has no `require`, no
  `process` and no `module`, and the gate compares all 736 as whole strings
  against the Python.

- `pettagrapher/browser` is a second entry point beside the package's own: the
  surface a browser can hold. The package surface is now that plus the modules
  that need an engine, a filesystem or the native rasterizer, so there is one
  list of exports rather than two.

- `src/python.ts` holds the four questions this port has to answer the way
  CPython answers them: ordering by code point, rounding half to even, reading a
  number out of text with `float`'s grammar, and naming a value in a refusal
  with `repr`. Compared against CPython over 778 cases -- 65 orderings, 15
  roundings, 35 readings, 473 strings quoted and 185 floats spelled -- with no
  differences. They were spread across the packer and the request checks before,
  which meant a module importing the arrangement solver in order to quote a name
  in an error message.

- Every visual directive is drawn or refused in a comparison of its own, 40 of
  them against the Python. The 241-program sweep says nothing about a directive
  VALUE, and reading one is exactly where the two languages disagree.

- The reduction lane agrees with the Python on 187 of PeTTa's 241 example
  programs, up from 152. Seven root causes, each measured: the engine's tracer
  was left armed after a trace whose program had abolished a wrapped predicate,
  so every later trace on that engine refused; restoring an isolated space was
  charged to the analysis inference budget, so exceeding it lost the whole call
  rather than one channel's detail; `(collapse (get-atoms &s))` reads a child's
  whole inherit chain, so restoring that view made a child own its parent's rows
  and draining it could never finish; `&metta` was left out of the photograph, so
  a channel's own dispatch row survived into the caller's next run; one space
  with a bare name made the whole registry unreadable and cost every call in that
  program; and a scratch space name was renamed back by unrestricted substring,
  so `&pettagrapher-scratch-1x` was drawn as `&selfx`.

- The editor's transform and the variable nets, ported: world-to-screen, pan,
  cursor-centred zoom with its scale bounds, and the chain drawn through the
  repeated occurrences of one variable within one head. Proven against the
  Python over 5 views, 5 points, 4 pans, 8 zooms, 7 refusals and 7 programs with
  no differences, and the two laws a view lives by -- that world and screen are
  inverses, and that zooming keeps the world point under the cursor fixed -- are
  checked over every case rather than assumed.

- The answer belt, ported: what it shows at one frame, where it sits, how far
  back its window reaches and what has scrolled off it, including the rule that
  a wide parallel call squeezes its lanes before any lane is dropped. Proven
  against the Python over 18 belts, three magnifications of each, every lane
  count from 1 to 40 at five bands, and the item measurement, with no
  differences.

- The package's public surface now carries the block lane, the region layer, the
  answer belt, the settings layer, the arrangement and the SVG escaper, which
  were reachable only by deep import.

- The region layer, ported: which box every form of a run belongs in. A space
  is a box, a hyperpose is a box INSIDE the space its call addresses, and the
  equation a call is matching is a box beside it. Both lanes ask this of one
  function, so neither can be handed a placement the other made. Proven against
  the Python over 14 runs and 9 key sets with no differences, and the placement
  it answers is fed straight into the block lane's staging in the test, which is
  the composition the animation is built on.

- The settings layer, ported: a program states how it is drawn as ordinary
  equations in a MeTTa space, and every one of them is resolved by asking the
  engine rather than by reading the space through a host door, so a setting a
  program COMPUTES is computed. Proven against the Python over 40 spaces of
  equations, including every simple setting, computed ones, both timing laws,
  the activation and substitution policies, and 30 that have to be refused,
  with no differences.

- The block lane, ported: the nested-block layout, the pulled-point geometry
  its backings are drawn with, the staging that lays a whole run out once, the
  identity a block keeps across a rewrite, and the four rules a transition
  follows. Proven against the Python it came from over 13 programs at both
  palettes and 13 staged runs -- every box, every primitive, every SVG, every
  region rectangle, every name a rewrite carried and every blend at six points
  of a step -- with no differences. This is the lane `editor.py` holds a second
  copy of in JavaScript string literals, and that copy goes when the editor is
  ported onto this one.

- `pettagrapher` as a command: `trace` prints what the engine did one line per
  step, `svg` and `page` draw a program, `index` lists every program under a
  directory with the heads it offers.

- A platform seam. One module knows what platform this is, and
  `package.json`'s `browser` field points a bundler at the browser
  implementation, so the `node:` imports are never resolved rather than being
  shimmed. Nothing above the engine will change when metta-node grows a browser
  entry; it cannot boot in one yet, because it names the Node build of
  swipl-wasm directly.

### Fixed

- A bound value appeared in every hole of an equation at once, fed from one
  point, in whatever order the boxes happened to be painted in. The drawing
  found a value's destinations by matching a node's TEXT against the variable's
  name, so the order was the layout's rather than the term's. The engine already
  answers this: `analysis.sites` walks a term against its own filled copy and
  reports every occurrence in the order it is WRITTEN. The run records those
  holes now, and the value fills the first from the call and each one after it
  from the hole before it, so an arrow comes out of the place the value has just
  landed and carries it further down.

- A program that is off screen no longer redraws. Its clock keeps running, so it
  comes back showing the frame it would have reached; twelve programs playing
  went from 3.87 ms a turn to 2.26 with all of them in view, and to 0.24 with
  most of them out of it -- 86 drawings built where 3880 were built before.

- A press went to whichever drawing was on top rather than the one it was
  nearest. A drawing paints outside its own box, so a program's faint edge lay
  over its neighbour and took the press.

- Dragging a node rebuilt the whole drawing on every step of the spring sheet, a
  string re-parsed into the page to move a dozen nodes. It moves what is already
  drawn now.

- A container blinked on over a step that touched nothing. A slot keeps a
  container so a value arriving where a term stood is drawn inside the outline
  that said where the term was, and the rule was "on the turn AFTER the slot
  held a term" -- a turn later being whatever step happens to come next. On
  `!(fact 3)` turn 8 is the equation arriving beside the call, and it kept the
  container turn 7's rewrite had left. A slot keeps its container on the turn
  its term was REWRITTEN now, which the run says.

- A block rewritten in place faded out and another faded in, where it should
  have changed its text and reshaped. `(if (> 3 0) X 1)` becoming
  `(if True X 1)` rewrites the condition, and the block lane names blocks by
  aligning two term trees, which pairs no three-child expression with the leaf
  that replaced it: the condition took a fresh name and nothing joined the two.
  The run says where it rewrote, and that fills the pairing in wherever the
  alignment finds nothing -- filled in rather than imposed, because where the
  alignment DID pair something it is at least as specific, and imposing the
  redex over it cost an equation's body its rise into the call's place.

- A quoted string was a `string` in one language and a `symbol` in the other.
  The engine's reader writes its classes as Prolog regular expressions and its
  string class opens with `(?s)`, an inline flag JavaScript takes only as a flag
  on the whole expression: compiling it threw, and `learnTokens` caught that and
  dropped the class without a word. Python's `re` reads the flag where it
  stands. The flag is translated now, and one with no equivalent here is still
  refused rather than guessed at. The gate compared `roleOf` over fifteen names
  with nothing taught, so both sides answered `symbol` to every literal and
  agreed about nothing; both sides teach themselves the engine's classes first
  now, and answer for a string, a float, an exponent and two things that look
  like numbers and are not.

- A literal was a grey symbol in a browser. `roleOf` reads the engine's reader
  classes and a browser cannot ask for them -- they come through `analysis.pl`,
  which needs a path to mount -- which `host.browser.ts` said was covered by
  "the drawing's own fallback" that did not exist. The palette ships a copy of
  the engine's four classes, and a test asks the engine whether they are still
  what it says.

- A rewrite that PROMOTES a subterm rather than computing a value now says so.
  `(if True X 1)` becomes the `X` that was already inside it, and that `X` keeps
  its identity and moves to where the form stood; only `if`, the condition and
  the arm not taken are discarded. Nothing that looks at the two can tell them
  apart -- `(* 1 1)` becomes a `1` that is spelled like an operand and is not
  one -- so the walk records which subterm it promoted, the way it already
  records where it rewrote.

- The blend along a line ignored two of the three things that decide a node's
  colour. The edge asked for a role and got it from the atom alone, which knows
  nothing about a plain symbol the program writes equations for being a FUNCTION
  or a node holding an ANSWER. `fact` was drawn purple with grey lines leaving
  it. The line takes the colour the node is drawn now, in the graph lane and in
  the editor's own two renderers, where an overlay a reader had set was
  invisible in the same way.

- The list can be dragged wider or narrower by its edge, and double-clicked back
  to where it started. Its rows can be dragged up and down to put the programs
  in another order.

- The gate compared two languages against each other and nothing else, so a
  change made identically in both passed every line of it while breaking what
  one of them promised: `markRewrites` consuming the branch an `if` promotes was
  green there for a whole commit and red in `tests/test_reduction.py` the entire
  time. The gate runs the Python suite too now. It also re-copied fixtures for
  three of its lanes by hand and not for the other fifteen, so a case fixture
  that moved was compared against the copy the last build made.

- The equation in a rule box was a SECOND copy of an equation already on screen.
  An equation is an atom of the program and is drawn in the box of the space it
  lives in; when it fired, another copy of it faded in beside the call, and a
  reader had to align two pictures by eye to see they were the same thing. The
  instance now GROWS OUT OF that atom -- it opens from a point at the equation
  and travels to its own place -- and the equation itself beats once, twelve per
  cent of swell at the middle of the step and nothing at either end, to say it
  fired. Which cell an instance came out of is read off the frame by atom
  identity: while an instance is unbound it IS the stored atom, and the moment
  its variables are filled it is not, which is exactly the window where it is
  arriving.

- `redexes` was added to the model and never added to the record the two
  languages are compared over, so both sides rebuilt frames with none and the
  pairing it drives was never actually compared. The capture, the canonical
  reduction JSON and both oracles carry it now, and the record's own
  faithfulness check went from 3 of 10 back to 10 of 10.

- Comparing it found a real disagreement. metta-node's derivation hands back a
  proof for `(match &self (the-answer $v) $v)` whose only child is a `fact`,
  with no step for the call itself; `proofPath` returned the query and the
  answer with nothing between them, and that counted as the answer being
  explained, so the walk never ran. PyPeTTa hands back no proof for the same
  call and walked it. A proof with no step for its own call now answers null in
  both languages and the walk is given the answer instead. `two spaces` gained
  the step where its `match` reduces: 225 drawings became 253.

- The hosted player in `anim.py` never got the shallowest-arrival rule the other
  two renderers got, so a departing node was absorbed into whichever arrival its
  `emerges` map happened to end with.

- The node editor was a floating bar, and it opened about a sidebar's width to
  the right of the node it belonged to: it was placed at a PAGE coordinate
  inside a canvas that begins after the program list. It is now the node. The
  outline comes from `sampleShape`, the same function the drawing samples, and
  it is resampled on every keystroke, so a `+` typed over a number turns from a
  pill into a diamond while the reader watches. What the typed text IS comes
  from parsing it with the engine and asking `atomRole`, which is the question
  the commit is about to ask and the answer the drawing already uses; `roleOf`
  reads the engine's reader classes and a browser page has none to read, so a
  `42` came out the grey of a plain symbol beside a blue `3`.

- A program that was PLAYING could not be pointed at, so a press on one of its
  nodes dragged the whole card instead: the hand was on a node and the thing
  that moved was everything. Pointing is now allowed at any drawing of a run
  except in frame grain, and a press on a node stops the film so the drawing
  holds still to be pulled about. Pressing play carries on from where it was.

- The hit test read the settled state a drawing is heading FOR rather than the
  drawing itself, so a press part way through a step aimed at where each node
  will be when the step finishes. It now reads both: position from the frame on
  screen, identity and path from the settled state, which are two different
  things and both needed. The sheet of springs rests on the drawn positions for
  the same reason -- letting go of a node grabbed mid-step used to move it by
  however far the step still had to travel.

- A node that had been dragged went on answering presses at the position the
  layout gave it, so once moved it could not be picked up again or edited.

- A dozen programs opened in a column a dozen tall, and framing them drew each
  at an eighth of its size. New programs now fill rows, and the row is as wide
  as makes the block of them the shape of the canvas it has to be read on --
  chosen by trying every column count, because the closed form drops a ceiling
  that is most of the answer at small counts. The plane also re-organises as
  each run arrives rather than once before any of them have, for as long as the
  reader has not moved anything.

- `bindingGroups` existed three times, in the graph lane, the block lane and the
  payload, because all three builders need what each match bound and the two
  cells it moves between. It has one home now, `regions.ts`, which already says
  which cells a frame shows. The copy that survived is the one that refuses a
  match pointing outside its own frame by name, rather than answering a group
  whose two ends are undefined.

- Pointing at a node missed by 38 pixels on a wide drawing, which is three
  nodes. A drawing's `viewBox` and its width and height do not share an aspect --
  the height is half the width by construction and the stage is whatever the
  layout needed -- so the browser fits the box inside the element and centres
  what is left over. The hit test took the width alone. It takes the smaller of
  the two scales and splits the slack now, which lands within a hundredth of a
  unit of the node.

- A form's answer no longer slides one of that form's own children into its
  place. `(* 1 1)` reducing to `1` looks structurally like a contraction onto a
  surviving descendant, so the answer inherited a child's identity and the
  drawing moved that child up instead of both children merging into the answer.
  The run records where each step rewrote, and the node produced at that
  position may not take the identity of a node strictly inside the form it
  replaced -- it may keep the form's own identity, which is what a rewrite in
  place is.

- What a departing node travels into no longer depends on map order. A whole
  arriving subtree names the same origin, and the node that stood there was
  chosen by whichever came last; that order is not preserved, because the same
  map read back from a recorded run has been sorted. The two renderers absorbed
  a departing node into different nodes and drew it in different places. The
  root of what replaced it wins now, by its own depth.

- Dragging inside a drawing moves what is under the pointer rather than the
  whole program. A press ON a node pulls that node and drags on what it is
  joined to, less and less the further away: pulling the `if` of a stored
  equation 306 units moves its neighbours 208 and 185, the next 124, the far
  edge 71, and a form it is not joined to not at all. A press anywhere else over
  a form carries that form, all of it, with its shape. Only a press over neither
  moves the program. Every node is held to where it belongs as well as to its
  neighbours, which is what makes the first of those a deformation: without it
  the springs are satisfied by any rigid placement and a node drag carried the
  whole picture off.

- A container being removed in the block lane was painted over the body that
  replaced it. Blocks that are leaving were emitted after everything else, and
  the progress curve starts slowly, so on the first drawing of a step a
  departing block is still at 0.99 and hid what had arrived inside it: a large
  empty box with the content faintly visible underneath. Blocks are painted by
  nesting depth now, with what is leaving underneath at its own depth, which is
  the rule the graph lane already had as "the call that is reducing is drawn on
  top". Ordering every departing block first instead would bury a leaving CHILD
  under its own parent's fill. The editor's copy of the transition is changed
  with it so the two still agree; this is a second stated divergence from the
  renderer the lane was ported from, pinned beside the first.

- A rule box says which firing it is when a run fires the same one more than
  once. A recursion matches its equation again at every level and the box lands
  in the same place each time, so the four firings of `!(fact 3)` were one event
  drawn four times; they read `rule 1` through `rule 4` now, and the call beside
  them visibly deepens. A box that fires once stays plain. The count is exact
  rather than inferred -- a box present in a frame and absent in the one before
  has just begun -- because the recursion depth is not recorded anywhere: the
  focus and the match are identical at all four firings. Both lanes say it, so
  switching between graph and blocks tells the same story.

- The line joining a call to its own argument blinked out for a frame. On the
  beat where a value is marked to be moved into an equation's variables, the
  node holding that value is excluded from pairing so it can be drawn turning
  into the travelling token. It was then drawn a second time as well, as a fresh
  arrival fading in from nothing -- and edges, which are looked up by the
  arriving node's key, took the fading copy. `!(fact 3)` drew 13 edges on
  drawing 1 where the settled frame either side draws 14, and the line crept
  back over the next several drawings while both nodes it joins sat still at
  full strength. A node handing its value off is placed once now, as the
  handoff, so the edges attach to what is actually on screen. Two invariants
  hold it over a whole run: no node is drawn twice in one frame, and a line both
  settled frames draw is drawn all the way between them.

- A reduction that fired an equation flung the equation's body across the
  picture. A call and the matched instance drawn beside it share a program SLOT
  while sitting in two different cells, and the pairing between two drawings
  grouped by the slot, so the instance's `if`, `>`, `*` and `-` were claimed by
  the reduced body six hundred units away and travelled there. Their leaves are
  not paired at all, so each then took the rule for a node with nowhere to go --
  travel to the first thing still on screen above you -- and landed on its
  parent's new position, stacking two and three deep on top of unrelated nodes.
  Pairing is by CELL now, which is the boundary the key assignment already
  refused to cross for the same reason. The instance fades out inside its own
  box and the reduced body grows where the call was. Both renderers and the
  standalone page's embedded player are changed together, so the two
  implementations still draw the same picture character for character: of the
  player's three programs, 40 of 342 drawings change, 27 of 169, and 0 of 225
  for the one with no equation to fire.

- Zooming stretched the plane instead of moving over it. The grid's pattern was
  scaled with the zoom, so a square grew without bound and the reader was moving
  the squares rather than passing them. The pattern is sized in screen pixels
  and only translated now, and what a square MEASURES steps through the 1, 2, 5
  ladder every plotting library rounds ticks with. Over the whole zoom range the
  fine spacing stays between 16.6 and 40 pixels, and it fades out before the
  ladder replaces it rather than jumping.

- A picked-up node moved on its own while its neighbours drifted after it. The
  whole component now comes: every node of it is a mass, every edge a spring
  restoring the offset the layout gave it, and the grabbed node is anchored to
  the pointer, which is Compiz's wobbly-window model with the graph in place of
  its lattice. Because a spring restores the offset VECTOR, a connected
  component has one shape and one free motion, so the only place it can settle
  is that shape moved by the same amount. Measured while dragging `if` out of a
  `fact` equation: the grabbed node leads at +288.7 while nodes further along
  trail at +254.3, and on release all fourteen settle within 0.4 of +288.6,
  while the separate `(fact 3)` call stays where it was.

- The application was only as tall as its text. `.ws` asked for `height: 100%`
  of an element that had no height, and a percentage against an auto height is
  auto.

- Pressing one of the plane's own controls opened a pan gesture underneath it,
  so a click that moved by a pixel slid the canvas, and it marked the plane as
  moved by hand, after which it stopped re-framing itself. The plane also had no
  resize hook at all: `refresh()` existed for one and nothing ever called it. A
  `ResizeObserver` on the canvas re-frames until the reader pans, and pressing a
  control is no longer a press on the plane.

- Putting the list away collapsed the canvas instead. `display: none` takes the
  list out of the grid, so the canvas became the first item and took the zero
  track.

- The list bound its selection handler on every repaint. A repaint replaces a
  row's children rather than the row, so the handlers stacked up.

- `tools/bundle-engine.mjs` would snapshot a MeTTa Kernel checkout that was in
  the middle of a merge. `<<<<<<< HEAD` reached the browser as the second line
  of `engine/spaces/foreign.pl`, and the boot answered with fifteen Prolog
  syntax errors naming five other files, at lines that read as comments on disk.
  A file with a conflict marker in it is refused now, naming the file and the
  checkout.

- `npm run workspace` bundles from `build/`, and did not compile first. A source
  change was bundled from the previous emit and the page ran the code from
  before it, which is a very quiet way to be wrong. The bundle's URL also
  carries the build, because a browser holds on to fourteen megabytes.

- The overlap separation moved the wrong thing and read the wrong answer. A
  rectangle in the solver is its CENTRE and its size, and the answer is what it
  returns rather than what it was handed; the workspace passed corners, read the
  input back, and put the dragged program's position back afterwards, which left
  the overlap it had just been asked to open. The program under the cursor is
  heavy now, which is what the weights on that solver are for, and the canvas
  opens around it: two programs 20 units apart separate by 248 while the held
  one stays inside a tenth of a pixel of where it was.

- A call's effects reach the calls after it, which they did not on the FIRST
  call of any program. The walk photographs every space before and after each
  call to decide whether the analysis already applied that call's writes, and
  the Python counted its own reduction scratch among them; the scratch is minted
  during the first call, so the two photographs always differed and the first
  call's writes were dropped. `!(add-atom &self (learned 7))` followed by
  `!(match &self (learned $v) $v)` now answers `True` and `7` where it answered
  `True` alone, and the atom is on screen in the frame that answers.

- A reduction names the space the program wrote. A call reduced in a caller's
  own space was drawn addressing that space by name for exactly the frames in
  which it was running, while the same call waiting its turn beside it still
  said `&self`. The scratch a run happens in now comes back as `&self`, which is
  what the program wrote and what the space box around it is labelled.

- A visual directive's number was read with JavaScript's `Number` where the
  Python reads it with `float`. They disagree on five shapes: `Number` takes
  `0x10` as 16, `0b101` as 5, `0o17` as 15 and `""` as 0, all of which `float`
  refuses, and refuses `1_000` and `١٢٣`, which `float` reads as 1000 and
  123. `(size heat 0x10)` therefore drew a node at 16 where the Python refused
  the program, and `(size heat 1_000)` was refused where the Python drew it.
  Both `graph.ts` and the mapper answers in `requests.ts` now read through one
  `pythonFloat`, which follows `float`'s own grammar over any decimal digit.

- Twenty refusals named a value without quoting it, where the Python writes
  `{value!r}`: `unknown token surface graph` for `unknown token surface 'graph'`,
  `got NaN` for `got nan`, `got 4` for `got 4.0`. A refusal is compared by its
  MESSAGE, because the exception class differs between the two languages, so
  these were differences a client could see. They now go through one
  `pythonRepr`. Two messages that said more than the Python's said were brought
  back into line: an activation glow named the value the Python does not name,
  and node coordinates were refused one axis at a time where the Python refuses
  the pair.

- A value travelling between blocks was measured in UTF-16 units where the
  Python counts code points, in five expressions across `src/substitution.ts`
  and `src/frames.ts`. They now call `codePoints`, which sits beside `textUnits`
  so the pair is one decision in one place: a block's own width is UTF-16,
  because the Python encodes to UTF-16 to compute it, and a travelling value is
  code points, because the Python measures that with a bare `len`. Binding
  `𝔘𝔘𝔘` into an equation drew the pill 69.08 units wide where the run draws
  it 40.80, and 50 of that run's 141 frames differed. The animation record now
  carries that run, so the two counts cannot drift apart again unnoticed.

- The GIF's block lane ignored `camera-release`. `block_stage` takes it and the
  graph lane passes it, but nothing passed it here, so a program asking for a
  different release got one lane that obeyed and one that did not: 1,282 of
  2,026 frames across thirteen runs are framed differently at 1.5 rather than at
  the shipped 1.06. The hosted player's block lane still ignores it; that call
  is in `anim.frames_payload` and is not repaired yet.

- A collected hyperpose is no longer named after whichever of its branches
  Python's hash randomisation happened to yield last. The rule that lets a call
  inherit the identity of the equation body it became was read out of a
  comprehension over a SET of the cells that left, so when several branch cells
  collected on one turn the base took an arbitrary one of them: the same three
  turns named `[h0]` after `[h0~2,2]` under one hash seed and after `[h0~1,2]`
  under another, and those names decide what morphs and what crosses over, so
  one program animated two ways. A base with more than one candidate now
  inherits from none of them, because there is no single body it became.

- Flattening a program into what a renderer draws no longer raises on a deep
  term. `boxes_to_primitives` recursed once per level where `_build`, `_place`
  and `_at_scale` in the same file each carry an explicit stack for exactly this
  reason, and it raised `RecursionError` between depth 500 and depth 1,000.
  2,500 nested `S` now draws all 7,502 of its primitives.

- Composing a drawn graph back into an atom no longer raises on a deep term.
  It walked with host recursion where every other walk in the package carries
  its own stack, and raised `RecursionError` at about depth 1,000. That is what
  the editor uses to save a program back to source and what resolves a
  directive's target, so neither worked on a program `ch12` builds. The round
  trip now holds at 2,500 nested `S`.

- Holding a form still no longer carries it off the stage. The bound on how far
  a form may be held returned the FULL offset when no box contained it, and the
  offset is subtracted from every node in the form, so the branch meant to leave
  a form alone applied the largest move available and chained it. On
  `13-patrick_iterate_quad.metta` that put 3,467 nodes outside a 3,011-wide
  stage, one of them at x=12,418, and pulled the camera down to 0.26. The box is
  now the one the step names rather than the one the geometry falls in, and a
  form wider than its box is centred on it.

### Changed

- The default settle law is written out as its 65 samples rather than derived
  at load time. `Math.exp` is not correctly rounded and no two runtimes agree on
  every argument: `exp(-0.24375)` differs by one unit in the last place between
  CPython and V8, which is sample 4, so the same program's editor payload
  carried two different curves depending on which host drew it. The law stays
  beside the table and a test holds the two together. The values are CPython's,
  which is what every fixture here was recorded against.

- One XML character policy for every SVG this package writes. The graph writer
  replaced the characters XML 1.0 refuses with an escape and the frame and
  substitution writers did not, so engine text holding a control character
  produced a document that would not parse. All four writers, the new block lane
  included, now share one escaper. No corpus program holds such a character, so
  nothing drawn changes.

- Pairing nodes between two frames is ranked once instead of rebuilt on every
  pass. Deciding which node morphs into which took the closest pair, then built
  the whole source-by-target product again to take the next, which is cubic in
  the movable nodes: 50 of them cost 9 milliseconds, 100 cost 114, 400 cost
  6.055 seconds. Ranking once and walking it takes the same pairs in the same
  order, because the distances do not change as pairs are consumed, and 400
  nodes now cost 0.060 seconds. Both renderers read the same function, and a
  test runs the player's against the Python's.

- Aligning two frames is linear where it was quadratic. Deciding whether a
  rewrite contracted a term to one of its own subterms compared subtrees by
  building each one as a value, and the search asks that of every descendant of
  the redex, so the cost grew with the square of the term: a 200-node chain
  took 8 milliseconds and a 1,600-node one took 460. Every distinct subtree is
  now numbered once, bottom up, so a comparison is an integer test. The same
  1,600-node chain takes 1 millisecond, and 6,400 takes 6. This is exact rather
  than a digest -- the table is keyed by the structure itself -- and it is the
  sharing a term-rewriting system does under the name hash-consing.

- An answer that could have come out of any of several parallel branches is
  drawn without an origin, rather than with one guessed from the first branch
  that answers to its name. A hyperpose fans one call into heads that share a
  slot; the branch is in the cell and an answer's key carries only the slot.

- The pymetta floor is 0.7.2, not 0.7.0. `analysis.generated` keeps the
  engine's own equations out of the picture by asking `(origin-of <name>)`,
  which only began answering `(specialization ...)` in 0.7.2; on 0.7.0 or
  0.7.1 it can answer nothing but "none", and 40 of `15-roman.metta`'s 85
  atoms would be drawn as though the program had written them, without saying
  so.

### Added

- Hovering a node says what the drawing cannot. A state cell is drawn as its
  NAME whatever it holds, which makes it the one thing on screen whose value
  cannot be read off the picture, and a label is shortened to fit its box, so a
  long atom is only readable here. The cell's value is taken from the run --
  what it was made with, then what each `change-state!` wrote once the engine
  answered it -- rather than asked of the engine, which would answer what it
  holds at the END and put that on every frame including the ones before it was
  written.

### Fixed

- In the blocks lane, an equation's body RISES into the call it replaces. The
  instance is drawn as `(= <call> <body>)` with its head identical to the call
  and directly under it, so what replaces the call is the instance's child at
  index 2 and nothing has to be guessed. Pairing them makes the body move up
  into the call's place; without it the call cross-faded into a body that
  looked unrelated to anything on screen. This is the one pairing allowed
  across cells, and it is allowed because the two cells are one match.

- A slot keeps its container for the turn its contents CHANGE and then lets it
  go. The container is there to carry the eye across that moment; leaving one
  behind afterwards drew a ring around every number a program had computed.

- The camera holds its framing on a frame with nothing active. Pulling out is
  what it does when a drawing outgrows the view, and doing that the moment a
  call answers threw the picture away at exactly the moment there was something
  to see.

- A paused drawing stays where you put it. The camera returns to the playback
  framing so an animation is not watched through a view the last gesture left
  behind, but it did that while PAUSED too, 180 milliseconds after every zoom,
  which made a paused drawing impossible to inspect. Starting playback again is
  what asks for the playback framing, so that is where it returns.

- A compound value travels as the subgraph it is. A token carrying `(S Z)` was
  a pill with the text `(S Z)` written in it, and what landed was two nodes
  joined by a line, so the thing that travelled was not the thing that arrived.
  It is laid out by the same reader the drawing uses and scaled into the
  token's own box. A single atom is still a pill, because a pill is what one
  atom is.

- A fanned-out copy of a value keeps the value's own shape. One value splitting
  into several holes drew the shared token with the value's shape and every
  copy after the split as a generic pill, so a `+` changed shape as it split.

- The call that is reducing is drawn on top. Nodes were emitted in the order
  they were built and a node that is LEAVING is built last, so what the rewrite
  had thrown away was drawn over what it was doing.

- A name the program writes equations for is drawn as a function, in purple,
  rather than as a plain grey symbol. `is-function` is not what answers this --
  it is a type predicate, true of `(-> Number Number)` and false of `fact` --
  and `origin-of`, which does answer it, needs `lib_reflect` in the space being
  asked; importing a library into the space being drawn puts the library's own
  atoms on the canvas. The equations are on screen, so they are read there.

- The camera frames the equation the ACTIVE call is matching rather than every
  rule box on the turn, so a program matching two calls at once is not framed
  whole again.

- A drawing too big to read whole is framed on the action instead. The camera
  spanned every region on a turn, so one small box placed far away shrank
  everything: `ch15/01-mutex_and_transaction.metta` puts a 45-unit `&temp` box
  1,450 units past `&self`, and framing all 3,200 units of that drew the graph
  at 0.25 -- a label three units high. The camera now holds the call that is
  reducing and the equation it matched, and only when framing the whole drawing
  would fall below 0.6. That program is drawn at 1.10 to 1.34 and `!(fact 3)`,
  which always fitted, is unchanged. An atom off screen is not lost; it is not
  what is being watched.

- What is leaving goes in the first part of a step rather than over the whole
  of it, in both lanes. A node or a block being taken away faded straight down
  across the entire transition, so a parent going away was still half there
  while its replacement was arriving underneath it. It is gone by 45% of the
  step now, and a node being absorbed arrives exactly as it vanishes instead of
  sliding on after it can no longer be seen. This is a stated divergence from
  the renderer this view was ported from, and the test that runs that
  renderer's own `interpolate` pins both laws side by side.

- The blocks lane pairs a primitive on WHO it is rather than where it sits, as
  the browser already did. The two had drifted apart when block identity landed,
  so a GIF could cross-fade a subtree that the page morphed.

- A form is drawn where it was, when the rewrite did not move it. Every frame
  is laid out on its own and a tidy layout centres a node over its children, so
  rewriting one subtree slid its ancestors and everything under them: over
  `ch05/04-specialize.metta`, 2,928 surviving nodes moved on the 243
  transitions that change structure, a median of 55 pixels and up to 428. Each
  form is now put back where its surviving nodes were, so what moves is what
  the rewrite moved: 842 nodes, median 32, max 235. The move is bounded by the
  box the form is in, and holding forms where they were also holds them nearer
  their boxes, so nodes outside every region fall from 100 to 20 of 59,770.

- A block being read lights up instead of wearing a copy of itself. The glyph
  faded out while a pill of the same value faded in over it, so the middle of
  every transition drew both and a block read as having two of everything; the
  travelling token then sat on the glyph it came from for the whole first beat
  of its journey, because it started at full brightness to stay continuous with
  a source pill that the blocks lane no longer draws. The glyph now brightens
  toward the token colour and keeps its own place, and a token fades in as it
  leaves. The graph lane is unchanged, because there the source pill is the
  node itself, morphed.

- A trace weighs about half what it did. Every node of every frame carried four
  identity strings -- `key`, `cell`, `slot` and `parent` -- and each of them
  spelled a form out by its whole source text, 90 characters to say which
  equation a node belongs to. Over `04-specialize` they were 54.8% of the node
  payload. They are compared and never read, so they are shortened on the way
  out: `ch07/06-peano.metta` goes from 346.55 MB to 163.21 MB over the same 302
  frames, measured on a fresh server each side. Only the source text goes --
  the leading letter still says whether a slot is a space or a call, and the
  dotted tail still names the cell a binding lands in, because both are read.

- A block keeps one identity across a rewrite that renumbers it. A block was
  named by its position, so `(if False A (if (== 2 0) B finish))` selecting its
  else arm moved the surviving arm from `[c0,3]` to `[c0]` and made every block
  under it a different block: the whole subtree cross-faded although nothing
  had touched it. Two turns are now aligned by the same reader the graph lane
  uses, so what survived a step is the same answer in both lanes. Over 40
  corpus programs, 19.3% of transitions renumber blocks, and 696 primitives
  that used to cross-fade now morph, up to 50 in one frame.

- A slot keeps the container the term in it had. `(if (== 2 0) ...)` reducing
  its condition drew `if False` with nothing round the `False`, so the outline
  saying where the condition was disappeared the moment it held an answer, and
  a whole call reducing to `finish` left `finish` as bare text on the canvas.
  The container belongs to the position rather than to the term, so it stays
  and the contents change inside it: the outline morphs, `< 2 0` fades out and
  `False` fades in. An argument that was never anything but an atom stays bare.

- A node the rewrite consumed now travels into the point where it was consumed,
  instead of fading where it stands. `(+ 40 2)` -> `42` draws `40` and `2`
  closing 93 units onto the node `42` is produced from, so the step reads as
  three things becoming one. The point is the first node up the parent chain
  that is still on screen -- one that survived, or one a new node was produced
  from -- which distinguishes the two cases that were being drawn alike: a call
  replaced by a value takes its arguments with it, while a call replaced by one
  of its own children leaves the others to fade, because nothing above them
  survived. Over four corpus programs this is 45% of 10,881 departing nodes,
  every one of which used to fade in place.

- Bindings are fed into an equation one behind another rather than all on one
  beat. A rule binds its variables in the order it reads them, and drawing them
  together said they happened at once: a call with four arguments read as a
  single flash. Each now runs on its own clock, offset by `arrival-stagger`,
  which a program can set like the rest of the substitution policy and which is
  0 for the old single beat.

- The trace is no longer read inside the inference limit, and six programs draw
  more. pymetta 0.7.2 made `limits(inferences=)` reach `trace`, which it never
  had, and a trace that limit stops answers nothing rather than the prefix it
  recorded -- so the bound protecting every other channel destroyed this one's
  evidence. `ch07/06-peano.metta` drew 4 frames where it draws 302, and
  `ch22/07-pln_tuffy.metta` and `ch22/09-nars_tuffy.metta` 9 where they draw
  305. What bounds the trace is its own event count, which stops the recording
  and answers what it recorded. Over the corpus: 18,245 frames becomes 19,207,
  with nothing lost.

- An engine-written equation is named by `lib_reflect` rather than by reading
  the specializer's own table. pymetta 0.7.2 made `(origin-of twice_Spec_[inc])`
  answer `(specialization twice)` where it used to answer the same thing as the
  function it specializes, so the Prolog predicate that read
  `specializer:ho_specialization/3` is gone -- it was the one place this
  library reached past the surface llms.txt calls the whole permitted inward
  one. The drawing is unchanged.

- No box is drawn crossing another. An equation moved beside its call is drawn
  inside the space that call belongs to, and growing that space to hold it was
  bounded only by the stage, so one space could grow into the next --
  `ch08/15-roman.metta` had no overlapping boxes before that placement existed
  and two afterwards. The equation is now kept inside the room its call's space
  was allocated, and rooms do not overlap. Over the corpus, programs drawing a
  box that crosses another go from 2 to 0, which is fewer than before any of
  this placement work; the equation's median distance from its call falls from
  0.044 of the stage to 0.008 and the share more than a tenth away from 20% to
  10%. One program pays: `15-roman.metta`'s worst placement goes from 0.338 to
  0.725, because no side fits inside its space's room.

- The translate-before-analysis pass is gone. It was added when a rolled-back
  transaction left the next evaluation of any call in a program far worse than
  cold; pymetta 0.7.1 fixes that, and the pass now changes neither what is
  drawn nor how long it takes -- `ch20/06-translatorrule_fib.metta` draws 104
  frames either way where the pass used to make the difference between 128 and
  104.

- A drawing says when its trace was cut short. pymetta 0.7.0 made a trace that
  reaches its bound answer the prefix it recorded, with `Trace.truncated` set,
  instead of raising and discarding it; this read `list(space.trace(...))`,
  which throws that flag away, so a prefix was drawn as a whole reduction with
  nothing said. The bound also drops from 50,000 events to 10,000, the engine's
  own default: since 0.7.0 a second bound in cells of the engine's store is
  what holds the memory, so the count decides detail alone, and over the corpus
  10,000 draws 234 programs and 19,243 frames where 50,000 draws 234 and 19,241
  and 200,000 draws 232 and 18,932. Not one program that renders at both
  differs by a frame between 10,000 and 200,000. `pymetta>=0.7.0` is the floor
  now, because below it the bound throws away every event it already paid for.

- A call that spawns a thread and waits for it is isolated without a
  transaction. A transaction belongs to the task that opened it and a spawned
  worker is not in that task, so the await never returns:
  `ch17/01-thread_lib.metta` drew nothing in 280 seconds for a program that
  runs in 1.35, and every one of its heads evaluates in 0.0s outside one. The
  drawing already knew this about a hyperpose and put its trace behind a
  photograph instead; the same door now serves every channel -- the answers,
  the trace, the derivation and both walks -- for any call the engine's own
  effect plan reports as `thread_spawn` or `thread_await`. `par_any` and
  `par_race` are threaded too and complete inside a transaction, so they are
  left alone. That program now draws 355 frames in 11.15 seconds, and over the
  corpus 233 rendered / 18,880 frames / 5 refused becomes 234 / 19,241 / 4.

- The derivation is read without a `Space.copy`, and four programs draw that
  did not. A derivation taken inside a copy makes every LATER derivation in the
  process about fifty times slower: on `ch16/11-strategy.metta`, deriving the
  one head whose effect plan says it writes takes a later head from 0.7 seconds
  and a proof to 46.7 seconds and an inference limit, and deriving that same
  head directly leaves it at 0.7. It is the copy and not the write -- twenty
  copies with no derivation in them change nothing. The copy was the faster
  half of a measured trade when it was added, 32 seconds against 65 on
  `ch07/06-peano.metta`; that program now costs 14.8 seconds with it and 46.8
  without, against four programs that do not draw at all. Over the corpus, 229
  rendered / 17,468 frames / 9 refused / 1,529 seconds becomes 233 / 18,880 /
  5 / 1,184, with nothing newly refused.

- A space's box holds the equation drawn beside one of its calls. Each box is
  drawn around what it holds, and a space's cells do not include an equation
  that moved next to one of them, so the space shrank away from a box it
  contains and the equation hung over its edge -- on
  `ch08/13-patrick_iterate_quad.metta` the space ended at x=1508 with the
  equation reaching 1616. A space is now drawn around its own cells and the
  boxes belonging to it. Over the corpus, programs drawing a box that sticks
  out of its space go from 49 to 2, and both of those are two spaces touching
  rather than a box hanging out; the two that predate this are cleared too.

- The equation a call is matching is drawn BESIDE that call. It was given its
  room as a sibling of the whole space, a column down one side of the stage, so
  it was drawn a median 29.5% of the stage from the call whose values move into
  it and 90% of 4,612 placements were more than a tenth of it away -- one
  equation alone at the canvas edge with a connector crossing the whole
  picture. It is now placed next to the call, on the side with the most stage
  between the call and the edge, chosen once per call so it cannot change sides
  between frames; everything else gives way around it through the same overlap
  solver the forms inside a box already use. The median gap falls to 4.5% and
  the share more than a tenth away from 90% to 20%. On
  `ch05/04-specialize.metta` the drawing's whole extent falls from 2,678 units
  to 1,729, so it is also drawn larger.

- One program can no longer take the machine with it. `Space.trace` records
  its events engine-side, each carrying its term, and checks the event bound
  only after recording them, so a trace that will refuse still pays the whole
  bound -- and the process never gives the memory back.
  `ch22/02-tilepuzzle.metta`'s one real head took the process from 0.25 GB to
  17.45, answered no events at all because it refused, and was still holding
  17.11 after its transaction had rolled back and Python had collected.
  `Space.limits(inferences=)`, which bounds every other channel, does not reach
  `trace` at all: the same head cost 21.61 GB under a 2,000,000 limit and the
  same under a 200,000 one. So the event bound is the only guard there is, and
  it is now 50,000 rather than 100,000: above the largest trace any corpus
  program needs (`ch07/06-peano.metta`'s 46,954 events, below which it draws 3
  frames instead of 302) and a quarter of what the ruinous head spends. Over
  the corpus it costs nothing and gains two programs that were dying at
  100,000: 229 rendered / 16,527 frames becomes 231 / 18,744.

- A program that came from a file resolves its OWN relative imports. A program
  reaches pettagrapher as source text, and text has no directory, so
  `!(import! &self 03-fibsmart)` resolved against wherever the renderer was
  started and refused. Four of PeTTa's 238 example programs refused outright
  for that reason -- `ch07/04-fibsmartimport.metta`,
  `ch11/03-python_import.metta`, `ch20/01-import_order_independence.metta` and
  `ch20/02-import_relative_nested.metta` -- and they now draw 306, 5, 11 and 10
  frames. Programs that render but lose a head to the same thing recover
  those heads too.
  The base is `working_dir/1`, which the engine exports for exactly this: its
  own note calls it "the relative-path base a parity driver asserts from
  outside". A program with no file behind it, which is what the editor holds
  until an example is opened, keeps the engine's default. The editor sends the
  open example's slug with its trace request so the server can resolve it.

- The analysis leaves the engine able to RUN the program it just explained.
  Every channel runs inside a transaction that is rolled back, and a rollback
  takes the engine's translation of the call with it while leaving something
  durable that stops it being rebuilt; the next evaluation of any call in that
  program then runs on a path far worse than a cold one.
  `ch18/02-holbenchmark.metta`'s first call costs 1.22 seconds and 11,012,806
  inferences cold and 0.31 warm, and after a rolled-back run it was still
  going at 100,000,000 inferences having not finished in 900 seconds -- which
  is what "the drawing hangs" was. The call is now translated before the first
  rolled-back channel touches it, through `Space.effect_plan`, which follows
  nested compiled calls without evaluating the target, so warming can never
  apply an effect. It costs 0.00 seconds. `02-holbenchmark` then draws 1,208
  frames in 8 seconds and `ch18/03-superpose_primes.metta` 302 frames in 6,
  where both had exceeded a 120-second budget with nothing drawn; over the
  238-program corpus, 225 rendered / 16,442 frames / 9 timeouts became 227 /
  18,355 / 7, with `ch22/02-soft.metta` regaining 163 frames and
  `ch22/06-pln_roman.metta` 267. `ch20/06-translatorrule_fib.metta` draws 104
  frames rather than 128, and that is the program's own point: it adds a
  translator rule, translating first is the order the engine uses, and the 24
  frames were steps the compiled program does not take.

- An equation the ENGINE wrote for itself is no longer drawn as something the
  program says. Evaluating a higher-order call makes PeTTa's specializer
  compile a dedicated equation and store it in the space under a generated
  name, and those atoms were being drawn beside the program's own: 40 of
  `ch08/15-roman.metta`'s 85 atoms, 17 of `ch05/04-specialize.metta`'s 36, and
  375,082 occurrences of a generated name in `02-holbenchmark`'s frames. They
  are named by the engine's own generated-function table rather than by the
  shape of the name, because `lib_reflect`'s `(origin-of ...)` answers
  `(equation $metta_exec:&self)` for a specialization exactly as it does for
  the function it specializes. 19 of the corpus's 238 programs hold them; the
  frame counts do not move.

- What a bare token IS comes from the engine's own reader classes. The number
  pattern kept here disagreed with the reader on 13 of the corpus's 8,624
  distinct tokens, in both directions: `1.0e-9` and `1.0e-12` are numbers the
  engine reads and were drawn as plain symbols, and `42.`, `3.` and eight more
  are symbols the engine reads and were drawn as numbers. The classes are now
  read from `metta_reader_token_class/3`, which also answers with whatever a
  program taught the reader through `register-token!`. Disagreements over the
  same 8,624 tokens: 0.

- A term deeper than about a thousand no longer loses the whole drawing.
  Eight walks recursed per level -- the graph builder, the tidy-tree layout,
  `path_keys`, `composed_text`, `find_heads`, the subtree fingerprint and
  transplant, and the block builder and placer -- so `RecursionError` reached
  the caller and nothing was drawn at all. Each carries its own stack now, and
  the whole path from reduction to page draws a 3,000-deep term.

- The derivation channel's space copy is taken only for a query that WRITES.
  `Space.copy` of a space that has imported a library gets linearly slower
  with every copy the PROCESS has taken: twelve copies of one 46-atom space
  cost 0.085, 0.203, 0.318 ... 1.571 seconds, with no derivation involved and
  the space count never changing. `ch08/15-roman.metta` imports a library and
  has 27 heads, so its fourteenth copy cost 71.58 seconds where the same
  proofs came back directly in 0.02, and the program went from over 400
  seconds to 27 with 522 frames drawn. The copy still earns its place where
  the derivation adds to the space it queries -- `ch07/06-peano.metta` is 32
  seconds with it and 65 without -- and `Space.effect_plan` says which case a
  query is in without running it.

- The drawing no longer reads the whole space to show 32 atoms of it.
  `_field` decoded every atom twice per head and `_shown_spaces` decoded them
  again just to count; counting is `len(space)` and the read is cached against
  the engine's own content hash. `_aliased_equation` and `_root_forms` each
  walked the space atom by atom and now ask by head with one indexed query.
  `canonical_atom` rebuilt a term node by node even with nothing to rename and
  now returns it unchanged. Together, `ch12/04-peanofast.metta` went from 205
  seconds to 110 at a fixed step budget.

- A program's own definitions are loaded by RUNNING their source. `Space.add`
  compiles an equation's `&self` against the process home rather than against
  the space it is added to, so every equation that reaches into `&self` was
  stored and never fired: `ch02/03-a-rule.metta` was drawn with all three of
  its match-based tests answering `()`, and PeTTa running the same file passes
  them. `ch02/04-the-whole-program.metta` likewise. `TopForm` now keeps the
  source its scanner already had, and a `!`-marked form being stored as data
  is still added, because running it would perform the call that is
  deliberately not being performed.

- A trace this library cannot read costs its DETAIL and not the call. PeTTa's
  public trace does not always nest, and the refusal used to reach the caller
  and drop the whole head: the moment `04-the-whole-program.metta`'s equations
  started firing it had a trace to read and lost ten frames to it. The reason
  now travels with the drawing, which is what the file already promised for a
  corroborating channel.

- A query that IS a value is drawn rather than refused. A number, a string, a
  boolean and a space handle answer themselves because that is what they are,
  not because nothing reduced them, and `ch01/02-string.metta` is one line
  whose whole subject is what may appear inside a string. A symbol or a call
  that answers itself is still refused, because that is a term nothing
  rewrote.

- An equation whose body mentions `&self` came back addressing PETTAGRAPHER's
  space. `&self` is a space HANDLE whose name is the space it is rendered in,
  not a symbol, so an answer built in the matcher's own space carries a fixed
  handle to that space: `(= (children-of $p) (match &self (parent $p $c) $c))`
  was drawn as `(match &pettagrapher-analysis (parent tom $c) $c)`, and the
  walk went on to ask that space a question only the program's space can
  answer. The handle the question carried is put back, so the answer says what
  the program wrote. The matcher cannot simply be asked in the program's space
  instead: the Atom mask a `(: f (-> Atom ...))` declaration gives applies only
  in the space the call is evaluated in, so asking there would put
  pettagrapher's own declaration in the drawing.

### Added

- Every head the ENGINE knows is classified by asking it. pettagrapher kept
  its own list of MeTTa head names, and 41 of the engine's 59 special forms
  were not on it: `superpose`, `eval`, `chain`, `catch`, `forall`, `test`,
  `add-atom`, `take` and `map-atom` among them were drawn as plain grey
  symbols. `lib_reflect` answers the real surface in one query per runtime,
  into pettagrapher's own space. The curated sets stay in front because they
  are finer than the engine's -- `collapse` is drawn as the join it is and
  `hyperpose` as the parallel it is, where the engine says only that both are
  special forms -- and over the whole surface they disagree on four names, in
  all four of which the curated answer is the better picture.

- The MATCH a step is read from is now the ENGINE's own. `pettagrapher.analysis`
  asks minimal MeTTa's `unify-mod` which of a head's stored equations apply to
  a call, in one query for the whole candidate set, and reads every position
  the animation draws off that answer. "Does this equation apply to this call"
  is one-way matching: the head is a pattern and the call is data. The host
  `unify` answers a different question and will bind the CALL's own variables
  to force a match the engine would never have fired. Asking the engine also
  removes a door the host needed: an argument pattern that nests, such as
  `(= (len (cons $h $t)) ...)` against `(len (cons 7 ()))`, now reports `$h`
  and `$t` at their own positions inside the argument rather than reporting the
  whole argument under one name. The matcher lives in a space of pettagrapher's
  own, `&pettagrapher-analysis`, so the space being drawn is neither queried
  for the match nor written to by it. An answer that is not a step record is
  refused rather than read as "nothing reduces".

  The question itself is MeTTa source, `pettagrapher/analysis.metta`, rather
  than a query assembled in Python: what asking means, why the answer is
  quoted and why a declined candidate answers nothing are written where a
  reader of MeTTa can read them. A wheel ships it beside the module that
  loads it.

- A value the last rewrite CARRIED ON is drawn as a continuation of it. An
  equation's body can leave a value standing inside the next call --
  `(= (f3 $f $n) (if (== $n 0) finish (f4 $f $n)))` puts `$f`'s value in the
  `f4` call before that call is matched at all -- and the step after binds it
  from there. Drawn as two unrelated transfers that reads as the value
  appearing twice; it is now drawn as a hop and then another hop, with the
  place the value was picked up last time redrawn faded so the first arc has
  an origin on screen. Where each value lands is read off the equation's own
  body, never from matching text, and the node being left must be the node the
  earlier binding left, so a value that reached this position some other way
  draws no hop.

- A value the body writes keeps its NODE across the rewrite. Nothing in the
  frame-to-frame pairing could see this on its own: the body is a different
  shape from the call, so every node of it arrived with no predecessor and a
  `+` that was already on screen was discarded and faded back in. The rewrite
  now says which of the body's nodes is the value that was already there, so
  the value travels instead of blinking. Measured over the 238-program corpus,
  the propagation this makes visible went from 16 links to 305.

  The hop is drawn on the GRAPH lane only. Saying two drawings of a value are
  one value needs frame-to-frame reconciliation, and the blocks lane pairs
  glyphs by their structural path, so a value that moved is a different glyph
  to it. Following the position semantically instead was measured and does not
  replace the reconciliation: it recovers 22 of the 305 links, because most
  steps move a value without a rule saying so. The editor's trace lane embeds
  the player, so a hop is on screen there.

- A reduction is drawn one REWRITE at a time. PeTTa's `eval` is a full
  evaluation, so asking it what a term becomes answers what the term finally
  is, and every step in between was off screen: `(compilefib)` went from the
  call to its result in one frame, and `(len (1 2 3))` straight to `3`. The
  step is now read as the match it is, by asking the space for the equations
  of that head and aligning one with the call, so a call, the equation beside
  it, the values moving into its variables and the body replacing the call are
  four frames of the same shape every channel emits. `(fact 3)` draws 31
  states where it drew 6, and the whole of `fib` inside `compilefib` is on
  screen. Minimal MeTTa's `(eval X)` is a single outer rewrite and MeTTaScript
  reads the same step from it; this engine has no such operation, so the match
  is read out of the space instead.

- `let`, `let*` and `chain` show what they bind. A binder matches a pattern
  against a value and hands the body what that match bound, which is the shape
  of an equation firing and is drawn the same way:
  `(let (cons $Head $Tail) (1 2 3 4 5 6) ...)` brings `(cons $Head $Tail)` in
  beside the call and materialises it as `(cons 1 (2 3 4 5 6))`. `let*` expands
  one binding into a `let` per step, which is what the engine compiles it to.
  The engine's own binder does the matching, so PeTTa's list patterns bind here
  too; where each value SAT is a separate claim, and it is stated only when the
  correspondence is positional, because `$Tail` is a term that sits nowhere in
  the tuple at all.

- `(setting evaluation max-inferences)` and `--max-inferences` bound the engine
  steps any one evidence channel may spend on a call. The derivation channel is
  meta-interpreted and searches, so deriving a call that compiles a function
  and then runs it never returned: it sat there with no output and no error,
  which looks exactly like a slow program. It now refuses in a fraction of a
  second and says so, and the drawing is left to the channels that did answer.
  The bound counts inferences rather than seconds, so one program draws the
  same frames on a fast machine and a slow one, and it is not applied to the
  call that decides the answers.

- `pettagrapher.emptied(space)` removes every atom from a space without
  clearing it. `Space.clear` takes the module's compiled state with it:
  clearing `&self` unregistered the engine's own predicates for the rest of the
  PROCESS, so `(get-type let)` raised
  `Unknown procedure: get_type_rule/2` afterwards and every Python `define`
  broke on `py-operator/4`.

- The Blocks lane draws the same boxes the Graph lane draws. A space is a
  labelled dashed container holding its forms; a `hyperpose` call opens a cyan
  container of panes side by side, because its branches are running at the same
  time and a stack would say they took turns; the collapse barrier is the same
  rule. Both lanes now ask one function which box a form belongs in, so they
  cannot answer differently. The Blocks lane used to look a branch cell
  `h3~b0` up in a table keyed `h3`, find nothing, and put every branch of every
  fan in `&self`.

- A Blocks run is laid out ONCE. Every form the run will ever show is given a
  row up front, at the widest and tallest it ever gets, so a form nothing
  touched neither moves nor is redrawn when one appears above it or a
  neighbour grows -- the rule a side-by-side diff uses to keep unchanged lines
  level. `ch01/01-hello.metta` stores `(the-answer 42)` between its two calls,
  and the datum joining the frontier used to push `(+ 2 (* 2 20))` down a row
  and make it animate although nothing had reduced it. Reserving costs little:
  over PeTTa's examples the median program shows 8 forms across a run and 7 at
  once. A call and the branches it becomes share one row, because they are the
  same thing at two moments.

- A container's forms flow down as many columns as the shape wants, the way
  newspaper columns and CSS multi-column layout flow ordered content to fit a
  page, so a program of forty forms is not a strip forty rows tall.


- `pettagrapher serve <directory>` browses a corpus of MeTTa programs in the
  editor's own sidebar. Selecting one loads it into the editor and animates
  it, so browsing a corpus and editing one program are the same surface: the
  frame stepper, both views, the source panel and the GIF export all work on
  whatever is open. Programs are grouped by their directory and filtered by
  name; the open one expands to list every head it offers, and `Alt` with the
  arrow keys walks those heads and then on into the next program, so one
  repeated keypress reviews a whole corpus. Each head remembers what happened
  the last time it was drawn, so browsing accumulates a report of the renderer
  as you watch it. `--examples <directory>` says the same thing when the
  positional argument is a single file to open.

- `/api/trace` takes an optional `head`, the index of the query to animate.
  PeTTa's own corpus holds 1752 heads across 238 programs and only 51 of those
  programs have a single one, so animating the last head alone showed an eighth
  of what the corpus computes.

- A form too small to read stops displacing its neighbours. Below a legibility
  floor of 9% of its box in each direction, and so 0.81% of its area, a form is
  a mark rather than something to read: the call being reduced settles over it
  instead of shoving it aside, and an atom the program produces part way
  through is fitted into a gap in the arrangement instead of extending it, which
  on a settled pair of calls saved 117 units of movement and 46 units of growth.
  Movement is not free: a form that moves carries past where it is going, and
  the room it covers at that peak is part of what the drawing has to fit. Cartography sets minimum dimensions the same way, as an
  area for an areal feature and a separate finer width for a linear one. The
  opening packing still holds room for every form: applying the floor there too
  made one program a quarter smaller, 0.463 to 0.351, because a tight opening
  leaves the next call no slack to reach the middle.

- `pettagrapher.corpus` indexes a directory into examples: a slug, the
  directory it sits in, its own name, and the claim each of its heads makes. A
  program that does not parse, or that only defines, is listed with its reason
  rather than dropped.

### Changed

- The camera frames what each turn holds instead of holding one framing for the
  whole run. The arrangement is still one drawing, so everything the camera
  does is a similarity and nothing moves relative to anything else; what
  changes is how closely the turn is framed. It pulls OUT at once, because
  easing outward would crop, and eases back IN by at most
  `(setting animation camera-release)` per turn, which is a limiter's attack
  and release. `!(fact 4)` crosses between 894 units of width and about 400
  five times in one run; at the shipped 1.06 the camera drifts about 6%
  between those frames rather than snapping 1.61 to 1.11 and back on each of
  them, and opens to 1.46 as the recursion unwinds. A box is now drawn round
  what it HOLDS rather than round the room it was allocated, which is what
  gives the camera something to frame.

- The Blocks lane is framed the same way. It lays the run out once so a form
  keeps its place, and most turns use only part of that layout, so drawing the
  whole stage meant every turn was drawn at the size the busiest one needed:
  the renderer this view comes from frames `!(f 3)` in a 122x78 viewBox round
  one block where this lane drew the whole 800x508 stage. The answer belt is
  drawn outside the camera and holds still, as it already does in the Graph
  lane.

- A program runs in its OWN space rather than in a copy of it, and what a call
  writes is on screen in the frame that answers. `Space.copy()` does not rebind
  `&self`, so a copy split the program in two: its own forms went into the copy
  while everything it addressed to `&self` went into the base, and the drawing
  showed one of them. `!(add-atom &self (parent tom bob))` therefore answered
  `True` over an empty canvas and the atom it added appeared nowhere at all,
  while `!(remove-atom &self X)` left X on screen after the program had removed
  it. Isolation was never the copy's doing anyway -- `reduction.isolated`
  photographs every space on the way in and puts it back on the way out -- so
  the copy is gone. `!(add-reduct &self (result (+ 1 2)))` now shows
  `(result 3)`, the argument reduced, sitting in `&self`.

- The equation being applied is drawn BESIDE the call rather than over it. A
  binding is a relation between two terms -- the value sat in the call and the
  variable sits in the equation -- and drawing the equation in the call's own
  place left the call off screen for exactly the three frames whose subject is
  where its values went. Every token then appeared at a coordinate that had
  held the argument two frames earlier and by then held nothing: 582 of the
  corpus's 720 arrows started that way, in neither the frame that drew them
  nor the frame before. Both ends of an arrow now belong to the frame that
  draws it, which also retires the screen-coordinate round trip the old origin
  needed. A goal and the clause heads it calls are aligned the same way in
  Logichart's Prolog diagrams (<https://arxiv.org/abs/0903.2207>).

- A binding belongs to the equation it fills. `(coin)` matches
  `(= (coin) Heads)` and `(= (coin) Tails)` at once, both are drawn, and each
  keeps its own context; one flat list of contexts with one set of destination
  cells would have fired every context into every hole on screen.
  `ReductionFrame.binding_sets` is replaced by `ReductionFrame.matches`, and a
  frame's `substitutions` in the payload is now a list of
  `{from, into, bindings}` groups naming the two cells each context moves
  between.

- A nested call's binding leaves its own argument. `(fact 2)` inside
  `(* 3 (fact 2))` binds `$n` to the 2 at position [2, 1]; the match records
  [1], which is where the value sits in the CALL, so the enclosing term's own
  path to that call is prefixed. Without it the arrow left the 3.

- A term reduces one visible step at a time even when the derivation channel
  proves nothing about it. PeTTa's derivation does not evaluate a builtin's
  arguments first and reports `(+ 2 (* 2 20))` as
  `(Error ... "+ expects two numbers")`, so that call went straight to 42 and
  never drew `(+ 2 40)` -- the only arithmetic the program does. Every path now
  walks the same way, asking the engine what the innermost reducible position
  becomes. `syntheticBoundary` now reports what the drawing IS, only the query
  and its answer, rather than which channel supplied it.

- The browser eases the Blocks transition on the same curve the GIF does. The
  export sampled `progressCurve` for the morph and `settleCurve` for the
  travel, as the renderer this view comes from eases `k / perStep`; the browser
  handed `interpolateBlocks` the raw elapsed fraction, so one reduction glided
  in the export and slid linearly on screen. One sampler now reads every named
  curve in both lanes, and the browser's `interpolateBlockRegions` takes
  presence and movement as separate amounts the way Python's already does,
  because a settle law overshoots and must not set an opacity.
  `tests/test_graph_parity.py` runs the renderer's own `interpolate`, sliced
  out of its built bundle, against `blocks.interpolate` and finds them
  identical; the test skips without that checkout.

- `interpolateSubstitutions` and `fanoutTokens` are one text emitted into both
  shipped browser scripts, parameterised on the motion policy and on whether
  the source token is morphed out of its node. The three GIF lanes take one
  `raster.Pacing` record instead of eleven parameters written out at six
  places, and `ProgressCurve` and `SettleCurve` share the reading they had
  copied. `jscpd` reports no clones in the package.

- The browser is given the Blocks placement rather than deciding it again. One
  record per turn travels with the trace: the stage, the scale, where each form
  goes and what boxes are round them; what is left in the browser is drawing
  one block from one atom. Deciding it twice is what let the two renderers
  disagree, and every one of those disagreements is now closed: the GIF named a
  block by its program slot while the browser named it by its POSITION, so the
  identity bug the GIF was fixed for was still live in the editor; the two
  wrote different key grammars (`b:[h2,2,0]` against `b:h2.2.0`) and the
  browser's reader turned every component into a number, so a slot name came
  back as NaN; the browser measured text in JavaScript string length and never
  applied the 48-unit limit, so a long atom drew at full width in one lane and
  shortened in the other; and the browser drew `collapse` as an unlabelled 8px
  bar where Python draws the word. `tests/test_graph_parity.py` now runs both
  versions of the block builder and compares them.

- A block key percent-encodes its components. A slot names a stored atom by its
  own text, so `(f a, b)` holds the separator the key is joined with;
  substituting a semicolon is not injective, and `(f a, b)` and `(f a; b)`
  became one key and therefore one block.

- A `collapse` is drawn by the GATHERING itself: its alternatives stand apart
  as their own terms and then become the members of a single one, so a stack
  becomes a row. Both of its phases used to hold the collected term already, so
  nothing changed between them, and a labelled horizontal rule was swept across
  the picture to say what had happened instead of showing it. The rule, the
  `rule` region style and the whole `pettagrapher.join` module go with it.

- The block transition is the one the view is ported from, in four rules and no
  more: a primitive in both frames morphs, a glyph that moved glides from where
  it was when its text is unique on both sides, a primitive in only one frame
  fades, and a pair that cannot flow into each other crosses over. That
  replaced axis-at-a-time motion, separate content and topology windows,
  distance-weighted opacity and growth out of a collapsed anchor -- and with
  them `BlockMotion`, `DEFAULT_BLOCK_MOTION`, the `block_motion` setting and
  the eight `(setting blocks ...)` equations, none of which configures anything
  that still exists. The transition now takes its timing from
  `animation-progress` and `morph-ms` like everything else.
  `tests/test_graph_parity.py` runs the Python and the browser version of it
  against each other.

- A binding comes from WHERE IT SAT in the call. Unification is positional, so
  a binding now carries the path the value occupied and the renderer looks the
  node up instead of searching for one that carries the same text. A node with
  equal text is a different value spelled the same way, and there is no
  fallback point: a binding whose argument is not on screen draws no arrow,
  because an arrow from an invented place claims a propagation the run never
  performed. `Binding` is now `(name, value, path)`, and every graph node
  states the position of its atom, which the drawing cannot be read off --
  `(pick 5)` draws as one node `pick` with one child `5`, so the child at atom
  index 1 is drawn at position 0.

- A binding lands only in the call that is REDUCING. If a value is arriving in
  a hole then that hole is part of what is happening, so a hole anywhere else
  is not one of its destinations however it is spelled. Every node whose text
  matched the variable used to be a destination, so a program whose equations
  share variable names fired a token into each of them: on
  `ch05/06-specializecyclic.metta`, whose five equations all bind `$a` and
  `$b`, 79 of 100 tokens flew into stored equations that are drawn receded
  precisely because they are not the call being reduced. Fixed in the shared
  geometry both lanes use and in the editor's own block lane, which decides its
  own token targets.

- The editor rests on the WHOLE stage, and a gesture that moves the camera
  returns there. This is where the minimum-zoom analogy stops: a plain drawing
  can be shown at its own size and panned, but this stage carries furniture
  that has to stay on screen -- the answer belt along its bottom, and each
  space's name along the top of its box -- and any resting zoom above 1 crops
  exactly those two edges. On `ch05/06-specializecyclic.metta` a rest of 1.34
  put the scene's top 79 pixels above the panel and took the whole belt with
  the bottom. Everything drawn on the stage is now pinned to be inside it, so a
  fit is enough.

- `(setting output min-scale)` and `(setting output max-stage-growth)` are
  readable from `&mettagrapher`, so a program can say how large its own drawing
  insists on being. Both reached the command line and `GrapherSettings` without
  reaching the one place a program configures its own rendering.

- The graph node floor is the size a node is DESIGNED at rather than three
  quarters of it, and the stage may grow four times rather than two and a half
  to reach it. At 2.5 the tenth percentile stayed at 0.886 however high the
  floor was set, because the growth ran out first; half the corpus now draws at
  exactly its designed size.

- A corroborating evidence channel that refuses costs DETAIL, not the call.
  `Space.eval` decides the answers; the trace and the derivation explain a run
  that has already answered, so one of them refusing now leaves the labelled
  query-to-answer boundary the documentation already promised, and the reason
  travels with the drawing. `ch22.../04-matespace2.metta` answers in 6.6s and
  its trace exceeds 100000 events in 1.8s; it was unrenderable for want of
  evidence about an answer that was already in hand.

- A call that answers NOTHING is drawn rather than refused. A match that finds
  nothing, and a call whose console input never arrives, both reduce to no
  results; that is `(empty)` and it is what the engine reports.
  `ch22.../06-greedy_chess.metta` reported "execution failed" for a program
  that ran fine and simply had nothing to say without a terminal.

- Play runs the PROGRAM. A program is a sequence of calls, so each `!` call
  reduces in turn, in source order, each seeing what the calls before it left
  behind, exactly as `Space.run` groups one answer per directive. Animating
  only the last call showed an eighth of what PeTTa's own corpus computes.
  Naming a head still animates that one call, which is what the corpus browser
  asks for when a single head is selected.

- Every drawn frame is the whole program, and only the call being reduced
  changes. The calls that have not run yet stay where they are, each keeping a
  horizontal slot as wide as the widest it ever gets, so a call that shrinks
  never drags its neighbours. Frames used to hold the traced call alone, and
  because a head was numbered by its position, the player paired the first
  call's nodes with the third call's and morphed `+` into `*` across the
  canvas. A head is now named by the program slot it came from.

- A settled answer comes off the line into an ANSWER BELT along the bottom of
  the frame, travelling there from the call it came out of, and the call
  leaves the program. The steps a call passes through on the way are
  reductions, not results, and never land. The belt shows the answers that fit
  the viewport, newest last, and says how many scrolled off, so a program that
  answers a bajillion times shows a sliding window rather than an unreadable
  row. A hyperpose call splits the belt the same number of ways the fan above
  it splits; a lane is the order a completion was OBSERVED in, because PeTTa's
  public trace carries no branch identity and the belt does not invent one.

- The Blocks lane draws the same atomspace boxes, collapse rule and answer belt
  as the Graph lane, and its collapse behaves the same way too: the rule sweeps
  across the blocks rather than the blocks moving across the rule. Moving them
  cost the whole drawing, because a tree that travels its own height needs a
  box twice as tall as the program to hold both phases, every frame is then
  drawn into that box, and the belt underneath ends up a screen away from the
  blocks it belongs to. Measured on `ch02/04-the-whole-program.metta`: a
  760-wide rendering was 1884 tall to hold 850 of blocks, and is now 1005. The
  block morph geometry is unchanged.

- The call being reduced is the largest thing on screen. A call waiting its
  turn is smaller and the program's data and definitions smaller still, so the
  eye lands on the step that is happening. A form is laid out AT its size
  rather than laid out full size and shrunk, because shrinking a layout shrinks
  the gaps in it too: two labels ended up six pixels apart and read as one
  word. Each slot is reserved at its full size, so a call grows into room
  already held for it and nothing beside it moves.

- The camera does not move at all. Every form is placed in stage coordinates,
  the boxes drawn around them divide the stage between them, and each box's
  contents are scaled to fill it, so there is nothing left for a camera to fit.
  Fitting one anyway is what made the picture dance: a camera fitted per frame
  rescaled whenever the frame's contents changed, and fitting it per call still
  left a collapse frame, which moves its call across a barrier and so doubles
  the height it occupies, rescaling twice more. Measured on
  `ch02/04-the-whole-program.metta`, the scale swung between 0.236 and 0.567
  across six of its twenty-four transitions, so the whole drawing shrank to two
  fifths and grew back on the way past every collapse. It is now one fixed
  scale for the whole run.

- A node reserves its own width in the tidy layout. MeTTaLingo's layout centres
  a node between its children and spends width only on leaves, so a node WIDER
  than the subtree under it hung over whatever sat beside it. Drawing a
  program's forms side by side made that visible: `descendants-of` overlapped
  `children-of`, and one corpus program had 140 sibling overlaps across 25
  frames, now none. This is a deliberate divergence from the pinned upstream
  geometry, and the parity test says so and pins the property instead.

- The opening arrangement is SOLVED rather than heaped. Placing a program's
  forms so they can be drawn as large as possible is two-dimensional packing,
  which is NP-hard and which constraint solvers are good at, so pettagrapher
  now states it to CP-SAT: one interval variable per form per axis, one
  `no_overlap_2d`, and an objective that minimises the bounding box measured
  against the stage's own aspect, with the call being reduced kept in the
  middle. A greedy contact-point placement is handed in as a hint, so the
  solver starts from a feasible answer and spends its whole budget improving
  it, and a program too large to solve still gets the greedy answer instead of
  nothing. Measured over three real arrangements, the forms are drawn 46% and
  23% larger on two of them and the third is bound by its own area; eight forms
  are packed provably optimally in 8 milliseconds. The budget is deterministic
  time rather than wall time, and the solver runs single-threaded from a fixed
  seed, so the same program packs the same way on a fast machine and a slow
  one. This adds `ortools` as a dependency.

- Every turn after the first MOVES AS LITTLE AS IT CAN. The call now reducing
  goes to the middle of its space and pushes whatever is in its way; nothing
  else moves. That is a quadratic program -- minimise the weighted sum of
  squared displacements subject to the forms not overlapping -- and it is
  solved exactly, by a port of the VPSC algorithm (Dwyer, Marriott and Stuckey,
  "Fast Node Overlap Removal", Graph Drawing 2005) that WebCola's
  `removeOverlaps` also implements. The call being reduced carries a weight
  large enough that it is the immovable one, so the displacement is spent
  entirely on its neighbours. A move too small to be worth making is dropped,
  in proportion to the form's own size, because twenty forms each drifting four
  units reads as the whole program rearranging when nothing rearranged.
  Measured on `ch02/04-the-whole-program.metta`: on one turn 148 of the 151
  units moved are the call that took the middle, and five of six forms do not
  move at all.

- Opening a program from the corpus browser RUNS it. Selecting one of its
  heads narrows to that call.

- A SPACE is drawn as a dashed box with its name on it, and the forms that
  live in it are inside. A program that binds a second space gets a second box,
  and the stage is divided between them by a squarified treemap weighted by
  what each holds. The field behind the calls is read from every space the
  program has rather than from `&self` alone, which used to draw nothing at all
  for a program whose content is elsewhere: `ch19-spaces-backed-by-anything`
  leaves `&self` empty and puts all nine of its atoms in `&family-parent` and
  `&family-child`. A space is named as the program names it, so a program
  reduced in a copy of `&self` is still labelled `&self` rather than with the
  engine's `&pyspace_1` handle, which changed every time the same program was
  drawn.

- The call being reduced holds the middle of its space, and the program's data
  and definitions settle around it. Nothing rewrites a stored atom, so it must
  not move; it is not the thing to look at either, so it must not hold the
  centre. `(the-answer 42)` sitting in the middle of the frame took the
  attention of a step that never touched it. Those forms are sunk toward the
  canvas, the way the field behind a diagram recedes rather than being cut
  away, and a call still waiting brightens as its own turn approaches, so a
  program reads as something about to happen.

- A hyperpose call SPLITS THE SCREEN, one framed pane per branch, the way one
  screen is divided between two players. Its branches run at the same time, and
  a shared box or a single row would say they were taking turns. The panes are
  an equal grid, chosen to have no empty cell and to be shaped like what goes
  in them, because a branch is a claim on attention equal to its siblings':
  dividing the room by content instead gives equal branches equal AREA in
  unequal shapes, and six identical branches came out in a 115 by 354 box and a
  248 by 168 one.

- Boxes are a containment TREE rather than a flat list. A hyperpose happens
  inside the space its call belongs to, so its panes are carved out of that
  space's room by the same rule that divides the stage between two spaces, all
  the way down. Two boxes that are never on screen together take no room from
  each other, which matters because a call and the branches it becomes are the
  same thing at two moments: side by side they reserved the same content twice,
  and a six way fan was left a third of the stage with the rest empty in the
  only frames it is drawn in, its branches at 0.014 scale. A box also draws
  nothing on a turn where it holds nothing.

- A call's branches, its answers, and the call itself are named apart. They
  were one name, so the cell holding the first branch also held the whole
  `(collapse (hyperpose ...))` term and reserved room for the larger of the
  two, and a lone arriving completion placed as a seventh thing beside six
  branches.

- The collapse barrier is a grey horizontal RULE, and it sweeps down across the
  term rather than the term sliding past it. It is not an atom, no rule of the
  language produced it, and drawing it as a node put it through the outline
  sampler, which cannot describe a bar a thousand units wide and eight tall: it
  came out as a cyan lens lying across the middle of the program. `collapse`
  itself is now drawn as the dual of `hyperpose` and at the same size as every
  other atom; as a bar it was eight units tall with its own name at font-size 9
  spilling out of both ends.

- The answer belt has a budget. One lane is 15.5% of the stage, which is what a
  sequential program costs; six lanes at the full lane height wanted 49.5%, so
  half the picture went to the answers rather than to the program that produced
  them. The belt is now capped at 36% of the stage: lanes are squeezed first,
  with the answer text shrinking alongside them rather than being clipped by
  them, and only when the text would drop below 8 point are the extra lanes
  left out, with a note, exactly as items that scroll off the back already are.
  An answer whose lane is not drawn still lands on the belt. A single lane is
  untouched.

- A form MOVES like it has give in it. How far a form has travelled between two
  frames is now a separate law from how the rest of a step is timed, and that
  law is allowed to overshoot: the default is the step response of a spring
  damped to 0.65 of critical, which passes its destination by 4.7% two thirds
  of the way through and settles back. A program replaces it by defining
  `(= (animation-settle $t) ...)` beside `animation-progress`. Opacity, colour
  and shape keep the monotone progress law, because overshooting any of those
  means nothing. The room a form needs to overshoot into is reserved from how
  far anything in that box actually travels, so a picture where nothing moves
  pays nothing and one form on a two-space program is no longer clipped 4.18
  units by the edge of the stage.

- Neither default timing law crosses into the engine any more. A program that
  writes `(= (animation-progress $t) ...)` or `(= (animation-settle $t) ...)`
  is stating policy, so reading it means evaluating it; the DEFAULTS are
  arithmetic with no program in them, and computing them used to copy the
  space, store equations and evaluate them sixty-five times each to arrive at
  numbers Python already had. Reading the settings now costs 0.004 ms rather
  than 6.08 ms, and every render did it twice.

- One call refusing no longer ends the program. It comes off the line with
  nothing, its reason travels with the trace, and the calls after it still run.
  A program whose every call refuses still raises, because there is nothing to
  draw.

- A form that writes to the grapher's configuration space is a directive, not a
  call: it says how to draw rather than what to compute. It runs once as setup
  and is never animated. `serialize.query_indexes` is the one place that
  decides, because a head is addressed by its number and the browser listing a
  program's heads and the server resolving that number must read one list.

- The trace policy is re-read as a program runs, so a program that writes its
  own `max-steps` or output size configures the calls that follow the line that
  wrote it. It was read once before the program ran, so a program could not
  configure itself at all.

- A head that is an assertion animates the computation the assertion is about.
  225 of PeTTa's 236 example programs end in `!(test <form> <expected>)`, and
  the corpus README says outright that "the form on the left is the program and
  the value on the right is the claim", so drawing the wrapper drew the
  comparison and hid the program. `!(test (fact 5) 120)` now draws `(fact 5)`,
  and the status line names what was drawn.

- An earlier `!` line that raises is reported beside the trace instead of
  ending it. A whole chapter of PeTTa's corpus is about refusals, and a program
  whose third check deliberately fails is still a program whose last head is
  worth watching. The order is unchanged: everything before the chosen head
  still runs, in source order.

- One engine call inside a served request is bounded, 30 seconds by default and
  settable with `serve(call_seconds=...)`. A corpus holds programs that do not
  terminate, and browsing one of them now costs that request rather than the
  server. The bound is the engine's own because the worker runs inside the
  shared SWI runtime and cannot be interrupted from outside.

- `pettagrapher gallery` writes editor pages rather than bare reduction pages,
  so a gallery page opened from disk is the same surface the served editor is,
  playable and steppable without a server. Evaluating a change still needs one.

- The head rule lives in one place. `serialize.query_indexes` decides which
  forms a program runs and `serialize.prepare_source_query` loads everything
  before the chosen one; the server, the corpus index, the direct renderers and
  the static gallery all read it there. There were three copies, and a browser
  that numbers a program's heads cannot afford two rules that disagree.

### Fixed

- The equation a call is MATCHING is drawn in a box of its own, solid where the
  space and hyperpose boxes are dashed. A space and a fan are memberships; this
  is the one thing on screen that is not part of the program's own data, and it
  is now shaped to say so. A box holding nothing this turn is no longer drawn
  at all: it used to be left at the room it was allocated, which put an empty
  outline the size of a whole allocation on screen before the rule arrived.

- `(setting output pack-effort)` bounds the packer's search. The arrangement
  that draws the forms largest is a two-dimensional packing, which CP-SAT
  searches; the search is ANYTIME and the greedy contact-point placement is
  hinted into it, so a smaller budget costs how large the drawing is and never
  the drawing itself, and 0 takes the greedy answer. It is measured in
  DETERMINISTIC time rather than seconds, so the same program packs the same
  way on a fast machine and a slow one. The budget was already there and fixed
  at 2.0; it is now a setting, and it is the whole of what the layout may
  spend: over PeTTa's corpus a program places its boxes in milliseconds and
  only a crowded box ever reaches the bound.

- `(setting animation drift)` says how much a form that is NOT the call being
  reduced moves once a neighbour arrives or leaves. Everything drifts: the call
  that is reducing goes to the middle of its box, and everything else is drawn
  gently toward the middle of what is on screen, so the gap a call leaves when
  it answers closes over the turns that follow instead of standing open for the
  rest of the run. It is one step of a damped physical system per turn --
  gravity toward the middle, integrated into a velocity that decays, with the
  separation constraints holding it off -- so the movement cools to a stop when
  nothing is changing and reheats when something arrives or leaves. The SIZES
  are not touched: a form nothing rewrote is never redrawn at a different size.
  0 holds everything still and moves only what the active call lands on.

- A box holding one small form stops taking a column the height of the
  drawing. The stage was divided between the boxes by a squarified treemap,
  and a treemap FILLS the rectangle it is given: with two boxes of very
  different size the small one gets a sliver, so `ch16/01-event_catalog.metta`
  drew `&native-events` at 90x1470 around content 33x61 and stood it 524 units
  clear of `&metta` with nothing in between. Each box is now packed at the
  room its contents come to and the packing is stretched to fill the stage by
  one shared factor, which keeps the boxes in proportion to each other. The
  boxes then STAND next to what they draw rather than next to what they were
  given: a box is drawn round its contents, so a box using four fifths of its
  room left a fifth of empty room against its neighbour, and the gaps added up.
  Over PeTTa's corpus the boxes went from 40% of the area they span to 59%, and
  the drawing came out 3.9% larger rather than smaller.

- A public trace call is drawn inside the calls it is nested in. PeTTa's trace
  carries a nesting depth and no enclosing term, so a nested call cannot be
  spliced into the term it sits in; what it can be drawn as is one of the calls
  that are open at that moment. Drawing each event alone put the whole `fib`
  recursion of `ch20/01-callquoteevalreduce.metta` through one unconnected
  node, which flickered `(fib 5)` to `1` to `0` to `2` to `3` to `5` with
  nothing on screen to say where any of it came from.

- Two alternatives of one call are two cells. `(coin)` widening to `Heads` and
  `Tails` gave both heads the same cell name and drew them as the same node
  key, so one of the two answers was not on screen.

- A space handle no longer heads an expression. A space, a stream and a state
  cell are runtime objects a program passes around rather than functions it
  applies, and reading a `value` off one raised
  `'metta._space.Space' object has no attribute 'value'` on every program that
  puts a space in an expression.

- A step budget CUTS the explanation and says why, instead of refusing the
  call. A rewrite-by-rewrite drawing runs past 300 states on a recursive
  program, and fifteen of PeTTa's 238 corpus programs stopped being drawn at
  all. The last frame is still the engine's own answer.

- A program runs in a space of its own, and the analysis puts back what it
  writes. Each channel runs inside an engine transaction that is rolled back,
  so a program that compiles a function sees the equation it just wrote for the
  rest of that walk and nothing of it survives the call; `&self` inside a
  compiled equation body resolves to the engine's ROOT space, and a peano
  program was leaving 5000 atoms there. The scratch is a space this library
  owns and never returns to the engine's anonymous pool, because a space that
  takes a pooled name back could answer a query twice.

- Drawing a long run is no longer quadratic in its length. The colour a moving
  value is landing in was found by searching every later frame for every node,
  which is 4.4 million comparisons on a 305-frame program and 35 of the 43
  seconds it took to draw; it is read in one backward pass. With the engine
  work that went with it, `ch22/05-fibadd.metta` draws in 2.2 seconds where it
  took 43, and `ch18/01-scale.metta` walks in 3.7 where it took 20.

- The picture is no longer scaled to room nothing uses. The drawing is fitted
  to the widest and tallest the whole run ever gets, and the arrangement was
  escaping the room its opening packing needed, so every frame was shrunk to
  hold a moment that overflowed. The call being reduced was sent to the exact
  middle whether or not there was room and shoved its neighbours through the
  walls; it now comes as far as the room allows, which is always possible
  because the opening packed a superset of the same forms inside those walls.
  The walls were only reached through overlap removal, so a form once outside
  was never brought back; staying inside them is now part of what the solver
  must achieve before it stops. And a pair landing a fraction under the gap it
  asked for, which is ordinary rounding from a packer working in whole units,
  was treated as an overlap: closing a 0.24-unit shortfall produced an
  arrangement 64.9 units outside the walls. `ch08/04-curry.metta` settled 182
  units outside its room and was drawn at 0.287; it now stays inside.

  Room is reserved for a form before it appears, as it already was before it
  grows. The opening packs the turn on screen, and when a later arrival cannot
  fit beside it the box is packed again for everything it will ever hold, with
  whichever draws larger kept. Neither rule wins everywhere: packing everything
  up front spreads the opening to hold forms nobody can see yet, which costs
  `ch02/04-the-whole-program.metta` 0.818 against 0.716, while packing only the
  first turn costs `ch09/12-types_dependent.metta` 0.793 against 0.534. The
  second packing is computed only for a box that burst.

  The room a moving form needs is measured rather than reserved, for the same
  reason. A form that moves overshoots its destination and comes back, so the
  room it needs is the room it covers at that peak; the peak is now computed
  and included in what the drawing is fitted to, where before all four sides
  were padded by the furthest any one form travelled, charging a form that
  never moves for another's journey and charging both ends of both axes for a
  journey that only goes one way. Taken together, `ch08/04-curry.metta` is drawn
  at 0.447 where it was drawn at 0.332.

- Measured together over PeTTa's examples, the fixes below draw 106 of the 183
  programs whose layout is stable larger and none of them smaller, a median of
  1.218x and 48 of them by a quarter or more, while the total distance anything
  moves over a run falls by 24.1%.

- A block is named by its program slot rather than by its position, so a form
  nothing happened to holds still. `ch01/01-hello.metta` stores
  `(the-answer 42)`, which is data and never reduces; it joins the frontier part
  way through the run and pushed `(+ 2 (* 2 20))` from the first row to the
  second. Named by position, every block below the arrival was seen as a
  different block holding different content, so an untouched form blanked out
  and came back and the arriving one crossfaded with whatever had been sitting
  in its row. A position is not an identity.

- Blocks cross over again. What is leaving fades for the whole of a transition
  and what is arriving fades in over the same span, so the two share the middle.
  They had been made to take turns -- content left in the first quarter and
  arrived in the last -- which left the middle half of every transition with the
  old content gone, the new content not yet there and only the outer container
  still drawn. `content_exit_end` and `content_enter_start` say which it is and
  may now overlap, which is what a crossfade is; requiring the exit to finish
  before the entry began is what forbade it. A block that keeps its place and
  changes what it says is drawn as two layers now, the old one under `key:x`
  beside the new one, because a single primitive can only swap its own text:
  the old content faded out over the whole transition and the new one appeared
  at the end rather than arriving. Topology keeps its crossover at the midpoint,
  because replacing one shape with another needs a moment where it happens
  rather than a span.

- A node is never drawn smaller than it can be read at. The floor is 0.75 of a
  node's designed size, which is 9px text, and a drawing that cannot fit its box
  at that size is magnified onto a larger stage rather than shrunk to fit, up to
  two and a half times the stage per axis. Over PeTTa's examples it lifts 105 of
  196 programs, half of which need no more than 1.08 times the stage. A quarter
  of them used to be drawn at 0.42 or less and one in twenty at 0.042, which is
  half a pixel of text. Both limits are arguments: `--min-scale` and
  `--max-stage-growth` on `gif` and `serve`, `min_scale`/`max_growth` on
  `arrange` and `reduction_svgs`, and `min_scale`/`max_stage_growth` on
  `GrapherSettings`, which rejects a floor above the zoom cap or a growth limit
  below one rather than quietly doing nothing. A graph GIF grows with the stage,
  so the requested `--width` is the width of the nominal stage.

- A binding token is drawn at the size of the trees it moves between. It was a
  fixed 22-unit pill with 12px text whatever the graph around it was scaled to,
  so on a program drawn at 0.386 a binding was nearly three times the height of
  the nodes it was travelling between. The value on the record is now cut to the
  same limit as a node's label as well, because a binding finds the node it came
  from by comparing text and would otherwise match nothing.

- The playback buttons no longer disappear on a program with long source. The
  studio's grid gave the drawing area a row smaller than the drawing area asked
  for, so it overflowed the row and, being positioned, painted over the
  transport bar underneath: Play and Prev vanished and Next survived only
  because it sat past the drawing. It showed up on heavy programs because the
  source panel is sized from the program and left the studio at its own floor.
  Every row that can give way is now `minmax(0, ...)` and the items in those
  rows carry no floor of their own, so the rows that cannot give way keep their
  room in any window.

- The horizontal line across the picture was a node. An atom is drawn in a box
  measured from its text with no upper bound, so a long string became a box
  wider than the stage: PeTTa's examples hold one of 1301 characters, which is
  9119 units against a stage of 800, and one program's arrangement came out
  1194 wide inside a 782 box. Drawn at that scale it is not read as text, it is
  read as a line, and everything else in the program is shrunk to make room for
  it. A label is now cut to 48 units of text, elided in the middle so a quoted
  string keeps both of its quotes, which leaves 99% of the corpus's atoms
  untouched. The full text stays on the node, which is what the editor writes
  back out.

  Every surface that measures text is cut by the same rule, because they all
  draw the same program: the answer belt, which drops items until they fit but
  cannot drop the last one; block boxes, where a 290-character atom was a block
  2900 units wide; the binding tokens, which find their source node by
  comparing their text against that node's and so have to be cut with it; and
  the editor, which sizes nodes itself in the browser and now runs the same
  limit and the same UTF-16 measurement, where it had been counting code points
  and disagreeing with the renderer about anything outside the basic plane.

- The corpus gallery names a native crash instead of a number. The engine
  segfaulted part way through a corpus walk, on a program that renders
  perfectly on its own, and the entry read `the renderer exited -11`, which
  looks like a program the tool cannot draw rather than the engine dying
  underneath it. A renderer killed by a signal now reports
  `the engine crashed: Segmentation fault`.

- The `!` query marker survives the editor. A program's meaning turns on it:
  one that marks anything runs only what it marked and loads the rest. The
  editor's parser consumed the marker and its writer never emitted one, so
  loading a program and playing it turned every query into a stored atom and
  stopped the earlier `!` lines from running at all. The marker now rides the
  head node, through JSON and source in both the Python and browser halves, and
  the graph draws it beside the head that carries it. It goes quiet while the
  node has a parent and speaks again if editing makes it a head.

- Working out what to draw no longer leaves anything behind. `Space.copy()`
  isolates `&self`, but a query that writes to a NAMED space writes to the one
  space every copy shares, and deciding what to draw runs the query four times:
  to answer it, to trace it, to derive it, and to probe its successors. A
  program that configured itself by writing a setting into a configuration
  space therefore wrote that setting four times, and reading it back refused
  because a setting must have exactly one value. The whole analysis now runs
  inside `Space.speculative()`.

- No pass pairs a node of one top-level form with a node of another. A program's
  forms are independent, and both the alignment that assigns identities and the
  matcher that morphs between frames were pairing on text and role alone: a
  call's answer `42` claimed the key of the unrelated atom `(the-answer 42)`,
  so the answer flew out of that atom and the atom faded back in beside the
  call as something new. Every node now states the form it belongs to, and a
  head is named by its program slot rather than by its position, so a call that
  finishes and leaves does not rename the calls after it.

- A subterm that still holds variables is no longer evaluated while working out
  what to draw. The visual walk reads a rule body BEFORE substitution, so on a
  backward chainer it reached `(prove $k (: $x $a))` with every argument
  unbound, which asks the chainer to prove anything and never returns. The
  completed run never evaluated that term. An engine refusal now answers "no
  successor" as well, while a time limit, inference limit or interrupt still
  propagates, because a run that was cut short is not a term that does not
  reduce.

- Bindings follow PeTTa's published surface: `unify` answers a mapping keyed by
  the variable rather than by its name, and `Atom.vars` answers the variables
  themselves. The hand-rolled substitution walk is gone in favour of
  `Atom.subs`.

- The first `/api/trace` after `pettagrapher serve` started no longer fails
  with `-: - ran backwards with more than one unknown`. PeTTa's Python
  binding named a wire variable from its printed form, which SWI derives from
  a stack offset that a collection moves, so one equation variable could
  cross under two names; the reduction analysis then bound the call through
  one of them and evaluated a body still holding the other. The binding now
  names by first occurrence (`extensions/python/metta/shim.pl`, a change in
  PyPeTTa1 rather than here), and this analysis realigns a split instance
  against the equation stored in the space before binding, so a malformed
  instance is repaired rather than evaluated whatever the runtime hands back.

- Choosing among candidate successors treats an evaluation the engine
  declines as "not this candidate" instead of ending the trace. The answers
  still come only from `Space.eval`, which continues to raise.

- A reduction step no longer tears the graph apart in the middle of the
  transition. A node's key was its PATH, so lifting a subtree renamed
  everything inside it: `(if True (* 3 ...) 1)` reducing to `(* 3 ...)` moved
  the branch from `h0.1` to `h0`, and the player, which pairs frames by key,
  then morphed `if` into `*`, `True` into `3` and `*` into `fact`. Halfway
  through it drew `True` hanging off `*` with a numeral adrift. A key is now
  an identity a node keeps while it survives, each frame is aligned to the one
  before it, and hierarchy is read from a parent link each node states rather
  than from the spelling of its key. The only pairing that crosses a text
  change is a hole being filled, which is the substitution itself.

- A step now reads as a rewrite rather than a cross-fade. Taking the step as
  a span `L <- K -> R`, `K` is what the rule keeps, `L \ K` is deleted and
  `R \ K` is added; a rewrite never mutates a node, so morphing one into
  another states something the semantics does not. `K` holds still, `L \ K`
  is consumed at the gluing point, and `R \ K` is now PRODUCED from that same
  point: an arriving node opens from a dot where the redex stood and grows
  into its place, instead of fading up already at its destination. That is
  what a card flip reaches for when it swaps faces, without the moment at
  ninety degrees where a flip shows nothing at all. The GIF renderer and the
  hosted player carry the same motion, and a test runs the player's own
  function against the Python one rather than comparing them by eye.

- A node that leaves collapses into whatever replaced it. A frame records,
  for each node it is about to lose, the node it merges into, so a discarded
  `if` together with its condition and unused arm travel into the branch that
  survived instead of fading where they stand, and a redex like `(- 3 1)`
  collapses into the `2` it answered.

- A substitution now lands without the graph settling around it. A node's
  width is a fixed-width formula with a 24 pixel floor, so `$a` packs two
  pixels wider than the `3` that replaces it; laid out frame by frame, every
  node in `(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))` drifted left
  as the binding materialized. Consecutive frames carrying the same nodes now
  share one reserved width per node, so the slot a value lands in is already
  that value's size and nothing moves. Frames whose shape genuinely changes
  still lay out on their own. Both the hosted player and the direct GIF read
  the same geometry, so both are fixed at once.

### Changed

- Animation pacing is now a PeTTa policy rather than a hard-coded renderer
  function. A local `(animation-progress $t)` equation in `&mettagrapher` may
  call other equations or be authored with `@Space.define`. Pettagrapher calls
  it through the bound function namespace, validates one finite monotone curve,
  and compiles 65 samples into every self-contained page and direct GIF job.
  Graph, Blocks, substitutions, hosted playback, and GIF export therefore use
  the same engine-defined law without requiring an evaluator during playback.
  The default smootherstep is itself installed as a Python-authored PeTTa
  equation on a disposable space copy.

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
  PeTTa answers remain authoritative. A selected firing equation becomes a
  visual runtime expression with its function head, left-hand side, and body;
  an extra frame moves each bound value into every matching hole, the following
  frame materializes the bound equation, and the equation shell then gives way
  to its body. These are explanatory visual states, not added PeTTa reductions.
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
  A travelling token uses the bound Atom role's normal dark node text in Graph
  and its semantic glyph color and typography in Blocks, while retaining the
  destination container background.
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
  pending frame. Changed descendants now retain a distance-weighted opacity
  transition while moving or reshaping. Short travel follows a fade-first curve;
  long travel keeps the shape visible longer so its orthogonal movement reads.
  Stable keyed descendants do not fade. `(setting blocks axis-order)`, `(setting
  blocks axis-split)`, `(setting blocks content-exit-end)`, `(setting blocks
  content-enter-start)`, `(setting blocks topology-exit-end)`, and `(setting
  blocks topology-enter-start)` configure the axis, content, and contour handoff
  schedules. `(setting blocks fade-distance)` and `(setting blocks fade-power)`
  configure the exponential distance weighting and complementary opacity curves.
  A single smootherstep clock now paces both legs of an orthogonal route. The
  axis split changes direction without restarting acceleration, removing the
  repeated slow-fast-stop cadence caused by the former double easing.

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
