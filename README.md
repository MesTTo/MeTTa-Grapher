# pettagrapher

MeTTa structure, editing, and reductions through the `metta` library's
public surface. A program can be edited as the connected node graph from
MeTTaLingo or as nested blocks. Both views read and write the same atom
graph. Imported graph nodes retain their PeTTa Atom rather than reconstructing
it from display text. Static pages retain the dark palette, math glyphs, semantic shapes,
tidy layout, and semantic wires. Spaces stack their atoms, and derivations
show their public proof trees. Reduction playback combines those equations
with PeTTa's completed public call and exit trace.

Every page is one self-contained HTML file. There are no scripts, fonts,
images, or stylesheets to fetch. `dot()` exports Graphviz source for tools
that speak it.

## TypeScript application on TSMeTTa

The application in `src/` runs on
[`TSMeTTa`](https://github.com/MesTTo/TSMeTTa), pinned to
`tsmetta@0.0.1-alpha.1` in `package.json` and `package-lock.json`. The package
includes its Node and browser runtimes. The Python implementation below remains
the reference for the drawing fixtures. The point of the move is one language and one drawing: the Python
draws every frame twice, once in Python and once in JavaScript kept inside
Python string literals, and its parity tests exist only to hold the two copies
together.

The tests compare the port against frozen Python records under `test/fixtures/`.
`tsmetta-refusals.json` records an intentional engine-version difference:
assertion errors now include missing and excess values. Their full text is
tested separately from the unchanged frames and answers.

    npm ci
    npm run pin-reference            provision the Python oracle and corpus for tests
    npm test

The application always boots the installed TSMeTTa runtime by default.
`METTA_PATH` selects the Python reference and corpus only; it does not redirect
the application to a different engine. Call `open(root)` explicitly when testing
another compatible runtime. Upgrading from metta-node needs no local packing
step: replace the old installation with `npm ci`, then rebuild the workspace.

`tools/differential.sh` is the historical live Python comparison. It requires
the local oracle scripts under `ai-tmp/port/`; it refuses when they are absent.
Its old corpus measurements are not evidence for this TSMeTTa version.
To regenerate drawing expectations from their frozen inputs, provision the
Python reference, set `METTA_PATH` and `PYTHONPATH` to that kernel, and run
`python tools/refresh-rendering-reference.py`. This changes expected drawings;
it keeps captured input traces fixed.

### The workspace

    npm run workspace && npm run serve
    http://127.0.0.1:8733/workspace.html

A plane of MeTTa programs, each drawn where it was put, each with its own
transport. The engine runs in the page using TSMeTTa's browser build over
swipl-wasm's web build, reading the kernel out of the `_runtime/` directory the
bundler copies beside the page. The opening programs include TSMeTTa's bounded
stream example, the README's grandparent query expressed in MeTTa, and the
gallery's nested `dbl`/`quad` equations. The build embeds `streaming.metta`
directly from the installed package.

Drag a space's grip to move that box and its contents. Each graph has a separate
grip beside its root. Drag that grip into another
space to update the source: stored atoms move to that space, and executable
graphs use its evaluation context. Drop a graph onto the open canvas to set it
aside. It remains visible but is excluded from execution until dropped into a
space again. These operations also work across programs and in the block view.
After a transfer, the graph settles smoothly from the release position into its
new layout. Selecting a sidebar entry expands its title onto as many lines as
needed. Its Share button exports source, a picture, a GIF or a video.
Positions stay where you release them. Pressing Play smoothly returns moved
atoms to the computed layout before continuing the reduction; Pause can stop
that return midway. Space boxes keep their manual positions.
Grabbing a handle during playback freezes the exact visible frame. A transfer
reruns the original source call in the destination, after that program's setup.
Escape, losing pointer capture or leaving the window cancels the placement.
Editing the source invalidates an older grab; a refused transfer keeps both
sources intact. Camera and transport controls cannot change a captured gesture.
The GitHub mark beside MeTTaGrapher opens the private
[MesTTo/mettagrapher repository](https://github.com/MesTTo/mettagrapher).

The **Save source** menu writes a `.metta` file. Set-aside fragments are kept in
`; @pettagrapher-aside` JSON comments containing the atom, call/stored role,
previous space, identifier and canvas coordinates. The workspace restores them
when importing the file; an ordinary MeTTa runner ignores them. Space grips
change the canvas layout only. A workspace document with no `!` forms displays
its stored atoms without executing them.

  - **Two grains.** A *step* is a settled state the reduction passed through:
    its nodes are where they came to rest, so they can be pointed at. A *frame*
    is one of the drawings between two settled states, where everything is in
    flight; it is what catches a wrong move. Handles remain movable at either
    grain; structural editing uses settled steps.
  - **Structural editing.** Click a node at a settled state and change it. At
    the opening state that rewrites the program; at any later one, the states up
    to there are kept and the edited one is reduced onward.
  - **Two lanes.** A program is drawn as a graph or as nested blocks, switched
    without running it again.
  - **Out.** A picture, a GIF, or a video, written by the same encoder the
    command line uses.
  - Show or hide a program, focus the camera on one, organise the plane, import
    a `.metta` file, and move graphs and spaces by their separate handles.

Nothing is reduced until it is wanted, and the loop stops when nothing moves.

    npm run bundle                   the drawing alone, 151 KiB, no engine
    npm run page                     one self-contained file that plays a run

### What the port cannot do

The arrangement's packing states itself as a constraint program for OR-Tools
CP-SAT, which has no JavaScript equivalent. The greedy placement it is hinted
with is a complete answer, so what is at stake is how large a drawing can be
made rather than whether it is drawn.

`docs/journal/2026-09-05-porting-onto-metta-node.md` is the account of what was
tried and what it measured, and `ai-notes/ai-issues.md` is what was found along
the way.

## Install against PeTTa

Version 0.4 uses the Python API on the local PeTTa `petta` branch and declares
`pymetta` as its runtime dependency. Until that private package is published,
install the branch checkout first, then install pettagrapher:

    python -m pip install -e /path/to/PyPeTTa1/PeTTa
    python -m pip install /path/to/pettagrapher

If `metta` is absent, importing pettagrapher stops with that installation
instruction. Pettagrapher does not fall back to the unrelated package named
`metta` on PyPI.

## Edit a program

`editor_page()` writes the graph, source parser, serializer, block editor,
completion finder, viewport controls, reduction player, and GIF encoder
into one HTML file.

    from metta import S
    import pettagrapher as pg

    source = """(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
    (fact 5)"""
    pg.save(pg.editor_page(source), "editor.html")

Graph and Blocks share a structural workspace with fine and major grid lines.
Its left sidebar holds Add node, Add list, Add dot, Delete, Tidy, Fit, and the
Graph/Blocks switch. The transport remains below the same canvas, so Play
replaces the editable graph with reduction frontiers without opening a second
mode. The editor supports node dragging, connector dragging, selection,
double-click text editing, completion choices, rubber-band selection, panning,
cursor-centered zoom, and tidy layout. Double-click an input port to disconnect
its incoming edges. The Blocks view supports leaf editing, insertion, deletion,
keyboard movement, and drag reordering. Applying the source text rebuilds the
same graph. Saving source downloads one canonical MeTTa form per graph head.
Hold Space and drag with the left mouse button to pan either view. During
playback, wheel zoom and Space-drag temporarily take camera control; releasing
the gesture eases back to the reduction's automatic framing while playback
continues.

The mounted page also exposes the chainable browser DSL. Its `grapher`
property is the lower-level editor API. `gif()` returns the encoded Blob;
the transport's Export GIF button performs the download.

    const editor = window.grapher(".pe-shell")
      .load("(= (double $x) (+ $x $x))\n(double 4)")
      .blocks()
      .fit()
      .play();

    const gif = await editor.gif();
    console.log(gif.type); // image/gif

An offline editor still performs every editing and serialization operation.
You can run and analyse a reduction in Python, then embed those semantic
frames so the page can play them without a server.

    from metta import S, V, equation, if_, space

    with space() as m:
        m += equation(S.fact(V.n)).to(
            if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1)
        )
        reduction = pg.reduction_trace(m, S.fact(5))
    page = pg.editor_page(source, trace=reduction, autoplay=False, loop=True)

PeTTa uses SWI-Prolog, so its evaluator cannot run in the browser. In an
offline page without embedded reduction frames, pressing Play
reports that evaluation needs `python -m pettagrapher serve`. It does not
substitute a JavaScript interpreter or return an estimated result.

## Generate a GIF directly

`gif()` returns complete GIF89a bytes from a source program, one Atom, or a
sequence of Atoms. It runs PeTTa and the SVG renderer inside the Python
process. It does not start an HTTP server or a browser.

    from pathlib import Path

    from metta import S, V, equation, if_, space
    import pettagrapher as pg

    with space() as m:
        m += equation(S.fact(V.n)).to(
            if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1)
        )

        data = pg.gif(S.fact(5), space=m, view="blocks")
        Path("factorial.gif").write_bytes(data)

        # save_gif() writes atomically and returns the output Path.
        pg.save_gif(
            "factorial-side-by-side.gif",
            S.fact(5),
            space=m,
            view="side-by-side",
            width=960,
            scale=2,
            show_pruned=True,
        )

