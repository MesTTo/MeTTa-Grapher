"""Purpose: represent imported PeTTa atoms as the cycle-guarded node graph
used by the MeTTaLingo visual system, with deterministic node identities,
ordered edges, retained semantic leaves, and tidy-layout entry points.
Guarantees: an unchanged imported leaf or expression head keeps its original
PeTTa Atom, including opaque grounded identity and live handles.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from functools import cmp_to_key
from typing import Literal

from metta import Atom, Expression, Grounded, Symbol, Variable

NodeKind = Literal["symbol", "list", "dot"]
_KINDS = frozenset(("symbol", "list", "dot"))
_X_EPSILON = 0.01


def _coordinates(x: float, y: float) -> tuple[float, float]:
    if any(
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        for value in (x, y)
    ):
        raise ValueError("node coordinates must be finite numbers")
    return x, y


@dataclass
class GraphNode:
    """One named and positioned node, with an optional semantic leaf."""

    id: str
    name: str
    kind: NodeKind = "symbol"
    x: float = 0
    y: float = 0
    atom: Atom | None = None


class Graph:
    """A deterministic, cycle-guarded directed acyclic graph."""

    def __init__(self) -> None:
        self.nodes: dict[str, GraphNode] = {}
        self._children: dict[str, list[str]] = {}
        self._parents: dict[str, list[str]] = {}
        self._next_id = 0

    def add(
        self,
        name: str,
        *,
        kind: NodeKind = "symbol",
        x: float = 0,
        y: float = 0,
        node_id: str | None = None,
        atom: Atom | None = None,
    ) -> GraphNode:
        """Add one node, preserving an explicit identity when supplied."""
        if not isinstance(name, str):
            raise TypeError(f"node name must be str, got {type(name).__name__}")
        if kind not in _KINDS:
            raise ValueError(f"node kind must be symbol, list, or dot, got {kind!r}")
        if atom is not None:
            if not isinstance(atom, Atom):
                raise TypeError(
                    f"node atom must be a metta Atom, got {type(atom).__name__}"
                )
            if kind != "symbol":
                raise ValueError("only symbol graph nodes can retain a PeTTa atom")
            if str(atom) != name:
                raise ValueError(
                    f"node name {name!r} does not display retained atom {atom!s}"
                )
        x, y = _coordinates(x, y)
        identity = node_id if node_id is not None else self._fresh_id()
        if not isinstance(identity, str) or not identity:
            raise ValueError("node id must be a non-empty string")
        if identity in self.nodes:
            raise ValueError(f"node id {identity!r} already exists")
        node = GraphNode(identity, name, kind, x, y, atom)
        self.nodes[identity] = node
        return node

    def remove(self, node_id: str) -> bool:
        """Remove one node and every edge touching it."""
        if node_id not in self.nodes:
            return False
        for parent_id in self.parents_of(node_id):
            self.disconnect(parent_id, node_id)
        for child_id in self.children_of(node_id):
            self.disconnect(node_id, child_id)
        del self.nodes[node_id]
        self._children.pop(node_id, None)
        self._parents.pop(node_id, None)
        return True

    def move(self, node_id: str, x: float, y: float) -> None:
        """Move one known node to finite graph coordinates."""
        node = self.nodes.get(node_id)
        if node is None:
            raise KeyError(f"graph has no node {node_id!r}")
        x, y = _coordinates(x, y)
        node.x = x
        node.y = y

    def _fresh_id(self) -> str:
        while f"n{self._next_id}" in self.nodes:
            self._next_id += 1
        identity = f"n{self._next_id}"
        self._next_id += 1
        return identity

    def children_of(self, node_id: str) -> list[str]:
        """Answer child identities in insertion order."""
        return list(self._children.get(node_id, ()))

    def parents_of(self, node_id: str) -> list[str]:
        """Answer parent identities in insertion order."""
        return list(self._parents.get(node_id, ()))

    def can_connect(self, parent_id: str, child_id: str) -> bool:
        """Whether a new edge would refer to known nodes and remain acyclic."""
        if parent_id == child_id:
            return False
        if parent_id not in self.nodes or child_id not in self.nodes:
            return False
        if child_id in self._children.get(parent_id, ()):
            return False
        return not self._reaches(child_id, parent_id)

    def connect(self, parent_id: str, child_id: str) -> bool:
        """Add a legal parent-to-child edge and report whether it was added."""
        if not self.can_connect(parent_id, child_id):
            return False
        self._children.setdefault(parent_id, []).append(child_id)
        self._parents.setdefault(child_id, []).append(parent_id)
        return True

    def disconnect(self, parent_id: str, child_id: str) -> bool:
        """Remove one edge in both directions and report whether it existed."""
        children = self._children.get(parent_id)
        if children is None or child_id not in children:
            return False
        self._children[parent_id] = [identity for identity in children if identity != child_id]
        parents = self._parents.get(child_id, [])
        self._parents[child_id] = [identity for identity in parents if identity != parent_id]
        return True

    def sorted_children(self, node_id: str) -> list[GraphNode]:
        """Answer children in screen order, using y to break x ties."""
        children = [
            self.nodes[child_id]
            for child_id in self._children.get(node_id, ())
            if child_id in self.nodes
        ]

        def compare(left: GraphNode, right: GraphNode) -> int:
            delta = left.y - right.y if abs(left.x - right.x) < _X_EPSILON else left.x - right.x
            return (delta > 0) - (delta < 0)

        children.sort(key=cmp_to_key(compare))
        return children

    def heads(self) -> list[GraphNode]:
        """Answer every parentless node in insertion order."""
        return [node for node in self.nodes.values() if not self._parents.get(node.id)]

    def find_heads(self, node_id: str) -> list[GraphNode]:
        """Walk upward to every parentless node, deduplicating shared roots."""
        heads: dict[str, GraphNode] = {}
        seen: set[str] = set()

        def visit(current: str) -> None:
            if current in seen:
                return
            seen.add(current)
            parents = self._parents.get(current, ())
            if not parents:
                node = self.nodes.get(current)
                if node is not None:
                    heads[current] = node
                return
            for parent in parents:
                visit(parent)

        visit(node_id)
        return list(heads.values())

    def composed_text(self, node_id: str) -> str:
        """Render the exact MeTTa subterm rooted at one node."""
        node = self.nodes.get(node_id)
        if node is None:
            raise KeyError(f"graph has no node {node_id!r}")
        children = [self.composed_text(child.id) for child in self.sorted_children(node_id)]
        if node.kind == "list":
            return f"({' '.join(children)})"
        if node.kind == "dot":
            if not children:
                return "()"
            return children[0] if len(children) == 1 else f"({' '.join(children)})"
        return node.name if not children else f"({node.name} {' '.join(children)})"

    def path_keys(self) -> dict[str, str]:
        """Map each node to its stable path within the ordered head trees."""
        keys: dict[str, str] = {}

        def walk(node_id: str, path: str) -> None:
            keys[node_id] = path
            for index, child in enumerate(self.sorted_children(node_id)):
                walk(child.id, f"{path}.{index}")

        for index, head in enumerate(self.heads()):
            walk(head.id, f"h{index}")
        return keys

    def clone(self) -> Graph:
        """Copy node identities, coordinates, and ordered edges."""
        copied = Graph()
        for node in self.nodes.values():
            copied.add(
                node.name,
                kind=node.kind,
                x=node.x,
                y=node.y,
                node_id=node.id,
                atom=(
                    node.atom
                    if node.atom is not None and str(node.atom) == node.name
                    else None
                ),
            )
        for parent_id, children in self._children.items():
            for child_id in children:
                if not copied.connect(parent_id, child_id):
                    raise RuntimeError(
                        f"failed to clone graph edge {parent_id!r} -> {child_id!r}"
                    )
        copied._next_id = self._next_id
        return copied

    def _reaches(self, start: str, target: str) -> bool:
        seen: set[str] = set()
        stack = [start]
        while stack:
            current = stack.pop()
            if current == target:
                return True
            if current in seen:
                continue
            seen.add(current)
            stack.extend(self._children.get(current, ()))
        return False


def atom_to_graph(
    atoms: Iterable[Atom],
    *,
    scale_of: Callable[[GraphNode], float] | None = None,
) -> Graph:
    """Import atoms to graph nodes, edges, and the MeTTaLingo tidy layout."""
    graph = Graph()
    for index, atom in enumerate(atoms):
        if not isinstance(atom, Atom):
            raise TypeError(
                f"atoms[{index}] must be a metta Atom, got {type(atom).__name__}"
            )
        _build_node(graph, atom)
    from .layout import layout

    layout(graph, scale_of=scale_of)
    return graph


def _build_node(graph: Graph, atom: Atom) -> str:
    if isinstance(atom, Expression):
        items = atom.children
        head = items[0] if items else None
        if len(items) >= 2 and isinstance(head, (Symbol, Variable, Grounded)):
            node = graph.add(str(head), atom=head)
            for child in items[1:]:
                connected = graph.connect(node.id, _build_node(graph, child))
                if not connected:
                    raise RuntimeError(f"failed to import child of {atom}")
            return node.id
        node = graph.add("", kind="list")
        for child in items:
            connected = graph.connect(node.id, _build_node(graph, child))
            if not connected:
                raise RuntimeError(f"failed to import list child of {atom}")
        return node.id
    return graph.add(str(atom), atom=atom).id
