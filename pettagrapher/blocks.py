"""Purpose: port MeTTaLingo's profile-based nested-block layout, pulled-point
geometry, and SVG primitives for static pages and reduction frames.
Guarantees: block metrics, form stacking, colors, path geometry, and primitive
ordering match ``packages/grapher/src/block`` at upstream commit
``a9a5e7f0c0db3da26af244ba8dcc4762bae8560a``.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/layout.ts; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[source: https://github.com/pbeshai/d3-interpolate-path/blob/293005eccefffaeff7b132a7c49ebd6f5e187c0f/src/interpolatePath.js; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[source: https://github.com/vuejs/core/blob/d63616ca17de965ed32dcb449a4c5cd9982f15d2/packages/runtime-core/src/components/BaseTransition.ts#L228-L241; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import html
import math
import re
from dataclasses import dataclass, field
from typing import Any, Literal

from metta import Atom, Expression, Variable

from .color import atom_role, display_glyph, lerp_color

FONT = "Iosevka, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
_IF_LIKE = frozenset(("if", "and", "or"))
_LAMBDA_LIKE = frozenset(
    ("=", "let", "let*", "match", "function", "lambda", "|->", "sealed", "chain")
)
_COND_LIKE = frozenset(
    (
        "case",
        "cond",
        "superpose",
        "hyperpose",
        "collapse",
        "unify",
        "par-map",
        "par-filter",
        "par-forall",
        "par-any",
        "race",
    )
)
_NUMBER = re.compile(r"-?\d+(?:\.\d+)?")
_PULL = 0.39


@dataclass(frozen=True)
class BlockSettings:
    font_size: int = 17
    unit_width: float = 10
    unit_height: int = 26
    radius: int = 12
    radius_adj: int = 9
    cutoff: int = 14
    canvas: str = "#1b1d23"
    bkg_color: str = "#21262d"
    background_block_color: str = "#2b313b"
    outline_block_color: str = "#3d444d"
    form_color: str = "#e6edf3"
    identifier_color: str = "#e6edf3"
    literal_color: str = "#79c0ff"
    string_color: str = "#a5d6ff"
    operator_color: str = "#ff7b72"
    spaceref_color: str = "#ffa657"
    at_color: str = "#d2a8ff"
    hole_fill: str = "#ffa657"
    hole_text: str = "#1b1d23"
    selected_color: str = "#f2cc60"
    selected_atom_color: str = "#1b1d23"


@dataclass(frozen=True)
class BlockMotion:
    """Orthogonal transition policy for nested block geometry."""

    axis_order: Literal["horizontal-first", "vertical-first"] = "horizontal-first"
    axis_split: float = 0.5
    content_exit_end: float = 0.25
    content_enter_start: float = 0.75
    topology_exit_end: float = 0.5
    topology_enter_start: float = 0.5

    def __post_init__(self) -> None:
        if self.axis_order not in ("horizontal-first", "vertical-first"):
            raise ValueError(
                "axis_order must be 'horizontal-first' or 'vertical-first', got "
                f"{self.axis_order!r}"
            )
        if (
            isinstance(self.axis_split, bool)
            or not isinstance(self.axis_split, (int, float))
            or not math.isfinite(self.axis_split)
            or not 0 < self.axis_split < 1
        ):
            raise ValueError("axis_split must be a finite number between 0 and 1")
        for name in (
            "content_exit_end",
            "content_enter_start",
            "topology_exit_end",
            "topology_enter_start",
        ):
            value = getattr(self, name)
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                or not 0 < value < 1
            ):
                raise ValueError(f"{name} must be a finite number between 0 and 1")
        if self.content_exit_end > self.content_enter_start:
            raise ValueError(
                "content_exit_end must not exceed content_enter_start"
            )
        if self.topology_exit_end > self.topology_enter_start:
            raise ValueError(
                "topology_exit_end must not exceed topology_enter_start"
            )

    def to_json(self) -> dict[str, str | float]:
        return {
            "axisOrder": self.axis_order,
            "axisSplit": self.axis_split,
            "contentExitEnd": self.content_exit_end,
            "contentEnterStart": self.content_enter_start,
            "topologyExitEnd": self.topology_exit_end,
            "topologyEnterStart": self.topology_enter_start,
        }


DEFAULT_BLOCK_MOTION = BlockMotion()


def require_block_motion(value: Any) -> BlockMotion:
    if not isinstance(value, BlockMotion):
        raise TypeError(
            f"block_motion must be a BlockMotion, got {type(value).__name__}"
        )
    return value


SITE_SETTINGS = BlockSettings()
TEAL_SETTINGS = BlockSettings(
    canvas="#002F36",
    bkg_color="#002F36",
    background_block_color="#003A42",
    outline_block_color="#005A65",
    form_color="#0082D6",
    identifier_color="#30A1B6",
    literal_color="#FFC732",
    string_color="#79E7B0",
    operator_color="#0082D6",
    spaceref_color="#30A1B6",
    at_color="#30A1B6",
    hole_fill="#FCE13E",
    hole_text="#002F36",
    selected_color="#E60000",
    selected_atom_color="#FFFFFF",
)


@dataclass
class ProfileRow:
    x: float
    h: float


@dataclass
class BlockBox:
    kind: Literal["atom", "hole", "expr"]
    path: tuple[int, ...]
    x: float
    y: float
    w: float
    h: float
    depth: int
    text: str = ""
    color: str = ""
    orient: Literal["h", "v"] = "h"
    fill: str = ""
    outline: str = ""
    header_exception: bool = False
    children: list[BlockBox] = field(default_factory=list)
    right_profile: list[ProfileRow] = field(default_factory=list)
    left_profile: list[ProfileRow] = field(default_factory=list)
    role: str = ""


@dataclass
class Primitive:
    kind: Literal["path", "text", "hit"]
    key: str
    opacity: float = 1
    path: str = ""
    tx: float = 0
    ty: float = 0
    fill: str = ""
    stroke: str = ""
    stroke_width: float = 1
    x: float = 0
    y: float = 0
    text: str = ""
    size: float = 0
    weight: bool = False
    w: float = 0
    h: float = 0
    data_path: str | None = None


def settings(palette: str = "site") -> BlockSettings:
    if palette == "site":
        return SITE_SETTINGS
    if palette == "teal":
        return TEAL_SETTINGS
    raise ValueError(f"palette must be 'site' or 'teal', got {palette!r}")


def _glyph_color(atom: Atom, is_head: bool, s: BlockSettings) -> str:
    role = atom_role(atom)
    if role == "number":
        return s.literal_color
    if role == "string":
        return s.string_color
    if role in ("operator", "control"):
        return s.operator_color
    if role == "parallel":
        return "#39c5cf"
    if role == "join":
        return "#39c5cf"
    if role == "async":
        return s.at_color
    if role == "spaceref":
        return s.spaceref_color
    if role == "at":
        return s.at_color
    return s.form_color if is_head else s.identifier_color


def _block_colors(depth: int, s: BlockSettings) -> tuple[str, str]:
    fill = s.background_block_color if depth % 2 == 0 else s.bkg_color
    return fill, s.outline_block_color


def _classify(head: str, unit: float) -> tuple[int, float, bool] | None:
    if head in _IF_LIKE:
        return 2, unit, False
    if head in _LAMBDA_LIKE:
        return 2, unit, True
    if head in _COND_LIKE:
        return 1, unit, False
    return None


def _layout_row(
    boxes: list[BlockBox], start: float, unit: float
) -> tuple[float, float]:
    x = start
    height = 0.0
    right = start
    for box in boxes:
        box.x = x
        box.y = 0
        right = x + box.w
        height = max(height, box.h)
        x = right + unit
    return right, height


def _build(
    atom: Atom, depth: int, path: tuple[int, ...], is_head: bool, s: BlockSettings
) -> BlockBox:
    unit = s.unit_width
    if isinstance(atom, Variable):
        text = str(atom)
        return BlockBox(
            "hole", path, 0, 0, len(text) * unit + unit, s.unit_height, depth, text=text
        )
    if not isinstance(atom, Expression):
        source = str(atom)
        text = display_glyph(source)
        role = atom_role(atom)
        return BlockBox(
            "atom",
            path,
            0,
            0,
            len(text.encode("utf-16-le", errors="surrogatepass")) / 2 * unit,
            s.unit_height,
            depth,
            text=text,
            color=_glyph_color(atom, is_head, s),
            role=role,
        )
    items = atom.children
    fill, outline = _block_colors(depth, s)
    if not items:
        width = 3 * unit
        return BlockBox(
            "expr",
            path,
            0,
            0,
            width,
            s.unit_height,
            depth,
            fill=fill,
            outline=outline,
            right_profile=[ProfileRow(width, s.unit_height)],
            left_profile=[ProfileRow(0, s.unit_height)],
        )
    headed = len(items) >= 2 and not isinstance(items[0], Expression)
    children = [
        _build(
            child,
            depth if headed and index == 0 else depth + 1,
            (*path, index),
            headed and index == 0,
            s,
        )
        for index, child in enumerate(items)
    ]
    total_chars = sum(child.w for child in children) / unit
    classification = (
        _classify(str(items[0]), unit) if headed and len(children) >= 2 else None
    )
    stacks = (
        classification is not None
        and total_chars >= s.cutoff
        and len(children) > classification[0]
    )
    if not stacks:
        right, height = _layout_row(children, unit, unit)
        width = right + (unit if children[-1].kind != "expr" else 0)
        return BlockBox(
            "expr",
            path,
            0,
            0,
            width,
            height,
            depth,
            fill=fill,
            outline=outline,
            children=children,
            right_profile=[ProfileRow(width, height)],
            left_profile=[ProfileRow(0, height)],
        )
    header_items, indent, header_exception = classification
    header = children[:header_items]
    body = children[header_items:]
    right, height = _layout_row(header, unit, unit)
    right_profile = [
        ProfileRow(right + (unit if header[-1].kind != "expr" else 0), height)
    ]
    left_profile = [ProfileRow(0, height)]
    cursor = height
    for child in body:
        child.x = indent
        child.y = cursor
        cursor += child.h
        right_profile.append(
            ProfileRow(
                indent + child.w + (unit if child.kind != "expr" else 0), child.h
            )
        )
        left_profile.append(ProfileRow(0, child.h))
    return BlockBox(
        "expr",
        path,
        0,
        0,
        max(row.x for row in right_profile),
        cursor,
        depth,
        orient="v",
        fill=fill,
        outline=outline,
        header_exception=header_exception,
        children=children,
        right_profile=right_profile,
        left_profile=left_profile,
    )


def _place(box: BlockBox, origin_x: float, origin_y: float) -> None:
    box.x += origin_x
    box.y += origin_y
    if box.kind == "expr":
        for child in box.children:
            _place(child, box.x, box.y)


def place_program(
    atoms: list[Atom], s: BlockSettings = SITE_SETTINGS
) -> list[BlockBox]:
    boxes: list[BlockBox] = []
    cursor = 0.0
    for index, atom in enumerate(atoms):
        box = _build(atom, 0, (index,), False, s)
        _place(box, 0, cursor)
        boxes.append(box)
        cursor += box.h + s.unit_height
    return boxes


def _fmt(value: float) -> str:
    rounded = round(value, 2)
    return str(int(rounded)) if rounded == int(rounded) else str(rounded)


def _rotate(x: float, y: float, degrees: float) -> tuple[float, float]:
    angle = math.radians(degrees)
    return x * math.cos(angle) - y * math.sin(angle), x * math.sin(
        angle
    ) + y * math.cos(angle)


def _path(points: list[tuple[float, float, float, float, float, float]]) -> str:
    if not points:
        return ""
    result = f"M {_fmt(points[0][2])} {_fmt(points[0][3])}"
    for index, previous in enumerate(points):
        current = points[(index + 1) % len(points)]
        vector_x = current[2] - previous[2]
        vector_y = current[3] - previous[3]
        first_x, first_y = _rotate(vector_x, vector_y, previous[5])
        second_x, second_y = _rotate(-vector_x, -vector_y, current[1])
        result += (
            f" C {_fmt(previous[2] + previous[4] * first_x)}"
            f" {_fmt(previous[3] + previous[4] * first_y)}"
            f" {_fmt(current[2] + current[0] * second_x)}"
            f" {_fmt(current[3] + current[0] * second_y)}"
            f" {_fmt(current[2])} {_fmt(current[3])}"
        )
    return result + " Z"


def rounded_rect_path(width: float, height: float, initial_radius: float) -> str:
    radius = (
        math.floor(width / 2) if width < 2 * initial_radius else round(initial_radius)
    )
    straight_x = max(0, width - 2 * radius)
    straight_y = max(0, height - 2 * radius)
    point = tuple[float, float, float, float, float, float]
    points: list[point] = [
        (_PULL, 0, 0, radius, _PULL, -45),
        (_PULL, 45, radius, 0, 0, 0),
        (0, 0, radius + straight_x, 0, _PULL, -45),
        (_PULL, 45, 2 * radius + straight_x, radius, 0, 0),
        (0, 0, 2 * radius + straight_x, radius + straight_y, _PULL, -45),
        (_PULL, 45, radius + straight_x, 2 * radius + straight_y, 0, 0),
        (0, 0, radius, 2 * radius + straight_y, _PULL, -45),
        (_PULL, 45, 0, radius + straight_y, _PULL, 0),
    ]
    return _path(points)


def _sign3(first: float, second: float, polarity: int) -> int:
    return polarity if first > second else 0 if first == second else -polarity


def _augment(
    polarity: int, initial: float, rows: list[ProfileRow]
) -> list[list[float]]:
    result: list[list[float]] = []
    previous = initial
    for row in rows:
        result.append([row.x, row.h, _sign3(row.x, previous, polarity), 0])
        previous = row.x
    following = initial
    for row in reversed(result):
        row[3] = _sign3(row[0], following, polarity)
        following = row[0]
    return result


def _four_points(
    polarity: int,
    row_number: int,
    offset: float,
    longer_previous: float,
    longer_next: float,
    initial_height: float,
    final_height: float,
    radius: float,
) -> list[tuple[float, float, float, float, float, float]]:
    y1 = 2 * row_number * radius + initial_height
    y2 = y1 + polarity * radius
    y3 = 2 * row_number * radius + polarity * radius + final_height
    y4 = 2 * row_number * radius + polarity * 2 * radius + final_height
    x1 = offset - polarity * longer_previous * radius
    x4 = offset - polarity * longer_next * radius
    return [
        (_PULL, 0, x1, y1, _PULL, longer_previous * -45),
        (_PULL, longer_previous * 45, offset, y2, _PULL, 0),
        (_PULL, 0, offset, y3, _PULL, longer_next * -45),
        (_PULL, longer_next * 45, x4, y4, _PULL, 0),
    ]


def rounded_backing_path(box: BlockBox, radius: float) -> str:
    right_rows = [ProfileRow(row.x, row.h - 2 * radius) for row in box.right_profile]
    left_rows = [ProfileRow(row.x, row.h - 2 * radius) for row in box.left_profile]
    points: list[tuple[float, float, float, float, float, float]] = []
    row_number = 0
    total_height = 0.0
    augmented = _augment(1, 0, right_rows)
    if box.header_exception and augmented:
        augmented[0][3] = abs(augmented[0][3])
    for width, height, previous, following in augmented:
        points.extend(
            _four_points(
                1,
                row_number,
                width,
                previous,
                following,
                total_height,
                total_height + height,
                radius,
            )
        )
        row_number += 1
        total_height += height
    for width, height, previous, following in _augment(
        -1, math.inf, list(reversed(left_rows))
    ):
        points.extend(
            _four_points(
                -1,
                row_number,
                width,
                previous,
                following,
                total_height,
                total_height - height,
                radius,
            )
        )
        row_number -= 1
        total_height -= height
    return _path(points)


def _path_key(path: tuple[int, ...]) -> str:
    return "[" + ",".join(str(item) for item in path) + "]"


def boxes_to_primitives(
    boxes: list[BlockBox], s: BlockSettings = SITE_SETTINGS
) -> list[Primitive]:
    primitives: list[Primitive] = []

    def draw(box: BlockBox) -> None:
        key = _path_key(box.path)
        if box.kind == "expr":
            path = (
                rounded_rect_path(box.w, box.h, s.radius)
                if box.orient == "h"
                else rounded_backing_path(box, s.radius)
            )
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=path,
                    tx=box.x,
                    ty=box.y,
                    fill=box.fill,
                    stroke=box.outline,
                    data_path=key,
                )
            )
            if not box.children:
                primitives.append(
                    Primitive(
                        "text",
                        f"t:{key}",
                        x=box.x + box.w / 2,
                        y=box.y + box.h / 2,
                        text="()",
                        fill=s.identifier_color,
                        size=s.font_size,
                    )
                )
            for child in box.children:
                draw(child)
            return
        if box.kind == "hole":
            height = s.font_size + 6
            y = box.y + (box.h - height) / 2
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=rounded_rect_path(box.w, height, height / 2),
                    tx=box.x,
                    ty=y,
                    fill=s.hole_fill,
                    stroke="none",
                    data_path=key,
                )
            )
            primitives.append(
                Primitive(
                    "text",
                    f"t:{key}",
                    x=box.x + box.w / 2,
                    y=box.y + box.h / 2,
                    text=box.text,
                    fill=s.hole_text,
                    size=s.font_size,
                    weight=True,
                )
            )
            return
        if box.role == "join":
            bar_height = 8
            primitives.append(
                Primitive(
                    "path",
                    f"b:{key}",
                    path=rounded_rect_path(box.w, bar_height, 2),
                    tx=box.x,
                    ty=box.y + (box.h - bar_height) / 2,
                    fill=box.color,
                    stroke="none",
                    data_path=key,
                )
            )
            primitives.append(
                Primitive(
                    "text",
                    f"t:{key}",
                    x=box.x + box.w / 2,
                    y=box.y + box.h / 2,
                    text=box.text,
                    fill="#0d1117",
                    size=9,
                )
            )
            return
        primitives.append(
            Primitive(
                "hit", f"r:{key}", x=box.x, y=box.y, w=box.w, h=box.h, data_path=key
            )
        )
        primitives.append(
            Primitive(
                "text",
                f"t:{key}",
                x=box.x + box.w / 2,
                y=box.y + box.h / 2,
                text=box.text,
                fill=box.color,
                size=s.font_size,
            )
        )

    for root in boxes:
        draw(root)
    return primitives


def bounds(
    boxes: list[BlockBox], s: BlockSettings = SITE_SETTINGS
) -> tuple[float, float, float, float]:
    if not boxes:
        return 0, 0, 1, 1
    minimum_x = min(box.x for box in boxes)
    minimum_y = min(box.y for box in boxes)
    maximum_x = max(box.x + box.w for box in boxes)
    maximum_y = max(box.y + box.h for box in boxes)
    padding = s.unit_height
    return (
        minimum_x - padding,
        minimum_y - padding,
        maximum_x - minimum_x + 2 * padding,
        maximum_y - minimum_y + 2 * padding,
    )


def union(
    first: tuple[float, float, float, float], second: tuple[float, float, float, float]
) -> tuple[float, float, float, float]:
    x = min(first[0], second[0])
    y = min(first[1], second[1])
    return (
        x,
        y,
        max(first[0] + first[2], second[0] + second[2]) - x,
        max(first[1] + first[3], second[1] + second[3]) - y,
    )


def _primitive_svg(primitives: list[Primitive]) -> str:
    output: list[str] = []
    for primitive in primitives:
        if primitive.kind == "path":
            data = (
                f' data-path="{html.escape(primitive.data_path, quote=True)}"'
                if primitive.data_path
                else ""
            )
            output.append(
                f'<path class="blk-block" d="{primitive.path}" transform="translate({_fmt(primitive.tx)} {_fmt(primitive.ty)})" fill="{primitive.fill}" stroke="{primitive.stroke}" stroke-width="{_fmt(primitive.stroke_width)}" opacity="{_fmt(primitive.opacity)}"{data}/>'
            )
        elif primitive.kind == "text":
            weight = ' font-weight="600"' if primitive.weight else ""
            output.append(
                f'<text class="{"blk-hole-text" if primitive.weight else "blk-glyph"}" x="{_fmt(primitive.x)}" y="{_fmt(primitive.y)}" font-size="{_fmt(primitive.size)}" fill="{primitive.fill}" opacity="{_fmt(primitive.opacity)}" text-anchor="middle" dominant-baseline="central" font-family="{FONT}"{weight}>{html.escape(primitive.text)}</text>'
            )
    return "".join(output)


def frame_svg(
    primitives: list[Primitive],
    viewbox: tuple[float, float, float, float],
    width: int,
    height: int,
    background: str,
    *,
    overlay: str = "",
) -> str:
    x, y, view_width, view_height = viewbox
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="{_fmt(x)} {_fmt(y)} {_fmt(view_width)} {_fmt(view_height)}">'
        f'<rect x="{_fmt(x)}" y="{_fmt(y)}" width="{_fmt(view_width)}" height="{_fmt(view_height)}" fill="{background}"/>'
        f"{_primitive_svg(primitives)}{overlay}</svg>"
    )


def block_svg(atoms: list[Atom], *, palette: str = "site") -> str:
    chosen = settings(palette)
    boxes = place_program(atoms, chosen)
    viewbox = bounds(boxes, chosen)
    width = max(1, round(viewbox[2]))
    height = max(1, round(viewbox[3]))
    return frame_svg(
        boxes_to_primitives(boxes, chosen), viewbox, width, height, chosen.canvas
    )


def _lerp(first: float, second: float, amount: float) -> float:
    return first + (second - first) * amount


def _split_cubic(
    points: list[tuple[float, float]], amount: float
) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    levels = [points]
    while len(levels[-1]) > 1:
        levels.append(
            [
                (
                    _lerp(first[0], second[0], amount),
                    _lerp(first[1], second[1], amount),
                )
                for first, second in zip(levels[-1], levels[-1][1:])
            ]
        )
    return (
        [level[0] for level in levels],
        [level[-1] for level in reversed(levels)],
    )


def _split_cubic_count(
    points: list[tuple[float, float]], count: int
) -> list[list[tuple[float, float]]]:
    remaining = points
    output = []
    for index in range(count - 1):
        left, remaining = _split_cubic(remaining, 1 / (count - index))
        output.append(left)
    output.append(remaining)
    return output


def _cubic_path(
    path: str,
) -> tuple[tuple[float, float], list[list[tuple[float, float]]]]:
    values = [float(value) for value in _NUMBER.findall(path)]
    if len(values) < 8 or (len(values) - 2) % 6:
        raise ValueError(
            f"block path must contain M followed by cubic segments: {path}"
        )
    start = (values[0], values[1])
    segments = []
    previous = start
    for offset in range(2, len(values), 6):
        segment = [
            previous,
            (values[offset], values[offset + 1]),
            (values[offset + 2], values[offset + 3]),
            (values[offset + 4], values[offset + 5]),
        ]
        segments.append(segment)
        previous = segment[-1]
    return start, segments


def _extend_cubics(
    segments: list[list[tuple[float, float]]], count: int
) -> list[list[tuple[float, float]]]:
    if len(segments) == count:
        return segments
    distribution = [0] * len(segments)
    ratio = len(segments) / count
    for index in range(count):
        distribution[min(len(segments) - 1, math.floor(ratio * index))] += 1
    return [
        split
        for segment, segment_count in zip(segments, distribution, strict=True)
        for split in _split_cubic_count(segment, segment_count)
    ]


def _reverse_cubics(
    segments: list[list[tuple[float, float]]],
) -> list[list[tuple[float, float]]]:
    """Reverse one closed contour while preserving each cubic's geometry."""
    return [
        [segment[3], segment[2], segment[1], segment[0]]
        for segment in reversed(segments)
    ]


