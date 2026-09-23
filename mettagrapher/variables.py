"""Purpose: link repeated same-name variables into MeTTaLingo's faint
per-head variable nets in deterministic screen order.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from itertools import pairwise

from .model import Graph


def variable_links(graph: Graph) -> list[tuple[str, str]]:
    """Chain repeated variable occurrences within each graph head."""
    groups: dict[tuple[str, str], list[str]] = {}
    for node in graph.nodes.values():
        if node.kind != "symbol" or not node.name.startswith("$"):
            continue
        heads = graph.find_heads(node.id)
        if not heads:
            continue
        groups.setdefault((heads[0].id, node.name), []).append(node.id)

    links: list[tuple[str, str]] = []
    for identities in groups.values():
        if len(identities) < 2:
            continue
        nodes = sorted(
            (graph.nodes[identity] for identity in identities),
            key=lambda node: (node.x, node.y),
        )
        links.extend((left.id, right.id) for left, right in pairwise(nodes))
    return links
