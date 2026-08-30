"""Purpose: build MeTTaLingo-compatible graph reduction SVG frames from
completed PeTTa frontiers, including keyed shape morphs and OKLab wire blends.
Guarantees: geometry and interpolation follow ``render.ts`` at upstream
commit ``a9a5e7f0c0db3da26af244ba8dcc4762bae8560a``.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/render.ts; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
"""

from __future__ import annotations

import html
import math
from typing import Any

from .color import CANVAS_BG, lerp_color
from .shapes import sample_shape
from .substitution import (
    DEFAULT_SUBSTITUTION_MOTION,
    SubstitutionMotion,
    interpolate_substitutions,
    substitution_overlay_svg,
)

_SHAPE_POINTS = 40


def _lerp(first: float, second: float, amount: float) -> float:
    return first + (second - first) * amount


def ease(amount: float) -> float:
    return amount**3 * (amount * (amount * 6 - 15) + 10)


def prepare_frame(frame: dict[str, Any]) -> dict[str, Any]:
    slots = []
    for node in frame["nodes"]:
        points = sample_shape(node["role"], node["width"], _SHAPE_POINTS)
        slots.append(
            {
                **node,
                "points": points,
                "radius": max(math.hypot(x, y) for x, y in points),
            }
        )
    return {
        **frame,
        "substitutions": tuple(frame.get("substitutions", ())),
        "slots": slots,
    }


def _single(slot: dict[str, Any], opacity: float) -> dict[str, Any]:
    return {
        "key": slot["key"],
        "x": slot["x"],
        "y": slot["y"],
        "opacity": opacity,
        "points": slot["points"],
        "fill": slot["fill"],
        "fillOpacity": 0 if slot["hollow"] else 1,
        "texts": [{"text": slot["text"], "color": slot["textColor"], "opacity": 1}],
        "active": slot["active"],
        "control": slot["control"],
        "label": slot["label"],
        "labelOpacity": opacity,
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
    first: dict[str, Any], second: dict[str, Any], amount: float
) -> dict[str, Any]:
    x, y = _arc(first, second, amount)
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
        "fill": lerp_color(first["fill"], second["fill"], amount),
        "fillOpacity": _lerp(
            0 if first["hollow"] else 1, 0 if second["hollow"] else 1, amount
        ),
        "texts": texts,
        "active": first["active"] if amount < 0.5 else second["active"],
        "control": first["control"] if amount < 0.5 else second["control"],
        "label": second["label"],
        "labelOpacity": amount if second["label"] else 0,
    }


def _ancestor(key: str, targets: dict[str, dict[str, Any]]) -> dict[str, Any] | None:
    current = key
    while "." in current:
        current = current.rsplit(".", 1)[0]
        if current in targets:
            return targets[current]
    return None


def _collapse(
    slot: dict[str, Any], target: dict[str, Any], amount: float
) -> dict[str, Any]:
    distance = math.hypot(slot["x"] - target["x"], slot["y"] - target["y"])
    if distance < slot["radius"] + target["radius"]:
        placement = _single(slot, 1 - amount)
        placement.update(
            active=False, control=slot["control"], label="", labelOpacity=0
        )
        return placement
    x = _lerp(slot["x"], target["x"], amount)
    y = _lerp(slot["y"], target["y"], amount)
    merge = max(
        0.0,
        min(1.0, 1 - ((1 - amount) * distance) / (slot["radius"] + target["radius"])),
    )
    points = (
        slot["points"]
        if merge <= 0
        else [
            (
                _lerp(source[0], destination[0], merge),
                _lerp(source[1], destination[1], merge),
            )
            for source, destination in zip(slot["points"], target["points"])
        ]
    )
    return {
        "key": slot["key"],
        "x": x,
        "y": y,
        "opacity": 1 if merge < 0.7 else (1 - merge) / 0.3,
        "points": points,
        "fill": lerp_color(slot["fill"], target["fill"], merge),
        "fillOpacity": 0 if slot["hollow"] else 1,
        "texts": [{"text": slot["text"], "color": slot["textColor"], "opacity": 1}],
        "active": False,
        "control": slot["control"],
        "label": "",
        "labelOpacity": 0,
        "merging": merge > 0.001,
    }


