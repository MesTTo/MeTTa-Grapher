"""Purpose: classify MeTTa graph nodes, apply the exact GitHub-dark
MeTTaLingo palette and math glyphs, and blend colors in OKLab.
Guarantees: retained PeTTa atoms determine grounded, variable, and symbol
roles; textual heuristics apply only to hand-built or edited graph nodes.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from numbers import Number
from typing import Literal

from metta import Grounded, Handle, Symbol, Variable

from .model import GraphNode

NodeRole = Literal[
    "variable",
    "number",
    "string",
    "boolean",
    "operator",
    "control",
    "parallel",
    "async",
    "spaceref",
    "at",
    "paren",
    "symbol",
]

DARK = "#0d1117"
CANVAS_BG = "#1b1d23"
RUNNING_BG = "#141a2e"
ANSWER_COLOR = "#f85149"

GLYPHS = {
    "*": "×",
    "-": "−",
    "/": "÷",
    "%": "mod",
    ">=": "≥",
    "<=": "≤",
    "!=": "≠",
    "->": "→",
    "=": "≡",
    "and": "∧",
    "or": "∨",
    "not": "¬",
    "xor": "⊕",
    "superpose": "∪",
    "hyperpose": "∥",
}

OPERATORS = frozenset(
    (
        "=",
        ":",
        "->",
        "==",
        "!=",
        "!",
        "+",
        "-",
        "*",
        "/",
        "%",
        "<",
        ">",
        ">=",
        "<=",
        "and",
        "or",
        "not",
        "xor",
    )
)
CONTROL = frozenset(
    (
        "if", "case", "cond", "match", "switch", "unify", "let", "let*",
        "collapse", "empty", "quote", "sealed", "once", "cut", "prog1",
        "progn", "transaction", "atomically", "with-lock", "with_mutex",
        "timeout",
    )
)
PARALLEL = frozenset(("hyperpose", "par-map", "par-filter", "par-forall", "par-any", "race"))
ASYNC = frozenset(("spawn", "after", "await", "cancel", "settled?", "channel", "send", "recv", "pool", "submit"))
BOOLEANS = frozenset(("True", "False"))
_NUMERIC = re.compile(r"^[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)$")


@dataclass(frozen=True)
class NodeColor:
    """A node's fill and text colors."""

    fill: str
    text: str


PALETTE: dict[NodeRole, NodeColor] = {
    "variable": NodeColor("#ffa657", "#ffa657"),
    "spaceref": NodeColor("#ffa657", DARK),
    "at": NodeColor("#d2a8ff", DARK),
    "number": NodeColor("#79c0ff", DARK),
    "string": NodeColor("#a5d6ff", DARK),
    "boolean": NodeColor("#39c5cf", DARK),
    "operator": NodeColor("#ff7b72", DARK),
    "control": NodeColor("#f2cc60", DARK),
    "parallel": NodeColor("#39c5cf", DARK),
    "async": NodeColor("#d2a8ff", DARK),
    "paren": NodeColor("#7ee787", DARK),
    "symbol": NodeColor("#454c5a", "#e6edf3"),
}


def display_glyph(name: str) -> str:
    """Replace an operator name with the reference math glyph."""
    if not isinstance(name, str):
        raise TypeError(f"glyph name must be str, got {type(name).__name__}")
    return GLYPHS.get(name, name)


def role_of(name: str) -> NodeRole:
    """Classify a source-rendered atom like MeTTaLingo's highlighter."""
    if not isinstance(name, str):
        raise TypeError(f"role name must be str, got {type(name).__name__}")
    if name.startswith("$"):
        return "variable"
    if name.startswith("&"):
        return "spaceref"
    if name.startswith("@"):
        return "at"
    if name.startswith('"'):
        return "string"
    if _NUMERIC.fullmatch(name):
        return "number"
    if name in BOOLEANS:
        return "boolean"
    if name in OPERATORS:
        return "operator"
    if name in CONTROL:
        return "control"
    if name in PARALLEL:
        return "parallel"
    if name in ASYNC:
        return "async"
    return "symbol"