The `view` is `"blocks"`, `"graph"`, or `"side-by-side"`. `blocks` uses
MeTTaLingo's profile-based nesting and pulled outlines. `graph` uses its
semantic node shapes, straight segmented wires, and OKLab color blends.
`side-by-side` renders both from the same PeTTa reduction states.

Pettagrapher first runs `eval(atom)` to completion on a discarded Space copy.
Only after PeTTa returns every answer does it record the public `trace(atom)`
and read `derivation(atom)` from fresh copies of the same program snapshot.
The proof forest supplies firing equations. The completed trace supplies
recursive calls and multiple exits that a `let*` or another control form may
hide inside one proof step. The call HOLDS STILL and the equation it matched
is drawn BESIDE it, as a visual runtime expression with its function head,
left-hand side and body. A goal and the clause heads it calls are aligned the
same way in Logichart's Prolog diagrams, for the same reason: the
correspondence between the two is the thing being shown
(<https://arxiv.org/abs/0903.2207>). Pettagrapher then adds a distinct
substitution frame. Each bound value travels along a solid gold curve clipped
from the argument it sat on to the highlighted border of every matching
variable hole in that equation. The curve reveals from source to destination
while the value travels, and its arrowhead appears only as the route reaches
the hole. Arrowheads scale with the measured visible curve length after border
clipping, so a short transfer does not end in an oversized marker. Before
movement begins, the travelling token takes over at the argument itself. The
target border brightens once on arrival and decays once during handoff.

A value is not always where it was found. An equation's body can leave a bound
value standing inside the next call, and the step after binds it from there, so
one value moves twice a few frames apart. That second transfer is drawn as a
continuation: a dashed arc reaches back to where the value was picked up last
time, and the value is redrawn faded at that place so the arc has an origin on
screen. Both halves of the claim come from the run. Where a value lands is read
off the equation's own body, and the node being left has to be the node the
earlier binding left, so a value that arrived by some other route draws no arc
at all.

The next frame materializes the bound equation, growing each Blocks glyph
from the variable hole's center while each Graph node morphs into the value's
normal semantic shape, such as a number circle or a control diamond.
The bound equation's body then replaces the call. These equation
states explain the match; they do not add an execution step to PeTTa.

One call can match more than one equation. `(= (coin) Heads)` and
`(= (coin) Tails)` both match `(coin)`, so both are drawn beside it and each
keeps its own bindings: a context belongs to ONE equation, and one list of
destinations would fire every context into every hole on screen. Two answers
out of one equation, which is what a `superpose` body gives, is one equation
drawn once.

These transfers are visual metadata and never atoms inserted into the PeTTa
program. Pettagrapher does not add a separate binding caption or card.

Pass `show_pruned=True` to retain traced calls with no exit and structural
`superpose` branches whose public `eval_status()` is `empty`. Each appears as
a call followed by a labelled pruned frame before playback returns to PeTTa's
unchanged final answer. The option is off by default because a transparent
search trace can be much longer than its successful proof.

The resource limits are independent. `max_steps` bounds analysed semantic
states, `max_events` bounds the completed public PeTTa trace, and
`max_inferences` bounds the engine steps any one evidence channel may spend on
one call. The derivation channel is meta-interpreted and searches, so a call
that compiles a function and then runs it can leave it running with no output
and no error; the bound turns that into a stated refusal for that channel and
leaves the drawing to the others. It counts inferences rather than seconds, so
one program draws the same frames on a fast machine and a slow one. None of the
three is a GIF interpolation count and none changes evaluator semantics.
`frames_per_step`, `morph_ms`, `step_ms`, and `max_frames` control rendered
samples after semantic analysis. By default a 550 ms morph is sampled at a
20 ms target interval and each settled state is held for 120 ms. When the
frame budget requires fewer samples, pettagrapher redistributes the same morph
duration instead of speeding through it. `max_frames` must still fit every
semantic state because raster budgeting never deletes reductions. `scale`
multiplies the chosen output width
and its proportional height without adding or removing states.

A rendering too large for the total-pixel budget is drawn SMALLER rather than
refused: the budget is about memory, since every frame is decoded to RGB before
the GIF is assembled, so both axes shrink by the square root of the overshoot
and the aspect and the frame count are kept. Refusing is what this used to do,
and it refused real programs -- `ch08/04-curry.metta` asks for 254 million
pixels at the shipped settings and `ch08/15-roman.metta` for 426 million,
against a budget of 100 million. Dimensions and output bytes are still bounded
and fail with an error when exceeded. The caller's Space is never mutated.

The command-line form reads a program and writes a GIF without serving it.

    python -m pettagrapher gif program.metta -o reduction.gif --view graph --scale 2

To expose failed branches as well:

    python -m pettagrapher gif program.metta -o search.gif --show-pruned --max-events 1000000

Omit `-o` to replace the source file's suffix with `.gif`. Use `-` for stdin;
stdin requires an explicit output path.

### Configure rendering with MeTTa

Global rendering policy lives in ordinary equations stored in
`&mettagrapher`. A setting head is `(setting FAMILY KEY)`. The equation body
is evaluated by that named PeTTa space, so it may call helper equations instead
of being limited to a literal.

    import pettagrapher as pg
    from metta import engine

    m = engine().self
    configuration = m.metta.space("&mettagrapher")
    configuration.run("""
      (= (twice $x) (* 2 $x))
      (= (setting output scale) (twice 1))
      (= (setting output min-scale) 1.25)
      (= (setting animation morph-ms) 700)
      (= (setting evaluation show-pruned) True)
      (= (setting activation expansion) 1.5)
      (= (setting activation blur) 0.85)
      (= (setting substitution arrow-min-length) 5)
      (= (setting substitution arrow-max-length) 10)
      (= (setting substitution arrow-length-ratio) 0.07)
    """)

    @configuration.define
    def cubic_progress(t):
        return t * t * (3 - 2 * t)

    @configuration.define(name="animation-progress")
    def animation_progress(t):
        return cubic_progress(t)

    pg.save_gif("program.gif", "!(fact 5)", space=m)
    page = pg.reduction_page(m, "(fact 5)")

Each configured head must evaluate to exactly one value. An empty result,
multiple answers, an unknown key, or an invalid type is an error. Missing
heads use `DEFAULT_GRAPHER_SETTINGS`. Only setting equations stored directly
in the selected configuration space count; an unrelated `(setting ...)`
equation inherited from the program space does not change rendering. Python
arguments and CLI flags override equations when supplied. Direct renderers and
pages accept `settings_space=` to select another named space. `serve()` calls
the equivalent argument `configuration_space=` because that one space also
holds live node directives.

`animation-progress` is the motion law shared by Graph, Blocks, substitutions,
hosted playback, and direct GIFs. It takes raw progress from 0 through 1 and
must answer exactly one finite, nondecreasing value in that range, with endpoint
answers 0 and 1. The example uses PeTTa's Python notation: both decorated
functions compile into equations in `&mettagrapher`, and the second equation
calls the first inside the engine. Ordinary MeTTa source can define the same
head and call other equations in the configuration space:

    (= (square $x) (* $x $x))
    (= (animation-progress $t) (square $t))

Pettagrapher consumes the bound `configuration.fn["animation-progress"]`
answer view at 65 evenly spaced inputs. It stores those results as a
piecewise-linear curve in the generated page or GIF job. The evaluator is not
needed during playback, while the animation still follows the configured PeTTa
logic. Missing definitions use a smootherstep equation installed with
`@Space.define` on a disposable copy; the caller's configuration space is not
modified.

`animation-settle` is the second law: how a form TRAVELS, which is allowed to
go past 1 and come back so a form arrives with give in it instead of stopping
dead. Overshooting an opacity or a colour blend would mean nothing, so position
gets this law and everything else keeps the monotone one. It is compiled the
same way, at the same 65 inputs, and defaults to the step response of a damped
spring.

The Blocks transition has four rules and no more, ported from the renderer this
view comes from and pinned against it by
`tests/test_graph_parity.py::test_the_block_transition_matches_the_renderer_it_was_ported_from`:

*   A primitive in both frames MORPHS. Its backing blends coordinate by
    coordinate and its glyph slides straight to its new slot; an arc bows a
    short horizontal move sideways and reads as a hop rather than as settling
    in.
*   A glyph that persists but MOVED, so its path and therefore its key changed,
    glides from where it was. Matched only when its text is unique on both
    sides, so there is no question which went where.
*   A primitive in only one frame fades, in over the transition or out over
    what is left of it.
*   A pair that cannot flow into each other CROSSES OVER: the new one fades in
    while the old one fades out across the same span.

Binding tokens keep the bound Atom's renderer-specific treatment: Graph uses
the role's node text color, while Blocks uses its glyph color and typography
over the destination container background. An interrupted transition resumes
from the geometry already on screen.

The supported equations are:

| Family | Keys | Values |
|---|---|---|
| `output` | `view`, `width`, `scale`, `max-frames`, `min-scale`, `max-stage-growth` | `blocks`, `graph`, or `side-by-side`; positive dimensions and limits; a readability floor from 0 to the zoom cap and a growth limit of at least 1 |
| `output` | `pack-effort` | how long the packer may search for the arrangement that draws the forms largest, in deterministic time rather than seconds; the search is anytime and the greedy placement is hinted into it, so 0 takes that greedy answer |
| `editor` | `view` | `graph` or `blocks` |
| `animation` | `frames-per-step`, `hold-ms`, `step-ms`, `morph-ms` | positive frame count or `auto`; millisecond values |
| `animation` | `camera-release` | how much the camera may zoom back IN per turn; at least 1, where 1 holds the whole run at its widest moment |
| `animation` | `drift` | how far a form that is not the call being reduced drifts toward the middle once a neighbour arrives or leaves; 0 through 1, where 0 holds everything still |
| motion law | `(animation-progress $t)` | one finite, nondecreasing answer from 0 through 1, with exact endpoint answers |
| motion law | `(animation-settle $t)` | one finite answer per input, overshoot allowed; how a form travels, where `animation-progress` times everything else |
| `evaluation` | `max-steps`, `max-events`, `max-inferences`, `show-pruned` | positive limits and `True` or `False` |
| `playback` | `autoplay`, `loop` | `True` or `False` |
| `activation` | `expansion`, `blur`, `opacity` | positive silhouette expansion, non-negative blur, and opacity from 0 through 1 |
| `substitution` | `curve-distance-ratio`, `curve-min-bend`, `curve-max-bend`, `fan-spacing`, `overlap-padding`, `fanout-split-start-ratio`, `fanout-split-end-ratio` | finite geometry values; the fan-out start must be less than its end |
| `substitution` | `stroke-width`, `target-stroke-width`, `target-glow-start`, `target-glow-exit-fraction` | positive widths, a glow start below 1, and a positive decay fraction at most 1 |
| `substitution` | `route-opacity`, `source-opacity`, `source-anchor-ratio`, `materialize-scale-start`, `materialize-move-start` | opacities, source center-to-boundary anchor ratio, Blocks arrival scale, and the fraction before an arrived glyph joins its new layout |
| `substitution` | `arrow-length-ratio`, `arrow-min-length`, `arrow-max-length`, `arrow-width-ratio`, `arrow-reveal-start` | finite arrow geometry and a reveal fraction below 1 |
| `substitution` | `trail-opacity`, `trail-ghost-opacity` | opacities from 0 through 1 for the hop a value already made and for the value redrawn where it stood |
| `substitution` | `enter-fraction`, `exit-fraction`, `path-samples` | positive transition fractions at most 1 and an integer sample count of at least 2 |

A source file used by the GIF command may populate the space before its final
query. This keeps command-line configuration in MeTTa as well:

    !(add-atom &mettagrapher (= (setting output scale) 2))
    !(add-atom &mettagrapher (= (setting output view) graph))
    !(fact 5)

The first two explicit forms execute before the renderer resolves settings.
They are not animation frames. The final explicit form is the query.

### Parallel PeTTa forms

`hyperpose` is drawn as a cyan hexagonal fork with the `∥` glyph. Its source
branches enter the frontier together, while observed answers accumulate in
PeTTa's completion order. Duplicate answers remain separate occurrences. This
is deliberately different from `superpose`.
PeTTa's public concurrent trace has no branch, call, parent, thread, or
timestamp identifier, so pettagrapher does not invent an arrow from a
completion to a particular source lane. The completed `eval()` result remains
the final authority. With `show_pruned=True`, isolated `eval_status()` probes
can retain source lanes confirmed as `empty`; the label identifies that
diagnostic evidence separately from the concurrent run.

The default semantic palette also distinguishes parallel forms such as
`par-map` and `race`, asynchronous forms such as `spawn`, `await`, channels,
and pool submission, and control or transactional forms. These categories
change shape and color without changing their PeTTa Atom or evaluation.

## Serve the real evaluator

`serve()` binds to loopback, serves the editor, and answers its same-origin
evaluate, reduction-analysis, and directive requests with the supplied PeTTa
instance.

    from metta import S, V, equation, if_, space
    import pettagrapher as pg

    m = space()
    m += equation(S.fact(V.n)).to(
        if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1)
    )
    server = pg.serve(m, "(fact 5)", loop=True, show_pruned=True)
    print(server.url)
    input("Press Enter to stop\n")
    server.close()

