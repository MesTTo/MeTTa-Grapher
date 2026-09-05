"""Purpose: turn completed PeTTa reduction frontiers into MeTTaLingo-style SVG frames
and encode them as an animated GIF entirely inside the Python process.
Assumes: callers pass a public PeTTa Space when existing rules or groundeds
are needed; source text is parsed by public ``metta.forms`` through
``parse_program_tops``.
Guarantees: built Atoms are never stringified for execution, caller Spaces are
not mutated, substitution transfers and optional pruned branches survive
rasterization, scale changes pixels rather than semantics, and every returned
payload is a bounded complete GIF89a image. Both lanes draw the placement
``anim.block_stage`` and ``anim.reduction_graph_frames`` decide, which is the
same placement the hosted player is given.
Decides: a rendering over the total-pixel budget is drawn smaller rather than
refused, because the budget is about memory and losing the picture is not an
improvement on losing some of its pixels.
Owns resources: the renderer closes only its own Space copy, PNG buffers, and
Pillow images; ``write_reduction_gif`` atomically replaces its target.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/node.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
"""

from __future__ import annotations

import base64
import io
import math
import tempfile
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Literal

from metta import Atom, Space
from metta import space as new_space
from PIL import Image
from resvg import render, usvg

from .activation import ActivationGlow, require_activation_glow
from .anim import (
    CAMERA_RELEASE,
    STAGE_WIDTH,
    TRAY_MARGIN,
    TRAY_PADDING,
    binding_groups,
    _tray_view,
    block_stage,
    program_reduction,
    reduction_graph_frames,
)
from .analysis import relative_to
from .blocks import (
    FONT,
    SITE_SETTINGS,
    _structural_path,
    boxes_to_primitives,
    union,
)
from .blocks import (
    frame_svg as block_frame_svg,
)
from .blocks import (
    interpolate as interpolate_blocks,
)
from .color import CANVAS_BG, lerp_color
from .frames import (
    graph_frame_svg,
    interpolate_regions,
    interpolate_tray,
    prepare_frame,
    regions_svg,
    tray_svg,
)
from .frames import interpolate as interpolate_graph
from .gif import (
    frames_per_step as choose_frames_per_step,
)
from .motion import ProgressCurve, SettleCurve
from .reduction import isolated
from .reduction import ReductionFrame, reduction_trace
from .serialize import is_definition
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    settings_from_space,
)
from .substitution import (
    SubstitutionMotion,
    geometry_records,
    interpolate_substitutions,
    outgoing_substitution_targets,
    require_substitution_motion,
    substitution_overlay_svg,
)

GifView = Literal["blocks", "graph", "side-by-side"]

_MAX_DIMENSION = 4096
_MAX_FRAMES = 360
_MAX_STEPS = 10_000
_MAX_EVENTS = 10_000_000
_MAX_INFERENCES = 1_000_000_000
_MAX_TOTAL_PIXELS = 100_000_000
_MAX_OUTPUT_BYTES = 128 * 1024 * 1024


def _validate_input(value: Any) -> str | Atom | list[Atom]:
    if isinstance(value, (str, Atom)):
        return value
    if isinstance(value, (bytes, bytearray)):
        raise TypeError("input must not be bytes")
    if not isinstance(value, Sequence):
        raise TypeError("input must be MeTTa source, an Atom, or a sequence of Atoms")
    atoms = list(value)
    if not atoms:
        raise ValueError("input Atom sequence must not be empty")
    if not all(isinstance(atom, Atom) for atom in atoms):
        raise TypeError("every item in the input sequence must be a metta Atom")
    return atoms


@contextmanager
def _scratch(base: Space | None):
    if base is not None and not isinstance(base, Space):
        raise TypeError(f"space must be a metta Space, got {type(base).__name__}")
    if base is None:
        with new_space() as scratch:
            yield scratch
    else:
        with isolated(base) as scratch:
            yield scratch


def _atom_query(scratch: Space, value: Atom | list[Atom]) -> Atom:
    if isinstance(value, Atom):
        return value
    candidates = [atom for atom in value if not is_definition(atom)]
    if not candidates:
        raise ValueError("input has no query; add a non-definition atom")
    scratch.add(*value)
    return candidates[-1]


