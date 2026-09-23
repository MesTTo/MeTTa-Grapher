"""Purpose: mettagrapher, MeTTa terms drawn through metta's public surface.
Terms retain the nested block view, programs gain MeTTaLingo's connected
node graph, reductions expose substitutions and branch frontiers, spaces stack their atoms, and
derivations show each proof step. Every page is self-contained. dot()
exports Graphviz source for tools that speak it.
Structural editor pages cannot run PeTTa's SWI-Prolog engine in the
browser. serve() keeps that engine on localhost and bridges evaluation.
Guarantees: runtime-facing code imports PeTTa's curated root surface and
spaces are consumed through their public collection protocol.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: iterative layout for pathologically deep terms;
    today layout recurses, which human-scale terms never notice.
"""

from __future__ import annotations

import html
from typing import Any

try:
    from metta import Atom, Expression, Grounded, Handle, Symbol, Variable
except ModuleNotFoundError as error:
    if error.name != "metta":
        raise
    raise ModuleNotFoundError(
        "mettagrapher requires PeTTa's pymetta Python package; "
        "run `npm run pin-reference`, then "
        "`python -m pip install -e 'repos/petta-v0.8.0/extensions/python[engine]'` "
        "from the MeTTaGrapher checkout"
    ) from error

from .activation import DEFAULT_ACTIVATION_GLOW, ActivationGlow
from .anim import TraceEvent, reduction_page
from .blocks import block_svg
from .canonical import canonical_atom, canonical_text
from .color import role_of
from .completions import completions_for
from .editor import editor_page
from .graph import graph_page, graph_svg
from .model import Graph, GraphNode, atom_to_graph
from .reduction import emptied, isolated
from .motion import (
    CURVE_SAMPLE_COUNT,
    DEFAULT_PROGRESS_CURVE,
    DEFAULT_SETTLE_CURVE,
    ProgressCurve,
    SettleCurve,
    compile_settle_curve,
)
from .raster import reduction_svgs, render_reduction_gif, write_reduction_gif
from .reduction import Reduction, ReductionFrame, reduction_trace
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
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    settings_from_space,
)
from .substitution import DEFAULT_SUBSTITUTION_MOTION, SubstitutionMotion
from .viewport import Viewport, initial_viewport, pan, to_screen, to_world, zoom_at

__version__ = "0.4.0"

__all__ = [
    "DEFAULT_ACTIVATION_GLOW",
    "DEFAULT_GRAPHER_SETTINGS",
    "DEFAULT_PROGRESS_CURVE",
    "DEFAULT_SETTLE_CURVE",
    "CURVE_SAMPLE_COUNT",
    "compile_settle_curve",
    "DEFAULT_SETTINGS_SPACE",
    "DEFAULT_SUBSTITUTION_MOTION",
    "ActivationGlow",
    "EditorServer",
    "Graph",
    "GraphNode",
    "GrapherSettings",
    "ProgressCurve",
    "emptied",
    "isolated",
    "SettleCurve",
    "Reduction",
    "ReductionFrame",
    "SubstitutionMotion",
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
    "gif",
    "graph_page",
    "graph_svg",
    "graph_to_atoms",
    "initial_viewport",
    "pan",
    "parse_program",
    "reduction_page",
    "reduction_svgs",
    "reduction_trace",
    "render_reduction_gif",
    "save",
    "save_gif",
    "serve",
    "settings_from_space",
    "space_page",
    "term_page",
    "term_svg",
    "to_json",
    "to_screen",
    "to_source",
    "to_world",
    "write_reduction_gif",
    "zoom_at",
]

gif = render_reduction_gif
save_gif = write_reduction_gif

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


def term_svg(atom: Any) -> str:
    """One term as a self-contained SVG: expressions are holders, leaves
    are labeled blocks colored by metatype.

        svg = mettagrapher.term_svg(m.parse("(= (fact $n) ...)"))
    """
    target = atom if isinstance(atom, Atom) else _parse(atom)
    return block_svg([target])


def _parse(source: Any) -> Atom:
    from metta import parse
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
        f'<div class="pg-row">{term_svg(canonical_atom(atom))}</div>' for atom in m
    )
    return _PAGE.format(
        title=html.escape(title or f"space {m.name}"), style="", body=rows
    )


def _tree(node: Any) -> str:
    from metta.derivation import Builtin, Fact, Step, Truncated

    if isinstance(node, Step):
        children = "".join(f"<li>{_tree(c)}</li>" for c in node.children)
        return (
            f'<div class="pg-row">{term_svg(canonical_atom(node.call))} = '
            f"{term_svg(canonical_atom(node.answer))}"
            f'<span class="pg-eq">by '
            f"{html.escape(str(canonical_atom(node.equation)))}</span></div>"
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
            f"{html.escape(canonical_text(node.text))}</span></div>"
        )
    if isinstance(node, Truncated):
        return (
            '<div class="pg-row"><span class="pg-eq">truncated '
            f"{html.escape(canonical_text(node.text))}</span></div>"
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
            f"{term_svg(canonical_atom(derivation.answer))}</div>"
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