The command-line form reads an optional source file and blocks until
Ctrl-C.

    python -m pettagrapher serve program.metta --port 8765 --loop --show-pruned

Give it a directory instead and the editor browses that corpus.

    python -m pettagrapher serve /path/to/PeTTa/examples --port 8765

The sidebar then lists every `.metta` program under it, grouped by the
directory it sits in and filtered by name. Selecting one loads it into this
editor and animates it, so browsing a corpus and editing one program are the
same surface: `Prev` and `Next` step the reduction frame by frame, `Blocks`
and `Graph` both work, the source panel holds the program's own text, and
`Export GIF` writes what you are watching. The open program expands to list
every head it offers, each named by the computation it is about; selecting one
animates that head. `Alt` with the arrow keys walks those heads and then on
into the next program, so reviewing a whole corpus is one repeated keypress. A
dot beside each head records what happened the last time it was drawn, green
for drawn and red for refused, with the reason on hover.

Only the index travels with the page. A program's source is fetched when it is
opened, so a 238-program corpus costs about 58 KB of index rather than its
whole text. One engine call inside a request is bounded, 30 seconds by default
and settable with `serve(call_seconds=...)`: a corpus holds programs that do
not terminate, and browsing one of them costs that request rather than the
server.

`python -m pettagrapher gallery <directory>` writes the same thing to disk, one
editor page per program plus an index naming what refused and why. Those pages
play and step without a server; evaluating a change still needs one.

