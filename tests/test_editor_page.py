"""Purpose: verify the self-contained editor document, embedded graph bridge,
offline evaluation boundary, playback embedding, DSL surface, and scripts.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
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
    page = pg.editor_page(source, "Double editor", view="blocks")
    data = _payload(page)

    assert page == pg.editor_page(source, "Double editor", view="blocks")
    assert page.startswith("<!doctype html>")
    assert page.count("</script>") == 2
    assert re.search(r'(?:src|href)="https?://', page) is None
    assert data["initialView"] == "blocks"
    assert "palette" not in data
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
    assert '<button id="pe-prev" type="button" disabled>Prev</button>' in page
    assert '<button id="pe-next" type="button" disabled>Next</button>' in page
    assert '<aside class="pe-sidebar" aria-label="Editor tools">' in page
    assert '<h2 class="pe-tool-title">Insert</h2>' in page
    assert '<strong>Add node</strong><small>symbol or value</small>' in page
    assert '<strong>Add list</strong><small>empty expression</small>' in page
    assert '<strong>Add dot</strong><small>structural junction</small>' in page
    assert 'id="pe-palette"' not in page
    assert "BLOCK_TEAL" not in page


def test_editor_and_player_share_roles_without_source_badges_or_square_rings():
    page = pg.editor_page("(= (fact $x) (superpose ($x)))")
    data = _payload(page)

    assert data["visualRoles"]["operators"] == [
        "!", "!=", "%", "*", "+", "-", "->", "/", ":", "<", "<=", "=",
        "==", ">", ">=", "and", "not", "or", "xor",
    ]
    assert data["visualRoles"]["styles"]["symbol"]["fill"] == "#454c5a"
    assert data["visualRoles"]["styles"]["operator"]["fill"] == "#ff7b72"
    assert data["visualRoles"]["styles"]["variable"] == {
        "fill": "#ffa657",
        "text": "#ffa657",
        "border": "#ffa657",
            "borderOpacity": 1,
            "shape": "ellipse",
            "glyphColor": "#ffa657",
        }
    assert "const OPERATOR = new Set(payload.visualRoles.operators);" in page
    assert '.pe-node-shape { stroke-width: 1.6;' in page
    assert '.pe-node-shape { stroke: #00000055' not in page
    assert 'shape.setAttribute("stroke", visual.color || style.border);' in page
    assert "mg-sub-source" not in page
    assert "mg-active-ring" not in page
    assert "mg-control-ring" not in page
    assert "mg-var-link" not in page
    assert 'id="pe-evaluate"' not in page
    assert 'id="pe-play"' in page
    assert 'id="pe-grid-major"' in page
    assert "background-size: 120px 120px, 120px 120px, 24px 24px, 24px 24px" in page
    assert "linear-gradient(#303945 1px, transparent 1px)" in page
    assert 'svgBlock.style.background="transparent"' in page
    assert "function blockSubstitutionSpecs" in page
    assert "function paintBlockSubstitutions" in page
    # The shared transfer motion, substituted into this page and into the
    # player's from one text in `substitution.SUBSTITUTION_SCRIPT`.
    assert "function interpolateSubstitutions" in page
    assert "function fanoutTokens" in page
    assert "__PETTAGRAPHER_SUBSTITUTION_MOTION__" not in page
    assert "mg-substitutions" in page
    assert "pe-binding-card" not in page
    assert 'class="pe-toolbar"' not in page
    assert 'id="pe-trace"' not in page
    assert "if (state.pendingPlay !== null) await state.pendingPlay" in page
    assert "function renderTraceStep" in page
    assert "function editorTraceFrame" in page
    assert "function withEditorFrame" in page
    assert 'const cameraLayer = svgElement("g", { id: "pe-trace-camera" });' in page
    assert "cameraLayer.appendChild(scene)" in page
    assert 'state.trace?.cameraLayer?.setAttribute("transform", transform)' in page
    assert 'state.gesture = { type: "trace-pan"' in page
    assert 'returnPlaybackCamera("graph")' in page
    assert 'zoomPlaybackCamera("graph", screen' in page
    assert 'returnPlaybackCamera("blocks")' in page
    assert 'zoomPlaybackCamera("blocks"' in page
    assert '.pe-work.tracing #pe-graph.pe-camera-ready' in page
    assert 'event.button !== 0 || !state.spaceDown' in page
    assert 'event.button === 0 && state.spaceDown' in page
    assert 'window.addEventListener("blur", releaseCameraModifier)' in page
    assert "const playerTrace = { ...withEditorFrame(trace), autoplay: false };" in page
    assert "if (state.trace.playOnReady" in page
    assert "worker.togglePlayback();" in page
    assert '#mg-canvas{fill:transparent!important}' in page
    assert 'mg-halo-gradient' not in page
    assert '.pe-work.tracing #pe-graph {' not in page
    assert 'svg.classList.toggle("pe-hidden", view !== "graph")' in page
    assert 'world.style.visibility = state.view === "graph" && trace.scene !== null ? "hidden" : ""' in page
    assert "await worker.returnToStart()" in page
    assert "function reductionWorkerReady" in page
    assert "return renderTraceGif(false)" in page
    assert "0.8 + amount * 1.2" in page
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


def test_the_editors_own_labels_are_cut_exactly_as_pythons_are():
    """The editor sizes nodes itself, so it has to agree with the renderer.

    It draws a node the animation will later draw, so a label it measures
    differently is a node that changes size the moment the program is played.
    Its width formula also counted CODE POINTS where Python counts UTF-16
    units, so the two already disagreed about anything outside the basic
    plane; both now measure the same way.
    """
    script = _SCRIPT.findall(pg.editor_page("(f 1)"))[-1]
    glyphs = re.search(r"const GLYPHS = \{.*?\};", script, re.DOTALL)
    lifted = re.search(
        r"const MAX_TEXT = 48;.*?function widthFor\(node\) \{.*?\n\}",
        script,
        re.DOTALL,
    )
    assert glyphs is not None and lifted is not None, "the editor moved its label code"

    cases = [
        ("parent", "symbol"),
        ("*", "symbol"),
        ("", "list"),
        ("", "dot"),
        ("", "symbol"),
        ("\U0001f600" * 60, "symbol"),
        (
            '"subtract-atom: the atom is unbound, so no single occurrence is '
            'named; use remove-atom to drain every atom, or name a pattern"',
            "symbol",
        ),
    ]
    program = "\n".join(
        [
            glyphs.group(0),
            lifted.group(0),
            f"const cases = {json.dumps([{'name': n, 'kind': k} for n, k in cases])};",
            "console.log(JSON.stringify("
            "cases.map((node) => [displayText(node), widthFor(node)])));",
        ]
    )
    answered = subprocess.run(
        ["node", "--input-type=module", "-e", program],
        text=True,
        capture_output=True,
        check=False,
    )
    assert answered.returncode == 0, answered.stderr

    from pettagrapher.layout import display_text, node_width
    from pettagrapher.model import GraphNode

    expected = [
        [display_text(node), node_width(node)]
        for node in (GraphNode(id="n", name=name, kind=kind) for name, kind in cases)
    ]
    assert json.loads(answered.stdout) == expected


def test_the_playback_controls_cannot_be_squeezed_out_of_the_layout():
    """A grid row does not shrink an item that asks for more than it has.

    The item overflows the row, and a POSITIONED item then paints over whatever
    sits below it. The drawing area asked for 430px inside a row with 378px to
    give, so it covered the transport bar underneath and Play and Prev were
    simply gone; Next survived only because it sat past the drawing. It showed
    up on programs with long source, because the source panel is sized from the
    program and left the studio at its own floor.

    So every row that CAN give way is `minmax(0, ...)` and the items in those
    rows carry no floor of their own, which leaves the rows that cannot give
    way -- the transport and the source panel -- their room in any window.
    """
    style = re.search(r"<style>(.*?)</style>", pg.editor_page("(f 1)"), re.DOTALL)
    assert style is not None
    sheet = re.sub(r"/\*.*?\*/", " ", style.group(1), flags=re.DOTALL)
    rules = {}
    for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", sheet):
        # A rule inside `@media` carries the query in front of it; the selector
        # is whatever follows the last brace.
        name = " ".join(selector.rsplit("{", 1)[-1].split())
        rules.setdefault(name, []).append(" ".join(body.split()))

    def declaration(selector, name):
        for body in rules.get(selector, []):
            for part in body.split(";"):
                key, _, value = part.partition(":")
                if key.strip() == name:
                    return value.strip()
        return None

    # The two flexible rows, and the items sitting in them.
    assert declaration(".pe-shell", "grid-template-rows") == "58px minmax(0, 1fr) auto"
    assert declaration(".pe-main", "grid-template-rows") == "minmax(0, 1fr) auto"
    assert declaration(".pe-studio", "min-height") == "0"
    assert declaration(".pe-work", "min-height") == "0"
    # And the row that must never be given away.
    assert declaration(".pe-transport", "min-height") == "52px"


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
        "(add-atom &mettagrapher (size f 2))"
    )
    data = _payload(page)
    assert pg.to_source(pg.from_json(data["graph"])) == "(f 1)"
    assert data["sourceDirectives"] == [
        "(color f red)",
        "(highlight f)",
        "(size f 2)",
    ]
    assert "function parseEditorSource" in page


def test_a_paused_drawing_stays_where_the_viewer_put_it():
    """Zooming a paused drawing must not be undone a moment later.

    The camera returns to the playback framing so an animation is not watched
    through a view the last gesture left behind. While PAUSED there is no
    animation to watch and the viewer is looking at something, so pulling them
    back 180 milliseconds after every zoom made a paused drawing impossible to
    inspect [reported 2026-09-05].
    """
    from pettagrapher.editor import _EDITOR_SCRIPT

    scheduler = _EDITOR_SCRIPT[
        _EDITOR_SCRIPT.index("function schedulePlaybackCameraReturn(") :
    ].split("\nfunction ")[0]
    assert "state.trace?.playing" in scheduler, (
        "the return has to be conditional on playing"
    )
    assert scheduler.index("if (!state.trace?.playing) return;") < scheduler.index(
        "setTimeout"
    ), "and the guard has to come before the timer is armed"

    # Starting again is what asks for the playback framing back.
    toggle = _EDITOR_SCRIPT[
        _EDITOR_SCRIPT.index("function toggleTracePlayback(") :
    ].split("\nfunction ")[0]
    assert "returnPlaybackCamera" in toggle
