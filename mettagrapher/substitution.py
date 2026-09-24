"""Purpose: turn inferred PeTTa bindings into in-canvas transfer motion.
Assumes: every binding carries the position its value occupied in the call,
every drawn node states its own cell and the position of its atom, and the
caller names the cell holding the call and the cell holding the equation
instance it is being matched against, both drawn in the same frame.
Guarantees: substitutions remain visual metadata; a value travels FROM the node
at the position the match bound it from, INTO the matching hollow variables of
the equation instance, and keeps one visual identity until the bound atom owns
the target without reviving the old hole. Both ends belong to the frame being
drawn, so nothing is read out of an earlier camera or an earlier arrangement.
There is no fallback: a binding whose argument is not drawn produces no record,
because an arrow from an invented point claims a propagation the run never
performed. Dependent copies wait for their incoming value in Python and the
embedded browser script; cyclic propagation routes are refused.
[tested: python -m pytest -q tests/test_graph_parity.py binding_stagger and tests/; commit=729ce066859b70e6d15ccd0342b33d2e3059dd1c]
[tested: test/graph-frames.test.ts exact route geometry; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""

from __future__ import annotations

import html
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from metta import Atom, Expression

from .canonical import canonical_atom
from .layout import shorten
from .shapes import points_attr, sample_shape
from .color import (
    TokenSurface,
    atom_role,
    semantic_glyph_color,
    semantic_token_text_color,
)

#: One matched variable: its readable name, the value it took, and WHERE that
#: value sat in the call, as the chain of child indices from the call's root.
#: The position is what makes a binding's origin a fact rather than a search:
#: unification is positional, so the variable at path `p` in an equation's head
#: took the value at path `p` in the call, whatever that value is spelled.
Binding = tuple[str, Atom, tuple[int, ...]]

#: How finely a travelling token's outline is sampled. The same count the
#: frame renderers sample a node at, so a handoff morphs point for point.
_TOKEN_POINTS = 40
BindingSet = tuple[Binding, ...]


@dataclass(frozen=True)
class SubstitutionMotion:
    """Validated geometry and timing policy shared by every renderer."""

    curve_distance_ratio: float = 0.06
    curve_min_bend: float = 6.0
    curve_max_bend: float = 18.0
    fan_spacing: float = 1.5
    overlap_padding: float = 6.0
    stroke_width: float = 1.35
    target_stroke_width: float = 2.2
    target_glow_start: float = 0.72
    target_glow_exit_fraction: float = 1 / 3
    route_opacity: float = 0.68
    source_opacity: float = 0.82
    source_anchor_ratio: float = 0.0
    materialize_scale_start: float = 0.0
    materialize_move_start: float = 0.55
    fanout_split_start_ratio: float = 0.12
    fanout_split_end_ratio: float = 0.65
    arrow_length_ratio: float = 0.06
    arrow_min_length: float = 4.0
    arrow_max_length: float = 8.5
    arrow_width_ratio: float = 0.52
    arrow_reveal_start: float = 0.72
    #: How strongly the hop a value ALREADY made is drawn beside the hop it is
    #: making now. History, so it is dimmer than the live route and is drawn
    #: whole rather than running: what it says is where the value came in
    #: from, not that anything is happening there again.
    trail_opacity: float = 0.42
    #: How strongly the value is drawn where it stood before this frame. The
    #: hop's own origin has to be ON SCREEN, because an arrow reaching in from
    #: a point holding nothing reads as coming from nowhere.
    trail_ghost_opacity: float = 0.3
    enter_fraction: float = 0.5
    exit_fraction: float = 1 / 3
    #: How long each binding waits behind the one before it, as a fraction of
    #: the span one binding takes. A rule binds its variables in the order they
    #: are read, so drawing them on one beat says they happened at once when
    #: what happened was a sequence: `(f3 + 1)` fed four values into an
    #: equation body on a single frame and read as one flash rather than as
    #: anything propagating [reported 2026-09-04]. 0 restores the one beat.
    arrival_stagger: float = 0.28
    path_samples: int = 12

    def __post_init__(self) -> None:
        positive = (
            "curve_max_bend",
            "stroke_width",
            "target_stroke_width",
            "target_glow_exit_fraction",
            "arrow_max_length",
            "arrow_width_ratio",
            "enter_fraction",
            "exit_fraction",
        )
        nonnegative = (
            "curve_distance_ratio",
            "curve_min_bend",
            "fan_spacing",
            "overlap_padding",
            "source_anchor_ratio",
            "materialize_scale_start",
            "materialize_move_start",
            "fanout_split_start_ratio",
            "fanout_split_end_ratio",
            "arrow_length_ratio",
            "arrow_min_length",
        )
        for name in (
            *positive,
            *nonnegative,
            "route_opacity",
            "source_opacity",
            "arrow_reveal_start",
            "target_glow_start",
            "trail_opacity",
            "trail_ghost_opacity",
            "arrival_stagger",
        ):
            value = getattr(self, name)
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
            ):
                raise ValueError(f"{name} must be a finite number")
            if name in positive and value <= 0:
                raise ValueError(f"{name} must be greater than 0")
            if name in nonnegative and value < 0:
                raise ValueError(f"{name} must be non-negative")
        if self.curve_min_bend > self.curve_max_bend:
            raise ValueError("curve_min_bend must not exceed curve_max_bend")
        if self.arrow_min_length > self.arrow_max_length:
            raise ValueError("arrow_min_length must not exceed arrow_max_length")
        for name in (
            "route_opacity",
            "source_opacity",
            "source_anchor_ratio",
            "materialize_scale_start",
            "trail_opacity",
            "trail_ghost_opacity",
            "arrival_stagger",
        ):
            if not 0 <= getattr(self, name) <= 1:
                raise ValueError(f"{name} must be from 0 through 1")
        for name in (
            "arrow_reveal_start",
            "target_glow_start",
            "materialize_move_start",
        ):
            if not 0 <= getattr(self, name) < 1:
                raise ValueError(f"{name} must be at least 0 and less than 1")
        if self.fanout_split_start_ratio >= self.fanout_split_end_ratio:
            raise ValueError(
                "fanout_split_start_ratio must be less than fanout_split_end_ratio"
            )
        for name in ("enter_fraction", "exit_fraction", "target_glow_exit_fraction"):
            if getattr(self, name) > 1:
                raise ValueError(f"{name} must be at most 1")
        if (
            isinstance(self.path_samples, bool)
            or not isinstance(self.path_samples, int)
            or self.path_samples < 2
        ):
            raise ValueError("path_samples must be an integer of at least 2")

    def to_json(self) -> dict[str, float | int]:
        """Return the browser spelling of this validated policy."""
        return {
            "curveDistanceRatio": self.curve_distance_ratio,
            "curveMinBend": self.curve_min_bend,
            "curveMaxBend": self.curve_max_bend,
            "fanSpacing": self.fan_spacing,
            "overlapPadding": self.overlap_padding,
            "strokeWidth": self.stroke_width,
            "targetStrokeWidth": self.target_stroke_width,
            "targetGlowStart": self.target_glow_start,
            "targetGlowExitFraction": self.target_glow_exit_fraction,
            "routeOpacity": self.route_opacity,
            "sourceOpacity": self.source_opacity,
            "sourceAnchorRatio": self.source_anchor_ratio,
            "materializeScaleStart": self.materialize_scale_start,
            "materializeMoveStart": self.materialize_move_start,
            "fanoutSplitStartRatio": self.fanout_split_start_ratio,
            "fanoutSplitEndRatio": self.fanout_split_end_ratio,
            "arrowLengthRatio": self.arrow_length_ratio,
            "arrowMinLength": self.arrow_min_length,
            "arrowMaxLength": self.arrow_max_length,
            "arrowWidthRatio": self.arrow_width_ratio,
            "arrowRevealStart": self.arrow_reveal_start,
            "trailOpacity": self.trail_opacity,
            "trailGhostOpacity": self.trail_ghost_opacity,
            "enterFraction": self.enter_fraction,
            "exitFraction": self.exit_fraction,
            "arrivalStagger": self.arrival_stagger,
            "pathSamples": self.path_samples,
        }


DEFAULT_SUBSTITUTION_MOTION = SubstitutionMotion()


def require_substitution_motion(value: Any) -> SubstitutionMotion:
    """Return a motion policy or fail at the public API boundary."""
    if not isinstance(value, SubstitutionMotion):
        raise TypeError(
            "substitution_motion must be a SubstitutionMotion, got "
            f"{type(value).__name__}"
        )
    return value


@dataclass(frozen=True)
class TrailHop:
    """Where a value stood before the rewrite that put it where it is now.

    A binding is not always the first thing that happened to its value. An
    equation's body can leave a value standing inside the next call, and the
    step after takes it from there, so two frames apart the same value moves
    twice. Drawing only the second move says the value appeared where it was
    found; drawing this hop beside it says it was carried, which is what a
    propagation is.

    The point is a position in the frame the earlier hop was DRAWN in, and it
    is only carried here so that the value can be drawn there again, faded.
    The repo retired reading an origin out of an earlier frame precisely
    because the node had moved on by the time the arrow was drawn; a ghost is
    that origin put back rather than pointed at.

    Limitation: only the graph lane fills this. Deciding that two drawings of a
    value are one value needs frame-to-frame reconciliation, which the blocks
    lane does not have -- it pairs glyphs by structural path, so a value that
    moved is a different glyph to it. Tracking the position semantically
    instead was measured and does not replace the reconciliation: over the
    238-program corpus it recovered 22 of the 305 links, because most steps
    move a value without a rule saying so [measured 2026-09-03,
    ai-tmp/probe_semantic_hops.py].
    """

    x: float
    y: float
    value: str
    role: str
    width: float
    scale: float


@dataclass(frozen=True)
class SubstitutionPlacement:
    """One value travelling from its observed origin to one variable hole."""

    variable: str
    value: str
    origin_x: float
    origin_y: float
    target_x: float
    target_y: float
    target_key: str
    origin_width: float
    target_width: float
    bend: float
    fill: str
    progress: float
    opacity: float
    token_opacity: float | None = None
    target_opacity: float = 0.0
    source_key: str = ""
    phase: str = "transfer"
    text_color: str = semantic_glyph_color("symbol")
    #: The value's own semantic role, which is the shape it wears while it
    #: travels. A token drawn as one shape for every value made a `+` cross the
    #: picture as a pill and land back in the diamond it left.
    role: str = "symbol"
    #: How large the trees this value is moving between are drawn.
    scale: float = 1.0
    #: A compound value's own little graph, so what travels is what lands.
    #: None for a single atom, which is drawn as a pill.
    shape: dict[str, Any] | None = None
    #: The hops this value already made to reach the node it is leaving, most
    #: recent last. Empty for a value that was where it was found.
    trail: tuple[TrailHop, ...] = ()


@dataclass(frozen=True)
class _TokenVisual:
    """One rendered token after keyed source copies have visibly separated."""

    value: str
    fill: str
    x: float
    y: float
    width: float
    opacity: float
    text_color: str
    role: str = "symbol"
    scale: float = 1.0
    shape: dict[str, Any] | None = None


def substitution_records(binding_set: BindingSet) -> list[dict[str, Any]]:
    """Return one match's bindings, JSON-ready and without captions."""
    return [
        {
            "variable": f"${name}",
            # Where the value sat in the call, so a renderer can find the node
            # it came from instead of looking for one that happens to carry
            # the same text.
            "path": list(path),
            # Shortened the same way the node that carries it is, so the token
            # and the node it leaves read the same.
            "value": shorten(str(canonical_atom(value))),
            "role": (role := atom_role(value)),
            "glyphColor": semantic_glyph_color(role),
            # A compound value travels as the SUBGRAPH it is rather than as a
            # pill with its source text in it, so what is in flight is what
            # lands. Absent rather than None for a single atom, so a record
            # says nothing where there is nothing to say.
            **(
                {"shape": shape}
                if (shape := _miniature(canonical_atom(value))) is not None
                else {}
            ),
        }
        for name, value, path in binding_set
    ]


