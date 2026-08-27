"""Purpose: verify deterministic GIF pacing, license retention, and playback
options adapted from MeTTaLingo's gif-pacing tests.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import json
import re

import pytest
from metta.atoms import parse

import pettagrapher as pg
from pettagrapher.gif import frames_per_step


class _Event:
    def __init__(self, kind, term, answer=None, depth=0):
        self.kind = kind
        self.term = term
        self.answer = answer
        self.depth = depth


class _Trace:
    def trace(self, _source):
        term = parse("(f 1)")
        return [_Event("call", term), _Event("exit", term, parse("2"))]


def _payload(page):
    match = re.search(
        r'<script id="mg-trace-data" type="application/json">(.*?)</script>',
        page,
        re.DOTALL,
    )
    assert match is not None
    return json.loads(match.group(1))


def test_gif_frame_pacing_matches_javascript_rounding_and_budget():
    assert frames_per_step(1) == 14
    assert frames_per_step(1, morph_ms=900, step_ms=40) == 23
    assert frames_per_step(1, morph_ms=550, step_ms=25) == 22
    assert frames_per_step(6, explicit=30) == 30
    assert frames_per_step(40, explicit=30, max_frames=20) == 1


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"transitions": -1}, "transitions"),
        ({"transitions": 1, "step_ms": 0}, "step_ms"),
        ({"transitions": 1, "explicit": 0}, "explicit"),
        ({"transitions": 1, "max_frames": 0}, "max_frames"),
    ],
)
def test_gif_frame_pacing_rejects_invalid_options(kwargs, message):
    with pytest.raises(ValueError, match=message):
        frames_per_step(**kwargs)


def test_reduction_page_embeds_encoder_license_export_and_playback_options():
    page = pg.reduction_page(_Trace(), "!(f 1)", autoplay=False, loop=True)
    payload = _payload(page)

    assert payload["autoplay"] is False
    assert payload["loop"] is True
    assert payload["loopHold"] == 260
    assert payload["gif"] == {
        "width": 640,
        "height": 352,
        "stepMs": 40,
        "holdMs": 260,
        "maxFrames": 180,
    }
    assert '<button id="mg-export" type="button">Export GIF</button>' in page
    assert "The MIT License (MIT)" in page
    assert "Copyright (c) 2017 Matt DesLauriers" in page
    assert "https://github.com/mattdesl/gifenc/tree/v1.0.3" in page
    assert "if (payload.autoplay)" in page
    assert "payload.loop" in page
    assert "globalThis.pettagrapherReduction" in page
    assert "await document.fonts.ready" in page
    assert "Prime SVG font and filter caches" in page
    assert "await visitFrames(append)" in page
    assert "cancelMotion();\n  settle(previousIndex);" in page
    assert "const gifRasterReady" in page
    assert "await gifRasterReady" in page
    assert "let cachedGifBlob = null" in page
    assert "if (gifEncoding === null) gifEncoding = encodeGif()" in page
    assert page == pg.reduction_page(_Trace(), "!(f 1)", autoplay=False, loop=True)


@pytest.mark.parametrize("name", ["autoplay", "loop"])
def test_reduction_page_rejects_non_boolean_playback_options(name):
    with pytest.raises(TypeError, match=rf"{name} must be bool"):
        pg.reduction_page(_Trace(), "!(f 1)", **{name: 1})
