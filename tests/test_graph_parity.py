"""Purpose: prove the Python graph port against the concrete palette,
measurement, layout, shape, and variable-net values in MeTTaLingo's
color.test.ts, layout.test.ts, shapes.test.ts, and variables.test.ts.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import re
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest
from metta import Expression, Grounded, Symbol, parse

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
from pettagrapher.layout import (
    CHAR_W,
    MAX_TEXT,
    PAD_X,
    display_text,
    layout,
    node_width,
)
from pettagrapher.blocks import Primitive, interpolate
from pettagrapher.editor import _EDITOR_SCRIPT
from pettagrapher.model import Graph, atom_to_graph
from pettagrapher.shapes import sample_shape, shape_points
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
    assert styles["join"]["shape"] == styles["parallel"]["shape"] == "hexagon"
    assert styles["list"] == styles["paren"]


def test_collapse_is_drawn_as_the_dual_of_hyperpose():
    """`collapse` gathers what `hyperpose` fans out, so they are drawn alike.

    `collapse` used to be a `bar`, a shape 8 units tall with no room for a
    label: its own name was drawn at font-size 9 and hung out of both ends,
    and the animated renderer, which samples a shape at equal angles around
    its centre, could not describe a box that flat at all and drew it as a
    lens. What a collapse DOES is drawn by the gathering itself: its
    alternatives stand apart and then become the members of one term.
    """
    source = pg.graph_svg(parse("(collapse (superpose (a b)))"))
    assert 'class="box mg-join"' not in source
    assert 'height="8"' not in source
    assert 'fill="#39c5cf"' in source
    assert 'stroke="#39c5cf"' in source
    assert ">collapse<" in source
    # The same outline hyperpose gets, at the same width.
    assert sample_shape("join", 90, 24) == sample_shape("parallel", 90, 24)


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


def test_a_long_atom_is_shortened_rather_than_drawn_as_a_line():
    """A node wider than the stage is not read as text, it is read as a line.

    It also sets the scale for everything else, because the arrangement is
    scaled to fit its widest thing. PeTTa's examples hold an atom of 1301
    characters, which is a node 9119 units wide against an 800-unit stage.
    """
    message = (
        '"subtract-atom: the atom is unbound, so no single occurrence is '
        'named; use remove-atom to drain every atom, or name a pattern"'
    )
    node = _node(message, "symbol")

    drawn = display_text(node)

    assert node_width(node) == MAX_TEXT * CHAR_W + PAD_X
    # Shortened in the middle, so the string keeps both of its quotes: what it
    # is stays readable at the front and it still ends like a string.
    assert drawn.startswith('"subtract-atom')
    assert drawn.endswith('pattern"')
    assert "\u2026" in drawn
    # And the full text is still on the record, which is what the editor and
    # any tooltip read.
    assert node.name == message

    # The budget is in UTF-16 units, the unit the width is measured in.
    # Counting characters instead left 48 astral characters measuring 96 and
    # drawing a 684-unit node, which is what the limit exists to prevent.
    astral = _node("\U0001f600" * 60, "symbol")
    assert node_width(astral) <= MAX_TEXT * CHAR_W + PAD_X
    # Nothing short is touched.
    assert display_text(_node("parent", "symbol")) == "parent"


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
    """The chain is the reference's; the x positions deliberately are not.

    MeTTaLingo's tidy layout centres a node between its children and spends
    width only on leaves, so a node WIDER than the subtree under it hangs over
    whatever sits beside it. Drawing a program's forms side by side made that
    visible: `descendants-of` overlapped `children-of`, and one corpus program
    had 140 sibling overlaps in 25 frames. A node now reserves its own width,
    which moves x and leaves y and the variable chain untouched.
    """
    graph = atom_to_graph(
        [parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")]
    )
    assert variable_links(graph) == [("n2", "n5"), ("n5", "n8"), ("n8", "n11")]
    assert [
        (graph.nodes[left].y, graph.nodes[right].y)
        for left, right in variable_links(graph)
    ] == [(96, 144), (144, 144), (144, 240)]
    assert [
        (graph.nodes[left].x, graph.nodes[left].y, graph.nodes[right].x, graph.nodes[right].y)
        for left, right in variable_links(graph)
    ] == [(20, 96, 67, 144), (67, 144, 145, 144), (145, 144, 185, 240)]

    # The property the numbers above exist to protect.
    rows: dict[float, list] = {}
    for node in graph.nodes.values():
        rows.setdefault(node.y, []).append(node)
    for row in rows.values():
        row.sort(key=lambda node: node.x)
        for left, right in zip(row, row[1:], strict=False):
            gap = (right.x - right_width(right) / 2) - (left.x + right_width(left) / 2)
            assert gap >= 0, f"{left.name} overlaps {right.name}"


def right_width(node):
    from pettagrapher.layout import node_width

    return node_width(node)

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


def _lift_player_functions(script, names):
    """The named declarations, sliced out of the shipped player script.

    A `function f(...) {` runs to the line that is exactly `}`; a
    `const f = ... ;` arrow is its own line. Sliced by lines rather than by a
    pattern, so a brace inside a string or a comment cannot end one early.
    """
    lines = script.splitlines()
    lifted = []
    for name in names:
        opening = next(
            (
                index
                for index, line in enumerate(lines)
                if line.startswith(f"function {name}(")
                or line.startswith(f"const {name} = ")
            ),
            None,
        )
        assert opening is not None, f"{name} is no longer in the player script"
        if lines[opening].startswith("const "):
            lifted.append(lines[opening])
            continue
        closing = next(
            index
            for index in range(opening + 1, len(lines))
            if lines[index] == "}"
        )
        lifted.append("\n".join(lines[opening : closing + 1]))
    return lifted


def test_emergence_matches_between_python_and_the_player():
    """The produced half of a rewrite moves the same in both renderers.

    A GIF is drawn by frames._emerge and the hosted player by the script's own
    emergePlacement, and the two were written apart: the first version of this
    shipped in Python only, so the browser cross-faded a node into place while
    the GIF grew it out of the redex. The player's own functions are lifted
    from the shipped script and RUN, rather than eyeballed beside the Python.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import _emerge

    lifted = _lift_player_functions(
        _TRACE_SCRIPT, ("lerp", "singlePlacement", "emergePlacement")
    )
    slot = {
        "key": "k",
        "x": 50.0,
        "y": 96.0,
        "text": "2",
        "textColor": "#0d1117",
        "fill": "#79c0ff",
        "border": "#79c0ff",
        "borderOpacity": 1.0,
        "role": "value",
        "hollow": False,
        "active": False,
        "control": False,
        "label": "",
        "points": [[12.0, 0.0], [0.0, 11.0], [-12.0, 0.0], [0.0, -11.0]],
    }
    origin = {**slot, "key": "o", "x": 69.0, "y": 96.0}
    amounts = [0.1, 0.3, 0.5, 0.7, 1.0]

    driver = "\n".join(
        [
            *lifted,
            f"const slot = {json.dumps(slot)};",
            f"const origin = {json.dumps(origin)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) => {",
            "  const placed = emergePlacement(slot, origin, t, t);",
            "  return [placed.x, placed.y, placed.points, placed.op];",
            "})));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for (x, y, points, opacity), amount in zip(json.loads(ran.stdout), amounts):
        placement = _emerge(slot, origin, amount, amount)
        assert round(x, 6) == round(placement["x"], 6), amount
        assert round(y, 6) == round(placement["y"], 6), amount
        assert round(opacity, 6) == round(placement["opacity"], 6), amount
        assert [[round(a, 6), round(b, 6)] for a, b in points] == [
            [round(a, 6), round(b, 6)] for a, b in placement["points"]
        ], amount


def test_absorption_matches_between_python_and_the_player():
    """The consumed half of a rewrite moves the same in both renderers.

    The mirror of the emergence test above, and it exists for the same reason:
    a GIF is drawn by frames._absorb and the hosted player by the script's own
    absorbPlacement, so the two have to be run against each other rather than
    read side by side.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import _absorb

    lifted = _lift_player_functions(
        _TRACE_SCRIPT,
        (
            "lerp",
            "ABSORB_FLOOR",
            "DEPARTURE",
            "leaving",
            "singlePlacement",
            "departingPlacement",
            "absorbPlacement",
        ),
    )
    slot = {
        "key": "k",
        "x": 50.0,
        "y": 96.0,
        "text": "2",
        "textColor": "#0d1117",
        "fill": "#79c0ff",
        "border": "#79c0ff",
        "borderOpacity": 1.0,
        "role": "value",
        "hollow": False,
        "active": False,
        "control": False,
        "label": "",
        "points": [[12.0, 0.0], [0.0, 11.0], [-12.0, 0.0], [0.0, -11.0]],
    }
    anchor = {**slot, "key": "a", "x": 69.0, "y": 48.0}
    amounts = [0.1, 0.3, 0.5, 0.7, 1.0]

    driver = "\n".join(
        [
            *lifted,
            f"const slot = {json.dumps(slot)};",
            f"const anchor = {json.dumps(anchor)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) => {",
            "  const placed = absorbPlacement(slot, anchor, t, t);",
            "  return [placed.x, placed.y, placed.points, placed.op];",
            "})));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for (x, y, points, opacity), amount in zip(json.loads(ran.stdout), amounts):
        placement = _absorb(slot, anchor, amount, amount)
        assert round(x, 6) == round(placement["x"], 6), amount
        assert round(y, 6) == round(placement["y"], 6), amount
        assert round(opacity, 6) == round(placement["opacity"], 6), amount
        assert [[round(a, 6), round(b, 6)] for a, b in points] == [
            [round(a, 6), round(b, 6)] for a, b in placement["points"]
        ], amount


def test_a_node_goes_to_the_point_where_the_rewrite_consumed_it():
    """`(+ 40 2)` -> `42` draws its arguments converging, not fading in place.

    The argument that matters is not that something moved but WHERE it went:
    both arguments have to end up at the node `42` is produced from, because
    that is the one place the rewrite glued its replacement in. A form with
    nothing surviving above it has no such place and still fades where it
    stands, which is the other half of the rule.
    """
    import math

    from metta import Space

    from pettagrapher.anim import frames_payload, program_reduction
    from pettagrapher.frames import interpolate, prepare_frame
    from pettagrapher.settings import GrapherSettings

    raw, _queries, _skipped, boundary = program_reduction(Space("&self"), "!(+ 40 2)")
    frames = frames_payload(
        raw, settings=GrapherSettings(), synthetic_boundary=boundary
    )["frames"]

    contraction = frames[0], frames[1]
    before = {node["key"]: node for node in contraction[0]["nodes"]}
    after = {node["key"]: node for node in contraction[1]["nodes"]}
    leaving = before.keys() - after.keys()
    assert sorted(before[key]["text"] for key in leaving) == ["+", "2", "40"]

    produced_from = set((contraction[0].get("emerges") or {}).values())
    assert len(produced_from) == 1
    gluing = before[next(iter(produced_from))]

    # Read just before a leaving node is done, which is `_DEPARTURE` into the
    # step and not the end of it: what is going goes in the first part, so the
    # replacement is not arriving underneath something still half there.
    landed = {
        node["key"]: node
        for node in interpolate(
            prepare_frame(contraction[0]), prepare_frame(contraction[1]), 0.42
        )["nodes"]
    }
    prepared = {slot["key"]: slot for slot in prepare_frame(contraction[0])["slots"]}
    radius = lambda points: max(math.hypot(x, y) for x, y in points)  # noqa: E731
    for key in leaving:
        placed, start = landed[key], before[key]
        began = math.hypot(start["x"] - gluing["x"], start["y"] - gluing["y"])
        left = math.hypot(placed["x"] - gluing["x"], placed["y"] - gluing["y"])
        assert left <= 0.1 * began + 0.001, f"{start['text']} stopped short"
        assert radius(placed["points"]) <= 0.2 * radius(
            prepared[key]["points"]
        ), f"{start['text']} arrived without closing"

    # The last form has nothing above it, so there is nowhere for it to go.
    final = frames[-2], frames[-1]
    going = {node["key"] for node in final[0]["nodes"]} - {
        node["key"] for node in final[1]["nodes"]
    }
    assert going, "the answer should leave the stage"
    held = {
        node["key"]: node
        for node in interpolate(
            prepare_frame(final[0]), prepare_frame(final[1]), 0.42
        )["nodes"]
    }
    was = {node["key"]: node for node in final[0]["nodes"]}
    for key in going:
        assert math.isclose(held[key]["x"], was[key]["x"], abs_tol=0.001)
        assert math.isclose(held[key]["y"], was[key]["y"], abs_tol=0.001)


@pytest.mark.parametrize("chain", [False, True])
@pytest.mark.parametrize("morph_source", [False, True])
@pytest.mark.parametrize("source_phase", [False, True])
def test_the_binding_stagger_matches_between_python_and_the_player(chain, morph_source, source_phase):
    """Both renderers put the same binding on the same beat.

    The stagger is policy a program can set, so it is carried in the payload
    rather than written into either renderer, and the two readings of it have
    to be run against each other for the GIF and the browser to agree on which
    value is where partway through a frame.
    """
    import json
    import subprocess

    from pettagrapher.substitution import (
        DEFAULT_SUBSTITUTION_MOTION,
        SUBSTITUTION_SCRIPT,
        interpolate_substitutions,
    )

    lifted = _lift_player_functions(SUBSTITUTION_SCRIPT, ("interpolateSubstitutions",))
    records = [
        {
            "variable": name,
            "value": value,
            "originX": 0,
            "originY": 0,
            "targetX": 100,
            "targetY": 40,
            "targetKey": f"h{index}",
            "originWidth": 28,
            "targetWidth": 26,
            "bend": 8,
            "fill": "#79c0ff",
            "phase": "transfer",
        }
        for index, (name, value) in enumerate(
            (("$a", "1"), ("$b", "2"), ("$c", "3"), ("$d", "4"))
        )
    ]
    if chain:
        for index, record in enumerate(records):
            record.update(variable="$a", value="2", sourceKey=f"h{index - 1}")
    previous = [{**record, "phase": "source"} for record in records] if source_phase else []
    amounts = [0.0, 0.15, 0.35, 0.55, 0.75, 1.0]

    driver = "\n".join(
        [
            *lifted,
            f"const records = {json.dumps(records)};",
            f"const previous = {json.dumps(previous)};",
            f"const motion = {json.dumps(DEFAULT_SUBSTITUTION_MOTION.to_json())};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) =>",
            f"  interpolateSubstitutions(previous, records, t, motion, {json.dumps(morph_source)})",
            "    .map((item) => [item.variable, item.progress, item.op, item.tokenOp]))));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for played, amount in zip(json.loads(ran.stdout), amounts):
        drawn = interpolate_substitutions(
            tuple(previous), tuple(records), amount, DEFAULT_SUBSTITUTION_MOTION, morph_source=morph_source
        )
        assert [name for name, _progress, _opacity, _token in played] == [
            placement.variable for placement in drawn
        ], amount
        for (_name, progress, opacity, token), placement in zip(played, drawn):
            assert round(progress, 9) == round(placement.progress, 9), amount
            assert round(opacity, 9) == round(placement.opacity, 9), amount
            assert round(token, 9) == round(placement.token_opacity, 9), amount


def _role_styles() -> dict[str, dict[str, str]]:
    """The role shape table the page hands its own renderer."""
    from pettagrapher.color import ROLE_STYLES

    return {name: {"shape": style.shape} for name, style in ROLE_STYLES.items()}


def test_a_binding_handoff_matches_between_python_and_the_player():
    """The moment a value leaves the term it was read from, drawn twice.

    This one is worth running rather than reading. The player's version named
    a variable that does not exist in it, so every handoff threw a
    ReferenceError, the player stopped mid-animation, and the binding arrows
    simply never appeared. Nothing else noticed: the payload carried the
    records, the Python lane drew them, and the suite was green.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import _source_handoff

    lifted = _lift_player_functions(
        _TRACE_SCRIPT,
        (
            "lerp",
            "tokenPoints",
            "shapePolygon",
            "roundedRect",
            "ellipse",
            "raycast",
            "sourceHandoffPlacement",
        ),
    )
    slot = {
        "key": "k",
        "x": 50.0,
        "y": 96.0,
        "scale": 0.62,
        "text": "$a",
        "textColor": "#ffa657",
        "fill": "#ffa657",
        "border": "#ffa657",
        "borderOpacity": 1.0,
        "role": "variable",
        "hollow": True,
        "active": False,
        "control": False,
        "label": "",
        "points": [[12.0, 0.0], [0.0, 11.0], [-12.0, 0.0], [0.0, -11.0]],
    }
    record = {
        "value": "4",
        "fill": "#79c0ff",
        "textColor": "#0d1117",
        "role": "number",
    }
    amounts = [0.0, 0.25, 0.5, 0.75, 1.0]

    driver = "\n".join(
        [
            "const SHAPE_N = 40;",
            "const CORNER_SEG = 6;",
            "const roleTextColor = () => \"#e6edf3\";",
            # `shapePolygon` reads the role table off the payload, which is the
            # page's, so the harness supplies the same table this lane reads.
            f"const payload = {json.dumps({'roleStyles': _role_styles()})};",
            "const lerpColor = (a, b, t) => (t < 0.5 ? a : b);",
            *lifted,
            f"const slot = {json.dumps(slot)};",
            f"const record = {json.dumps(record)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) => {",
            "  const placed = sourceHandoffPlacement(slot, record, t);",
            "  return [placed.x, placed.y, placed.scale, placed.points];",
            "})));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for (x, y, scale, points), amount in zip(json.loads(ran.stdout), amounts):
        placement = _source_handoff(slot, record, amount)
        assert round(x, 6) == round(placement["x"], 6), amount
        assert round(y, 6) == round(placement["y"], 6), amount
        assert round(scale, 6) == round(placement["scale"], 6), amount
        assert [[round(a, 6), round(b, 6)] for a, b in points] == [
            [round(a, 6), round(b, 6)] for a, b in placement["points"]
        ], amount


def test_the_answer_belt_moves_the_same_way_in_both_renderers():
    """The belt is drawn twice, so the two must agree frame for frame.

    An answer coming off the line travels from the call it came out of into
    its slot; everything already on the belt slides, because the belt scrolls
    as one belt. Shipping that in Python only would have the GIF fly an answer
    in while the browser faded it, which is the drift this file exists to stop.
    The player's own function is lifted from the shipped script and RUN.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import interpolate_tray

    lifted = _lift_player_functions(_TRACE_SCRIPT, ("lerp", "interpolateTray"))
    before = {
        "x": 12.0, "y": 384.0, "width": 776.0, "height": 44.0, "lanes": 1,
        "laneHeight": 30.0, "itemHeight": 22.0, "hidden": 0, "total": 1,
        "items": [{"key": "h0#0", "text": "42", "x": 32.0, "y": 406.0,
                   "width": 26.0, "lane": 0}],
    }
    after = {
        **before, "total": 2,
        "items": [
            {"key": "h0#0", "text": "42", "x": 26.0, "y": 406.0, "width": 26.0, "lane": 0},
            {"key": "h2#0", "text": "7", "x": 59.0, "y": 406.0, "width": 24.0,
             "lane": 0, "originX": 410.0, "originY": 120.0},
        ],
    }
    amounts = [0.0, 0.25, 0.5, 0.75, 1.0]

    driver = "\n".join(
        [
            *lifted,
            f"const before = {json.dumps(before)};",
            f"const after = {json.dumps(after)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) => {",
            "  const belt = interpolateTray(before, after, t, t);",
            "  return belt.items.map((item) => [item.x, item.y, item.op]);",
            "})));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for drawn, amount in zip(json.loads(ran.stdout), amounts):
        belt = interpolate_tray(before, after, amount)
        assert belt is not None
        for (x, y, opacity), item in zip(drawn, belt["items"], strict=True):
            assert round(x, 6) == round(item["x"], 6), amount
            assert round(y, 6) == round(item["y"], 6), amount
            assert round(opacity, 6) == round(item["opacity"], 6), amount


def test_a_belt_with_nothing_on_it_is_drawn_by_neither():
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import interpolate_tray

    lifted = _lift_player_functions(_TRACE_SCRIPT, ("lerp", "interpolateTray"))
    ran = subprocess.run(
        ["node", "-e", "\n".join([*lifted,
         "console.log(JSON.stringify(interpolateTray(null, null, 0.5, 0.5)));"])],
        capture_output=True, text=True, check=False,
    )
    assert ran.returncode == 0, ran.stderr
    assert json.loads(ran.stdout) is None
    assert interpolate_tray(None, None, 0.5) is None


def test_a_form_drawn_smaller_is_smaller_in_both_renderers():
    """The call being reduced is drawn full size and the rest small.

    A size that only one renderer applied would put a big active call in the
    browser and an evenly-sized program in the GIF. The player's own shape
    sampler is lifted from the shipped script and RUN against the Python.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.shapes import sample_shape

    lifted = _lift_player_functions(
        _TRACE_SCRIPT, ("roundedRect", "ellipse", "shapePolygon", "raycast", "shapePoints")
    )
    roles = ["symbol", "value", "operator", "variable", "control"]
    scales = [1.0, 0.6, 0.45]
    driver = "\n".join(
        [
            "const payload = { roleStyles: ROLE_STYLES };",
            # The player's own constants, so the two samplers agree exactly.
            f"const CORNER_SEG = {_player_constant('CORNER_SEG')};",
            *lifted,
            f"const roles = {json.dumps(roles)};",
            f"const scales = {json.dumps(scales)};",
            "console.log(JSON.stringify(roles.flatMap((role) => scales.map((scale) =>",
            "  shapePoints({ role, width: 44, scale }, 24)))));",
        ]
    )
    from pettagrapher.color import role_style_records

    styles = json.dumps(
        {
            name: {"shape": style["shape"]}
            for name, style in role_style_records().items()
        }
    )
    ran = subprocess.run(
        ["node", "-e", f"const ROLE_STYLES = {styles};\n{driver}"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert ran.returncode == 0, ran.stderr

    drawn = json.loads(ran.stdout)
    expected = [
        sample_shape(role, 44, 24, scale) for role in roles for scale in scales
    ]
    for made, want in zip(drawn, expected, strict=True):
        assert [[round(x, 6), round(y, 6)] for x, y in made] == [
            [round(x, 6), round(y, 6)] for x, y in want
        ]


def _player_constant(name):
    """One `const NAME = value;` read out of the shipped player script."""
    import re

    from pettagrapher.anim import _TRACE_SCRIPT

    found = re.search(rf"^const {name} = (\d+);", _TRACE_SCRIPT, re.M)
    assert found is not None, f"{name} is no longer in the player script"
    return found.group(1)


def _lift_editor_declarations(script, names):
    """The named declarations, sliced out of the shipped editor script.

    Brace-counted rather than sliced at a line that is exactly `}`, because
    the editor's block code is written dense and most of its functions close on
    the same line they open. Quotes, template literals, comments and REGEX
    LITERALS are tracked so a brace inside one cannot close a declaration
    early: `roleFor` matches a quoted string with `/^"(?:[^"\\]|\\.)*"$/`,
    whose three quote characters left the scanner inside a string for the rest
    of the file and lifted 57761 characters instead of 15 lines.
    """
    #: After one of these, a `/` opens a regular expression rather than
    #: dividing. This is the standard lexical test and it is enough here.
    expression = set("(,=:[!&|?{};+-*%<>~^") | {"\n", "\t", " ", "r"}
    lifted = []
    for name in names:
        opening = None
        for pattern in (f"function {name}(", f"const {name} =", f"const {name}="):
            found = script.find(pattern)
            if found >= 0 and (found == 0 or script[found - 1] == "\n"):
                opening = found
                break
        assert opening is not None, f"{name} is no longer in the editor script"
        depth = 0
        quote = ""
        index = opening
        started = False
        while index < len(script):
            character = script[index]
            if quote:
                if character == "\\":
                    index += 2
                    continue
                if character == quote:
                    quote = ""
            elif script.startswith("//", index):
                # Skipped, or a backtick inside a comment opens a template
                # literal that never closes and the slice runs to the end of
                # the file.
                index = script.find("\n", index)
                if index < 0:
                    break
            elif character in "\"'`":
                quote = character
            elif character == "/" and not script.startswith("//", index):
                before = script[:index].rstrip()
                if before and before[-1] in expression:
                    index += 1
                    while index < len(script) and script[index] != "/":
                        index += 2 if script[index] == "\\" else 1
                        if script[index - 1] == "\n":
                            break
            elif character == "{":
                depth += 1
                started = True
            elif character == "}":
                depth -= 1
                if started and depth == 0:
                    index += 1
                    break
            elif character == ";" and not started and depth == 0:
                index += 1
                break
            index += 1
        lifted.append(script[opening:index])
    return lifted


_BLOCK_GEOMETRY = (
    "MAX_TEXT",
    "GLYPHS",
    "BLOCK_SITE",
    "IF_LIKE",
    "LAMBDA_LIKE",
    "COND_LIKE",
    "LITERAL_ROLES",
    "roleFor",
    "headsExpression",
    "textUnits",
    "shorten",
    "blockSettings",
    "blockClass",
    "layoutBlockRow",
    "buildBlock",
    "placeBlock",
    "placeBlocks",
)

_BLOCK_PROGRAMS = (
    "(+ 40 2)\n(the-answer 42)\n(+ 2 (* 2 20))",
    "(= (fact $n) (if (== $n 0) 1 (* $n (fact (- $n 1)))))\n(fact 5)",
    "(let* (($a 1) ($b 2)) (+ $a $b))\n(collapse (hyperpose ((f 1) (f 2))))",
    "(a)\n()\n(quote \"a string with, a comma\")",
    "(match &kb (parent $x bob) $x)",
)


@pytest.mark.parametrize("source", _BLOCK_PROGRAMS)
@pytest.mark.parametrize("scale", [1.0, 0.375])
def test_block_geometry_matches_between_python_and_the_editor(source, scale):
    """A block is drawn from its atom by both renderers, so both have to agree.

    Python decides WHERE each form goes and hands the browser a placement; what
    is left in the browser is the shape of one block, and that has to come out
    identical or the same program is two different drawings. The two had
    already drifted: the browser measured text in JavaScript string length and
    cut nothing at all, so an astral character came out one unit wide against
    Python's two and a 48-unit limit was not applied at all.
    """
    import json
    import subprocess

    from pettagrapher.blocks import SITE_SETTINGS, _resized, place_program
    from pettagrapher.serialize import parse_program

    def as_json(atom):
        if isinstance(atom, Expression):
            return {"kind": "expr", "children": [as_json(child) for child in atom.children]}
        return {"kind": "atom", "text": str(atom)}

    atoms = parse_program(source)
    lifted = _lift_editor_declarations(_EDITOR_SCRIPT, _BLOCK_GEOMETRY)
    driver = "\n".join(
        [
            "const blockRole = () => \"symbol\";",
            # `roleFor` names these to classify an operator or a control form.
            # A head that is neither is still a head, so the literal test this
            # lifts it for does not depend on them.
            "const OPERATOR = new Set(), CONTROL = new Set();",
            "const PARALLEL = new Set(), JOIN = new Set(), ASYNC = new Set();",
            "const blockGlyphColor = () => \"#000000\";",
            *lifted,
            f"const atoms = {json.dumps([as_json(atom) for atom in atoms])};",
            f"const boxes = placeBlocks(atoms, blockSettings({scale}));",
            "const flat = [];",
            "const walk = (box) => { flat.push([box.path.join('\\u0000'), box.kind,"
            "  Math.round(box.x * 1e6) / 1e6, Math.round(box.y * 1e6) / 1e6,"
            "  Math.round(box.w * 1e6) / 1e6, Math.round(box.h * 1e6) / 1e6,"
            "  box.text ?? '', box.orient ?? '']);"
            "  for (const child of box.children ?? []) walk(child); };",
            "for (const box of boxes) walk(box);",
            "console.log(JSON.stringify(flat));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    settings = _resized(SITE_SETTINGS, scale)
    mine = []

    def walk(box):
        mine.append(
            [
                "\u0000".join(str(part) for part in box.path),
                box.kind,
                round(box.x, 6),
                round(box.y, 6),
                round(box.w, 6),
                round(box.h, 6),
                box.text,
                box.orient if box.kind == "expr" else "",
            ]
        )
        for child in box.children:
            walk(child)

    for box in place_program(atoms, settings):
        walk(box)
    assert json.loads(ran.stdout) == mine


def test_block_keys_and_their_reading_match_between_python_and_the_editor():
    """A block's key IS its identity, and the two renderers key by it.

    The browser wrote `b:h2.2.0` while Python wrote `b:[h2,2,0]`, and the
    browser's reader turned every component into a number, so a slot name came
    back as NaN. Nothing in either lane noticed, because each was internally
    consistent; what broke was every comparison ACROSS them.
    """
    import json
    import subprocess

    from pettagrapher.blocks import _path_key, _structural_path

    paths = [
        (0, 1, 2),
        ("h2", 2, 0),
        ("s1:(the-answer 42)", 1),
        ("s1:(f a, b)", 0),
        ("s1:100% of it", 3),
        ("h1~b0",),
        (),
    ]
    lifted = _lift_editor_declarations(
        _EDITOR_SCRIPT,
        ("blockEscape", "blockUnescape", "blockKey", "blockPathParts", "blockStructuralPath"),
    )
    driver = "\n".join(
        [
            *lifted,
            f"const paths = {json.dumps([[str(part) for part in path] for path in paths])};",
            "console.log(JSON.stringify(paths.map((path) => {",
            "  const key = blockKey(path);",
            "  return [key, blockStructuralPath(`t:${key}`)];",
            "})));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    mine = []
    for path in paths:
        key = _path_key(path)
        mine.append([key, list(_structural_path(f"t:{key}") or ())])
    assert json.loads(ran.stdout) == mine
    # And the reading is the path again, with nothing lost on the way.
    for path, (_key, read) in zip(paths, mine, strict=True):
        assert read == [str(part) for part in path]


def test_the_playback_camera_rests_on_the_whole_stage():
    """The editor fits rather than cropping, whatever the stage.

    Resting at the magnification is what a minimum zoom means for a plain
    drawing, and this stage is not one: the answer belt runs along its bottom
    and each space's name along the top of its box, so any resting zoom above 1
    crops exactly the two edges that say what the program answered and which
    space it is in. On `ch05/06-specializecyclic.metta` a rest of 1.34 put the
    scene's top 79 pixels above the panel and took the whole belt off the
    bottom.
    """
    import json
    import subprocess

    lifted = _lift_editor_declarations(_EDITOR_SCRIPT, ("restingCamera",))
    driver = "\n".join(
        [*lifted, "console.log(JSON.stringify(restingCamera()));"]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr
    assert json.loads(ran.stdout) == {"scale": 1, "panX": 0, "panY": 0}


def test_the_block_transition_matches_between_python_and_the_editor():
    """The four rules, run both ways on the same two frames.

    A transition written twice is a transition that drifts, and this one had:
    the GIF grew new content out of a collapsed anchor with a distance-weighted
    fade while the browser did the same from its own copy of the same tables.
    Both are now the port, and this runs them against each other.
    """
    import json
    import subprocess

    from pettagrapher.blocks import Primitive, interpolate

    previous = [
        {"t": "path", "key": "b:[h0]", "d": "M 0 0 C 0 0 10 0 10 10 Z", "tx": 0, "ty": 0,
         "fill": "#2b313b", "stroke": "#3d444d", "op": 1},
        {"t": "text", "key": "t:[h0,1]", "x": 10, "y": 10, "text": "value",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,2]", "x": 40, "y": 10, "text": "gone",
         "fill": "#e6edf3", "size": 17, "weight": False, "op": 1},
    ]
    following = [
        {"t": "path", "key": "b:[h0]", "d": "M 0 0 C 0 0 30 0 30 10 Z", "tx": 20, "ty": 6,
         "fill": "#2b313b", "stroke": "#3d444d", "op": 1},
        {"t": "text", "key": "t:[h0,2,0]", "x": 50, "y": 30, "text": "value",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,3]", "x": 70, "y": 10, "text": "fresh",
         "fill": "#e6edf3", "size": 17, "weight": False, "op": 1},
    ]
    amounts = [0.0, 0.25, 0.5, 0.75, 1.0]

    lifted = _lift_editor_declarations(
        _EDITOR_SCRIPT,
        ("trimBlock", "BLOCK_NUMBER", "blockNumbers", "blockLerpPath",
         "blockMorphable", "BLOCK_DEPARTURE", "blockLeaving", "blockFaded",
         "blockMorph", "blockDepth", "interpolateBlocks"),
    )
    driver = "\n".join(
        [
            *lifted,
            f"const previous = {json.dumps(previous)};",
            f"const next = {json.dumps(following)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) =>",
            "  interpolateBlocks(previous, next, t).map((item) => [item.key, item.t,",
            "    Math.round((item.op ?? 1) * 1e6) / 1e6,",
            "    item.t === 'path' ? item.d : item.text,",
            "    Math.round((item.t === 'path' ? item.tx : item.x) * 1e6) / 1e6,",
            "    Math.round((item.t === 'path' ? item.ty : item.y) * 1e6) / 1e6]))));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    def as_primitive(record):
        if record["t"] == "path":
            return Primitive("path", record["key"], path=record["d"], tx=record["tx"],
                             ty=record["ty"], fill=record["fill"],
                             stroke=record["stroke"], opacity=record["op"])
        return Primitive("text", record["key"], x=record["x"], y=record["y"],
                         text=record["text"], fill=record["fill"],
                         size=record["size"], weight=record["weight"],
                         opacity=record["op"])

    mine = []
    for amount in amounts:
        mine.append([
            [
                item.key,
                item.kind,
                round(item.opacity, 6),
                item.path if item.kind == "path" else item.text,
                round(item.tx if item.kind == "path" else item.x, 6),
                round(item.ty if item.kind == "path" else item.y, 6),
            ]
            for item in interpolate(
                [as_primitive(record) for record in previous],
                [as_primitive(record) for record in following],
                amount,
            )
        ])
    assert json.loads(ran.stdout) == mine


def test_the_blocks_lane_morphs_on_the_curve_the_gif_uses():
    """Both lanes read the same named curve, and read it the same way.

    The GIF eases the transition with `progressCurve` and settles the boxes
    with `settleCurve`, the way the renderer this view comes from eases
    `k / perStep` before interpolating. The browser handed `interpolateBlocks`
    the raw elapsed fraction instead, so the same reduction glided in the
    export and slid linearly on screen.
    """
    import json
    import subprocess

    from pettagrapher.editor import _EDITOR_SCRIPT
    from pettagrapher.settings import DEFAULT_GRAPHER_SETTINGS

    settings = DEFAULT_GRAPHER_SETTINGS
    lifted = _lift_editor_declarations(
        _EDITOR_SCRIPT, ("animationCurves", "animationCurve")
    )
    amounts = [0.0, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0]
    driver = "\n".join(
        [
            f"const payload = {json.dumps({'settings': settings.to_json()})};",
            "const state = { trace: null };",
            *lifted,
            f"const amounts = {json.dumps(amounts)};",
            'console.log(JSON.stringify(amounts.map((t) => ['
            '  animationCurve("progressCurve", t), animationCurve("settleCurve", t)])));',
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for (progress, travel), amount in zip(json.loads(ran.stdout), amounts):
        assert round(progress, 9) == round(settings.progress_curve.at(amount), 9)
        assert round(travel, 9) == round(settings.settle_curve.at(amount), 9)

    # And the render loop feeds them to the right things. The morph is the
    # transition itself; the travel is the box moving under it.
    loop = _EDITOR_SCRIPT[_EDITOR_SCRIPT.index("const elapsed=Math.min(1,(now-start)") :]
    loop = loop[: loop.index("applyBlockTransform();")]
    assert 'progress=animationCurve("progressCurve",elapsed)' in loop
    assert 'travel=animationCurve("settleCurve",elapsed)' in loop
    assert "interpolateBlocks(previous,next,progress)" in loop
    assert (
        "interpolateSubstitutions(previousSubstitutions,nextSubstitutions,progress,"
        "substitutionMotion(),false)"
    ) in loop
    # Presence and movement are separate amounts. A settle law overshoots, so
    # handing it to an opacity would draw a box at 1.07.
    assert "interpolateBlockRegions(previousRegions,nextRegions,progress,travel)" in loop
    assert "if(elapsed<1)" in loop


#: The renderer this view's block transition was ported from. A checkout is not
#: a dependency of this package, so the differential below skips without one;
#: with one it is the strongest evidence available that the port is the port.
_REFERENCE_BUNDLE = Path(
    "/home/user/Dev/MeTTaScript/packages/grapher/dist/index.js"
)


def _lift_bundle_declarations(bundle, names):
    """The named declarations, sliced out of a built JavaScript bundle."""
    lifted = []
    for name in names:
        for opening in (f"function {name}(", f"var {name} = ", f"const {name} = "):
            start = bundle.find("\n" + opening)
            if start >= 0:
                start += 1
                break
        else:
            raise AssertionError(f"{name} is not in the reference bundle")
        depth = 0
        index = start
        started = False
        while index < len(bundle):
            character = bundle[index]
            if character == "{":
                depth += 1
                started = True
            elif character == "}":
                depth -= 1
                if started and depth == 0:
                    lifted.append(bundle[start : index + 1])
                    break
            index += 1
        else:
            raise AssertionError(f"{name} is unterminated in the reference bundle")
    return lifted


def test_the_block_transition_matches_the_renderer_it_was_ported_from():
    """Run MeTTaLingo's own `interpolate` and compare it frame for frame.

    The four rules are easy to state and easy to get subtly wrong -- which
    glide match is allowed, which pair may morph, what a cross-fade leaves
    behind -- so the port is checked against the original rather than against a
    second copy of itself. The case exercises all four: the backing morphs, a
    glyph glides to a key it did not have, `f` crosses over into `g` at one
    key, a hole backing fades in, a glyph fades out, and hit targets are
    dropped for the duration.

    TWO deliberate divergences, stated here and pinned below.

    What is leaving goes over the first `blocks.DEPARTURE` of the step where
    the reference fades it across the whole of it. A container being removed
    was still half there while what replaced it was arriving underneath
    [reported 2026-09-04], and the graph lane was changed with it so one event
    does not read two ways in two views.

    And a container is painted before what is inside it, with what is leaving
    underneath at its own depth, where the reference paints in the order it
    built and puts everything leaving last. That order drew a removed container
    OVER the body that had replaced it -- on the first drawing of a step the
    departing block is still at 0.99 and hid it completely [reported
    2026-09-06, `!(fact 3)` drawing 34]. The graph lane already had the rule,
    as "the call that is reducing is drawn on top"; the block lane did not.

    Everything else, including which primitives exist and where they are, still
    matches the original exactly, which is why the rows below are compared by
    key rather than in the order they are painted.
    """
    import json
    import subprocess

    if not _REFERENCE_BUNDLE.exists():
        pytest.skip(f"no reference renderer at {_REFERENCE_BUNDLE}")

    bundle = _REFERENCE_BUNDLE.read_text()
    numbers = re.search(r"var NUM = /.*?/g;", bundle)
    lerp = re.search(r"var lerp = .*?;", bundle)
    assert numbers is not None and lerp is not None
    reference = "\n".join(
        [
            numbers.group(0),
            lerp.group(0),
            *_lift_bundle_declarations(
                bundle,
                ("interpolate", "compatible", "faded", "morph", "lerpD", "push"),
            ),
        ]
    )

    previous = [
        {"t": "path", "key": "b:[h0]", "d": "M 0 0 L 60 0 L 60 26 L 0 26 Z",
         "tx": 10, "ty": 10, "fill": "#2b313b", "stroke": "#3d444d", "op": 1},
        {"t": "text", "key": "t:[h0,0]", "x": 20, "y": 23, "text": "f",
         "fill": "#e6edf3", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,1]", "x": 45, "y": 23, "text": "3",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,2]", "x": 70, "y": 23, "text": "gone",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "hit", "key": "r:[h0,1]", "x": 40, "y": 10, "w": 20, "h": 26,
         "dataPath": "[h0,1]"},
    ]
    following = [
        {"t": "path", "key": "b:[h0]", "d": "M 0 0 L 90 0 L 90 26 L 0 26 Z",
         "tx": 10, "ty": 40, "fill": "#2b313b", "stroke": "#3d444d", "op": 1},
        {"t": "text", "key": "t:[h0,0]", "x": 24, "y": 53, "text": "g",
         "fill": "#e6edf3", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,9]", "x": 80, "y": 53, "text": "3",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "text", "key": "t:[h0,4]", "x": 120, "y": 53, "text": "new",
         "fill": "#79c0ff", "size": 17, "weight": False, "op": 1},
        {"t": "path", "key": "b:[h0,1]", "d": "M 0 0 L 10 0 L 10 5 Z",
         "tx": 5, "ty": 5, "fill": "#ffa657", "stroke": "none", "op": 1},
        {"t": "hit", "key": "r:[h0,1]", "x": 40, "y": 40, "w": 20, "h": 26,
         "dataPath": "[h0,1]"},
    ]
    amounts = [0.0, 0.25, 0.5, 0.75, 1.0]

    driver = "\n".join(
        [
            reference,
            f"const previous = {json.dumps(previous)};",
            f"const following = {json.dumps(following)};",
            f"const amounts = {json.dumps(amounts)};",
            "console.log(JSON.stringify(amounts.map((t) =>",
            "  interpolate(previous, following, t).map((p) =>",
            '    p.t === "path" ? ["path", p.key, p.d, +p.tx.toFixed(4), +p.ty.toFixed(4), +p.op.toFixed(6)]',
            '    : p.t === "text" ? ["text", p.key, p.text, +p.x.toFixed(4), +p.y.toFixed(4), +p.size.toFixed(4), +p.op.toFixed(6)]',
            '    : ["hit", p.key]))));',
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    def build(record):
        if record["t"] == "path":
            return Primitive(
                kind="path", key=record["key"], path=record["d"], tx=record["tx"],
                ty=record["ty"], fill=record["fill"], stroke=record["stroke"],
                opacity=record["op"],
            )
        if record["t"] == "text":
            return Primitive(
                kind="text", key=record["key"], x=record["x"], y=record["y"],
                text=record["text"], fill=record["fill"], size=record["size"],
                weight=record["weight"], opacity=record["op"],
            )
        return Primitive(
            kind="hit", key=record["key"], x=record["x"], y=record["y"],
            w=record["w"], h=record["h"], data_path=record["dataPath"],
        )

    ours = []
    for amount in amounts:
        frame = []
        for primitive in interpolate(
            [build(record) for record in previous],
            [build(record) for record in following],
            amount,
        ):
            if primitive.kind == "path":
                frame.append(["path", primitive.key, primitive.path,
                              round(primitive.tx, 4), round(primitive.ty, 4),
                              round(primitive.opacity, 6)])
            elif primitive.kind == "text":
                frame.append(["text", primitive.key, primitive.text,
                              round(primitive.x, 4), round(primitive.y, 4),
                              round(primitive.size, 4), round(primitive.opacity, 6)])
            else:
                frame.append(["hit", primitive.key])
        ours.append(frame)

    theirs = json.loads(ran.stdout)

    # `t:[h0,2]` is the glyph with nowhere to go, and `t:[h0,0]:x` is the half
    # of the cross-over that is being left behind. They are the only two rows
    # the divergence touches.
    going = {"t:[h0,2]", "t:[h0,0]:x"}

    def rows(frame):
        """Every row, its departure opacity masked, in a fixed order."""
        return sorted(
            row[:-1] + ["leaving"] if row[1] in going else row for row in frame
        )

    assert [rows(frame) for frame in ours] == [rows(frame) for frame in theirs]

    # The second divergence: the order the rows are painted in. Ours is by
    # nesting depth, so a container is drawn before what is inside it; the
    # reference's is the order it built, which puts a departing container last
    # and over the body that replaced it.
    from pettagrapher.blocks import _structural_path

    def depths(frame):
        return [len(_structural_path(row[1]) or ()) for row in frame]

    for frame in ours:
        assert depths(frame) == sorted(depths(frame)), "ours paints outermost first"
    # This case is one level deep on both sides, so the two orders coincide
    # here. `test_a_removed_container_is_painted_under_what_replaced_it` is the
    # one that separates them.

    from pettagrapher.blocks import leaving as block_leaving

    seen = 0
    for amount, mine, reference_frame in zip(amounts, ours, theirs, strict=True):
        # By KEY, not by position: the second divergence is the order, so row i
        # of ours is not row i of the reference's.
        reference_rows = {row[1]: row for row in reference_frame}
        for row in mine:
            if row[1] not in going:
                continue
            seen += 1
            other = reference_rows[row[1]]
            assert other[-1] == round(max(0.0, 1 - amount), 6), "the reference law"
            assert row[-1] == round(block_leaving(amount), 6), "and ours"
    assert seen, "the case should exercise something leaving"



def test_a_removed_container_is_painted_under_what_replaced_it():
    """The painting-order divergence, on a case that actually nests.

    A container is taken away and another arrives with children inside it. The
    reference appends everything leaving last, so the removed container is
    painted over those children -- on the first drawing of a step it is still
    at 0.99 and hides them completely [reported 2026-09-06, `!(fact 3)` drawing
    34]. Ours paints by nesting depth, so the container goes underneath.

    The graph lane already had this rule, recorded as "the call that is
    reducing is drawn on top"; the block lane never got it.
    """
    from pettagrapher.blocks import Primitive, _structural_path, interpolate

    def block(key, tx):
        return Primitive(
            kind="path", key=key, path="M 0 0 L 40 0 L 40 20 L 0 20 Z",
            tx=tx, ty=0, fill="#2b313b", stroke="#3d444d", opacity=1.0,
        )

    # The container that goes, with nothing of it in the next frame.
    previous = [block("b:[h0]", 0), block("b:[h0,0]", 5)]
    # The one that arrives, with a child inside it.
    following = [block("b:[h1]", 0), block("b:[h1,0]", 5), block("b:[h1,0,0]", 8)]

    drawn = interpolate(previous, following, 0.1)
    order = [primitive.key for primitive in drawn]
    depths = [len(_structural_path(key) or ()) for key in order]

    assert depths == sorted(depths), f"painted out of depth order: {order}"
    # The container that is going is at depth 1 and is painted before the
    # arriving child at depth 2, which is the whole point.
    assert order.index("b:[h0]") < order.index("b:[h1,0]")
    assert order.index("b:[h0]") < order.index("b:[h1,0,0]")
    # At one depth, what is leaving goes under what is staying.
    assert order.index("b:[h0]") < order.index("b:[h1]")
    # And everything is still drawn: nothing is dropped by the reordering.
    assert sorted(order) == sorted(
        ["b:[h0]", "b:[h0,0]", "b:[h1]", "b:[h1,0]", "b:[h1,0,0]"]
    )


def test_a_propagation_hop_bends_the_same_way_in_both_renderers():
    """The arc drawn for a hop a value already made, computed twice.

    The hop bends AGAINST the live route so the pair reads as one path
    changing direction. Both browser scripts are built from one spelling of
    that arithmetic and the SVG renderer holds its own, so this is what keeps
    the GIF and the page drawing the same bounce.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.substitution import TrailHop, trail_arc

    cases = [
        {"hop": [10.0, 20.0], "to": [100.0, 60.0], "bend": 12.0},
        {"hop": [-40.5, 8.25], "to": [-40.5, 8.25], "bend": 6.0},
        {"hop": [300.0, 12.0], "to": [12.0, 300.0], "bend": -18.5},
        {"hop": [0.0, 0.0], "to": [0.0, 90.0], "bend": 4.0},
    ]
    driver = "\n".join(
        [
            *_lift_player_functions(_TRACE_SCRIPT, ("trailArc",)),
            f"const cases = {json.dumps(cases)};",
            "console.log(JSON.stringify(cases.map((c) =>",
            "  trailArc({x: c.hop[0], y: c.hop[1]}, c.to[0], c.to[1], c.bend))));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    for answered, case in zip(json.loads(ran.stdout), cases):
        hop = TrailHop(case["hop"][0], case["hop"][1], "x", "symbol", 30.0, 1.0)
        expected = trail_arc(hop, case["to"][0], case["to"][1], case["bend"])
        assert [round(value, 9) for value in answered] == [
            round(value, 9) for value in expected
        ], case


def test_node_pairing_matches_between_python_and_the_player():
    """Both renderers pair the same node with the same node.

    The pairing decides which node morphs into which, so the two drifting apart
    would send a node somewhere in the browser that it does not go in a GIF.
    The product used to be rebuilt on every pass to take one pair out of it,
    which is cubic in the movable nodes -- 400 of them cost 6.055 seconds where
    they now cost 0.060 -- and ranking once has to take the same pairs in the
    same order for that to be a speedup rather than a change.
    """
    import json
    import subprocess

    from pettagrapher.anim import _TRACE_SCRIPT
    from pettagrapher.frames import ranked_pairs

    lifted = _lift_player_functions(_TRACE_SCRIPT, ("rankedPairs",))

    def side(count, shift, prefix):
        return [
            {
                "key": f"{prefix}{index}",
                "slot": "h0" if index % 4 else "h1",
                # Two cells inside one slot, which is a call and the equation
                # instance drawn beside it: the pair that must never cross.
                "cell": ("h0" if index % 4 else "h1")
                + ("~m0" if index % 3 == 0 else ""),
                "text": "f" if index % 2 else "g",
                "role": "symbol",
                "x": 17.0 * index + shift,
                "y": 50.0 + (index % 3) * 9.0,
            }
            for index in range(count)
        ]

    sources, targets = side(14, 0.0, "a"), side(14, 23.0, "b")
    driver = "\n".join(
        [
            *lifted,
            f"const sources = {json.dumps(sources)};",
            f"const targets = {json.dumps(targets)};",
            "console.log(JSON.stringify(rankedPairs(sources, targets)));",
        ]
    )
    ran = subprocess.run(
        ["node", "-e", driver], capture_output=True, text=True, check=False
    )
    assert ran.returncode == 0, ran.stderr

    played = [tuple(pair) for pair in json.loads(ran.stdout)]
    assert played == ranked_pairs(sources, targets)
    assert played, "the fixture should pair something"
    # And nothing is claimed twice, on either side.
    assert len({left for left, _right in played}) == len(played)
    assert len({right for _left, right in played}) == len(played)