#: How wide a travelling subgraph is drawn, against the pill a single value
#: gets. Small enough to read as one thing moving, large enough that its own
#: shape is legible: `(S Z)` is two nodes and a line, and at the pill's width
#: they would be six units apart.
_MINIATURE_WIDTH = 88.0
#: And how deep, per level, in the same units.
_MINIATURE_ROW = 26.0


def _miniature(value: Atom) -> dict[str, Any] | None:
    """A compound value as the little graph it is, or None if it is one atom.

    A token carrying `(S Z)` was a pill with the text `(S Z)` written in it,
    and what landed was two nodes joined by a line, so the thing that travelled
    was not the thing that arrived [reported 2026-09-04]. It is laid out by the
    same reader the drawing uses and then scaled into the token's own box, so
    what is in flight IS the subgraph that lands.

    Its own scale rather than the drawing's, because a token has to stay one
    readable thing while it crosses a picture. Only the SHAPE is borrowed:
    positions are centred on the token and levels are set a fixed step apart.
    """
    from .color import node_role
    from .layout import ROW, display_text, layout, node_width
    from .model import atom_to_graph

    if not isinstance(value, Expression) or not value.children:
        return None
    graph = atom_to_graph([value])
    layout(graph)
    nodes = list(graph.nodes.values())
    if len(nodes) < 2:
        return None
    left = min(node.x - node_width(node) / 2 for node in nodes)
    right = max(node.x + node_width(node) / 2 for node in nodes)
    across = _MINIATURE_WIDTH / max(1.0, right - left)
    middle = (left + right) / 2
    levels = [node.y for node in nodes]
    deepest = (max(levels) - min(levels)) / ROW
    top = min(levels)
    index = {node.id: position for position, node in enumerate(nodes)}
    return {
        "nodes": [
            {
                "x": (node.x - middle) * across,
                "y": ((node.y - top) / ROW - deepest / 2) * _MINIATURE_ROW,
                "w": max(10.0, node_width(node) * across),
                "text": display_text(node),
                "role": node_role(node),
            }
            for node in nodes
        ],
        "edges": [
            [index[node.id], index[child]]
            for node in nodes
            for child in graph.children_of(node.id)
            if child in index
        ],
        "height": (deepest + 1) * _MINIATURE_ROW,
    }


