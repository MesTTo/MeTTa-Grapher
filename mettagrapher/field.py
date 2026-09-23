"""Purpose: place a program's forms inside the boxes they belong to, so the
call being reduced holds the middle of its own space and the rest settle
around it without overlapping.
Assumes: every form arrives with a measured width and height and names the
region it belongs to; sizes are in layout units, and one region key names one
box.
Guarantees: placement is a pure function of its arguments. There is no random
number anywhere in it, iteration counts are fixed rather than convergence
tested, and every loop runs in a stated order, so the same forms place to the
same coordinates in the browser player and in the GIF. Every turn after the
first stays inside the room the opening packing needed, which is what makes the
scale a property of that packing rather than of the worst moment in the run;
`settle` backs the call being reduced off toward where it was until the
arrangement fits, and staying put always does.
Fails when: a form is wider or taller than the stage it must fit in; it is
placed and scaled down with everything else rather than clipped, so a single
enormous term shrinks the picture instead of escaping it.
Decides: a box is given the room its contents PACK INTO rather than a share
of the stage, the packed boxes are stretched to fill it, and they are then
stood next to what they DRAW rather than next to what they were given, so a
box holding one small form stays small and stands beside its neighbour; a
form's pull toward the middle is its own, so the active call wins the centre.
[source: https://github.com/d3/d3-hierarchy/blob/main/src/pack/siblings.js; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_field.py -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
from collections.abc import Collection, Iterator, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from ortools.sat.python import cp_model

from .motion import DEFAULT_SETTLE_CURVE
from .vpsc import Rect, remove_overlaps

#: Clearance kept between two forms, and between a form and its region's
#: border. Wide enough that two neighbouring trees read as two trees.
FORM_GAP = 26.0
REGION_PAD = 18.0
#: Room at the top of a region for its own name, so a form never sits under
#: the label that says which space it is in.
REGION_LABEL = 22.0
#: A region drawn smaller than this is not a box, it is a smudge; a space with
#: one atom in it still has to be readable.
REGION_MIN = 90.0

#: The golden angle. Used to break a tie between two candidate positions that
#: are exactly as good as each other, so the choice is reproducible without a
#: random number.
GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))

#: The smallest a graph node is ever drawn, as a fraction of the size it is
#: designed at. Node text is 12px at 1.0, so the floor is the designed size:
#: nothing is ever drawn smaller than it was drawn to be read at. A quarter of
#: PeTTa's examples used to be drawn at 0.42 or less, one in twenty at 0.042 --
#: half a pixel of text [measured 2026-09-02, ai-tmp/floor_all.py].
#:
#: A drawing that cannot fit its box at this size is not shrunk to fit. The
#: whole picture is MAGNIFIED until the smallest box reaches the floor and the
#: stage grows with it, which is what every graph editor does with a minimum
#: zoom: the drawing may be larger than the view.
#:
#: This only reaches the eye where the drawing is shown at its own size, which
#: is the exported GIF: the image grows with the stage, so the same node is
#: rendered into more pixels. A viewer that FITS the stage divides the
#: magnification straight back out, and the editor fits, because this stage
#: carries an answer belt along its bottom and a space name along the top of
#: each box and a cropping view loses them [measured 2026-09-02: resting the
#: editor at 1.34 on `ch05/06-specializecyclic.metta` put the scene's top 79
#: pixels above the panel and took the whole belt off the bottom].
#: [source: Cytoscape.js `minZoom`, https://js.cytoscape.org/#core/viewport-manipulation]
MIN_SCALE = 1.0

#: How far the stage may grow to reach `MIN_SCALE`, per axis. Without a limit a
#: program whose drawing wants to be a twentieth of the stage would ask for a
#: stage eighteen times over, which is neither a usable window nor a usable
#: image. At 4.0 the drawing is at most four screens across, which is what the
#: floor above needs: at 2.5 the tenth percentile stayed at 0.886 however high
#: the floor was set, because the growth ran out first
#: [measured 2026-09-02, ai-tmp/floor_sweep.py, 136 programs].
MAX_STAGE_GROWTH = 4.0


#: The stage every lane is laid out on before any magnification. One pair of
#: numbers for both lanes, so a graph and the blocks of the same program are
#: the same size and the side-by-side drawing lines up.
STAGE_WIDTH = 800.0
STAGE_HEIGHT = 440.0


#: A form is never blown up past this, so a program that has reduced to one
#: small atom does not fill the canvas with it.
MAX_ZOOM = 2.0

#: How much the camera may zoom back IN from one turn to the next. It pulls
#: OUT at once, because not pulling out crops, and eases back because snapping
#: in the moment a wide frame passes is a twitch rather than a camera move.
#: This is a limiter's attack and release: instant attack so the signal never
#: clips, slow release so it does not pump. 1.0 holds the whole run at its
#: widest moment; a large number is a raw per-frame fit.
#:
#: 1.06 on `!(fact 4)`, whose content crosses between 894 units of width and
#: about 400 five times: the camera drifts about 6% between rule frames rather
#: than snapping 1.61 to 1.11 and back on each of them, and opens to 1.46 as
#: the recursion unwinds. At 1.5 it snaps five times; at 1.02 it never opens
#: past 1.23 and the ending is drawn no larger than the middle
#: [measured 2026-09-02, ai-tmp/probe_release.py].
CAMERA_RELEASE = 1.06


def hugged(
    room: tuple[float, float, float, float],
    held: Sequence[tuple[float, float, float, float]],
    pad: float,
    label: float,
) -> tuple[float, float, float, float]:
    """One box drawn round WHAT IT HOLDS, inside the room it was given.

    A container is its contents plus its padding, which is Fructure's idiom;
    the allocation decides how much room a box may take, not how much of it to
    draw. It is also what gives a camera something to frame: boxes that fill
    the stage ARE the stage, so a turn holding one small form would be framed
    no tighter than a turn holding a whole equation beside its call.
    [source: https://github.com/disconcision/fructure/blob/master/src/layout/draw-fruct.rkt
     `render-menu`, which sizes a popout from `image-width`/`image-height` of
     its laid-out contents]

    Both lanes use this. Rects are `(left, top, right, bottom)`.
    """
    if not held:
        return room
    return (
        max(room[0], min(left for left, _t, _r, _b in held) - pad),
        max(room[1], min(top for _l, top, _r, _b in held) - pad - label),
        min(room[2], max(right for _l, _t, right, _b in held) + pad),
        min(room[3], max(bottom for _l, _t, _r, bottom in held) + pad),
    )


def released(fits: Sequence[float], release: float) -> list[float]:
    """Instant attack, eased release, run in both directions.

    A camera pulls OUT at once, because easing outward crops, and eases back IN
    by at most `release` per turn. Backwards as well as forwards, so it has
    already started pulling out when the wide turn arrives instead of snapping
    on it. This is a limiter's envelope: instant attack so the signal never
    clips, slow release so it does not pump.

    Both lanes use this, on the scale each of them frames with.
    """
    eased = list(fits)
    for index in range(1, len(eased)):
        eased[index] = min(eased[index], eased[index - 1] * release)
    for index in range(len(eased) - 2, -1, -1):
        eased[index] = min(eased[index], eased[index + 1] * release)
    return eased

#: How small a form has to be, against the box it is in, before it stops being
#: something to get out of the way of when the arrangement settles. A stored
#: fact covering under a hundredth of its space is a mark rather than something
#: to read, and shoving one aside so the call being reduced can reach the
#: middle spends movement on the wrong thing. Movement is not free: `_fits`
#: fits the drawing to the room a form covers at the PEAK of its travel, so a
#: journey nobody needed is paid for by drawing the whole picture smaller.
#:
#: This is a SETTLING rule and deliberately not a packing rule. The opening
#: arrangement holds room for every form, marks included. Releasing them there
#: sounds like free room and is not: the opening does come out tighter, but a
#: tight opening has no slack, so the next call pushing to the middle shoves a
#: form clean out of the arrangement and the picture is scaled down to fit both
#: the taller result and the extra travel.
#:
#: Read as a length: a form is a mark below 9% of the box in each direction,
#: which is 0.81% of its area. Cartography draws the same limit the same way,
#: as a minimum AREA for an areal feature and a separate, much finer minimum
#: WIDTH for a linear one. Every form here is areal, a drawn subtree rather
#: than a hairline, so the area rule is the one that applies.
#: [source: Toepfer 1974, "0.25 mm^2 for the area of a lake as already
#:  problematic", via https://doi.org/10.1080/23729333.2023.2165218; commit=ddf32421b12b353b375265742044d656a455031f]
#: [measured: names 98 of 3223 form/box pairs over 76 programs, every one a
#:  single short atom drawn about 20x62 in an 800x372 box and never a call;
#:  command=ai-tmp/probe_sizes.py; fixture=PeTTa examples; commit=ddf32421b12b353b375265742044d656a455031f]
#: [measured: applying it to the packing too made one program a quarter
#:  smaller, 0.463 to 0.351, and changed no other program's scale at all;
#:  command=ai-tmp/probe_where.py; fixture=PeTTa examples; commit=ddf32421b12b353b375265742044d656a455031f]
OVERLAP_FLOOR = 0.09


def negligible(
    form: Form,
    rect: tuple[float, float, float, float],
    floor: float | None = None,
) -> bool:
    """Whether a form is too small in this box to be worth getting clear of.

    Measured against the box rather than in units, so the rule holds whatever
    the drawing is scaled to, and measured BEFORE anything is placed, so it
    does not depend on the scale it helps decide.

    Compared by AREA, not by shorter side. A form 20 wide and the full height
    of its box has a tiny shorter side and is still one of the largest things
    on screen, and releasing it would let a call settle straight over it. The
    two tests name the same forms on the corpus as it stands, because nothing
    in it is that thin, so this is a defect fixed before it was hit rather than
    after.
    """
    # Read at the call rather than bound as a default, so the constant above
    # stays the one place the policy lives and setting it takes effect.
    limit = OVERLAP_FLOOR if floor is None else floor
    width = max(1.0, rect[2] - rect[0])
    height = max(1.0, rect[3] - rect[1])
    return form.width * form.height < limit**2 * width * height


def _overshoot() -> float:
    """How far past its destination a moving form travels, as a fraction.

    Read from the default settle law rather than written down twice. A program
    that replaces that law with one that overshoots further can still clip; the
    reserve below is sized for the law that ships.
    """
    return max(0.0, max(DEFAULT_SETTLE_CURVE.samples) - 1.0)


@dataclass(frozen=True)
class Form:
    """One drawable thing to place: a call, a stored atom, a parallel branch.

    ``cell`` is what the arrangement calls it and what a seed is looked up by.
    It is finer than a program slot, because the branches of one hyperpose
    call are separate things to place and share a slot.
    """

    cell: str
    region: str
    width: float
    height: float
    #: How strongly this form wants the middle, 0 to 1. The call being reduced
    #: is 1 and it therefore wins: everything else is pushed out around it,
    #: which is the whole reason it reads as the thing that is happening.
    pull: float = 0.2


@dataclass(frozen=True)
class Region:
    """One box, and the boxes inside it.

    Containment is a TREE because that is what it is on screen: a hyperpose
    happens inside the space its call belongs to, and its panes are carved out
    of that space's box. Holding regions as a flat list and letting a fan
    compete with its own space for the stage is what this replaces: the space
    kept the room for its calls in every frame, including the ones where the
    fan was all there was, so six panes were squeezed into a strip and drew
    their branches at 0.014 scale [measured 2026-09-01].
    """

    key: str
    label: str
    #: "space" for an atomspace, "parallel" for one hyperpose call's branches.
    style: str = "space"
    #: A split region divides its box into one pane per form and draws each
    #: pane's border, because its forms are running AT THE SAME TIME and a
    #: shared box would say they were taking turns. Anything else settles into
    #: one cluster inside one box.
    split: bool = False
    #: The boxes inside this one. They are given room out of its room.
    children: tuple[Region, ...] = ()

    def walk(self) -> Iterator[Region]:
        """This region and every region inside it, outermost first."""
        yield self
        for child in self.children:
            yield from child.walk()


@dataclass(frozen=True)
class Arrangement:
    """Where every form ended up, and the boxes drawn around them."""

    #: Form centre in stage coordinates, per cell.
    centres: dict[str, tuple[float, float]]
    #: How much each region's contents were scaled to fill their box. A form's
    #: own size is multiplied by the zoom of the region it is in.
    zooms: dict[str, float]
    #: How big the stage has to be to hold this drawing at no less than
    #: `MIN_SCALE`. The nominal stage when nothing had to be magnified.
    stage: tuple[float, float]
    #: Region rectangles, ready for a renderer: key, x, y, width, height,
    #: label and style.
    boxes: list[dict[str, object]]


#: How far an equation cell sits from the call it is matching. A pair closer
#: than this reads as one drawing rather than two.
BESIDE_GAP = FORM_GAP + REGION_PAD


def beside(
    placed: Arrangement,
    sizes: Mapping[str, tuple[float, float]],
    regions: Mapping[str, str],
) -> None:
    """Move each equation cell to sit BESIDE the call it is matching.

    The allocation gives an equation its room as a sibling of the whole space,
    which is a column down one side of the stage, so the equation is drawn
    nowhere near the call whose values are moving into it: over PeTTa's corpus
    the two were a median 38.5% of the stage apart, and 96% of 5,165 placements
    were more than a tenth of it apart [measured 2026-09-03,
    ai-tmp/sweep_gaps.py]. `anim`'s own account of the drawing says the
    equation "gets a cell of its own beside that call", and this is what makes
    that true.

    The side is whichever has the most room between the call and the stage
    edge, and it is chosen ONCE for the call rather than per frame: a cell that
    changes sides between frames reads as movement, and the only movement this
    drawing may show is the program's.

    Nothing is asked to be free first. Beside a call in a full program there is
    no free room, so the equation is put where it belongs and everything else
    gives way around it: `remove_overlaps` holds the call and the equation
    still at `ACTIVE_WEIGHT` and moves the rest the least it can, which is the
    same solver the forms inside a box are separated with.

    Each region's box is then taken from where its cells ended up rather than
    from the room it was allocated, so a box still holds what it is drawn
    around.
    """
    pairs = {
        cell: cell.split("~", 1)[0]
        for cell, region in regions.items()
        if str(region).startswith("rule:")
    }
    drawn = {
        cell: (
            sizes[cell][0] * placed.zooms.get(regions[cell], 1.0),
            sizes[cell][1] * placed.zooms.get(regions[cell], 1.0),
        )
        for cell in regions
        if cell in sizes and cell in placed.centres
    }
    rooms = {str(box["key"]): box for box in placed.boxes}
    wanted: dict[str, tuple[float, float] | None] = {}
    for match, call in pairs.items():
        if match not in drawn or call not in drawn:
            continue
        # Inside the call's own space first, because a space that does not have
        # to grow leaves every other box where it was. Only when the equation
        # cannot fit there at all is the space grown around it and the stage
        # used as the bound -- `_refit` redraws the box and `_apart` moves the
        # spaces that were in the way. A call as big as its space is the common
        # case, not a rare one: `!(fact 3)` is a 332x362 call and a 274x262
        # equation inside a 586x423 space, so every side came out negative and
        # the equation stayed in a box 592 units away, which is how far the
        # body then had to jump to replace the call [measured 2026-09-04].
        wanted[match] = _roomiest_side(
            placed.centres[call],
            drawn[call],
            drawn[match],
            _room(rooms, regions.get(call), placed.stage),
        ) or _roomiest_side(
            placed.centres[call],
            drawn[call],
            drawn[match],
            (0.0, 0.0, placed.stage[0], placed.stage[1]),
        )
    moving = {match: where for match, where in wanted.items() if where is not None}
    if not moving:
        return
    placed.centres.update(moving)
    held = set(moving) | {pairs[match] for match in moving}
    order = sorted(drawn)
    settled = remove_overlaps(
        [
            Rect(
                *placed.centres[cell],
                *drawn[cell],
                ACTIVE_WEIGHT if cell in held else 1.0,
            )
            for cell in order
        ],
        FORM_GAP,
        (0.0, 0.0, placed.stage[0], placed.stage[1]),
    )
    placed.centres.update(dict(zip(order, settled, strict=True)))
    _refit(placed, drawn, regions)


def _room(
    rooms: Mapping[str, dict[str, object]],
    region: str | None,
    stage: tuple[float, float],
) -> tuple[float, float, float, float]:
    """The box an equation beside this call has to stay inside.

    Its call's SPACE, because that is the box the equation ends up drawn in
    and the space is redrawn around it: a space grown past the room it was
    allocated runs into the space next to it, which `ch08/15-roman.metta` did
    not do before this pass existed and did afterwards, `&&&` over `&^&`
    [measured 2026-09-04, ai-tmp/_overlap_one.py]. Rooms do not overlap, so
    staying in one is what keeps the boxes apart.
    """
    box = rooms.get(str(region)) if region else None
    if box is None:
        return (0.0, 0.0, stage[0], stage[1])
    left, top = float(box["x"]), float(box["y"])
    return (left, top, left + float(box["width"]), top + float(box["height"]))


def _roomiest_side(
    call: tuple[float, float],
    call_size: tuple[float, float],
    size: tuple[float, float],
    room: tuple[float, float, float, float],
) -> tuple[float, float] | None:
    """Beside this call, on the side with the most room between it and the edge.

    Room is measured for the BOX, not just the cell: a box is its contents
    plus a pad on every side and a label strip on top, and a cell against the
    edge puts that strip outside.
    """
    step_x = call_size[0] / 2 + BESIDE_GAP + size[0] / 2
    step_y = call_size[1] / 2 + BESIDE_GAP + size[1] / 2
    edge_x = size[0] / 2 + REGION_PAD
    top_edge = size[1] / 2 + REGION_PAD + REGION_LABEL
    bottom_edge = size[1] / 2 + REGION_PAD
    candidates = [
        ((call[0] + step_x, call[1]), room[2] - (call[0] + step_x) - edge_x),
        ((call[0] - step_x, call[1]), (call[0] - step_x) - room[0] - edge_x),
        ((call[0], call[1] + step_y), room[3] - (call[1] + step_y) - bottom_edge),
        ((call[0], call[1] - step_y), (call[1] - step_y) - room[1] - top_edge),
    ]
    fits = [(room, where) for where, room in candidates if room >= 0]
    if not fits:
        return None
    return max(fits, key=lambda pair: pair[0])[1]


def _refit(
    placed: Arrangement,
    drawn: Mapping[str, tuple[float, float]],
    regions: Mapping[str, str],
) -> None:
    """Each box redrawn around the cells that ended up in it.

    And around the boxes that belong to it. An equation's box is a CHILD of
    the space whose call it is beside, so a space redrawn around its own cells
    alone can end with that child hanging over its edge: on
    `ch08/13-patrick_iterate_quad.metta` the space ended at x=1508 with the
    equation reaching 1616 [measured 2026-09-04, ai-tmp/sweep_overlaps.py].
    """
    spans: dict[str, tuple[float, float, float, float]] = {}

    def hold(region: str, edges: tuple[float, float, float, float]) -> None:
        was = spans.get(region)
        spans[region] = edges if was is None else (
            min(was[0], edges[0]), min(was[1], edges[1]),
            max(was[2], edges[2]), max(was[3], edges[3]),
        )

    for cell, region in regions.items():
        if cell not in drawn or cell not in placed.centres:
            continue
        centre, (width, height) = placed.centres[cell], drawn[cell]
        hold(str(region), (
            centre[0] - width / 2, centre[1] - height / 2,
            centre[0] + width / 2, centre[1] + height / 2,
        ))
    # An inner box's own room first, then the space it belongs to grown to
    # cover it, pad and label included, because that is what will be drawn.
    for region in list(spans):
        if region.startswith("space:"):
            continue
        call = region.partition(":")[2]
        parent = regions.get(call)
        if parent is None or not str(parent).startswith("space:"):
            continue
        inner = spans[region]
        hold(str(parent), (
            inner[0] - REGION_PAD, inner[1] - REGION_PAD - REGION_LABEL,
            inner[2] + REGION_PAD, inner[3] + REGION_PAD,
        ))
    for box in placed.boxes:
        span = spans.get(str(box["key"]))
        if span is None:
            continue
        left = max(0.0, span[0] - REGION_PAD)
        top = max(0.0, span[1] - REGION_PAD - REGION_LABEL)
        right = min(placed.stage[0], span[2] + REGION_PAD)
        bottom = min(placed.stage[1], span[3] + REGION_PAD)
        box["x"], box["y"] = left, top
        box["width"], box["height"] = max(0.0, right - left), max(0.0, bottom - top)


def pack(
    forms: Sequence[Form],
    rect: tuple[float, float, float, float],
) -> dict[str, tuple[float, float]]:
    """Place forms around the middle of a box, the one that wants it most first.

    The call being reduced is placed AT the centre and every other form is
    then placed at the free position nearest the centre that it fits in, so
    the picture assembles outward from the thing that is happening. That is
    the oil-in-water arrangement: the active form takes the middle and the
    rest are displaced around it, with no form ever overlapping another.

    This is `d3-hierarchy`'s `packSiblings` idea -- place greedily, always as
    close to the centre as will fit -- with rectangles instead of circles, so
    the candidate positions are the contact points of the boxes already down
    rather than tangent circles. The candidates are the standard ones from the
    rectangle-packing literature: flush against a placed box on one axis, and
    lined up with some placed box's centre or edge on the other.
    [source: https://github.com/d3/d3-hierarchy/blob/main/src/pack/siblings.js; commit=ddf32421b12b353b375265742044d656a455031f]
    [source: Jylanki, "A Thousand Ways to Pack the Bin", 2010, section 4 (contact points)]

    A force simulation was measured against this first, in d3-force's own
    shape: attraction to the centre, rectangular collision splitting by mass,
    d3's alpha schedule. It settles to a similar density but it cannot put the
    active form ON the centre, because the collisions that are holding it
    there also push it about: over three real programs it finished 32, 95 and
    14 units off centre while this finishes on it, and it drew the forms
    smaller in two cases of the three
    [measured 2026-09-01, ai-tmp/pack_ab.py].

    Distance is measured in the BOX's own units, so "nearest the centre" grows
    an ellipse with the box's aspect and a wide box fills wide. Measuring it
    in pixels grew a circle, and a circle in a 2.2:1 box leaves both ends
    empty.
    """
    # Biggest pull first, then biggest, then by name: every part of the order
    # is a property of the form itself, so the arrangement does not depend on
    # the order the frames happened to list them in.
    order = sorted(forms, key=lambda form: (-form.pull, -form.width * form.height, form.cell))
    return _greedy(order, rect)


def _insert(
    forms: Sequence[Form],
    around: Mapping[str, tuple[float, float]],
    sizes: Mapping[str, Form],
    rect: tuple[float, float, float, float],
    floor: float = 0.0,
) -> dict[str, tuple[float, float]]:
    """Place forms that have never been placed, without disturbing the rest.

    A program produces atoms as it runs, and one that has just appeared has
    nowhere it came from. It goes to the free spot nearest the middle, which
    is the same rule the opening arrangement uses, applied to what is already
    on screen.
    """
    occupied = [
        (spot[0], spot[1], sizes[cell].width, sizes[cell].height)
        for cell, spot in around.items()
        if cell in sizes
    ]
    return _greedy(list(forms), rect, occupied, floor)


def _contacts(
    width: float,
    height: float,
    down: Sequence[tuple[float, float, float, float]],
    wobble: float,
    centre: tuple[float, float],
    span: tuple[float, float],
) -> list[tuple[float, float]]:
    """Where a box of this size could go, nearest the middle first.

    The standard contact points from the rectangle-packing literature: flush
    against a placed box on one axis, and lined up with some placed box's
    centre or edge on the other.
    [source: Jylanki, "A Thousand Ways to Pack the Bin", 2010, section 4]
    """
    rows: set[float] = set()
    columns: set[float] = set()
    for at_x, at_y, at_w, at_h in down:
        columns.update((at_x, at_x - (at_w - width) / 2, at_x + (at_w - width) / 2))
        rows.update((at_y, at_y - (at_h - height) / 2, at_y + (at_h - height) / 2))
    candidates: set[tuple[float, float]] = set()
    for at_x, at_y, at_w, at_h in down:
        reach_x = (width + at_w) / 2 + FORM_GAP
        reach_y = (height + at_h) / 2 + FORM_GAP
        for side in (at_x - reach_x, at_x + reach_x):
            candidates.update((side, row) for row in rows)
        for side in (at_y - reach_y, at_y + reach_y):
            candidates.update((column, side) for column in columns)
    centre_x, centre_y = centre
    span_x, span_y = span
    # Nearest the centre first, so the first candidate that fits is the best
    # one and the overlap test stops there. Distance is measured in the BOX's
    # own units, so "nearest the centre" grows an ellipse with the box's aspect
    # and a wide box fills wide; measuring it in pixels grew a circle, and a
    # circle in a 2.2:1 box leaves both ends empty.
    return sorted(
        candidates,
        key=lambda spot: (
            ((spot[0] - centre_x) / span_x) ** 2 + ((spot[1] - centre_y) / span_y) ** 2,
            # Ties resolved by a fixed rotation rather than by whichever order
            # a set happened to iterate in.
            math.cos(wobble) * spot[0] + math.sin(wobble) * spot[1],
        ),
    )


def _tuck(
    marks: Sequence[Form],
    down: Sequence[tuple[float, float, float, float]],
    rect: tuple[float, float, float, float],
    start: int = 0,
) -> dict[str, tuple[float, float]]:
    """Fit a mark that has appeared mid-run into the room already in use.

    A program produces atoms as it runs, and one that arrives is placed without
    disturbing what a reader has already read. A mark STAYS INSIDE the box the
    settled forms occupy, so a new fact appearing can never enlarge what has to
    be scaled to fit and can never move anything: the picture does not shrink
    because the program remembered something.

    A mark prefers a gap and takes the least covered place when there is no
    gap, because being drawn over is what being a mark means. Among gaps it
    takes the OUTERMOST, so the middle stays free for what arrives after it.
    """
    if not marks:
        return {}
    settled = list(down)
    if settled:
        inside = (
            min(x - w / 2 for x, _y, w, _h in settled),
            min(y - h / 2 for _x, y, _w, h in settled),
            max(x + w / 2 for x, _y, w, _h in settled),
            max(y + h / 2 for _x, y, _w, h in settled),
        )
    else:
        inside = rect
    centre = ((inside[0] + inside[2]) / 2, (inside[1] + inside[3]) / 2)
    span = (max(1.0, inside[2] - inside[0]), max(1.0, inside[3] - inside[1]))

    def covered(x: float, y: float, width: float, height: float) -> float:
        total = 0.0
        for at_x, at_y, at_w, at_h in settled:
            total += max(0.0, (width + at_w) / 2 - abs(x - at_x)) * max(
                0.0, (height + at_h) / 2 - abs(y - at_y)
            )
        return total

    placed: dict[str, tuple[float, float]] = {}
    for offset, form in enumerate(marks):
        width, height = max(1.0, form.width), max(1.0, form.height)
        room = [
            spot
            for spot in _contacts(
                width, height, settled, (start + offset) * GOLDEN_ANGLE, centre, span
            )
            if inside[0] <= spot[0] - width / 2
            and spot[0] + width / 2 <= inside[2]
            and inside[1] <= spot[1] - height / 2
            and spot[1] + height / 2 <= inside[3]
        ]
        # Free room first, and then the OUTERMOST free room. A mark is the
        # least important thing in the picture, so it takes the edge of the
        # arrangement and leaves the middle for what arrives later. Giving it
        # the innermost gap instead filled the room a later call needed, and
        # that call went outside the arrangement and made it taller: the turn
        # after the opening grew from 322.6 to 417.4 and set the scale for the
        # whole run [measured 2026-09-02, ai-tmp/probe_steps.py].
        spot = (
            min(
                room,
                key=lambda place: (
                    covered(*place, width, height),
                    -(((place[0] - centre[0]) / span[0]) ** 2
                      + ((place[1] - centre[1]) / span[1]) ** 2),
                ),
            )
            if room
            else centre
        )
        placed[form.cell] = spot
        # Recorded so the NEXT mark avoids this one. Marks stacked on marks
        # gain nothing: the room they were released from belongs to the calls.
        settled.append((spot[0], spot[1], width, height))
    return placed


def _greedy(
    order: Sequence[Form],
    rect: tuple[float, float, float, float],
    occupied: Sequence[tuple[float, float, float, float]] = (),
    floor: float = 0.0,
) -> dict[str, tuple[float, float]]:
    """The contact-point placement both the opening and an insertion use.

    ``floor`` is zero for the opening, which therefore holds room for every
    form including the marks. Only an insertion into a settled arrangement
    passes a real floor, so a fact that appears mid-run is fitted into the
    room already in use instead of extending the picture.
    """
    x0, y0, x1, y1 = rect
    centre_x, centre_y = (x0 + x1) / 2, (y0 + y1) / 2
    span_x = max(1.0, x1 - x0)
    span_y = max(1.0, y1 - y0)
    placed: dict[str, tuple[float, float]] = {}
    down: list[tuple[float, float, float, float]] = list(occupied)

    def free(x: float, y: float, width: float, height: float) -> bool:
        for at_x, at_y, at_w, at_h in down:
            if (
                abs(x - at_x) < (width + at_w) / 2 + FORM_GAP - 1e-6
                and abs(y - at_y) < (height + at_h) / 2 + FORM_GAP - 1e-6
            ):
                return False
        return True

    # Everything worth reading is placed first, and placed as though the marks
    # did not exist, so what it does never depends on how many marks there are.
    readable = [form for form in order if not negligible(form, rect, floor)]
    for index, form in enumerate(readable):
        width, height = max(1.0, form.width), max(1.0, form.height)
        if not down:
            placed[form.cell] = (centre_x, centre_y)
            down.append((centre_x, centre_y, width, height))
            continue
        spot = next(
            (
                place
                for place in _contacts(
                    width,
                    height,
                    down,
                    index * GOLDEN_ANGLE,
                    (centre_x, centre_y),
                    (span_x, span_y),
                )
                if free(place[0], place[1], width, height)
            ),
            (centre_x, centre_y),
        )
        placed[form.cell] = spot
        down.append((spot[0], spot[1], width, height))
    placed.update(
        _tuck(
            [form for form in order if negligible(form, rect, floor)],
            down,
            rect,
            start=len(readable),
        )
    )
    return placed


#: How long the packer may search, in DETERMINISTIC time rather than seconds,
#: so the same program packs the same way on a fast machine and a slow one.
#: Measured over three real arrangements, this is the knee: it lifts how large
#: the forms are drawn by 46% and 23% on two of them and the third is bound by
#: its own area, and doubling it again buys nothing
#: [measured 2026-09-01, ai-tmp/pack_cpsat_ab.py]. A program with few forms
#: never spends it: eight forms are packed PROVABLY optimally in 8ms.
PACK_EFFORT = 2.0

#: How much room the packer is allowed to spread into, as a multiple of the
#: box. It is not confined to the box, because a program can hold more than
#: fits at full size and the drawing is then scaled down to suit; too tight a
#: bound just makes the search miss the good arrangements.
PACK_SPREAD = 3

#: How much the packer prefers a tight arrangement over a centred one. Large
#: enough that centring never costs a unit of the bounding box, since the
#: centring term is bounded by the room and one unit of width already costs a
#: whole room's height.
CENTRE_WEIGHT = 4096


def optimal_pack(
    forms: Sequence[Form],
    rect: tuple[float, float, float, float],
    active: Collection[str] = (),
    effort: float = PACK_EFFORT,
) -> dict[str, tuple[float, float]]:
    """The arrangement that lets the forms be drawn as LARGE as possible.

    Placing rectangles without overlap so their bounding box suits a given
    shape is two-dimensional packing, which is NP-hard and which constraint
    solvers are very good at. This states it directly -- one interval variable
    per form per axis, one `no_overlap_2d`, and an objective that minimises
    the bounding box measured against the box's own aspect -- and lets CP-SAT
    do the search.

    EVERY form gets room here, including the ones too small to read. Releasing
    those from the packing was measured and it is not worth it: over PeTTa's
    examples it changed the scale of exactly one program, and it made it a
    quarter smaller. The opening came out tighter, which sounds like a win, but
    a tight opening has no slack, so the next call pushing its way to the
    middle shoved a form out of the arrangement; the picture is then scaled to
    fit both the taller arrangement and the travel, because `_fits` reserves
    the room every form covers at the peak of its travel. 0.463 became 0.351
    [measured 2026-09-02, ai-tmp/probe_where.py]. The floor belongs to
    `settle`, where it costs nothing and can only reduce movement.

    The greedy contact-point placement is used as a HINT rather than being
    thrown away. It gives the solver a feasible answer before it starts, so
    the whole budget goes on improving rather than searching, and a program
    too large to solve still gets the greedy answer instead of nothing: 30
    forms returned no solution at all until they were hinted
    [measured 2026-09-01, ai-tmp/pack_cpsat_ab.py].

    ANYTIME, which is what makes a budget safe here: CP-SAT holds the best
    feasible answer it has found and improves on it, so stopping it early
    returns a real arrangement rather than nothing. The greedy placement is
    already hinted in, so even a budget of zero returns that. `effort` is in
    DETERMINISTIC time rather than seconds, so the same program packs the same
    way on a fast machine and a slow one.
    [source: https://developers.google.com/optimization/reference/python/sat/python/cp_model]
    """
    if len(forms) < 2:
        return pack(forms, rect)
    x0, y0, x1, y1 = rect
    room_x = max(1, int(round(x1 - x0)))
    room_y = max(1, int(round(y1 - y0)))
    limit_x, limit_y = room_x * PACK_SPREAD, room_y * PACK_SPREAD
    widths = [int(round(form.width + FORM_GAP)) for form in forms]
    heights = [int(round(form.height + FORM_GAP)) for form in forms]
    limit_x = max(limit_x, max(widths) + 1)
    limit_y = max(limit_y, max(heights) + 1)

    model = cp_model.CpModel()
    lefts = [
        model.new_int_var(0, limit_x - widths[i], f"x{i}") for i in range(len(forms))
    ]
    tops = [
        model.new_int_var(0, limit_y - heights[i], f"y{i}") for i in range(len(forms))
    ]
    model.add_no_overlap_2d(
        [
            model.new_interval_var(lefts[i], widths[i], lefts[i] + widths[i], f"h{i}")
            for i in range(len(forms))
        ],
        [
            model.new_interval_var(tops[i], heights[i], tops[i] + heights[i], f"v{i}")
            for i in range(len(forms))
        ],
    )
    used_x = model.new_int_var(1, limit_x, "used_x")
    used_y = model.new_int_var(1, limit_y, "used_y")
    for index in range(len(forms)):
        model.add(used_x >= lefts[index] + widths[index])
        model.add(used_y >= tops[index] + heights[index])
    # The drawing is scaled by min(room_x / used_x, room_y / used_y), so the
    # arrangement drawn largest is the one with the smallest
    # max(used_x / room_x, used_y / room_y). Cross-multiplied to stay integer.
    worst = model.new_int_var(1, limit_x * room_y + limit_y * room_x, "worst")
    model.add_max_equality(worst, [used_x * room_y, used_y * room_x])

    # And, second to that, the call being reduced sits in the middle of what
    # is packed. Without this the opening arrangement puts it wherever it
    # packs best, and the very first turn then has to drag it to the middle
    # and everything else out of its way: one form moved 117 units on a turn
    # where nothing had been rewritten [measured 2026-09-01, tests/test_field.py].
    # Doubled throughout to keep the halves integral.
    penalty: list[Any] = []
    wanted = set(active)
    for index, form in enumerate(forms):
        if form.cell not in wanted:
            continue
        for position, size, span, limit in (
            (lefts[index], widths[index], used_x, limit_x),
            (tops[index], heights[index], used_y, limit_y),
        ):
            away = model.new_int_var(-2 * limit, 2 * limit, f"away{index}")
            model.add(away == 2 * position + size - span)
            distance = model.new_int_var(0, 2 * limit, f"distance{index}")
            model.add_abs_equality(distance, away)
            penalty.append(distance)
    if penalty:
        # The packing term dominates: it changes by at least `room_y` for one
        # unit of width, and the centring term is bounded by the room itself.
        model.minimize(worst * CENTRE_WEIGHT + sum(penalty))
    else:
        model.minimize(worst)

    seed = pack(forms, rect)
    least_x = min(seed[form.cell][0] - form.width / 2 for form in forms)
    least_y = min(seed[form.cell][1] - form.height / 2 for form in forms)
    for index, form in enumerate(forms):
        model.add_hint(
            lefts[index],
            max(0, min(limit_x - widths[index], int(round(seed[form.cell][0] - form.width / 2 - least_x)))),
        )
        model.add_hint(
            tops[index],
            max(0, min(limit_y - heights[index], int(round(seed[form.cell][1] - form.height / 2 - least_y)))),
        )

    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    solver.parameters.random_seed = 1
    solver.parameters.max_deterministic_time = max(0.0, effort)
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return seed
    return {
        form.cell: (
            x0 + solver.value(lefts[index]) + widths[index] / 2,
            y0 + solver.value(tops[index]) + heights[index] / 2,
        )
        for index, form in enumerate(forms)
    }


def _panes(
    forms: Sequence[Form],
    rect: tuple[float, float, float, float],
) -> tuple[dict[str, tuple[float, float]], dict[str, tuple[float, float, float, float]]]:
    """Give each form its own pane on an equal grid, and answer where they are.

    A hyperpose runs its branches at the same time, so the screen is divided
    between them the way one screen is divided between players: equal panes,
    laid out in the grid that best suits the shape of the box. They get equal
    room because they are equal claims on the reader's attention, and a
    treemap will not do it: weighted by content it gives equal branches equal
    AREA in different shapes, so six identical branches came out in a 115 by
    354 box and a 248 by 168 one [measured 2026-09-01].
    """
    x0, y0, x1, y1 = rect
    count = max(1, len(forms))
    span_x, span_y = max(1.0, x1 - x0), max(1.0, y1 - y0)
    # The shape the panes want is the shape of what goes in them, not a square:
    # branches are usually taller than they are wide, and a square pane then
    # wastes its sides on every one of them.
    want = sum(
        max(1e-6, form.width) / max(1e-6, form.height) for form in forms
    ) / count

    def ranked(columns: int) -> tuple[int, float]:
        rows = math.ceil(count / columns)
        pane = (span_x / columns) / max(1e-6, span_y / rows)
        # A grid with no empty cell first, because a split screen with a hole
        # in it says a branch is missing. Then the closest to the shape wanted.
        return (columns * rows - count, abs(math.log(pane / want)))

    columns = min(range(1, count + 1), key=ranked)
    rows = math.ceil(count / columns)
    width = span_x / columns
    height = span_y / rows
    placed: dict[str, tuple[float, float]] = {}
    panes: dict[str, tuple[float, float, float, float]] = {}
    for index, form in enumerate(forms):
        column, row = index % columns, index // columns
        left = x0 + column * width
        top = y0 + row * height
        panes[form.cell] = (left, top, left + width, top + height)
        _across, down = _insets((left, top, left + width, top + height))
        placed[form.cell] = (left + width / 2, top + down / 2 + height / 2)
    return placed, panes


#: How much harder the call being reduced holds its place than anything else.
#: It is a weight in the least-squares problem, so this is the ratio between
#: how far it will be moved and how far a stored atom will be: at 10^6 the
#: active call stays put to within a thousandth of a unit while everything
#: around it gives way [measured 2026-09-01, ai-tmp/probe_vpsc.py].
ACTIVE_WEIGHT = 1e6


def settle(
    previous: Mapping[str, tuple[float, float]],
    forms: Sequence[Form],
    rect: tuple[float, float, float, float],
    active: Collection[str],
    bounds: tuple[float, float, float, float] | None = None,
    floor: float | None = None,
    speeds: Mapping[str, tuple[float, float]] | None = None,
    heat: float = 0.0,
) -> tuple[dict[str, tuple[float, float]], dict[str, tuple[float, float]]]:
    """Rearrange one box for the next turn, moving as little as possible.

    Everything drifts. The call that is now reducing goes to the middle of its
    box, and everything else is drawn gently toward the middle of what is on
    screen by `drifted`, so the gap a call leaves when it answers closes over
    the turns that follow instead of standing open for the rest of the run.
    `heat` of zero turns the drift off entirely and recovers the older
    behaviour, in which everything held still and only what the active call
    landed on moved.

    Whatever the drift asks for, the arrangement returned is the one that
    minimises the total distance moved subject to nothing overlapping. That is
    a quadratic program with separation constraints, which `vpsc` solves
    exactly; the active call is given a weight large enough that it is the
    immovable one, so the displacement is spent entirely on its neighbours.

    Rearranging from scratch each turn is what this replaces. A fresh packing
    is tighter, but it re-seats every form in the program on every turn, and a
    picture that jumps to a new arrangement says nothing about which one thing
    changed. A drift says it: the forms carry their speed, ease toward the
    middle and stop when the heat has gone.

    ``bounds`` holds the arrangement inside the room the opening packing
    needed. Without it each call pushing its way to the middle nudges the last
    one further out, and over a run the forms sweep across a band 39% wider
    than any single turn ever occupies; everything is then drawn to fit that
    band rather than to fit the picture
    [measured 2026-09-01, ai-tmp/probe_growth.py].

    Holding them is not free and is not optional. The call being reduced only
    comes as far toward the middle as the room allows, because sending it there
    regardless shoved its neighbours straight through the walls: one program
    settled 182 units outside its room and was drawn at 0.287 where holding it
    gives 0.404 [measured 2026-09-02, ai-tmp/probe_walls.py].
    """
    floor = OVERLAP_FLOOR if floor is None else floor
    order = sorted(forms, key=lambda form: (-form.pull, -form.width * form.height, form.cell))
    # The middle of what is already there, not the middle of the box. Everything
    # is scaled and centred into the box afterwards, so the point that ends up
    # in the middle of the picture is the middle of the arrangement; aiming at
    # the box instead drags the whole arrangement across on the first turn.
    known = [
        (previous[form.cell], form) for form in order if form.cell in previous
    ]
    if known:
        centre = (
            (
                min(spot[0] - form.width / 2 for spot, form in known)
                + max(spot[0] + form.width / 2 for spot, form in known)
            )
            / 2,
            (
                min(spot[1] - form.height / 2 for spot, form in known)
                + max(spot[1] + form.height / 2 for spot, form in known)
            )
            / 2,
        )
    else:
        x0, y0, x1, y1 = rect
        centre = ((x0 + x1) / 2, (y0 + y1) / 2 + REGION_LABEL / 2)
    live = set(active)
    # One step of the physical system, before anything is decided about the
    # call that is reducing: everything on screen is drawn toward the middle of
    # what is on screen, carrying the speed it had. The separation constraints
    # below hold it off, so what it settles into is the tightest arrangement
    # these forms can reach without touching.
    drifting, going = drifted(previous, speeds or {}, order, centre, heat)
    previous = {**previous, **drifting}
    placed: dict[str, tuple[float, float]] = {}
    # Whether the call reducing is ALREADY the most central thing here. That is
    # the property being asked for, and it is the right test rather than a
    # distance: the exact centre of an arrangement is usually a place no form
    # can sit, because its neighbours are not symmetric about it, so a call
    # sent there every turn is pushed back out every turn and the whole
    # picture drifts by the width of one clearance for nothing.
    away = {
        form.cell: math.dist(previous[form.cell], centre)
        for form in order
        if form.cell in previous
    }
    settled = bool(live) and all(
        away.get(cell, math.inf) <= min(away.values(), default=0.0) + 1e-6
        for cell in live
        if cell in away
    ) and any(cell in away for cell in live)
    for form in order:
        if form.cell in live:
            # `settled` is a claim about the live cells that HAVE been placed
            # before. A fan brings several live cells at once and some of them
            # are new, and a new one has nowhere to stay: it goes to the middle
            # like any other arriving call.
            keep = settled and form.cell in previous
            placed[form.cell] = previous[form.cell] if keep else centre
        elif form.cell in previous:
            placed[form.cell] = previous[form.cell]
    # A form the program has just produced has never been placed. It goes to
    # the free spot nearest the middle, which is where a reader is looking.
    missing = [form for form in order if form.cell not in placed]
    if missing:
        placed.update(
            _insert(missing, placed, {form.cell: form for form in forms}, rect, floor)
        )
    # A form too small to be worth separating is left exactly where it is: it
    # is neither pushed nor pushes, so nothing spreads to hold room for a mark.
    separated = [form for form in order if not negligible(form, rect, floor)]

    def insists(cell: str, pull: float) -> bool:
        """Whether the call reducing still holds the place it was given.

        A call that has been on screen before backs off along the line from
        where it was to the middle, so its weight keeps holding it wherever on
        that line it has reached. A call that has just appeared has no such
        line: it was put at the exact middle, so the only way it can yield is
        to stop insisting and let the solver seat it at the nearest place to
        the middle that fits. Without that, a newly arrived call pinned at the
        middle pushed its neighbours through the walls and no amount of backing
        off could reach an arrangement that fitted.
        """
        return cell in live and (cell in previous or pull >= 1.0)

    def attempt(pull: float) -> tuple[dict[str, tuple[float, float]], list[tuple[float, float]]]:
        """Settle with the call reducing drawn `pull` of the way to its target."""
        spots = dict(placed)
        for cell in live:
            if cell in previous and cell in placed:
                was, want = previous[cell], placed[cell]
                spots[cell] = (
                    was[0] + pull * (want[0] - was[0]),
                    was[1] + pull * (want[1] - was[1]),
                )
        moving = [
            Rect(
                spots[form.cell][0],
                spots[form.cell][1],
                form.width,
                form.height,
                ACTIVE_WEIGHT if insists(form.cell, pull) else 1.0,
            )
            for form in separated
        ]
        return spots, remove_overlaps(moving, FORM_GAP, bounds)

    # The call reducing comes as far toward the middle as the room allows, and
    # no further. Sending it to the exact middle regardless is what burst the
    # arrangement out of the room its opening packing needed: its neighbours
    # were pushed through the walls, and because the drawing is scaled to
    # whatever sticks out, the whole program was drawn smaller for the rest of
    # the run. One program settled 182 units outside its walls and was drawn at
    # 0.287 where the room it was packed for gives 0.354
    # [measured 2026-09-02, ai-tmp/probe_walls.py]. Backing off is always
    # possible: the opening packed a SUPERSET of these forms inside these
    # walls, so staying put is a feasible answer and `pull` of zero is it.
    chosen = attempt(1.0)
    if bounds is not None and _worst_escape(separated, chosen[1], bounds) > 0.0:
        best = _fitting(separated, chosen[1], rect)
        for pull in FOCUS_BACKOFF:
            attempted = attempt(pull)
            if _worst_escape(separated, attempted[1], bounds) <= 0.0:
                # Inside its room, which bounds the extent and so the scale.
                # Taken as soon as one is found: backing off further only holds
                # the call reducing away from the middle for nothing.
                chosen = attempted
                break
            # Nothing fits yet, so keep whichever can be DRAWN largest. That is
            # not the same as whichever sticks out least: a room 705 wide and
            # 314 tall charges more than twice as much for a unit of height.
            score = _fitting(separated, attempted[1], rect)
            if score < best:
                chosen, best = attempted, score
    spots, moved = chosen
    # The dead band applies to what the SOLVER did, not to the drift: removing
    # overlaps optimally asks nearly everything to shift a little and that
    # reads as noise, while the drift is the picture compacting on purpose.
    settled = _worth_moving(separated, spots, moved, live, bounds)
    return {**spots, **settled}, going


#: How hard a form is drawn toward the middle of what is on screen, per turn,
#: at full heat. This is the "minimise the space" force: gravity toward the
#: arrangement's own centre, held off by the separation constraints, so the
#: forms settle into a huddle the way a pile of boxes does rather than keeping
#: whatever gap a call left behind when it answered.
DRIFT_PULL = 0.14

#: How much of a form's speed survives one turn. Below 1 the motion is a DRIFT
#: rather than a slide: a form accelerates toward the middle, carries its speed
#: into the next turn and slows as it arrives, which is what makes it read as a
#: physical system rather than a linear tween. This is d3-force's
#: `velocityDecay` under another name.
#: [source: https://github.com/d3/d3-force/blob/v3.0.0/src/simulation.js
#:  `velocityDecay`, applied to every node each tick]
DRIFT_DAMPING = 0.55

#: How much heat survives a turn in which nothing arrived or left. The drift is
#: an annealing schedule, not a permanent wobble: something changing reheats it
#: to 1 and it cools from there, so the picture settles and STOPS. Without the
#: cooling every form would keep creeping for the whole run, and a reader sees
#: any motion at all as something having happened.
#: [source: https://github.com/d3/d3-force/blob/v3.0.0/src/simulation.js
#:  `alphaDecay`, the same geometric cooling]
DRIFT_COOLING = 0.6


def drifted(
    previous: Mapping[str, tuple[float, float]],
    speeds: Mapping[str, tuple[float, float]],
    forms: Sequence[Form],
    centre: tuple[float, float],
    heat: float,
    pull: float = DRIFT_PULL,
    damping: float = DRIFT_DAMPING,
) -> tuple[dict[str, tuple[float, float]], dict[str, tuple[float, float]]]:
    """Where each form drifts to this turn, and how fast it is going.

    One step of a damped physical system: gravity toward the middle of what is
    on screen, integrated into a velocity that is then decayed. The separation
    constraints hold it off, so the equilibrium is the tightest arrangement the
    forms can reach without touching -- which is the compaction being asked
    for, expressed as a force rather than as a repacking.

    This is the descent half of gradient projection: take a step downhill, then
    project onto the feasible region. `remove_overlaps` is the projection.
    [source: Dwyer, Koren and Marriott, "IPSep-CoLa: An Incremental Procedure
     for Separation Constraint Layout of Graphs", IEEE TVCG 12(5) 2006]

    `heat` scales the force, so the same call cools the drift to a stop when
    nothing is changing and reheats it when something arrives or leaves.
    """
    moved: dict[str, tuple[float, float]] = {}
    going: dict[str, tuple[float, float]] = {}
    for form in forms:
        spot = previous.get(form.cell)
        if spot is None:
            continue
        was = speeds.get(form.cell, (0.0, 0.0))
        speed = (
            (was[0] + (centre[0] - spot[0]) * pull * heat) * damping,
            (was[1] + (centre[1] - spot[1]) * pull * heat) * damping,
        )
        going[form.cell] = speed
        moved[form.cell] = (spot[0] + speed[0], spot[1] + speed[1])
    return moved, going


#: How far toward its target the call being reduced is drawn when going all the
#: way would push the arrangement out of its room, tried in turn until one
#: fits. Zero is always feasible, so the search always ends.
FOCUS_BACKOFF = (0.75, 0.5, 0.25, 0.0)


def _fitting(
    order: Sequence[Form],
    spots: Sequence[tuple[float, float]],
    rect: tuple[float, float, float, float],
) -> float:
    """How badly an arrangement fits its room, on the axis that binds.

    The same quantity `optimal_pack` minimises and `_fits` divides by: the
    drawing is scaled by min(room_x / width, room_y / height), so the
    arrangement drawn LARGEST is the one with the smallest
    max(width / room_x, height / room_y).

    Scoring by how far something sticks out in raw units instead is what this
    replaces, and it is not the same question. A room 705 wide and 314 tall
    charges more than twice as much for a unit of height as for a unit of
    width, so an arrangement that stuck out 114 units was chosen over one that
    stuck out 172, and it was drawn a fifth smaller: 0.534 where the other gave
    0.662 [measured 2026-09-02, ai-tmp/probe_tall.py].
    """
    if not order:
        return 0.0
    left = min(spot[0] - form.width / 2 for form, spot in zip(order, spots, strict=True))
    right = max(spot[0] + form.width / 2 for form, spot in zip(order, spots, strict=True))
    top = min(spot[1] - form.height / 2 for form, spot in zip(order, spots, strict=True))
    bottom = max(spot[1] + form.height / 2 for form, spot in zip(order, spots, strict=True))
    room_x = max(1.0, (rect[2] - rect[0]) - 2 * REGION_PAD)
    room_y = max(1.0, (rect[3] - rect[1]) - 2 * REGION_PAD - REGION_LABEL)
    return max((right - left) / room_x, (bottom - top) / room_y)


def _worst_escape(
    order: Sequence[Form],
    spots: Sequence[tuple[float, float]],
    bounds: tuple[float, float, float, float],
) -> float:
    """How far the furthest form sticks out of that room, or zero if none do."""
    return max(
        (
            _sticks_out(spot, (form.width, form.height), bounds)
            for form, spot in zip(order, spots, strict=True)
        ),
        default=0.0,
    )


#: How far a form must be asked to move before it is worth moving at all, as a
#: fraction of its own shorter side. A form's own size is the right unit: a
#: nudge of eight units is nothing to a tree two hundred wide and is the whole
#: width of a leaf.
STILL_FRACTION = 0.35


def _sticks_out(
    spot: tuple[float, float],
    size: tuple[float, float],
    bounds: tuple[float, float, float, float],
) -> float:
    """How far a form at this spot reaches past the box, or zero if it does not."""
    return max(
        0.0,
        bounds[0] - (spot[0] - size[0] / 2),
        (spot[0] + size[0] / 2) - bounds[2],
        bounds[1] - (spot[1] - size[1] / 2),
        (spot[1] + size[1] / 2) - bounds[3],
    )


def _beyond(
    spot: tuple[float, float],
    size: tuple[float, float],
    bounds: tuple[float, float, float, float],
) -> bool:
    """Whether a form at this spot sticks out of the box it is held in."""
    return _sticks_out(spot, size, bounds) > 1e-6


def _worth_moving(
    order: Sequence[Form],
    before: Mapping[str, tuple[float, float]],
    after: Sequence[tuple[float, float]],
    active: Collection[str],
    bounds: tuple[float, float, float, float] | None = None,
) -> dict[str, tuple[float, float]]:
    """Keep the small moves that are not worth making.

    Removing overlaps optimally still asks nearly everything to shift a little,
    because a solution that spreads the correction thinly costs less in squared
    distance than one that spends it all on a single form. Thin is exactly
    wrong here: a reader sees any motion at all as something having happened,
    so twenty forms each drifting four units reads as the whole program
    rearranging itself when nothing rearranged.

    So a move under a form's own tolerance is dropped, smallest first, and
    only when dropping it leaves the form clear of everything else. This is
    the dead band a controller uses to stop chasing noise, sized in proportion
    to the thing being moved rather than in pixels.
    """
    settled = {form.cell: spot for form, spot in zip(order, after, strict=True)}
    sizes = {form.cell: (form.width, form.height) for form in order}
    drift = sorted(
        (
            (
                math.dist(before[form.cell], settled[form.cell]),
                form.cell,
            )
            for form in order
            if form.cell in before and form.cell not in active
        ),
    )
    for distance, cell in drift:
        if distance == 0:
            continue
        if bounds is not None and _beyond(before[cell], sizes[cell], bounds):
            # This one is being brought back inside the room the opening
            # packing needed, and that move is always worth making: the whole
            # drawing is scaled to whatever sticks out, so leaving it costs
            # every form on screen rather than this one.
            continue
        if distance >= STILL_FRACTION * min(sizes[cell]):
            # Far enough that it reads as this form having been moved, which
            # it was; anything beyond here is further still.
            break
        was = before[cell]
        width, height = sizes[cell]
        clear = all(
            abs(was[0] - spot[0]) >= (width + sizes[other][0]) / 2 + FORM_GAP - 1e-6
            or abs(was[1] - spot[1]) >= (height + sizes[other][1]) / 2 + FORM_GAP - 1e-6
            for other, spot in settled.items()
            if other != cell
        )
        if clear:
            settled[cell] = was
    return settled


@dataclass(frozen=True)
class Step:
    """One turn of the animation: what is on screen, and what is reducing."""

    forms: tuple[Form, ...]
    #: The cells of the call being reduced. These take the middle of their box
    #: and everything else gives way around them.
    active: frozenset[str] = frozenset()


def _extent(
    placed: Mapping[str, tuple[float, float]],
    sizes: Mapping[str, tuple[float, float]],
    cells: Collection[str],
) -> tuple[float, float, float, float] | None:
    live = [cell for cell in cells if cell in placed and cell in sizes]
    if not live:
        return None
    return (
        min(placed[cell][0] - sizes[cell][0] / 2 for cell in live),
        max(placed[cell][0] + sizes[cell][0] / 2 for cell in live),
        min(placed[cell][1] - sizes[cell][1] / 2 for cell in live),
        max(placed[cell][1] + sizes[cell][1] / 2 for cell in live),
    )


def _reach(
    laid: Sequence[Mapping[str, Mapping[str, tuple[float, float]]]],
    region: str,
    sizes: Mapping[str, tuple[float, float]],
    cells: Collection[str],
) -> tuple[float, float, float, float] | None:
    """Every place a form in this region is drawn, including on the way there.

    A form that moves does not stop where it is going: the settle law carries
    it `_overshoot()` of the way past and brings it back, so the room it needs
    is the room it covers AT THE PEAK of that travel.

    The peak is COMPUTED here rather than reserved for. Reserving meant padding
    all four sides by the furthest any one form travelled, which charges a form
    that never moves for the journey of one that did, and charges both ends of
    both axes for a journey that only goes one way.
    """
    over = _overshoot()
    wanted = [cell for cell in cells if cell in sizes]
    box: list[float] = []

    def include(cell: str, spot: tuple[float, float]) -> None:
        width, height = sizes[cell]
        edges = (
            spot[0] - width / 2,
            spot[0] + width / 2,
            spot[1] - height / 2,
            spot[1] + height / 2,
        )
        if not box:
            box.extend(edges)
            return
        box[0] = min(box[0], edges[0])
        box[1] = max(box[1], edges[1])
        box[2] = min(box[2], edges[2])
        box[3] = max(box[3], edges[3])

    for index, placed in enumerate(laid):
        spots = placed.get(region)
        if not spots:
            continue
        was = laid[index - 1].get(region, {}) if index else {}
        for cell in wanted:
            spot = spots.get(cell)
            if spot is None:
                continue
            include(cell, spot)
            start = was.get(cell)
            if start is not None and over > 0.0:
                include(
                    cell,
                    (
                        spot[0] + over * (spot[0] - start[0]),
                        spot[1] + over * (spot[1] - start[1]),
                    ),
                )
    return (box[0], box[1], box[2], box[3]) if box else None


def arrange(
    steps: Sequence[Step],
    regions: Sequence[Region],
    *,
    width: float,
    height: float,
    min_scale: float | None = None,
    max_growth: float | None = None,
    drift: float = 1.0,
    effort: float = PACK_EFFORT,
) -> list[Arrangement]:
    """Place every form of every turn, as ONE arrangement that evolves.

    The whole animation is solved together rather than turn by turn, because
    the parts that must not change between turns are exactly the parts a
    per-turn solution would recompute. So:

    *   How the stage is divided between the boxes is decided ONCE, from
        everything they will ever hold, and it then holds for the whole run.
        A box inside another box is given room out of that box's room, which
        is what makes a hyperpose's panes belong to the space its call is in
        rather than compete with it for the stage.
    *   A form is measured at the LARGEST it will ever be drawn, so room is
        reserved for a tree before it grows into it and its neighbours are
        never pushed aside by it growing.
    *   How much each box's contents are scaled is decided ONCE, from the
        union of every turn. Deciding it per turn is what made the whole
        drawing shrink and swell as calls came and went.

    What DOES change between turns is only the positions, and those change as
    little as they can: the call now reducing moves toward the middle of its
    box, as far as the room allows, and `settle` moves whatever it lands on out
    of the way and nothing else. The first turn has nothing to preserve, so it
    is packed for size instead.

    A box whose later turns burst the room that packing reserved is packed a
    second time, for every form it will ever hold rather than only the ones on
    screen when it runs, and whichever of the two draws larger is kept. Neither
    rule wins everywhere and the second packing is not cheap, so it is computed
    only for a box that burst.
    """
    if width <= 0 or height <= 0:
        raise ValueError(f"stage must be positive, got {width}x{height}")
    known = {region.key: region for root in regions for region in root.walk()}
    sizes: dict[str, tuple[float, float]] = {}
    members: dict[str, list[str]] = {key: [] for key in known}
    for step in steps:
        for form in step.forms:
            if form.region not in known:
                raise ValueError(
                    f"form {form.cell!r} names region {form.region!r}, which is not declared"
                )
            was = sizes.get(form.cell)
            if was is None:
                members[form.region].append(form.cell)
                sizes[form.cell] = (form.width, form.height)
            elif form.width * form.height > was[0] * was[1]:
                sizes[form.cell] = (form.width, form.height)
    holds = {
        key: bool(members[key]) or any(members[inner.key] for inner in known[key].walk())
        for key in known
    }
    live = [root for root in regions if holds[root.key]]
    if not live:
        return [
            Arrangement(centres={}, zooms={}, stage=(width, height), boxes=[])
            for _step in steps
        ]

    # Every box gets the room it needs at its MOST CROWDED moment, and that
    # room then holds for the whole run. Two boxes that are never on screen
    # together never take room from each other: a hyperpose fan and the call
    # it came out of are the same thing at two moments, so splitting the stage
    # between them left the fan a third of it with the rest empty in the only
    # frames the fan is drawn in. Two boxes that ARE on screen together are
    # allocated in that turn and both keep that allocation, so they cannot
    # overlap.
    rects: dict[str, tuple[float, float, float, float]] = {}
    for step in steps:
        shown = {form.region for form in step.forms}
        if not shown:
            continue
        turn = _allocate(
            live,
            (0.0, 0.0, width, height),
            members,
            sizes,
            {key: key in shown or any(inner.key in shown for inner in known[key].walk())
             for key in known},
            {form.cell for form in step.forms},
            effort,
        )
        for key, rect in turn.items():
            was = rects.get(key)
            if was is None or _area(rect) < _area(was):
                rects[key] = rect
    if not rects:
        rects = _allocate(
            live, (0.0, 0.0, width, height), members, sizes, holds, None, effort
        )

    # Every form the region will EVER hold, at the size it is reserved at, in a
    # fixed order.
    everything: dict[str, list[Form]] = {key: [] for key in known}
    claimed: dict[str, set[str]] = {key: set() for key in known}
    for step in steps:
        for form in step.forms:
            if form.cell in claimed[form.region]:
                continue
            claimed[form.region].add(form.cell)
            everything[form.region].append(
                Form(form.cell, form.region, *sizes[form.cell], form.pull)
            )

    def run(
        seat_every_form: bool,
    ) -> tuple[
        list[dict[str, dict[str, tuple[float, float]]]],
        dict[str, dict[str, tuple[float, float, float, float]]],
        set[str],
    ]:
        """Lay every turn out, seating either everything or only what is here.

        Answers where each form sits on each turn, the panes of any split box,
        and which boxes could not hold what the turns asked of them.
        """
        laid: list[dict[str, dict[str, tuple[float, float]]]] = []
        previous: dict[str, dict[str, tuple[float, float]]] = {}
        walls: dict[str, tuple[float, float, float, float]] = {}
        panes: dict[str, dict[str, tuple[float, float, float, float]]] = {}
        seats: dict[str, dict[str, tuple[float, float]]] = {}
        burst: set[str] = set()
        # How fast each form is going and how much heat is left in the box.
        # Both carry across turns, because a drift that started last turn is
        # still going this one.
        speeds: dict[str, dict[str, tuple[float, float]]] = {}
        heats: dict[str, float] = {}
        shown: dict[str, frozenset[str]] = {}
        for step in steps:
            here: dict[str, dict[str, tuple[float, float]]] = {}
            present: dict[str, list[Form]] = {key: [] for key in known}
            for form in step.forms:
                # At the size it is reserved at, not the size it is this turn,
                # so a tree that grows does not shove its neighbours.
                present[form.region].append(
                    Form(form.cell, form.region, *sizes[form.cell], form.pull)
                )
            for key, group in present.items():
                if not group or key not in rects:
                    continue
                region = known[key]
                if region.split:
                    here[key], panes[key] = _panes(group, rects[key])
                elif key not in seats:
                    opening = optimal_pack(
                        everything[key] if seat_every_form else group,
                        rects[key],
                        step.active,
                        effort,
                    )
                    seats[key] = opening
                    here[key] = {
                        form.cell: opening[form.cell]
                        for form in group
                        if form.cell in opening
                    }
                    shown[key] = frozenset(form.cell for form in group)
                    # The room the opening needed, which is the room every
                    # later turn is held inside.
                    span = _extent(opening, sizes, members[key])
                    if span is not None:
                        walls[key] = (
                            span[0] - FORM_GAP, span[2] - FORM_GAP,
                            span[1] + FORM_GAP, span[3] + FORM_GAP,
                        )
                else:
                    # Something arriving or leaving reheats the drift; a turn
                    # that changes nothing lets it cool. So the picture
                    # compacts after a call answers and then holds still.
                    holds = frozenset(form.cell for form in group)
                    heats[key] = (
                        1.0
                        if holds != shown.get(key)
                        else heats.get(key, 0.0) * DRIFT_COOLING
                    )
                    shown[key] = holds
                    here[key], speeds[key] = settle(
                        {**seats[key], **previous.get(key, {})},
                        group,
                        rects[key],
                        step.active,
                        walls.get(key),
                        None,
                        speeds.get(key),
                        heats[key] * drift,
                    )
                    wall = walls.get(key)
                    if wall is not None and any(
                        _beyond(here[key][form.cell], (form.width, form.height), wall)
                        for form in group
                        if form.cell in here[key]
                    ):
                        burst.add(key)
            previous = {**previous, **here}
            laid.append(here)
        return laid, panes, burst

    # The cheap seating first: pack the turn that is on screen and let the
    # forms that arrive later find room beside it. When that works there is
    # nothing to gain from reserving room for what nobody can see yet, and it
    # is measurably better to leave it alone -- on
    # `ch02/04-the-whole-program.metta` packing only the first turn draws at
    # 0.818 where packing everything draws at 0.716 even given eight times the
    # search [measured 2026-09-02, ai-tmp/probe_effort.py].
    #
    # When it does NOT work, the arrangement bursts the room the opening
    # reserved and the whole run is scaled to the overflow. Then reserving for
    # every form pays: on `ch09-types/12-types_dependent.metta` it draws at
    # 0.793 where packing only the first turn draws at 0.534. Neither rule wins
    # everywhere, so the one that draws LARGER is kept, per box, and the second
    # layout is only ever computed for a box that burst.
    # [source: Diehl and Goerg, "Graphs, They Are Changing", GD 2002 -- one
    #  layout for the union of a sequence, each state drawn from it]
    laid, panes, burst = run(seat_every_form=False)
    if burst:
        wider, wider_panes, _ = run(seat_every_form=True)
        # Judged with the same boxes the final fitting uses, so the scale
        # compared here is the scale that will be drawn.
        tight_zooms, _ = _fits(live, rects, panes, laid, sizes, members)
        wider_zooms, _ = _fits(live, rects, wider_panes, wider, sizes, members)
        chosen = {
            key
            for key in burst
            if wider_zooms.get(key, 0.0) > tight_zooms.get(key, 0.0)
        }
        if chosen:
            laid = [
                {**tight, **{key: seats for key, seats in wide.items() if key in chosen}}
                for tight, wide in zip(laid, wider, strict=True)
            ]
            panes = {**panes, **{k: v for k, v in wider_panes.items() if k in chosen}}

    # ONE drawing for the run. What changes between turns is the camera, not
    # this: a world that changes rearranges, a camera that changes frames.
    # `anim._fitted_cameras` is what zooms out when a turn brings a lot on
    # screen and back in when it clears.
    zooms, origins = _fits(live, rects, panes, laid, sizes, members)
    rects, origins = _compacted(
        live, rects, panes, origins, zooms, laid, sizes, members, width, height
    )
    # Nothing is drawn below `MIN_SCALE` if growing the stage can avoid it. The
    # arrangement is not solved again: it is the same drawing, magnified, so
    # every box, every form and every gap keeps its proportion and only the
    # stage it is drawn on gets bigger.
    growth = _magnified(zooms, min_scale, max_growth)
    if growth > 1.0:
        zooms = {key: zoom * growth for key, zoom in zooms.items()}
        origins = {
            key: (from_x, from_y, to_x * growth, to_y * growth, carry * growth)
            for key, (from_x, from_y, to_x, to_y, carry) in origins.items()
        }
        rects = {
            key: (rect[0] * growth, rect[1] * growth, rect[2] * growth, rect[3] * growth)
            for key, rect in rects.items()
        }
        panes = {
            key: {
                cell: (pane[0] * growth, pane[1] * growth,
                       pane[2] * growth, pane[3] * growth)
                for cell, pane in group.items()
            }
            for key, group in panes.items()
        }
    stage = (width * growth, height * growth)
    answers: list[Arrangement] = []
    for placed in laid:
        centres: dict[str, tuple[float, float]] = {}
        for key, spots in placed.items():
            if key not in origins:
                continue
            from_x, from_y, to_x, to_y, carry = origins[key]
            for cell, spot in spots.items():
                centres[cell] = (
                    to_x + (spot[0] - from_x) * carry,
                    to_y + (spot[1] - from_y) * carry,
                )
        answers.append(
            Arrangement(
                centres=centres,
                zooms=dict(zooms),
                stage=stage,
                boxes=_drawn(live, rects, panes, set(placed)),
            )
        )
    return answers


def _magnified(
    zooms: Mapping[str, float],
    min_scale: float | None = None,
    max_growth: float | None = None,
) -> float:
    """How much the whole drawing has to grow for its smallest box to be read.

    One number for the whole stage, not one per box: the boxes tile the stage,
    so growing one and not another would overlap them. Magnifying everything
    together keeps the arrangement exactly as it was solved and simply draws it
    larger, which is why it can be applied after the fact rather than by
    packing again.
    """
    floor = MIN_SCALE if min_scale is None else min_scale
    ceiling = MAX_STAGE_GROWTH if max_growth is None else max_growth
    smallest = min(zooms.values(), default=floor)
    if floor <= 0.0 or smallest <= 0.0 or smallest >= floor:
        return 1.0
    return max(1.0, min(ceiling, floor / smallest))


def _area(rect: tuple[float, float, float, float]) -> float:
    return max(0.0, rect[2] - rect[0]) * max(0.0, rect[3] - rect[1])


def _packed_size(items: Sequence[Form]) -> tuple[float, float]:
    """The bounding box a packing of these forms comes to.

    Packed into a square of twice their ink so the packer is choosing a shape
    rather than being squeezed into one, and then measured. This is what a box
    ASKS FOR, as against what it is given.
    """
    if not items:
        return (REGION_MIN, REGION_MIN)
    if len(items) == 1:
        return (items[0].width, items[0].height)
    ink = sum(form.width * form.height for form in items)
    side = math.sqrt(max(ink, 1.0) * 2)
    placed = pack(items, (0.0, 0.0, side, side))
    lefts = [placed[form.cell][0] - form.width / 2 for form in items]
    rights = [placed[form.cell][0] + form.width / 2 for form in items]
    tops = [placed[form.cell][1] - form.height / 2 for form in items]
    bottoms = [placed[form.cell][1] + form.height / 2 for form in items]
    return (max(1.0, max(rights) - min(lefts)), max(1.0, max(bottoms) - min(tops)))


def _needed(
    region: Region,
    members: Mapping[str, list[str]],
    sizes: Mapping[str, tuple[float, float]],
    holds: Mapping[str, bool],
    present: Collection[str] | None,
) -> tuple[float, float]:
    """The room this box asks for: its own forms and its inner boxes, packed.

    A box asks for what its contents come to, not for a share of the stage.
    Dividing the stage by weight is what gave a space holding one small form a
    column the height of the drawing: a squarified treemap FILLS the rectangle
    it is given, so all the slack goes to the boxes in proportion and a box
    whose content is 33x61 was handed 90x1470, standing 524 units clear of its
    neighbour with nothing between them
    [measured 2026-09-03, ch16/01-event_catalog.metta, ai-tmp/probe_room.py].
    Packing the boxes at what they ask for and scaling the whole arrangement
    up afterwards inflates every box by the SAME factor, so a small box stays
    small and stands next to the box beside it.
    """
    items = [
        Form(cell, region.key, *sizes[cell], 0.0)
        for cell in members.get(region.key, ())
        if present is None or cell in present
    ]
    for child in region.children:
        if not holds[child.key]:
            continue
        width, height = _needed(child, members, sizes, holds, present)
        items.append(Form(f"box:{child.key}", region.key, width, height, 0.0))
    width, height = _packed_size(items)
    return (
        max(REGION_MIN, width + 2 * REGION_PAD),
        max(REGION_MIN, height + 2 * REGION_PAD + REGION_LABEL),
    )


def _packed_cells(
    items: Sequence[tuple[str, float, float]],
    rect: tuple[float, float, float, float],
    effort: float = PACK_EFFORT,
) -> dict[str, tuple[float, float, float, float]]:
    """Place these boxes at the size they ask for, then fit the lot to `rect`.

    One uniform scale for all of them, which is the whole point: it is what
    keeps a small box small next to a large one. The packing is the same
    contact-point placement the forms inside a box get, so a box and its
    contents are arranged by one rule.
    """
    if not items:
        return {}
    forms = [Form(key, "", width, height, 0.0) for key, width, height in items]
    span_x, span_y = max(1.0, rect[2] - rect[0]), max(1.0, rect[3] - rect[1])
    if len(forms) == 1:
        placed = {forms[0].cell: (0.0, 0.0)}
    else:
        # The solver's objective is exactly what is wanted here: the
        # arrangement that can be drawn LARGEST in this room, which is the one
        # whose bounding box matches the room's shape. A greedy packing packs
        # tightly without caring what shape it comes to, and a bounding box a
        # fifth off the room's aspect is a fifth of the drawing given away.
        placed = optimal_pack(forms, (0.0, 0.0, span_x, span_y), (), effort)
    lefts = [placed[form.cell][0] - form.width / 2 for form in forms]
    tops = [placed[form.cell][1] - form.height / 2 for form in forms]
    rights = [placed[form.cell][0] + form.width / 2 for form in forms]
    bottoms = [placed[form.cell][1] + form.height / 2 for form in forms]
    used_x = max(1.0, max(rights) - min(lefts))
    used_y = max(1.0, max(bottoms) - min(tops))
    # Stretched to FILL the room, on each axis, by the same factor for every
    # box. Fitting uniformly instead leaves whichever axis is not binding
    # unused, and unused room is drawing given away: the boxes came out at
    # 1.48 where the room allowed 2.5 across, so the whole picture was drawn
    # 40% narrower than it could be. A shared stretch keeps the boxes in
    # proportion to each other, which is the whole reason for packing them at
    # what they ask for; it is only their common shape that the room decides.
    scale_x = span_x / used_x
    scale_y = span_y / used_y
    offset_x = rect[0] - min(lefts) * scale_x
    offset_y = rect[1] - min(tops) * scale_y
    return {
        form.cell: (
            offset_x + (placed[form.cell][0] - form.width / 2) * scale_x,
            offset_y + (placed[form.cell][1] - form.height / 2) * scale_y,
            offset_x + (placed[form.cell][0] + form.width / 2) * scale_x,
            offset_y + (placed[form.cell][1] + form.height / 2) * scale_y,
        )
        for form in forms
    }


def _allocate(
    regions: Sequence[Region],
    rect: tuple[float, float, float, float],
    members: Mapping[str, list[str]],
    sizes: Mapping[str, tuple[float, float]],
    holds: Mapping[str, bool],
    present: Collection[str] | None = None,
    effort: float = PACK_EFFORT,
) -> dict[str, tuple[float, float, float, float]]:
    """Give every box in the tree its rectangle, outermost first.

    One rule at every level: pack what is here at the size each asks for, then
    stretch the packing to fill the room. A box with things inside it keeps a
    share for its own forms and hands the rest on, so the same packing that
    places two spaces on the stage places a space's own forms beside the
    hyperpose running in it.

    A squarified treemap did this before, and a treemap FILLS the rectangle it
    is given: with two boxes of very different size it hands the small one a
    sliver the height of the drawing, which is where
    `ch16/01-event_catalog.metta` got a `&native-events` box of 90x1470 for
    content 33x61, standing 524 units clear of its neighbour. Packing at the
    asked-for size and stretching by one shared factor keeps the boxes in
    proportion: over PeTTa's corpus the boxes went from 40% of the area they
    span to 60%, and the drawing came out 2.5% larger rather than smaller
    [measured 2026-09-03, ai-tmp/sweep_layout.py].
    """
    here = [region for region in regions if holds[region.key]]
    if not here:
        return {}
    cells = _packed_cells(
        [
            (region.key, *_needed(region, members, sizes, holds, present))
            for region in here
        ],
        rect,
        effort,
    )
    given = dict(cells)
    for region in here:
        children = [child for child in region.children if holds[child.key]]
        if not children:
            continue
        # The box keeps a share for its own forms and gives the rest away. Its
        # own share is measured from its own forms alone, or it would ask twice
        # for the room its children are about to be given.
        own = [
            Form(cell, region.key, *sizes[cell], 0.0)
            for cell in members.get(region.key, ())
            if present is None or cell in present
        ]
        inner = [
            (child.key, *_needed(child, members, sizes, holds, present))
            for child in children
        ]
        if not own:
            # Nothing of its own on screen this turn, so the whole box goes to
            # what is running inside it.
            share = _packed_cells(inner, cells[region.key], effort)
        else:
            width, height = _packed_size(own)
            share = _packed_cells(
                [(region.key, width, height), *inner], cells[region.key], effort
            )
            given[region.key] = share[region.key]
        for child in children:
            given[child.key] = share[child.key]
            given.update(
                _allocate(
                    child.children,
                    share[child.key],
                    members,
                    sizes,
                    holds,
                    present,
                    effort,
                )
            )
    return given


#: How much of a small box its border and its name may take. A full-size pad
#: and label strip are right for a box that fills the stage and absurd for a
#: pane: six panes of a six-way hyperpose are about 62 units tall, and 58 of
#: those went to padding and a label, leaving 4 units for a branch and drawing
#: it at 0.014 scale [measured 2026-09-01].
INSET_SHARE = 0.12
LABEL_SHARE = 0.16


def _insets(rect: tuple[float, float, float, float]) -> tuple[float, float]:
    """How far in from a box's edges its contents start, and from its top.

    The vertical figure includes the room its own name needs, which is why it
    is one number rather than two: a box too short for a label does not get
    one drawn inside its contents.
    """
    across = min(REGION_PAD, (rect[2] - rect[0]) * INSET_SHARE)
    down = min(REGION_PAD, (rect[3] - rect[1]) * INSET_SHARE)
    label = min(REGION_LABEL, (rect[3] - rect[1]) * LABEL_SHARE)
    return across, 2 * down + label


def _compacted(
    live: Sequence[Region],
    rects: Mapping[str, tuple[float, float, float, float]],
    panes: Mapping[str, Mapping[str, tuple[float, float, float, float]]],
    origins: Mapping[str, tuple[float, float, float, float, float]],
    zooms: Mapping[str, float],
    laid: Sequence[Mapping[str, Mapping[str, tuple[float, float]]]],
    sizes: Mapping[str, tuple[float, float]],
    members: Mapping[str, list[str]],
    width: float,
    height: float,
) -> tuple[
    dict[str, tuple[float, float, float, float]],
    dict[str, tuple[float, float, float, float, float]],
]:
    """Stand the boxes next to WHAT THEY DRAW, not next to what they were given.

    A box is drawn round its contents, so a box that uses four fifths of its
    room leaves a fifth of empty room between itself and its neighbour, and the
    gaps add up: `ch16/01-event_catalog.metta` drew `&metta` ending at 2357 and
    `&native-events` beginning at 2983, with 626 units of nothing between two
    boxes that are 1812 and 42 wide [measured 2026-09-03,
    ai-tmp/probe_regions_gap.py]. The scale each box is drawn at is already
    decided and is not touched here; only where the boxes stand is, so nothing
    moves relative to anything else INSIDE a box and the camera has less empty
    stage to frame.

    A SPLIT box is left alone: its panes are already absolute stage rectangles
    and its branches are already centred in them, so moving the box without
    moving the panes would separate the two.
    """
    boxes = [region for region in live if region.key in rects]
    if len(boxes) < 2 or any(
        inner.split for root in live for inner in root.walk()
    ):
        return dict(rects), dict(origins)
    family = {root.key: [inner.key for inner in root.walk()] for root in boxes}

    def used(key: str) -> tuple[float, float, float, float] | None:
        """What one box draws, in stage coordinates."""
        if key in panes or key not in origins or key not in rects:
            return None
        covered = _reach(laid, key, sizes, members.get(key, []))
        if covered is None:
            return rects[key]
        left, right, top, bottom = covered
        _from_x, _from_y, to_x, to_y, carry = origins[key]
        span_x = (right - left) * carry + 2 * REGION_PAD
        span_y = (bottom - top) * carry + 2 * REGION_PAD + REGION_LABEL
        return (
            to_x - span_x / 2,
            to_y - span_y / 2,
            to_x + span_x / 2,
            to_y + span_y / 2,
        )

    drawn: dict[str, tuple[float, float, float, float]] = {}
    whole: dict[str, tuple[float, float, float, float]] = {}
    for root in boxes:
        parts = [used(key) for key in family[root.key]]
        if any(part is None for part in parts):
            return dict(rects), dict(origins)
        inside = [part for part in parts if part is not None]
        for key, part in zip(family[root.key], inside, strict=True):
            drawn[key] = part
        # A root moves with everything inside it, so what is packed is the
        # whole family's extent. Moving the space and leaving the rule box it
        # holds behind is what put a box outside the stage.
        whole[root.key] = (
            min(part[0] for part in inside),
            min(part[1] for part in inside),
            max(part[2] for part in inside),
            max(part[3] for part in inside),
        )
    placed = pack(
        [
            Form(key, "", rect[2] - rect[0], rect[3] - rect[1], 0.0)
            for key, rect in whole.items()
        ],
        (0.0, 0.0, width, height),
    )
    shifts = {
        key: (
            placed[key][0] - (rect[0] + rect[2]) / 2,
            placed[key][1] - (rect[1] + rect[3]) / 2,
        )
        for key, rect in whole.items()
    }
    spread = [
        (whole[key][0] + shift[0], whole[key][1] + shift[1],
         whole[key][2] + shift[0], whole[key][3] + shift[1])
        for key, shift in shifts.items()
    ]
    span = (
        min(rect[0] for rect in spread),
        min(rect[1] for rect in spread),
        max(rect[2] for rect in spread),
        max(rect[3] for rect in spread),
    )
    if span[2] - span[0] > width or span[3] - span[1] > height:
        # The compaction has to FIT. It only ever moves boxes closer together,
        # so this is a packing that did not improve on the allocation.
        return dict(rects), dict(origins)
    home_x = -span[0] + (width - (span[2] - span[0])) / 2
    home_y = -span[1] + (height - (span[3] - span[1])) / 2
    moved_rects = dict(rects)
    moved_origins = dict(origins)
    for root in boxes:
        shift_x, shift_y = shifts[root.key]
        shift_x, shift_y = shift_x + home_x, shift_y + home_y
        for key in family[root.key]:
            rect = drawn[key]
            # The room BECOMES what the box draws. It was an allocation, and an
            # allocation the box does not use is exactly the empty stage this
            # is closing; keeping the old room would leave the boxes packed by
            # their contents and overlapping by their margins.
            moved_rects[key] = (
                rect[0] + shift_x,
                rect[1] + shift_y,
                rect[2] + shift_x,
                rect[3] + shift_y,
            )
            from_x, from_y, to_x, to_y, carry = origins[key]
            moved_origins[key] = (
                from_x, from_y, to_x + shift_x, to_y + shift_y, carry
            )
    return moved_rects, moved_origins


def _fits(
    regions: Sequence[Region],
    rects: Mapping[str, tuple[float, float, float, float]],
    panes: Mapping[str, Mapping[str, tuple[float, float, float, float]]],
    laid: Sequence[Mapping[str, Mapping[str, tuple[float, float]]]],
    sizes: Mapping[str, tuple[float, float]],
    members: Mapping[str, list[str]],
) -> tuple[dict[str, float], dict[str, tuple[float, float, float, float, float]]]:
    """One scale per box, and one map from where its forms settled to where
    they are drawn.

    The two are separate numbers because a SPLIT box needs them to differ: its
    panes already tile its rectangle and its branches are already centred in
    them, so the positions are final and only the branches are scaled.
    """
    zooms: dict[str, float] = {}
    origins: dict[str, tuple[float, float, float, float, float]] = {}
    for region in [inner for root in regions for inner in root.walk()]:
        key = region.key
        if key not in rects:
            continue
        if region.split and key in panes:
            room = []
            for cell, pane in panes[key].items():
                if cell not in sizes:
                    continue
                across, down = _insets(pane)
                room.append(
                    max(1.0, pane[2] - pane[0] - 2 * across)
                    / max(1e-6, sizes[cell][0])
                )
                room.append(
                    max(1.0, pane[3] - pane[1] - down)
                    / max(1e-6, sizes[cell][1])
                )
            zooms[key] = min([MAX_ZOOM, *room]) if room else 1.0
            # The identity: a pane centre is already a stage coordinate.
            origins[key] = (0.0, 0.0, 0.0, 0.0, 1.0)
            continue
        covered = _reach(laid, key, sizes, members[key])
        if covered is None:
            continue
        left, right, top, bottom = covered
        x0, y0, x1, y1 = rects[key]
        room_x = max(1.0, (x1 - x0) - 2 * REGION_PAD)
        room_y = max(1.0, (y1 - y0) - 2 * REGION_PAD - REGION_LABEL)
        # `_reach` already covers the peak of every form's travel, so nothing
        # is clipped at the far end of a move and nothing is reserved for a
        # move that never happens.
        zoom = min(
            MAX_ZOOM,
            room_x / max(1e-6, right - left),
            room_y / max(1e-6, bottom - top),
        )
        zooms[key] = zoom
        origins[key] = (
            (left + right) / 2,
            (top + bottom) / 2,
            (x0 + x1) / 2,
            (y0 + y1) / 2 + REGION_LABEL / 2,
            zoom,
        )
    return zooms, origins


def _drawn(
    regions: Sequence[Region],
    rects: Mapping[str, tuple[float, float, float, float]],
    panes: Mapping[str, Mapping[str, tuple[float, float, float, float]]],
    present: Collection[str],
) -> list[dict[str, object]]:
    """The boxes worth drawing for one turn.

    A box with nothing in it this turn is not drawn: a program whose every form
    is inside a hyperpose should not also show an empty box for the space the
    call came from.
    """
    made: list[dict[str, object]] = []
    for region in [inner for root in regions for inner in root.walk()]:
        if region.key not in present or region.key not in rects:
            continue
        if region.split and region.key in panes:
            if len(panes[region.key]) < 2:
                # It has not fanned yet, or it has finished: one call is one
                # call, and a box round it labelled `hyperpose 1` says the
                # program did something it has not done.
                continue
            # One frame per branch, because the split IS what the drawing is
            # saying: these are running at the same time.
            for index, (cell, pane) in enumerate(sorted(panes[region.key].items())):
                made.append(
                    _box(
                        f"{region.key}/{cell}",
                        pane,
                        f"{region.label} {index + 1}",
                        region.style,
                    )
                )
            continue
        made.append(_box(region.key, rects[region.key], region.label, region.style))
    return made


def _box(
    key: str,
    rect: tuple[float, float, float, float],
    label: str,
    style: str,
) -> dict[str, object]:
    """One region rectangle, inset by half the padding it reserves."""
    x0, y0, x1, y1 = rect
    return {
        "key": key,
        "x": x0 + REGION_PAD / 2,
        "y": y0 + REGION_PAD / 2,
        "width": max(REGION_MIN, x1 - x0 - REGION_PAD),
        "height": max(REGION_MIN, y1 - y0 - REGION_PAD),
        "label": label,
        "style": style,
    }