def _reduction_frames(
    value: str | Atom | list[Atom],
    base: Space | None,
    settings_space: str,
    overrides: dict[str, Any],
    source_directory: str | Path | None = None,
) -> tuple[list[ReductionFrame], bool, GrapherSettings]:
    with _scratch(base) as scratch, relative_to(scratch, source_directory):

        def resolved() -> GrapherSettings:
            return override_settings(
                settings_from_space(scratch, settings_space), **overrides
            )

        if isinstance(value, str):
            # A GIF of a PROGRAM is the program running: every call in source
            # order, each answer coming off the line into the belt. The hosted
            # player shows exactly this, and the two lanes are kept level. The
            # policy is re-read as the program runs, so a program that writes
            # its own render settings still configures itself.
            frames, _queries, _skipped, boundary = program_reduction(
                scratch,
                value,
                bounds=lambda: (
                    resolved().max_steps,
                    resolved().show_pruned,
                    resolved().max_events,
                    resolved().max_inferences,
                ),
                configuration=settings_space,
            )
            return frames, boundary, resolved()
        settings = resolved()
        reduction = reduction_trace(
            scratch,
            _atom_query(scratch, value),
            max_steps=settings.max_steps,
            show_pruned=settings.show_pruned,
            max_events=settings.max_events,
            max_inferences=settings.max_inferences,
        )
    return list(reduction.frames), reduction.boundary_only, settings


def _positive_integer(name: str, value: Any, maximum: int) -> int:
    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or not 1 <= value <= maximum
    ):
        raise ValueError(
            f"{name} must be an integer from 1 to {maximum}, got {value!r}"
        )
    return value


def _milliseconds(name: str, value: Any, *, positive: bool = False) -> float:
    lower = 1 if positive else 0
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or not lower <= value <= 60_000
    ):
        raise ValueError(
            f"{name} must be a finite number from {lower} to 60000, got {value!r}"
        )
    return float(value)


def _scale(value: Any) -> float:
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or value <= 0
    ):
        raise ValueError(f"scale must be a finite number greater than 0, got {value!r}")
    return float(value)


def _transition_samples(
    frame_count: int,
    per_step: int,
    hold_ms: float,
    morph_ms: float,
) -> Iterator[tuple[int, float, int]]:
    transition_ms = morph_ms / max(1, per_step - 1)
    for index in range(1, frame_count):
        for step in range(1, per_step + 1):
            yield (
                index,
                step / per_step,
                round(hold_ms if step == per_step else transition_ms),
            )


def _within_budget(width: int, height: int, count: int) -> tuple[int, int]:
    """The largest image of `count` frames that fits the pixel budget.

    Refusing is what this used to do, and it refuses real programs:
    `ch08/04-curry.metta` asks for 254 million pixels at the shipped settings
    and `ch08/15-roman.metta` for 426 million, against a budget of 100 million
    [measured 2026-09-02, ai-tmp/gif_cost.py]. A drawing too large for the
    budget is drawn smaller, which is what a rasteriser does with one; losing
    the picture entirely is not an improvement on losing some of its pixels.

    The budget is about memory -- every frame is decoded to RGB before the GIF
    is assembled -- so it is the TOTAL that has to come down, and both axes
    shrink by the square root of the overshoot to keep the aspect.
    """
    total = max(1, width) * max(1, height) * max(1, count)
    if total <= _MAX_TOTAL_PIXELS:
        return width, height
    shrink = math.sqrt(_MAX_TOTAL_PIXELS / total)
    return max(1, int(width * shrink)), max(1, int(height * shrink))


@dataclass(frozen=True)
class Pacing:
    """Everything a GIF lane needs beyond the frames themselves.

    One record rather than eleven parameters written out at three definitions
    and three call sites: adding a policy field meant editing six places, and
    the three signatures were identical enough that jscpd read them as a clone.
    A lane that does not use a field ignores it, which is cheaper than three
    signatures that drift.
    """

    #: The NOMINAL stage width in pixels. A drawing magnified to keep its nodes
    #: readable is rendered larger than this; see `_graph_animation`.
    width: int
    #: Morph frames per reduction step.
    per_step: int
    hold_ms: float
    morph_ms: float
    motion: SubstitutionMotion
    activation: ActivationGlow
    #: How the transition is timed, and how a form TRAVELS inside it, which is
    #: allowed to overshoot where `progress_curve` is not.
    progress_curve: ProgressCurve
    settle_curve: SettleCurve
    #: How much the camera may zoom back IN from one turn to the next.
    camera_release: float = CAMERA_RELEASE
    min_scale: float | None = None
    max_growth: float | None = None
    #: How much a form that is not the call being reduced drifts once a
    #: neighbour arrives or leaves.
    drift: float = DEFAULT_GRAPHER_SETTINGS.drift
    #: How long the packer may search, in deterministic time.
    pack_effort: float = DEFAULT_GRAPHER_SETTINGS.pack_effort


