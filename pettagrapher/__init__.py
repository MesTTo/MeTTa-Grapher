"""Purpose: pettagrapher, MeTTa terms drawn through metta's public surface.
Terms retain the nested block view, programs gain MeTTaLingo's connected
node graph, traces animate calls and exits, spaces stack their atoms, and
derivations show each proof step. Every page is self-contained. dot()
exports Graphviz source for tools that speak it.
Structural editor pages cannot run PeTTa's SWI-Prolog engine in the
browser. serve() keeps that engine on localhost and bridges evaluation.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: iterative layout for pathologically deep terms;
    today layout recurses, which human-scale terms never notice.
"""

from __future__ import annotations

import html
from typing import Any

from metta.atoms import Atom, Expression, Grounded, Handle, Symbol, Variable

from .anim import TraceEvent, reduction_page
from .canonical import canonical_atom, canonical_text
from .color import role_of
from .completions import completions_for
from .editor import editor_page
from .graph import graph_page, graph_svg
from .model import Graph, GraphNode, atom_to_graph
from .serialize import (
    compose_atom,
    from_json,
    from_source,
    graph_to_atoms,
    parse_program,
    to_json,
    to_source,
)
from .server import EditorServer, serve
from .viewport import Viewport, initial_viewport, pan, to_screen, to_world, zoom_at

__version__ = "0.3.0"

__all__ = [
    "EditorServer",
    "Graph",
    "GraphNode",
    "TraceEvent",
    "Viewport",
    "atom_to_graph",
    "canonical_atom",
    "canonical_text",
    "completions_for",
    "compose_atom",
    "derivation_page",
    "dot",
    "editor_page",
    "from_json",
    "from_source",
    "graph_page",
    "graph_svg",
    "graph_to_atoms",
    "initial_viewport",
    "pan",
    "parse_program",
    "reduction_page",
    "save",
    "serve",
    "space_page",
    "term_page",
    "term_svg",
    "to_json",
    "to_screen",
    "to_source",
    "to_world",
    "zoom_at",
]

# Layout constants: a monospace estimate carries the whole geometry, so
# the output is deterministic with no font metrics dependency.
_CHAR = 7.4
_PAD = 6
_GAP = 4
_LEAF_H = 22

_STYLE = """
  svg.pg { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
           font-size: 12px; background: #1b1d23; }
  .pg-expr { stroke: #3d444d; rx: 6; }
  .pg-sym  { fill: #21262d; stroke: #3d444d; rx: 4; }
  .pg-var  { fill: #ffa657; stroke: #ffa657; rx: 4; }
  .pg-gnd  { fill: #21262d; stroke: #3d444d; rx: 4; }
  .pg-text { fill: #e6edf3; }
  .pg-var + .pg-text { fill: #1b1d23; }
  .pg-sym[data-role="operator"] + .pg-text,
  .pg-sym[data-role="control"] + .pg-text { fill: #ff7b72; }
  .pg-sym[data-role="spaceref"] + .pg-text { fill: #ffa657; }
  .pg-sym[data-role="at"] + .pg-text { fill: #d2a8ff; }
  .pg-gnd[data-role="number"] + .pg-text { fill: #79c0ff; }
  .pg-gnd[data-role="string"] + .pg-text { fill: #a5d6ff; }
"""

_PAGE = """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
  body {{ background: #0d1117; color: #e6edf3; margin: 2rem;
         font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }}
  h1 {{ font-size: 1.1rem; }}
  .pg-row {{ margin: 0.6rem 0; }}
  .pg-tree {{ list-style: none; padding-left: 1.2rem;
              border-left: 1px solid #3d444d; }}
  .pg-eq {{ color: #9ca3af; font-size: 0.85rem; margin-left: 0.4rem; }}
  {style}
</style>
</head>
<body>
<h1>{title}</h1>
{body}
</body>
</html>
"""


def _label(atom: Atom) -> tuple[str, str, str]:
    """The text, CSS class, and visual role one leaf block shows."""
    if isinstance(atom, Symbol):
        return str(atom), "pg-sym", role_of(str(atom))
    if isinstance(atom, Variable):
        return str(atom), "pg-var", "variable"
    # Handle before Grounded: a live reference is a Grounded species whose
    # value slot is deliberately unset, identity rather than payload, so
    # &self shows its name and never asks for a payload it does not carry.
    if isinstance(atom, Handle):
        return str(atom), "pg-gnd", role_of(str(atom))
    if isinstance(atom, Grounded):
        text = repr(atom.value) if isinstance(atom.value, str) else str(atom)
        return text, "pg-gnd", role_of(str(atom))
    return str(atom), "pg-gnd", role_of(str(atom))


