"""Purpose: verify the Blocks lane draws atomspace regions, collapse rules,
and the shared answer belt without changing block primitives.
Assumes: synthetic ReductionFrame records obey the public frontier, slots,
spaces, and collected ordering contracts.
Guarantees: tests inspect region records and rendered SVG structure rather
than raster pixels.
Fails when: either renderer changes the shared region or tray record contract.
Decides: small synthetic frames isolate stage composition from engine tracing.
[source: pettagrapher/field.py:_box and pettagrapher/frames.py:regions_svg,tray_svg,interpolate_regions,interpolate_tray; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_blocks_stage.py -q; commit=ddf32421b12b353b375265742044d656a455031f]
"""

from __future__ import annotations

import xml.etree.ElementTree as ET

import pytest
from metta import parse

from pettagrapher.anim import _tray_view, program_regions
from pettagrapher.blocks import (
    SITE_SETTINGS,
    place_program,
    stage_program,
)
from pettagrapher.field import REGION_LABEL, REGION_PAD
from pettagrapher.layout import CHAR_W, MAX_TEXT, PAD_X
from pettagrapher.frames import tray_svg
from pettagrapher.motion import DEFAULT_PROGRESS_CURVE, DEFAULT_SETTLE_CURVE
from pettagrapher.activation import DEFAULT_ACTIVATION_GLOW
from pettagrapher.raster import Pacing, _block_animation
from pettagrapher.reduction import Collected, ReductionFrame
from pettagrapher.substitution import DEFAULT_SUBSTITUTION_MOTION


def _render(frames: list[ReductionFrame]) -> list[str]:
    rendered, _durations, _width, _height = _block_animation(
        frames, _pacing(per_step=1)
    )
    return rendered


def _pacing(*, per_step: int) -> Pacing:
    """The rendering policy these tests draw with, at one sampling rate."""
    return Pacing(
        width=320,
        per_step=per_step,
        hold_ms=120,
        morph_ms=550,
        motion=DEFAULT_SUBSTITUTION_MOTION,
        activation=DEFAULT_ACTIVATION_GLOW,
        progress_curve=DEFAULT_PROGRESS_CURVE,
        settle_curve=DEFAULT_SETTLE_CURVE,
    )


def _staged(frames: list[ReductionFrame], **options):
    """The staging both lanes are given for these frames."""
    tree, places, named = program_regions(frames)
    return stage_program(
        [
            tuple(zip(cells, frame.frontier, strict=True))
            for cells, frame in zip(named, frames, strict=True)
        ],
        places,
        tree,
        **options,
    )


def test_two_spaces_produce_two_labelled_block_regions():
    frame = ReductionFrame(
        (parse("left"), parse("(right value)")),
        "query",
        "two spaces",
        slots=("h0", "h1"),
        spaces=(("h0", "&left"), ("h1", "&right")),
    )

    staged = _staged([frame])

    assert [
        (record["label"], record["style"]) for record in staged.frames[0].regions
    ] == [("&left", "space"), ("&right", "space")]
    # Each form is INSIDE the box of the space it belongs to. The union of a
    # space's forms is not enough on its own: while the column was stacked in
    # frontier order, two interleaved spaces produced two overlapping unions
    # and a form sat in a box it was not in.
    boxes = dict(zip(staged.frames[0].cells, staged.frames[0].boxes, strict=True))
    for slot, name in (("h0", "&left"), ("h1", "&right")):
        record = next(r for r in staged.frames[0].regions if r["label"] == name)
        box = boxes[slot]
        assert float(record["x"]) <= box.x
        assert float(record["y"]) <= box.y
        assert box.x + box.w <= float(record["x"]) + float(record["width"])
        assert box.y + box.h <= float(record["y"]) + float(record["height"])

    svg = _render([frame])[0]
    assert svg.count('stroke-dasharray="6 5"') == 2
    assert ">&amp;left</text>" in svg
    assert ">&amp;right</text>" in svg
    assert svg.index('stroke-dasharray="6 5"') < svg.index('class="blk-block"')


