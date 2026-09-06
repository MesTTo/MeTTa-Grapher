"""Purpose: render PeTTa atoms as the static connected SVG graph from
MeTTaLingo, including exact colors, shapes, layout, variable nets, edges,
and direct MeTTa visualization directives in a self-contained page.
Guarantees: directive targets and selections compare PeTTa atoms rather than
their display strings, so lookalike Symbols and Grounded values stay distinct;
every node of a frame states the top-level form it belongs to, so no pass may
pair a node of one form with a node of another, and a head may be named by its
program slot rather than numbered by its position.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import html
import math
import re
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from metta import Atom, Expression, Grounded, parse
from metta.wire import encode

from .color import (
    ANSWER_COLOR,
    CANVAS_BG,
    DARK,
    PALETTE,
    ROLE_STYLES,
    color_for,
    heat_color,
    lerp_color,
    node_role,
)
from .layout import NODE_H, display_text, layout, node_width
from .model import Graph, GraphNode, atom_to_graph

_GRAPH_STYLE = """
.mg-svg { display: block; overflow: hidden; user-select: none;
  font-family: ui-monospace, monospace; }
.mg-edge { stroke-width: 1.6; }
.mg-node text { font-size: 12px; text-anchor: middle; dominant-baseline: central;
  pointer-events: none; }