All server engine calls run on one `m.pool(workers=1)` worker holding its own Prolog
engine, so every call into the shared runtime is serialised. Each evaluation
runs in the program's OWN space, inside `reduction.isolated`, which makes that
space the ambient one and photographs every other space on the way in; a copy
would not isolate a write addressed to `&self` and would put the program's own
forms in a different space from everything it writes. Stored forms enter through `add()`,
and queries use `eval(atom)`. Play completes
that evaluation before the separate `derivation(atom)` analysis pass begins.
Explicit `!` forms execute in document order, so a query observes only the
stored forms and earlier query side effects that precede it. An earlier `!`
line that raises is reported beside the trace rather than ending it, because a
program whose third check deliberately fails is still a program whose last head
is worth watching. The graph editor keeps each head's `!` marker and draws it
beside the head that carries it, so a program that marks anything runs only
what it marked and loads the rest, exactly as the file says. Genuine results
appear below their graph node and block. A head that is an assertion animates
the computation the assertion is about: `!(test (fact 5) 120)` draws
`(fact 5)`, and the status line names what was drawn.

## Play runs the program

A program is a sequence of calls, and Play runs it. Each `!` call reduces in
turn, in source order, each seeing what the calls before it left behind, which
is how `Space.run` groups one answer per directive. Selecting a single head in
the corpus browser animates that one call instead.

Every drawn frame is the whole program, and only the call being reduced
changes. The calls that have not run yet stay exactly where they are: each head
keeps a horizontal slot as wide as the widest it ever gets, so a call that
shrinks never drags its neighbours across the canvas.

A settled answer comes off the line into the ANSWER BELT along the bottom,
travelling there from the call it came out of, and that call leaves the
program. The steps a call passes through on the way are reductions rather than
results and never land on the belt. The belt shows the answers that fit the
viewport, newest last, and says how many scrolled off, so a program that
answers a bajillion times shows a sliding window rather than an unreadable row.

A `hyperpose` call splits the belt the same number of ways the fan above it
splits. A lane there is the order a completion was OBSERVED in: PeTTa's public
trace carries no branch identity, so the belt does not claim one. `superpose`
is nondeterminism rather than threads, so it keeps the belt to one track.

### How the picture is arranged

A SPACE is a dashed box with its name on it, and the forms that live in it are
inside. A program that binds a second space gets a second box. Each box is
given the room its contents PACK INTO rather than a share of the stage, the
packed boxes are stretched to fill the stage by one shared factor, and they
then stand next to what they DRAW: a box holding one small form stays small and
stands beside its neighbour instead of taking a column the height of the
drawing. A `hyperpose` call splits the screen further, one framed pane per
branch, the way one screen is divided between two players: its branches run at
the same time, and a shared box would say they were taking turns.

The equation a call is MATCHING gets a box of its own, drawn solid where the
other two are dashed. A space and a fan are memberships; this is the one thing
on screen that is not part of the program's own data -- it is the rule firing,
drawn beside the call the way a graph-rewriting tool draws a rule beside the
graph it rewrites. It is there for exactly the frames the match is, and a box
holding nothing is not drawn at all.

A `collapse` is drawn by the gathering itself. It turns many answers into one
expression, so its alternatives stand apart as their own terms and then become
the members of a single one: a stack becomes a row. Both of its phases used to
hold the collected term already, so nothing changed between them and a labelled
horizontal rule was swept across the picture to say what had happened instead
of showing it.

