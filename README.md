# pettagrapher

MeTTa structure, editing, and reductions through the `metta` library's
public surface. A program can be edited as the connected node graph from
MeTTaLingo or as nested blocks. Both views read and write the same atom
graph. Static pages retain the dark palette, math glyphs, semantic shapes,
tidy layout, and variable nets. Spaces stack their atoms, and derivations
show every call, answer, and firing equation.

Every page is one self-contained HTML file. There are no scripts, fonts,
images, or stylesheets to fetch. `dot()` exports Graphviz source for tools
that speak it.

## Edit a program

`editor_page()` writes the graph, source parser, serializer, block editor,
completion finder, viewport controls, reduction player, and GIF encoder
into one HTML file.

    import pettagrapher as pg

    source = """(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
    (fact 5)"""
    pg.save(pg.editor_page(source), "editor.html")

The Graph view supports node dragging, connector dragging, selection,
adding and deleting nodes, double-click text editing, completion choices,
rubber-band selection, panning, cursor-centered zoom, tidy layout, and
fit. Double-click an input port to disconnect its incoming edges. The
Blocks view supports leaf editing, insertion, deletion, keyboard movement,
and drag reordering. Applying the source text rebuilds the same graph.
Saving source downloads one canonical MeTTa form per graph head.

The mounted page also exposes the chainable browser DSL. Its `grapher`
property is the lower-level editor API. `gif()` returns the encoded Blob
after starting the same download as the button.

    const editor = window.grapher(".pe-shell")
      .load("(= (double $x) (+ $x $x))\n(double 4)")
      .blocks()
      .palette("teal")
      .fit()
      .play();

    const gif = await editor.gif();
    console.log(gif.type); // image/gif

An offline editor still performs every editing and serialization operation.
Pass trace events to embed a reduction that it can play without a server.

    events = m.trace("!(fact 5)")
    page = pg.editor_page(source, trace=events, autoplay=False, loop=True)

PeTTa uses SWI-Prolog, so its evaluator cannot run in the browser. Pressing
Play or Evaluate in an offline page reports that evaluation needs
`python -m pettagrapher serve`. It does not substitute a JavaScript
interpreter or return an estimated result.

## Serve the real evaluator

`serve()` binds to loopback, serves the editor, and answers its same-origin
evaluate, trace, and directive requests with the supplied PeTTa instance.

    from metta import space
    import pettagrapher as pg

    m = space()
    m.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    server = pg.serve(m, "(fact 5)", loop=True)
    print(server.url)
    input("Press Enter to stop\n")
    server.close()

The command-line form reads an optional source file and blocks until
Ctrl-C.

    python -m pettagrapher serve program.metta --port 8765 --loop

All engine calls run on one `metta.parallel` worker holding its own Prolog
engine, so every call into the shared runtime is serialised. Each evaluation
gets a fresh scratch space seeded with the atoms currently stored in `m`.
The edited program is loaded into that scratch. Explicit `!` forms are
queries when an API client supplies them. The graph editor serializes no
query markers, so Evaluate runs every head except `=` definitions and `:`
type declarations. Genuine results appear below their graph node and block.
Play traces the last such head. The scratch is dropped after the request,
including any evaluation side effects. The base instance is never changed
by an editor request.

PeTTa's trace records compiled MeTTa function calls. A query handled wholly
by a grounded builtin can therefore return no trace events. The server then
runs that query once in another discarded scratch and emits a call and exit
boundary around the real answer. The trace response marks that case with
`syntheticBoundary: true`. No internal builtin steps are claimed.

The server accepts `127.0.0.1` or `localhost` only. It does not provide a
remote deployment or an authentication mode.

## Live editor directives

The served editor watches a second space, `&grapher` by default. Put the
four live editor directives there.

    viz = m.space("&grapher")
    viz.add(
        m.parse("(color fact red)"),
        m.parse("(highlight if)"),
        m.parse("(focus (fact 5))"),
        m.parse("(size $n 2)"),
    )

The browser posts an empty JSON object to `/api/directives` every 400 ms.
The server enumerates the directive space and returns its canonical sources
in lexical order plus a SHA-256 version of that list. A changed
version replaces the current visual overlays. Targets match a node name or
an exact composed subterm. Removing an atom removes its overlay on the next
poll. Raw `size` values are min-max normalized across all matches to the
range 0.8 through 2. A single value uses the midpoint 1.4, and the graph is
laid out again with the scaled widths. `focus` frames all matching nodes.
An unsupported directive or invalid size is an error. The browser
stops the directive watch and shows that error instead of ignoring it.

Source can also carry a `(style ...)` block or an explicit
`(add-atom &grapher DIRECTIVE)` form. The editor removes those forms from
the node graph, applies their bare directives, and writes them back as one
canonical `(style ...)` block when it serializes source. Served-space
directives remain external and are not written into the program.

## Draw a program

`graph_page()` accepts one atom or an iterable of atoms. Its `directives`
argument accepts ordinary PeTTa atoms. Targets match an exact node name
or an exact composed subterm.

    import pettagrapher as pg
    from metta import parse

    rule = parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    query = parse("(fact 5)")
    directives = [
        parse("(color (fact 5) red)"),
        parse("(highlight if)"),
        parse("(focus (fact 5))"),
        parse("(size $n 4)"),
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

`reduction_page()` calls `m.trace(source)` and embeds every call and exit
as JSON. The inline vanilla JavaScript morphs the SVG between the events.
The query runs for real, so executable source includes `!`.

    import pettagrapher as pg
    from metta import space

    m = space()
    m.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    pg.save(pg.reduction_page(m, "!(fact 3)"), "reduction.html")

The page starts playing on load and also provides Prev, Next, Play, Replay,
and Export GIF controls. Pass `autoplay=False` to leave it at the first
frame. Pass `loop=True` to hold briefly on the last frame and restart from
the first. The editor accepts the same keyword options. Both players honor
the browser's reduced-motion setting.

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

Everything here takes a Space, the handle `run`, `eval`, `add`, `match` and
`trace` live on. `metta.space()` mints an anonymous one and
`metta.engine().self` names the shared `&self`.

The suite finds the PeTTa workspace checkout at `../PyPeTTa1/PeTTa`, or
wherever `PETTA_PYTHON` names. There is no second candidate: discovery
refuses with the paths it checked rather than selecting a checkout of a
different shape.

    /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q
