"""Purpose: stage collapse results on opposite sides of one fixed join bar.
Guarantees: wait and pass phases keep result keys stable, move every result
primitive across the same barrier, and share a viewport that contains both sides.
[source: https://www.omg.org/spec/UML/ISO/19505-2/PDF; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any, Literal

from .blocks import Primitive, rounded_rect_path
from .color import DARK, ROLE_STYLES

JoinPhase = Literal["join-wait", "join-pass"]

_BAR_HEIGHT = 8.0
_GAP = 10.0
_NODE_HALF_HEIGHT = 11.0


def _fit_nodes(nodes: list[dict[str, Any]]) -> dict[str, float]:
    minimum_x = min(node["x"] - node["width"] / 2 for node in nodes)
    maximum_x = max(node["x"] + node["width"] / 2 for node in nodes)
    minimum_y = min(node["y"] - _NODE_HALF_HEIGHT for node in nodes)
    maximum_y = max(node["y"] + _NODE_HALF_HEIGHT for node in nodes)
    width = max(1.0, maximum_x - minimum_x)
    height = max(1.0, maximum_y - minimum_y)
    scale = min(1.5, 704 / width, 344 / height)
    return {
        "scale": scale,
        "panX": (800 - (minimum_x + maximum_x) * scale) / 2,
        "panY": (440 - (minimum_y + maximum_y) * scale) / 2,
    }


def graph_join_phase(
    frame: dict[str, Any],
    phase: JoinPhase,
) -> dict[str, Any]:
    """Place one completed graph below or above its fixed collapse barrier."""
    if not frame["nodes"]:
        return frame
    result_nodes = [{**node} for node in frame["nodes"]]
    minimum_x = min(node["x"] - node["width"] / 2 for node in result_nodes)
    maximum_x = max(node["x"] + node["width"] / 2 for node in result_nodes)
    minimum_y = min(node["y"] - _NODE_HALF_HEIGHT for node in result_nodes)
    maximum_y = max(node["y"] + _NODE_HALF_HEIGHT for node in result_nodes)
    bar_y = maximum_y + _GAP + _BAR_HEIGHT / 2
    shift = bar_y + _BAR_HEIGHT / 2 + _GAP - minimum_y
    wait_nodes = [{**node, "y": node["y"] + shift} for node in result_nodes]
    shown_nodes = wait_nodes if phase == "join-wait" else result_nodes
    bar = {
        "key": "join:collapse",
        "leaf": True,
        "x": (minimum_x + maximum_x) / 2,
        "y": bar_y,
        "name": "collapse",
        "kind": "symbol",
        "role": "join",
        "width": max(64.0, maximum_x - minimum_x + 20),
        "text": "",
        "fill": ROLE_STYLES["join"].fill,
        "textColor": DARK,
        "border": ROLE_STYLES["join"].border,
        "borderOpacity": ROLE_STYLES["join"].border_opacity,
        "hollow": False,
        "active": True,
        "control": False,
        "label": "",
    }
    union_nodes = [*result_nodes, *wait_nodes, bar]
    return {
        **frame,
        "nodes": [*shown_nodes, bar],
        "viewport": _fit_nodes(union_nodes),
        "joinPhase": phase,
    }


def _shift_primitive(primitive: Primitive, amount: float) -> Primitive:
    if primitive.kind == "path":
        return replace(primitive, ty=primitive.ty + amount)
    return replace(primitive, y=primitive.y + amount)


def block_join_phase(
    primitives: list[Primitive],
    viewbox: tuple[float, float, float, float],
    phase: JoinPhase,
) -> tuple[list[Primitive], tuple[float, float, float, float]]:
    """Place one completed block tree below or above a full-width join bar."""
    x, y, width, height = viewbox
    bar_y = y + height + _GAP
    shift = height + 2 * _GAP + _BAR_HEIGHT
    shown = (
        [_shift_primitive(primitive, shift) for primitive in primitives]
        if phase == "join-wait"
        else list(primitives)
    )
    bar = Primitive(
        "path",
        "b:join:collapse",
        path=rounded_rect_path(width, _BAR_HEIGHT, 2),
        tx=x,
        ty=bar_y,
        fill=ROLE_STYLES["join"].fill,
        stroke="none",
    )
    expanded = (x, y, width, 2 * height + 2 * _GAP + _BAR_HEIGHT)
    return [*shown, bar], expanded
