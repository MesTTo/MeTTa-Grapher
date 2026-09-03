"""Purpose: construct MeTTaLingo's semantic node boundaries and sample
them at equal angles for point-aligned reduction morphs.
Guarantees: static shape tests and animated frame preparation share one
role-and-width sampler, so their node outlines cannot drift.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/render.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[source: https://www.omg.org/spec/UML/ISO/19505-2/PDF; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math

from .color import ROLE_STYLES, node_role
from .layout import NODE_H, node_width
from .model import GraphNode

Point = tuple[float, float]
CORNER_SEG = 6


def _ellipse(half_width: float, half_height: float) -> list[Point]:
    return [
        (
            half_width * math.cos(2 * math.pi * index / 24),
            half_height * math.sin(2 * math.pi * index / 24),
        )
        for index in range(24)
    ]


def _rounded_rect(half_width: float, half_height: float, radius: float) -> list[Point]:
    bounded = min(radius, half_width, half_height)
    corners = (
        (half_width - bounded, half_height - bounded, 0),
        (-(half_width - bounded), half_height - bounded, math.pi / 2),
        (-(half_width - bounded), -(half_height - bounded), math.pi),
        (half_width - bounded, -(half_height - bounded), 3 * math.pi / 2),
    )
    points: list[Point] = []
    for center_x, center_y, start in corners:
        for index in range(CORNER_SEG + 1):
            angle = start + (index / CORNER_SEG) * (math.pi / 2)
            points.append(
                (
                    center_x + bounded * math.cos(angle),
                    center_y + bounded * math.sin(angle),
                )
            )
    return points


def _shape_polygon(role: str, width: float, scale: float = 1.0) -> list[Point]:
    """One role's outline. ``scale`` sizes the whole shape, not just its width,
    so a form drawn smaller than another is smaller in both directions.
    """
    half_width = width / 2
    half_height = scale * NODE_H / 2
    style = ROLE_STYLES.get(role, ROLE_STYLES["symbol"])
    if style.shape == "diamond":
        return [(0, -half_height), (half_width, 0), (0, half_height), (-half_width, 0)]
    if style.shape == "hexagon":
        return [
            (-half_width + 6 * scale, -half_height),
            (half_width - 6 * scale, -half_height),
            (half_width, 0),
            (half_width - 6 * scale, half_height),
            (-half_width + 6 * scale, half_height),
            (-half_width, 0),
        ]
    if style.shape == "pill":
        return _rounded_rect(half_width, half_height, half_height)
    if style.shape == "ellipse":
        return _ellipse(half_width, half_height)
    if style.shape == "rounded-tight":
        return _rounded_rect(half_width, half_height, 3 * scale)
    return _rounded_rect(half_width, half_height, 5 * scale)


def _raycast(polygon: list[Point], angle: float) -> Point:
    direction_x = math.cos(angle)
    direction_y = math.sin(angle)
    best = math.inf
    hit = (0.0, 0.0)
    for index, first in enumerate(polygon):
        second = polygon[(index + 1) % len(polygon)]
        edge_x = second[0] - first[0]
        edge_y = second[1] - first[1]
        determinant = edge_x * direction_y - direction_x * edge_y
        if abs(determinant) < 1e-9:
            continue
        distance = (edge_x * first[1] - edge_y * first[0]) / determinant
        position = (direction_x * first[1] - direction_y * first[0]) / determinant
        if distance > 0 and -1e-6 <= position <= 1 + 1e-6 and distance < best:
            best = distance
            hit = (distance * direction_x, distance * direction_y)
    return hit


def sample_shape(
    role: str, width: float, count: int, scale: float = 1.0
) -> list[Point]:
    """Sample one semantic role and width at evenly spaced angles."""
    if isinstance(count, bool) or not isinstance(count, int) or count <= 0:
        raise ValueError("shape point count must be a positive integer")
    polygon = _shape_polygon(role, width, scale)
    return [_raycast(polygon, 2 * math.pi * index / count) for index in range(count)]


def sample_token_shape(width: float, count: int) -> list[Point]:
    """Sample the rounded transfer-token silhouette for keyed handoffs."""
    if isinstance(count, bool) or not isinstance(count, int) or count <= 0:
        raise ValueError("shape point count must be a positive integer")
    polygon = _rounded_rect(width / 2, NODE_H / 2, NODE_H / 2)
    return [_raycast(polygon, 2 * math.pi * index / count) for index in range(count)]


def shape_points(node: GraphNode, count: int) -> list[Point]:
    """Sample one graph node boundary at evenly spaced angles."""
    return sample_shape(node_role(node), node_width(node), count)


def points_attr(points: list[Point]) -> str:
    """Format sampled points as the reference SVG polygon attribute."""
    return " ".join(f"{x:.2f},{y:.2f}" for x, y in points)
