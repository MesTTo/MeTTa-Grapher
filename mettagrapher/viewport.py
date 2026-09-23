"""Purpose: provide the editor's pure world-to-screen transform, pan,
and cursor-centered zoom operations with the MeTTaLingo scale bounds.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
from dataclasses import dataclass

MIN_SCALE = 0.1
MAX_SCALE = 4.0


@dataclass(frozen=True)
class Viewport:
    """A screen-space pan offset and a world-to-screen scale."""

    pan_x: float = 0
    pan_y: float = 0
    scale: float = 1

    def __post_init__(self) -> None:
        values = (self.pan_x, self.pan_y, self.scale)
        if any(
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            for value in values
        ):
            raise ValueError("viewport values must be finite numbers")
        if self.scale <= 0:
            raise ValueError("viewport scale must be positive")


def initial_viewport() -> Viewport:
    """Answer the identity viewport."""
    return Viewport()


def to_world(viewport: Viewport, screen_x: float, screen_y: float) -> tuple[float, float]:
    """Convert one screen point to world coordinates."""
    return (
        (screen_x - viewport.pan_x) / viewport.scale,
        (screen_y - viewport.pan_y) / viewport.scale,
    )


def to_screen(viewport: Viewport, world_x: float, world_y: float) -> tuple[float, float]:
    """Convert one world point to screen coordinates."""
    return (
        world_x * viewport.scale + viewport.pan_x,
        world_y * viewport.scale + viewport.pan_y,
    )


def pan(viewport: Viewport, delta_x: float, delta_y: float) -> Viewport:
    """Pan by a screen-space delta."""
    return Viewport(
        viewport.pan_x + delta_x,
        viewport.pan_y + delta_y,
        viewport.scale,
    )


def zoom_at(
    viewport: Viewport,
    screen_x: float,
    screen_y: float,
    factor: float,
) -> Viewport:
    """Zoom toward a screen point while keeping its world point fixed."""
    if (
        isinstance(factor, bool)
        or not isinstance(factor, (int, float))
        or not math.isfinite(factor)
        or factor <= 0
    ):
        raise ValueError("zoom factor must be a positive finite number")
    world_x, world_y = to_world(viewport, screen_x, screen_y)
    scale = min(MAX_SCALE, max(MIN_SCALE, viewport.scale * factor))
    return Viewport(
        screen_x - world_x * scale,
        screen_y - world_y * scale,
        scale,
    )