def test_blocks_answer_belt_appears_and_keeps_answer_order():
    standing = parse("pending-wide-enough-for-two-answers")
    first = ReductionFrame(
        (standing,),
        "query",
        "pending",
        slots=("h0",),
    )
    answers = (
        Collected("h0#0", parse("alpha")),
        Collected("h0#1", parse("(beta 2)")),
    )
    second = ReductionFrame(
        (standing,),
        "answer",
        "answered",
        slots=("h0",),
        collected=answers,
    )

    before, after = _render([first, second])

    assert '#f85149' not in before
    assert '#f85149' in after
    assert after.index(">alpha</text>") < after.index(">(beta 2)</text>")
    assert after.index('class="blk-glyph"') < after.index(">alpha</text>")


def test_a_long_atom_is_a_bounded_block_rather_than_a_bar():
    """Blocks are measured from their text too, with the same limit.

    A 290-character atom is a block 2900 units wide, which is a bar rather than
    something to read and shrinks every other block to fit beside it.
    """
    message = '"' + "the atom is unbound, so no occurrence is named; " * 6 + '"'

    wide = place_program([parse(message)])[0]
    ordinary = place_program([parse("parent")])[0]

    assert wide.w == MAX_TEXT * SITE_SETTINGS.unit_width
    assert ordinary.w == len("parent") * SITE_SETTINGS.unit_width


def test_one_long_answer_is_shortened_rather_than_drawn_off_the_belt():
    """The belt drops items until they fit, but it cannot drop the last one.

    An answer that is a long string therefore has to be shortened, or it is
    drawn straight off the end of the belt and off the stage with it. It is cut
    the same way a node's label is, because the two are measured by the same
    formula and have to agree.
    """
    message = '"' + "the atom is unbound, so no occurrence is named; " * 4 + '"'

    tray = _tray_view((Collected("h0#0", parse(message)),))

    item = tray["items"][0]
    assert item["width"] <= MAX_TEXT * CHAR_W + PAD_X
    assert item["x"] - item["width"] / 2 >= tray["x"]
    assert item["x"] + item["width"] / 2 <= tray["x"] + tray["width"]
    assert item["text"].startswith('"the atom is unbound')
    assert item["text"].endswith('named; "')


def test_default_graph_tray_geometry_is_unchanged():
    collected = (
        Collected("h0#0", parse("alpha")),
        Collected("h1#0", parse("(beta 2)")),
    )

    default = _tray_view(collected)
    assert default == {
        "x": 12.0,
        "y": 384.0,
        "width": 776.0,
        "height": 44.0,
        "lanes": 1,
        "laneHeight": 30.0,
        "itemHeight": 22.0,
        "items": [
            {
                "key": "h0#0",
                "text": "alpha",
                "x": 42.5,
                "y": 406.0,
                "width": 47.0,
                "lane": 0,
            },
            {
                "key": "h1#0",
                "text": "(beta 2)",
                "x": 107.0,
                "y": 406.0,
                "width": 68.0,
                "lane": 0,
            },
        ],
        "fontSize": 12.0,
        "hidden": 0,
        "hiddenLanes": 0,
        "note": "",
        "total": 2,
    }
    explicit_old_box = _tray_view(collected, x=12, bottom=428, width=776)
    assert tray_svg(default, "#1b1d23") == tray_svg(explicit_old_box, "#1b1d23")


def test_block_tray_can_be_placed_in_an_arbitrary_box():
    tray = _tray_view(
        (Collected("h0#0", parse("answer")),),
        x=-30,
        bottom=190,
        width=260,
    )

    assert tray is not None
    assert (tray["x"], tray["y"], tray["width"], tray["height"]) == (
        -30,
        146,
        260,
        44,
    )
    assert tray["items"][0]["x"] == 4
    assert tray["items"][0]["y"] == 168


def test_blocks_viewbox_reserves_the_belt_settle_overshoot():
    frontier = tuple(parse(f"standing-{index}") for index in range(24))
    slots = tuple(f"h{index}" for index in range(len(frontier)))
    before = ReductionFrame(frontier, "query", "tall program", slots=slots)
    after = ReductionFrame(
        frontier,
        "answer",
        "answer travels from the first block",
        slots=slots,
        collected=(Collected("h0#0", parse("answer")),),
    )

    rendered, _durations, _width, _height = _block_animation(
        [before, after], _pacing(per_step=len(DEFAULT_SETTLE_CURVE.samples) - 1)
    )

    checked = 0
    for svg in rendered:
        root = ET.fromstring(svg)
        vx, vy, vw, vh = (
            float(value) for value in root.attrib["viewBox"].split()
        )
        for element in root:
            if element.tag.rsplit("}", 1)[-1] != "g":
                continue
            children = list(element)
            if not children or children[0].attrib.get("fill") != "#f85149":
                continue
            item = children[0]
            x = float(item.attrib["x"])
            y = float(item.attrib["y"])
            width = float(item.attrib["width"])
            height = float(item.attrib["height"])
            assert vx <= x and x + width <= vx + vw
            assert vy <= y and y + height <= vy + vh
            checked += 1
    assert checked > 1


