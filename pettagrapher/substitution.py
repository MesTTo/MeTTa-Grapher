"""Purpose: turn inferred PeTTa bindings into in-canvas transfer motion.
Guarantees: substitutions remain visual metadata; values travel from the
changed call region into every matching hollow variable, then keep one visual
identity until the bound atom owns the target without reviving the old hole.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import html
import math
from dataclasses import dataclass
from typing import Any

from metta import Atom

from .canonical import canonical_atom
from .color import atom_role, semantic_glyph_color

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
    enter_fraction: float = 0.5
    exit_fraction: float = 1 / 3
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
    token_opacity: float | None = None
    target_opacity: float = 0.0
    source_key: str = ""
    phase: str = "transfer"
    text_color: str = semantic_glyph_color("symbol")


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


def substitution_records(binding_sets: BindingSets) -> list[list[dict[str, str]]]:
    """Return JSON-ready branch contexts without turning them into captions."""
    records = []
    for binding_set in binding_sets:
        context = []
        for name, value in binding_set:
            role = atom_role(value)
            context.append(
                {
                    "variable": f"${name}",
                    "value": str(canonical_atom(value)),
                    "role": role,
                    "glyphColor": semantic_glyph_color(role),
                }
            )
        if context:
            records.append(context)
    return records


def geometry_records(
    binding_sets: BindingSets,
    current_nodes: list[dict[str, Any]],
    prior_frames: list[list[dict[str, Any]]],
    *,
    fallback_x: float,
    fallback_y: float,
    motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION,
    target_fills: dict[str, str] | None = None,
    target_viewport: dict[str, float] | None = None,
) -> tuple[dict[str, Any], ...]:
    """Resolve origins from the changed call region, not equal-looking literals."""
    current_signature = tuple(
        (str(node.get("key", "")), str(node.get("text", ""))) for node in current_nodes
    )
    source_nodes = next(
        (
            nodes
            for nodes in reversed(prior_frames)
            if tuple(
                (str(node.get("key", "")), str(node.get("text", ""))) for node in nodes
            )
            != current_signature
        ),
        [],
    )

    def structural_path(key: str) -> tuple[str | int, ...]:
        if key.startswith("t:[") and key.endswith("]"):
            body = key[3:-1]
            return tuple(int(part) for part in body.split(",") if part)
        head, *tail = key.split(".")
        if head.startswith("h") and all(part.isdigit() for part in tail):
            return (head, *(int(part) for part in tail))
        return (key,)

    current_by_key = {str(node.get("key", "")): node for node in current_nodes}
    changed_roots: list[tuple[str | int, ...]] = []
    for node in source_nodes:
        key = str(node.get("key", ""))
        following = current_by_key.get(key)
        if following is not None and following.get("text") == node.get("text"):
            continue
        path = structural_path(key)
        if not any(path[: len(root)] == root for root in changed_roots):
            changed_roots.append(path)

    def in_changed_region(node: dict[str, Any]) -> bool:
        path = structural_path(str(node.get("key", "")))
        return any(path[: len(root)] == root for root in changed_roots)

    records: list[dict[str, Any]] = []
    for context in substitution_records(binding_sets):
        used_origins: set[str] = set()
        for binding in context:
            targets = [
                node
                for node in current_nodes
                if node.get("text") == binding["variable"]
            ]
            region_origins = [
                node
                for node in source_nodes
                if node.get("text") == binding["value"] and in_changed_region(node)
            ]
            frame_origins = [
                node for node in source_nodes if node.get("text") == binding["value"]
            ]
            historical_origins = [
                node
                for nodes in reversed(prior_frames)
                for node in nodes
                if node.get("text") == binding["value"]
            ]
            candidates = region_origins or frame_origins or historical_origins
            origin = next(
                (
                    candidate
                    for candidate in candidates
                    if str(candidate.get("key", "")) not in used_origins
                ),
                candidates[0] if candidates else None,
            )
            if origin is not None:
                used_origins.add(str(origin.get("key", "")))
            for target_index, target in enumerate(targets):
                target_key = str(target.get("key", ""))
                source_screen_x = (
                    float(origin.get("screenX", origin.get("x", fallback_x)))
                    if origin
                    else fallback_x
                )
                source_screen_y = (
                    float(origin.get("screenY", origin.get("y", fallback_y)))
                    if origin
                    else fallback_y
                )
                if target_viewport is not None and origin is not None:
                    target_scale = float(target_viewport["scale"])
                    origin_x = (
                        source_screen_x - float(target_viewport["panX"])
                    ) / target_scale
                    origin_y = (
                        source_screen_y - float(target_viewport["panY"])
                    ) / target_scale
                else:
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
                        "sourceScreenX": source_screen_x,
                        "sourceScreenY": source_screen_y,
                        "targetX": target_x,
                        "targetY": target_y,
                        "targetKey": target_key,
                        "sourceKey": str(origin.get("key", "")) if origin else "",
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
                        "fill": (
                            target_fills.get(target_key)
                            if target_fills is not None and target_key in target_fills
                            else origin.get("fill", "#58a6ff")
                            if origin
                            else "#58a6ff"
                        ),
                        "textColor": binding["glyphColor"],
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
    viewport: dict[str, float] | None = None,
) -> tuple[SubstitutionPlacement, ...]:
    """Move values into holes, then hand tokens to materialized keyed atoms."""

    def identity(record: dict[str, Any]) -> tuple[str, ...]:
        return tuple(
            str(record.get(name, ""))
            for name in ("variable", "value", "sourceKey", "targetKey")
        )

    first_by_id = {identity(record): record for record in first}
    second_by_id = {identity(record): record for record in second}
    placements: list[SubstitutionPlacement] = []
    for record_id in dict.fromkeys((*first_by_id, *second_by_id)):
        before = first_by_id.get(record_id)
        after = second_by_id.get(record_id)
        record = after or before
        assert record is not None
        before_phase = str(before.get("phase", "transfer")) if before else ""
        after_phase = str(after.get("phase", "transfer")) if after else ""
        if after_phase == "source":
            progress = 0.0
            route_opacity = 0.0
            token_opacity = (
                1.0 if before_phase == "source" else 0.0 if morph_source else amount
            )
            target_opacity = 0.0
        elif after_phase == "transfer":
            continuing = before_phase == "transfer"
            progress = 1.0 if continuing else amount
            route_opacity = (
                1.0 if continuing else min(1.0, amount / motion.enter_fraction)
            )
            token_opacity = (
                1.0
                if before_phase in ("source", "transfer")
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
        origin_x = float(record["originX"])
        origin_y = float(record["originY"])
        if (
            viewport is not None
            and "sourceScreenX" in record
            and "sourceScreenY" in record
        ):
            origin_x = (
                float(record["sourceScreenX"]) - float(viewport["panX"])
            ) / float(viewport["scale"])
            origin_y = (
                float(record["sourceScreenY"]) - float(viewport["panY"])
            ) / float(viewport["scale"])
        placements.append(
            SubstitutionPlacement(
                variable=record["variable"],
                value=record["value"],
                origin_x=origin_x,
                origin_y=origin_y,
                target_x=float(record["targetX"]),
                target_y=float(record["targetY"]),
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
            )
            for item in items
            if item.opacity * split > 0.02
        )
    return tuple(output)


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
        output.append("<g>")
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
        token_opacity = (
            placement.opacity
            if placement.token_opacity is None
            else placement.token_opacity
        )
        token_visuals.append(
            _TokenVisual(
                value=placement.value,
                fill=placement.fill,
                x=x,
                y=y,
                width=width,
                opacity=token_opacity,
                text_color=placement.text_color,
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
    for token in _fanout_tokens(token_visuals, token_groups, motion):
        output.append(
            f'<g class="mg-sub-token" transform="translate({token.x:.3f} {token.y:.3f})" '
            f'opacity="{token.opacity:.3f}">'
            f'<rect x="{-token.width / 2:.3f}" y="-11" width="{token.width:.3f}" height="22" '
            f'rx="11" fill="{html.escape(token.fill, quote=True)}" stroke="#d29922" '
            'stroke-width="0.8"/>'
            f'<text x="0" y="0" font-size="{font_size:.3f}" '
            f'fill="{html.escape(token.text_color, quote=True)}" '
            'text-anchor="middle" dominant-baseline="central" '
            f'font-family="{html.escape(font_family, quote=True)}" '
            f'font-weight="{font_weight}">'
            f"{html.escape(token.value)}</text></g>"
        )
    output.append("</g>")
    return "".join(output)