The camera frames what each turn holds. The arrangement is ONE drawing for the
whole run -- the boxes divide the stage once and a form keeps its place -- so
everything the camera does is a similarity: nothing moves relative to anything
else, the picture is simply framed closer or wider. A turn that brings a lot on
screen is framed wider and a turn that clears is framed closer, which is the
picture doing what the program is doing.

Fitting every frame exactly is what jitters. `!(fact 4)` needs 894 units of
width for the fifteen frames that show the matched equation beside the call and
about 400 for the other twenty-five, crossing between them five times, so
snapping each way is five twitches. The camera therefore pulls OUT at once,
because easing outward would crop, and eases back IN by at most
`(setting animation camera-release)` per turn. At the shipped 1.06 that run
drifts about 6% between rule frames rather than snapping 1.61 to 1.11 and back
on each of them, and still opens to 1.46 as the recursion unwinds; at 1.5 it
snaps five times and at 1.02 it never opens past 1.23. This is a limiter's
attack and release: instant attack so the signal never clips, slow release so
it does not pump.

A box is drawn round what it HOLDS rather than round the room it was
allocated, which is Fructure's idiom, and a box holding nothing this turn is
not drawn. It is also what gives the camera something to frame: boxes that fill
the stage ARE the stage.

Both lanes are framed the same way. The Blocks lane lays the run out once and
most turns use only part of it, so drawing the stage meant every turn was drawn
at the size the busiest one needed: the renderer this view comes from frames
`!(f 3)` in a 122x78 viewBox round one block where this lane drew the whole
800x508 stage. Its camera is the same instant-attack, eased-release one, and
the answer belt is drawn outside it so it holds still while the program above
it is framed.

A binding lands only in the call that is reducing. If a value is arriving in a
hole then that hole is part of what is happening, so a hole anywhere else is
not one of its destinations however it is spelled. Every node whose text
matched the variable used to be a destination, and a program whose equations
share variable names therefore fired a token into each of them: on
`ch05/06-specializecyclic.metta`, whose five equations all bind `$a` and `$b`,
79 of 100 tokens flew into stored equations that are drawn receded precisely
because they are not the call being reduced.

A binding comes from WHERE IT SAT in the call, and lands in the equation being
applied. Unification is positional, so the match already decided both: the
variable at path `p` in an equation's head took the value at path `p` in the
call, and the value travels from that node to that equation's holes. Searching
for a node carrying the same text instead answered a different question and
answered it wrongly. Over PeTTa's examples 295 of 1050 binding arrows landed on
a form drawn RECEDED -- a stored equation that merely spells its variables the
same way -- and on `ch05/08-functionhead3.metta` every one of them did. An
arrow with no argument to leave is not drawn at all, because a token flying
from an invented point claims a propagation the run never performed.

Both ends of an arrow belong to the frame that draws it. Drawing the equation
in the call's own place erased the call for exactly the three frames whose
subject is where its values went, so every token appeared at a coordinate that
had held the argument two frames earlier and by then held nothing: 582 of the
corpus's 720 arrows started that way, in neither the frame that drew them nor
the frame before.

A binding with no equation to arrive in draws no arrow. The public trace
reports `(foo $a)` entering and `(foo 3)` leaving, and that 3 was produced
inside the call rather than taken from a term beside it; the hole filling
between those two frames is the whole of what happened, and an arrow would have
to invent both ends.

A term reduces one visible step at a time even when the derivation channel
proves nothing about it. PeTTa's derivation does not evaluate a builtin's
arguments first, so it reports `(+ 2 (* 2 20))` as
`(Error ... "+ expects two numbers")`; a two-state path from the call to 42
then skipped `(+ 2 40)`, which is the only arithmetic the program does. Every
path now walks the same way: ask the engine what the innermost reducible
position becomes, take that, repeat. `syntheticBoundary` reports what the
drawing IS -- only the query and its answer -- rather than which channel
supplied it, and `missing` still names the channels that refused.

The call being reduced holds the middle of its space and is the largest thing
in it. A call waiting its turn is smaller, and the program's data and
definitions smaller still and sunk toward the canvas, the way the field behind
a diagram recedes rather than being cut away, so the eye lands on the step that
is happening. A call still waiting brightens as its own turn approaches.

The opening arrangement is solved rather than heaped. Placing forms so they can
be drawn as large as possible is two-dimensional packing, so pettagrapher
states it to CP-SAT: one interval variable per form per axis, one
`no_overlap_2d`, and an objective that minimises the bounding box measured
against the stage's own aspect. A greedy contact-point placement goes in as a
hint, so the solver starts from a feasible answer and a program too large to
solve still gets that answer rather than nothing. Measured over three real
arrangements, the forms come out 46% and 23% larger than the greedy placement
on two of them; the third is bound by its own area. The search runs
single-threaded from a fixed seed under a deterministic-time budget, so the
same program packs the same way on every machine.

Every turn after the first moves as little as it can. The call now reducing
goes to the middle and pushes whatever is in its way; nothing else moves. That
is a quadratic program, minimise the weighted sum of squared displacements
subject to the forms not overlapping, and it is solved exactly by a port of
VPSC (Dwyer, Marriott and Stuckey, "Fast Node Overlap Removal", GD 2005), the
algorithm behind WebCola's `removeOverlaps`. The call being reduced carries a
weight large enough that it is the immovable one, up to the limit the next
paragraph puts on how far it may insist. A move too small to be worth
making is dropped, in proportion to the form's own size, because twenty forms
each drifting four units reads as the whole program rearranging when nothing
rearranged. Measured on `ch02/04-the-whole-program.metta`: on one turn 148 of
the 151 units moved are the call that took the middle, and five of six forms do
not move at all.

The arrangement stays in the room its opening packing needed. That room is what
sets the scale, because the drawing is fitted to the widest and tallest the run
ever gets, so a form pushed out of it on one turn shrinks every frame of the
animation and not just its own. Three things used to push forms out, and all
three are now closed. The call being reduced was sent to the exact middle
whether or not there was room for it, and its neighbours were shoved through the
walls to make way; it now comes as far toward the middle as the room allows and
no further. There is always such a place, because leaving everything exactly
where it was is one, and where it was is inside the walls. The walls were only ever reached through
overlap removal, so once a form was outside nothing brought it back; staying
inside them is now part of what the solver has to achieve before it stops. And
the packer states its geometry in whole units, so a pair can land a fraction
under the gap it asked for, and solving for that fraction rearranged everything
downstream of it: a 0.24-unit shortfall was answered with an arrangement 64.9
units outside the walls. Together these hold `ch08/04-curry.metta` inside its
room, where it used to settle 182 units outside it.