def _normalized_starts(
    segments: list[list[tuple[float, float]]],
) -> list[tuple[float, float]]:
    points = [segment[0] for segment in segments]
    minimum_x = min(point[0] for point in points)
    maximum_x = max(point[0] for point in points)
    minimum_y = min(point[1] for point in points)
    maximum_y = max(point[1] for point in points)
    width = max(1e-9, maximum_x - minimum_x)
    height = max(1e-9, maximum_y - minimum_y)
    return [
        ((point[0] - minimum_x) / width, (point[1] - minimum_y) / height)
        for point in points
    ]


def _align_closed_cubics(
    first: list[list[tuple[float, float]]],
    second: list[list[tuple[float, float]]],
) -> list[list[tuple[float, float]]]:
    """Choose the winding and cyclic origin with least normalized travel."""
    first_points = _normalized_starts(first)
    best: list[list[tuple[float, float]]] | None = None
    best_score = math.inf
    for reversed_winding, winding in (
        (False, second),
        (True, _reverse_cubics(second)),
    ):
        for offset in range(len(winding)):
            candidate = winding[offset:] + winding[:offset]
            candidate_points = _normalized_starts(candidate)
            score = sum(
                (source[0] - target[0]) ** 2 + (source[1] - target[1]) ** 2
                for source, target in zip(first_points, candidate_points, strict=True)
            )
            # Equal-cost contours retain their original winding and origin.
            score += (1e-12 if reversed_winding else 0) + offset * 1e-15
            if score < best_score:
                best = candidate
                best_score = score
    assert best is not None
    return best


