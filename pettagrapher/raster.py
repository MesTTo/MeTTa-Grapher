"""Purpose: turn completed PeTTa reduction frontiers into MeTTaLingo-style SVG frames
and encode them as an animated GIF entirely inside the Python process.
Assumes: callers pass a public PeTTa Space when existing rules or groundeds
are needed; source text is parsed by public ``metta.forms`` through
``parse_program_tops``.
Guarantees: built Atoms are never stringified for execution, caller Spaces are
not mutated, substitution transfers and optional pruned branches survive
rasterization, scale changes pixels rather than semantics, and every returned
payload is a bounded complete GIF89a image.
Owns resources: the renderer closes only its own Space copy, PNG buffers, and
Pillow images; ``write_reduction_gif`` atomically replaces its target.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/node.ts; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
"""

from __future__ import annotations

import base64
import io
import math
import tempfile
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import replace
from pathlib import Path
from typing import Any, Literal

from metta import Atom, Space
from metta import space as new_space
from PIL import Image
from resvg import render, usvg

from .blocks import (
    SITE_SETTINGS,
    boxes_to_primitives,
    ease,
    place_program,
    union,
)
from .blocks import (
    bounds as block_bounds,
)
from .blocks import (
    frame_svg as block_frame_svg,
)
from .blocks import (
    interpolate as interpolate_blocks,
)
from .color import CANVAS_BG
from .frames import graph_frame_svg, prepare_frame
from .frames import interpolate as interpolate_graph
from .gif import (
    frames_per_step as choose_frames_per_step,
)
from .graph import trace_frame
from .reduction import ReductionFrame, reduction_trace
from .serialize import is_definition, prepare_source_query
from .settings import (
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    settings_from_space,
)
from .substitution import (
    SubstitutionMotion,
    geometry_records,
    interpolate_substitutions,
    require_substitution_motion,
    substitution_overlay_svg,
)

GifView = Literal["blocks", "graph", "side-by-side"]

_MAX_DIMENSION = 4096
_MAX_FRAMES = 360
_MAX_STEPS = 10_000
_MAX_EVENTS = 10_000_000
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
        with base.copy() as scratch:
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
) -> tuple[list[ReductionFrame], bool, GrapherSettings]:
    with _scratch(base) as scratch:
        query = (
            prepare_source_query(scratch, value)
            if isinstance(value, str)
            else _atom_query(scratch, value)
        )
        settings = override_settings(
            settings_from_space(scratch, settings_space),
            **overrides,
        )
        reduction = reduction_trace(
            scratch,
            query,
            max_steps=settings.max_steps,
            show_pruned=settings.show_pruned,
            max_events=settings.max_events,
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
                ease(step / per_step),
                round(hold_ms if step == per_step else transition_ms),
            )


def _block_animation(
    semantic_frames: list[ReductionFrame],
    width: int,
    per_step: int,
    hold_ms: float,
    morph_ms: float,
    motion: SubstitutionMotion,
) -> tuple[list[str], list[int], int, int]:
    frontiers = [frame.frontier for frame in semantic_frames]
    boxes = [place_program(frontier, SITE_SETTINGS) for frontier in frontiers]
    primitives = [boxes_to_primitives(frame, SITE_SETTINGS) for frame in boxes]
    viewbox = block_bounds(boxes[0], SITE_SETTINGS)
    for frame in boxes[1:]:
        viewbox = union(viewbox, block_bounds(frame, SITE_SETTINGS))
    height = max(1, round(width * viewbox[3] / viewbox[2]))
    substitutions: list[tuple[dict[str, Any], ...]] = []
    prior_nodes: list[dict[str, Any]] = []
    for semantic_frame, frame_primitives in zip(
        semantic_frames,
        primitives,
        strict=True,
    ):
        current_nodes = [
            {
                "text": primitive.text,
                "key": primitive.key,
                "x": primitive.x,
                "y": primitive.y,
                "fill": primitive.fill,
                "width": max(26, len(primitive.text) * SITE_SETTINGS.unit_width + 10),
            }
            for primitive in frame_primitives
            if primitive.kind == "text"
        ]
        substitutions.append(
            geometry_records(
                semantic_frame.binding_sets,
                current_nodes,
                prior_nodes,
                fallback_x=viewbox[0] + viewbox[2] / 2,
                fallback_y=viewbox[1] + SITE_SETTINGS.unit_height,
                motion=motion,
            )
        )
        prior_nodes.extend(current_nodes)

    def render_frame(
        frame_primitives: list[Any],
        placements: tuple[Any, ...],
    ) -> str:
        target_paths = {
            placement.target_key.replace("t:", "b:", 1)
            for placement in placements
            if placement.target_key.startswith("t:")
        }
        highlighted = [
            replace(
                primitive,
                stroke="#f2cc60",
                stroke_width=motion.target_stroke_width,
            )
            if primitive.key in target_paths
            else primitive
            for primitive in frame_primitives
        ]
        overlay = substitution_overlay_svg(
            placements,
            motion=motion,
        )
        return block_frame_svg(
            highlighted,
            viewbox,
            width,
            height,
            SITE_SETTINGS.canvas,
            overlay=overlay,
        )

    frames = [
        render_frame(
            primitives[0],
            interpolate_substitutions(substitutions[0], substitutions[0], 1, motion),
        )
    ]
    durations = [round(hold_ms)]
    for index, amount, duration in _transition_samples(
        len(primitives), per_step, hold_ms, morph_ms
    ):
        frames.append(
            render_frame(
                interpolate_blocks(primitives[index - 1], primitives[index], amount),
                interpolate_substitutions(
                    substitutions[index - 1],
                    substitutions[index],
                    amount,
                    motion,
                ),
            )
        )
        durations.append(duration)
    return frames, durations, width, height