def test_a_form_nothing_touched_neither_moves_nor_resizes():
    """The whole point of laying the run out once.

    `ch01/01-hello.metta` stores `(the-answer 42)` between its two calls, so
    the datum joins the frontier partway through the run. Stacked in frontier
    order it took row 0 and pushed `(+ 2 (* 2 20))` down a row, and the block
    that was pushed then cross-faded into itself although nothing had reduced
    it. Its row is reserved from the first turn instead, the way a side-by-side
    diff pads the side that has nothing so the lines that did not change stay
    level.
    """
    call = parse("(+ 2 (* 2 20))")
    datum = parse("(the-answer 42)")
    before = ReductionFrame(
        (call,), "query", "just the call", slots=("h2",), spaces=(("h2", "&self"),)
    )
    after = ReductionFrame(
        (datum, call),
        "query",
        "the datum has been read",
        slots=("s1:(the-answer 42)", "h2"),
        spaces=(("h2", "&self"), ("s1:(the-answer 42)", "&self")),
    )

    staged = _staged([before, after])

    first = dict(zip(staged.frames[0].cells, staged.frames[0].boxes, strict=True))
    second = dict(zip(staged.frames[1].cells, staged.frames[1].boxes, strict=True))
    assert (first["h2"].x, first["h2"].y) == (second["h2"].x, second["h2"].y)
    assert (first["h2"].w, first["h2"].h) == (second["h2"].w, second["h2"].h)
    # The box round them is drawn round what it HOLDS, so it grows to admit the
    # datum and does so without moving what was already in it: the second
    # turn's box contains the first's, and every form is inside its own turn's.
    rooms = []
    for frame in staged.frames:
        box = next(
            record for record in frame.regions if record["key"] == "space:&self"
        )
        room = (
            float(box["x"]),
            float(box["y"]),
            float(box["x"]) + float(box["width"]),
            float(box["y"]) + float(box["height"]),
        )
        rooms.append(room)
        for held in frame.boxes:
            assert room[0] <= held.x and held.x + held.w <= room[2]
            assert room[1] <= held.y and held.y + held.h <= room[3]
    # And it grew UPWARD, which is where the datum arrived. It is not a
    # superset of the first turn's box, because a box is never drawn smaller
    # than `REGION_MIN` and the first turn's contents are under that.
    assert rooms[1][1] < rooms[0][1]


def test_a_hyperpose_opens_a_split_box_where_its_call_was():
    """Branches run at the same time, so they are drawn side by side.

    And they open where the call was: a call and the branches it becomes are
    the same thing at two moments, so they share one slot. Giving each its own
    reserved the same content twice and the fan opened somewhere the call had
    never been.
    """
    call = parse("(hyperpose ((f 1) (f 2) (f 3)))")
    branches = (parse("(f 1)"), parse("(f 2)"), parse("(f 3)"))
    standing = ReductionFrame(
        (call,), "query", "the call", slots=("h1",), spaces=(("h1", "&self"),)
    )
    fanned = ReductionFrame(
        branches,
        "parallel",
        "start 3 parallel branches",
        focus=(0, 3),
        slots=("h1~b0", "h1~b1", "h1~b2"),
        spaces=(("h1", "&self"),),
    )

    staged = _staged([standing, fanned])

    fan = next(r for r in staged.frames[1].regions if r["style"] == "parallel")
    assert fan["key"] == "parallel:h1"
    assert fan["label"] == "hyperpose"
    # Only while the call has fanned, so the browser fades it in and out.
    assert all(r["style"] != "parallel" for r in staged.frames[0].regions)

    placed = dict(zip(staged.frames[1].cells, staged.frames[1].boxes, strict=True))
    tops = {placed[cell].y for cell in ("h1~b0", "h1~b1", "h1~b2")}
    lefts = [placed[cell].x for cell in ("h1~b0", "h1~b1", "h1~b2")]
    assert len(tops) == 1, "branches share a row, they do not take turns"
    assert lefts == sorted(lefts) and len(set(lefts)) == 3

    # The fan opens over the call's own slot rather than beside it.
    was = dict(zip(staged.frames[0].cells, staged.frames[0].boxes, strict=True))["h1"]
    assert abs(float(fan["x"]) - was.x) <= REGION_PAD
    assert abs(float(fan["y"]) - was.y) <= REGION_PAD + REGION_LABEL


