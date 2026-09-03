"""Purpose: prove a value the last rewrite carried on is drawn as a
continuation of that rewrite rather than as a value that appeared twice.
Guarantees: the rewrite records where each value it held went, read off the
equation's own body; the node holding that value keeps its identity across the
step, so the picture carries it instead of discarding it and fading in a
lookalike; the binding that takes it next names the hop it made; and a value
that was NOT carried here is drawn with no hop at all.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/test_propagation.py -q; commit=a3976d4d20143472fb9aafd3cb9b2019fe58f47e]
"""

from __future__ import annotations

from metta import S

import pettagrapher as pg
from pettagrapher.anim import reduction_graph_frames
from pettagrapher.substitution import (
    DEFAULT_SUBSTITUTION_MOTION,
    SubstitutionPlacement,
    TrailHop,
    substitution_overlay_svg,
)

#: `+` is bound by `start`, WRITTEN INTO the body one level deeper, and bound
#: again from there by `use`. Two bindings of one value, and the second is the
#: first carried on.
_CARRIED = "(= (start $f) (wrap (use $f) tail))\n(= (use $f) (done $f))"


def _drawn(metta, source, query):
    """One program's semantic frames and the frames drawn from them."""
    with metta.metta.space() as space:
        space.run(source)
        reduction = pg.reduction_trace(space, query)
    frames = list(reduction.frames)
    return frames, reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)


def _records(drawn):
    """Every value transfer the drawing holds, with the frame it is in."""
    return [
        (index, record)
        for index, frame in enumerate(drawn)
        for record in frame.get("substitutions", ())
    ]


def test_a_rewrite_records_where_the_values_it_held_went(metta):
    """The move is read off the equation's body, not guessed from two pictures."""
    frames, _drawn_frames = _drawn(metta, _CARRIED, S.start(S["+"]))

    moved = [frame for frame in frames if frame.moves]
    assert [str(frame.frontier[0]) for frame in moved] == [
        "(wrap (use +) tail)",
        "(wrap (done +) tail)",
    ]
    # `(= (start $f) (wrap (use $f) tail))` takes its value from argument 1 and
    # writes it at [1,1], inside the call the body builds.
    assert moved[0].moves == ((0, (1,), (1, 1)),)


def test_a_value_the_body_writes_keeps_its_node_across_the_rewrite(metta):
    """One `+`, carried, rather than one thrown away and another faded in.

    Nothing in the frame-to-frame pairing can see this on its own: the body is
    a different shape from the call, so every node of it arrives with no
    predecessor. The equation says which of them is the value that was already
    there.
    """
    _frames, drawn = _drawn(metta, _CARRIED, S.start(S["+"]))

    operators = [
        [node["key"] for node in frame["nodes"] if node["text"] == "+"]
        for frame in drawn
    ]
    carried = [keys[0] for keys in operators if keys]
    assert carried, "the program's + should be drawn"
    assert len(set(carried)) == 1, carried


def test_the_second_binding_of_a_carried_value_is_drawn_as_a_hop(metta):
    """The binding names where the value stood before the rewrite moved it."""
    _frames, drawn = _drawn(metta, _CARRIED, S.start(S["+"]))

    records = _records(drawn)
    hops = [record for _index, record in records if record.get("trail")]
    assert hops, "the carried + should be drawn as a continuation"
    first = next(record for _index, record in records if not record.get("trail"))
    hop = hops[0]["trail"][0]
    # The ghost stands where the value was picked up LAST time, which is a
    # place a frame actually drew it rather than a point worked out from this
    # one. It is drawn faded there so the arrow reaching out of it has an
    # origin on screen.
    assert (hop["x"], hop["y"]) == (first["originX"], first["originY"])
    assert hop["value"] == "+"
    # And it wears the value's own shape, not a generic pill.
    assert hop["role"] == "operator"
    # The node moved, so the hop has somewhere to go.
    assert (hop["x"], hop["y"]) != (hops[0]["originX"], hops[0]["originY"])


def test_a_value_that_was_not_carried_here_gets_no_hop(metta):
    """A first binding is a first binding, and claims no history.

    `(fact 3)` binds 3, and the 2 that the next step binds is a value the run
    computed rather than the 3 carried on. Drawing a hop there would say one
    became the other.
    """
    _frames, drawn = _drawn(
        metta,
        "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))",
        S.fact(3),
    )

    records = _records(drawn)
    assert records, "the factorial should bind something"
    for _index, record in records:
        for hop in record.get("trail", ()):
            assert hop["value"] == record["value"], record


def test_the_hop_is_drawn_as_a_second_arc_with_its_own_faded_token():
    """Two arcs and a ghost, which is what makes the pair read as a bounce."""
    placement = SubstitutionPlacement(
        variable="$a",
        value="+",
        origin_x=520.0,
        origin_y=330.0,
        target_x=120.0,
        target_y=260.0,
        target_key="t",
        origin_width=32.0,
        target_width=28.0,
        bend=14.0,
        fill="#ff7b72",
        progress=1.0,
        opacity=1.0,
        role="operator",
        trail=(TrailHop(574.0, 231.0, "+", "operator", 32.0, 1.0),),
    )

    drawn = substitution_overlay_svg((placement,))
    plain = substitution_overlay_svg((placement.__class__(
        **{**placement.__dict__, "trail": ()}
    ),))
    assert 'class="mg-sub-trail"' in drawn
    assert 'class="mg-sub-trail"' not in plain
    # The live route is still drawn, so the hop is an addition rather than a
    # replacement, and the ghost is one more token than the plain drawing has.
    assert drawn.count('class="mg-sub-arrow"') == plain.count('class="mg-sub-arrow"')
    assert drawn.count('class="mg-sub-token"') == plain.count(
        'class="mg-sub-token"'
    ) + 1


def test_a_hop_shorter_than_the_shapes_it_joins_is_not_drawn():
    """A value whose node did not move has no arc to draw, and none is drawn."""
    placement = SubstitutionPlacement(
        variable="$a",
        value="+",
        origin_x=520.0,
        origin_y=330.0,
        target_x=120.0,
        target_y=260.0,
        target_key="t",
        origin_width=32.0,
        target_width=28.0,
        bend=14.0,
        fill="#ff7b72",
        progress=1.0,
        opacity=1.0,
        role="operator",
        trail=(TrailHop(521.0, 331.0, "+", "operator", 32.0, 1.0),),
    )

    assert 'class="mg-sub-trail"' not in substitution_overlay_svg((placement,))