def _holes_of(
    group: Mapping[str, Any],
    binding: Mapping[str, Any],
    current_nodes: Sequence[Mapping[str, Any]],
    target_cell: str,
) -> list[Mapping[str, Any]]:
    """Where one value lands, in the order it lands.

    The run says it: every occurrence of the variable in the equation drawn
    beside the call, in document order. A group with no such account -- one
    built by hand, or a record made before the run carried them -- falls back to
    the nodes whose text is the variable's name, which is what this did before
    and is right wherever nothing renamed anything.
    """
    told = group.get("holes")
    if told is None:
        return [
            node
            for node in current_nodes
            if node.get("text") == binding["variable"]
            and str(node.get("cell") or "") == target_cell
        ]
    inside = {
        tuple(node.get("at") or ()): node
        for node in current_nodes
        if str(node.get("cell") or "") == target_cell
    }
    found: list[Mapping[str, Any]] = []
    for hole in told:
        if hole["variable"] != binding["variable"]:
            continue
        node = inside.get(tuple(hole["path"]))
        if node is not None:
            found.append(node)
    return found


def geometry_records(
    groups: Sequence[Mapping[str, Any]],
    current_nodes: list[dict[str, Any]],
    *,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
    target_fills: dict[str, str] | None = None,
    token_surface: TokenSurface = "graph",
) -> tuple[dict[str, Any], ...]:
    """Route each value from where it sat in the call into the equation's holes.

    A group is one match: ``from`` names the cell holding the call it read, and
    ``into`` the cell holding the equation instance it is filling. Both are
    cells of THIS frame, which is what makes the arrow readable: the call and
    the equation are drawn side by side, so a viewer can see the value leave a
    form that is there. Reading the origin out of an earlier frame put every
    token at a coordinate that by then held nothing.

    The two ends are named separately because a position means something
    different in each: at `[1]` the call `(f 1)` has the `1` and the instance
    `(= (f $a) (* $a $a))` has `(f $a)`. And they are named per group rather
    than once for the frame, because `(coin)` matches `(= (coin) Heads)` and
    `(= (coin) Tails)` at the same time and each context belongs to one of
    them.

    A hole outside the group's own cell is not a destination however it is
    spelled. Without that, every node whose text matched the variable was a
    target, and a program whose equations share variable names fired a token
    into each of them: on `ch05/06-specializecyclic.metta`, whose five
    equations all bind `$a` and `$b`, 79 of 100 tokens flew into stored
    equations that are drawn receded precisely because they are not what is
    happening.
    """
    if token_surface not in ("graph", "blocks"):
        raise ValueError(f"unknown token surface {token_surface!r}")
    records: list[dict[str, Any]] = []
    for group in groups:
        origin_cell = str(group["from"])
        target_cell = str(group["into"])
        for binding in group["bindings"]:
            # Where this value LANDS, said by the run: `holes` is every
            # occurrence of the variable in the equation, in the order the
            # equation is written. Looked up by POSITION, the way the origin
            # below is, rather than found by matching a node's text against the
            # variable's name -- which read the picture instead of the run and
            # returned the holes in painting order, so a value filled them in
            # whatever order the boxes happened to be laid out in rather than
            # from the top down [reported 2026-09-06].
            targets = _holes_of(group, binding, current_nodes, target_cell)
            # A value comes from WHERE IT SAT in the call. Unification is
            # positional, so the binding carries that position and the node is
            # looked up rather than searched for: a node that merely carries
            # the same text is a different value spelled the same way, and an
            # invented point is not a place in the program at all. Both drew an
            # arrow claiming a propagation the run never performed.
            wanted = tuple(binding["path"])
            origin = next(
                (
                    node
                    for node in current_nodes
                    if str(node.get("cell") or "") == origin_cell
                    and tuple(node.get("at") or ()) == wanted
                ),
                None,
            )
            if origin is None:
                continue
            for target_index, target in enumerate(targets):
                # The value PROPAGATES: it fills the first hole from the call,
                # and each hole after that from the hole before it, so an arrow
                # comes out of the place the value has just landed and carries
                # it further down. Drawn as a fan from the call instead, every
                # occurrence was fed from one point at once, which says the
                # value appeared everywhere rather than spreading
                # [reported 2026-09-06, "it needs to start from the top and then
                # it substitutes downwards"].
                came = origin if target_index == 0 else targets[target_index - 1]
                target_key = str(target.get("key", ""))
                origin_x = came["x"]
                origin_y = came["y"]
                target_x = target["x"]
                target_y = target["y"]
                # Use the TypeScript geometry builder's bounded-coordinate
                # arithmetic. hypot's compensated rounding differed by one ULP
                # after identity-preserving nested rewrites moved the endpoints.
                dx, dy = target_x - origin_x, target_y - origin_y
                distance = math.sqrt(dx * dx + dy * dy)
                direction = -1 if target_x < origin_x else 1
                # No fan. Each hop has its own two ends now, and spreading them
                # apart was what kept several arrows from one point readable.
                spread = 0.0
                records.append(
                    {
                        **binding,
                        # The cell the value came OUT of, which is what says
                        # two bindings in different frames are about the same
                        # call rather than about two heads that share a name.
                        "cell": origin_cell,
                        "originX": origin_x,
                        "originY": origin_y,
                        "targetX": target_x,
                        "targetY": target_y,
                        "targetKey": target_key,
                        "sourceKey": str(came.get("key", "")),
                        # The token is drawn at the size of the trees it moves
                        # between. Without this it was drawn at full size while
                        # the graph around it was scaled to fit its box, so on a
                        # program drawn at 0.35 a binding was nearly three times
                        # the height of the nodes it was travelling between.
                        "scale": float(target.get("scale", came.get("scale", 1.0))),
                        "originWidth": float(
                            came.get(
                                "width", max(28, len(binding["value"]) * 7.44 + 14)
                            )
                        ),
                        "targetWidth": float(
                            target.get(
                                "width", max(26, len(binding["variable"]) * 10 + 10)
                            )
                        ),
                        "bend": direction
                        * min(
                            motion.curve_max_bend,
                            motion.curve_min_bend
                            + distance * motion.curve_distance_ratio,
                        )
                        + spread,
                        "fill": (
                            target_fills.get(target_key)
                            if target_fills is not None and target_key in target_fills
                            else came.get("fill", origin.get("fill", "#58a6ff"))
                        ),
                        "textColor": semantic_token_text_color(
                            binding["role"], token_surface
                        ),
                        # What a compound value looks like, so what travels is
                        # what lands. Absent for a single atom, which is a pill.
                        **(
                            {"shape": binding["shape"]}
                            if binding.get("shape") is not None
                            else {}
                        ),
                    }
                )
    return tuple(records)


