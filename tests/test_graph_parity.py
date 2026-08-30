"""Purpose: prove the Python graph port against the concrete palette,
measurement, layout, shape, and variable-net values in MeTTaLingo's
color.test.ts, layout.test.ts, shapes.test.ts, and variables.test.ts.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import xml.etree.ElementTree as ET

import pytest
from metta import Grounded, Symbol, parse

import pettagrapher as pg
from pettagrapher.color import (
    PALETTE,
    color_for,
    display_glyph,
    lerp_color,
    node_role,
    role_of,
    role_style_records,
)
from pettagrapher.layout import display_text, layout, node_width
from pettagrapher.model import Graph, atom_to_graph
from pettagrapher.shapes import shape_points
from pettagrapher.variables import variable_links


def _node(name, kind="symbol"):
    graph = Graph()
    return graph.add(name, kind=kind)


def test_role_palette_is_hex_identical_to_color_test_ts():
    expected = {
        "variable": ("#ffa657", "#ffa657"),
        "spaceref": ("#ffa657", "#0d1117"),
        "at": ("#d2a8ff", "#0d1117"),
        "number": ("#79c0ff", "#0d1117"),
        "string": ("#a5d6ff", "#0d1117"),
        "boolean": ("#39c5cf", "#0d1117"),
        "operator": ("#ff7b72", "#0d1117"),
        "control": ("#f2cc60", "#0d1117"),
        "paren": ("#7ee787", "#0d1117"),
        "symbol": ("#454c5a", "#e6edf3"),
    }
    actual = {role: (color.fill, color.text) for role, color in PALETTE.items()}
    assert {role: actual[role] for role in expected} == expected
    assert actual["parallel"] == expected["boolean"]
    assert actual["join"] == expected["boolean"]
    assert actual["async"] == expected["at"]
    assert (color_for(_node("", "dot")).fill, color_for(_node("", "dot")).text) == (
        "#6e7681",
        "#e6edf3",
    )
    styles = role_style_records(editor_aliases=True)
    assert styles["variable"]["border"] == styles["variable"]["fill"] == "#ffa657"
    assert styles["variable"]["borderOpacity"] == 1
    assert styles["symbol"]["shape"] == "rounded"
    assert styles["join"]["shape"] == "bar"
    assert styles["list"] == styles["paren"]


def test_collapse_is_a_role_colored_join_bar_in_static_graphs():
    source = pg.graph_svg(parse("(collapse (superpose (a b)))"))
    assert 'class="box mg-join"' in source
    assert 'height="8"' in source
    assert 'fill="#39c5cf"' in source
    assert 'stroke="#39c5cf"' in source


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("$x", "variable"),
        ("&self", "spaceref"),
        ("@doc", "at"),
        ("42", "number"),
        ("-3.5", "number"),
        ('"hi"', "string"),
        ("True", "boolean"),
        ("False", "boolean"),
        ("=", "operator"),
        ("!=", "operator"),
        ("->", "operator"),
        (":", "operator"),
        ("if", "control"),
        ("case", "control"),
        ("collapse", "join"),
        ("hyperpose", "parallel"),
        ("+", "operator"),
        ("*", "operator"),
        ("and", "operator"),
        ("fact", "symbol"),
        ("١", "symbol"),
    ],
)
def test_role_classification_matches_color_test_ts(name, expected):
    assert role_of(name) == expected


def test_retained_atom_species_override_lookalike_display_text():
    symbol = next(iter(atom_to_graph([Symbol("42")]).nodes.values()))
    number = next(iter(atom_to_graph([Grounded(42)]).nodes.values()))
    assert symbol.name == number.name == "42"
    assert node_role(symbol) == "symbol"
    assert node_role(number) == "number"


def test_glyphs_and_node_widths_match_measure_ts():
    expected_glyphs = {
        "*": "×",
        "-": "−",
        "->": "→",
        ">=": "≥",
        "and": "∧",
        "=": "≡",
        "!=": "≠",
        "fact": "fact",
    }
    assert {name: display_glyph(name) for name in expected_glyphs} == expected_glyphs
    expected_widths = {
        ("*", "symbol"): ("×", 24),
        ("->", "symbol"): ("→", 24),
        ("fact", "symbol"): ("fact", 40),
        ("hello", "symbol"): ("hello", 47),
        ("$x", "symbol"): ("$x", 26),
        ("😀", "symbol"): ("😀", 26),
        ("", "list"): ("( )", 33),
        ("", "dot"): ("•", 24),
    }
    assert {
        spec: (display_text(_node(*spec)), node_width(_node(*spec))) for spec in expected_widths
    } == expected_widths


def test_layout_positions_match_layout_test_ts_geometry():
    graph = Graph()
    head = graph.add("+", node_id="head")
    first = graph.add("1", node_id="a")
    second = graph.add("2", node_id="b")
    third = graph.add("3", node_id="c")
    graph.connect(head.id, first.id)
    graph.connect(head.id, second.id)
    graph.connect(head.id, third.id)
    layout(graph)
    assert {node.id: (node.x, node.y) for node in graph.nodes.values()} == {
        "head": (50, 0),
        "a": (12, 48),
        "b": (50, 48),
        "c": (88, 48),
    }

    single = Graph()
    node = single.add("x")
    layout(single, origin_x=5, origin_y=7)
    assert (node.x, node.y) == (17, 7)


def test_angle_sampled_shapes_match_shapes_test_ts_values():
    assert all(
        len(shape_points(_node(name), 40)) == 40
        for name in ("*", "42", "$x", "if", "fact", "True")
    )
    operator = shape_points(_node("="), 8)
    expected = [
        (12, 0),
        (5.739130434782608, 5.7391304347826075),
        (0, 11),
        (-5.7391304347826075, 5.739130434782608),
        (-12, 0),
        (-5.739130434782609, -5.7391304347826075),
        (0, -11),
        (5.739130434782607, -5.739130434782609),
    ]
    for actual, reference in zip(operator, expected, strict=True):
        assert actual == pytest.approx(reference)
    variable = shape_points(_node("$x"), 8)
    assert variable[0] == pytest.approx((13, 0))
    assert variable[1] == pytest.approx((8.334913131561027, 8.334913131561025))
    assert len(shape_points(_node("if"), 40)) == 40
    assert shape_points(_node("aa"), 40) != shape_points(_node("if"), 40)


def test_variable_net_matches_variables_test_ts_chain_and_positions():
    graph = atom_to_graph(
        [parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")]
    )
    assert variable_links(graph) == [("n2", "n5"), ("n5", "n8"), ("n8", "n11")]
    assert [
        (graph.nodes[left].x, graph.nodes[left].y, graph.nodes[right].x, graph.nodes[right].y)
        for left, right in variable_links(graph)
    ] == [(13, 96, 53, 144), (53, 144, 131, 144), (131, 144, 171, 240)]

    separate_rules = atom_to_graph(
        [parse("(= (id $x) $x)"), parse("(= (const $y) 1)")]
    )
    assert len(variable_links(separate_rules)) == 1
    left, right = variable_links(separate_rules)[0]
    assert separate_rules.nodes[left].name == "$x"
    assert separate_rules.nodes[right].name == "$x"


def test_oklab_midpoint_matches_color_ts_exactly():
    assert lerp_color("#ff0000", "#00ff00", 0) == "#ff0000"
    assert lerp_color("#ff0000", "#00ff00", 1) == "#00ff00"
    assert lerp_color("#0000ff", "#ffff00", 0.5) == "#6cabc7"


def test_existing_block_view_uses_mettalingo_site_palette():
    svg = pg.term_svg(parse('(outer (* $x 7) "s" &self @ True)'))
    assert 'fill="#2b313b"' in svg
    assert 'fill="#21262d"' in svg
    assert "#3d444d" in svg
    assert 'class="blk-hole-text"' in svg
    assert 'fill="#ffa657" stroke="none"' in svg
    assert 'fill="#1b1d23" opacity="1"' in svg
    assert '>×</text>' in svg
    assert 'fill="#ff7b72"' in svg
    assert 'fill="#d2a8ff"' in svg
    assert 'fill="#79c0ff"' in svg
    assert 'fill="#a5d6ff"' in svg


def test_graph_svg_draws_reference_shapes_edges_and_directives():
    atom = parse("(= (id $x) (if True $x 0))")
    svg = pg.graph_svg(
        atom,
        directives=[
            "(color (id $x) red)",
            "(highlight if)",
            "(focus if)",
            '(label if "branch")',
            "(size True 3)",
        ],
        selection=["if", "$x"],
        labels={"(id $x)": "answer", "0": ("failed", True)},
    )
    ET.fromstring(svg)
    assert 'fill="#f85149"' in svg
    assert 'class="mg-viz-hi"' in svg
    assert 'data-focused="true"' in svg
    assert 'scale(1.400)' in svg
    assert ">branch</text>" in svg
    assert 'class="mg-var-link"' not in svg
    assert 'class="mg-sel primary"' in svg
    assert 'class="mg-sel"' in svg
    assert '<text class="mg-result" x="0" y="24">answer</text>' in svg
    assert '<text class="mg-result error" x="0" y="24">failed</text>' in svg
    assert svg.count('class="mg-edge"') == 8 * 6
    assert "×" not in svg and "≡" in svg


def test_directive_errors_are_precise():
    with pytest.raises(ValueError, match="matched no graph node"):
        pg.graph_svg(parse("(f 1)"), directives=["(highlight missing)"])
    with pytest.raises(ValueError, match="unsupported visualization directive"):
        pg.graph_svg(parse("(f 1)"), directives=["(blink f)"])
    with pytest.raises(ValueError, match="finite number"):
        pg.graph_svg(parse("(f 1)"), directives=["(size f nope)"])
    with pytest.raises(ValueError, match="named grapher color"):
        pg.graph_svg(parse("(f 1)"), directives=["(color f chartreuse)"])
    with pytest.raises(ValueError, match="valid CSS hex color"):
        pg.graph_svg(parse("(f 1)"), directives=['(color f "#12345")'])