def test_a_form_with_no_box_to_go_in_is_refused_by_name():
    """A bare KeyError names the cell without saying what is wrong with it."""
    frame = ReductionFrame((parse("x"),), "query", "one form", slots=("h0",))
    tree, places, named = program_regions([frame])
    forgotten = [{}]

    with pytest.raises(ValueError, match="no region to draw them in"):
        stage_program([tuple(zip(named[0], frame.frontier))], forgotten, tree)


def test_a_key_survives_a_comma_inside_a_slot_name():
    """A slot names a stored atom by its own text, and text holds commas.

    Substituting a semicolon, which is what this did, is not injective:
    `(f a, b)` and `(f a; b)` became one key and therefore one block.
    """
    from pettagrapher.blocks import _path_key, _structural_path

    key = _path_key(("s1:(f a, b)", 0))
    assert _structural_path(f"t:{key}") == ("s1:(f a, b)", "0")
    assert _path_key(("s1:(f a; b)", 0)) != key


def test_a_region_border_never_passes_inside_its_own_contents():
    """The layout is solved in design units and scaled at the end.

    A region's border has to be scaled with it. Insetting the border by a fixed
    padding while the contents were inset by a scaled one put the border inside
    its own contents below scale 0.5, and 1172 forms over 5 corpus programs
    were drawn outside the box that held them.
    """
    # Wide enough that the whole run has to be drawn well under half size.
    forms = [parse(f"(form-{index} {'x' * 40})") for index in range(90)]
    frame = ReductionFrame(
        tuple(forms),
        "query",
        "a wide program",
        slots=tuple(f"h{index}" for index in range(len(forms))),
        spaces=tuple((f"h{index}", "&self") for index in range(len(forms))),
    )

    # With the floor switched off the drawing is fitted to the stage, which is
    # where the two paddings disagreed.
    staged = _staged([frame], min_scale=0.0)

    assert staged.scale < 0.5, "this program has to be drawn small to be a test"
    placed = staged.frames[0]
    space = next(r for r in placed.regions if r["style"] == "space")
    for box in placed.boxes:
        assert float(space["x"]) <= box.x
        assert float(space["y"]) <= box.y
        assert box.x + box.w <= float(space["x"]) + float(space["width"])
        assert box.y + box.h <= float(space["y"]) + float(space["height"])


def test_every_frame_of_a_payload_carries_exactly_one_placement():
    """The browser pairs a placement with a frame by POSITION.

    The editor puts its own frame at the front of `events`, `frames` and
    `frontiers` before playing, and prepends `null` here to match; if this
    array were ever a different length, every placement would slide onto the
    frame before it and the fan box would open one turn early.
    """
    from pettagrapher.anim import frames_payload

    frames = [
        ReductionFrame(
            (parse("(+ 1 2)"),), "query", "one", slots=("h0",),
            spaces=(("h0", "&self"),),
        ),
        ReductionFrame(
            (parse("3"),), "answer", "two", slots=("h0",),
            spaces=(("h0", "&self"),),
        ),
    ]

    payload = frames_payload(frames)

    assert len(payload["blocks"]) == len(payload["events"]) == len(frames)
    for record, frame in zip(payload["blocks"], frames, strict=True):
        assert [spot["cell"] for spot in record["spots"]] == list(frame.slots)
        assert record["stage"]["width"] > 0
        assert record["view"]["width"] > 0


def test_a_trace_of_bare_terms_carries_no_placement_at_all():
    """There is nothing to place: a bare term has no program slots.

    The browser reads the absence and stacks the forms itself, which is what
    it does for its own editable frame too.
    """
    from metta import S

    from pettagrapher.anim import TraceEvent, trace_payload

    payload = trace_payload(
        [
            TraceEvent(0, "call", S["+"](1, 2)),
            TraceEvent(0, "exit", S["+"](1, 2), parse("3")),
        ]
    )

    assert payload["blocks"] is None


