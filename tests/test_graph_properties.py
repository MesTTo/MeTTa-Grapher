"""Purpose: exercise graph SVGs and semantic reduction pages over generated
PeTTa expressions, then verify recursive substitutions and answers.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a3976d4d20143472fb9aafd3cb9b2019fe58f47e]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import json
import math
import re
import xml.etree.ElementTree as ET

import pytest
from hypothesis import given, settings
from metta import Expression, S, parse, testing

import pettagrapher as pg
from pettagrapher import Reduction, ReductionFrame
from pettagrapher.anim import reduction_document, reduction_payload

_TRACE_DATA = re.compile(
    r'<script id="mg-trace-data" type="application/json">(.*?)</script>', re.DOTALL
)
_COORDINATES = frozenset(
    ("x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "rx", "ry", "width", "height")
)


def _payload(page):
    match = _TRACE_DATA.search(page)
    assert match is not None
    return json.loads(match.group(1))


def _assert_finite_numbers(value):
    if isinstance(value, float):
        assert math.isfinite(value)
    elif isinstance(value, dict):
        for child in value.values():
            _assert_finite_numbers(child)
    elif isinstance(value, list):
        for child in value:
            _assert_finite_numbers(child)


@settings(max_examples=100, deadline=None)
@given(testing.expressions(max_leaves=12))
def test_every_generated_expression_renders_as_well_formed_finite_svg(atom):
    svg = pg.graph_svg(atom)
    root = ET.fromstring(svg)
    assert root.tag == "{http://www.w3.org/2000/svg}svg"
    for element in root.iter():
        for name, value in element.attrib.items():
            if name in _COORDINATES:
                assert "nan" not in value.lower()
                assert "none" not in value.lower()


def _generated_page(atom):
    query = S.generated
    reduction = Reduction(
        query,
        (atom,),
        (
            ReductionFrame((query,), "query", "evaluate generated"),
            ReductionFrame((atom,), "answer", "completed PeTTa answer frontier"),
        ),
        True,
    )
    return reduction_document(reduction_payload(reduction))


@settings(max_examples=60, deadline=None)
@given(testing.expressions(max_leaves=10))
def test_reduction_pages_embed_valid_json_for_generated_expressions(atom):
    page = _generated_page(atom)
    data = _payload(page)
    token_rule = page.split(".mg-sub-token text {", 1)[1].split("}", 1)[0]
    assert "fill:" not in token_rule
    assert "font-size:" not in token_rule
    assert "font-weight:" not in token_rule
    assert json.loads(json.dumps(data)) == data
    assert [event["kind"] for event in data["events"]] == ["query", "answer"]
    assert len(data["frames"]) == 2
    assert data["frames"][1]["nodes"][0]["label"] == "answer"
    _assert_finite_numbers(data)


def test_reduction_page_embeds_substitution_motion_and_nested_reductions(metta):
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        page = pg.reduction_page(space, "!(fact 3)")
    data = _payload(page)
    assert [event["kind"] for event in data["events"][:4]] == [
        "query",
        "rule",
        "substitute",
        "bind",
    ]
    equation = "(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))"
    # The call and the equation it matched, side by side, for as long as the
    # values are moving between them.
    assert data["frontiers"][1] == ["(fact 3)", equation]
    assert data["frontiers"][2] == ["(fact 3)", equation]
    assert data["frontiers"][3] == [
        "(fact 3)",
        "(= (fact 3) (if (> 3 0) (* 3 (fact (- 3 1))) 1))",
    ]
    assert data["events"][2]["label"] == (
        "move the call's values into the equation's variables"
    )
    assert data["events"][3]["label"] == "materialize the bound equation"
    assert data["events"][2]["substitutions"] == [
        {
            "from": "h0",
            "into": "h0~m0",
            "bindings": [
                {
                    "variable": "$a",
                    "path": [1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                }
            ],
            # The 3 came from ONE place and goes to THREE: the body writes
            # `$a` in the test, in the multiplication and inside the recursive
            # call. Those are the positions a binding a step later can be
            # shown continuing from, and they are read off the equation's own
            # body rather than searched for by text.
            "carried": [
                {
                    "variable": "$a",
                    "path": [1, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
                {
                    "variable": "$a",
                    "path": [2, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
                {
                    "variable": "$a",
                    "path": [2, 2, 1, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
            ],
            # And the holes of the EQUATION the value fills, in the order it is
            # written: the head's `$a` first, then the test's, then the
            # multiplication's, then the one inside the recursive call. That is
            # the order the value propagates down the term, and the arrows are
            # drawn as a chain along it rather than as a fan from the call
            # [reported 2026-09-06, "it needs to start from the top and then it
            # substitutes downwards"].
            "holes": [
                {
                    "variable": "$a",
                    "path": [1, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
                {
                    "variable": "$a",
                    "path": [2, 1, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
                {
                    "variable": "$a",
                    "path": [2, 2, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
                {
                    "variable": "$a",
                    "path": [2, 2, 2, 1, 1],
                    "value": "3",
                    "role": "number",
                    "glyphColor": "#79c0ff",
                },
            ],
        }
    ]
    assert data["events"][3]["substitutions"] == []
    assert data["events"][-1]["answer"] == ["6"]
    assert data["colors"] == {
        "canvas": "#1b1d23",
        "running": "#141a2e",
        "answer": "#f85149",
        "trayBorder": "#3d444d",
    }
    assert "function lerpColor" in page
    # The shared transfer motion, substituted into this page and into the
    # editor's from one text in `substitution.SUBSTITUTION_SCRIPT`.
    assert "function interpolateSubstitutions" in page
    assert "function fanoutTokens" in page
    assert "__PETTAGRAPHER_SUBSTITUTION_MOTION__" not in page
    assert "function shapePoints" in page
    assert "function interpolateTrace" in page
    # A contraction SPLITS: the survivor moves out and the parent fades where
    # it stands, so there is no blended outline to filter and no layer to
    # filter it in.
    assert 'filter id="mg-goo"' not in page
    assert 'id="mg-merge"' not in page
    assert "function departingPlacement" in page
    assert "const sourceHandoffs=new Map" in page


def test_reduction_page_passes_atom_queries_to_petta_eval_and_analysis(metta):
    with metta.metta.space() as space:
        space.run("(= (pg-atom-trace $x) (+ $x 1))")
        page = pg.reduction_page(space, S.pg_atom_trace(4))
    assert _payload(page)["events"][-1]["answer"] == ["5"]


def test_reduction_page_executes_explicit_source_forms_before_the_final_query(metta):
    source = "!(add-atom &self (= (pg-rp-side-effect) 7))\n!(pg-rp-side-effect)"
    page = pg.reduction_page(metta, source, autoplay=False)
    assert _payload(page)["events"][-1]["answer"] == ["7"]


def test_petta_parallel_and_async_forms_have_distinct_semantic_shapes():
    hyperpose = pg.atom_to_graph(parse("(hyperpose (a b))"))
    spawn = pg.atom_to_graph(parse("(spawn (work a))"))
    hyperpose_head = hyperpose.heads()[0]
    spawn_head = spawn.heads()[0]
    assert pg.role_of(hyperpose_head.name) == "parallel"
    assert pg.role_of(spawn_head.name) == "async"
    assert "∥" in pg.graph_svg(parse("(hyperpose (a b))"))


def test_reduction_page_requires_a_real_petta_space():
    with pytest.raises(TypeError, match="m must be a metta Space"):
        pg.reduction_page(object(), "(fact 3)")


def test_graph_and_reduction_output_are_byte_deterministic(metta):
    atom = parse("(f $x 1)")
    assert pg.graph_page(atom) == pg.graph_page(atom)
    with metta.metta.space() as first, metta.metta.space() as second:
        first.run("(= (generated) (f $x 1))")
        second.run("(= (generated) (f $x 1))")
        assert pg.reduction_page(first, S.generated()) == pg.reduction_page(
            second, S.generated()
        )


def test_trace_json_cannot_close_its_script_element():
    atom = Expression(("</script><script>not-code</script>",))
    page = _generated_page(atom)
    assert page.count("</script>") == 2
    assert _payload(page)["frontiers"][-1] == ['("</script><script>not-code</script>")']


def test_a_branch_selection_keeps_the_arm_it_selected(metta):
    """`(if C X Y) -> Y` is a CONTRACTION even when Y is another `if`.

    The two `if`s share a role and an arity, and reading the step as a head
    rewrite paired the discarded condition with the surviving one, the
    discarded arm with the surviving call and the whole surviving `if` with
    the arm after it. Everything then flew across the picture onto something
    it had nothing to do with, dragging its edges over what was in between.
    """
    from pettagrapher.align import pair
    from pettagrapher.anim import _tree

    before = _tree(
        {
            "nodes": [
                {"key": "r", "text": "if", "role": "control", "parent": None},
                {"key": "c", "text": "False", "role": "boolean", "parent": "r"},
                {"key": "t", "text": "+", "role": "operator", "parent": "r"},
                {"key": "e", "text": "if", "role": "control", "parent": "r"},
                {"key": "e0", "text": "==", "role": "operator", "parent": "e"},
                {"key": "e1", "text": "f2", "role": "symbol", "parent": "e"},
                {"key": "e2", "text": "finish", "role": "symbol", "parent": "e"},
            ],
            "edges": [
                {"key": "r>c"}, {"key": "r>t"}, {"key": "r>e"},
                {"key": "e>e0"}, {"key": "e>e1"}, {"key": "e>e2"},
            ],
        }
    )
    after = _tree(
        {
            "nodes": [
                {"key": "n", "text": "if", "role": "control", "parent": None},
                {"key": "n0", "text": "==", "role": "operator", "parent": "n"},
                {"key": "n1", "text": "f2", "role": "symbol", "parent": "n"},
                {"key": "n2", "text": "finish", "role": "symbol", "parent": "n"},
            ],
            "edges": [{"key": "n>n0"}, {"key": "n>n1"}, {"key": "n>n2"}],
        }
    )
    found: dict[str, str] = {}
    emerged: dict[str, str] = {}
    pair(before, after, "r", "n", found, emerged)

    assert found == {"n": "e", "n0": "e0", "n1": "e1", "n2": "e2"}
    assert emerged == {}


def test_the_equation_beside_a_call_is_not_the_call(metta):
    """A call and the equation drawn beside it are two cells, so nothing pairs
    across them.

    They share a program SLOT, and guarding by the slot let the body of a
    rewrite claim the instance's keys: twenty-one nodes flew two thousand
    units out of the rule box into the call's, dragging every edge between
    them across the picture.
    """
    import pettagrapher as pg
    from pettagrapher.anim import frames_payload, program_reduction
    from pettagrapher.settings import DEFAULT_GRAPHER_SETTINGS as bounds

    pg.emptied(metta)
    with pg.isolated(metta) as scratch:
        frames, _queries, _skipped, boundary = program_reduction(
            scratch,
            "(= (f $a) (g $a))\n(= (g $a) (h $a))\n!(f 7)",
            bounds=lambda: (
                bounds.max_steps,
                bounds.show_pruned,
                bounds.max_events,
                bounds.max_inferences,
            ),
        )
    payload = frames_payload(frames, settings=bounds, synthetic_boundary=boundary)
    drawn = payload["frames"]
    stage = max(
        (node["x"] ** 2 + node["y"] ** 2) ** 0.5
        for frame in drawn
        for node in frame["nodes"]
    )

    for index in range(len(drawn) - 1):
        was = {str(n["key"]): (n["x"], n["y"], str(n.get("cell"))) for n in drawn[index]["nodes"]}
        now = {str(n["key"]): (n["x"], n["y"], str(n.get("cell"))) for n in drawn[index + 1]["nodes"]}
        for key in was.keys() & now.keys():
            assert was[key][2] == now[key][2], f"{key} changed cell at {index}"
            travel = (
                (now[key][0] - was[key][0]) ** 2 + (now[key][1] - was[key][1]) ** 2
            ) ** 0.5
            assert travel < 0.35 * stage, f"{key} flew {travel:.0f} at {index}"


def _frame(nodes, room=(0.0, 0.0, 1000.0, 400.0)):
    """A frame with just what `_anchored` and `_tray_origins` read.

    Every cell is in ONE room, which is what the real pipeline gives them:
    `_hugged` puts each form in the box its step says it is in and hands
    `_anchored` that map, so a fixture without one would be testing a form
    that belongs nowhere rather than the anchoring.
    """
    left, top, right, bottom = room
    return {
        "nodes": [
            {
                "key": key,
                "cell": cell,
                "slot": cell,
                "parent": None,
                "x": x,
                "y": y,
                "width": 24.0,
            }
            for key, cell, x, y in nodes
        ],
        "regions": [
            {
                "key": "room",
                "x": left,
                "y": top,
                "width": right - left,
                "height": bottom - top,
            }
        ],
        "__holders": {cell: "room" for _key, cell, _x, _y in nodes},
        "edges": [],
    }


def test_a_form_the_rewrite_did_not_move_is_drawn_where_it_was():
    """The whole form sliding is not the rewrite saying anything.

    Every frame is laid out on its own and a tidy layout centres a node over
    its children, so rewriting one subtree moves its ancestors and everything
    under them. Over `ch05/04-specialize.metta` that was 2,928 surviving nodes
    moving on 243 structural transitions, a median of 55 pixels
    [reported 2026-09-04].
    """
    from pettagrapher.anim import _anchored

    frames = [
        _frame([("a", "h0", 100.0, 50.0), ("b", "h0", 140.0, 98.0)]),
        # The same two nodes, and the whole form has slid 30 right and 12 down.
        _frame([("a", "h0", 130.0, 62.0), ("b", "h0", 170.0, 110.0)]),
    ]

    _anchored(frames)

    assert [(node["x"], node["y"]) for node in frames[1]["nodes"]] == [
        (100.0, 50.0),
        (140.0, 98.0),
    ]


def test_what_the_rewrite_did_move_still_moves():
    """Only the movement the whole form shares is taken back out."""
    from pettagrapher.anim import _anchored

    frames = [
        _frame(
            [
                ("a", "h0", 100.0, 50.0),
                ("b", "h0", 140.0, 98.0),
                ("c", "h0", 180.0, 98.0),
            ]
        ),
        # Two slid by 30; the third slid by 90, so it moved 60 of its own.
        _frame(
            [
                ("a", "h0", 130.0, 50.0),
                ("b", "h0", 170.0, 98.0),
                ("c", "h0", 270.0, 98.0),
            ]
        ),
    ]

    _anchored(frames)

    assert [node["x"] for node in frames[1]["nodes"]] == [100.0, 140.0, 240.0]


def test_holding_a_form_still_never_takes_it_out_of_its_box():
    """Holding still is a preference; staying in your own space is not.

    Chaining the offsets unbounded carried one form 1,528 units from where it
    started and took nodes outside every region from 100 to 1,665 of 59,770
    [measured 2026-09-04].
    """
    from pettagrapher.anim import _anchored

    # A box that starts at 10, so going all the way back would cross its edge.
    box = (10.0, 0.0, 100.0, 200.0)
    frames = [
        _frame([("a", "h0", 20.0, 100.0)], room=box),
        # It would like to go back 40 left, which would put its left edge at 8
        # and outside the box it is in.
        _frame([("a", "h0", 60.0, 100.0)], room=box),
    ]

    _anchored(frames)

    node = frames[1]["nodes"][0]
    # It went as far back as it could, which is until its edge met the box's.
    assert node["x"] - node["width"] / 2 == box[0]
    assert node["x"] == 22.0


def test_an_answer_leaving_a_call_starts_where_the_call_is_drawn():
    """The belt points at the call, not at where the call used to be.

    The origin used to be read before the passes that rename and move a node
    had run, so it named a point no frame ever showed. It is read by SLOT,
    which neither pass touches, once the positions are final.
    """
    from pettagrapher.anim import _anchored, _tray_origins

    frames = [
        _frame([("a", "h0", 100.0, 50.0)]),
        # This frame slid 30 right, and the anchor puts it back.
        _frame([("a", "h0", 130.0, 50.0)]),
        _frame([("a", "h0", 130.0, 50.0)]),
    ]
    # An answer arriving on the last frame came out of the call as the frame
    # BEFORE drew it, which is the frame the anchor just moved.
    trays = [None, None, {"items": [{"key": "h0#0"}]}]

    _anchored(frames)
    _tray_origins(frames, trays)

    item = trays[2]["items"][0]
    assert (item["originX"], item["originY"]) == (100.0, 50.0)
    # And that is where the call is actually drawn on that frame.
    assert (frames[1]["nodes"][0]["x"], frames[1]["nodes"][0]["y"]) == (100.0, 50.0)


def test_an_answer_from_one_of_several_branches_claims_no_origin():
    """A hyperpose fans one call into heads that share its slot.

    They are told apart by cell, which carries the branch, and an answer's key
    carries only the slot and its lane. So the drawing cannot say which head a
    value came out of, and an arrow from the wrong branch is a claim the run
    never made.
    """
    from pettagrapher.anim import _tray_origins

    frames = [
        {
            "nodes": [
                {"key": "a", "cell": "h0~b0", "slot": "h0", "parent": None,
                 "x": 10.0, "y": 20.0, "width": 24.0},
                {"key": "b", "cell": "h0~b1", "slot": "h0", "parent": None,
                 "x": 90.0, "y": 20.0, "width": 24.0},
            ],
            "edges": [],
            "regions": [],
        },
        {"nodes": [], "edges": [], "regions": []},
    ]
    trays = [None, {"items": [{"key": "h0#0"}]}]

    _tray_origins(frames, trays)

    assert "originX" not in trays[1]["items"][0]

    # One head answering to that name is not ambiguous, and does get an origin.
    frames[0]["nodes"] = frames[0]["nodes"][:1]
    trays[1] = {"items": [{"key": "h0#0"}]}
    _tray_origins(frames, trays)
    assert (trays[1]["items"][0]["originX"], trays[1]["items"][0]["originY"]) == (
        10.0,
        20.0,
    )


def test_hovering_a_state_cell_says_what_it_holds():
    """A cell is drawn as its NAME whatever it holds.

    Which makes it the one thing on screen whose value cannot be read off the
    drawing. The value is taken from the RUN rather than asked of the engine:
    asking answers what the cell holds at the END and would put that on every
    frame, including the ones before it was written.
    """
    import re

    from metta import Space

    import pettagrapher as pg
    from pettagrapher.anim import _state_values, program_reduction

    source = (
        "!(bind! state (new-state rest))\n"
        "!(change-state! state active)\n"
        "!(get-state state)"
    )
    raw, _queries, _skipped, _boundary = program_reduction(Space("&self"), source)
    timeline = _state_values(raw)

    # It holds what it was made with until the write is answered, and what the
    # write said afterwards. Not `active` from the start.
    assert timeline[0] == {"state": "rest"}
    assert timeline[-1] == {"state": "active"}
    assert [values.get("state") for values in timeline].count("rest") >= 2

    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        source, space=Space("&self"), view="graph", width=400, frames_per_step=1
    )
    told = [re.findall(r"<title>([^<]*)</title>", frame) for frame in frames]
    assert any("holds rest" in one for frame in told for one in frame)
    assert any("holds active" in one for frame in told for one in frame)
    # And nothing says both at once.
    for frame in told:
        assert not ({"holds rest", "holds active"} <= set(frame))


def test_a_shortened_label_can_be_read_in_full_on_hover():
    """A node is never drawn wider than `MAX_TEXT`, so a long atom is cut."""
    import re

    from metta import Space

    import pettagrapher as pg

    message = '"' + "the atom is unbound, so no occurrence is named; " * 4 + '"'
    # Stored rather than called. `id` is one of Prolog's protected core
    # predicates and writing an equation for it poisons the engine for every
    # test after this one.
    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        f"(pg-held {message})\n!(+ 1 1)",
        space=Space("&self"), view="graph", width=400, frames_per_step=1,
    )
    titles = [one for frame in frames for one in re.findall(r"<title>([^<]*)</title>", frame)]
    assert any("the atom is unbound" in one and "…" not in one for one in titles), (
        "the whole atom should be readable somewhere"
    )
