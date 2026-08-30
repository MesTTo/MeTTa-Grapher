"""Purpose: turn inferred PeTTa bindings into in-canvas transfer motion.
Guarantees: substitutions remain visual metadata; values travel from an
observed source position into every matching hollow variable before the next
semantic frame morphs each hole into the bound atom's normal shape.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
"""

from __future__ import annotations

import html
import math
from dataclasses import dataclass
from typing import Any

from metta import Atom

from .canonical import canonical_atom

Binding = tuple[str, Atom]
BindingSet = tuple[Binding, ...]
BindingSets = tuple[BindingSet, ...]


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
    route_opacity: float = 0.68
    source_opacity: float = 0.82
    arrow_length_ratio: float = 0.06
    arrow_min_length: float = 4.0
    arrow_max_length: float = 8.5
    arrow_width_ratio: float = 0.52
    arrow_reveal_start: float = 0.72
    enter_fraction: float = 0.5
    exit_fraction: float = 1 / 3
    path_samples: int = 12

    def __post_init__(self) -> None:
        positive = (
            "curve_max_bend",
            "stroke_width",
            "target_stroke_width",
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
            "arrow_length_ratio",
            "arrow_min_length",
        )
        for name in (
            *positive,
            *nonnegative,
            "route_opacity",
            "source_opacity",
            "arrow_reveal_start",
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
        for name in ("route_opacity", "source_opacity"):
            if not 0 <= getattr(self, name) <= 1:
                raise ValueError(f"{name} must be from 0 through 1")
        if not 0 <= self.arrow_reveal_start < 1:
            raise ValueError("arrow_reveal_start must be at least 0 and less than 1")
        for name in ("enter_fraction", "exit_fraction"):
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
            "routeOpacity": self.route_opacity,
            "sourceOpacity": self.source_opacity,
            "arrowLengthRatio": self.arrow_length_ratio,
            "arrowMinLength": self.arrow_min_length,
            "arrowMaxLength": self.arrow_max_length,
            "arrowWidthRatio": self.arrow_width_ratio,
            "arrowRevealStart": self.arrow_reveal_start,
            "enterFraction": self.enter_fraction,
            "exitFraction": self.exit_fraction,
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


def substitution_records(binding_sets: BindingSets) -> list[list[dict[str, str]]]:
    """Return JSON-ready branch contexts without turning them into captions."""
    return [
        [
            {"variable": f"${name}", "value": str(canonical_atom(value))}
            for name, value in binding_set
        ]
        for binding_set in binding_sets
        if binding_set
    ]


def geometry_records(
    binding_sets: BindingSets,
    current_nodes: list[dict[str, Any]],
    prior_nodes: list[dict[str, Any]],
    *,
    fallback_x: float,
    fallback_y: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> tuple[dict[str, Any], ...]:
    """Resolve value origins and variable destinations in one visual layout."""
    records: list[dict[str, Any]] = []
    for context in substitution_records(binding_sets):
        for binding in context:
            targets = [
                node
                for node in current_nodes
                if node.get("text") == binding["variable"]
            ]
            origins = [
                node
                for node in reversed(prior_nodes)
                if node.get("text") == binding["value"]
            ]
            origin = origins[0] if origins else None
            for target_index, target in enumerate(targets):
                origin_x = origin.get("x", fallback_x) if origin else fallback_x
                origin_y = origin.get("y", fallback_y) if origin else fallback_y
                target_x = target["x"]
                target_y = target["y"]
                distance = math.hypot(target_x - origin_x, target_y - origin_y)
                direction = -1 if target_x < origin_x else 1
                spread = (target_index - (len(targets) - 1) / 2) * motion.fan_spacing
                records.append(
                    {
                        **binding,
                        "originX": origin_x,
                        "originY": origin_y,
                        "targetX": target_x,
                        "targetY": target_y,
                        "targetKey": str(target.get("key", "")),
                        "originWidth": float(
                            origin.get(
                                "width", max(28, len(binding["value"]) * 7.44 + 14)
                            )
                            if origin
                            else max(28, len(binding["value"]) * 7.44 + 14)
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
                        "fill": origin.get("fill", "#58a6ff") if origin else "#58a6ff",
                    }
                )
    return tuple(records)


def interpolate_substitutions(
    first: tuple[dict[str, Any], ...],
    second: tuple[dict[str, Any], ...],
    amount: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> tuple[SubstitutionPlacement, ...]:
    """Move incoming values into holes, then fade them as holes materialize."""
    source = second if second else first
    if not source:
        return ()
    progress = amount if second else 1.0
    opacity = (
        min(1.0, amount / motion.enter_fraction)
        if second
        else max(0.0, 1.0 - amount / motion.exit_fraction)
    )
    if opacity <= 0.02:
        return ()
    return tuple(
        SubstitutionPlacement(
            variable=record["variable"],
            value=record["value"],
            origin_x=float(record["originX"]),
            origin_y=float(record["originY"]),
            target_x=float(record["targetX"]),
            target_y=float(record["targetY"]),
            target_key=str(record.get("targetKey", "")),
            origin_width=float(record.get("originWidth", 28)),
            target_width=float(record.get("targetWidth", 26)),
            bend=float(record["bend"]),
            fill=str(record["fill"]),
            progress=progress,
            opacity=opacity,
        )
        for record in source
    )


def substitution_overlay_svg(
    placements: tuple[SubstitutionPlacement, ...],
    *,
    font_size: float = 12,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
) -> str:
    """Draw boundary-clipped curved routes, target sockets, and moving values."""
    if not placements:
        return ""
    output = ['<g class="mg-substitutions" aria-label="substitution motion">']
    sources: set[tuple[float, float, str]] = set()
    for placement in placements:
        source_key = (placement.origin_x, placement.origin_y, placement.value)
        if source_key in sources:
            continue
        sources.add(source_key)
        width = max(28.0, placement.origin_width)
        output.append(
            f'<g class="mg-sub-source" transform="translate({placement.origin_x:.3f} '
            f'{placement.origin_y:.3f})" '
            f'opacity="{placement.opacity * motion.source_opacity:.3f}">'
            f'<rect x="{-width / 2:.3f}" y="-11" width="{width:.3f}" height="22" '
            f'rx="11" fill="{html.escape(placement.fill, quote=True)}" '
            'stroke="#d29922" stroke-width="0.8"/>'
            f'<text x="0" y="0" font-size="{font_size:.3f}" fill="#0d1117" '
            'text-anchor="middle" dominant-baseline="central" '
            f'font-family="ui-monospace,monospace">{html.escape(placement.value)}</text></g>'
        )
    for placement in placements:
        dx = placement.target_x - placement.origin_x
        dy = placement.target_y - placement.origin_y
        distance = max(1.0, (dx * dx + dy * dy) ** 0.5)
        overlap_limit = (
            max(placement.origin_width / 2, 11)
            + max(placement.target_width / 2, 11)
            + motion.overlap_padding
        )
        if distance <= overlap_limit:
            continue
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
        start_x = placement.origin_x + start_unit_x * source_radius
        start_y = placement.origin_y + start_unit_y * source_radius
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
        width = max(28.0, len(placement.value) * font_size * 0.62 + 14)
        route_opacity = placement.opacity * motion.route_opacity
        arrowhead_opacity = route_opacity * min(
            1.0,
            max(
                0.0,
                (progress - motion.arrow_reveal_start)
                / max(1e-9, 1 - motion.arrow_reveal_start),
            ),
        )
        output.append(
            "<g>"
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
            f'<g class="mg-sub-token" transform="translate({x:.3f} {y:.3f})" '
            f'opacity="{placement.opacity:.3f}">'
            f'<rect x="{-width / 2:.3f}" y="-11" width="{width:.3f}" height="22" '
            f'rx="11" fill="{html.escape(placement.fill, quote=True)}" stroke="#d29922" '
            'stroke-width="0.8"/>'
            f'<text x="0" y="0" font-size="{font_size:.3f}" fill="#0d1117" '
            'text-anchor="middle" dominant-baseline="central" '
            'font-family="ui-monospace,monospace">'
            f"{html.escape(placement.value)}</text></g></g>"
        )
    output.append("</g>")
    return "".join(output)
