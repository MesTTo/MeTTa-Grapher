"""Purpose: the drawn output, verified structurally: blocks nest as terms
do, labels survive escaping, pages are self-contained, derivations render
their steps, and the Graphviz export parses as a digraph.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import pytest
from metta import Expression, S, V

import pettagrapher as pg


@pytest.fixture()
def m(metta):
    with metta.metta.space() as space:
        yield space


def test_terms_render_as_nested_blocks():
    svg = pg.term_svg(S.likes(S.cat, 9))
    assert svg.count("<svg") == 1 and svg.count("</svg>") == 1
    assert 'class="blk-block"' in svg
    assert svg.count('class="blk-glyph"') == 3
    assert ">likes<" in svg and ">9<" in svg
    nested = pg.term_svg(S.a(S.b(V.x)))
    assert nested.count('class="blk-block"') == 3
    assert ">$x<" in nested and 'class="blk-hole-text"' in nested


def test_collapse_is_a_cyan_block_in_blocks_too():
    """It reads at the same size as every other block, not as a flat bar.

    A block 8 units tall could not hold the word `collapse`, so it was drawn
    at font-size 9 and spilled out of its own shape.
    """
    svg = pg.term_svg(S.collapse(S.superpose((S.a, S.b))))
    assert 'fill="#39c5cf"' in svg
    assert 'font-size="9"' not in svg
    assert ">collapse<" in svg


def test_labels_escape_and_strings_stay_quoted():
    svg = pg.term_svg(S["<html>"]("a&b"))
    assert "&lt;html&gt;" in svg and "&amp;" in svg
    assert "&quot;a&amp;b&quot;" in svg


def test_space_page_lists_every_atom(m):
    m.add(S.edge(S.a, S.b), S.edge(S.b, S.c))
    page = pg.space_page(m)
    assert page.count('class="pg-row"') == 2
    assert page.startswith("<!doctype html>")
    assert "http" not in page.split("xmlns")[0]  # no external assets


def test_derivation_page_shows_the_proof(m):
    m.run("(= (double $n) (* 2 $n))")
    page = pg.derivation_page(m, "(double 4)")
    assert "proof 1" in page
    assert ">double<" in page and ">8<" in page
    assert "by" in page  # the firing equation is named


def test_derivation_page_normalizes_engine_variables_deterministically(m):
    with m.metta.space() as space:
        space.run("(= (pg-proof-stable $x) (+ $x $x))")
        first = pg.derivation_page(space, "(pg-proof-stable 3)")
        second = pg.derivation_page(space, "(pg-proof-stable 3)")
    assert first == second
    assert "$_0" in first


def test_dot_exports_a_digraph():
    source = pg.dot(S.likes(S.cat, S.of(V.x)))
    assert source.startswith("digraph term {")
    assert source.rstrip().endswith("}")
    assert source.count("->") == 5  # two children + nested holder's two
    assert 'label="likes"' in source and 'label="$x"' in source


def test_save_round_trips(tmp_path):
    path = pg.save(pg.term_page(Expression((S.ok,))), str(tmp_path / "t.html"))
    assert (tmp_path / "t.html").read_text().startswith("<!doctype html>")
    assert path.endswith("t.html")
