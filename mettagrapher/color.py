"""Purpose: classify MeTTa graph nodes, apply the exact GitHub-dark
MeTTaLingo palette and math glyphs, and blend colors in OKLab.
Guarantees: retained PeTTa atoms determine grounded, variable, and symbol
roles; what a bare TOKEN is comes from the engine's own reader classes rather
than a pattern kept here, so a literal is drawn as whatever the reader that
read it builds; one role-style table supplies fill, text, border, opacity, and
shape to static, editable, animated, and raster renderers.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
import re
from collections.abc import Sequence
from dataclasses import dataclass
from numbers import Number
from typing import Any, Literal

from metta import Atom, Expression, Grounded, Handle, Symbol, Variable

from .model import GraphNode

NodeRole = Literal[
    "variable",
    "number",
    "string",
    "boolean",
    "operator",
    "control",
    "parallel",
    "join",
    "async",
    "spaceref",
    "at",
    "paren",
    "function",
    "symbol",
]
TokenSurface = Literal["graph", "blocks"]

DARK = "#0d1117"
CANVAS_BG = "#1b1d23"
RUNNING_BG = "#141a2e"
ANSWER_COLOR = "#f85149"
#: The answer belt's well, drawn behind the answers a program has produced.
TRAY_BORDER = "#3d444d"


@dataclass(frozen=True)
class RegionStyle:
    """How one enclosure around a group of forms is drawn.

    A region is not an atom. It is the boundary of something a form BELONGS to
    -- the space it lives in, the parallel call it is a branch of -- so it is
    drawn as an outline behind the forms rather than as a shape among them.
    """

    stroke: str
    #: Dash pattern, "" for a solid line. A space is dashed because its
    #: boundary is a membership, not an edge of the drawing.
    dash: str
    #: How far the outline is drawn, against a canvas-coloured background.
    opacity: float
    label: str
    label_opacity: float
    #: Corner radius, and 0 for a region drawn as a single horizontal line.
    radius: float


REGION_STYLES: dict[str, RegionStyle] = {
    # An atomspace. Everything inside it is stored in, or addressed to, that
    # one space, and a program that binds a second space gets a second box.
    "space": RegionStyle("#6e7681", "6 5", 0.55, "#8b949e", 0.85, 12.0),
    # One hyperpose call's branches, which run at the same time and are drawn
    # as one line across the box for exactly that reason.
    "parallel": RegionStyle("#39c5cf", "4 4", 0.6, "#39c5cf", 0.9, 12.0),
    # The equation being applied to the call beside it. SOLID, where the other
    # two are dashed: a space and a fan are memberships, and this is the one
    # thing on screen that is not part of the program's own data -- it is the
    # rule firing. A rule drawn in its own frame beside the graph it rewrites
    # is how graph-rewriting tools draw one.
    # [source: Ehrig, Ermel, Golas and Hermann, "Graph and Model
    #  Transformation", Springer 2015, chapter 2: a rule is drawn as its own
    #  framed diagram beside the host graph it is matched into]
    "rule": RegionStyle("#7ee787", "", 0.7, "#7ee787", 0.9, 10.0),
}


def region_style_records() -> dict[str, dict[str, Any]]:
    """Serialize the region contract for browser renderers."""
    return {
        name: {
            "stroke": style.stroke,
            "dash": style.dash,
            "opacity": style.opacity,
            "label": style.label,
            "labelOpacity": style.label_opacity,
            "radius": style.radius,
        }
        for name, style in REGION_STYLES.items()
    }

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
        "empty", "quote", "sealed", "once", "cut", "prog1",
        "progn", "transaction", "atomically", "with-lock", "with_mutex",
        "timeout",
    )
)
PARALLEL = frozenset(("hyperpose", "par-map", "par-filter", "par-forall", "par-any", "race"))
JOIN = frozenset(("collapse",))
ASYNC = frozenset(("spawn", "after", "await", "cancel", "settled?", "channel", "send", "recv", "pool", "submit"))
BOOLEANS = frozenset(("True", "False"))
#: What the engine's own READER calls a literal, as (compiled pattern, role),
#: filled by `learn_tokens` and starting at the engine's own `READER_CLASSES`.
#: pettagrapher kept its own number pattern and it was wrong in both
#: directions: it read `1.0e-9` and `1.0e-12` as symbols where the engine reads
#: numbers, and `42.` as a number where the engine reads a symbol, over 13 of
#: the corpus's 8,624 distinct tokens [measured 2026-09-03,
#: ai-tmp/probe_token_drift.py]. The engine's rows also carry whatever a
#: program taught the reader with `register-token!`.
_ENGINE_TOKENS: list[tuple[re.Pattern[str], NodeRole]] = []

#: What each reader constructor is drawn as. A class pettagrapher has no
#: colour for is left to fall through to the ordinary head lookup, because a
#: literal a program invented is not a number and not a string.
_TOKEN_ROLES: dict[str, NodeRole] = {"number": "number", "string": "string"}

#: What the ENGINE calls each head it knows, filled once per runtime by
#: `learn_heads` and empty until something asks. The sets above are a VISUAL
#: taxonomy finer than the engine's -- `collapse` is a join and `hyperpose` is
#: parallel where the engine says only that both are special forms -- so they
#: are consulted first and this catches what they do not name. Without it 41 of
#: the engine's 59 special forms were drawn as plain symbols, `superpose` and
#: `eval` and `catch` among them, which is the drift `lib_reflect` exists to
#: end [measured 2026-09-03, ai-tmp/probe_role_drift.py].
_ENGINE_ROLES: dict[str, NodeRole] = {}


#: The engine's own reader classes, as it writes them. Held so a host that
#: cannot ask still knows a literal when it sees one: the classes come through
#: `analysis.pl`, which needs a path to mount, and a browser has none, where
#: answering `symbol` to every literal is not a fallback but a blank. These ARE
#: the engine's answer, copied, and `test/analysis.test.ts` asks whether they
#: still are.
#: [source: the engine's own reader, asked through
#:  `pettagrapher_reader_tokens`; measured 2026-09-06 against the PeTTa
#:  checkout at METTA_PATH]
READER_CLASSES: tuple[tuple[str, str], ...] = (
    ('(?s)^".*"$', "string"),
    ("[+-]?[0-9]+", "number"),
    ("[+-]?[0-9]+([.][0-9]+)?[eE][+-]?[0-9]+", "number"),
    ("[+-]?[0-9]+[.][0-9]+", "number"),
)


def _compiled_classes(
    classes: Sequence[tuple[str, str]],
) -> list[tuple[re.Pattern[str], NodeRole]]:
    """Those classes, as patterns this host can match with.

    ``re`` reads an inline flag where it stands, so the string class compiles
    here as written. JavaScript takes ``(?s)`` only as a flag on the whole
    expression, so the TypeScript translates it; the two answered differently
    about a quoted string until it did [measured 2026-09-06].
    """
    compiled: list[tuple[re.Pattern[str], NodeRole]] = []
    for pattern, constructor in classes:
        role = _TOKEN_ROLES.get(constructor)
        if role is None:
            continue
        try:
            compiled.append((re.compile(pattern), role))
        except re.error:
            continue
    return compiled


def learn_tokens(classes: Sequence[tuple[str, str]]) -> None:
    """Take the engine's own reader classes for what a literal looks like.

    A class is a FULL-TOKEN pattern, so it is matched whole. One the host's
    regular expressions cannot compile is dropped rather than guessed at: the
    token then reads as the symbol it would have read as anyway.

    Nothing usable means the engine was not asked rather than that it answered
    nothing -- it always has a class for a number and one for a string -- so the
    SHIPPED classes come back, rather than whatever was taught last, and this
    says the same thing whenever it is called.
    """
    compiled = _compiled_classes(classes)
    _ENGINE_TOKENS[:] = compiled or _compiled_classes(READER_CLASSES)


_ENGINE_TOKENS[:] = _compiled_classes(READER_CLASSES)


def learn_heads(heads: dict[str, str]) -> None:
    """Take the engine's own answer for what each head it knows is."""
    _ENGINE_ROLES.clear()
    _ENGINE_ROLES.update(
        {name: role for name, role in heads.items() if role in ROLE_STYLES}
    )