def _cubics_path(segments: list[list[tuple[float, float]]]) -> str:
    start = segments[0][0]
    output = [f"M {_fmt(start[0])} {_fmt(start[1])}"]
    for segment in segments:
        output.append(
            " C "
            + " ".join(
                _fmt(value) for point in segment[1:] for value in point
            )
        )
    return "".join(output) + " Z"


def _absolute_cubics(primitive: Primitive) -> list[list[tuple[float, float]]]:
    _start, segments = _cubic_path(primitive.path)
    return [
        [(point[0] + primitive.tx, point[1] + primitive.ty) for point in segment]
        for segment in segments
    ]


def _cubic_bounds(
    segments: list[list[tuple[float, float]]],
) -> tuple[float, float, float, float]:
    points = [point for segment in segments for point in segment]
    minimum_x = min(point[0] for point in points)
    maximum_x = max(point[0] for point in points)
    minimum_y = min(point[1] for point in points)
    maximum_y = max(point[1] for point in points)
    return minimum_x, minimum_y, maximum_x - minimum_x, maximum_y - minimum_y


def _bridge_cubics(
    segments: list[list[tuple[float, float]]],
    source_bounds: tuple[float, float, float, float],
    bridge_bounds: tuple[float, float, float, float],
    x_amount: float,
    y_amount: float,
    *,
    entering: bool,
) -> list[list[tuple[float, float]]]:
    source_x, source_y, source_width, source_height = source_bounds
    bridge_x, bridge_y, bridge_width, bridge_height = bridge_bounds
    output = []
    for segment in segments:
        transformed = []
        for point_x, point_y in segment:
            unit_x = (point_x - source_x) / max(source_width, 1e-9)
            unit_y = (point_y - source_y) / max(source_height, 1e-9)
            bridge_point_x = bridge_x + unit_x * bridge_width
            bridge_point_y = bridge_y + unit_y * bridge_height
            if entering:
                transformed.append(
                    (
                        _lerp(bridge_point_x, point_x, x_amount),
                        _lerp(bridge_point_y, point_y, y_amount),
                    )
                )
            else:
                transformed.append(
                    (
                        _lerp(point_x, bridge_point_x, x_amount),
                        _lerp(point_y, bridge_point_y, y_amount),
                    )
                )
        output.append(transformed)
    return output


