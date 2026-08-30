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
hide inside one proof step. Pettagrapher inserts the rule body with hollow
variables, then adds a distinct substitution frame. Each bound value travels
along a solid gold curve clipped from its observed source to the highlighted
border of every matching variable hole. The curve reveals from source to
destination while the value travels, and its arrowhead appears only as the
route reaches the hole. Arrowheads scale with the measured visible curve
length after border clipping, so a short transfer does not end in an oversized
marker. Before movement begins, the travelling token takes over at the keyed
source node, so an arrow never starts from an unrepresented coordinate. The
target border brightens once on arrival and decays once during handoff. The
next frame materializes the substituted expression, growing each Blocks glyph
from the variable hole's center while each Graph node morphs into the value's
normal semantic shape, such as a number circle or a control diamond.
These transfers are visual metadata and never atoms inserted into the PeTTa
program. Pettagrapher does not add a separate binding caption or card.

Pass `show_pruned=True` to retain traced calls with no exit and structural
`superpose` branches whose public `eval_status()` is `empty`. Each appears as
a call followed by a labelled pruned frame before playback returns to PeTTa's
unchanged final answer. The option is off by default because a transparent
search trace can be much longer than its successful proof.

The resource limits are independent. `max_steps` bounds analysed semantic
states, and `max_events` bounds the completed public PeTTa trace. Neither is a
GIF interpolation count and neither changes evaluator semantics.
`frames_per_step`, `morph_ms`, `step_ms`, and `max_frames` control rendered
samples after semantic analysis. By default a 550 ms morph is sampled at a
20 ms target interval and each settled state is held for 120 ms. When the
frame budget requires fewer samples, pettagrapher redistributes the same morph
duration instead of speeding through it. `max_frames` must still fit every
semantic state because raster budgeting never deletes reductions. `scale`
multiplies the chosen output width
and its proportional height without adding or removing states. Dimensions,
total pixels, and output bytes are also bounded and fail with an error when
exceeded. The caller's Space is never mutated.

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
      (= (setting animation morph-ms) 700)
      (= (setting evaluation show-pruned) True)
      (= (setting activation expansion) 1.5)
      (= (setting activation blur) 0.85)
      (= (setting substitution arrow-min-length) 5)
      (= (setting substitution arrow-max-length) 10)
      (= (setting substitution arrow-length-ratio) 0.07)
    """)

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

The supported equations are:

Blocks use one orthogonal structural handoff in hosted playback and direct GIFs.
Shared contours with the same topology retain their identity. A row contour and
a stacked contour switch topology inside an interpolated, non-collapsing root
container, so their cubic control points are never twisted into each other and
the active value never floats outside the structure. Removed content scales out
before new content scales in, while each entering child follows its parent
position. Binding tokens keep the bound Atom's glyph color and typography while
using the destination container's background. An interrupted transition resumes
from the geometry already on screen.

| Family | Keys | Values |
|---|---|---|
| `output` | `view`, `width`, `scale`, `max-frames` | `blocks`, `graph`, or `side-by-side`; positive dimensions and limits |
| `editor` | `view` | `graph` or `blocks` |
| `animation` | `frames-per-step`, `hold-ms`, `step-ms`, `morph-ms` | positive frame count or `auto`; millisecond values |
| `evaluation` | `max-steps`, `max-events`, `show-pruned` | positive limits and `True` or `False` |
| `playback` | `autoplay`, `loop` | `True` or `False` |
| `activation` | `expansion`, `blur`, `opacity` | positive silhouette expansion, non-negative blur, and opacity from 0 through 1 |
| `blocks` | `axis-order`, `axis-split`, `content-exit-end`, `content-enter-start`, `topology-exit-end`, `topology-enter-start` | axis order; first-axis fraction; non-overlapping content and incompatible-contour handoff boundaries strictly between 0 and 1 |
| `substitution` | `curve-distance-ratio`, `curve-min-bend`, `curve-max-bend`, `fan-spacing`, `overlap-padding`, `fanout-split-start-ratio`, `fanout-split-end-ratio` | finite geometry values; the fan-out start must be less than its end |
| `substitution` | `stroke-width`, `target-stroke-width`, `target-glow-start`, `target-glow-exit-fraction` | positive widths, a glow start below 1, and a positive decay fraction at most 1 |
| `substitution` | `route-opacity`, `source-opacity`, `source-anchor-ratio`, `materialize-scale-start`, `materialize-move-start` | opacities, source center-to-boundary anchor ratio, Blocks arrival scale, and the fraction before an arrived glyph joins its new layout |
| `substitution` | `arrow-length-ratio`, `arrow-min-length`, `arrow-max-length`, `arrow-width-ratio`, `arrow-reveal-start` | finite arrow geometry and a reveal fraction below 1 |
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

All server engine calls run on one `m.pool(workers=1)` worker holding its own Prolog
engine, so every call into the shared runtime is serialised. Each evaluation
gets `m.copy()`, which preserves the base space's facts, equations, and
grounded identities while keeping request writes isolated. Stored forms enter
that scratch through `add()`, and queries use `eval(atom)`. Play completes
that evaluation before the separate `derivation(atom)` analysis pass begins.
Explicit `!` forms execute in document order, so a query observes only the
stored forms and earlier query side effects that precede it. The graph editor serializes no
query markers, so Evaluate runs every head except `=` definitions and `:`
type declarations. Genuine results appear below their graph node and block.
Play analyses the last such head. The scratch is dropped after the request,
including any evaluation side effects. The base instance is never changed
by an editor request.

A grounded builtin can have a completed answer without a firing equation.
The server emits a labelled query-to-answer boundary in that case and marks
the response with `syntheticBoundary: true`. It does not claim internal steps
that the completed derivation did not record.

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
morphs the SVG through the rule silhouette, an extra substitution transfer
frame, the materialized semantic shapes, nested reductions, recursive trace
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

The suite finds the PeTTa workspace checkout at `../PyPeTTa1/PeTTa`, or
wherever `METTA_PYTHON` names the `extensions/python` directory. It sets
`METTA_PATH` for that checkout. There is no second candidate: discovery
refuses with the paths it checked rather than selecting a checkout of a
different shape.

Version 0.4 targets the Python surface on PeTTa's `petta` branch and requires
Python 3.12 or later. The branch currently reports the same `pymetta` package
version as older layouts. Install the tested private checkout before
pettagrapher until PeTTa publishes a package version that identifies these
semantics.

    /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q