def _block_animation(
    semantic_frames: list[ReductionFrame],
    pacing: Pacing,
) -> tuple[list[str], list[int], int, int]:
    width, per_step = pacing.width, pacing.per_step
    hold_ms, morph_ms, motion = pacing.hold_ms, pacing.morph_ms, pacing.motion
    progress_curve, settle_curve = pacing.progress_curve, pacing.settle_curve
    min_scale, max_growth = pacing.min_scale, pacing.max_growth
    # The SAME placement the hosted player is given. `block_stage` reserves
    # every form's room over the whole run, so a form nothing touched neither
    # moves nor is redrawn, and it says which box each form is in so the two
    # lanes cannot draw the same space or the same hyperpose differently.
    staged, records = block_stage(
        semantic_frames,
        min_scale=min_scale,
        max_growth=max_growth,
        # The camera release is a SETTING, and this lane used to leave it at
        # the default: `block_stage` takes it, `_graph_animation` passes it,
        # and nothing passed it here, so a program asking for a different
        # release got one lane that obeyed and one that did not. Across twelve
        # captured runs that is 1254 of their 1941 frames framed by a camera
        # the settings did not ask for
        # [measured 2026-09-05, ai-tmp/port/animation_py.py --camera-release 1.5].
        #
        # `anim.frames_payload` has the same omission and is NOT repaired here,
        # so the hosted player still ignores the setting; see
        # ai-tmp/ai-animation-notes.md.
        camera_release=pacing.camera_release,
    )
    boxes = [frame.boxes for frame in staged.frames]
    primitives = [
        boxes_to_primitives(frame.boxes, SITE_SETTINGS) for frame in staged.frames
    ]
    regions = [record["regions"] for record in records]
    # The camera each turn is seen through, mapping the room that turn asks for
    # onto the stage. The stage is one canvas and the belt sits below it and
    # holds still; what changes is how much of the drawing is shown.
    views = [
        (
            float(record["view"]["x"]),
            float(record["view"]["y"]),
            float(record["view"]["width"]),
            float(record["view"]["height"]),
        )
        for record in records
    ]
    viewbox = staged.stage

    sample_trays = [_tray_view(frame.collected) for frame in semantic_frames]
    visible_items = [
        item
        for tray in sample_trays
        if tray is not None
        for item in tray["items"]
    ]
    widest_item = max(
        (float(item["width"]) for item in visible_items),
        default=0.0,
    )
    trays: list[dict[str, Any] | None]
    if any(tray is not None for tray in sample_trays):
        stage_width = max(
            viewbox[2],
            widest_item + 2 * TRAY_PADDING + 2 * TRAY_MARGIN,
        )
        stage_x = viewbox[0] - (stage_width - viewbox[2]) / 2
        maximum_tray_height = max(
            float(tray["height"])
            for tray in sample_trays
            if tray is not None
        )
        content_bottom = viewbox[1] + viewbox[3]
        tray_bottom = content_bottom + TRAY_MARGIN + maximum_tray_height
        tray_width = stage_width - 2 * TRAY_MARGIN
        trays = [
            _tray_view(
                frame.collected,
                x=stage_x + TRAY_MARGIN,
                bottom=tray_bottom,
                width=tray_width,
            )
            for frame in semantic_frames
        ]
        viewbox = (
            stage_x,
            viewbox[1],
            stage_width,
            tray_bottom + TRAY_MARGIN - viewbox[1],
        )
    else:
        trays = [None] * len(semantic_frames)

    for index, tray in enumerate(trays):
        if tray is None or index == 0:
            continue
        previous = trays[index - 1]
        settled = {item["key"] for item in (previous or {}).get("items", ())}
        by_slot = dict(
            zip(staged.frames[index - 1].cells, boxes[index - 1], strict=True)
        )
        for item in tray["items"]:
            if item["key"] in settled:
                continue
            origin = by_slot.get(str(item["key"]).split("#", 1)[0])
            if origin is None:
                continue
            item["originX"] = origin.x + origin.w / 2
            item["originY"] = origin.y + origin.h / 2

    # A settle law may carry the BELT past both endpoint rectangles, and the
    # belt is drawn outside the camera, so its travel is the one thing the root
    # SVG has to reserve room for. The boxes and their containers are framed by
    # the camera instead.
    travel_extremes = (min(settle_curve.samples), max(settle_curve.samples))
    for index in range(1, len(semantic_frames)):
        for travel in travel_extremes:
            travelling_tray = interpolate_tray(
                trays[index - 1],
                trays[index],
                0.5,
                travel,
            )
            if travelling_tray is None:
                continue
            item_height = float(travelling_tray["itemHeight"])
            for item in travelling_tray["items"]:
                item_width = float(item["width"])
                viewbox = union(
                    viewbox,
                    (
                        float(item["x"]) - item_width / 2 - 1,
                        float(item["y"]) - item_height / 2 - 1,
                        item_width + 2,
                        item_height + 2,
                    ),
                )
    # A drawing magnified to keep its type readable is drawn on a larger stage,
    # and the image grows with it, exactly as the graph lane does: the
    # requested width is the width of the NOMINAL stage.
    width = max(1, round(width * staged.stage[2] / STAGE_WIDTH))
    height = max(1, round(width * viewbox[3] / viewbox[2]))
    width, height = _within_budget(
        width, height, 1 + (len(semantic_frames) - 1) * per_step
    )
    substitutions: list[tuple[dict[str, Any], ...]] = []

    def destination_block_fill(
        target_key: str,
        future_primitives: list[Any],
    ) -> str:
        if not target_key.startswith("t:[") or not target_key.endswith("]"):
            return SITE_SETTINGS.background_block_color
        body = target_key[3:-1]
        # Components are kept as written. The root one names a program slot
        # rather than a position, so it is not a number.
        path = [] if not body else body.split(",")
        paths = {
            primitive.key: primitive.fill
            for primitive in future_primitives
            if primitive.kind == "path"
        }
        for length in range(len(path) - 1, -1, -1):
            ancestor = "b:[" + ",".join(path[:length]) + "]"
            if ancestor in paths:
                return paths[ancestor]
        return SITE_SETTINGS.background_block_color

    for index, (semantic_frame, frame_primitives) in enumerate(
        zip(
            semantic_frames,
            primitives,
            strict=True,
        )
    ):
        current_nodes = [
            {
                "text": primitive.text,
                "key": primitive.key,
                "x": primitive.x,
                "y": primitive.y,
                "fill": primitive.fill,
                # Measured at the design size and scaled as a whole, the way a
                # token's own pill is, so a binding travelling into a block
                # drawn at a third of its design size arrives the size of the
                # hole it lands in.
                "width": staged.scale
                * max(26, len(primitive.text) * SITE_SETTINGS.unit_width + 10),
                "scale": staged.scale,
                # The cell this glyph belongs to, which a block key names in
                # its first component, and where its atom sits inside that
                # form, which is the rest of the key. A block draws the head as
                # its own child, so the key path IS the atom path.
                "cell": (_structural_path(primitive.key) or ("",))[0],
                "at": [
                    int(part)
                    for part in (_structural_path(primitive.key) or ("",))[1:]
                    if str(part).isdigit()
                ],
            }
            for primitive in frame_primitives
            if primitive.kind == "text"
        ]
        substitutions.append(
            geometry_records(
                binding_groups(semantic_frame),
                current_nodes,
                motion=motion,
                target_fills={
                    node["key"]: destination_block_fill(
                        node["key"],
                        primitives[min(index + 1, len(primitives) - 1)],
                    )
                    for node in current_nodes
                },
                token_surface="blocks",
            )
        )
    visual_substitutions: list[tuple[dict[str, Any], ...]] = [
        tuple({**record, "phase": "transfer"} for record in records)
        for records in substitutions
    ]
    for index, records in enumerate(substitutions):
        if index > 0 and records:
            visual_substitutions[index - 1] += tuple(
                {**record, "phase": "source"} for record in records
            )
    substitutions = visual_substitutions

    def align_materializing_tokens(
        frame_primitives: list[Any],
        previous: tuple[dict[str, Any], ...],
        following: tuple[dict[str, Any], ...],
        placements: tuple[Any, ...],
    ) -> tuple[Any, ...]:
        targets = outgoing_substitution_targets(previous, following)
        if not targets:
            return placements
        by_key = {
            primitive.key: primitive
            for primitive in frame_primitives
            if primitive.kind == "text"
        }
        output = []
        for placement in placements:
            primitive = by_key.get(placement.target_key)
            if primitive is None or placement.target_key not in targets:
                output.append(placement)
                continue
            progress = max(0.0, 1.0 - (placement.token_opacity or 0.0))
            linear = min(
                1.0,
                max(
                    0.0,
                    (progress - motion.materialize_move_start)
                    / (1 - motion.materialize_move_start),
                ),
            )
            move = linear * linear * (3 - 2 * linear)
            output.append(
                replace(
                    placement,
                    target_x=placement.target_x
                    + (primitive.x - placement.target_x) * move,
                    target_y=placement.target_y
                    + (primitive.y - placement.target_y) * move,
                )
            )
        return tuple(output)

    def without_outgoing_holes(
        frame_primitives: list[Any],
        previous: tuple[dict[str, Any], ...],
        following: tuple[dict[str, Any], ...],
        placements: tuple[Any, ...],
    ) -> list[Any]:
        targets = outgoing_substitution_targets(previous, following)
        glows = {
            placement.target_key.replace("t:", "b:", 1): placement.target_opacity
            for placement in placements
            if placement.target_key.startswith("t:")
        }
        materialization = {
            placement.target_key: placement
            for placement in placements
            if placement.target_key
        }
        source_ownership = {
            placement.source_key: placement
            for placement in placements
            if placement.phase == "source" and placement.source_key
        }
        output = []
        for primitive in frame_primitives:
            if primitive.kind == "text" and primitive.key in source_ownership:
                # A value being read out of a block LIGHTS THE BLOCK UP. The
                # glyph used to fade out while a pill of the same value faded
                # in at the same point, so the middle of every transition drew
                # both and the block read as having two of everything
                # [reported 2026-09-04]. A block cannot morph into the token
                # the way a graph node does, so it keeps its own glyph and says
                # the value is leaving by brightening.
                source = source_ownership[primitive.key]
                reading = source.token_opacity or 0.0
                output.append(
                    replace(
                        primitive,
                        fill=lerp_color(primitive.fill, "#f2cc60", reading),
                    )
                )
                continue
            if primitive.key in {f"{target}:x" for target in targets}:
                continue
            if primitive.key in {target.replace("t:", "b:", 1) for target in targets}:
                glow = glows.get(primitive.key, 0.0)
                if glow > 0.02:
                    output.append(
                        replace(
                            primitive,
                            key=f"{primitive.key}:glow",
                            fill="none",
                            stroke="#f2cc60",
                            stroke_width=motion.target_stroke_width * glow,
                            data_path=None,
                        )
                    )
                continue
            if primitive.kind == "text" and primitive.key in targets:
                placement = materialization.get(primitive.key)
                progress = (
                    max(0.0, 1.0 - (placement.token_opacity or 0.0))
                    if placement is not None
                    else 1.0
                )
                scale = (
                    motion.materialize_scale_start
                    + (1 - motion.materialize_scale_start) * progress
                )
                output.append(
                    replace(
                        primitive,
                        x=(
                            placement.target_x if placement is not None else primitive.x
                        ),
                        y=(
                            placement.target_y if placement is not None else primitive.y
                        ),
                        size=primitive.size * scale,
                    )
                )
                continue
            output.append(primitive)
        return output

    def camera_for(view: tuple[float, float, float, float]) -> tuple[float, float, float]:
        """Map the room a turn asks for onto the stage."""
        scale = staged.stage[2] / max(1e-6, view[2])
        return (scale, -view[0] * scale, -view[1] * scale)

    def render_frame(
        frame_primitives: list[Any],
        placements: tuple[Any, ...],
        frame_regions: list[dict[str, Any]],
        tray: dict[str, Any] | None,
        view: tuple[float, float, float, float],
    ) -> str:
        target_paths: dict[str, float] = {}
        for placement in placements:
            if placement.target_key.startswith("t:"):
                path = placement.target_key.replace("t:", "b:", 1)
                target_paths[path] = max(
                    target_paths.get(path, 0.0), placement.target_opacity
                )
        highlighted = [
            replace(
                primitive,
                stroke=(
                    "#f2cc60"
                    if primitive.stroke in ("", "none")
                    else lerp_color(
                        primitive.stroke,
                        "#f2cc60",
                        target_paths[primitive.key],
                    )
                ),
                stroke_width=(
                    0 if primitive.stroke in ("", "none") else primitive.stroke_width
                )
                + (
                    motion.target_stroke_width
                    - (
                        0
                        if primitive.stroke in ("", "none")
                        else primitive.stroke_width
                    )
                )
                * target_paths[primitive.key],
            )
            if primitive.key in target_paths
            else primitive
            for primitive in frame_primitives
        ]
        overlay = substitution_overlay_svg(
            tuple(
                replace(placement, token_opacity=0.0)
                if placement.phase == "source"
                else placement
                for placement in placements
            ),
            font_size=SITE_SETTINGS.font_size,
            font_family=FONT,
            font_weight=400,
            motion=motion,
        )
        return block_frame_svg(
            highlighted,
            viewbox,
            width,
            height,
            SITE_SETTINGS.canvas,
            underlay=regions_svg(frame_regions),
            overlay=overlay,
            furniture=tray_svg(tray, SITE_SETTINGS.canvas),
            camera=camera_for(view),
        )

    frames = [
        render_frame(
            primitives[0],
            interpolate_substitutions(substitutions[0], substitutions[0], 1, motion),
            interpolate_regions(regions[0], regions[0], 1),
            interpolate_tray(trays[0], trays[0], 1),
            views[0],
        )
    ]
    durations = [round(hold_ms)]
    for index, amount, duration in _transition_samples(
        len(primitives), per_step, hold_ms, morph_ms
    ):
        progress = progress_curve.at(amount)
        travel = settle_curve.at(amount)
        placements = interpolate_substitutions(
            substitutions[index - 1],
            substitutions[index],
            progress,
            motion,
        )
        interpolated = interpolate_blocks(
            primitives[index - 1], primitives[index], progress
        )
        placements = align_materializing_tokens(
            interpolated,
            substitutions[index - 1],
            substitutions[index],
            placements,
        )
        frames.append(
            render_frame(
                without_outgoing_holes(
                    interpolated,
                    substitutions[index - 1],
                    substitutions[index],
                    placements,
                ),
                placements,
                interpolate_regions(
                    regions[index - 1],
                    regions[index],
                    progress,
                    travel,
                ),
                interpolate_tray(
                    trays[index - 1],
                    trays[index],
                    progress,
                    travel,
                ),
                # The camera travels with the drawing, on the same law the
                # boxes move under.
                tuple(
                    before + (after - before) * travel
                    for before, after in zip(
                        views[index - 1], views[index], strict=True
                    )
                ),
            )
        )
        durations.append(duration)
    return frames, durations, width, height