def _axis_amounts(amount: float, motion: BlockMotion) -> tuple[float, float]:
    """Return independently eased x/y progress for an orthogonal route."""
    first = ease(min(1.0, amount / motion.axis_split))
    second = ease(max(0.0, (amount - motion.axis_split) / (1 - motion.axis_split)))
    return (
        (first, second) if motion.axis_order == "horizontal-first" else (second, first)
    )


def _content_amounts(amount: float, motion: BlockMotion) -> tuple[float, float]:
    """Return disjoint exit and enter progress for structural descendants."""
    return (
        min(1.0, amount / motion.content_exit_end),
        max(
            0.0,
            (amount - motion.content_enter_start)
            / (1 - motion.content_enter_start),
        ),
    )


def _topology_handoff(
    old: Primitive,
    new: Primitive,
    amount: float,
    motion: BlockMotion,
) -> Primitive:
    """Switch contour topology inside one non-collapsing semantic container."""
    old_segments = _absolute_cubics(old)
    new_segments = _absolute_cubics(new)
    old_bounds = _cubic_bounds(old_segments)
    new_bounds = _cubic_bounds(new_segments)
    bridge_amount = (motion.topology_exit_end + motion.topology_enter_start) / 2
    bridge_bounds = (
        _lerp(old_bounds[0], new_bounds[0], bridge_amount),
        _lerp(old_bounds[1], new_bounds[1], bridge_amount),
        _lerp(old_bounds[2], new_bounds[2], bridge_amount),
        _lerp(old_bounds[3], new_bounds[3], bridge_amount),
    )
    if amount <= motion.topology_exit_end:
        progress = amount / motion.topology_exit_end
        x_amount, y_amount = _axis_amounts(progress, motion)
        segments = _bridge_cubics(
            old_segments,
            old_bounds,
            bridge_bounds,
            x_amount,
            y_amount,
            entering=False,
        )
    elif amount < motion.topology_enter_start:
        segments = _bridge_cubics(
            old_segments,
            old_bounds,
            bridge_bounds,
            1,
            1,
            entering=False,
        )
    else:
        progress = (amount - motion.topology_enter_start) / (
            1 - motion.topology_enter_start
        )
        x_amount, y_amount = _axis_amounts(progress, motion)
        segments = _bridge_cubics(
            new_segments,
            new_bounds,
            bridge_bounds,
            x_amount,
            y_amount,
            entering=True,
        )
    return Primitive(
        **{
            **new.__dict__,
            "path": _cubics_path(segments),
            "tx": 0,
            "ty": 0,
            "fill": lerp_color(old.fill, new.fill, amount),
            "stroke": (
                lerp_color(old.stroke, new.stroke, amount)
                if old.stroke.startswith("#") and new.stroke.startswith("#")
                else new.stroke
            ),
            "stroke_width": _lerp(old.stroke_width, new.stroke_width, amount),
            "opacity": _lerp(old.opacity, new.opacity, amount),
        }
    )


