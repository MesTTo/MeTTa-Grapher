# pettagrapher

MeTTa structure, drawn. Built on the `petta` library's public surface
alone: a term renders as nested blocks, the reading MeTTaLingo's grapher
proved for MeTTa structure; a space renders as its atoms stacked; a
derivation renders as its proof tree with every call, answer and firing
equation visible. Every page is one self-contained HTML file with no
external assets, so `python3 -m http.server` in the output folder is the
whole deployment; `dot()` exports Graphviz source for the tools that
speak it.

    import pettagrapher as pg
    from petta import MeTTa

    m = MeTTa()
    m.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    pg.save(pg.derivation_page(m, "(fact 3)"), "out.html")

Tests find a petta checkout beside this repository or through
`PETTA_PYTHON`.