Room is reserved for a form before it appears, as it already is before it
grows. The opening packs the turn that is on screen, which is the right thing to
do when the forms that follow fit beside it; when they do not, they push their
way in, the arrangement bursts the room the opening reserved, and the whole run
is scaled down to the overflow. A box that bursts is therefore packed a second
time for everything it will ever hold, and whichever of the two draws larger is
kept. Neither rule wins everywhere, which is why the answer is measured rather
than chosen: packing everything up front spreads the opening to make room for
forms nobody can see yet, and on `ch02/04-the-whole-program.metta` that draws at
0.716 where packing only the first turn draws at 0.818, while on
`ch09/12-types_dependent.metta` it is 0.793 against 0.534 the other way. The
second packing is only ever computed for a box that burst, so a program whose
arrangement holds pays nothing for it. This is the foresighted layout of dynamic
graph drawing (Diehl and Görg, "Graphs, They Are Changing", GD 2002): one
arrangement for the whole sequence, each turn drawn from it.

The room a moving form needs is measured rather than reserved. A form that
moves does not stop where it is going: the settle law carries it past and
brings it back, so the room it needs is the room it covers at the peak of that
travel. That peak is a position, and it is computed and included in what the
drawing is fitted to. Reserving for it instead meant padding all four sides by
the furthest any one form travelled, which charges a form that never moves for
another form's journey, and charges both ends of both axes for a journey that
only goes one way. Together with the rest of this section,
`ch08/04-curry.metta` is drawn at 0.447 where it used to be drawn at 0.332.

No node is drawn smaller than it can be read at either. A node carries 12px
text at its designed size, and the floor is that size: nothing is ever drawn
smaller than it was drawn to be read at. A quarter of PeTTa's examples used to
be drawn at 0.42 or less and one in twenty at 0.042, which is half a pixel of
text. A drawing that cannot fit its box at the floor is not shrunk to fit it;
the whole picture is magnified until the smallest box reaches the floor and the
stage grows with it, which is the minimum zoom every graph editor has and has
the same consequence: the view becomes a window onto a drawing that may be
larger than it. The magnification is one number for the whole stage, so the
boxes still tile it and the arrangement is the one that was solved, only drawn
larger.

The editor FITS this stage rather than treating it as a window to pan across,
which is the one place the minimum-zoom analogy stops. A plain drawing can be
shown at its own size and panned; this stage carries furniture that has to stay
on screen, the answer belt along its bottom and each space's name along the top
of its box, and any resting zoom above 1 crops exactly those two edges. On
`ch05/06-specializecyclic.metta` a rest of 1.34 put the scene's top 79 pixels
above the panel and took the whole belt off the bottom. Everything drawn on the
stage is inside it, which is what makes a fit enough.

So in a fitted view the floor cannot change how large a node comes out at all:
magnifying multiplies the drawing and the stage by the same number, and fitting
divides it straight back out. What changes it there is a wider panel, or the
wheel. The floor does its work where a drawing is shown at its own size, which
is the exported GIF: the image grows with the stage, so the same node is
rendered into more pixels.

Growth stops at four times the stage per axis, because a drawing wanting a
twentieth of the stage would otherwise ask for one eighteen times over and be
neither a usable window nor a usable image. Past that the drawing is smaller
than the floor and says so by being smaller. Four is what the floor above
needs: at two and a half the tenth percentile stayed at 0.886 however high the
floor was set, because the growth ran out first. Over PeTTa's examples half the
programs are then drawn at exactly their designed size and a quarter need more
than 2.8 times the stage. Both numbers are arguments: `--min-scale` and
`--max-stage-growth` on `gif` and `serve`, `(setting output min-scale)` and
`(setting output max-stage-growth)` in `&mettagrapher`, `min_scale` and
`max_growth` on `arrange` and `reduction_svgs`, and `min_scale` and
`max_stage_growth` on `GrapherSettings`. Setting the floor to zero restores fitting everything into
the stage however small that makes it.

### How the blocks are arranged

The Blocks lane draws the same program as the same boxes. A space is a labelled
dashed container holding its forms, a `hyperpose` call opens a cyan container of
panes side by side because its branches are running at the same time, and the
collapse turns a stack of alternatives into one row. Both lanes ask one
function which box a form
belongs in, so neither can answer differently: the Blocks lane used to look a
branch cell `h3~b0` up in a table keyed `h3`, find nothing, and put every branch
of every fan in `&self`.

The containers are content-sized rather than carved out of the stage, in the
idiom Fructure uses for its popouts: a container is what it holds plus its
padding. A container's forms flow down as many columns as the shape wants, the
way newspaper columns and CSS multi-column layout flow the same ordered content
to fit the page, so a program of forty forms is not a strip forty rows tall
drawn too small to read.

The whole run is laid out ONCE. Every form the run will ever show is given a row
up front, at the widest and tallest it ever gets, so a form nothing touched
neither moves nor is redrawn when one appears above it or a neighbour grows.
This is the rule a side-by-side diff uses for the same reason: pad the side that
has nothing, so the lines that did not change stay level. Reserving costs almost
nothing here, because a program's forms mostly stay: over PeTTa's examples the
median program shows 8 forms across a run and 7 at once, and nine in ten show 24
and 21. Measured over the corpus, 80924 forms are on screen in two consecutive
turns and none of them moves.

A call and the branches it becomes SHARE one row. They are the same thing at two
moments, so reserving a row for each would hold the same content twice and the
fan would open somewhere the call had never been.

A block is named by the program slot it belongs to, not by which row it is in.
Stored data joins and leaves the frontier as a program runs, and a form that
arrives above another shifts every row below it; named by position, all of those
blocks are then seen as different blocks holding different content, so a form
nothing happened to blanks out and comes back. A position is not an identity.

A block transition has four rules and no more, ported from the renderer this
view comes from. A primitive in both frames MORPHS: its backing blends
coordinate by coordinate and its glyph slides straight to its new slot, because
an arc bows a short horizontal move sideways and looks like a hop rather than
settling in. A glyph that persists but MOVED, so that its path and its key
changed, glides from where it was -- matched only when its text is unique on
both sides, so there is never a question which went where. A primitive in only
one frame fades, in or out. And a pair that cannot flow into each other CROSSES
OVER, the new fading in while the old fades out over the same span, so the box
is never left standing empty in the middle.

That replaced an accumulated machine of axis-at-a-time motion, separate content
and topology windows, distance-weighted opacity, and growth out of a collapsed
anchor, together with the eight `(setting blocks ...)` equations that configured
it. The transition now takes its timing from `animation-progress` and `morph-ms`
like everything else.

Python decides all of this and the browser draws it. The placement travels with
the trace, one record per turn: the stage, the scale, where each form goes and
what boxes are round them. What is left in the browser is the shape of one block
from one atom, and `tests/test_graph_parity.py` runs both versions of that and
compares them. Deciding it twice is what let the two disagree: the GIF named a
block by its program slot while the browser named it by its position, the
browser measured text in JavaScript string length where Python measures UTF-16
units, and the browser drew no space or hyperpose box at all.


