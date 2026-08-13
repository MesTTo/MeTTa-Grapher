# pettagrapher

MeTTa structure, drawn through the `petta` library's public surface. A
program renders as the connected node graph from MeTTaLingo, with its
dark palette, math glyphs, semantic shapes, tidy layout, and variable
nets. A term can still render as nested blocks. Spaces stack their atoms,
and derivations show every call, answer, and firing equation.

Every page is one self-contained HTML file. There are no scripts, fonts,
images, or stylesheets to fetch. `dot()` exports Graphviz source for tools
that speak it.

## Draw a program

`graph_page()` accepts one atom or an iterable of atoms. Its `directives`
argument accepts ordinary PeTTa atoms. Targets match an exact node name
or an exact composed subterm.

    import pettagrapher as pg
    from petta import parse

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
    from petta import MeTTa

    m = MeTTa()
    m.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    pg.save(pg.reduction_page(m, "!(fact 3)"), "reduction.html")

The page starts playing on load and also provides Prev, Next, Play, and
Replay controls. It honors the browser's reduced-motion setting.

## Other views

`term_svg()` and `term_page()` draw nested blocks. `space_page()` draws
every stored atom. `derivation_page()` draws proof trees. `dot()` emits a
Graphviz digraph. `save()` writes any page and returns its path.

Tests find a petta checkout beside this repository or through
`PETTA_PYTHON`.

    /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q
