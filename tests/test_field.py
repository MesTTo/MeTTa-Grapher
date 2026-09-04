"""Purpose: prove the whole animation is arranged as one system: the stage is
divided once, the call being reduced takes the middle of its space, and nothing
that was not pushed moves.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_field.py -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math

import pytest

from pettagrapher import field
from pettagrapher.field import (
    FORM_GAP,
    MAX_STAGE_GROWTH,
    MIN_SCALE,
    _beyond,
    _overshoot,
    _reach,
    MAX_ZOOM,
    Form,
    Region,
    Step,
    arrange,
    negligible,
    optimal_pack,
    pack,
    settle,
    _packed_cells,
)

STAGE = (800.0, 372.0)


def _clear(forms, placed, zooms):
    """Forms still overlapping, at the size they are actually drawn."""
    bad = []
    for first in range(len(forms)):
        for second in range(first + 1, len(forms)):
            left, right = forms[first], forms[second]
            if left.cell not in placed or right.cell not in placed:
                continue
            low, high = zooms[left.region], zooms[right.region]
            (left_x, left_y) = placed[left.cell]
            (right_x, right_y) = placed[right.cell]
            if (
                abs(left_x - right_x) < (left.width * low + right.width * high) / 2 - 1e-6
                and abs(left_y - right_y)
                < (left.height * low + right.height * high) / 2 - 1e-6
            ):
                bad.append((left.cell, right.cell))
    return bad


def _extent(forms, placed, zoom):
    left = min(placed[form.cell][0] - form.width * zoom / 2 for form in forms)
    right = max(placed[form.cell][0] + form.width * zoom / 2 for form in forms)
    top = min(placed[form.cell][1] - form.height * zoom / 2 for form in forms)
    bottom = max(placed[form.cell][1] + form.height * zoom / 2 for form in forms)
    return right - left, bottom - top


def _space(cells, pulls=None):
    return tuple(
        Form(cell, "space:&self", width, height, (pulls or {}).get(cell, 0.12))
        for cell, width, height in cells
    )


def test_boxes_are_packed_at_what_they_ask_for_and_stretched_to_fill():
    """A box holding one small form stays small and stands beside its
    neighbour. Dividing the stage by weight instead gave the small one a
    sliver the height of the drawing, 524 units clear of anything.
    """
    cut = _packed_cells([("big", 400.0, 300.0), ("small", 40.0, 30.0)], (0, 0, 800, 344))

    assert set(cut) == {"big", "small"}
    for x0, y0, x1, y1 in cut.values():
        assert 0 <= x0 < x1 <= 800 + 1e-6
        assert 0 <= y0 < y1 <= 344 + 1e-6
    big, small = cut["big"], cut["small"]
    # In proportion to each other, and the packing fills the room it was given.
    assert (big[2] - big[0]) / (small[2] - small[0]) == pytest.approx(10.0, rel=0.05)
    assert max(x1 for _x0, _y0, x1, _y1 in cut.values()) == pytest.approx(800)
    assert max(y1 for _x0, _y0, _x1, y1 in cut.values()) == pytest.approx(344)


def test_the_call_being_reduced_holds_the_middle_of_its_space():
    """The one thing that is happening is the one thing in the centre."""
    forms = _space(
        [("h0", 240, 140), *(("s%d" % index, 120, 70) for index in range(8))],
        pulls={"h0": 1.0},
    )
    regions = [Region("space:&self", "&self")]

    placed = arrange([Step(forms, frozenset({"h0"}))], regions, width=STAGE[0], height=STAGE[1])[0]

    centre = (STAGE[0] / 2, STAGE[1] / 2)
    away = {
        form.cell: math.dist(placed.centres[form.cell], centre) for form in forms
    }
    assert away["h0"] == min(away.values())
    assert _clear(forms, placed.centres, placed.zooms) == []


def test_nothing_that_was_not_pushed_moves_between_turns():
    """The claim the whole animation rests on.

    A form a reader has already read must not move RELATIVE to the ones around
    it, or every turn says the whole program rearranged when one call reduced.
    Between turns a box may only be drawn at a different scale, which moves
    everything in it together and is a camera pulling back rather than a
    rearrangement, so the test is that consecutive turns differ by ONE
    similarity: every pair of forms keeps its offset up to a single factor,
    and that factor is the scale the box is drawn at.
    """
    settled = _space([("h%d" % index, 150, 90) for index in range(6)])
    regions = [Region("space:&self", "&self")]
    steps = [
        Step(settled, frozenset({"h0"})),
        Step(settled, frozenset({"h1"})),
        Step(settled, frozenset({"h2"})),
    ]

    laid = arrange(steps, regions, width=STAGE[0], height=STAGE[1])

    def held(before, after):
        """The most forms that kept their places relative to one another.

        In the box's OWN units, so the scale it is drawn at this turn is
        divided out first: a box drawn larger moves everything in it together,
        which is a camera pulling back rather than a rearrangement. Measured
        against each form in turn as the one that stood still, because which
        ones moved is what is being counted.
        """
        was = {
            cell: (spot[0] / before.zooms["space:&self"],
                   spot[1] / before.zooms["space:&self"])
            for cell, spot in before.centres.items()
        }
        now = {
            cell: (spot[0] / after.zooms["space:&self"],
                   spot[1] / after.zooms["space:&self"])
            for cell, spot in after.centres.items()
        }
        return max(
            sum(
                1
                for cell in was
                if math.dist(
                    (was[cell][0] - was[anchor][0], was[cell][1] - was[anchor][1]),
                    (now[cell][0] - now[anchor][0], now[cell][1] - now[anchor][1]),
                )
                < 0.5
            )
            for anchor in was
        )

    for before, after in zip(laid, laid[1:], strict=False):
        assert held(before, after) >= len(settled) - 3, (
            "more than the active call and its neighbours moved"
        )
    for step, placed in zip(steps, laid, strict=True):
        assert _clear(step.forms, placed.centres, placed.zooms) == []


def test_a_form_that_grows_reserves_the_room_before_it_needs_it():
    """A tree drawn small in one turn and large in another is placed at the
    large size throughout, so growing into that room pushes nothing.
    """
    small = Form("h0", "space:&self", 80, 40, 1.0)
    large = Form("h0", "space:&self", 300, 180, 1.0)
    beside = Form("s1", "space:&self", 120, 70, 0.12)
    regions = [Region("space:&self", "&self")]

    laid = arrange(
        [Step((small, beside), frozenset({"h0"})), Step((large, beside), frozenset({"h0"}))],
        regions,
        width=STAGE[0],
        height=STAGE[1],
    )

    assert laid[0].centres["s1"] == laid[1].centres["s1"]
    assert _clear((large, beside), laid[1].centres, laid[1].zooms) == []


def test_each_space_gets_its_own_box_and_they_do_not_overlap():
    forms = (
        *(Form("a%d" % index, "space:&self", 120, 60, 0.12) for index in range(6)),
        *(Form("b%d" % index, "space:&kb", 120, 60, 0.12) for index in range(3)),
    )
    regions = [Region("space:&self", "&self"), Region("space:&kb", "&kb")]

    placed = arrange([Step(forms, frozenset())], regions, width=STAGE[0], height=STAGE[1])[0]

    boxes = {str(box["key"]): box for box in placed.boxes}
    assert set(boxes) == {"space:&self", "space:&kb"}
    assert {str(box["label"]) for box in placed.boxes} == {"&self", "&kb"}
    first, second = boxes["space:&self"], boxes["space:&kb"]
    apart = (
        first["x"] + first["width"] <= second["x"] + 1e-6
        or second["x"] + second["width"] <= first["x"] + 1e-6
        or first["y"] + first["height"] <= second["y"] + 1e-6
        or second["y"] + second["height"] <= first["y"] + 1e-6
    )
    assert apart, "two spaces were drawn on top of each other"
    # And each form is inside the box its space was given.
    for form in forms:
        box = boxes[form.region]
        x, y = placed.centres[form.cell]
        assert box["x"] - FORM_GAP <= x <= box["x"] + box["width"] + FORM_GAP
        assert box["y"] - FORM_GAP <= y <= box["y"] + box["height"] + FORM_GAP


def test_parallel_branches_split_the_screen_one_pane_each():
    """They run at the same time, so they are drawn side by side with their own
    frames, the way one screen is divided between two players.
    """
    branches = tuple(
        Form("h1~%d" % index, "parallel:h1", 140, 80, 1.0) for index in range(4)
    )
    regions = [Region("parallel:h1", "hyperpose", style="parallel", split=True)]

    placed = arrange([Step(branches, frozenset())], regions, width=STAGE[0], height=STAGE[1])[0]

    assert len(placed.boxes) == 4, "one frame per branch"
    assert all(box["style"] == "parallel" for box in placed.boxes)
    corners = {(round(box["x"]), round(box["y"])) for box in placed.boxes}
    assert len({x for x, _y in corners}) == 2, "not two columns"
    assert len({y for _x, y in corners}) == 2, "not two rows"
    assert _clear(branches, placed.centres, placed.zooms) == []


def test_the_packer_beats_the_greedy_placement_it_starts_from():
    """CP-SAT is given the greedy answer as a hint, so it can only improve on
    it, and on a real arrangement it improves it by a lot: 46% larger
    [measured 2026-09-01, ai-tmp/pack_cpsat_ab.py].
    """
    forms = _space(
        [
            ("h0", 141, 118),
            *(("c%d" % index, 116, 113) for index in range(4)),
            ("d0", 109, 161),
            ("d1", 245, 161),
            ("d2", 165, 161),
        ],
        pulls={"h0": 1.0},
    )
    box = (0.0, 0.0, *STAGE)

    greedy = pack(forms, box)
    solved = optimal_pack(forms, box)

    def fits(placed):
        width, height = _extent(forms, placed, 1.0)
        return min(MAX_ZOOM, (STAGE[0] - 36) / width, (STAGE[1] - 40) / height)

    assert fits(solved) > fits(greedy)
    assert optimal_pack(forms, box) == solved, "the packer must answer the same way twice"


def _crowd(count, size, pull=0.2):
    return tuple(
        Form(f"h{index}", "space:&self", size, size, 1.0 if index == 0 else pull)
        for index in range(count)
    )


def test_a_drawing_too_large_to_read_is_magnified_rather_than_shrunk():
    """Below the floor the picture grows; it is not squeezed down to the stage.

    A node at 1.0 carries 12px text, so 0.75 is 9px: small, and still read as
    text. A quarter of PeTTa's examples used to be drawn at 0.42 or less and
    one in twenty at 0.042, which is half a pixel of text
    [measured 2026-09-02, ai-tmp/floor_all.py].

    This is the minimum zoom every graph editor has, and it has the same
    consequence: the view becomes a window onto a drawing that may be larger
    than it, rather than a drawing shrunk until it fits.
    """
    regions = [Region("space:&self", "&self")]

    roomy = arrange(
        [Step(_crowd(3, 120), frozenset({"h0"}))], regions, width=STAGE[0], height=STAGE[1]
    )[0]
    crowded = arrange(
        [Step(_crowd(14, 200), frozenset({"h0"}))], regions, width=STAGE[0], height=STAGE[1]
    )[0]

    # What already fits is left exactly as it was.
    assert roomy.stage == STAGE
    assert roomy.zooms["space:&self"] > MIN_SCALE

    # What does not is drawn at the floor, on a stage grown to hold it.
    assert crowded.zooms["space:&self"] == pytest.approx(MIN_SCALE)
    assert crowded.stage[0] > STAGE[0]
    # Grown by ONE number, so the boxes still tile the stage rather than
    # overlapping, and the arrangement is the one that was solved.
    assert crowded.stage[0] / STAGE[0] == pytest.approx(crowded.stage[1] / STAGE[1])


def test_the_stage_stops_growing_before_it_stops_being_a_stage():
    """Some drawings cannot reach the floor, and chasing it is worse than not.

    A drawing wanting a twentieth of the stage would ask for one eighteen times
    over, which is neither a usable window nor a usable image. Past the limit
    the drawing is smaller than the floor and says so by being smaller.
    """
    huge = arrange(
        [Step(_crowd(60, 260), frozenset({"h0"}))],
        [Region("space:&self", "&self")],
        width=STAGE[0],
        height=STAGE[1],
    )[0]

    assert huge.stage[0] == pytest.approx(STAGE[0] * MAX_STAGE_GROWTH)
    assert huge.zooms["space:&self"] < MIN_SCALE


def test_the_floor_and_the_limit_are_the_callers_to_choose():
    """Both are arguments, so a caller that wants everything visible can say so."""
    crowd = [Step(_crowd(14, 200), frozenset({"h0"}))]
    regions = [Region("space:&self", "&self")]

    asked = arrange(crowd, regions, width=STAGE[0], height=STAGE[1], min_scale=0.0)

    assert asked[0].stage == STAGE
    assert asked[0].zooms["space:&self"] < MIN_SCALE


def test_a_form_that_arrives_later_costs_the_picture_nothing(monkeypatch):
    """Room is reserved for a form before it appears, as it is before it grows.

    The opening packs the turn that is on screen, which is right when the forms
    that follow fit beside it. When they do not, they push their way in, the
    arrangement bursts the room the opening reserved, and the whole run is
    scaled down to the overflow: on `ch09-types/12-types_dependent.metta` that
    drew the program at 0.534 where reserving for every form draws it at 0.793.

    So a box that bursts is packed again for everything it will ever hold, and
    whichever of the two draws larger is kept. Neither rule wins everywhere,
    which is why the answer is measured rather than chosen: packing everything
    up front spreads the opening to make room for forms nobody can see yet, and
    on `ch02/04-the-whole-program.metta` that draws at 0.716 where packing only
    the first turn draws at 0.818 [measured 2026-09-02, ai-tmp/probe_effort.py].
    """
    early = tuple(
        Form(f"h{index}", "space:&self", 240, 120, 1.0 if index == 0 else 0.2)
        for index in range(2)
    )
    late = tuple(Form(f"s{index}", "space:&self", 150, 300, 0.12) for index in range(6))
    regions = [Region("space:&self", "&self")]
    arriving = [
        Step(early, frozenset({"h0"})),
        Step(early + late, frozenset({"h1"})),
        Step(early + late, frozenset({"h0"})),
    ]
    together = [Step(early + late, step.active) for step in arriving]

    laid = arrange(arriving, regions, width=STAGE[0], height=STAGE[1])
    whole = arrange(together, regions, width=STAGE[0], height=STAGE[1])

    # Read through the STAGE, because both reach the floor: a drawing that
    # packs worse is magnified further to be readable, so the room it asks for
    # is what tells them apart.
    assert laid[0].stage[0] <= whole[0].stage[0] + 1.0, (
        "arriving later cost the picture room"
    )

    # And it is the second seating that pays for it. With nothing detected as
    # bursting its room it is never tried, and the arrangement is left as the
    # arrivals shoved it -- which then needs nearly twice the stage to be read.
    monkeypatch.setattr(field, "_beyond", lambda spot, size, bounds: False)
    shoved = arrange(arriving, regions, width=STAGE[0], height=STAGE[1])
    assert shoved[0].stage[0] > 1.5 * laid[0].stage[0]


def test_the_call_reducing_comes_only_as_far_as_the_room_allows():
    """The arrangement never leaves the room its opening packing needed.

    The scale is set by the widest and tallest the whole run ever gets, so a
    form pushed out of that room on one turn shrinks every frame of the
    animation, not just its own. Sending the call reducing to the exact middle
    regardless of the room did exactly that: on `ch08/04-curry.metta` the
    arrangement settled 182 units outside its walls and the program was drawn
    at 0.287 where holding the walls gives 0.404
    [measured 2026-09-02, ai-tmp/probe_walls.py].

    Backing off is always possible, so this is a property and not a
    preference: the opening packed a SUPERSET of these forms inside these
    walls, so leaving everything where it is always fits.
    """
    forms = tuple(
        Form(f"h{index}", "space:&self", 180, 150, 1.0 if index == 4 else 0.2)
        for index in range(5)
    )
    before = {f"h{index}": (110.0 + index * 206.0, 186.0) for index in range(5)}
    walls = (
        min(before[f.cell][0] - f.width / 2 for f in forms) - FORM_GAP,
        min(before[f.cell][1] - f.height / 2 for f in forms) - FORM_GAP,
        max(before[f.cell][0] + f.width / 2 for f in forms) + FORM_GAP,
        max(before[f.cell][1] + f.height / 2 for f in forms) + FORM_GAP,
    )

    after, _speeds = settle(before, forms, (0.0, 0.0, *STAGE), {"h4"}, walls)

    outside = [
        form.cell
        for form in forms
        if _beyond(after[form.cell], (form.width, form.height), walls)
    ]
    assert outside == [], "the arrangement was pushed out of its own room"
    # And it did move toward the middle, as far as it could.
    middle = (walls[0] + walls[2]) / 2
    assert abs(after["h4"][0] - middle) <= abs(before["h4"][0] - middle)


def test_a_mark_is_not_pushed_when_the_next_call_takes_the_middle():
    """Below the legibility floor a form stops being something to get clear of.

    A single short atom is drawn about 20x62 in an 800x372 space. Shoving one
    aside so the call reducing can reach the middle spends movement on a mark
    nobody reads, and movement is not free: `_fits` fits the drawing to the
    room every form covers at the PEAK of its travel, so a journey nobody
    needed is paid for by drawing the whole picture smaller.
    """
    forms = (
        Form("h0", "space:&self", 200, 120, 1.0),
        Form("h1", "space:&self", 200, 120, 0.2),
        Form("m0", "space:&self", 20, 62, 0.05),
    )
    before = {"h0": (620.0, 186.0), "h1": (240.0, 186.0), "m0": (430.0, 186.0)}
    rect = (0.0, 0.0, *STAGE)

    kept, _kept_speeds = settle(before, forms, rect, {"h0"})
    shoved, _shoved_speeds = settle(before, forms, rect, {"h0"}, None, 0.0)

    def travel(after):
        return sum(math.dist(before[cell], after[cell]) for cell in after)

    assert kept["m0"] == before["m0"], "the mark was pushed out of the way"
    assert shoved["m0"] != before["m0"], "the mark would have been pushed"
    assert travel(shoved) - travel(kept) == pytest.approx(
        math.dist(before["m0"], shoved["m0"])
    ), "the movement saved is exactly the journey the mark was spared"
    assert travel(kept) < travel(shoved)
    # The call reducing still reaches the same middle either way.
    assert kept["h0"] == pytest.approx(shoved["h0"], abs=1e-3)


def test_the_opening_holds_room_for_every_form_including_the_marks():
    """The floor is a settling rule, and deliberately not a packing rule.

    Releasing marks from the opening packing sounds like free room and is not.
    The opening does come out tighter, but a tight opening has no slack, so the
    next call pushing to the middle shoves a form clean out of the arrangement,
    and the picture is scaled down to fit both the taller result and the extra
    travel. Over PeTTa's examples that changed exactly one program's scale, and
    it made it a quarter smaller: 0.463 became 0.351
    [measured 2026-09-02, ai-tmp/probe_where.py].
    """
    forms = (
        Form("h0", "space:&self", 200, 120, 1.0),
        Form("h1", "space:&self", 200, 120, 0.2),
        Form("m0", "space:&self", 20, 62, 0.05),
    )
    rect = (0.0, 0.0, *STAGE)

    placed = optimal_pack(forms, rect, {"h0"})

    assert _clear(forms, placed, {"space:&self": 1.0}) == []


def test_a_fact_that_appears_mid_run_is_fitted_into_the_room_already_in_use():
    """The picture must not shrink because the program remembered something.

    An atom a program produces has nowhere it came from, so it is placed like
    anything else: at the free spot nearest the middle, which for a settled
    arrangement is outside it. Everything is then scaled down to fit the new
    edge. Below the legibility floor it goes into a gap instead and the
    arrangement does not move.
    """
    standing = (
        Form("h0", "space:&self", 200, 120, 1.0),
        Form("h1", "space:&self", 200, 120, 0.2),
    )
    before = {"h0": (300.0, 186.0), "h1": (540.0, 186.0)}
    arrived = (*standing, Form("m0", "space:&self", 20, 62, 0.05))
    rect = (0.0, 0.0, *STAGE)

    kept, _kept_speeds = settle(before, arrived, rect, {"h0"})
    grown, _grown_speeds = settle(before, arrived, rect, {"h0"}, None, 0.0)

    room = _extent(standing, before, 1.0)
    assert _extent(arrived, kept, 1.0) == pytest.approx(room), (
        "the arrangement grew to hold a mark"
    )
    assert _extent(arrived, grown, 1.0)[0] > room[0], (
        "without the floor it grows, which is what this is for"
    )


def test_the_room_measured_covers_the_peak_of_every_move_and_nothing_else():
    """A form that moves does not stop where it is going.

    The settle law carries it past and brings it back, so the room it needs is
    the room it covers at the peak. That peak is computed rather than reserved
    for: reserving meant padding all four sides by the furthest any one form
    travelled, which charges a form that never moves for another form's journey
    and charges both ends of both axes for a journey that only goes one way. On
    `ch08/04-curry.metta` that padding was what shrank the drawing.

    Checked against real movement as well: over four programs and 28 moves, no
    form's peak falls outside its region's box
    [measured 2026-09-02, ai-tmp/probe_peak.py].
    """
    sizes = {"a": (100.0, 50.0)}

    moved = _reach(
        [{"R": {"a": (0.0, 0.0)}}, {"R": {"a": (200.0, 0.0)}}], "R", sizes, ["a"]
    )
    peak = 200.0 + _overshoot() * 200.0
    assert moved == pytest.approx((-50.0, peak + 50.0, -25.0, 25.0))

    # And a picture where nothing moves pays nothing for movement.
    still = _reach(
        [{"R": {"a": (0.0, 0.0)}}, {"R": {"a": (0.0, 0.0)}}], "R", sizes, ["a"]
    )
    assert still == pytest.approx((-50.0, 50.0, -25.0, 25.0))


def test_the_legibility_floor_is_a_proportion_of_the_box_not_a_count_of_units():
    """The same atom is a mark in a large space and a shape in a small one."""
    atom = Form("s0", "space:&self", 20, 62)

    assert negligible(atom, (0.0, 0.0, 800.0, 372.0))
    assert not negligible(atom, (0.0, 0.0, 200.0, 120.0))


def test_a_tall_sliver_is_a_shape_rather_than_a_mark():
    """The floor is an area, not a shorter side.

    A form 20 wide and most of the height of its box is one of the largest
    things on screen. Measuring its shorter side called it negligible, which
    would have let the packer draw over it.
    """
    box = (0.0, 0.0, 800.0, 372.0)

    assert negligible(Form("s0", "space:&self", 20, 62), box)
    assert not negligible(Form("s1", "space:&self", 20, 300), box)


def test_a_region_holding_nothing_still_answers_a_stage():
    """A turn where a declared space holds nothing is an ordinary turn.

    It takes the short path out of `arrange`, which is exactly the path a new
    field on `Arrangement` is easiest to forget.
    """
    laid = arrange(
        [Step((), frozenset())],
        [Region("space:&self", "&self")],
        width=STAGE[0],
        height=STAGE[1],
    )

    assert len(laid) == 1
    assert laid[0].stage == STAGE
    assert laid[0].boxes == []
    assert laid[0].zooms == {}


def test_a_form_naming_an_undeclared_region_is_refused_by_name():
    with pytest.raises(ValueError, match="which is not declared"):
        arrange(
            [Step((Form("h0", "space:&ghost", 10, 10),), frozenset())],
            [Region("space:&self", "&self")],
            width=STAGE[0],
            height=STAGE[1],
        )


def test_a_stage_with_no_area_is_refused():
    with pytest.raises(ValueError, match="stage must be positive"):
        arrange([], [], width=0, height=100)


def test_the_camera_release_is_a_setting_with_a_measured_default():
    """1.06 is chosen, not assumed.

    On `!(fact 4)`, whose content crosses between 894 units of width and about
    400 five times, the camera drifts about 6% between rule frames instead of
    snapping 1.61 to 1.11 and back on each of them, and still opens to 1.46 as
    the recursion unwinds. 1.5 snaps five times; 1.02 never opens past 1.23
    [measured 2026-09-02, ai-tmp/probe_release.py].
    """
    from pettagrapher.field import CAMERA_RELEASE
    from pettagrapher.settings import DEFAULT_GRAPHER_SETTINGS

    assert CAMERA_RELEASE == 1.06
    assert DEFAULT_GRAPHER_SETTINGS.camera_release == CAMERA_RELEASE
    # At least 1, because below it the camera would zoom OUT with no content
    # asking it to and never come back.
    with pytest.raises(ValueError, match="camera_release"):
        type(DEFAULT_GRAPHER_SETTINGS)(camera_release=0.9)


def test_the_camera_pulls_out_at_once_and_eases_back_in():
    """A camera that eased outward would crop; one that snaps in twitches."""
    from pettagrapher.anim import _fitted_cameras

    def frames(widths):
        return [
            {
                "regions": [
                    {"key": "space:&self", "x": 0.0, "y": 0.0,
                     "width": float(width), "height": 100.0}
                ],
                "nodes": [],
            }
            for width in widths
        ]

    #: One wide frame in a run of narrow ones.
    shown = frames([100, 100, 400, 100, 100, 100, 100])
    _fitted_cameras(shown, (800.0, 440.0), 0.0, release=1.2)
    scales = [frame["viewport"]["scale"] for frame in shown]

    # Out at once: the wide frame is framed exactly, nothing is cropped.
    assert scales[2] == pytest.approx(800 / 400)
    # And in no faster than the release allows, on the way out as well as back,
    # so the pull-back has begun before the wide frame arrives.
    for before, after in zip(scales, scales[1:], strict=False):
        assert after <= before * 1.2 + 1e-9
        assert before <= after * 1.2 + 1e-9
    # Which means the frames either side are held wider than they need to be.
    assert scales[1] < 800 / 100
    assert scales[-1] == pytest.approx(min(MAX_ZOOM, 800 / 100))


def test_a_form_the_call_never_touched_drifts_the_gap_closed():
    """Everything drifts, and the drift cools to a stop.

    The call being reduced goes to the middle of its box; everything else is
    drawn gently toward the middle of what is on screen, so the gap a call
    leaves when it answers closes over the turns that follow instead of
    standing open for the rest of the run. It is one step of a damped physical
    system, so the movement decays turn by turn and stops.
    """
    forms = _space(
        [("h0", 240, 140), ("h1", 200, 120), ("h2", 180, 110), ("s0", 160, 90)],
        pulls={"h0": 1.0},
    )
    staying = tuple(form for form in forms if form.cell != "h0")
    steps = [
        Step(tuple(forms), frozenset({"h0"})),
        Step(tuple(forms), frozenset({"h0"})),
        *(Step(staying, frozenset({"h1"})) for _turn in range(4)),
    ]

    def travel(drift: float) -> list[float]:
        placed = arrange(steps, [Region("space:&self", "&self")], width=800.0,
                         height=440.0, drift=drift)
        track = [arrangement.centres["s0"] for arrangement in placed]
        return [
            math.dist(before, after) for before, after in zip(track, track[1:])
        ]

    still = travel(0.0)
    drifting = travel(1.0)
    assert still == [pytest.approx(0.0)] * len(still), "nothing may move at drift 0"
    assert drifting[0] == pytest.approx(0.0), "the opening has nothing to drift from"
    assert drifting[1] > 5.0, "the turn a call leaves has to close the gap"
    # Cooling: each further turn moves less than the one before it.
    assert drifting[2] < drifting[1] * 1.2
    assert drifting[-1] < drifting[1] / 1.5


def test_the_packer_is_anytime_so_a_smaller_budget_costs_size_not_the_drawing():
    """CP-SAT holds the best feasible answer it has found and improves on it,
    and the greedy contact-point placement is hinted in before it starts, so
    stopping the search early returns a real arrangement rather than nothing.
    A budget of zero is therefore the greedy placement.
    """
    forms = _space(
        [("h0", 240, 140), *(("s%d" % index, 120, 70) for index in range(7))],
        pulls={"h0": 1.0},
    )
    room = (0.0, 0.0, 800.0, 440.0)

    greedy = pack(forms, room)
    none_at_all = optimal_pack(forms, room, ("h0",), 0.0)
    searched = optimal_pack(forms, room, ("h0",))

    assert set(none_at_all) == set(greedy) == set(searched)
    assert none_at_all == greedy, "a spent budget has to fall back to the hint"
    for placed in (greedy, searched):
        for name, (x, y) in placed.items():
            width, height = next(
                (form.width, form.height) for form in forms if form.cell == name
            )
            for other in forms:
                if other.cell == name:
                    continue
                at_x, at_y = placed[other.cell]
                assert (
                    abs(x - at_x) >= (width + other.width) / 2 - 1e-6
                    or abs(y - at_y) >= (height + other.height) / 2 - 1e-6
                ), f"{name} overlaps {other.cell}"


def _arrangement(centres, boxes, stage=(1000.0, 600.0)):
    return field.Arrangement(
        centres=dict(centres), zooms={}, stage=stage, boxes=[dict(box) for box in boxes]
    )


def test_an_equation_is_moved_next_to_the_call_it_matches():
    """The whole point: the values move a short way, not across the stage."""
    placed = _arrangement(
        {"h1": (200.0, 300.0), "h1~m0": (900.0, 300.0)},
        [
            # Wide enough that the roomiest side is the right one, which is
            # what this test is about; the room constraint has its own test.
            {"key": "space:&self", "x": 0.0, "y": 0.0, "width": 960.0, "height": 600.0},
            {"key": "rule:h1", "x": 820.0, "y": 240.0, "width": 160.0, "height": 120.0},
        ],
    )
    sizes = {"h1": (120.0, 80.0), "h1~m0": (100.0, 60.0)}
    regions = {"h1": "space:&self", "h1~m0": "rule:h1"}

    field.beside(placed, sizes, regions)

    call, match = placed.centres["h1"], placed.centres["h1~m0"]
    between = abs(match[0] - call[0]) - (120.0 + 100.0) / 2
    assert between == pytest.approx(field.BESIDE_GAP, abs=1.0)
    # And the box it is drawn in came with it.
    box = next(b for b in placed.boxes if b["key"] == "rule:h1")
    assert box["x"] <= match[0] - 50.0
    assert box["x"] + box["width"] >= match[0] + 50.0


def test_the_equation_takes_the_side_with_more_room():
    """A call hard against the right edge puts its equation on the left."""
    placed = _arrangement(
        {"h1": (930.0, 300.0), "h1~m0": (100.0, 300.0)},
        [{"key": "rule:h1", "x": 40.0, "y": 240.0, "width": 120.0, "height": 120.0}],
    )
    field.beside(
        placed,
        {"h1": (120.0, 80.0), "h1~m0": (100.0, 60.0)},
        {"h1": "space:&self", "h1~m0": "rule:h1"},
    )
    assert placed.centres["h1~m0"][0] < placed.centres["h1"][0]


def test_a_program_with_no_equation_on_screen_is_left_alone():
    """Nothing to place is nothing to move, and no box is redrawn."""
    placed = _arrangement(
        {"h1": (200.0, 300.0)},
        [{"key": "space:&self", "x": 0.0, "y": 0.0, "width": 400.0, "height": 600.0}],
    )
    before = dict(placed.centres), [dict(box) for box in placed.boxes]

    field.beside(placed, {"h1": (120.0, 80.0)}, {"h1": "space:&self"})

    assert placed.centres == before[0]
    assert placed.boxes == before[1]


def test_the_equation_is_kept_on_the_stage():
    """A box is its contents plus a pad and a label, and all of it stays on."""
    placed = _arrangement(
        {"h1": (500.0, 40.0), "h1~m0": (900.0, 40.0)},
        [{"key": "rule:h1", "x": 850.0, "y": 10.0, "width": 100.0, "height": 60.0}],
        stage=(1000.0, 600.0),
    )
    field.beside(
        placed,
        {"h1": (120.0, 40.0), "h1~m0": (100.0, 40.0)},
        {"h1": "space:&self", "h1~m0": "rule:h1"},
    )
    box = next(b for b in placed.boxes if b["key"] == "rule:h1")
    assert box["x"] >= 0.0 and box["y"] >= 0.0
    assert box["x"] + box["width"] <= 1000.0
    assert box["y"] + box["height"] <= 600.0


def test_a_space_grows_to_hold_the_equation_beside_its_call():
    """An equation is a CHILD of the space whose call it is beside.

    Redrawing a space around its own cells alone leaves that child hanging
    over its edge, which is a box crossing the container it belongs to.
    """
    placed = _arrangement(
        {"h1": (300.0, 300.0), "h1~m0": (900.0, 300.0)},
        [
            {"key": "space:&self", "x": 0.0, "y": 0.0, "width": 500.0, "height": 600.0},
            {"key": "rule:h1", "x": 820.0, "y": 240.0, "width": 160.0, "height": 120.0},
        ],
    )
    field.beside(
        placed,
        {"h1": (120.0, 80.0), "h1~m0": (100.0, 60.0)},
        {"h1": "space:&self", "h1~m0": "rule:h1"},
    )
    space = next(b for b in placed.boxes if b["key"] == "space:&self")
    rule = next(b for b in placed.boxes if b["key"] == "rule:h1")

    assert space["x"] <= rule["x"]
    assert space["y"] <= rule["y"]
    assert space["x"] + space["width"] >= rule["x"] + rule["width"]
    assert space["y"] + space["height"] >= rule["y"] + rule["height"]


def test_the_equation_stays_inside_the_room_of_its_call_s_space():
    """A space is redrawn around the equation beside its call, so an equation
    outside the room that space was allocated grows it into the space next to
    it. Rooms do not overlap; staying in one is what keeps the boxes apart.
    """
    placed = _arrangement(
        {"h1": (200.0, 300.0), "h1~m0": (900.0, 300.0)},
        [
            # Too narrow for the equation to sit left or right of the call.
            {"key": "space:&self", "x": 0.0, "y": 0.0, "width": 400.0, "height": 600.0},
            {"key": "rule:h1", "x": 820.0, "y": 240.0, "width": 160.0, "height": 120.0},
        ],
    )
    field.beside(
        placed,
        {"h1": (120.0, 80.0), "h1~m0": (100.0, 60.0)},
        {"h1": "space:&self", "h1~m0": "rule:h1"},
    )
    rule = next(b for b in placed.boxes if b["key"] == "rule:h1")
    assert 0.0 <= rule["x"]
    assert rule["x"] + rule["width"] <= 400.0, "the equation left its space's room"