.mg-node .box, .mg-node .var { vector-effect: non-scaling-stroke; }
.mg-sel { fill: none; stroke: #38bdf8; stroke-width: 1.5; }
.mg-sel.primary { stroke: #f59e0b; }
.mg-viz-hi { fill: none; stroke: #f2cc60; stroke-width: 2.5; }
.mg-viz-label { font-size: 11px; fill: #f2cc60; text-anchor: middle;
  dominant-baseline: central; }
.mg-result { font-size: 11px; fill: #9ca3af; }
.mg-result.error { fill: #f87171; }
"""

_PAGE_STYLE = """
html, body { min-height: 100%; }
body { margin: 0; padding: 24px; box-sizing: border-box; background: #0d1117;
  color: #e6edf3; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
h1 { margin: 0 0 16px; font-size: 1.1rem; font-weight: 600; }
.mg-frame { max-width: 100%; overflow: auto; }
.mg-frame > svg { max-width: 100%; height: auto; }
"""

_NAMED_COLORS = {
    "red": "#f85149",
    "green": "#3fb950",
    "blue": "#58a6ff",
    "yellow": "#f2cc60",
    "orange": "#ffa657",
    "purple": "#d2a8ff",
    "cyan": "#39c5cf",
    "pink": "#f778ba",
    "white": "#ffffff",
    "black": "#0d1117",
    "gray": "#8b949e",
    "grey": "#8b949e",
}
_HEX_COLOR = re.compile(
    r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$"
)


@dataclass
class _Overlay:
    color: str | None = None
    highlight: bool = False
    label: str | None = None
    size_scale: float | None = None
    focused: bool = False


@dataclass
class _DirectiveResult:
    overlays: dict[str, _Overlay]
    focus: set[str]
    background: str


@dataclass
class _StaticState:
    selection: set[str]
    primary: str | None
    labels: dict[str, tuple[str, bool]]


def _coerce_one(value: Any, where: str) -> Atom:
    if isinstance(value, Atom):
        return value
    try:
        return parse(value) if isinstance(value, str) else encode(value)
    except Exception as error:
        raise TypeError(f"{where} could not be converted to a metta Atom: {error}") from error


def _coerce_atoms(values: Any, where: str = "atoms") -> list[Atom]:
    if isinstance(values, (Atom, str)):
        return [_coerce_one(values, where)]
    if isinstance(values, (bytes, bytearray)):
        raise TypeError(f"{where} must not be bytes")
    try:
        items = list(values)
    except TypeError as error:
        raise TypeError(
            f"{where} must be an Atom, MeTTa source string, or iterable of atom-like values"
        ) from error
    return [_coerce_one(item, f"{where}[{index}]") for index, item in enumerate(items)]


def _xml_visible(value: str) -> str:
    pieces: list[str] = []
    for character in value:
        point = ord(character)
        valid = (
            character in "\t\n\r"
            or 0x20 <= point <= 0xD7FF
            or 0xE000 <= point <= 0xFFFD
            or 0x10000 <= point <= 0x10FFFF
        )
        pieces.append(character if valid else f"\\u{point:04x}")
    return "".join(pieces)


def _text(value: str) -> str:
    return html.escape(_xml_visible(value), quote=False)


def _attr(value: str) -> str:
    return html.escape(_xml_visible(value), quote=True)


def _number(value: float) -> str:
    if not math.isfinite(value):
        raise ValueError(f"SVG coordinate must be finite, got {value!r}")
    if abs(value - round(value)) < 1e-9:
        return str(round(value))
    return f"{value:.6f}".rstrip("0").rstrip(".")


def _atom_value_text(atom: Atom) -> str:
    return atom.value if isinstance(atom, Grounded) and isinstance(atom.value, str) else str(atom)


def _color_value(atom: Atom, where: str) -> str:
    source = _atom_value_text(atom)
    named = _NAMED_COLORS.get(source.lower())
    if named is not None:
        return named
    if _HEX_COLOR.fullmatch(source):
        return source
    raise ValueError(
        f"{where} color must be a named grapher color or a valid CSS hex color, got {source!r}"
    )


def _finite_value(atom: Atom, where: str) -> float:
    if isinstance(atom, Grounded) and isinstance(atom.value, bool):
        raise ValueError(f"{where} must be a finite number, got {atom}")  # noqa: TRY004
    try:
        value = float(atom.value) if isinstance(atom, Grounded) else float(str(atom))
    except (TypeError, ValueError) as error:
        raise ValueError(f"{where} must be a finite number, got {atom}") from error
    if not math.isfinite(value):
        raise ValueError(f"{where} must be a finite number, got {atom}")
    return value


def _matches(graph: Graph, target: Atom) -> list[str]:
    from .serialize import compose_atom

    matches: list[str] = []
    for node in graph.nodes.values():
        candidate = compose_atom(graph, node.id)
        retained = node.atom if node.atom is not None and str(node.atom) == node.name else None
        if retained == target or candidate == target:
            matches.append(node.id)
    return matches


def _normalize(
    values: list[tuple[str, float]], lower: float, upper: float
) -> list[tuple[str, float]]:
    if not values:
        return []
    minimum = min(value for _, value in values)
    maximum = max(value for _, value in values)
    span = maximum - minimum
    return [
        (
            identity,
            (lower + upper) / 2
            if span == 0
            else lower + ((value - minimum) / span) * (upper - lower),
        )
        for identity, value in values
    ]


def _merge_overlay(overlays: dict[str, _Overlay], identity: str, **changes: Any) -> None:
    overlay = overlays.setdefault(identity, _Overlay())
    for field, value in changes.items():
        setattr(overlay, field, value)


def _directives(graph: Graph, values: Any) -> _DirectiveResult:
    if values is None:
        return _DirectiveResult({}, set(), CANVAS_BG)
    atoms = _coerce_atoms(values, "directives")
    overlays: dict[str, _Overlay] = {}
    focus: set[str] = set()
    background = CANVAS_BG
    sizes: list[tuple[str, float]] = []
    shades: list[tuple[str, float]] = []

    for index, directive in enumerate(atoms):
        where = f"directives[{index}]"
        if not isinstance(directive, Expression) or not directive.children:
            raise ValueError(f"{where} must be a visualization directive expression")
        items = directive.children
        name = str(items[0])
        if name == "background":
            if len(items) != 2:
                raise ValueError(f"{where} must have the form (background COLOR)")
            background = _color_value(items[1], where)
            continue
        arity = 2 if name in ("highlight", "focus") else 3
        if name not in ("color", "highlight", "focus", "label", "size", "shade"):
            raise ValueError(f"{where} uses unsupported visualization directive {name!r}")
        if len(items) != arity:
            signature = (
                f"({name} TARGET)"
                if arity == 2
                else f"({name} TARGET {'COLOR' if name == 'color' else 'VALUE'})"
            )
            raise ValueError(f"{where} must have the form {signature}")
        targets = _matches(graph, items[1])
        if not targets:
            raise ValueError(f"{where} target {items[1]} matched no graph node")
        if name == "color":
            color = _color_value(items[2], where)
            for identity in targets:
                _merge_overlay(overlays, identity, color=color)
        elif name == "highlight":
            for identity in targets:
                _merge_overlay(overlays, identity, highlight=True)
        elif name == "focus":
            focus.update(targets)
            for identity in targets:
                _merge_overlay(overlays, identity, focused=True)
        elif name == "label":
            label = _atom_value_text(items[2])
            for identity in targets:
                _merge_overlay(overlays, identity, label=label)
        elif name == "size":
            value = _finite_value(items[2], where)
            sizes.extend((identity, value) for identity in targets)
        else:
            value = _finite_value(items[2], where)
            shades.extend((identity, value) for identity in targets)

    for identity, scale in _normalize(sizes, 0.8, 2):
        _merge_overlay(overlays, identity, size_scale=scale)
    for identity, amount in _normalize(shades, 0, 1):
        _merge_overlay(overlays, identity, color=heat_color(amount))
    return _DirectiveResult(overlays, focus, background)


def _static_state(graph: Graph, selection: Any, labels: Any) -> _StaticState:
    selected: set[str] = set()
    primary: str | None = None
    if selection is not None:
        for index, target in enumerate(_coerce_atoms(selection, "selection")):
            identities = _matches(graph, target)
            if not identities:
                raise ValueError(f"selection[{index}] target {target} matched no graph node")
            if primary is None:
                primary = identities[0]
            selected.update(identities)

    node_labels: dict[str, tuple[str, bool]] = {}
    if labels is not None:
        if not isinstance(labels, Mapping):
            raise TypeError("labels must be a mapping from node targets to label text")
        for index, (raw_target, raw_label) in enumerate(labels.items()):
            target = _coerce_one(raw_target, f"labels target {index}")
            identities = _matches(graph, target)
            if not identities:
                raise ValueError(f"labels target {target} matched no graph node")
            if isinstance(raw_label, str):
                label = raw_label
                error = False
            elif (
                isinstance(raw_label, tuple)
                and len(raw_label) == 2
                and isinstance(raw_label[0], str)
                and isinstance(raw_label[1], bool)
            ):
                label, error = raw_label
            else:
                raise TypeError(
                    f"labels value {index} must be text or a (text, error_bool) tuple"
                )
            for identity in identities:
                node_labels[identity] = (label, error)
    return _StaticState(selected, primary, node_labels)


def _blend_edge(
    first: GraphNode,
    second: GraphNode,
    first_color: str,
    second_color: str,
) -> list[str]:
    pieces: list[str] = []
    segments = 8
    for index in range(segments):
        start = index / segments
        end = (index + 1) / segments

        def blend(left: float, right: float, amount: float) -> float:
            return left + (right - left) * amount

        pieces.append(
            '<line class="mg-edge" '
            f'x1="{_number(blend(first.x, second.x, start))}" '
            f'y1="{_number(blend(first.y, second.y, start))}" '
            f'x2="{_number(blend(first.x, second.x, end))}" '
            f'y2="{_number(blend(first.y, second.y, end))}" '
            f'stroke="{lerp_color(first_color, second_color, (index + 0.5) / segments)}"/>'
        )
    return pieces


def _shape(node: GraphNode, width: float, fill: str) -> str:
    half_width = width / 2
    half_height = NODE_H / 2
    role = node_role(node)
    style = ROLE_STYLES.get(role, ROLE_STYLES["symbol"])
    border = (
        f'stroke="{fill}" stroke-opacity="{_number(style.border_opacity)}" '
        'stroke-width="1.6"'
    )
    if style.shape == "diamond":
        points = (
            f"0,{_number(-half_height)} {_number(half_width)},0 "
            f"0,{_number(half_height)} {_number(-half_width)},0"
        )
        return f'<polygon class="box" points="{points}" fill="{fill}" {border}/>'
    if style.shape == "hexagon":
        points = " ".join(
            (
                f"{_number(-half_width + 6)},{_number(-half_height)}",
                f"{_number(half_width - 6)},{_number(-half_height)}",
                f"{_number(half_width)},0",
                f"{_number(half_width - 6)},{_number(half_height)}",
                f"{_number(-half_width + 6)},{_number(half_height)}",
                f"{_number(-half_width)},0",
            )
        )
        return f'<polygon class="box" points="{points}" fill="{fill}" {border}/>'
    if style.shape == "ellipse":
        return (
            '<ellipse class="var" cx="0" cy="0" '
            f'rx="{_number(half_width)}" ry="{_number(half_height)}" {border}/>'
        )
    if style.shape == "pill":
        radius = half_height
    elif style.shape == "rounded-tight":
        radius = 3
    else:
        radius = 5
    return (
        f'<rect class="box" x="{_number(-half_width)}" y="{_number(-half_height)}" '
        f'width="{_number(width)}" height="{NODE_H}" rx="{_number(radius)}" '
        f'fill="{fill}" {border}/>'
    )


def _bounds(
    graph: Graph,
    overlays: Mapping[str, _Overlay],
    focus: set[str],
) -> tuple[float, float, float, float]:
    nodes = [graph.nodes[identity] for identity in focus] if focus else list(graph.nodes.values())
    if not nodes:
        return 0, 0, 96, 96
    if focus:
        minimum_x = min(node.x for node in nodes) - 80
        maximum_x = max(node.x for node in nodes) + 80
        minimum_y = min(node.y for node in nodes) - 60
        maximum_y = max(node.y for node in nodes) + 60
        return minimum_x, minimum_y, maximum_x - minimum_x, maximum_y - minimum_y
    minimum_x = math.inf
    minimum_y = math.inf
    maximum_x = -math.inf
    maximum_y = -math.inf
    for node in nodes:
        scale = overlays.get(node.id, _Overlay()).size_scale or 1
        half_width = node_width(node) * scale / 2
        half_height = NODE_H * scale / 2
        minimum_x = min(minimum_x, node.x - half_width)
        maximum_x = max(maximum_x, node.x + half_width)
        minimum_y = min(minimum_y, node.y - half_height)
        maximum_y = max(maximum_y, node.y + half_height)
    padding_x = 36
    padding_y = 36
    return (
        minimum_x - padding_x,
        minimum_y - padding_y,
        maximum_x - minimum_x + padding_x * 2,
        maximum_y - minimum_y + padding_y * 2,
    )


def _render_graph(
    graph: Graph,
    directives: _DirectiveResult,
    state: _StaticState,
) -> str:
    overlays = directives.overlays
    if any(overlay.size_scale is not None for overlay in overlays.values()):
        layout(graph, scale_of=lambda node: overlays.get(node.id, _Overlay()).size_scale or 1)
    view_x, view_y, view_width, view_height = _bounds(graph, overlays, directives.focus)
    width = max(1, math.ceil(view_width))
    height = max(1, math.ceil(view_height))
    parts = [
        '<svg class="mg-svg" xmlns="http://www.w3.org/2000/svg" ',
        f'width="{width}" height="{height}" ',
        f'viewBox="{_number(view_x)} {_number(view_y)} {_number(view_width)} {_number(view_height)}" ',
        f'data-background="{directives.background}">',
        f"<style>{_GRAPH_STYLE}</style>",
        (
            f'<rect class="mg-canvas" x="{_number(view_x)}" y="{_number(view_y)}" '
            f'width="{_number(view_width)}" height="{_number(view_height)}" '
            f'fill="{directives.background}"/>'
        ),
        '<g class="mg-edges">',
    ]
    for parent in graph.nodes.values():
        parent_fill = color_for(parent).fill
        for child_id in graph.children_of(parent.id):
            child = graph.nodes[child_id]
            child_fill = color_for(child).fill
            parts.extend(_blend_edge(parent, child, parent_fill, child_fill))
    parts.append('</g><g class="mg-nodes">')
    for node in graph.nodes.values():
        overlay = overlays.get(node.id, _Overlay())
        width_for_node = node_width(node)
        base_color = color_for(node)
        transform = f"translate({_number(node.x)} {_number(node.y)})"
        if overlay.size_scale is not None:
            transform += f" scale({overlay.size_scale:.3f})"
        focus_attr = ' data-focused="true"' if overlay.focused else ""
        parts.append(
            f'<g class="mg-node" data-id="{_attr(node.id)}" data-name="{_attr(node.name)}"'
            f'{focus_attr} transform="{transform}">'
        )
        if node.id in state.selection:
            selection_class = "mg-sel primary" if node.id == state.primary else "mg-sel"
            parts.append(
                f'<rect class="{selection_class}" x="{_number(-width_for_node / 2 - 3)}" y="-14" '
                f'width="{width_for_node + 6}" height="28" rx="7"/>'
            )
        if overlay.highlight:
            parts.append(
                f'<rect class="mg-viz-hi" x="{_number(-width_for_node / 2 - 5)}" y="-16" '
                f'width="{width_for_node + 10}" height="32" rx="9"/>'
            )
        parts.append(_shape(node, width_for_node, overlay.color or base_color.fill))
        parts.append(f'<text x="0" y="0" fill="{base_color.text}">{_text(display_text(node))}</text>')
        if overlay.label:
            parts.append(f'<text class="mg-viz-label" x="0" y="-21">{_text(overlay.label)}</text>')
        result = state.labels.get(node.id)
        if result is not None and result[0]:
            label_class = "mg-result error" if result[1] else "mg-result"
            parts.append(
                f'<text class="{label_class}" x="0" y="24">{_text(result[0])}</text>'
            )
        parts.append("</g>")
    parts.append("</g></svg>")
    return "".join(parts)


def graph_svg(
    atoms: Any,
    *,
    directives: Any = None,
    selection: Any = None,
    labels: Mapping[Any, str | tuple[str, bool]] | None = None,
) -> str:
    """Draw atoms as the MeTTaLingo connected node graph.

    ``directives`` accepts atoms such as ``(color if red)``,
    ``(highlight if)``, ``(focus (fact 5))``, and ``(size $n 4)``.
    """
    graph = atom_to_graph(_coerce_atoms(atoms))
    return _render_graph(
        graph,
        _directives(graph, directives),
        _static_state(graph, selection, labels),
    )


def graph_page(
    atoms: Any,
    title: str = "graph",
    *,
    directives: Any = None,
    selection: Any = None,
    labels: Mapping[Any, str | tuple[str, bool]] | None = None,
) -> str:
    """Draw atoms as one self-contained dark HTML graph page."""
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    svg = graph_svg(atoms, directives=directives, selection=selection, labels=labels)
    return (
        "<!doctype html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n"
        f"<title>{html.escape(title)}</title>\n<style>{_PAGE_STYLE}</style>\n"
        "</head>\n<body>\n"
        f"<h1>{html.escape(title)}</h1>\n<div class=\"mg-frame\">{svg}</div>\n"
        "</body>\n</html>\n"
    )


def trace_frame(
    frontier: Atom | list[Atom] | tuple[Atom, ...],
    *,
    answer: bool,
    active: bool,
    reserved: dict[str, float] | None = None,
    focus: tuple[int, int] | None = None,
    slots: Sequence[str] | None = None,
    scales: Mapping[str, float] | None = None,
    functions: Collection[str] = (),
) -> dict[str, Any]:
    """Flatten one reduction frontier to JSON-ready keyed graph slots.

    ``reserved`` gives a width per path key to lay the frame out with instead
    of the node's own measured width, so a frame whose neighbour differs only
    in a leaf's text places every node where that neighbour will place it.

    ``focus`` names the heads this frame is ABOUT, as ``(offset, count)``, and
    only those are drawn as active or as the answer. A frame that holds a whole
    program holds calls that are not reducing, and labelling all of them
    "answer" said three unrelated calls had just answered. Omitting it means
    every head is the call, which is what a bare term is.

    ``slots`` names each head instead of numbering it by position, so a call
    that finishes and leaves the program does not rename the calls after it.

    ``scales`` sizes each head. A form is laid out AT its size rather than laid
    out full size and shrunk, because shrinking a layout shrinks the gaps in it
    too: at 0.45 two labels sat six pixels apart and read as one word. The
    nodes get smaller and the spacing between them does not.
    """
    atoms = [frontier] if isinstance(frontier, Atom) else list(frontier)
    if not all(isinstance(atom, Atom) for atom in atoms):
        raise TypeError("trace frontier must contain metta Atoms")
    if not atoms:
        # A program whose every call has come off the line. There is nothing
        # left to draw above the belt, and saying so is the point of the frame.
        return {
            "nodes": [],
            "edges": [],
            "viewport": {"scale": 1.0, "panX": 0.0, "panY": 0.0},
        }
    graph = atom_to_graph(atoms)
    keys = graph.path_keys(slots)
    head_of: dict[str, str] = {}
    for head in graph.heads():
        pending = [head.id]
        while pending:
            node_id = pending.pop()
            head_of[node_id] = head.id
            pending.extend(graph.children_of(node_id))
    scale_of = {
        node_id: 1.0
        if scales is None
        else scales.get(str(keys[head]).split("~", 1)[0], 1.0)
        for node_id, head in head_of.items()
    }
    widths = {
        node.id: scale_of[node.id]
        * (
            node_width(node)
            if reserved is None
            else reserved.get(keys[node.id], node_width(node))
        )
        for node in graph.nodes.values()
    }
    if reserved is not None or scales is not None:
        # layout/2 spends a width only on a leaf, and scale_of is where a
        # width that is not the node's own already enters it, so the reserved
        # slot rides the same hook the size directive does.
        layout(graph, scale_of=lambda node: widths[node.id] / node_width(node))
    heads = graph.heads()
    if focus is not None:
        offset, count = focus
        if not 0 <= offset <= len(heads) or not 0 <= count <= len(heads) - offset:
            raise ValueError(
                f"focus {focus} does not name heads of a {len(heads)}-head frontier"
            )
        heads = heads[offset : offset + count]
    answer_heads = {head.id for head in heads} if answer else set()
    active_heads = {head.id for head in heads} if active else set()
    parents = {
        child_id: keys[parent.id]
        for parent in graph.nodes.values()
        for child_id in graph.children_of(parent.id)
    }
    nodes: list[dict[str, Any]] = []
    named = frozenset(functions)
    for node in graph.nodes.values():
        color = color_for(node)
        role = node_role(node)
        # A name the program writes equations for is a function, which is a
        # thing it can DO rather than a thing it holds. Only a plain symbol is
        # reclassified: an operator or a control form is already drawn as what
        # it is, and the engine's own names do not become functions because a
        # program happens to define one.
        if role == "symbol" and node.name in named:
            role = "function"
            color = PALETTE["function"]
        style = ROLE_STYLES.get(role, ROLE_STYLES["symbol"])
        is_answer = node.id in answer_heads
        nodes.append(
            {
                "key": keys[node.id],
                # Which top-level form this node belongs to. Two forms of a
                # program are independent, so nothing downstream may pair a
                # node of one with a node of another, whatever they look like.
                "slot": str(keys[head_of[node.id]]).split(".", 1)[0].split("~", 1)[0],
                # Which HEAD it belongs to, which is finer: one hyperpose call
                # fans into several heads that share its slot, and they are
                # placed separately because they are separate things on
                # screen. For everything else this is the slot.
                "cell": str(keys[head_of[node.id]]).split(".", 1)[0],
                # Stated rather than read off the key. A key is an identity
                # that survives a rewrite, so it stops describing where the
                # node sits the moment a subtree is lifted out of another.
                "parent": parents.get(node.id),
                # Where this node's atom sits inside its form, which is what a
                # binding's recorded position is compared against.
                "at": list(node.at),
                "scale": scale_of[node.id],
                "leaf": not graph.children_of(node.id),
                "x": node.x,
                "y": node.y,
                "name": node.name,
                "kind": node.kind,
                "role": role,
                "width": widths[node.id],
                "text": display_text(node),
                "fill": ANSWER_COLOR if is_answer else color.fill,
                "textColor": DARK if is_answer else color.text,
                "border": ANSWER_COLOR if is_answer else style.border,
                "borderOpacity": style.border_opacity,
                "hollow": role == "variable",
                "active": node.id in active_heads,
                "control": role in ("control", "parallel", "async"),
                "label": "answer" if is_answer else "",
            }
        )
    edges: list[dict[str, Any]] = []
    # The colour a node is DRAWN, looked up rather than worked out again. The
    # edge used to ask `color_for`, which reads a node's role off the atom alone
    # and so knows nothing about the two decisions the loop above makes: a plain
    # symbol the program writes equations for is a FUNCTION, and a node holding
    # an answer is the answer colour. Both were therefore invisible in the
    # lines: `fact` is drawn purple and every line leaving it was drawn the grey
    # of a plain symbol, so the blend along the line said the wrong thing about
    # both of its ends [reported 2026-09-06, `fact`].
    drawn = {node["key"]: node["fill"] for node in nodes}
    for parent in graph.nodes.values():
        parent_key = keys[parent.id]
        parent_color = drawn.get(parent_key, color_for(parent).fill)
        for child_id in graph.children_of(parent.id):
            child = graph.nodes[child_id]
            child_key = keys[child.id]
            edges.append(
                {
                    "key": f"{parent_key}>{child_key}",
                    "a": parent_key,
                    "b": child_key,
                    "colorA": parent_color,
                    "colorB": drawn.get(child_key, color_for(child).fill),
                }
            )
    return {
        "nodes": nodes,
        "edges": edges,
        "viewport": _fit_viewport(graph),
    }


def _fit_viewport(graph: Graph) -> dict[str, float]:
    if not graph.nodes:
        return {"scale": 1, "panX": 400, "panY": 220}
    minimum_x = min(node.x - node_width(node) / 2 for node in graph.nodes.values())
    maximum_x = max(node.x + node_width(node) / 2 for node in graph.nodes.values())
    minimum_y = min(node.y - NODE_H / 2 for node in graph.nodes.values())
    maximum_y = max(node.y + NODE_H / 2 for node in graph.nodes.values())
    width = maximum_x - minimum_x
    height = maximum_y - minimum_y
    scale = min(1.5, 704 / width, 344 / height)
    return {
        "scale": scale,
        "panX": (800 - (minimum_x + maximum_x) * scale) / 2,
        "panY": (440 - (minimum_y + maximum_y) * scale) / 2,
    }