@dataclass(frozen=True)
class NodeColor:
    """A node's fill and text colors."""

    fill: str
    text: str


@dataclass(frozen=True)
class NodeStyle:
    """All visual decisions attached to one semantic node role."""

    fill: str
    text: str
    border: str
    border_opacity: float
    shape: str


ROLE_STYLES: dict[NodeRole, NodeStyle] = {
    "variable": NodeStyle("#ffa657", "#ffa657", "#ffa657", 1, "ellipse"),
    "spaceref": NodeStyle("#ffa657", DARK, "#ffa657", 0.3, "rounded"),
    "at": NodeStyle("#d2a8ff", DARK, "#d2a8ff", 0.3, "rounded"),
    "number": NodeStyle("#79c0ff", DARK, "#79c0ff", 0.3, "pill"),
    "string": NodeStyle("#a5d6ff", DARK, "#a5d6ff", 0.3, "pill"),
    "boolean": NodeStyle("#39c5cf", DARK, "#39c5cf", 0.3, "rounded-tight"),
    "operator": NodeStyle("#ff7b72", DARK, "#ff7b72", 0.3, "diamond"),
    "control": NodeStyle("#f2cc60", DARK, "#f2cc60", 0.3, "diamond"),
    "parallel": NodeStyle("#39c5cf", DARK, "#39c5cf", 0.3, "hexagon"),
    # `collapse` gathers what `hyperpose` fans out, so the two are drawn as
    # the pair they are. A `bar` used to be its shape, which is a shape with
    # no room for a label: `collapse` was drawn 8 units tall with its name at
    # font-size 9 spilling out of both ends. The barrier a collapse draws is
    # not this -- a collapse is drawn by the gathering itself.
    "join": NodeStyle("#39c5cf", DARK, "#39c5cf", 0.3, "hexagon"),
    "async": NodeStyle("#d2a8ff", DARK, "#d2a8ff", 0.3, "pill"),
    "paren": NodeStyle("#7ee787", DARK, "#7ee787", 0.3, "hexagon"),
    # A name the program writes equations for. It is a symbol in every other
    # way and keeps a symbol's shape, so only the colour says that this one
    # is a thing the program can DO rather than a thing it holds. Purple
    # because the two purples already here, `at` and `async`, are both about
    # reaching something rather than storing it.
    "function": NodeStyle("#a371f7", DARK, "#a371f7", 0.3, "rounded"),
    "symbol": NodeStyle("#454c5a", "#e6edf3", "#454c5a", 0.3, "rounded"),
}

