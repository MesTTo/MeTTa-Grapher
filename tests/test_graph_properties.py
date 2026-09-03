"""Purpose: exercise graph SVGs and semantic reduction pages over generated
PeTTa expressions, then verify recursive substitutions and answers.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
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
