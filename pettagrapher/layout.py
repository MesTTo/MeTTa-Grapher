"""Purpose: assign the exact MeTTaLingo tidy-tree geometry to graph
nodes using deterministic monospace widths and directive-aware scaling.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from collections.abc import Callable

from .color import display_glyph
from .model import Graph, GraphNode

NODE_H = 22
CHAR_W = 7
PAD_X = 12
MIN_W = 24
ROW = NODE_H + 26
GAP = 14
HEAD_GAP = 3 * NODE_H


def display_text(node: GraphNode) -> str:
    """Answer the exact text drawn inside a node."""
    if node.kind == "list":
        return "( )"
    if node.kind == "dot":
        return "•"
    return display_glyph(node.name) if node.name else "?"


def node_width(node: GraphNode) -> int:
    """Measure a node with the reference fixed-width formula."""
    text = display_text(node)
    utf16_units = len(text.encode("utf-16-le", errors="surrogatepass")) // 2
    return max(MIN_W, utf16_units * CHAR_W + PAD_X)


def layout(
    graph: Graph,
    *,
    origin_x: float = 0,
    origin_y: float = 0,
    scale_of: Callable[[GraphNode], float] | None = None,
) -> None:
    """Place graph heads as packed top-down tidy trees."""
    if not isinstance(origin_x, (int, float)) or not isinstance(origin_y, (int, float)):
        raise TypeError("layout origins must be numbers")
    scale = scale_of or (lambda _node: 1.0)
    visited: set[str] = set()
    cursor_x = float(origin_x)

    def place(node_id: str, depth: int) -> float:
        nonlocal cursor_x
        node = graph.nodes.get(node_id)
        if node is None:
            return cursor_x
        if node_id in visited:
            return node.x
        visited.add(node_id)
        node.y = float(origin_y) + depth * ROW
        children = graph.children_of(node_id)
        if not children:
            node_scale = scale(node)
            if not isinstance(node_scale, (int, float)) or node_scale <= 0:
                raise ValueError(f"scale for node {node.id} must be a positive number")
            width = node_width(node) * node_scale
            node.x = cursor_x + width / 2
            cursor_x += width + GAP
            return node.x
        positions = [place(child, depth + 1) for child in children]
        node.x = (min(positions) + max(positions)) / 2
        return node.x

    for head in graph.heads():
        place(head.id, 0)
        cursor_x += HEAD_GAP
