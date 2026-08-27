"""Purpose: exercise graph SVGs and reduction pages over generated PeTTa
expressions, then verify a real recursive trace is serialized with every
call and exit event.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import json
import math
import re
import xml.etree.ElementTree as ET

from hypothesis import given, settings
from metta import parse, testing
from metta.atoms import Expression

import pettagrapher as pg
from pettagrapher import TraceEvent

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


class _Trace:
    def __init__(self, atom):
        self.atom = atom

    def trace(self, source):
        assert source == "!(generated)"
        return [
            TraceEvent(0, "call", self.atom, None),
            TraceEvent(0, "exit", self.atom, self.atom),
        ]


@settings(max_examples=60, deadline=None)
@given(testing.expressions(max_leaves=10))
def test_reduction_pages_embed_valid_json_for_generated_expressions(atom):
    page = pg.reduction_page(_Trace(atom), "!(generated)")
    data = _payload(page)
    assert json.loads(json.dumps(data)) == data
    assert [event["kind"] for event in data["events"]] == ["call", "exit"]
    assert len(data["frames"]) == 2
    assert data["frames"][1]["nodes"][0]["label"] == "answer"
    _assert_finite_numbers(data)


def test_reduction_page_embeds_real_recursive_call_and_exit_events(metta):
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        page = pg.reduction_page(space, "!(fact 3)")
    data = _payload(page)
    assert [(event["depth"], event["kind"]) for event in data["events"]] == [
        (0, "call"),
        (1, "call"),
        (2, "call"),
        (3, "call"),
        (3, "exit"),
        (2, "exit"),
        (1, "exit"),
        (0, "exit"),
    ]
    assert data["events"][-1] == {
        "depth": 0,
        "kind": "exit",
        "term": "(fact 3)",
        "answer": "6",
    }
    assert data["colors"] == {
        "canvas": "#1b1d23",
        "running": "#141a2e",
        "answer": "#f85149",
    }
    assert "function lerpColor" in page
    assert "function shapePoints" in page
    assert "function interpolateTrace" in page
    assert 'filter id="mg-goo"' in page


def test_reduction_page_rejects_a_non_executable_trace():
    class Empty:
        def trace(self, source):
            return []

    try:
        pg.reduction_page(Empty(), "(fact 3)")
    except ValueError as error:
        assert str(error) == (
            "m.trace(source) returned no events; pass executable source such as '!(fact 3)'"
        )
    else:
        raise AssertionError("empty traces must be rejected")


def test_graph_and_reduction_output_are_byte_deterministic():
    atom = parse("(f $x 1)")
    assert pg.graph_page(atom) == pg.graph_page(atom)
    trace = _Trace(atom)
    assert pg.reduction_page(trace, "!(generated)") == pg.reduction_page(
        trace, "!(generated)"
    )


def test_trace_json_cannot_close_its_script_element():
    atom = Expression(("</script><script>not-code</script>",))
    page = pg.reduction_page(_Trace(atom), "!(generated)")
    assert page.count("</script>") == 2
    assert _payload(page)["events"][0]["term"] == '("</script><script>not-code</script>")'