def _lerp_path(
    first: str,
    second: str,
    amount: float,
    motion: BlockMotion,
) -> str:
    _first_start, first_segments = _cubic_path(first)
    _second_start, second_segments = _cubic_path(second)
    count = max(len(first_segments), len(second_segments))
    first_segments = _extend_cubics(first_segments, count)
    second_segments = _extend_cubics(second_segments, count)
    second_segments = _align_closed_cubics(first_segments, second_segments)
    x_amount, y_amount = _axis_amounts(amount, motion)
    start_x = _fmt(_lerp(first_segments[0][0][0], second_segments[0][0][0], x_amount))
    start_y = _fmt(_lerp(first_segments[0][0][1], second_segments[0][0][1], y_amount))
    output = [f"M {start_x} {start_y}"]
    for first_segment, second_segment in zip(
        first_segments, second_segments, strict=True
    ):
        points = [
            (
                _lerp(source[0], target[0], x_amount),
                _lerp(source[1], target[1], y_amount),
            )
            for source, target in zip(
                first_segment[1:], second_segment[1:], strict=True
            )
        ]
        output.append(
            " C " + " ".join(_fmt(value) for point in points for value in point)
        )
    return "".join(output) + " Z"


def _structural_path(key: str) -> tuple[int, ...] | None:
    if len(key) < 4 or key[0] not in "btr" or not key[1:].startswith(":["):
        return None
    end = key.find("]", 3)
    if end < 0:
        return None
    body = key[3:end]
    return tuple(int(part) for part in body.split(",") if part)