def _graph_animation(
    semantic_frames: list[ReductionFrame],
    width: int,
    per_step: int,
    hold_ms: float,
    morph_ms: float,
    motion: SubstitutionMotion,
) -> tuple[list[str], list[int], int, int]:
    height = max(1, round(width * 0.5))
    prepared = []
    prior_nodes: list[dict[str, Any]] = []
    for semantic_frame in semantic_frames:
        frame = trace_frame(semantic_frame.frontier, answer=False, active=False)
        frame["substitutions"] = geometry_records(
            semantic_frame.binding_sets,
            frame["nodes"],
            prior_nodes,
            fallback_x=400,
            fallback_y=40,
            motion=motion,
        )
        prepared.append(prepare_frame(frame))
        prior_nodes.extend(frame["nodes"])
    frames = [
        graph_frame_svg(
            interpolate_graph(prepared[0], prepared[0], 1, motion),
            width,
            height,
            motion=motion,
        )
    ]
    durations = [round(hold_ms)]
    for index, amount, duration in _transition_samples(
        len(prepared), per_step, hold_ms, morph_ms
    ):
        frames.append(
            graph_frame_svg(
                interpolate_graph(prepared[index - 1], prepared[index], amount, motion),
                width,
                height,
                motion=motion,
            )
        )
        durations.append(duration)
    return frames, durations, width, height


def _svg_data(source: str) -> str:
    return "data:image/svg+xml;base64," + base64.b64encode(source.encode()).decode()


def _side_by_side_animation(
    semantic_frames: list[ReductionFrame],
    width: int,
    per_step: int,
    hold_ms: float,
    morph_ms: float,
    motion: SubstitutionMotion,
) -> tuple[list[str], list[int], int, int]:
    graph_frames, durations, _, _ = _graph_animation(
        semantic_frames,
        720,
        per_step,
        hold_ms,
        morph_ms,
        motion,
    )
    block_frames, block_durations, _, _ = _block_animation(
        semantic_frames,
        720,
        per_step,
        hold_ms,
        morph_ms,
        motion,
    )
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
    show_pruned: bool | None = None,
    scale: float | None = None,
    hold_ms: float | None = None,
    step_ms: float | None = None,
    morph_ms: float | None = None,
    substitution_motion: SubstitutionMotion | None = None,
    settings_space: str = DEFAULT_SETTINGS_SPACE,
) -> tuple[list[str], list[int], int, int, bool]:
    """Return frames using explicit options, then MeTTa equations, then defaults."""
    value = _validate_input(input)
    if space is not None and not isinstance(space, Space):
        raise TypeError(f"space must be a metta Space, got {type(space).__name__}")
    if substitution_motion is not None:
        substitution_motion = require_substitution_motion(substitution_motion)
    semantic_frames, synthetic, settings = _reduction_frames(
        value,
        space,
        settings_space,
        {
            "gif_view": view,
            "width": width,
            "frames_per_step": frames_per_step,
            "max_frames": max_frames,
            "max_steps": max_steps,
            "max_events": max_events,
            "show_pruned": show_pruned,
            "scale": scale,
            "hold_ms": hold_ms,
            "step_ms": step_ms,
            "morph_ms": morph_ms,
            "substitution_motion": substitution_motion,
        },
    )
    view = settings.gif_view
    width = settings.width
    frames_per_step = settings.frames_per_step
    max_frames = settings.max_frames
    max_steps = settings.max_steps
    max_events = settings.max_events
    show_pruned = settings.show_pruned
    scale = settings.scale
    hold_ms = settings.hold_ms
    step_ms = settings.step_ms
    morph_ms = settings.morph_ms
    substitution_motion = settings.substitution_motion
    width = _positive_integer("width", width, _MAX_DIMENSION)
    scale = _scale(scale)
    width = _positive_integer("scaled width", round(width * scale), _MAX_DIMENSION)
    max_frames = _positive_integer("max_frames", max_frames, _MAX_FRAMES)
    max_steps = _positive_integer("max_steps", max_steps, _MAX_STEPS)
    max_events = _positive_integer("max_events", max_events, _MAX_EVENTS)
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
    if view == "blocks":
        frames, durations, output_width, output_height = _block_animation(
            semantic_frames,
            width,
            per_step,
            hold_ms,
            morph_ms,
            substitution_motion,
        )
    elif view == "graph":
        frames, durations, output_width, output_height = _graph_animation(
            semantic_frames,
            width,
            per_step,
            hold_ms,
            morph_ms,
            substitution_motion,
        )
    else:
        frames, durations, output_width, output_height = _side_by_side_animation(
            semantic_frames,
            width,
            per_step,
            hold_ms,
            morph_ms,
            substitution_motion,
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