def _graph_animation(
    semantic_frames: list[ReductionFrame],
    pacing: Pacing,
) -> tuple[list[str], list[int], int, int]:
    width, per_step = pacing.width, pacing.per_step
    hold_ms, morph_ms, motion = pacing.hold_ms, pacing.morph_ms, pacing.motion
    activation = pacing.activation
    progress_curve, settle_curve = pacing.progress_curve, pacing.settle_curve
    min_scale, max_growth = pacing.min_scale, pacing.max_growth
    # The one builder, shared with the hosted player. This lane held a copy of
    # it and the two drifted apart.
    graph_frames = reduction_graph_frames(
        semantic_frames,
        motion,
        min_scale=min_scale,
        max_growth=max_growth,
        camera_release=pacing.camera_release,
        drift=pacing.drift,
        effort=pacing.pack_effort,
    )
    # A drawing that had to be magnified to keep its nodes readable is drawn on
    # a larger stage, and the image grows with it. Rendering the larger stage
    # into the requested pixel width instead would put the nodes back at the
    # size they were, which is the whole thing being avoided: there is no way
    # to hold the canvas fixed, keep every form, and keep a node readable. The
    # requested width is therefore the width of the NOMINAL stage.
    stage = graph_frames[0].get("stage") if graph_frames else None
    growth = float(stage["width"]) / STAGE_WIDTH if stage else 1.0
    width = max(1, round(width * growth))
    height = max(1, round(width * 0.5))
    width, height = _within_budget(
        width, height, 1 + (len(graph_frames) - 1) * per_step
    )
    prepared = [prepare_frame(frame) for frame in graph_frames]
    frames = [
        graph_frame_svg(
            interpolate_graph(prepared[0], prepared[0], 1, motion),
            width,
            height,
            motion=motion,
            activation=activation,
        )
    ]
    durations = [round(hold_ms)]
    for index, amount, duration in _transition_samples(
        len(prepared), per_step, hold_ms, morph_ms
    ):
        frames.append(
            graph_frame_svg(
                interpolate_graph(
                    prepared[index - 1],
                    prepared[index],
                    progress_curve.at(amount),
                    motion,
                    settle_curve.at(amount),
                ),
                width,
                height,
                motion=motion,
                activation=activation,
            )
        )
        durations.append(duration)
    return frames, durations, width, height