def _primitive_center(primitive: Primitive) -> tuple[float, float]:
    if primitive.kind == "text":
        return primitive.x, primitive.y
    if primitive.kind == "hit":
        return primitive.x + primitive.w / 2, primitive.y + primitive.h / 2
    _start, segments = _cubic_path(primitive.path)
    points = [point for segment in segments for point in segment]
    return (
        primitive.tx
        + (min(point[0] for point in points) + max(point[0] for point in points)) / 2,
        primitive.ty
        + (min(point[1] for point in points) + max(point[1] for point in points)) / 2,
    )


def _nearest_anchor(
    key: str,
    primitives: list[Primitive],
    fallback: tuple[float, float],
) -> tuple[float, float]:
    path = _structural_path(key)
    if path is None:
        return fallback
    by_path: dict[tuple[int, ...], list[Primitive]] = {}
    for primitive in primitives:
        candidate = _structural_path(primitive.key)
        if candidate is not None:
            by_path.setdefault(candidate, []).append(primitive)
    for length in range(len(path), -1, -1):
        candidates = by_path.get(path[:length], ())
        if candidates:
            ranked = sorted(
                candidates,
                key=lambda primitive: (
                    0
                    if length == len(path) and primitive.kind == "text"
                    else 0
                    if length < len(path) and primitive.kind == "path"
                    else 1
                ),
            )
            return _primitive_center(ranked[0])
    return fallback


