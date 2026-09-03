"""Purpose: assign MeTTaLingo's tidy-tree geometry to graph nodes using
deterministic monospace widths and directive-aware scaling.
Guarantees: a node reserves its OWN width, so a node wider than the subtree
under it never hangs over what sits beside it. MeTTaLingo centres a node
between its children and spends width only on leaves, which let
`descendants-of` overlap `children-of` once a program's forms were drawn side
by side; this deliberately diverges from that geometry, and
tests/test_graph_parity.py states the divergence and pins the property. A node
is also never wider than `MAX_TEXT` units of text, because a box measured from
an unbounded label is drawn as a horizontal line and shrinks everything else to
fit; `shorten` is the one place that limit is applied and `anim._tray_label`
applies the same one to the answer belt.
Decides: MAX_TEXT, the widest a single label is drawn.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from .color import display_glyph
from .model import Graph, GraphNode

NODE_H = 22
CHAR_W = 7
PAD_X = 12
MIN_W = 24
#: The widest a single node is drawn, in characters. A node holding a long
#: string is not read as text at that width, it is read as a horizontal line,
#: and it sets the scale for everything else: PeTTa's examples hold an atom of
#: 1301 characters, which is a node 9119 units wide against an 800-unit stage,
#: so a whole program is drawn at a tenth of its size to fit one label nobody
#: can read anyway. 48 characters is 348 units, under half the stage, and 99%
#: of the corpus's atoms are 22 characters or fewer, so it shortens 67 of
#: 27391 of them.
#: [measured: p50 3, p90 10, p99 22, max 1301 characters over 27391 atoms;
#:  command=ai-tmp/probe_labels.py; fixture=PeTTa examples; commit=ddf32421b12b353b375265742044d656a455031f]
MAX_TEXT = 48
ROW = NODE_H + 26
GAP = 14
HEAD_GAP = 3 * NODE_H


def display_text(node: GraphNode) -> str:
    """Answer the exact text drawn inside a node.

    Shortened in the MIDDLE when it does not fit, so a quoted string keeps both
    of its quotes and a long name keeps the head that says what it is and the
    tail that ends it. Nothing is lost: the whole text stays on the node record
    as `name`, which is what the editor writes back out.

    This is the one place the drawn text is decided, and `node_width` measures
    what it returns, so the box always fits the label and both the browser
    player and the GIF draw the same string.
    """
    if node.kind == "list":
        return "( )"
    if node.kind == "dot":
        return "•"
    if not node.name:
        return "?"
    return shorten(display_glyph(node.name))


def text_units(text: str) -> int:
    """Measure text the way the reference formula does, in UTF-16 units."""
    return len(text.encode("utf-16-le", errors="surrogatepass")) // 2


def shorten(text: str, limit: int | None = None) -> str:
    """Cut text to `limit` units wide, elided in the MIDDLE.

    Budgeted in UTF-16 units rather than characters, because that is what the
    width is measured in: counting characters instead would leave 48 astral
    characters measuring 96 units and drawing a 684-unit node, which is the
    very thing the limit exists to prevent. Slicing is still by character, so
    a surrogate pair is never cut in half.

    Two thirds head and one third tail: the head says what the atom is and the
    tail carries its closing delimiter, so a quoted string still reads as one.

    Shared by the nodes and the answer belt because they are measured by the
    same formula and have to agree; a belt item is dropped when the belt is
    full, but the last one cannot be dropped, so without this one long answer
    draws straight off the end of the belt.
    """
    # Read at the call rather than bound as a default, so MAX_TEXT stays the
    # one place the limit lives and setting it takes effect.
    limit = MAX_TEXT if limit is None else limit
    if text_units(text) <= limit:
        return text
    budgets = ((limit - 1) * 2 // 3, limit - 1 - (limit - 1) * 2 // 3)
    ends: list[str] = []
    for characters, budget in zip((text, text[::-1]), budgets, strict=True):
        kept, used = [], 0
        for character in characters:
            cost = text_units(character)
            if used + cost > budget:
                break
            kept.append(character)
            used += cost
        ends.append("".join(kept))
    return f"{ends[0]}\u2026{ends[1][::-1]}"


def node_width(node: GraphNode) -> int:
    """Measure a node with the reference fixed-width formula."""
    return max(MIN_W, text_units(display_text(node)) * CHAR_W + PAD_X)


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
    placed: list[str] = []
    cursor_x = float(origin_x)

    def measure(node: GraphNode) -> float:
        node_scale = scale(node)
        if not isinstance(node_scale, (int, float)) or node_scale <= 0:
            raise ValueError(f"scale for node {node.id} must be a positive number")
        return node_width(node) * node_scale

    def place(head_id: str) -> None:
        """Place one head and everything under it, depth as DATA.

        A post-order walk: a node's own place is the middle of where its
        children ended up, so the children are done first and each hands its
        position back. Carried on an explicit stack rather than Python's,
        because a term is as deep as a program makes it and `ch12` builds
        2,500 nested `S`: recursing per level raised `RecursionError` at about
        1,000 and lost the whole drawing [measured 2026-09-03,
        ai-tmp/probe_depth_limit.py].
        """
        nonlocal cursor_x
        #: node id, depth, whether its children are already on the stack, the
        #: cursor when they started, how many nodes were placed before them,
        #: where they ended up, and the list this node reports its own place to.
        root_positions: list[float] = []
        stack: list[list[Any]] = [[head_id, 0, False, 0.0, 0, [], root_positions]]
        while stack:
            frame = stack[-1]
            node_id, depth, expanded, opening, mine, positions, report = frame
            node = graph.nodes.get(node_id)
            if node is None:
                report.append(cursor_x)
                stack.pop()
                continue
            if not expanded:
                if node_id in visited:
                    report.append(node.x)
                    stack.pop()
                    continue
                visited.add(node_id)
                placed.append(node_id)
                node.y = float(origin_y) + depth * ROW
                children = graph.children_of(node_id)
                if not children:
                    width = measure(node)
                    node.x = cursor_x + width / 2
                    cursor_x += width + GAP
                    report.append(node.x)
                    stack.pop()
                    continue
                frame[2] = True
                frame[3] = cursor_x
                frame[4] = len(placed)
                stack.extend(
                    [child, depth + 1, False, 0.0, 0, [], positions]
                    for child in reversed(children)
                )
                continue
            node.x = (min(positions) + max(positions)) / 2
            # A node WIDER than the subtree under it still needs its own room.
            # The centre of a narrow subtree left `descendants-of` hanging over
            # whatever sat beside it, which is the contour a tidy tree is
            # supposed to keep: the subtree is nudged right until the label
            # clears the space already spoken for, and the cursor is advanced
            # past its right edge.
            width = measure(node)
            overhang = opening - (node.x - width / 2)
            if overhang > 0:
                for moved in placed[mine:]:
                    graph.nodes[moved].x += overhang
                node.x += overhang
                cursor_x += overhang
            cursor_x = max(cursor_x, node.x + width / 2 + GAP)
            report.append(node.x)
            stack.pop()

    for head in graph.heads():
        place(head.id)
        cursor_x += HEAD_GAP
