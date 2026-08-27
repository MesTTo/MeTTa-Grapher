"""Purpose: verify the self-contained editor document, embedded graph bridge,
offline evaluation boundary, playback embedding, DSL surface, and scripts.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import json
import re
import subprocess

import pytest
from metta import parse

import pettagrapher as pg
from pettagrapher import TraceEvent

_DATA = re.compile(
    r'<script id="pe-data" type="application/json">(.*?)</script>', re.DOTALL
)
_SCRIPT = re.compile(r"<script(?: [^>]*)?>(.*?)</script>", re.DOTALL)


def _payload(page):
    match = _DATA.search(page)
    assert match is not None
    return json.loads(match.group(1))


def test_editor_page_is_self_contained_deterministic_and_serializable():
    source = "(= (double $x) (+ $x $x))\n(double 4)"
    page = pg.editor_page(source, "Double editor", view="blocks", palette="teal")
    data = _payload(page)

    assert page == pg.editor_page(source, "Double editor", view="blocks", palette="teal")
    assert page.startswith("<!doctype html>")
    assert page.count("</script>") == 2
    assert re.search(r'(?:src|href)="https?://', page) is None
    assert data["initialView"] == "blocks"
    assert data["palette"] == "teal"
    assert data["apiBase"] is None
    assert pg.to_source(pg.from_json(data["graph"])) == source
    assert [parse(line) for line in pg.to_source(pg.from_json(data["graph"])).splitlines()] == [
        parse("(= (double $x) (+ $x $x))"),
        parse("(double 4)"),
    ]


def test_editor_page_contains_each_structural_editor_operation_and_fluent_dsl():
    page = pg.editor_page("(f 1)")
    for marker in (
        "function parseProgram",
        "function graphToAtoms",
        "function atomsToGraph",
        "function connect",
        "function disconnect",
        "function addNode",
        "function deleteSelection",
        "function completionsFor",
        "function fitGraph",
        "function setBlockPalette",
        "function applyDirectives",
        "state.results.set",
        "window.pettagrapherEditor",
        "window.grapher",
        "an object with a custom toString()",
        "dragstart",
        "pointerdown",
        "dblclick",
    ):
        assert marker in page
    assert "Evaluation needs python -m pettagrapher serve." in page
    assert '<button id="pe-export-gif" type="button">Export GIF</button>' in page
    assert 'button.tagName !== "BUTTON"' in page
    assert "button instanceof HTMLButtonElement" not in page
    assert "if (state.pendingPlay !== null) await state.pendingPlay" in page
    assert "function reductionPlayerReady" in page
    assert "span === 0 ? 1.4" in page
    assert "stringifier !== Object.prototype.toString" in page
    # The overlay layer must not intercept the pointer: the connect drop
    # resolves its target with elementFromPoint at the cursor, and the
    # rubber-band line ends exactly there, so a hit-testable overlay makes
    # the port unreachable whenever the endpoint lands on a dash.
    assert "#pe-overlay { pointer-events: none; }" in page


def test_editor_page_embeds_an_offline_trace_with_requested_playback():
    atom = parse("(f 1)")
    events = [
        TraceEvent(0, "call", atom, None),
        TraceEvent(0, "exit", atom, parse("2")),
    ]
    data = _payload(pg.editor_page("(f 1)", trace=events, autoplay=False, loop=True))
    assert data["trace"]["autoplay"] is False
    assert data["trace"]["loop"] is True
    assert data["trace"]["events"][-1]["answer"] == "2"
    assert "The MIT License (MIT)" in data["playerTemplate"]


def test_editor_payload_and_title_cannot_close_script_or_markup():
    page = pg.editor_page('(f "</script><script>bad()</script>")', "<b>editor</b>")
    assert page.count("</script>") == 2
    assert "<h1>&lt;b&gt;editor&lt;/b&gt;</h1>" in page
    assert pg.to_source(pg.from_json(_payload(page)["graph"])) == '(f "</script><script>bad()</script>")'


def test_every_editor_inline_javascript_program_passes_node_check():
    scripts = _SCRIPT.findall(pg.editor_page("(f 1)"))
    assert len(scripts) == 2
    checked = subprocess.run(
        ["node", "--check"],
        input=scripts[-1],
        text=True,
        capture_output=True,
        check=False,
    )
    assert checked.returncode == 0, checked.stderr


@pytest.mark.parametrize(
    ("kwargs", "error"),
    [
        ({"autoplay": 1}, TypeError),
        ({"loop": 1}, TypeError),
        ({"served": 1}, TypeError),
        ({"view": "tree"}, ValueError),
        ({"palette": "purple"}, ValueError),
        ({"known_names": "not-an-iterable"}, TypeError),
    ],
)
def test_editor_page_rejects_invalid_options(kwargs, error):
    with pytest.raises(error):
        pg.editor_page("(f 1)", **kwargs)


def test_editor_page_accepts_all_live_directive_forms():
    page = pg.editor_page(
        "(f 1)",
        directives="(color f red) (highlight f) (focus (f 1)) (size f 2)",
    )
    assert _payload(page)["directives"] == [
        "(color f red)",
        "(highlight f)",
        "(focus (f 1))",
        "(size f 2)",
    ]


def test_editor_source_round_trips_style_blocks_without_drawing_them():
    page = pg.editor_page(
        "(f 1)\n(style (color f red) (highlight f))\n"
        "(add-atom &grapher (size f 2))"
    )
    data = _payload(page)
    assert pg.to_source(pg.from_json(data["graph"])) == "(f 1)"
    assert data["sourceDirectives"] == [
        "(color f red)",
        "(highlight f)",
        "(size f 2)",
    ]
    assert "function parseEditorSource" in page