def _collapsed_path(path: str, x: float, y: float) -> str:
    _start, segments = _cubic_path(path)
    point = f"{_fmt(x)} {_fmt(y)}"
    return f"M {point}" + f" C {point} {point} {point}" * len(segments) + " Z"


def _collapsed_at(primitive: Primitive, anchor: tuple[float, float]) -> Primitive:
    if primitive.kind == "path":
        return Primitive(
            **{
                **primitive.__dict__,
                "path": _collapsed_path(
                    primitive.path,
                    anchor[0] - primitive.tx,
                    anchor[1] - primitive.ty,
                ),
            }
        )
    if primitive.kind == "text":
        return Primitive(
            **{
                **primitive.__dict__,
                "x": anchor[0],
                "y": anchor[1],
                "size": 0,
            }
        )
    return primitive


def _morph_primitive(
    old: Primitive,
    new: Primitive,
    amount: float,
    motion: BlockMotion,
    *,
    geometry_amount: float | None = None,
    size_amount: float | None = None,
) -> Primitive:
    geometry = amount if geometry_amount is None else geometry_amount
    size_progress = amount if size_amount is None else size_amount
    x_amount, y_amount = _axis_amounts(geometry, motion)
    if new.kind == "path":
        if len(_cubic_path(old.path)[1]) != len(_cubic_path(new.path)[1]):
            return _topology_handoff(old, new, geometry, motion)
        return Primitive(
            **{
                **new.__dict__,
                "path": _lerp_path(old.path, new.path, geometry, motion),
                "tx": _lerp(old.tx, new.tx, x_amount),
                "ty": _lerp(old.ty, new.ty, y_amount),
                "fill": lerp_color(old.fill, new.fill, amount),
                "stroke": (
                    lerp_color(old.stroke, new.stroke, amount)
                    if old.stroke.startswith("#") and new.stroke.startswith("#")
                    else new.stroke
                ),
                "stroke_width": _lerp(old.stroke_width, new.stroke_width, amount),
                "opacity": _lerp(old.opacity, new.opacity, amount),
            }
        )
    if new.kind == "text":
        return Primitive(
            **{
                **new.__dict__,
                "x": _lerp(old.x, new.x, x_amount),
                "y": _lerp(old.y, new.y, y_amount),
                "size": _lerp(old.size, new.size, ease(size_progress)),
                "fill": lerp_color(old.fill, new.fill, amount),
                "opacity": _lerp(old.opacity, new.opacity, amount),
            }
        )
    return new