def interpolate_substitutions(
    first: tuple[dict[str, Any], ...],
    second: tuple[dict[str, Any], ...],
    amount: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
    *,
    morph_source: bool = False,
) -> tuple[SubstitutionPlacement, ...]:
    """Move values into holes, then hand tokens to materialized keyed atoms."""

    def identity(record: dict[str, Any]) -> tuple[str, ...]:
        return tuple(
            str(record.get(name, ""))
            for name in ("variable", "value", "sourceKey", "targetKey")
        )

    first_by_id = {identity(record): record for record in first}
    second_by_id = {identity(record): record for record in second}
    order = list(dict.fromkeys((*first_by_id, *second_by_id)))
    # A record that is present but says nothing is a transfer, which is the
    # reading the branches below take; only an absent one has no phase at all.
    def phase_of(table: dict[Any, dict[str, Any]], rid: Any) -> str:
        return str(table[rid].get("phase", "transfer")) if rid in table else ""

    # The bindings starting their journey on this frame, in the order the rule
    # reads them, so each can run behind the one before it. A binding already
    # in flight is not part of the sequence: it has arrived and holds.
    setting_out = [
        record_id
        for record_id in order
        if phase_of(second_by_id, record_id) == "transfer"
        and phase_of(first_by_id, record_id) != "transfer"
    ]
    # Precedence scheduling: a copy leaves only after its source receives the
    # value. Unrelated sources retain arrival_stagger. Time/space: O(routes).
    def endpoint(record, key):
        return (record["variable"], record["value"], key)

    records = {rid: second_by_id.get(rid) or first_by_id[rid] for rid in order}
    by_target = {
        endpoint(record, record["targetKey"]): rid
        for rid, record in records.items() if record.get("targetKey")
    }
    predecessor = {}
    for rid, record in records.items():
        parent = by_target.get(endpoint(record, record.get("sourceKey", "")))
        if parent is not None and parent != rid:
            predecessor[rid] = parent
    pending = set(setting_out)
    starts = {rid: index * motion.arrival_stagger for index, rid in enumerate(setting_out)}
    children = {}
    ready = []
    for rid in setting_out:
        parent = predecessor.get(rid)
        if parent not in pending:
            ready.append(rid)
        else:
            children.setdefault(parent, []).append(rid)
    duration = 1.0
    for rid in ready:
        finish = starts[rid] + 1
        duration = max(duration, finish)
        for child in children.get(rid, ()):
            starts[child] = max(starts[child], finish)
            ready.append(child)
    if len(ready) != len(setting_out):
        raise ValueError("cyclic substitution routes cannot propagate a value")
    span = 1.0 / duration
    starts = {rid: start * span for rid, start in starts.items()}
    placements: list[SubstitutionPlacement] = []
    for record_id in order:
        before = first_by_id.get(record_id)
        after = second_by_id.get(record_id)
        record = after or before
        assert record is not None
        before_phase = str(before.get("phase", "transfer")) if before else ""
        after_phase = str(after.get("phase", "transfer")) if after else ""
        # This binding's own clock. One that waits its turn has not started
        # when the frame does and has finished before the frame ends.
        began = starts.get(record_id)
        local = (
            amount
            if began is None
            else min(1.0, max(0.0, (amount - began) / span))
        )
        if after_phase == "source":
            progress = 0.0
            route_opacity = 0.0
            token_opacity = (
                0.0 if record_id in predecessor else
                1.0 if before_phase == "source" else 0.0 if morph_source else amount
            )
            target_opacity = 0.0
        elif after_phase == "transfer":
            continuing = before_phase == "transfer"
            progress = 1.0 if continuing else local
            route_opacity = (
                1.0 if continuing else min(1.0, local / motion.enter_fraction)
            )
            # Full brightness only where there is something for the token to
            # be continuous WITH. A token already travelling is one. A token
            # the source phase drew is one too, but only in a lane that drew
            # the source AS a token: the blocks lane brightens the block
            # instead, so a token there starting at full brightness sat on the
            # glyph it came from for the whole first beat of its journey
            # [reported 2026-09-04].
            token_opacity = (
                1.0
                if before_phase == "transfer"
                or (morph_source and before_phase == "source" and record_id not in predecessor)
                else route_opacity
                * (motion.source_opacity + (1 - motion.source_opacity) * progress)
            )
            target_opacity = min(
                1.0,
                max(0.0, progress - motion.target_glow_start)
                / (1 - motion.target_glow_start),
            )
        elif before_phase == "transfer":
            progress = 1.0
            route_opacity = max(0.0, 1.0 - amount / motion.exit_fraction)
            token_opacity = max(0.0, 1.0 - amount)
            target_opacity = max(0.0, 1.0 - amount / motion.target_glow_exit_fraction)
        else:
            progress = 0.0
            route_opacity = 0.0
            token_opacity = max(0.0, 1.0 - amount)
            target_opacity = 0.0
        if max(route_opacity, token_opacity, target_opacity) <= 0.02:
            continue
        placements.append(
            SubstitutionPlacement(
                variable=record["variable"],
                value=record["value"],
                shape=record.get("shape"),
                origin_x=float(record["originX"]),
                origin_y=float(record["originY"]),
                target_x=float(record["targetX"]),
                target_y=float(record["targetY"]),
                scale=float(record.get("scale", 1.0)) or 1.0,
                target_key=str(record.get("targetKey", "")),
                origin_width=float(record.get("originWidth", 28)),
                target_width=float(record.get("targetWidth", 26)),
                bend=float(record["bend"]),
                fill=str(record["fill"]),
                progress=progress,
                opacity=route_opacity,
                token_opacity=token_opacity,
                target_opacity=target_opacity,
                source_key=str(record.get("sourceKey", "")),
                phase=after_phase or before_phase or "transfer",
                text_color=str(
                    record.get("textColor", semantic_glyph_color("symbol"))
                ),
                role=str(record.get("role", "symbol")),
                trail=tuple(
                    TrailHop(
                        float(hop["x"]),
                        float(hop["y"]),
                        str(hop["value"]),
                        str(hop.get("role", "symbol")),
                        float(hop.get("width", 28.0)),
                        float(hop.get("scale", 1.0)) or 1.0,
                    )
                    for hop in record.get("trail", ())
                ),
            )
        )
    return tuple(placements)


