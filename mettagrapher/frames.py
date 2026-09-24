"""Purpose: build MeTTaLingo-compatible graph reduction SVG frames from
completed PeTTa frontiers, including keyed shape morphs and OKLab wire blends.
Guarantees: geometry and interpolation follow ``render.ts`` at upstream
commit ``a9a5e7f0c0db3da26af244ba8dcc4762bae8560a``; the answer belt and its
arrivals are drawn exactly as the hosted player draws them, which
tests/test_graph_parity.py checks by running the player's own function.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/render.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a3976d4d20143472fb9aafd3cb9b2019fe58f47e]
Owned outlines fit their regions and promoted subtrees wait for departing parents.
[tested: tests/test_graph_parity.py, tests/test_rewrite_containment.py; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""

from __future__ import annotations

import html
import math
from collections.abc import Sequence, Iterable
from typing import Any

from .activation import DEFAULT_ACTIVATION_GLOW, ActivationGlow
from .color import (
    ANSWER_COLOR,
    CANVAS_BG,
    REGION_STYLES,
    TRAY_BORDER,
    lerp_color,
    semantic_glyph_color,
)
from .motion import DEFAULT_PROGRESS_CURVE
from .field import REGION_PAD, REGION_LABEL
from .shapes import sample_shape
from .substitution import (
    DEFAULT_SUBSTITUTION_MOTION,
    SubstitutionMotion,
    interpolate_substitutions,
    outgoing_substitution_targets,
    substitution_overlay_svg,
)

_SHAPE_POINTS = 40


def _lerp(first: float, second: float, amount: float) -> float:
    return first + (second - first) * amount


def ease(amount: float) -> float:
    return DEFAULT_PROGRESS_CURVE.at(amount)


def fit_regions(regions: Sequence[dict[str, Any]], parents: dict[str, str],
                contents: Iterable[tuple[str | None, Sequence[float]]]) -> list[dict[str, Any]]:
    """Fit actual ink before propagating child bounds. Time O(P + R), space O(R)."""
    boxes = {region["key"]: dict(region) for region in regions}

    def include(key: str | None, edges: Sequence[float]) -> None:
        box = boxes.get(key)
        if box is None:
            return
        left = min(box["x"], edges[0] - REGION_PAD)
        top = min(box["y"], edges[1] - REGION_PAD - REGION_LABEL)
        right = max(box["x"] + box["width"], edges[2] + REGION_PAD)
        bottom = max(box["y"] + box["height"], edges[3] + REGION_PAD)
        box.update(x=left, y=top, width=right - left, height=bottom - top)

    for key, edges in contents:
        include(key, edges)
    remaining = dict.fromkeys(boxes, 0)
    for key in boxes:
        parent = parents.get(key)
        if parent in boxes:
            remaining[parent] += 1
    ready = [key for key, count in remaining.items() if count == 0]
    for key in ready:
        parent = parents.get(key)
        if parent not in boxes:
            continue
        box = boxes[key]
        if box.get("opacity", 1) > .02:
            include(parent, (box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"]))
        remaining[parent] -= 1
        if remaining[parent] == 0:
            ready.append(parent)
    if len(ready) != len(boxes):
        raise ValueError("cyclic region containment")
    return list(boxes.values())


def fit_viewport(first, second, viewport, regions, stage, tray):
    """Keep overview motion visible; preserve cropped or reader-positioned views. O(R)."""
    if first.get("fixedViewport") or second.get("fixedViewport") or not (first.get("containment") or second.get("containment")):
        return viewport
    for frame in (first, second):
        view = frame["viewport"]
        height = (frame.get("tray") or stage).get("y", stage["height"])
        for region in frame.get("regions", ()):
            if region.get("opacity", 1) <= .02:
                continue
            if (view["panX"] + region["x"] * view["scale"] < -1e-6 or
                    view["panY"] + region["y"] * view["scale"] < -1e-6 or
                    view["panX"] + (region["x"] + region["width"]) * view["scale"] > stage["width"] + 1e-6 or
                    view["panY"] + (region["y"] + region["height"]) * view["scale"] > height + 1e-6):
                return viewport
    left, top, right, bottom = math.inf, math.inf, -math.inf, -math.inf
    for region in regions:
        if region.get("opacity", 1) <= .02:
            continue
        left, top = min(left, region["x"]), min(top, region["y"])
        right, bottom = max(right, region["x"] + region["width"]), max(bottom, region["y"] + region["height"])
    if left == math.inf:
        return viewport
    height = (tray or stage).get("y", stage["height"])
    scale = min(viewport["scale"], stage["width"] / (right - left), height / (bottom - top))
    return dict(scale=scale, panX=max(-left * scale, min(stage["width"] - right * scale, viewport["panX"])),
                panY=max(-top * scale, min(height - bottom * scale, viewport["panY"])))


def prepare_frame(frame: dict[str, Any]) -> dict[str, Any]:
    slots = []
    for node in frame["nodes"]:
        points = sample_shape(
            node["role"], node["width"], _SHAPE_POINTS, node.get("scale", 1.0)
        )
        slots.append(
            {
                **node,
                "points": points,
                "radius": max(math.hypot(x, y) for x, y in points),
            }
        )
    return {
        **frame,
        "substitutions": tuple(
            {**record, "phase": "source"}
            for record in frame.get("substitutionSources", ())
        )
        + tuple(
            {**record, "phase": "transfer"} for record in frame.get("substitutions", ())
        ),
        "slots": slots,
    }


def _single(slot: dict[str, Any], opacity: float) -> dict[str, Any]:
    return {
        "key": slot["key"],
        "x": slot["x"],
        "y": slot["y"],
        "opacity": opacity,
        "points": slot["points"],
        "scale": slot.get("scale", 1.0),
        "fill": slot["fill"],
        "fillOpacity": 0 if slot["hollow"] else 1,
        "border": slot["border"],
        "borderOpacity": slot["borderOpacity"],
        "role": slot["role"],
        "texts": [{"text": slot["text"], "color": slot["textColor"], "opacity": 1}],
        "active": slot["active"],
        "control": slot["control"],
        "label": slot["label"],
        "labelOpacity": opacity,
        # What a reader cannot see by looking. A label is shortened to fit and
        # a state cell is drawn as its name whatever it holds, so both travel
        # with the node for the hover to say.
        "name": slot.get("name", slot["text"]),
        "state": slot.get("state"),
    }


def _source_handoff(
    slot: dict[str, Any],
    record: dict[str, Any],
    amount: float,
) -> dict[str, Any]:
    """Morph one keyed source node into the value it is handing over.

    The token wears the VALUE'S OWN shape. Every token used to be one rounded
    pill, so a `+` left an operator diamond, crossed the picture as a pill and
    landed back in a diamond: the frame after the transfer then had nothing to
    say but the shape coming back, which reads as the same binding being
    substituted twice [reported 2026-09-03,
    ch05/06-specializecyclic.metta]. With the value's own shape at both ends
    and in between, the handoff and the arrival are shape no-ops and only the
    colour and the position travel.
    """
    scale = float(slot.get("scale", 1.0))
    width = scale * max(28.0, len(str(record["value"])) * 7.44 + 14)
    token_points = sample_shape(
        str(record.get("role", "symbol")), width, _SHAPE_POINTS, scale
    )
    return {
        "key": slot["key"],
        "x": slot["x"],
        "y": slot["y"],
        "opacity": 1,
        # The size the token's label is drawn at, which is the size the node it
        # came out of was drawn at. The player carries this and this lane did
        # not, so a handoff inside a form drawn small had a full-size label.
        "scale": slot.get("scale", 1.0),
        # Over the TOKEN's points, taking the source's where it has one. The
        # player is written this way and this lane zipped the two instead,
        # which silently truncates to whichever is shorter: a node sampled at
        # fewer points than the token morphed into a fragment of it.
        "points": [
            (
                _lerp(
                    slot["points"][index][0] if index < len(slot["points"]) else target[0],
                    target[0],
                    amount,
                ),
                _lerp(
                    slot["points"][index][1] if index < len(slot["points"]) else target[1],
                    target[1],
                    amount,
                ),
            )
            for index, target in enumerate(token_points)
        ],
        "fill": lerp_color(slot["fill"], str(record["fill"]), amount),
        "fillOpacity": _lerp(0 if slot["hollow"] else 1, 1, amount),
        "border": lerp_color(slot["border"], "#d29922", amount),
        "borderOpacity": _lerp(slot["borderOpacity"], 1, amount),
        # The value's own role the whole way, so the border and the text keep
        # the treatment the value has at both ends of the journey.
        "role": str(record.get("role", slot["role"])),
        "texts": [
            {
                "text": slot["text"],
                "color": lerp_color(
                    slot["textColor"],
                    str(record.get("textColor", semantic_glyph_color("symbol"))),
                    amount,
                ),
                "opacity": 1,
            }
        ],
        "active": False,
        "control": slot["control"],
        "label": "",
        "labelOpacity": 0,
    }


def _arc(
    first: dict[str, Any], second: dict[str, Any], amount: float
) -> tuple[float, float]:
    x = _lerp(first["x"], second["x"], amount)
    y = _lerp(first["y"], second["y"], amount)
    dx = second["x"] - first["x"]
    dy = second["y"] - first["y"]
    distance = math.hypot(dx, dy)
    if distance < 1:
        return x, y
    offset = math.sin(math.pi * amount) * min(distance * 0.16, 36)
    return x + -dy / distance * offset, y + dx / distance * offset


def _morph(
    first: dict[str, Any], second: dict[str, Any], amount: float, travel: float
) -> dict[str, Any]:
    x, y = _arc(first, second, travel)
    points = [
        (_lerp(source[0], target[0], amount), _lerp(source[1], target[1], amount))
        for source, target in zip(first["points"], second["points"])
    ]
    if first["text"] == second["text"]:
        texts = [
            {
                "text": second["text"],
                "color": lerp_color(first["textColor"], second["textColor"], amount),
                "opacity": 1,
            }
        ]
    else:
        texts = [
            {"text": first["text"], "color": first["textColor"], "opacity": 1 - amount},
            {"text": second["text"], "color": second["textColor"], "opacity": amount},
        ]
    return {
        "key": second["key"],
        "x": x,
        "y": y,
        "opacity": 1,
        "points": points,
        "scale": _lerp(first.get("scale", 1.0), second.get("scale", 1.0), amount),
        "fill": lerp_color(first["fill"], second["fill"], amount),
        "fillOpacity": _lerp(
            0 if first["hollow"] else 1, 0 if second["hollow"] else 1, amount
        ),
        "border": lerp_color(first["border"], second["border"], amount),
        "borderOpacity": _lerp(first["borderOpacity"], second["borderOpacity"], amount),
        "role": first["role"] if amount < 0.5 else second["role"],
        "texts": texts,
        "active": first["active"] if amount < 0.5 else second["active"],
        "control": first["control"] if amount < 0.5 else second["control"],
        "label": second["label"],
        "labelOpacity": amount if second["label"] else 0,
        "name": second.get("name", second["text"]),
        "state": second.get("state"),
    }


def _slot_depth(slot: dict[str, Any], by_key: dict[str, dict[str, Any]]) -> int:
    """How deep a slot sits, counted along its parents.

    Not the number of dots in its key. A key is an identity that outlives a
    rewrite, so once a lifted subtree keeps the key it had, the key says who
    the node is and the parent link says where it sits.
    """
    depth = 0
    current = slot.get("parent")
    while current is not None and depth <= len(by_key):
        depth += 1
        parent = by_key.get(current)
        current = None if parent is None else parent.get("parent")
    return depth


def _under(
    slot: dict[str, Any], root_key: str, by_key: dict[str, dict[str, Any]]
) -> bool:
    """Whether a slot is the root or sits somewhere beneath it."""
    current: str | None = slot["key"]
    steps = 0
    while current is not None and current != root_key and steps <= len(by_key):
        steps += 1
        parent = by_key.get(current)
        current = None if parent is None else parent.get("parent")
    return current == root_key


#: How much of a step a node that is LEAVING gets. It used to get all of it,
#: fading straight down across the whole transition, and a parent going away
#: hung about at half strength while its replacement was already arriving
#: underneath it [reported 2026-09-04]. Leaving inside the first part of the
#: step reads as one thing happening and then the next, which is what the step
#: IS: `_emerge` opens over the first 0.7, so the two overlap without the
#: outgoing one shadowing the whole beat.
_DEPARTURE = 0.45


def _leaving(amount: float) -> float:
    """How present a node that is going still is, at this point in the step."""
    return max(0.0, 1 - amount / _DEPARTURE)


def _departing(slot: dict[str, Any], amount: float) -> dict[str, Any]:
    """A node with nowhere to go, fading where it stands.

    Only for a node whose whole form is leaving. When anything above a node
    survives the rewrite there is a point the node belongs to and `_absorb`
    takes it there; this is what is left when the walk up finds nothing,
    which is the case of a form being cut off entirely.
    """
    placement = _single(slot, _leaving(amount))
    placement.update(active=False, control=slot["control"], label="", labelOpacity=0)
    return placement


#: How small an absorbing node is by the time it lands. Not zero, because a
#: node that reaches nothing is gone a moment before it arrives and the eye
#: loses where it went; `_emerge` opens from the same size for the same reason.
_ABSORB_FLOOR = 0.06


def _absorb(
    slot: dict[str, Any],
    anchor: dict[str, Any],
    amount: float,
    travel: float,
) -> dict[str, Any]:
    """A node being taken back into the point where it stopped being.

    The mirror of `_emerge`, and the other half of a rewrite span: what the
    rule adds is produced at the gluing point and opens out of it, so what the
    rule consumes travels back into that same point and closes. `(+ 1 2)` ->
    `3` draws `+`, `1` and `2` converging on the node `3` grows out of, rather
    than three labels fading where they stand while a fourth fades up beside
    them [reported 2026-09-04].

    It shrinks on the way, because a node that only slides under its parent at
    full size reads as passing behind it rather than as being absorbed by it.
    `anchor` is the anchor's LIVE placement, so a child follows a parent that
    is itself still moving.
    """
    placement = _single(slot, _leaving(amount))
    # It arrives exactly as it goes. Travelling on the whole step while fading
    # on part of it left a node sliding on after it could no longer be seen,
    # which is the same beat spent twice.
    carried = max(0.0, min(1.0, travel / _DEPARTURE))
    close = max(_ABSORB_FLOOR, _leaving(amount))
    placement["x"] = _lerp(slot["x"], anchor["x"], carried)
    placement["y"] = _lerp(slot["y"], anchor["y"], carried)
    placement["points"] = [(x * close, y * close) for x, y in slot["points"]]
    placement.update(active=False, control=slot["control"], label="", labelOpacity=0)
    return placement


#: How far a firing equation swells at the peak of its pulse. Small on
#: purpose: the equation is not what the step is about -- the call is -- and a
#: beat big enough to pull the eye off the rewrite would be saying the wrong
#: thing. An eighth is the smallest that reads as deliberate at the sizes a
#: stored atom is drawn.
_PULSE = 0.12


def _pulse_at(amount: float) -> float:
    """Where the pulse is, this far through a step.

    Nothing at either end, all of it in the middle: a settled drawing is
    exactly what it was before anything pulsed, so the firing is something that
    HAPPENS rather than a state the equation is left in.
    """
    return math.sin(math.pi * max(0.0, min(1.0, amount)))


def _pulsed(placement: dict[str, Any], amount: float) -> None:
    """One node beating, because the equation it belongs to is being applied."""
    beat = _pulse_at(amount)
    if beat <= 0:
        return
    swell = 1 + _PULSE * beat
    placement["points"] = [(x * swell, y * swell) for x, y in placement["points"]]
    placement["borderOpacity"] = _lerp(placement["borderOpacity"], 1, beat)


def _emerge(
    slot: dict[str, Any], origin: dict[str, Any], amount: float, travel: float
) -> dict[str, Any]:
    """Grow one arriving node out of the node whose place it took.

    The mirror of `_departing`, and the other half of a rewrite span: what the
    rule deletes is consumed at the gluing point and what it adds is produced
    from it. Fading a new node up where it will end leaves the step reading as
    a cross-fade between two pictures rather than as a replacement, and it is
    what a flip is reaching for when it swaps faces, without the moment in the
    middle where a flip shows nothing at all.
    """
    placement = _single(slot, min(1.0, amount * 1.4))
    spread = max(0.0, min(1.0, amount / 0.7))
    carried = max(0.0, min(1.0, travel / 0.7))
    placement["x"] = _lerp(origin["x"], slot["x"], carried)
    placement["y"] = _lerp(origin["y"], slot["y"], carried)
    # It GROWS, always, and not only when it has somewhere to travel. A term
    # replaced in place lands within a node's width of the one it replaced, so
    # a version that moved but did not grow was a cross-fade between two
    # pictures wherever it mattered most. Opening from a point at the redex is
    # what makes it read as produced there.
    grow = max(0.06, spread)
    placement["points"] = [(x * grow, y * grow) for x, y in slot["points"]]
    return placement


def _activation_redex(
    first: dict[str, Any],
    used: set[str],
    targets: dict[str, dict[str, Any]],
    amount: float,
) -> dict[str, Any] | None:
    """Return the changing expression as its actual node silhouettes."""
    opacity = max(0.0, 1 - amount * 1.7)
    if opacity <= 0.01:
        return None
    by_key = {slot["key"]: slot for slot in first["slots"]}
    root = None
    depth = math.inf
    for slot in first["slots"]:
        target = targets.get(slot["key"])
        changed = slot["key"] not in used or (
            target is not None and target["text"] != slot["text"]
        )
        candidate_depth = _slot_depth(slot, by_key)
        if changed and candidate_depth < depth:
            depth = candidate_depth
            root = slot
    if root is None:
        return None
    shapes = [
        {
            "x": slot["x"],
            "y": slot["y"],
            "points": slot["points"],
            "color": slot["fill"],
        }
        for slot in first["slots"]
        if _under(slot, root["key"], by_key)
    ]
    return {"opacity": opacity, "shapes": shapes}


def ranked_pairs(
    sources: Sequence[dict[str, Any]], targets: Sequence[dict[str, Any]]
) -> list[tuple[str, str]]:
    """Which node becomes which, closest pair first.

    Two CELLS are independent, so a node of one never becomes a node of another
    however alike they look: matching on text and role alone let an unrelated
    atom's `42` be claimed by a call's answer and flown across the canvas. The
    cell rather than the program slot, because a call and the equation instance
    drawn beside it share a slot and are two separate things in two separate
    boxes -- the same boundary `rekey` refuses to align across. Grouping by the
    slot let the instance's `if`, `>`, `*` and `-` be claimed by the reduced
    body six hundred units away, and every leaf that could not pair then
    absorbed into its parent's new position, so a swarm of values flew across
    the picture and piled up four to a node [reported 2026-09-05,
    `(= (fact $n) ...)` `!(fact 3)`, drawings 34-39]. Within what may pair, the closest pair is taken, then the closest
    of what is left. That is the rule this wants rather than a lowest-total
    assignment, because a node should morph into its NEAREST twin instead of
    being sent somewhere else to shorten another node's journey.

    Ranked once and walked. Rebuilding the whole product on every pass to take
    one pair out of it is cubic in the movable nodes, and 400 of them cost
    6.055 seconds where they now cost 0.060 [measured 2026-09-04]. It takes the
    same pairs in the same order, because the distances do not change as pairs
    are consumed.

    Its own function because both renderers have to agree about it exactly, and
    tests/test_graph_parity.py runs the player's against this one.
    """
    groups: dict[tuple[Any, str, str], tuple[list[Any], list[Any]]] = {}
    for slot in sources:
        groups.setdefault(
            (slot.get("cell"), slot["text"], slot["role"]), ([], [])
        )[0].append(slot)
    for slot in targets:
        groups.setdefault(
            (slot.get("cell"), slot["text"], slot["role"]), ([], [])
        )[1].append(slot)
    ranked = sorted(
        (
            math.hypot(source["x"] - target["x"], source["y"] - target["y"]),
            source["key"],
            target["key"],
        )
        for group_sources, group_targets in groups.values()
        for source in group_sources
        for target in group_targets
    )
    free_sources = {slot["key"] for slot in sources}
    free_targets = {slot["key"] for slot in targets}
    taken: list[tuple[str, str]] = []
    for _distance, source_key, target_key in ranked:
        if source_key not in free_sources or target_key not in free_targets:
            continue
        free_sources.discard(source_key)
        free_targets.discard(target_key)
        taken.append((source_key, target_key))
    return taken


def interpolate(
    first: dict[str, Any],
    second: dict[str, Any],
    amount: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
    travel: float | None = None,
) -> dict[str, Any]:
    """``travel`` is how far a form has MOVED, which is a separate law.

    It may overshoot and come back, so a form arrives with give in it rather
    than stopping dead. Everything else here -- opacity, colour, how far one
    outline has become another -- keeps ``amount``, because overshooting any
    of those means nothing. Defaulting to ``amount`` keeps a caller that has
    only one clock working exactly as before.
    """
    if travel is None:
        travel = amount
    viewport = {
        key: _lerp(first["viewport"][key], second["viewport"][key], amount)
        for key in ("panX", "panY", "scale")
    }
    first_by_key = {slot["key"]: slot for slot in first["slots"]}
    second_by_key = {slot["key"]: slot for slot in second["slots"]}
    used: set[str] = set()
    matches: dict[str, dict[str, Any]] = {}
    source_handoffs = {
        str(record.get("sourceKey", "")): record
        for record in second["substitutions"]
        if record.get("phase") == "source" and record.get("sourceKey")
    }
    def available(previous: dict[str, Any]) -> bool:
        """Whether this node may be paired, or is busy being a token.

        Only for the transition it hands off IN. A node that handed off in the
        PREVIOUS transition has done so: the token is away travelling and the
        node is a node again. Excluding it here as well made a call's own
        argument enter from nothing on the transfer beat, and the edges holding
        it fade with it, so `(h (justdata haha 30) 40)` blinked both of its
        values and both of their lines off and back on every time it bound
        [reported 2026-09-02].
        """
        return (
            previous["key"] not in used
            and source_handoffs.get(previous["key"], {}).get("value")
            != previous["text"]
        )

    def retain(slot: dict[str, Any], previous: dict[str, Any]) -> None:
        matches[slot["key"]] = previous
        used.add(previous["key"])

    for slot in second["slots"]:
        previous = first_by_key.get(slot["key"])
        if (
            previous is not None
            and available(previous)
            and previous["text"] == slot["text"]
            and previous["role"] == slot["role"]
            and previous["leaf"] == slot["leaf"]
        ):
            retain(slot, previous)

    movable_targets = [
        slot
        for slot in second["slots"]
        if slot["key"] not in matches and not slot["leaf"]
    ]
    movable_sources = [
        slot for slot in first["slots"] if not slot["leaf"] and available(slot)
    ]
    sources_by_key = {slot["key"]: slot for slot in movable_sources}
    targets_by_key = {slot["key"]: slot for slot in movable_targets}
    for source_key, target_key in ranked_pairs(movable_sources, movable_targets):
        retain(targets_by_key[target_key], sources_by_key[source_key])

    for slot in second["slots"]:
        if slot["key"] in matches:
            continue
        previous = first_by_key.get(slot["key"])
        if (
            previous is not None
            and available(previous)
            and not (previous["leaf"] and not slot["leaf"])
        ):
            retain(slot, previous)
    # Sample dependent phases, preserving deterministic backward seeking.
    children: dict[str | None, list[dict[str, Any]]] = {}
    for slot in second["slots"]:
        children.setdefault(slot.get("parent"), []).append(slot)
    groups: dict[str, str] = {}
    queue = list(children.get(None, ()))
    for slot in queue:
        old = matches.get(slot["key"], {})
        inherited = groups.get(slot.get("parent"))
        if inherited is not None:
            groups[slot["key"]] = inherited
        elif old.get("parent") in first_by_key and old["parent"] not in used:
            groups[slot["key"]] = slot["key"]
        queue.extend(children.get(slot["key"], ()))

    def after_departure(value: float) -> float:
        return max(0.0, (value - _DEPARTURE) / (1.0 - _DEPARTURE))

    def phase(key: str) -> float:
        return after_departure(amount) if key in groups else amount

    promoted_travel = 0.0 if amount <= _DEPARTURE else after_departure(amount) * travel / amount

    by_second: dict[str, dict[str, Any]] = {}
    by_first: dict[str, dict[str, Any]] = {}
    handoffs = outgoing_substitution_targets(
        first["substitutions"],
        second["substitutions"],
    )
    nodes = []
    emerges = first.get("emerges", {})
    for slot in second["slots"]:
        previous = matches.get(slot["key"])
        # A node handing its value off is the SAME node either side of the beat,
        # and is drawn once: as itself turning into the token. Without this it is
        # drawn twice -- the handoff at full strength and this arriving copy
        # fading in from nothing -- and the edges, which are looked up by the
        # arriving key, fade in with the copy. The line joining a call to its own
        # argument then vanishes for a frame and creeps back over the next
        # several [reported 2026-09-06, `!(fact 3)`, drawing 1 of 342: 13 edges
        # where the settled frame either side has 14].
        standing = first_by_key.get(slot["key"]) if previous is None else None
        handing = (
            None if standing is None else source_handoffs.get(standing["key"])
        )
        if handing is not None and handing.get("value") == standing["text"]:
            placement = _source_handoff(standing, handing, amount)
            used.add(standing["key"])
            by_second[slot["key"]] = placement
            by_first[standing["key"]] = placement
            nodes.append(placement)
            continue
        origin = (
            None if previous is not None else first_by_key.get(emerges.get(slot["key"]))
        )
        placement = (
            _morph(previous, slot, phase(slot["key"]),
                   promoted_travel if slot["key"] in groups else travel)
            if previous is not None
            else _emerge(slot, origin, amount, travel)
            if origin is not None
            else _single(slot, amount)
        )
        group = groups.get(slot["key"])
        if previous is not None and group is not None:
            root, was = second_by_key[group], matches[group]
            distance = promoted_travel
            x, y = _arc(was, root, distance)
            placement["x"] = x + _lerp(previous["x"] - was["x"], slot["x"] - root["x"], distance)
            placement["y"] = y + _lerp(previous["y"] - was["y"], slot["y"] - root["y"], distance)
        obsolete_label = handoffs.get(slot["key"])
        if previous is not None and previous["text"] == obsolete_label:
            placement["texts"] = [
                text for text in placement["texts"] if text["text"] != obsolete_label
            ]
        if slot.get("firing") is True:
            _pulsed(placement, amount)
        by_second[slot["key"]] = placement
        if previous is not None:
            by_first[previous["key"]] = placement
        nodes.append(placement)
    # Which node stands where a departing one used to. `emerges` is keyed by
    # the arriving node and valued by the node it was produced from, so
    # reversing it says, for a node that is going, what took its place.
    # A whole subtree can name the same origin, and only one of them can stand
    # where it stood. The ROOT of what replaced it does -- a rewrite glues its
    # replacement in at one place -- so the shallowest arrival wins, by its own
    # path inside its term. Keeping whichever came last instead made the answer
    # depend on the order the map happened to be in, and that order is not
    # preserved: the same map read back from a recorded run is sorted, so the
    # two renderers absorbed a departing node into different nodes and drew it
    # in different places [reported 2026-09-06, frames 297 to 304].
    def _depth(key: str) -> float:
        node = second_by_key.get(key)
        at = None if node is None else node.get("at")
        return float("inf") if at is None else len(at)

    shallowest: dict[str, str] = {}
    for arriving, origin in emerges.items():
        if arriving not in by_second:
            continue
        standing = shallowest.get(origin)
        if (
            standing is None
            or _depth(arriving) < _depth(standing)
            or (
                _depth(arriving) == _depth(standing)
                and arriving < standing
            )
        ):
            shallowest[origin] = arriving
    replacements = {
        origin: by_second[arriving] for origin, arriving in shallowest.items()
    }

    def anchor(slot: dict[str, Any]) -> dict[str, Any] | None:
        """The point a departing node belongs to, or None if it has none.

        A rewrite glues its replacement in at ONE place, and everything the
        rewrite consumed belongs to that place. So a node that is leaving
        looks up its own parent chain for the first node that is still on
        screen -- one that survived into this frame, or one that a new node
        was produced from -- and that is where it goes. The walk starts at the
        node itself, because a redex root replaced in place is consumed at its
        own position.

        Nothing above it surviving means the whole form is being cut off, and
        then there is no point to travel to and `_departing` fades it.
        """
        current: dict[str, Any] | None = slot
        steps = 0
        while current is not None and steps <= len(first_by_key):
            replacement = replacements.get(current["key"])
            if replacement is not None:
                promoted = first_by_key.get(replacement["key"])
                if promoted is None or not _under(promoted, current["key"], first_by_key):
                    return replacement
                if current.get("parent") is None:
                    return _single(current, 1.0)
            if current["key"] in used:
                return by_first.get(current["key"])
            parent_key = current.get("parent")
            current = None if parent_key is None else first_by_key.get(parent_key)
            steps += 1
        return None

    for slot in first["slots"]:
        if slot["key"] in used:
            continue
        handoff = source_handoffs.get(slot["key"])
        if handoff is not None and handoff.get("value") == slot["text"]:
            placement = _source_handoff(slot, handoff, amount)
            by_first[slot["key"]] = placement
            nodes.append(placement)
            continue
        target = anchor(slot)
        placement = (
            _departing(slot, amount)
            if target is None
            else _absorb(slot, target, amount, travel)
        )
        by_first[slot["key"]] = placement
        nodes.append(placement)
    edges = []
    first_edges = {edge["key"] for edge in first["edges"]}
    second_edges = {edge["key"] for edge in second["edges"]}

    def push(
        edge: dict[str, Any],
        a: dict[str, Any] | None,
        b: dict[str, Any] | None,
        presence: float,
    ) -> None:
        if a is None or b is None:
            return
        opacity = min(a["opacity"], b["opacity"], presence)
        if opacity > 0.02:
            edges.append(
                {
                    "colorA": edge["colorA"],
                    "colorB": edge["colorB"],
                    "x1": a["x"],
                    "y1": a["y"],
                    "x2": b["x"],
                    "y2": b["y"],
                    "opacity": opacity,
                }
            )

    for edge in second["edges"]:
        push(
            edge,
            by_second.get(edge["a"]),
            by_second.get(edge["b"]),
            1 if edge["key"] in first_edges else min(phase(edge["a"]), phase(edge["b"])),
        )
    for edge in first["edges"]:
        if edge["key"] not in second_edges:
            push(edge, by_first.get(edge["a"]), by_first.get(edge["b"]), 1 - amount)
    ownership = {**first.get("containment", {}).get("nodes", {}), **second.get("containment", {}).get("nodes", {})}
    parents = {**first.get("containment", {}).get("parents", {}), **second.get("containment", {}).get("parents", {})}
    bounds = []
    for node in nodes:
        if node["opacity"] <= .02:
            continue
        xs = [node["x"], *(node["x"] + x for x, _ in node["points"])]
        ys = [node["y"], *(node["y"] + y for _, y in node["points"])]
        bounds.append((ownership.get(node["key"]), (min(xs), min(ys), max(xs), max(ys))))
    regions = fit_regions(interpolate_regions(first.get("regions"), second.get("regions"), amount, travel), parents, bounds)
    stage = first.get("stage", second.get("stage", DEFAULT_STAGE))
    tray = interpolate_tray(first.get("tray"), second.get("tray"), amount, travel)
    return {
        # A drawing is a stack, and what is happening belongs on top of it: a
        # node that is leaving is appended last and was drawn over the call
        # that is reducing. Sorted rather than reordered, so everything keeps
        # the order it was built in within its own layer.
        "nodes": sorted(
            (node for node in nodes if node["opacity"] > 0.02),
            key=lambda node: bool(node.get("active")),
        ),
        "edges": edges,
        "viewport": fit_viewport(first, second, viewport, regions, stage, tray),
        # One size for the whole run, so it is carried rather than blended.
        "stage": stage,
        "substitutions": interpolate_substitutions(
            first["substitutions"],
            second["substitutions"],
            amount,
            motion,
            morph_source=True,
        ),
        "redex": _activation_redex(first, used, second_by_key, amount),
        "tray": tray,
        "regions": regions,
    }


def interpolate_regions(
    first: Sequence[dict[str, Any]] | None,
    second: Sequence[dict[str, Any]] | None,
    amount: float,
    travel: float | None = None,
) -> list[dict[str, Any]]:
    """The boxes the forms live in, between two frames.

    A box is keyed by what it IS -- one atomspace, one hyperpose call -- so a
    space that survives a recomposition glides to its new size rather than
    being torn down and drawn again somewhere else. A box only one side has
    fades, because a space a program has just bound did not exist a frame ago.
    """
    if travel is None:
        travel = amount
    previous = {region["key"]: region for region in (first or ())}
    following = {region["key"]: region for region in (second or ())}
    output: list[dict[str, Any]] = []
    for region in second or ():
        was = previous.get(region["key"])
        if was is None:
            output.append({**region, "opacity": amount})
            continue
        output.append(
            {
                **region,
                "x": _lerp(was["x"], region["x"], travel),
                "y": _lerp(was["y"], region["y"], travel),
                "width": _lerp(was["width"], region["width"], travel),
                "height": _lerp(was["height"], region["height"], travel),
                "opacity": 1.0,
            }
        )
    for region in first or ():
        if region["key"] not in following:
            output.append({**region, "opacity": 1 - amount})
    return output


def interpolate_tray(
    first: dict[str, Any] | None,
    second: dict[str, Any] | None,
    amount: float,
    travel: float | None = None,
) -> dict[str, Any] | None:
    """The answer belt between two frames, mirroring the hosted player's own.

    An item that is new in this frame ARRIVES: it travels from where its call
    last stood on screen down into its slot, which is what makes the belt read
    as a conveyor rather than a list that grew. Everything already on the belt
    slides to its new slot, because the belt scrolls as one belt.
    """
    if second is None:
        return None
    if travel is None:
        travel = amount
    settled = amount >= 0.999
    previous = {item["key"]: item for item in (first or {}).get("items", ())}
    items = []
    for item in second["items"]:
        was = previous.get(item["key"])
        if was is not None:
            items.append(
                {
                    **item,
                    "x": _lerp(was["x"], item["x"], travel),
                    "y": _lerp(was["y"], item["y"], travel),
                    "opacity": 1.0,
                }
            )
            continue
        if settled or "originX" not in item:
            items.append({**item, "opacity": 1.0 if settled else amount})
            continue
        items.append(
            {
                **item,
                "x": _lerp(item["originX"], item["x"], travel),
                "y": _lerp(item["originY"], item["y"], travel),
                "opacity": min(1.0, amount * 1.6),
            }
        )
    return {**second, "items": items}


def _number(value: float) -> str:
    rounded = round(value, 3)
    return str(int(rounded)) if rounded == int(rounded) else str(rounded)


def _points(points: list[tuple[float, float]]) -> str:
    return " ".join(f"{_number(x)},{_number(y)}" for x, y in points)


#: The stage a frame is drawn on when it does not say otherwise. The same
#: 800x440 the layout uses, named so the renderers and the layout cannot
#: disagree about it.
DEFAULT_STAGE = {"width": 800.0, "height": 440.0}


def _telling(node: dict[str, Any]) -> str:
    """What hovering this node says, or nothing when it says nothing new.

    A label is shortened to fit its box, so a long atom is only readable here.
    And a state cell is drawn as its NAME whatever it holds, which makes it the
    one thing on screen whose value cannot be read off the drawing at all.
    """
    lines: list[str] = []
    full = str(node.get("name") or "")
    drawn = next((text["text"] for text in node.get("texts", ())), "")
    if full and full != drawn:
        lines.append(full)
    held = node.get("state")
    if held is not None:
        lines.append(f"holds {held}")
    return "\n".join(lines)


def graph_frame_svg(
    frame: dict[str, Any],
    width: int,
    height: int,
    background: str = CANVAS_BG,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
    activation: ActivationGlow = DEFAULT_ACTIVATION_GLOW,
) -> str:
    viewport = frame["viewport"]
    transform = f"translate({_number(viewport['panX'])} {_number(viewport['panY'])}) scale({_number(viewport['scale'])})"
    # The stage the frame was laid out on, which is larger than the nominal one
    # when the drawing had to be magnified to keep a node readable.
    stage = frame.get("stage") or DEFAULT_STAGE
    stage_width = float(stage["width"])
    stage_height = float(stage["height"])
    output = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {_number(stage_width)} {_number(stage_height)}">',
        (
            '<defs><filter id="mg-activation-glow" x="-50%" y="-50%" '
            'width="200%" height="200%" color-interpolation-filters="sRGB">'
            f'<feMorphology in="SourceGraphic" operator="dilate" '
            f'radius="{_number(activation.expansion)}" result="expanded"/>'
            f'<feGaussianBlur in="expanded" '
            f'stdDeviation="{_number(activation.blur)}"/>'
            "</filter></defs>"
        ),
        f'<rect width="{_number(stage_width)}" height="{_number(stage_height)}" fill="{background}"/>',
        f'<g transform="{transform}">',
    ]
    output.append(regions_svg(frame.get("regions")))
    redex = frame.get("redex")
    if redex:
        for shape in redex["shapes"]:
            output.append(
                f'<polygon class="mg-activation-silhouette" points="{_points(shape["points"])}" '
                f'transform="translate({_number(shape["x"])} {_number(shape["y"])})" '
                f'fill="{shape["color"]}" opacity="{_number(redex["opacity"] * activation.opacity)}" '
                'filter="url(#mg-activation-glow)"/>'
            )
    for edge in frame["edges"]:
        if not edge["colorA"]:
            continue
        for index in range(8):
            start = index / 8
            end = (index + 1) / 8
            output.append(
                f'<line x1="{_number(_lerp(edge["x1"], edge["x2"], start))}" y1="{_number(_lerp(edge["y1"], edge["y2"], start))}" x2="{_number(_lerp(edge["x1"], edge["x2"], end))}" y2="{_number(_lerp(edge["y1"], edge["y2"], end))}" stroke="{lerp_color(edge["colorA"], edge["colorB"], (index + 0.5) / 8)}" stroke-width="1.6" opacity="{_number(edge["opacity"])}"/>'
            )
    substitution_targets: dict[str, float] = {}
    for placement in frame.get("substitutions", ()):
        if placement.target_key:
            substitution_targets[placement.target_key] = max(
                substitution_targets.get(placement.target_key, 0.0),
                placement.target_opacity,
            )
    for node in frame["nodes"]:
        glow = substitution_targets.get(node["key"], 0.0)
        border = lerp_color(node["border"], "#f2cc60", glow)
        border_opacity = _lerp(node["borderOpacity"], 1, glow)
        border_width = _lerp(1.6, motion.target_stroke_width, glow)
        output.append(
            f'<g class="mg-node mg-{node["role"]}" transform="translate({_number(node["x"])} {_number(node["y"])})" opacity="{_number(node["opacity"])}">'
        )
        told = _telling(node)
        if told:
            output.append(f"<title>{html.escape(told)}</title>")
        output.append(
            f'<polygon points="{_points(node["points"])}" fill="{node["fill"]}" fill-opacity="{_number(node["fillOpacity"])}" stroke="{border}" stroke-opacity="{_number(border_opacity)}" stroke-width="{_number(border_width)}"/>'
        )
        for text in node["texts"]:
            output.append(
                f'<text x="0" y="0" font-size="{_number(12 * node.get("scale", 1.0))}" fill="{text["color"]}" opacity="{_number(text["opacity"])}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace,monospace">{html.escape(text["text"])}</text>'
            )
        # The answer caption, sized with its node. The hosted player has always
        # drawn this and the GIF never did, so a reduction exported to a GIF
        # was missing the one word that says a term has finished.
        if node.get("label") and node.get("labelOpacity", 0) > 0.02:
            size = node.get("scale", 1.0)
            bottom = max(y for _x, y in node["points"])
            output.append(
                f'<text class="mg-answer-label" x="0" '
                f'y="{_number(bottom + 14 * size)}" '
                f'font-size="{_number(11 * size)}" fill="#f87171" '
                f'opacity="{_number(node["labelOpacity"])}" text-anchor="middle" '
                'dominant-baseline="central" '
                'font-family="ui-monospace,monospace">'
                f'{html.escape(str(node["label"]))}</text>'
            )
        output.append("</g>")
    output.append(
        substitution_overlay_svg(
            frame.get("substitutions", ()),
            motion=motion,
        )
    )
    # The belt closes the camera group first: it is drawn in stage coordinates
    # so it holds still while the program above it is panned and scaled.
    output.append("</g>")
    output.append(tray_svg(frame.get("tray"), background))
    output.append("</svg>")
    return "".join(output)


def regions_svg(regions: Sequence[dict[str, Any]] | None) -> str:
    """The boxes the forms live in, drawn behind them inside the camera."""
    output: list[str] = []
    for region in regions or ():
        opacity = region.get("opacity", 1.0)
        if opacity <= 0.02:
            continue
        style = REGION_STYLES.get(region["style"], REGION_STYLES["space"])
        output.append(
            f'<rect x="{_number(region["x"])}" y="{_number(region["y"])}" '
            f'width="{_number(region["width"])}" height="{_number(region["height"])}" '
            f'rx="{_number(style.radius)}" fill="none" stroke="{style.stroke}" '
            f'stroke-width="1.25" stroke-dasharray="{style.dash}" '
            f'stroke-opacity="{_number(style.opacity * opacity)}"/>'
        )
        if not region.get("label"):
            continue
        output.append(
            f'<text x="{_number(region["x"] + 12)}" y="{_number(region["y"] + 12)}" '
            f'font-size="11" fill="{style.label}" text-anchor="start" '
            f'dominant-baseline="central" font-family="ui-monospace,monospace" '
            f'opacity="{_number(style.label_opacity * opacity)}">'
            f'{html.escape(str(region["label"]))}</text>'
        )
    return "".join(output)


def tray_svg(tray: dict[str, Any] | None, background: str) -> str:
    """The answer belt, in stage coordinates, outside the camera."""
    if not tray:
        return ""
    output = [
        f'<rect x="{_number(tray["x"])}" y="{_number(tray["y"])}" '
        f'width="{_number(tray["width"])}" height="{_number(tray["height"])}" '
        f'rx="9" fill="{background}" fill-opacity="0.86" '
        f'stroke="{TRAY_BORDER}" stroke-width="1"/>'
    ]
    for lane in range(1, int(tray["lanes"])):
        y = tray["y"] + 7 + lane * tray["laneHeight"]
        output.append(
            f'<line x1="{_number(tray["x"] + 7)}" x2="{_number(tray["x"] + tray["width"] - 7)}" '
            f'y1="{_number(y)}" y2="{_number(y)}" stroke="{TRAY_BORDER}" '
            'stroke-width="1" stroke-opacity="0.45" stroke-dasharray="3 4"/>'
        )
    note = tray.get("note") or (
        f'+{tray["hidden"]} earlier' if tray["hidden"] else ""
    )
    if note:
        output.append(
            f'<text x="{_number(tray["x"] + 5)}" y="{_number(tray["y"] - 4)}" '
            f'font-size="9" fill="{TRAY_BORDER}" text-anchor="start" '
            f'font-family="ui-monospace,monospace">{html.escape(note)}</text>'
        )
    height = tray["itemHeight"]
    for item in tray["items"]:
        opacity = item.get("opacity", 1.0)
        if opacity <= 0.02:
            continue
        output.append(
            f'<g opacity="{_number(opacity)}">'
            f'<rect x="{_number(item["x"] - item["width"] / 2)}" '
            f'y="{_number(item["y"] - height / 2)}" width="{_number(item["width"])}" '
            f'height="{_number(height)}" rx="{_number(height / 2)}" '
            f'fill="{ANSWER_COLOR}" stroke="{ANSWER_COLOR}"/>'
            f'<text x="{_number(item["x"])}" y="{_number(item["y"])}" '
            f'font-size="{_number(tray.get("fontSize", 12))}" '
            f'fill="{background}" text-anchor="middle" dominant-baseline="central" '
            f'font-family="ui-monospace,monospace">{html.escape(item["text"])}</text>'
            "</g>"
        )
    return "".join(output)