def interpolate(
    previous: list[Primitive],
    following: list[Primitive],
    amount: float,
    motion: BlockMotion = DEFAULT_BLOCK_MOTION,
) -> list[Primitive]:
    require_block_motion(motion)
    exit_amount, enter_amount = _content_amounts(amount, motion)
    previous_by_key = {primitive.key: primitive for primitive in previous}
    following_keys = {primitive.key for primitive in following}
    exiting_by_text: dict[str, list[Primitive]] = {}
    entering_by_text: dict[str, list[Primitive]] = {}
    for primitive in previous:
        if (
            primitive.kind == "text"
            and not primitive.weight
            and primitive.key not in following_keys
        ):
            exiting_by_text.setdefault(primitive.text, []).append(primitive)
    for primitive in following:
        if (
            primitive.kind == "text"
            and not primitive.weight
            and primitive.key not in previous_by_key
        ):
            entering_by_text.setdefault(primitive.text, []).append(primitive)
    glides: dict[str, Primitive] = {}
    glided: set[str] = set()
    for text, targets in entering_by_text.items():
        sources = exiting_by_text.get(text, ())
        if len(targets) == len(sources) == 1:
            glides[targets[0].key] = sources[0]
            glided.add(sources[0].key)
    output: list[Primitive] = []
    for new in following:
        if new.kind == "hit":
            continue
        old = previous_by_key.get(new.key) or glides.get(new.key)
        if old is None or old.kind != new.kind:
            anchor = _nearest_anchor(new.key, previous, _primitive_center(new))
            if new.kind == "path":
                target_center = _primitive_center(new)
                x_amount, y_amount = _axis_amounts(amount, motion)
                moving_center = (
                    _lerp(anchor[0], target_center[0], x_amount),
                    _lerp(anchor[1], target_center[1], y_amount),
                )
                positioned = Primitive(
                    **{
                        **new.__dict__,
                        "tx": new.tx + moving_center[0] - target_center[0],
                        "ty": new.ty + moving_center[1] - target_center[1],
                    }
                )
                output.append(
                    _morph_primitive(
                        _collapsed_at(positioned, moving_center),
                        positioned,
                        enter_amount,
                        motion,
                    )
                )
            else:
                output.append(
                    _morph_primitive(
                        _collapsed_at(new, anchor),
                        new,
                        enter_amount,
                        motion,
                        geometry_amount=amount,
                        size_amount=enter_amount,
                    )
                )
        elif new.kind == "path" or (new.kind == "text" and old.text == new.text):
            output.append(_morph_primitive(old, new, amount, motion))
        else:
            moved_old = _morph_primitive(old, new, amount, motion)
            showing_old = exit_amount < 1
            output.append(
                Primitive(
                    **{
                        **moved_old.__dict__,
                        "text": old.text if showing_old else new.text,
                        "fill": old.fill if showing_old else new.fill,
                        "size": (
                            _lerp(old.size, 0, ease(exit_amount))
                            if showing_old
                            else _lerp(0, new.size, ease(enter_amount))
                        ),
                        "opacity": 1,
                    }
                )
            )
    for old in previous:
        if (
            old.kind != "hit"
            and old.key not in following_keys
            and old.key not in glided
        ):
            anchor = _nearest_anchor(old.key, following, _primitive_center(old))
            collapsed = _collapsed_at(old, anchor)
            output.append(_morph_primitive(old, collapsed, exit_amount, motion))
    return output


def ease(amount: float) -> float:
    return amount**3 * (amount * (amount * 6 - 15) + 10)