No single node is wider than it can be read at. An atom's box is measured from
its text, and a long string made a box wider than the whole stage: one of
PeTTa's examples holds an atom of 1301 characters, which is a box 9119 units
across against a stage of 800. Drawn at the scale that has to fit, it is not
read as text, it is read as a horizontal line, and every other graph in the
program is shrunk to make room for it. A label is cut to 48 units of text and
elided in the middle, so a quoted string keeps both of its quotes and a long
name keeps the head that says what it is; 99% of the corpus's atoms are 22
units or fewer and are untouched. The whole text stays on the node, which is
what the editor writes back out.

Everything that measures text is cut by the same rule, because it is all the
same program on the screen: the answer belt, which drops items until they fit
and cannot drop the last one; the block boxes; the binding tokens, which find
the node they came from by comparing their text against its own; and the
editor, which sizes nodes itself in the browser and runs the same limit and the
same measurement so a node does not change size the moment the program plays.

Something too small to read stops being something to get out of the way of. A
form covering under a hundredth of the box it sits in is a mark rather than
something to read, so the call being reduced settles straight over it instead of
shoving it aside, and an atom the program produces part way through is fitted
into a gap in the arrangement instead of taking a place of its own outside it.
Cartography draws the same line the same way, as a minimum area below which a
feature stops displacing its neighbours. The limit is a proportion of the box,
9% of it in each direction and so 0.81% of its area, which holds whatever the
drawing is scaled to; it is measured by area rather than by shorter side,
because a form twenty units wide and the full height of its box has a small
shorter side and is still one of the largest things on screen. Over PeTTa's
examples it names only single short atoms, drawn about 20 by 62 in an 800 by
372 space, and never a call.

It is a rule for settling and deliberately not one for packing. The opening
arrangement holds room for every form, marks included. Releasing them there
sounds like free room and is not: the opening does come out tighter, but a
tight opening has no slack, so the next call pushing its way to the middle
shoves a form clean out of the arrangement, and since the scale reserves
the room a form covers at the peak of its travel, the picture then pays for
both the taller result and the journey. Applied to the packing as well it
changed exactly one program's scale and made it a quarter smaller, from 0.463
to 0.351.

Measured over PeTTa's examples, the whole of this section draws 106 of the 183
programs whose layout is stable larger, and none of them smaller: a median of
1.218x, 48 of them by a quarter or more, and one that was drawn at 0.001 and is
now drawn at 0.016. Across the same programs the total distance anything moves
over a run falls by 24.1%, and no program that drew before stopped drawing
[measured 2026-09-02, ai-tmp/floor_all.py].

The camera does not move. Everything is placed in stage coordinates and each
box's contents are scaled to fill it, so there is nothing left to fit. A camera
fitted per frame rescaled whenever the frame's contents changed; fitting it per
call still left collapse frames rescaling twice more, and one program swung
between 0.236 and 0.567 across six of its twenty-four transitions, shrinking to
two fifths and growing back on the way past every collapse.

A form moves like it has give in it. How far it has travelled between two
frames is a separate law from how the rest of a step is timed, and that law may
overshoot: the default is the step response of a spring damped to 0.65 of
critical, passing its destination by 4.7% two thirds of the way through and
settling back. Opacity, colour and shape keep the monotone progress law,
because overshooting any of those means nothing. A program replaces the motion
by defining `(= (animation-settle $t) ...)` beside `animation-progress`, and
only then is the engine asked anything: both default laws are computed
directly, because they are arithmetic with no program in them.

No pass ever pairs a node of one form with a node of another however alike the
two look.

One call refusing does not end the program. It comes off the line with nothing,
its reason travels with the trace, and the calls after it still run. A program
whose every call refuses raises, because there is nothing to draw.

A form that writes to the configuration space is a directive rather than a
call: it says how to draw, not what to compute, so it runs once as setup and is
never animated. The trace policy is re-read as the program runs, so a program
that writes its own `max-steps` configures the calls that follow the line that
wrote it. The scratch is dropped after the request.

### How a program is kept to itself

A program runs in a space CONTEXT of its own, which is the one thing that makes
`&self` mean the space being drawn. `Space.copy()` gives an anonymous space
holding the same atoms and does NOT rebind `&self`, so a term evaluated there
still resolves `&self` to the ambient space: a copy split the program in two,
its own forms going into the copy while everything it addressed to `&self` went
into the base, and the drawing then had to pick one of them to show. Hiding the
base is what made `!(add-atom &self (parent tom bob))` answer `True` over an
empty canvas and never draw the atom it had just added; showing the copy is what
let `!(remove-atom &self X)` leave X on screen after the program had removed it.
`base.metta.space()` is neither: the scratch is the ambient space, so a write
lands where the reader is looking, and what the base holds is copied in so the
program runs against the same atoms and every addition and removal behaves as
it would there.

Each of the four ways the analysis runs the query -- to answer it, to trace it,
to derive it, to walk it -- runs inside an engine transaction that is rolled
back. The writes are real inside it, so a program that compiles a function with
`add-atom` sees the equation it just wrote for the rest of that walk, and they
are gone after it, so the next channel starts from the same program. This also
catches what a channel writes where the ambient space cannot reach: `&self`
inside a compiled equation body resolves to the engine's ROOT space, and a
peano program was leaving five thousand atoms there. `Space.speculative()`
gives only the second half -- it discards every write, so a compiled function
was called and no equation matched it -- and it silences the public trace of a
parallel query entirely, which is why a hyperpose is traced outside one and put
back by the photograph instead.

`reduction.isolated` still photographs every other space on the way in and puts
it back on the way out, by REMOVING what appeared rather than by clearing:
`Space.clear` takes the module's compiled state with it, and clearing `&self`
unregisters the engine's own predicates for the rest of the process.
`pettagrapher.emptied(space)` is that safe emptying, published for callers who
want a clean space. `ai-notes/ai-pymetta-findings.md` records the measurements.

A call that writes to a space has done so by the time it answers, so what it
wrote is on screen in the frame that answers rather than a beat later:
`!(add-atom &self (parent tom bob))` shows the atom in `&self` beside the
answering call, and `!(add-reduct &self (result (+ 1 2)))` shows `(result 3)`,
which is the argument reduced. A call that writes nothing leaves the field
exactly as it found it.

A grounded builtin can have a completed answer without a firing equation.
Pettagrapher walks it toward that answer by asking the engine what each
innermost subterm reduces to, so `!(+ 2 (* 2 20))` shows `(+ 2 40)`; every
frame it draws is a term the engine itself produced. A call with nothing
reducible inside it, such as `!(+ 1 2)`, stays a labelled query-to-answer
boundary and the response carries `syntheticBoundary: true`.

The server accepts `127.0.0.1` or `localhost` only. It does not provide a
remote deployment or an authentication mode.

## Live editor configuration