def _block(atom: Atom, depth: int = 0) -> tuple[str, float, float]:
    """One atom as an SVG fragment positioned at its own origin, with its
    width and height, children nested left to right inside their holder."""
    if not isinstance(atom, Expression):
        text, kind, role = _label(atom)
        width = max(len(text) * _CHAR + 2 * _PAD, 18)
        fragment = (
            f'<rect class="{kind}" data-role="{role}" width="{width:.0f}" height="{_LEAF_H}"/>'
            f'<text class="pg-text" x="{_PAD}" y="{_LEAF_H - 7}">{html.escape(text)}</text>'
        )
        return fragment, width, _LEAF_H
    parts = [_block(child, depth + 1) for child in atom.children]
    inner_w = sum(w for _, w, _ in parts) + _GAP * max(len(parts) - 1, 0)
    inner_h = max((h for _, _, h in parts), default=_LEAF_H)
    width = inner_w + 2 * _PAD
    height = inner_h + 2 * _PAD
    fill = "#2b313b" if depth % 2 == 0 else "#21262d"
    pieces = [
        f'<rect class="pg-expr" fill="{fill}" width="{width:.0f}" height="{height:.0f}"/>'
    ]
    x = _PAD
    for fragment, w, h in parts:
        y = _PAD + (inner_h - h) / 2
        pieces.append(f'<g transform="translate({x:.0f},{y:.0f})">{fragment}</g>')
        x += w + _GAP
    return "".join(pieces), width, height


def term_svg(atom: Any) -> str:
    """One term as a self-contained SVG: expressions are holders, leaves
    are labeled blocks colored by metatype.

        svg = pettagrapher.term_svg(m.parse("(= (fact $n) ...)"))
    """
    target = atom if isinstance(atom, Atom) else _parse(atom)
    fragment, width, height = _block(target)
    return (
        f'<svg class="pg" xmlns="http://www.w3.org/2000/svg" '
        f'width="{width:.0f}" height="{height:.0f}" '
        f'viewBox="0 0 {width:.0f} {height:.0f}">'
        f"<style>{_STYLE}</style>{fragment}</svg>"
    )


def _parse(source: Any) -> Atom:
    from metta.atoms import parse
    from metta.wire import encode

    if isinstance(source, str):
        return parse(source)
    return encode(source)


def term_page(atom: Any, title: str = "term") -> str:
    """One term as a complete page."""
    return _PAGE.format(title=html.escape(title), style="", body=term_svg(atom))


def space_page(m, title: str | None = None) -> str:
    """Every stored atom of a space, one block per atom, in stored order."""
    rows = "\n".join(
        f'<div class="pg-row">{term_svg(canonical_atom(atom))}</div>'
        for atom in m.atoms()
    )
    return _PAGE.format(
        title=html.escape(title or f"space {m.name}"), style="", body=rows
    )


def _tree(node: Any) -> str:
    from metta.derivation import Builtin, Fact, Step

    if isinstance(node, Step):
        children = "".join(f"<li>{_tree(c)}</li>" for c in node.children)
        return (
            f'<div class="pg-row">{term_svg(canonical_atom(node.call))} = '
            f'{term_svg(canonical_atom(node.answer))}'
            f'<span class="pg-eq">by '
            f'{html.escape(str(canonical_atom(node.equation)))}</span></div>'
            + (f'<ul class="pg-tree">{children}</ul>' if children else "")
        )
    if isinstance(node, Fact):
        return (
            f'<div class="pg-row">{term_svg(canonical_atom(node.atom))}'
            f'<span class="pg-eq">fact in {html.escape(node.space)}</span></div>'
        )
    if isinstance(node, Builtin):
        return (
            f'<div class="pg-row"><span class="pg-eq">builtin '
            f'{html.escape(canonical_text(node.text))}</span></div>'
        )
    return f'<div class="pg-row">{html.escape(canonical_text(str(node)))}</div>'


def derivation_page(m, target: Any, title: str | None = None) -> str:
    """Every proof m.derivation(target) answers, as trees: each step shows
    its call, its answer, the equation that fired, and its children."""
    derivations = m.derivation(target)
    sections = []
    for i, derivation in enumerate(derivations, 1):
        children = "".join(f"<li>{_tree(c)}</li>" for c in derivation.children)
        sections.append(
            f"<h2>proof {i}</h2>"
            f'<div class="pg-row">{term_svg(canonical_atom(derivation.call))} = '
            f'{term_svg(canonical_atom(derivation.answer))}</div>'
            + (f'<ul class="pg-tree">{children}</ul>' if children else "")
        )
    return _PAGE.format(
        title=html.escape(title or f"derivation of {target}"),
        style="",
        body="\n".join(sections) or "<p>no derivation answered</p>",
    )


def dot(atom: Any, name: str = "term") -> str:
    """The term as Graphviz source: one node per subterm, edges to parts."""
    target = atom if isinstance(atom, Atom) else _parse(atom)
    lines = [f"digraph {name} {{", '  node [fontname="monospace"];']
    counter = [0]

    def emit(node: Atom) -> str:
        identity = f"n{counter[0]}"
        counter[0] += 1
        if isinstance(node, Expression):
            lines.append(f'  {identity} [label="()" shape=box];')
            for child in node.children:
                lines.append(f"  {identity} -> {emit(child)};")
        else:
            text, _, _ = _label(node)
            escaped = text.replace("\\", "\\\\").replace('"', '\\"')
            lines.append(f'  {identity} [label="{escaped}"];')
        return identity

    emit(target)
    lines.append("}")
    return "\n".join(lines)


def save(page: str, path: str) -> str:
    """Write a rendered page; answers the path for chaining."""
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(page)
    return path