def outgoing_substitution_targets(
    first: tuple[dict[str, Any], ...],
    second: tuple[dict[str, Any], ...],
) -> dict[str, str]:
    """Map target keys to obsolete variable labels during materialization."""
    if second:
        return {}
    return {
        str(record.get("targetKey", "")): str(record.get("variable", ""))
        for record in first
        if record.get("targetKey")
    }


def _fanout_tokens(
    placements: list[_TokenVisual],
    source_groups: list[tuple[str, float, float, str]],
    motion: SubstitutionMotion,
) -> tuple[_TokenVisual, ...]:
    """Keep one source token until destination paths visibly fan apart."""
    grouped: dict[tuple[str, float, float, str], list[_TokenVisual]] = {}
    for group, placement in zip(source_groups, placements, strict=True):
        grouped.setdefault(group, []).append(placement)
    output: list[_TokenVisual] = []
    for group, items in grouped.items():
        if len(items) == 1:
            if items[0].opacity > 0.02:
                output.append(items[0])
            continue
        separation = max(
            math.hypot(first.x - second.x, first.y - second.y)
            for index, first in enumerate(items)
            for second in items[index + 1 :]
        )
        token_width = max(item.width for item in items)
        separation_ratio = separation / max(1.0, token_width)
        linear_split = min(
            1.0,
            max(
                0.0,
                (separation_ratio - motion.fanout_split_start_ratio)
                / (motion.fanout_split_end_ratio - motion.fanout_split_start_ratio),
            ),
        )
        split = linear_split * linear_split * (3 - 2 * linear_split)
        shared_opacity = max(item.opacity for item in items) * (1 - split)
        if shared_opacity > 0.02:
            output.append(
                _TokenVisual(
                    value=items[0].value,
                    fill=items[0].fill,
                    x=group[1],
                    y=group[2],
                    width=token_width,
                    opacity=shared_opacity,
                    text_color=items[0].text_color,
                    role=items[0].role,
                    scale=items[0].scale,
                    shape=items[0].shape,
                )
            )
        output.extend(
            _TokenVisual(
                value=item.value,
                fill=item.fill,
                x=item.x,
                y=item.y,
                width=item.width,
                opacity=item.opacity * split,
                text_color=item.text_color,
                # The value's own shape, and its own little graph where it has
                # one. Dropping the role here drew a fanned-out copy as a
                # generic pill while the shared token before it wore the
                # value's shape, so one value changed shape as it split.
                role=item.role,
                scale=item.scale,
                shape=item.shape,
            )
            for item in items
            if item.opacity * split > 0.02
        )
    return tuple(output)


