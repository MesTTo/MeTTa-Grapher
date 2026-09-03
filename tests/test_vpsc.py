"""Purpose: prove overlap removal moves rectangles the shortest distance that
clears them, holds heavy ones still, and answers the same way every run.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_vpsc.py -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
import random

import pytest

from pettagrapher.vpsc import (
    SEPARATION_SLACK,
    Rect,
    Variable,
    remove_overlaps,
)


def _clear(rects, centres, separation=0.0):
    """Pairs still overlapping after being moved, if any."""
    bad = []
    for first in range(len(rects)):
        for second in range(first + 1, len(rects)):
            left, right = rects[first], rects[second]
            (left_x, left_y), (right_x, right_y) = centres[first], centres[second]
            across = (left.width + right.width) / 2 + separation - abs(left_x - right_x)
            down = (left.height + right.height) / 2 + separation - abs(left_y - right_y)
            if across > 1e-6 and down > 1e-6:
                bad.append((first, second))
    return bad


def _travelled(rects, centres):
    return sum(
        math.dist((rect.x, rect.y), centre)
        for rect, centre in zip(rects, centres, strict=True)
    )


def test_an_arrangement_with_no_overlaps_is_left_completely_alone():
    """The claim the whole drawing rests on.

    A form that nothing ran into must be exactly where it was, or a reader
    sees motion and reads it as something having happened.
    """
    rects = [Rect(0, 0, 50, 20), Rect(200, 0, 50, 20), Rect(400, 0, 50, 20)]

    assert remove_overlaps(rects, 5) == [(0.0, 0.0), (200.0, 0.0), (400.0, 0.0)]


def test_a_heavy_rectangle_pushes_and_is_not_pushed():
    """Weight is what makes the call being reduced the one that moves others.

    It is a weight in a least-squares problem rather than a rule, so the heavy
    one is not pinned; it is simply so expensive to move that the solution
    spends the displacement on everything else.
    """
    rng = random.Random(4)
    heavy = Rect(400, 200, 300, 160, weight=1e6)
    light = [
        Rect(400 + rng.uniform(-90, 90), 200 + rng.uniform(-60, 60), 120, 70)
        for _ in range(8)
    ]
    rects = [heavy, *light]

    centres = remove_overlaps(rects, 20)

    assert math.dist(centres[0], (400, 200)) < 0.01
    assert _travelled(light, centres[1:]) > 100
    assert _clear(rects, centres, 20) == []


def test_only_what_is_landed_on_gives_way():
    """A settled row keeps its order and its untouched members keep their place."""
    row = [Rect(0, 0, 80, 40), Rect(120, 0, 80, 40), Rect(240, 0, 80, 40)]
    arriving = Rect(120, 0, 140, 40, weight=1e6)

    centres = remove_overlaps([*row, arriving], 10)

    assert centres[0] == (0.0, 0.0)
    assert centres[2] == (240.0, 0.0)
    # Weight is a cost, not a pin, so the heavy one settles a whisker off what
    # it asked for. At 10^6 that whisker is 5e-5 of a unit.
    assert centres[3] == pytest.approx((120.0, 0.0), abs=1e-3)
    assert math.dist(centres[1], (120.0, 0.0)) > 1.0, "the one it landed on moved"
    assert _clear([*row, arriving], centres, 10) == []


def test_two_rectangles_in_exactly_the_same_place_separate_the_same_way_twice():
    """There is no line between their centres to separate along, so the order
    they were given in decides, and it decides identically every run.
    """
    rects = [Rect(0, 0, 100, 40), Rect(0, 0, 100, 40)]

    first = remove_overlaps(rects, 10)
    second = remove_overlaps(rects, 10)

    assert first == second
    assert _clear(rects, first, 10) == []


@pytest.mark.parametrize("seed", [1, 2, 3, 7, 11])
def test_a_crowd_of_rectangles_ends_with_none_overlapping(seed):
    """One horizontal pass then one vertical pass is a heuristic and is not
    guaranteed to finish in one round: moving a rectangle down can slide it
    into a neighbour the horizontal pass had already cleared, which is why
    `remove_overlaps` repeats to a fixed point.

    Two seeds here used to reach that fixed point still holding an overlapping
    pair, because the pair was apart by less than the separation asked for and
    the constraint generator measured overlap without counting it, so neither
    pass claimed the pair [measured 2026-09-01, ai-tmp/probe_converge.py].
    """
    rng = random.Random(seed)
    rects = [
        Rect(
            rng.uniform(0, 800),
            rng.uniform(0, 400),
            rng.uniform(60, 220),
            rng.uniform(30, 120),
        )
        for _ in range(40)
    ]

    centres = remove_overlaps(rects, 26)

    assert _clear(rects, centres, 26) == []


def test_a_pair_a_fraction_short_of_its_gap_is_left_where_it_is():
    """Rounding is not an overlap, and answering it is not free.

    The arrangements handed here come from a packer that states its geometry in
    whole units, so a pair lands a fraction under the nominal gap. Solving for
    that fraction rearranges everything downstream of it: asked to close a
    0.24-unit shortfall, the solver answered with an arrangement 64.9 units
    outside its walls, and the drawing is scaled to whatever sticks out
    [measured 2026-09-02, ai-tmp/probe_margin.py].
    """
    short = SEPARATION_SLACK / 2
    rounded = [
        Rect(0.0, 0.0, 100.0, 100.0, 1.0),
        Rect(126.0 - short, 0.0, 100.0, 100.0, 1.0),
    ]

    assert remove_overlaps(rounded, 26.0) == [(0.0, 0.0), (126.0 - short, 0.0)]

    # A real overlap is still opened to the full gap asked for.
    landed = [
        Rect(0.0, 0.0, 100.0, 100.0, 1.0),
        Rect(60.0, 0.0, 100.0, 100.0, 1.0),
    ]
    moved = remove_overlaps(landed, 26.0)
    assert abs(moved[0][0] - moved[1][0]) >= 126.0 - 1e-6


def test_walls_hold_the_arrangement_inside_its_box():
    """A wall is an ordinary variable held by its weight, so the same solver
    keeps forms inside their box as keeps them off each other. Clamping them
    back afterwards would put one on top of another.
    """
    rects = [Rect(100 + index * 10, 100, 80, 40) for index in range(4)]

    centres = remove_overlaps(rects, 8, bounds=(0.0, 0.0, 600.0, 400.0))

    for rect, (x, y) in zip(rects, centres, strict=True):
        assert -1e-6 <= x - rect.width / 2 and x + rect.width / 2 <= 600 + 1e-6
        assert -1e-6 <= y - rect.height / 2 and y + rect.height / 2 <= 400 + 1e-6
    assert _clear(rects, centres, 8) == []


def test_one_rectangle_is_still_held_inside_its_box():
    """"Inside its box" is a property of every answer, not of most of them.

    One rectangle has nothing to be separated from, so the solver is skipped;
    the box still applies, and with no neighbour there is nothing that moving
    it in could be put on top of.
    """
    outside = [Rect(500.0, -40.0, 100.0, 60.0, 1.0)]

    (x, y), = remove_overlaps(outside, 26.0, (0.0, 0.0, 400.0, 300.0))

    assert (x - 50.0, y - 30.0) >= (0.0, 0.0)
    assert x + 50.0 <= 400.0
    assert y + 30.0 <= 300.0


def test_one_rectangle_is_answered_without_solving_anything():
    assert remove_overlaps([Rect(3, 4, 10, 10)], 5) == [(3.0, 4.0)]
    assert remove_overlaps([], 5) == []


def test_a_weightless_variable_is_refused_rather_than_dividing_by_zero():
    with pytest.raises(ValueError, match="weight must be positive"):
        Variable(0.0, 0.0)