def test_a_turn_is_framed_on_what_it_holds():
    """The Blocks lane lays the run out once, so most turns use part of it.

    Framing the stage instead drew every turn at the size the busiest one
    needed: the renderer this view comes from frames `!(f 3)` in a 122x78
    viewBox round one block where this lane drew the whole 800x508 stage
    [measured 2026-09-02, ai-tmp/blockcmp].
    """
    small = parse("(f 3)")
    large = parse("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
    frames = [
        ReductionFrame((small,), "query", "one small form", slots=("h0",)),
        ReductionFrame((large,), "rule", "a whole equation", slots=("h0",)),
        ReductionFrame((small,), "answer", "one small form", slots=("h0",)),
    ]

    staged = _staged(frames)
    _tree, places, named = program_regions(frames)
    from pettagrapher.anim import block_stage

    _staging, records = block_stage(frames)
    views = [record["view"] for record in records]

    # One aspect for the run, because the picture is one canvas.
    aspects = {round(view["width"] / view["height"], 6) for view in views}
    assert len(aspects) == 1
    # And the turn holding a whole equation is framed wider than the turns
    # holding one small form.
    assert views[1]["width"] > views[0]["width"]
    assert views[1]["width"] > views[2]["width"]
    # Every box the turn draws is inside the room that turn is framed in.
    for frame, view in zip(staged.frames, views, strict=True):
        for box in frame.boxes:
            assert view["x"] - 1e-6 <= box.x
            assert box.x + box.w <= view["x"] + view["width"] + 1e-6


def _turns(sources: list[str]) -> list[list[tuple[str, object]]]:
    """One cell holding one term per turn, which is what a call reducing is."""
    def one(source: str):
        read = parse(source)
        return read[0] if isinstance(read, list) else read

    return [[("c0", one(source))] for source in sources]


REDUCING_IF = [
    "(if (< 2 0) (+ nevercalled 42) (if (== 2 0) (f2 + (- 2 1)) finish))",
    "(if False (+ nevercalled 42) (if (== 2 0) (f2 + (- 2 1)) finish))",
    "(if (== 2 0) (f2 + (- 2 1)) finish)",
    "finish",
]

#: What a run records for those turns: the condition rewritten in place, then
#: the else arm PROMOTED into the whole form, twice. A container belongs to the
#: slot a rewrite happened in, so the identities have to be given the same
#: account the pipeline gives them or nothing keeps one.
REDUCING_IF_REWRITES = [
    [],
    [(("c0", 1), ("c0", 1))],
    [(("c0",), ("c0", 3))],
    [(("c0",), ("c0", 3))],
]


def test_a_block_keeps_one_identity_across_a_rewrite_that_renumbers_it():
    """Removing a wrapper must not make its contents different blocks.

    `(if False A (if (== 2 0) B finish))` selecting its else arm moves the
    surviving `if` from path `[c0,3]` to `[c0]` and everything under it with
    it. Keyed on the path, none of that subtree paired with the turn before
    and the whole of it cross-faded although nothing had touched it
    [reported 2026-09-04, ch05/06-specializecyclic.metta].
    """
    from pettagrapher.blocks import _identities

    names, _held = _identities(_turns(REDUCING_IF), REDUCING_IF_REWRITES)

    # The arm that survived carries its own name to the root it now occupies.
    assert names[2]["[c0]"] == names[1]["[c0,3]"]
    # And so does everything under it, one for one.
    for path in ("[c0,0]", "[c0,1]", "[c0,2]", "[c0,3]"):
        assert names[2][path] == names[1][f"[c0,3,{path[4:]}"], path
    # The condition slot keeps its name through being rewritten, which is what
    # lets its container stay put while its contents change inside it: the
    # outline morphs, `< 2 0` fades out and `False` fades in, rather than the
    # whole condition being replaced by a bare word.
    assert names[1]["[c0,1]"] == names[0]["[c0,1]"]
    # Its CONTENTS do not survive, because they are not what stands there now.
    assert "[c0,1,0]" in names[0] and "[c0,1,0]" not in names[1]


def test_a_slot_keeps_the_container_the_term_in_it_had():
    """A value standing where a term stood is still in that term's container.

    `(if (== 2 0) ...)` reducing its condition leaves `if False` with nothing
    drawn round the `False`, so the outline that said where the condition was
    disappears the moment it holds an answer; and a whole call reducing to
    `finish` left `finish` as bare text on the canvas
    [reported 2026-09-04].
    """
    from pettagrapher.blocks import SITE_SETTINGS, _build, _identities

    turns = _turns(REDUCING_IF)
    names, held = _identities(turns, REDUCING_IF_REWRITES)

    def built(index: int):
        return _build(
            turns[index][0][1], 0, ("c0",), False, SITE_SETTINGS,
            names[index], held[index],
        )

    # The condition slot held `(< 2 0)` on the turn before, so `False`
    # standing in it keeps that container while the change is happening.
    condition = built(1).children[1]
    assert condition.text == "False"
    assert condition.contained
    assert condition.fill and condition.outline

    # And lets it go once the value has settled, because a bare value needs no
    # box and leaving one there rings every number a program computed.
    assert not built(2).children[1].contained

    # The form's own slot held a call, so the answer keeps the call's container.
    answer = built(3)
    assert answer.text == "finish"
    assert answer.contained

    # An argument that was never anything but an atom stays bare, which is what
    # keeps every other block looking as it did.
    bare = [child.text for child in built(1).children[2].children if not child.contained]
    assert bare == ["+", "nevercalled", "42"]


def test_a_kept_container_is_drawn_and_carries_its_identity():
    """The container reaches the canvas, and the transition can find it."""
    from pettagrapher.blocks import (
        SITE_SETTINGS,
        _build,
        _identities,
        box_marks,
        boxes_to_primitives,
    )

    turns = _turns(REDUCING_IF)
    names, held = _identities(turns, REDUCING_IF_REWRITES)
    box = _build(
        turns[3][0][1], 0, ("c0",), False, SITE_SETTINGS, names[3], held[3]
    )

    primitives = boxes_to_primitives([box], SITE_SETTINGS)
    outlines = [item for item in primitives if item.kind == "path"]
    assert len(outlines) == 1, "the lone answer should be drawn in a container"
    assert outlines[0].identity == box.identity

    # And what a renderer building its own boxes needs to draw the same thing.
    marks, contained = box_marks([box])
    assert contained == ["[c0]"]
    assert marks["[c0]"] == box.identity


def test_a_block_being_read_lights_up_rather_than_wearing_a_pill(metta):
    """Nothing is drawn twice at the point a value leaves.

    The glyph used to fade out while a pill of the same value faded in over it,
    so the middle of every transition drew both and a block read as having two
    of everything [reported 2026-09-04]. A block cannot morph into the token
    the way a graph node does, so it keeps its glyph and brightens.
    """
    import re

    import pettagrapher as pg

    with metta.metta.space() as space:
        space.run("(= (pg-lit $a) (+ $a 1))")
        frames = list(pg.reduction_trace(space, parse("(pg-lit 2)")).frames)

    rendered, _durations, _width, _height = _block_animation(frames, _pacing(per_step=3))

    token_at = re.compile(
        r'<g class="mg-sub-token" transform="translate\(([-\d.]+) ([-\d.]+)\)"'
    )
    glyph_at = re.compile(
        r'<text class="blk-glyph"[^>]*?x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"'
    )
    doubled = []
    for index, svg in enumerate(rendered):
        glyphs = [
            (float(x), float(y), float(size)) for x, y, size in glyph_at.findall(svg)
        ]
        if not glyphs:
            continue
        # A glyph GROWING into a hole is the arrival handoff and is drawn small
        # on purpose, so only one at its settled size counts as the same thing
        # being drawn twice.
        settled = max(size for _x, _y, size in glyphs)
        for tx, ty in (
            (float(x), float(y)) for x, y in token_at.findall(svg)
        ):
            for gx, gy, size in glyphs:
                if abs(tx - gx) < 1 and abs(ty - gy) < 1 and size >= settled - 0.5:
                    doubled.append((index, tx, ty))
    assert not doubled, f"a token is drawn over a settled glyph in frames {doubled}"

    # And the moment is still SAID: a block being read is brightened toward the
    # token colour, so leaving the pill off did not leave it unmarked.
    assert any("#f2cc60" in svg for svg in rendered)