def token_opacity_of(placement: SubstitutionPlacement) -> float:
    """How strongly one travelling value is drawn."""
    return (
        placement.opacity
        if placement.token_opacity is None
        else placement.token_opacity
    )


def trail_arc(
    hop: TrailHop, to_x: float, to_y: float, bend: float
) -> tuple[float, float, float]:
    """The control point of one already-made hop, and its length.

    Bent AGAINST the live route, so the two arcs read as one path that changes
    direction rather than two parallel strokes: the value came in along the
    first and leaves along the second, which is the bounce the pair is drawn
    to show.
    """
    dx = to_x - hop.x
    dy = to_y - hop.y
    distance = max(1.0, math.hypot(dx, dy))
    return (
        (hop.x + to_x) / 2 - (-dy / distance) * bend,
        (hop.y + to_y) / 2 - (dx / distance) * bend,
        distance,
    )


def _token_body(
    token: _TokenVisual, font_size: float, font_family: str, font_weight: int
) -> str:
    """What a travelling value looks like: a pill, or the graph it is.

    A compound value carried its SOURCE TEXT across the picture in a pill and
    then landed as several nodes joined by lines, so the thing that travelled
    was not the thing that arrived [reported 2026-09-04]. One atom is still a
    pill, because one atom is what a pill is.
    """
    glyph = (
        f'<text x="0" y="0" font-size="{font_size * token.scale:.3f}" '
        f'fill="{html.escape(token.text_color, quote=True)}" '
        'text-anchor="middle" dominant-baseline="central" '
        f'font-family="{html.escape(font_family, quote=True)}" '
        f'font-weight="{font_weight}">'
        f"{html.escape(token.value)}</text>"
    )
    if not token.shape:
        return (
            f'<polygon points="'
            f"{points_attr(sample_shape(token.role, token.width, _TOKEN_POINTS, token.scale))}\" "
            f'fill="{html.escape(token.fill, quote=True)}" '
            'stroke="#d29922" stroke-width="0.8"/>' + glyph
        )
    parts: list[str] = []
    places = token.shape["nodes"]
    scale = token.scale
    # The lines first, so a node sits over the line reaching it.
    for left, right in token.shape["edges"]:
        start, end = places[left], places[right]
        parts.append(
            f'<line x1="{start["x"] * scale:.3f}" y1="{start["y"] * scale:.3f}" '
            f'x2="{end["x"] * scale:.3f}" y2="{end["y"] * scale:.3f}" '
            'stroke="#d29922" stroke-width="1" opacity="0.8"/>'
        )
    for place in places:
        parts.append(
            f'<g transform="translate({place["x"] * scale:.3f} {place["y"] * scale:.3f})">'
            f'<polygon points="'
            f"{points_attr(sample_shape(place['role'], place['w'], _TOKEN_POINTS, scale))}\" "
            f'fill="{html.escape(token.fill, quote=True)}" '
            'stroke="#d29922" stroke-width="0.8"/>'
            f'<text x="0" y="0" font-size="{font_size * scale * 0.72:.3f}" '
            f'fill="{html.escape(token.text_color, quote=True)}" '
            'text-anchor="middle" dominant-baseline="central" '
            f'font-family="{html.escape(font_family, quote=True)}" '
            f'font-weight="{font_weight}">'
            f"{html.escape(str(place['text']))}</text></g>"
        )
    return "".join(parts)