The served editor watches `&mettagrapher` by default. Put both setting
equations and live editor directive facts there.

    from metta import S, V

    viz = m.metta.space("&mettagrapher")
    viz.add(
        S.color(S.fact, S.red),
        S.highlight(S["if"]),
        S.focus(S.fact(5)),
        S.size(V.n, 2),
        S["shade-by"](S.energy),
    )

The browser posts an empty JSON object to `/api/directives` every 400 ms.
The server holds a `Space.subscribe(..., on="both")` standing query and only
rebuilds its validated directive snapshot after an add or removal. It returns
canonical sources in lexical order plus a SHA-256 version of that list. A changed
version replaces the current visual overlays. Targets match a node name or
an exact composed subterm. Removing an atom removes its overlay on the next
poll. Setting changes update the editor defaults immediately and apply to the
next trace or GIF export. Explicit `serve()` arguments remain above those
live equations. Raw `size` values are min-max normalized across all matches to the
range 0.8 through 2. A single value uses the midpoint 1.4, and the graph is
laid out again with the scaled widths. `focus` frames all matching nodes.
`shade` maps normalized values from green through yellow to red. `shade-by`
and `size-by` evaluate `(FUNC node)` for every composed graph node on the same
PeTTa worker. The first finite numeric result supplies that node's value;
errors and nonnumeric answers leave it unchanged. Explicit `shade` and `size`
directives override mapper values on the same node, as in MeTTaLingo.
An unsupported directive or invalid size is an error. The browser
stops the directive watch and shows that error instead of ignoring it.

Source can also carry a `(style ...)` block or an explicit
`(add-atom &mettagrapher DIRECTIVE)` form. The editor removes those forms from
the node graph, applies their bare directives, and writes them back as one
canonical `(style ...)` block when it serializes source. Served-space
directives remain external and are not written into the program.

## Draw a program

`graph_page()` accepts one atom or an iterable of atoms. Its `directives`
argument accepts ordinary PeTTa atoms. Targets match an exact node name
or an exact composed subterm.

    import pettagrapher as pg
    from metta import S, V, equation, if_

    rule = equation(S.fact(V.n)).to(
        if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1)
    )
    query = S.fact(5)
    directives = [
        S.color(S.fact(5), S.red),
        S.highlight(S["if"]),
        S.focus(S.fact(5)),
        S.size(V.n, 4),
    ]
    pg.save(pg.graph_page([rule, query], directives=directives), "graph.html")

The direct directive vocabulary is `color`, `highlight`, `focus`,
`label`, `size`, `shade`, and `background`. `size` and `shade` normalize
their numeric values over all matches, like MeTTaLingo's `&grapher`
space. Invalid directives and unmatched targets raise an error.

`selection` draws the graph view's blue and amber selection rings.
`labels` maps targets to result text below a node. Pass `(text, True)` as
a value for an error label.

    svg = pg.graph_svg(
        query,
        selection=["fact"],
        labels={"(fact 5)": "120"},
    )

## Animate a reduction

`reduction_page()` completes `m.eval(query)`, analyses the public derivation
forest, and embeds the resulting frontiers as JSON. The inline JavaScript
morphs the SVG through the matched equation drawn beside the call, an extra
substitution transfer frame, the bound equation and its body, nested reductions, recursive trace
calls, nondeterministic exits, optional pruned branches, and the completed
answer frontier. The arrows and moving values appear inside both Graph and
Blocks playback rather than in a separate caption area. Pass an Atom idiomatically;
executable source text remains accepted at the source boundary.

    import pettagrapher as pg
    from metta import S, V, equation, if_, space

    m = space()
    m += equation(S.fact(V.n)).to(
        if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1)
    )
    pg.save(
        pg.reduction_page(m, S.fact(3), show_pruned=True),
        "reduction.html",
    )

The page starts playing on load and also provides Prev, Next, Play, Replay,
and Export GIF controls. Pass `autoplay=False` to leave it at the first
frame. Pass `loop=True` to hold briefly on the last frame and restart from
the first. The editor accepts the same keyword options. Play remains inside
the editor's existing graph canvas. It first captures the current node layout,
morphs from that editable program into the query, and rewinds to the same
layout when Stop is pressed. Graph and Blocks share the same frame index, and
the source panel remains visible. Both players honor the browser's
reduced-motion setting.

The active expression is marked by a softly blurred, slightly expanded copy of
its own node silhouettes. It is not enclosed by a radial blob. Configure its
expansion, blur, and opacity with the `activation` equations above or the typed
`ActivationGlow` fallback.

GIF export rasterizes the SVG frames and encodes `reduction.gif` wholly in
the browser. It makes no network request. The inline encoder is the minimal
`gifenc` 1.0.3 implementation. Its MIT license text, copyright notice, and
origin URL are retained at the start of `GIFENC_JS` in
`pettagrapher/gif.py`. Export frame counts are deterministic and capped so
long traces do not grow without a bound.

## Other views

`term_svg()` and `term_page()` draw read-only nested blocks. `space_page()`
draws every stored atom. `derivation_page()` draws proof trees. `dot()`
emits a Graphviz digraph. `save()` writes any page and returns its path.

Everything here takes a Space, the handle `run`, `eval`, `derivation`, `add`,
and `match` live on. `metta.space()` mints an anonymous one and
`metta.engine().self` names the shared `&self`.

`atom_to_graph()` keeps each unchanged leaf and expression head as an Atom.
This preserves distinctions such as `Symbol("42")` versus the grounded number
`42`, and it keeps an opaque grounded Python object by identity for the life of
the in-memory graph. JSON adds a typed `atom` field for symbols, variables,
strings, booleans, integers, and floats. Custom groundeds and live handles use
an explicit `fallback` tag containing their type and display text; loading that
portable JSON produces an ordinary Symbol node because another process cannot
own the original Python object or capability. Source export raises when PeTTa
would read the display spelling as a different atom.

Whole-program source parsing goes through public `metta.forms()`. A small
document locator retains top-level `!` markers for the editor and verifies its
form slices against PeTTa before returning them. It does not evaluate or
reimplement matching, reduction, or stored-space semantics.

The suite finds the PeTTa checkout at the release `package.json` pins under
`referenceKernel.checkout`, which `npm run pin-reference` puts on disk, or wherever
`METTA_PYTHON` names the `extensions/python` directory. It sets `METTA_PATH`
for that checkout. There is no second candidate: discovery refuses with the
paths it checked rather than selecting a checkout of a different shape. The
library and the engine have to come from the same tree -- two trees in one
process is SWI-Prolog refusing to load `json_codec` twice.

Version 0.4 targets the Python surface on PeTTa's `petta` branch and requires
Python 3.12 or later. The branch currently reports the same `pymetta` package
version as older layouts. Install the tested private checkout before
pettagrapher until PeTTa publishes a package version that identifies these
semantics.

    /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q