PALETTE: dict[NodeRole, NodeColor] = {
    role: NodeColor(style.fill, style.text) for role, style in ROLE_STYLES.items()
}


def semantic_glyph_color(role: NodeRole) -> str:
    """Return the palette foreground used when a role is drawn on a block."""
    style = ROLE_STYLES[role]
    return style.text if role == "symbol" else style.fill


def semantic_token_text_color(role: NodeRole, surface: TokenSurface) -> str:
    """Select one role's text treatment for a graph node or block glyph."""
    if surface == "graph":
        return ROLE_STYLES[role].text
    if surface == "blocks":
        return semantic_glyph_color(role)
    raise ValueError(f"unknown token surface {surface!r}")


def role_style_records(*, editor_aliases: bool = False) -> dict[str, dict[str, Any]]:
    """Serialize the role contract for browser renderers."""
    styles = {
        role: {
            "fill": style.fill,
            "text": style.text,
            "border": style.border,
            "borderOpacity": style.border_opacity,
            "shape": style.shape,
            "glyphColor": semantic_glyph_color(role),
        }
        for role, style in ROLE_STYLES.items()
    }
    if editor_aliases:
        styles["list"] = dict(styles["paren"])
        styles["dot"] = {
            "fill": "#6e7681",
            "text": "#e6edf3",
            "border": "#6e7681",
            "borderOpacity": 0.3,
            "shape": "rounded",
            "glyphColor": styles["symbol"]["glyphColor"],
        }
    return styles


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
    for pattern, role in _ENGINE_TOKENS:
        if pattern.fullmatch(name):
            return role
    if name in BOOLEANS:
        return "boolean"
    if name in OPERATORS:
        return "operator"
    if name in CONTROL:
        return "control"
    if name in PARALLEL:
        return "parallel"
    if name in JOIN:
        return "join"
    if name in ASYNC:
        return "async"
    return _ENGINE_ROLES.get(name, "symbol")


def atom_role(atom: Atom) -> NodeRole:
    """Classify an Atom by its retained PeTTa type, with symbol fallback."""
    if not isinstance(atom, Atom):
        raise TypeError(f"atom must be a metta Atom, got {type(atom).__name__}")
    if isinstance(atom, Variable):
        return "variable"
    if isinstance(atom, Expression):
        return "paren"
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
    if isinstance(atom, Symbol):
        textual = role_of(str(atom))
        return "symbol" if textual in ("number", "string", "boolean") else textual
    return "symbol"


#: The roles that make an atom a VALUE rather than a name for something.
#: `model.heads` decides the same question from the atom's own type, and
#: tests/test_grapher.py holds the two to the same answer.
LITERAL_ROLES = frozenset(("number", "string", "boolean"))


def node_role(node: GraphNode) -> str:
    """Answer the shape role of a graph node."""
    if node.kind != "symbol":
        return node.kind
    atom = node.atom if node.atom is not None and str(node.atom) == node.name else None
    if atom is not None:
        return atom_role(atom)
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