def substitution_overlay_svg(
    placements: tuple[SubstitutionPlacement, ...],
    *,
    font_size: float = 12,
    font_family: str = "ui-monospace,monospace",
    font_weight: int = 650,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> str:
    """Draw boundary-clipped curved routes and one moving value per target."""
    if not placements:
        return ""
    output = ['<g class="mg-substitutions" aria-label="substitution motion">']
    ghost_visuals: list[_TokenVisual] = []
    token_visuals: list[_TokenVisual] = []
    token_groups: list[tuple[str, float, float, str]] = []
    for placement in placements:
        dx = placement.target_x - placement.origin_x
        dy = placement.target_y - placement.origin_y
        distance = max(1.0, (dx * dx + dy * dy) ** 0.5)
        overlap_limit = (
            max(placement.origin_width / 2, 11)
            + max(placement.target_width / 2, 11)
            + motion.overlap_padding
        )
        perpendicular_x = -dy / distance
        perpendicular_y = dx / distance
        control_x = (
            placement.origin_x + placement.target_x
        ) / 2 + perpendicular_x * placement.bend
        control_y = (
            placement.origin_y + placement.target_y
        ) / 2 + perpendicular_y * placement.bend
        start_dx = control_x - placement.origin_x
        start_dy = control_y - placement.origin_y
        start_length = max(1.0, math.hypot(start_dx, start_dy))
        end_dx = placement.target_x - control_x
        end_dy = placement.target_y - control_y
        end_length = max(1.0, math.hypot(end_dx, end_dy))
        start_unit_x = start_dx / start_length
        start_unit_y = start_dy / start_length
        end_unit_x = end_dx / end_length
        end_unit_y = end_dy / end_length
        source_rx = max(14.0, placement.origin_width / 2)
        source_radius = 1 / math.sqrt(
            (start_unit_x / source_rx) ** 2 + (start_unit_y / 11) ** 2
        )
        start_x = (
            placement.origin_x
            + start_unit_x * source_radius * motion.source_anchor_ratio
        )
        start_y = (
            placement.origin_y
            + start_unit_y * source_radius * motion.source_anchor_ratio
        )
        target_rx = max(13.0, placement.target_width / 2)
        target_radius = 1 / math.sqrt(
            (end_unit_x / target_rx) ** 2 + (end_unit_y / 11) ** 2
        )
        end_x = placement.target_x - end_unit_x * target_radius
        end_y = placement.target_y - end_unit_y * target_radius
        route_length = 0.0
        previous_x, previous_y = start_x, start_y
        for sample in range(1, motion.path_samples + 1):
            amount = sample / motion.path_samples
            inverse_amount = 1 - amount
            route_x = (
                inverse_amount * inverse_amount * start_x
                + 2 * inverse_amount * amount * control_x
                + amount * amount * end_x
            )
            route_y = (
                inverse_amount * inverse_amount * start_y
                + 2 * inverse_amount * amount * control_y
                + amount * amount * end_y
            )
            route_length += math.hypot(route_x - previous_x, route_y - previous_y)
            previous_x, previous_y = route_x, route_y
        head_size = min(
            motion.arrow_max_length,
            max(
                motion.arrow_min_length,
                route_length * motion.arrow_length_ratio,
            ),
        )
        head_half_width = head_size * motion.arrow_width_ratio
        head_base_x = end_x - end_unit_x * head_size
        head_base_y = end_y - end_unit_y * head_size
        head_perpendicular_x = -end_unit_y * head_half_width
        head_perpendicular_y = end_unit_x * head_half_width
        progress = placement.progress
        inverse = 1 - progress
        x = (
            inverse * inverse * placement.origin_x
            + 2 * inverse * progress * control_x
            + progress * progress * placement.target_x
        )
        y = (
            inverse * inverse * placement.origin_y
            + 2 * inverse * progress * control_y
            + progress * progress * placement.target_y
        )
        # Measured unscaled and then scaled as a whole, so the pill, its text
        # and its padding stay in the proportions they were designed in.
        width = placement.scale * max(
            28.0, len(placement.value) * font_size * 0.62 + 14
        )
        route_opacity = placement.opacity * motion.route_opacity
        arrowhead_opacity = route_opacity * min(
            1.0,
            max(
                0.0,
                (progress - motion.arrow_reveal_start)
                / max(1e-9, 1 - motion.arrow_reveal_start),
            ),
        )
        output.append("<g>")
        # The hops before this one, drawn first so the live route sits over
        # them. Each is complete rather than running: it happened in an
        # earlier frame and is here to say where the value came in from.
        trail_opacity = route_opacity * motion.trail_opacity
        for hop in placement.trail:
            hop_control_x, hop_control_y, hop_distance = trail_arc(
                hop, placement.origin_x, placement.origin_y, placement.bend
            )
            if hop_distance <= overlap_limit or trail_opacity <= 0.02:
                continue
            output.append(
                f'<path class="mg-sub-trail" d="M {hop.x:.3f} {hop.y:.3f} Q '
                f'{hop_control_x:.3f} {hop_control_y:.3f} '
                f'{placement.origin_x:.3f} {placement.origin_y:.3f}" fill="none" '
                f'stroke="#f2cc60" stroke-width="{motion.stroke_width:.3f}" '
                f'stroke-linecap="round" stroke-dasharray="3 2.5" '
                f'opacity="{trail_opacity:.3f}"/>'
            )
            ghost_visuals.append(
                _TokenVisual(
                    value=hop.value,
                    fill=placement.fill,
                    x=hop.x,
                    y=hop.y,
                    width=hop.scale * max(28.0, len(hop.value) * font_size * 0.62 + 14),
                    opacity=token_opacity_of(placement) * motion.trail_ghost_opacity,
                    text_color=placement.text_color,
                    role=hop.role,
                    scale=hop.scale,
                )
            )
        if distance > overlap_limit and route_opacity > 0.02:
            output.append(
                f'<path class="mg-sub-arrow" d="M {start_x:.3f} {start_y:.3f} Q '
                f'{control_x:.3f} {control_y:.3f} {end_x:.3f} {end_y:.3f}" '
                f'fill="none" stroke="#f2cc60" stroke-width="{motion.stroke_width:.3f}" '
                f'stroke-linecap="round" opacity="{route_opacity:.3f}" pathLength="1" '
                f'stroke-dasharray="1" stroke-dashoffset="{1 - progress:.3f}"/>'
                f'<polygon class="mg-sub-arrowhead" points="{end_x:.3f},{end_y:.3f} '
                f"{head_base_x + head_perpendicular_x:.3f},"
                f"{head_base_y + head_perpendicular_y:.3f} "
                f"{head_base_x - head_perpendicular_x:.3f},"
                f'{head_base_y - head_perpendicular_y:.3f}" fill="#f2cc60" '
                f'opacity="{arrowhead_opacity:.3f}"/>'
            )
        token_visuals.append(
            _TokenVisual(
                value=placement.value,
                fill=placement.fill,
                x=x,
                y=y,
                width=width,
                opacity=token_opacity_of(placement),
                text_color=placement.text_color,
                role=placement.role,
                scale=placement.scale,
                shape=placement.shape,
            )
        )
        token_groups.append(
            (
                placement.source_key,
                placement.origin_x,
                placement.origin_y,
                placement.value,
            )
        )
        output.append("</g>")
    for token in (*ghost_visuals, *_fanout_tokens(token_visuals, token_groups, motion)):
        output.append(
            f'<g class="mg-sub-token" transform="translate({token.x:.3f} {token.y:.3f})" '
            f'opacity="{token.opacity:.3f}">'
            + _token_body(token, font_size, font_family, font_weight)
            + "</g>"
        )
    output.append("</g>")
    return "".join(output)


#: The browser spelling of `interpolate_substitutions` and `_fanout_tokens`,
#: emitted into BOTH shipped scripts. The player runs in its own document and
#: the editor in another, so neither can import the other's function; they can
#: share the text they are built from, which is stronger than pinning two
#: copies against each other with a test. Substituted for the marker
#: `__PETTAGRAPHER_SUBSTITUTION_MOTION__`, the way the OKLab helpers are.
#:
#: ``morphSource`` is whether a source token that has just appeared is drawn.
#: The graph lane morphs the NODE the value came from into the token, so the
#: token itself starts invisible there; the blocks lane has no such morph and
#: fades the token in.
SUBSTITUTION_SCRIPT = r"""
function interpolateSubstitutions(first, second, amount, motion, morphSource) {
  const identity=(item)=>[item.variable,item.value,item.sourceKey||"",item.targetKey||""].join("\u0000");
  const before=new Map(first.map((item)=>[identity(item),item])),after=new Map(second.map((item)=>[identity(item),item]));
  const order=[...new Set([...before.keys(),...after.keys()])];
  // The bindings starting their journey on this frame, in the order the rule
  // reads them, so each can run behind the one before it. A binding already in
  // flight is not part of the sequence: it has arrived and holds.
  // A record that is present but says nothing is a transfer, which is the
  // reading the branches below take; only an absent one has no phase at all.
  const phaseOf=(table,key)=>table.has(key)?(table.get(key).phase||"transfer"):"";
  const settingOut=order.filter((key)=>phaseOf(after,key)==="transfer"&&phaseOf(before,key)!=="transfer");
  // Same precedence schedule as the offline renderer: one incoming hop must
  // arrive before any copies leave its destination. Time/space: O(routes).
  const endpoint=(item,key)=>JSON.stringify([item.variable,item.value,key]);
  const records=new Map(order.map((key)=>[key,after.get(key)||before.get(key)]));
  const byTarget=new Map([...records].filter(([,item])=>item.targetKey).map(([key,item])=>[endpoint(item,item.targetKey),key]));
  const predecessor=new Map();
  for(const [key,item] of records){const parent=byTarget.get(endpoint(item,item.sourceKey||""));
    if(parent!==undefined&&parent!==key)predecessor.set(key,parent);}
  const pending=new Set(settingOut),starts=new Map(settingOut.map((key,index)=>[key,index*motion.arrivalStagger]));
  const children=new Map(),ready=[];
  for(const key of settingOut){const parent=predecessor.get(key);
    if(!pending.has(parent))ready.push(key);
    else{const next=children.get(parent)||[];next.push(key);children.set(parent,next);}}
  let duration=1;
  for(let i=0;i<ready.length;i++){const key=ready[i],finish=starts.get(key)+1;duration=Math.max(duration,finish);
    for(const child of children.get(key)||[]){starts.set(child,Math.max(starts.get(child),finish));ready.push(child);}}
  if(ready.length!==settingOut.length)throw new RangeError("cyclic substitution routes cannot propagate a value");
  const span=1/duration;
  for(const [key,start] of starts)starts.set(key,start*span);
  const output=[];for(const key of order){const left=before.get(key),right=after.get(key),item=right||left;
    const leftPhase=left?.phase||"",rightPhase=right?.phase||"";let progress,op,tokenOp,targetOp;
    // This binding's own clock. One that waits its turn has not started when
    // the frame does and has finished before the frame ends.
    const began=starts.get(key);
    const local=began===undefined?amount:Math.min(1,Math.max(0,(amount-began)/span));
    if(rightPhase==="source"){progress=0;op=0;tokenOp=predecessor.has(key)?0:leftPhase==="source"?1:morphSource?0:amount;targetOp=0;}
    else if(rightPhase==="transfer"){const continuing=leftPhase==="transfer";progress=continuing?1:local;
      op=continuing?1:Math.min(1,local/motion.enterFraction);
      // Full brightness only where there is something for the token to be
      // continuous WITH: one already travelling, or one the source phase drew
      // as a token, which only a lane that draws a source pill has.
      tokenOp=(leftPhase==="transfer"||(morphSource&&leftPhase==="source"&&!predecessor.has(key)))?1:
        op*(motion.sourceOpacity+(1-motion.sourceOpacity)*progress);
      targetOp=Math.min(1,Math.max(0,progress-motion.targetGlowStart)/(1-motion.targetGlowStart));}
    else if(leftPhase==="transfer"){progress=1;op=Math.max(0,1-amount/motion.exitFraction);tokenOp=Math.max(0,1-amount);
      targetOp=Math.max(0,1-amount/motion.targetGlowExitFraction);}
    else{progress=0;op=0;tokenOp=Math.max(0,1-amount);targetOp=0;}
    if(Math.max(op,tokenOp,targetOp)>0.02)output.push({...item,progress,op,tokenOp,targetOp});}
  return output;
}

// Copies of one value keep ONE token until their routes have visibly fanned
// apart, so a value arriving in four holes does not leave as four pills stacked
// on the same point.
function fanoutTokens(items, motion) {
  const groups=new Map();for(const item of items){const key=JSON.stringify([item.sourceKey||"",item.originX,item.originY,item.value]);
    groups.set(key,[...(groups.get(key)||[]),item]);}
  const output=[];for(const group of groups.values()){if(group.length===1){if(group[0].opacity>0.02)output.push(group[0]);continue;}
    let separation=0;for(let left=0;left<group.length;left++)for(let right=left+1;right<group.length;right++)
      separation=Math.max(separation,Math.hypot(group[left].x-group[right].x,group[left].y-group[right].y));
    const width=Math.max(...group.map((item)=>item.width)),ratio=separation/Math.max(1,width);
    const linear=Math.min(1,Math.max(0,(ratio-motion.fanoutSplitStartRatio)/(motion.fanoutSplitEndRatio-motion.fanoutSplitStartRatio)));
    const split=linear*linear*(3-2*linear),sharedOpacity=Math.max(...group.map((item)=>item.opacity))*(1-split);
    if(sharedOpacity>0.02)output.push({...group[0],x:group[0].originX,y:group[0].originY,width,opacity:sharedOpacity});
    for(const item of group)if(item.opacity*split>0.02)output.push({...item,opacity:item.opacity*split});}
  return output;
}
"""