def _svg_data(source: str) -> str:
    return "data:image/svg+xml;base64," + base64.b64encode(source.encode()).decode()


def _side_by_side_animation(
    semantic_frames: list[ReductionFrame],
    pacing: Pacing,
) -> tuple[list[str], list[int], int, int]:
    width = pacing.width
    # Both panels are rendered at one width and composed at the requested one.
    panel = replace(pacing, width=720)
    graph_frames, durations, _, _ = _graph_animation(semantic_frames, panel)
    block_frames, block_durations, _, _ = _block_animation(semantic_frames, panel)
    if durations != block_durations:
        raise RuntimeError("graph and block frame pacing diverged")
    gap = max(1, round(width * 28 / 1468))
    label_height = max(1, round(width * 30 / 1468))
    cell_width = max(1, (width - gap) // 2)
    panel_height = max(1, round(cell_width * 340 / 720))
    height = panel_height + label_height
    frames = []
    font_size = max(8, round(width * 13 / 1468))
    for graph, blocks in zip(graph_frames, block_frames):
        frames.append(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">'
            f'<rect width="{width}" height="{height}" fill="{CANVAS_BG}"/>'
            f'<text x="{cell_width / 2}" y="{label_height / 2}" font-size="{font_size}" font-weight="600" fill="#8b949e" text-anchor="middle" dominant-baseline="central" font-family="Iosevka,ui-monospace,monospace">graph</text>'
            f'<text x="{cell_width + gap + cell_width / 2}" y="{label_height / 2}" font-size="{font_size}" font-weight="600" fill="#8b949e" text-anchor="middle" dominant-baseline="central" font-family="Iosevka,ui-monospace,monospace">blocks</text>'
            f'<image href="{_svg_data(graph)}" x="0" y="{label_height}" width="{cell_width}" height="{panel_height}"/>'
            f'<image href="{_svg_data(blocks)}" x="{cell_width + gap}" y="{label_height}" width="{cell_width}" height="{panel_height}"/>'
            "</svg>"
        )
    return frames, durations, width, height


def reduction_svgs(
    input: str | Atom | Sequence[Atom],
    *,
    space: Space | None = None,
    view: GifView | None = None,
    width: int | None = None,
    frames_per_step: int | None = None,
    max_frames: int | None = None,
    max_steps: int | None = None,
    max_events: int | None = None,
    max_inferences: int | None = None,
    show_pruned: bool | None = None,
    scale: float | None = None,
    hold_ms: float | None = None,
    step_ms: float | None = None,
    morph_ms: float | None = None,
    substitution_motion: SubstitutionMotion | None = None,
    activation_glow: ActivationGlow | None = None,
    min_scale: float | None = None,
    max_growth: float | None = None,
    settings_space: str = DEFAULT_SETTINGS_SPACE,
    source_directory: str | Path | None = None,
) -> tuple[list[str], list[int], int, int, bool]:
    """Return frames using explicit options, then MeTTa equations, then defaults.

    ``source_directory`` is where the program came from, and it is what its own
    relative imports resolve against. Source text has no directory, so without
    it `!(import! &self 03-fibsmart)` resolves against wherever the renderer
    was started.
    """
    value = _validate_input(input)
    if space is not None and not isinstance(space, Space):
        raise TypeError(f"space must be a metta Space, got {type(space).__name__}")
    if substitution_motion is not None:
        substitution_motion = require_substitution_motion(substitution_motion)
    if activation_glow is not None:
        activation_glow = require_activation_glow(activation_glow)
    semantic_frames, synthetic, settings = _reduction_frames(
        value,
        space,
        settings_space,
        source_directory=source_directory,
        overrides={
            "gif_view": view,
            "width": width,
            "frames_per_step": frames_per_step,
            "max_frames": max_frames,
            "max_steps": max_steps,
            "max_events": max_events,
            "max_inferences": max_inferences,
            "show_pruned": show_pruned,
            "scale": scale,
            "hold_ms": hold_ms,
            "step_ms": step_ms,
            "morph_ms": morph_ms,
            "substitution_motion": substitution_motion,
            "activation_glow": activation_glow,
        },
    )
    view = settings.gif_view
    width = settings.width
    frames_per_step = settings.frames_per_step
    max_frames = settings.max_frames
    max_steps = settings.max_steps
    max_events = settings.max_events
    max_inferences = settings.max_inferences
    show_pruned = settings.show_pruned
    scale = settings.scale
    hold_ms = settings.hold_ms
    step_ms = settings.step_ms
    morph_ms = settings.morph_ms
    substitution_motion = settings.substitution_motion
    activation_glow = settings.activation_glow
    progress_curve = settings.progress_curve
    settle_curve = settings.settle_curve
    width = _positive_integer("width", width, _MAX_DIMENSION)
    scale = _scale(scale)
    width = _positive_integer("scaled width", round(width * scale), _MAX_DIMENSION)
    max_frames = _positive_integer("max_frames", max_frames, _MAX_FRAMES)
    max_steps = _positive_integer("max_steps", max_steps, _MAX_STEPS)
    max_events = _positive_integer("max_events", max_events, _MAX_EVENTS)
    max_inferences = _positive_integer(
        "max_inferences", max_inferences, _MAX_INFERENCES
    )
    if not isinstance(show_pruned, bool):
        raise TypeError(f"show_pruned must be bool, got {type(show_pruned).__name__}")
    if frames_per_step is not None:
        frames_per_step = _positive_integer(
            "frames_per_step", frames_per_step, _MAX_FRAMES
        )
    hold_ms = _milliseconds("hold_ms", hold_ms)
    step_ms = _milliseconds("step_ms", step_ms, positive=True)
    morph_ms = _milliseconds("morph_ms", morph_ms)
    per_step = choose_frames_per_step(
        len(semantic_frames) - 1,
        explicit=frames_per_step,
        morph_ms=morph_ms,
        step_ms=step_ms,
        max_frames=max_frames,
    )
    lane = {"blocks": _block_animation, "graph": _graph_animation}.get(
        view, _side_by_side_animation
    )
    frames, durations, output_width, output_height = lane(
        semantic_frames,
        Pacing(
            width=width,
            per_step=per_step,
            hold_ms=hold_ms,
            morph_ms=morph_ms,
            motion=substitution_motion,
            activation=activation_glow,
            progress_curve=progress_curve,
            settle_curve=settle_curve,
            camera_release=settings.camera_release,
            min_scale=min_scale,
            max_growth=max_growth,
            drift=settings.drift,
            pack_effort=settings.pack_effort,
        ),
    )
    if len(frames) > max_frames:
        raise RuntimeError(f"rendered {len(frames)} frames; max_frames is {max_frames}")
    pixels = output_width * output_height * len(frames)
    if pixels > _MAX_TOTAL_PIXELS:
        raise RuntimeError(
            f"rendered animation has {pixels} pixels; limit is {_MAX_TOTAL_PIXELS}"
        )
    return frames, durations, output_width, output_height, synthetic


def _png(source: str, options: usvg.Options) -> Image.Image:
    tree = usvg.Tree.from_str(source, options)
    data = bytes(render(tree, (1, 0, 0, 0, 1, 0)))
    with Image.open(io.BytesIO(data)) as image:
        return image.convert("RGB")


def render_reduction_gif(
    input: str | Atom | Sequence[Atom],
    **options: Any,
) -> bytes:
    """Render a PeTTa reduction to GIF89a bytes without an HTTP server."""
    frames, durations, _width, _height, _synthetic = reduction_svgs(input, **options)
    svg_options = usvg.Options.default()
    svg_options.font_family = "monospace"
    svg_options.load_system_fonts()
    images = [_png(frame, svg_options) for frame in frames]
    output = io.BytesIO()
    try:
        images[0].save(
            output,
            format="GIF",
            save_all=True,
            append_images=images[1:],
            duration=durations,
            loop=0,
            disposal=2,
            optimize=False,
        )
    finally:
        for image in images:
            image.close()
    payload = output.getvalue()
    if not payload.startswith(b"GIF89a"):
        raise RuntimeError("Pillow did not produce a GIF89a image")
    if len(payload) > _MAX_OUTPUT_BYTES:
        raise RuntimeError(
            f"rendered GIF is {len(payload)} bytes; limit is {_MAX_OUTPUT_BYTES}"
        )
    return payload


def write_reduction_gif(
    path: str | Path,
    input: str | Atom | Sequence[Atom],
    **options: Any,
) -> Path:
    """Render ``input`` and atomically replace ``path`` with a GIF."""
    target = Path(path)
    if target.exists() and target.is_dir():
        raise IsADirectoryError(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = render_reduction_gif(input, **options)
    temporary: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            prefix=f".{target.name}.",
            suffix=".tmp",
            dir=target.parent,
            delete=False,
        ) as stream:
            temporary = Path(stream.name)
            stream.write(payload)
            stream.flush()
        temporary.replace(target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return target