def interpolate(
    first: dict[str, Any],
    second: dict[str, Any],
    amount: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> dict[str, Any]:
    first_by_key = {slot["key"]: slot for slot in first["slots"]}
    second_by_key = {slot["key"]: slot for slot in second["slots"]}
    used: set[str] = set()
    matches: dict[str, dict[str, Any]] = {}
    for slot in second["slots"]:
        previous = first_by_key.get(slot["key"])
        if previous is not None and not (previous["leaf"] and not slot["leaf"]):
            matches[slot["key"]] = previous
            used.add(previous["key"])
    by_second: dict[str, dict[str, Any]] = {}
    by_first: dict[str, dict[str, Any]] = {}
    nodes = []
    for slot in second["slots"]:
        previous = matches.get(slot["key"])
        placement = (
            _morph(previous, slot, amount)
            if previous is not None
            else _single(slot, amount)
        )
        by_second[slot["key"]] = placement
        if previous is not None:
            by_first[previous["key"]] = placement
        nodes.append(placement)
    for slot in first["slots"]:
        if slot["key"] in used:
            continue
        target = second_by_key.get(slot["key"]) or _ancestor(slot["key"], second_by_key)
        placement = (
            _collapse(slot, target, amount)
            if target is not None
            else _single(slot, 1 - amount)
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
            1 if edge["key"] in first_edges else amount,
        )
    for edge in first["edges"]:
        if edge["key"] not in second_edges:
            push(edge, by_first.get(edge["a"]), by_first.get(edge["b"]), 1 - amount)
    viewport = {
        key: _lerp(first["viewport"][key], second["viewport"][key], amount)
        for key in ("panX", "panY", "scale")
    }
    return {
        "nodes": [node for node in nodes if node["opacity"] > 0.02],
        "edges": edges,
        "viewport": viewport,
        "substitutions": interpolate_substitutions(
            first["substitutions"],
            second["substitutions"],
            amount,
            motion,
        ),
    }


def _number(value: float) -> str:
    rounded = round(value, 3)
    return str(int(rounded)) if rounded == int(rounded) else str(rounded)


def _points(points: list[tuple[float, float]]) -> str:
    return " ".join(f"{_number(x)},{_number(y)}" for x, y in points)


def graph_frame_svg(
    frame: dict[str, Any],
    width: int,
    height: int,
    background: str = CANVAS_BG,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> str:
    viewport = frame["viewport"]
    transform = f"translate({_number(viewport['panX'])} {_number(viewport['panY'])}) scale({_number(viewport['scale'])})"
    output = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 800 440">',
        f'<rect width="800" height="440" fill="{background}"/>',
        f'<g transform="{transform}">',
    ]
    for edge in frame["edges"]:
        if not edge["colorA"]:
            output.append(
                f'<line x1="{_number(edge["x1"])}" y1="{_number(edge["y1"])}" x2="{_number(edge["x2"])}" y2="{_number(edge["y2"])}" stroke="#ffa657" stroke-width="1" stroke-dasharray="3 4" opacity="{_number(edge["opacity"] * 0.45)}"/>'
            )
            continue
        for index in range(8):
            start = index / 8
            end = (index + 1) / 8
            output.append(
                f'<line x1="{_number(_lerp(edge["x1"], edge["x2"], start))}" y1="{_number(_lerp(edge["y1"], edge["y2"], start))}" x2="{_number(_lerp(edge["x1"], edge["x2"], end))}" y2="{_number(_lerp(edge["y1"], edge["y2"], end))}" stroke="{lerp_color(edge["colorA"], edge["colorB"], (index + 0.5) / 8)}" stroke-width="1.6" opacity="{_number(edge["opacity"])}"/>'
            )
    substitution_targets = {
        placement.target_key
        for placement in frame.get("substitutions", ())
        if placement.target_key
    }
    for node in frame["nodes"]:
        targeted = node["key"] in substitution_targets
        output.append(
            f'<g transform="translate({_number(node["x"])} {_number(node["y"])})" opacity="{_number(node["opacity"])}">'
        )
        if not node.get("merging", False):
            output.append(
                f'<polygon points="{_points(node["points"])}" fill="{node["fill"]}" fill-opacity="{_number(node["fillOpacity"])}" stroke="{"#f2cc60" if targeted else node["fill"]}" stroke-opacity="{_number(1 if targeted else 1 - node["fillOpacity"] * 0.7)}" stroke-width="{motion.target_stroke_width if targeted else 1.6}"/>'
            )
        for text in node["texts"]:
            output.append(
                f'<text x="0" y="0" font-size="12" fill="{text["color"]}" opacity="{_number(text["opacity"])}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace,monospace">{html.escape(text["text"])}</text>'
            )
        output.append("</g>")
    output.append(
        substitution_overlay_svg(
            frame.get("substitutions", ()),
            motion=motion,
        )
    )
    output.append("</g></svg>")
    return "".join(output)