def node_role(node: GraphNode) -> str:
    """Answer the shape role of a graph node."""
    if node.kind != "symbol":
        return node.kind
    atom = node.atom if node.atom is not None and str(node.atom) == node.name else None
    if isinstance(atom, Variable):
        return "variable"
    if isinstance(atom, Handle):
        return role_of(node.name)
    if isinstance(atom, Grounded):
        if type(atom.value) is bool:
            return "boolean"
        if type(atom.value) is str:
            return "string"
        if isinstance(atom.value, Number):
            return "number"
        return "symbol"
    if isinstance(atom, Symbol):
        textual = role_of(node.name)
        return "symbol" if textual in ("number", "string", "boolean") else textual
    return role_of(node.name)


def color_for(node: GraphNode) -> NodeColor:
    """Answer the reference fill and text colors for one node."""
    if node.kind == "list":
        return PALETTE["paren"]
    if node.kind == "dot":
        return NodeColor("#6e7681", "#e6edf3")
    return PALETTE[node_role(node)]


def _srgb_to_linear(channel: float) -> float:
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def _linear_to_srgb(channel: float) -> float:
    return 12.92 * channel if channel <= 0.0031308 else 1.055 * channel ** (1 / 2.4) - 0.055


def _cube_root(value: float) -> float:
    return math.copysign(abs(value) ** (1 / 3), value)


def _hex_to_oklab(value: str) -> tuple[float, float, float] | None:
    match = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    if match is None:
        return None
    packed = int(match.group(1), 16)
    red = _srgb_to_linear(((packed >> 16) & 255) / 255)
    green = _srgb_to_linear(((packed >> 8) & 255) / 255)
    blue = _srgb_to_linear((packed & 255) / 255)
    light = _cube_root(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
    medium = _cube_root(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
    short = _cube_root(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
    return (
        0.2104542553 * light + 0.793617785 * medium - 0.0040720468 * short,
        1.9779984951 * light - 2.428592205 * medium + 0.4505937099 * short,
        0.0259040371 * light + 0.7827717662 * medium - 0.808675766 * short,
    )


def _js_round(value: float) -> int:
    return math.floor(value + 0.5)


def _oklab_to_hex(color: tuple[float, float, float]) -> str:
    lightness, a_axis, b_axis = color
    light = lightness + 0.3963377774 * a_axis + 0.2158037573 * b_axis
    medium = lightness - 0.1055613458 * a_axis - 0.0638541728 * b_axis
    short = lightness - 0.0894841775 * a_axis - 1.291485548 * b_axis
    light = light**3
    medium = medium**3
    short = short**3
    red = _linear_to_srgb(4.0767416621 * light - 3.3077115913 * medium + 0.2309699292 * short)
    green = _linear_to_srgb(-1.2684380046 * light + 2.6097574011 * medium - 0.3413193965 * short)
    blue = _linear_to_srgb(-0.0041960863 * light - 0.7034186147 * medium + 1.707614701 * short)

    def channel(value: float) -> str:
        byte = max(0, min(255, _js_round(value * 255)))
        return f"{byte:02x}"

    return f"#{channel(red)}{channel(green)}{channel(blue)}"


def lerp_color(first: str, second: str, amount: float) -> str:
    """Blend two six-digit hex colors at an amount in OKLab."""
    if not isinstance(first, str) or not isinstance(second, str):
        raise TypeError("lerp_color colors must be strings")
    if not isinstance(amount, (int, float)) or not math.isfinite(amount):
        raise ValueError("lerp_color amount must be a finite number")
    left = _hex_to_oklab(first)
    right = _hex_to_oklab(second)
    if left is None or right is None:
        raise ValueError("lerp_color colors must use #rrggbb syntax")
    return _oklab_to_hex(tuple(a + (b - a) * amount for a, b in zip(left, right)))


def heat_color(amount: float) -> str:
    """Map a number to the reference green-yellow-red OKLab ramp."""
    if not isinstance(amount, (int, float)) or not math.isfinite(amount):
        raise ValueError("heat_color amount must be a finite number")
    value = max(0.0, min(1.0, float(amount)))
    if value < 0.5:
        return lerp_color("#3fb950", "#f2cc60", value * 2)
    return lerp_color("#f2cc60", "#f85149", (value - 0.5) * 2)
