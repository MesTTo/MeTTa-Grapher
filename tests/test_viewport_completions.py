"""Purpose: port the deterministic viewport and completion expectations
used by MeTTaLingo's graph editor, including user-defined space symbols.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import pytest

from pettagrapher.completions import completions_for
from pettagrapher.viewport import (
    initial_viewport,
    pan,
    to_screen,
    to_world,
    zoom_at,
)


def test_viewport_round_trip_pan_and_cursor_centered_zoom():
    viewport = pan(initial_viewport(), 30, -10)
    viewport = zoom_at(viewport, 200, 150, 1.5)
    screen = to_screen(viewport, 12, 34)
    world = to_world(viewport, *screen)
    assert world == pytest.approx((12, 34))
    before = to_world(viewport, 200, 150)
    zoomed = zoom_at(viewport, 200, 150, 1.5)
    assert to_world(zoomed, 200, 150) == pytest.approx(before)


def test_viewport_scale_clamps_to_reference_bounds():
    viewport = initial_viewport()
    for _ in range(50):
        viewport = zoom_at(viewport, 0, 0, 2)
    assert viewport.scale == 4
    for _ in range(100):
        viewport = zoom_at(viewport, 0, 0, 0.5)
    assert viewport.scale == 0.1


def test_completions_rank_stdlib_and_fuzzy_matches():
    assert "car-atom" in completions_for("car")
    assert "!=" in completions_for("!=")
    assert completions_for("if")[0] == "if"
    assert completions_for("") == []
    assert len(completions_for("a", limit=3)) <= 3
    assert completions_for("sprs", names=["superpose", "separate"])[0] == "superpose"


def test_completions_read_user_defined_names(metta):
    with metta.fresh_space() as space:
        space.run("(= (double $x) (* $x 2))")
        assert "double" in completions_for("dou", space)

