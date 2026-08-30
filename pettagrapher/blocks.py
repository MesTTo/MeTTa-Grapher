"""Purpose: port MeTTaLingo's profile-based nested-block layout, pulled-point
geometry, and SVG primitives for static pages and reduction frames.
Guarantees: block metrics, form stacking, colors, path geometry, and primitive
ordering match ``packages/grapher/src/block`` at upstream commit
``a9a5e7f0c0db3da26af244ba8dcc4762bae8560a``.
[source: https://github.com/MesTTo/MeTTaScript/blob/a9a5e7f0c0db3da26af244ba8dcc4762bae8560a/packages/grapher/src/block/layout.ts; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
"""

from __future__ import annotations

import html
import math
import re
from dataclasses import dataclass, field
from numbers import Number
from typing import Literal

from metta import Atom, Expression, Grounded, Handle, Variable

from .color import display_glyph, role_of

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


def _atom_role(atom: Atom) -> str:
    if isinstance(atom, Variable):
        return "variable"
    if isinstance(atom, Handle):
        return role_of(str(atom))
    if isinstance(atom, Grounded):
        if type(atom.value) is bool:
            return "boolean"
        if type(atom.value) is str:
            return "string"
        if isinstance(atom.value, Number):
            return "number"
        return "symbol"
    return role_of(str(atom))


def _glyph_color(atom: Atom, is_head: bool, s: BlockSettings) -> str:
    role = _atom_role(atom)
    if role == "number":
        return s.literal_color
    if role == "string":
        return s.string_color
    if role in ("operator", "control"):
        return s.operator_color
    if role == "parallel":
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


def _lerp_path(first: str, second: str, amount: float) -> str:
    left = _NUMBER.findall(first)
    right = _NUMBER.findall(second)
    if len(left) != len(right):
        return second
    values = iter(_fmt(_lerp(float(a), float(b), amount)) for a, b in zip(left, right))
    return _NUMBER.sub(lambda _match: next(values), second)


def interpolate(
    previous: list[Primitive], following: list[Primitive], amount: float
) -> list[Primitive]:
    previous_by_key = {primitive.key: primitive for primitive in previous}
    following_keys = {primitive.key for primitive in following}
    output: list[Primitive] = []
    for new in following:
        if new.kind == "hit":
            continue
        old = previous_by_key.get(new.key)
        if old is None or old.kind != new.kind:
            output.append(Primitive(**{**new.__dict__, "opacity": amount}))
        elif new.kind == "path":
            old_numbers = _NUMBER.findall(old.path)
            new_numbers = _NUMBER.findall(new.path)
            if len(old_numbers) != len(new_numbers):
                output.extend(
                    (
                        Primitive(**{**new.__dict__, "opacity": amount}),
                        Primitive(
                            **{
                                **old.__dict__,
                                "key": f"{old.key}:x",
                                "opacity": 1 - amount,
                            }
                        ),
                    )
                )
            else:
                output.append(
                    Primitive(
                        **{
                            **new.__dict__,
                            "path": _lerp_path(old.path, new.path, amount),
                            "tx": _lerp(old.tx, new.tx, amount),
                            "ty": _lerp(old.ty, new.ty, amount),
                            "opacity": _lerp(old.opacity, new.opacity, amount),
                        }
                    )
                )
        elif new.kind == "text" and old.text == new.text:
            output.append(
                Primitive(
                    **{
                        **new.__dict__,
                        "x": _lerp(old.x, new.x, amount),
                        "y": _lerp(old.y, new.y, amount),
                        "size": _lerp(old.size, new.size, amount),
                        "opacity": _lerp(old.opacity, new.opacity, amount),
                    }
                )
            )
        else:
            output.extend(
                (
                    Primitive(**{**new.__dict__, "opacity": amount}),
                    Primitive(
                        **{**old.__dict__, "key": f"{old.key}:x", "opacity": 1 - amount}
                    ),
                )
            )
    for old in previous:
        if old.kind != "hit" and old.key not in following_keys:
            output.append(Primitive(**{**old.__dict__, "opacity": 1 - amount}))
    return output


def ease(amount: float) -> float:
    return amount**3 * (amount * (amount * 6 - 15) + 10)
