"""Purpose: pettagrapher, MeTTa terms drawn, built on the petta library's
public surface alone: a term renders as nested blocks (the reading
MeTTaLingo's grapher proved for MeTTa structure), a space renders as its
atoms stacked, a derivation renders as its proof tree with every call and
equation visible, and every page is one self-contained HTML file with no
external assets, served with any static server. dot() exports the same
term as Graphviz source for the tools that speak it.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: iterative layout for pathologically deep terms;
    today layout recurses, which human-scale terms never notice.
"""

from __future__ import annotations

import html
from typing import Any

from petta.atoms import Atom, Expr, Gnd, Sym, Var

__version__ = "0.1.0"

__all__ = [
    "term_svg",
    "term_page",
    "space_page",
    "derivation_page",
    "dot",
    "save",
]

# Layout constants: a monospace estimate carries the whole geometry, so
# the output is deterministic with no font metrics dependency.
_CHAR = 7.4
_PAD = 6
_GAP = 4
_LEAF_H = 22

_STYLE = """
  svg.pg { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
           font-size: 12px; }
  .pg-expr { fill: #f5f7fa; stroke: #8a94a6; rx: 6; }
  .pg-sym  { fill: #e8eef7; stroke: #5b7db1; rx: 4; }
  .pg-var  { fill: #f3ecf9; stroke: #8f6bb1; rx: 4; }
  .pg-gnd  { fill: #eaf5ee; stroke: #5f9d75; rx: 4; }
  .pg-text { fill: #1d2433; }
"""

_PAGE = """<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
  body {{ background: #ffffff; color: #1d2433; margin: 2rem;
         font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }}
  h1 {{ font-size: 1.1rem; }}
  .pg-row {{ margin: 0.6rem 0; }}
  .pg-tree {{ list-style: none; padding-left: 1.2rem;
              border-left: 1px solid #d5dbe4; }}
  .pg-eq {{ color: #5b6472; font-size: 0.85rem; margin-left: 0.4rem; }}
  {style}
</style>
</head>
<body>
<h1>{title}</h1>
{body}
</body>
</html>
"""


def _label(atom: Atom) -> tuple[str, str]:
    """The text and CSS class one leaf block shows."""
    if isinstance(atom, Sym):
        return str(atom), "pg-sym"
    if isinstance(atom, Var):
        return str(atom), "pg-var"
    if isinstance(atom, Gnd):
        return repr(atom.value) if isinstance(atom.value, str) else str(atom), "pg-gnd"
    return str(atom), "pg-gnd"


def _block(atom: Atom) -> tuple[str, float, float]:
    """One atom as an SVG fragment positioned at its own origin, with its
    width and height, children nested left to right inside their holder."""
    if not isinstance(atom, Expr):
        text, kind = _label(atom)
        width = max(len(text) * _CHAR + 2 * _PAD, 18)
        fragment = (
            f'<rect class="{kind}" width="{width:.0f}" height="{_LEAF_H}"/>'
            f'<text class="pg-text" x="{_PAD}" y="{_LEAF_H - 7}">{html.escape(text)}</text>'
        )
        return fragment, width, _LEAF_H
    parts = [_block(child) for child in atom.children]
    inner_w = sum(w for _, w, _ in parts) + _GAP * max(len(parts) - 1, 0)
    inner_h = max((h for _, _, h in parts), default=_LEAF_H)
    width = inner_w + 2 * _PAD
    height = inner_h + 2 * _PAD
    pieces = [f'<rect class="pg-expr" width="{width:.0f}" height="{height:.0f}"/>']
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
    from petta.atoms import encode, parse

    if isinstance(source, str):
        return parse(source)
    return encode(source)


def term_page(atom: Any, title: str = "term") -> str:
    """One term as a complete page."""
    return _PAGE.format(title=html.escape(title), style="", body=term_svg(atom))


def space_page(m, title: str | None = None) -> str:
    """Every stored atom of a space, one block per atom, in stored order."""
    rows = "\n".join(
        f'<div class="pg-row">{term_svg(atom)}</div>' for atom in m.atoms()
    )
    return _PAGE.format(
        title=html.escape(title or f"space {m.space_name}"), style="", body=rows
    )


def _tree(node: Any) -> str:
    from petta.derivation import Builtin, Fact, Step

    if isinstance(node, Step):
        children = "".join(f"<li>{_tree(c)}</li>" for c in node.children)
        return (
            f'<div class="pg-row">{term_svg(node.call)} = {term_svg(node.answer)}'
            f'<span class="pg-eq">by {html.escape(str(node.equation))}</span></div>'
            + (f'<ul class="pg-tree">{children}</ul>' if children else "")
        )
    if isinstance(node, Fact):
        return (
            f'<div class="pg-row">{term_svg(node.atom)}'
            f'<span class="pg-eq">fact in {html.escape(node.space)}</span></div>'
        )
    if isinstance(node, Builtin):
        return f'<div class="pg-row"><span class="pg-eq">builtin {html.escape(node.text)}</span></div>'
    return f'<div class="pg-row">{html.escape(str(node))}</div>'


def derivation_page(m, target: Any, title: str | None = None) -> str:
    """Every proof m.derivation(target) answers, as trees: each step shows
    its call, its answer, the equation that fired, and its children."""
    derivations = m.derivation(target)
    sections = []
    for i, derivation in enumerate(derivations, 1):
        children = "".join(f"<li>{_tree(c)}</li>" for c in derivation.children)
        sections.append(
            f"<h2>proof {i}</h2>"
            f'<div class="pg-row">{term_svg(derivation.call)} = {term_svg(derivation.answer)}</div>'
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
        if isinstance(node, Expr):
            lines.append(f'  {identity} [label="()" shape=box];')
            for child in node.children:
                lines.append(f"  {identity} -> {emit(child)};")
        else:
            text, _ = _label(node)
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
