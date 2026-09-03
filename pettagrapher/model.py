"""Purpose: represent imported PeTTa atoms as the cycle-guarded node graph
used by the MeTTaLingo visual system, with deterministic node identities,
ordered edges, retained semantic leaves, and tidy-layout entry points.
Guarantees: an unchanged imported leaf or expression head keeps its original
PeTTa Atom, including opaque grounded identity and live handles; a node
imported from a form that source marked with ``!`` carries that marker, which
speaks while the node is a head and is dormant while it has a parent.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import math
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from functools import cmp_to_key
from typing import Literal

from numbers import Number

from metta import Atom, Expression, Grounded, Handle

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
    #: Whether source wrote this top-level form with a ``!`` query marker. The
    #: flag lives on the node rather than beside the graph because a program's
    #: heads are its parentless nodes, and MeTTa's meaning turns on it: a
    #: program that marks anything runs only what it marked and loads the rest.
    #: It is dormant while the node has a parent, and speaks again if editing
    #: makes the node a head once more.
    bang: bool = False
    #: Where this node's atom sits inside its top-level form, as the chain of
    #: child indices. STATED by the importer rather than read off the drawn
    #: path, because the drawing elides a headed expression's head into the
    #: expression's own node: `(pick 5)` draws as one node `pick` with one
    #: child `5`, so the child at atom index 1 is drawn at position 0 and the
    #: two numberings differ by a shift that changes level by level. This is
    #: what a binding's recorded position is compared against.
    at: tuple[int, ...] = ()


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
        bang: bool = False,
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
        if not isinstance(bang, bool):
            raise TypeError(f"node bang must be bool, got {type(bang).__name__}")
        node = GraphNode(identity, name, kind, x, y, atom, bang)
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
        """Walk upward to every parentless node, deduplicating shared roots.

        Depth as DATA. A term is as deep as a program makes it, and a peano
        example builds 2,500 nested `S`, which is past Python's own limit
        [measured 2026-09-03, ai-tmp/probe_depth_limit.py].
        """
        heads: dict[str, GraphNode] = {}
        seen: set[str] = set()
        pending = [node_id]
        while pending:
            current = pending.pop()
            if current in seen:
                continue
            seen.add(current)
            parents = self._parents.get(current, ())
            if not parents:
                node = self.nodes.get(current)
                if node is not None:
                    heads[current] = node
                continue
            pending.extend(reversed(parents))
        return list(heads.values())

    def composed_text(self, node_id: str) -> str:
        """Render the exact MeTTa subterm rooted at one node.

        Post-order over an explicit stack, so the depth of the term is data.
        """
        if node_id not in self.nodes:
            raise KeyError(f"graph has no node {node_id!r}")
        rendered: dict[str, str] = {}
        # (node id, whether its children have already been pushed)
        stack: list[tuple[str, bool]] = [(node_id, False)]
        while stack:
            current, expanded = stack.pop()
            node = self.nodes.get(current)
            if node is None:
                raise KeyError(f"graph has no node {current!r}")
            children = self.sorted_children(current)
            if not expanded and children:
                stack.append((current, True))
                stack.extend((child.id, False) for child in reversed(children))
                continue
            parts = [rendered[child.id] for child in children]
            if node.kind == "list":
                rendered[current] = f"({' '.join(parts)})"
            elif node.kind == "dot":
                rendered[current] = (
                    "()"
                    if not parts
                    else parts[0] if len(parts) == 1 else f"({' '.join(parts)})"
                )
            else:
                rendered[current] = (
                    node.name if not parts else f"({node.name} {' '.join(parts)})"
                )
        return rendered[node_id]

    def path_keys(self, slots: Sequence[str] | None = None) -> dict[str, str]:
        """Map each node to its stable path within the ordered head trees.

        ``slots`` names each head instead of numbering it by position. A head
        numbered by position is the index-as-key mistake: drop one head and
        every head after it renames, so a reconciler pairs one call's nodes
        with the next call's and morphs one into the other. A caller that knows
        which program slot each head came from says so here.
        """
        keys: dict[str, str] = {}

        def walk(node_id: str, path: str) -> None:
            """Depth as DATA: a term is as deep as a program makes it."""
            pending = [(node_id, path)]
            while pending:
                current, at = pending.pop()
                keys[current] = at
                pending.extend(
                    (child.id, f"{at}.{index}")
                    for index, child in reversed(
                        tuple(enumerate(self.sorted_children(current)))
                    )
                )

        heads = self.heads()
        if slots is not None and len(slots) != len(heads):
            raise ValueError(
                f"path_keys got {len(slots)} slots for {len(heads)} heads"
            )
        for index, head in enumerate(heads):
            walk(head.id, f"h{index}" if slots is None else slots[index])
        return keys

    def clone(self) -> Graph:
        """Copy node identities, coordinates, and ordered edges."""
        copied = Graph()
        for node in self.nodes.values():
            made = copied.add(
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
            # Where the node's atom sits travels with it. A copy that lost it
            # would still draw, and every binding origin in that copy would
            # then fail to find the argument it came from.
            made.at = node.at
            made.bang = node.bang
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
    bangs: Iterable[bool] = (),
    scale_of: Callable[[GraphNode], float] | None = None,
) -> Graph:
    """Import atoms to graph nodes, edges, and the MeTTaLingo tidy layout.

    ``bangs`` marks which of ``atoms`` source wrote with a ``!`` query marker,
    positionally. A shorter sequence leaves the remaining heads unmarked, which
    is what a program with no markers at all means.
    """
    graph = Graph()
    marks = list(bangs)
    for index, atom in enumerate(atoms):
        if not isinstance(atom, Atom):
            raise TypeError(
                f"atoms[{index}] must be a metta Atom, got {type(atom).__name__}"
            )
        node_id = _build_node(graph, atom)
        if index < len(marks) and marks[index]:
            graph.nodes[node_id].bang = True
    from .layout import layout

    layout(graph, scale_of=scale_of)
    return graph


def heads(atom: Atom) -> bool:
    """Whether this atom can HEAD an expression, so the expression is a call.

    `(len (1 2 3))` is a call whose argument is a list of three values. It was
    drawn as `1` applied to `2` and `3`, because any non-expression head was
    taken as a function position, and a `collapse` of that list then read as
    two numbers folding into a third [reported 2026-09-02]. A number, a string
    and a boolean are values: nothing applies them, so an expression that
    starts with one is data and is drawn as a list.

    A SYMBOL that happens to spell a number still heads: `42` written as a
    symbol is a name, which is what `color.atom_role` says of it too.

    A HANDLE never heads. A space, a stream and a state cell are runtime
    objects a program passes around, not functions it applies, and a handle
    carries no `value` at all: reading one raised
    `'metta._space.Space' object has no attribute 'value'` on every program
    that puts a space in an expression [reported 2026-09-03,
    ch04/05-spaces_succeedspredicate.metta].

    Both lanes and the browser ask this one question, so they cannot answer it
    differently.
    """
    if isinstance(atom, Expression):
        return False
    if isinstance(atom, Handle):
        return False
    if isinstance(atom, Grounded):
        value = atom.value
        return not (
            type(value) is bool
            or type(value) is str
            or isinstance(value, Number)
        )
    return True


def _build_node(graph: Graph, atom: Atom, at: tuple[int, ...] = ()) -> str:
    """Add one atom and everything under it, depth as DATA rather than stack.

    A term is as deep as a program makes it, and 2,500 nested `S` is what a
    peano example builds: recursing per level raised `RecursionError` at about
    1,500 and the whole drawing was lost, where every other walk here already
    carries its own stack [measured 2026-09-03,
    ai-tmp/probe_depth_limit.py]. The work is done in two passes over one
    explicit stack: every node is added on the way down, and each is connected
    to its parent on the way back up, because `Graph.connect` needs both ends.
    """
    root: str | None = None
    # (atom, position, parent node id, the index this child sits at)
    pending: list[tuple[Atom, tuple[int, ...], str | None, int]] = [(atom, at, None, 0)]
    while pending:
        current, position, parent, index = pending.pop()
        if isinstance(current, Expression):
            items = current.children
            head = items[0] if items else None
            if len(items) >= 2 and head is not None and heads(head):
                # The head becomes the expression's own node, so it is at the
                # expression's position and the arguments keep their own.
                node = graph.add(str(head), atom=head)
                node.at = position
                children = tuple(enumerate(items[1:], start=1))
            else:
                node = graph.add("", kind="list")
                node.at = position
                children = tuple(enumerate(items))
            pending.extend(
                (child, (*position, child_index), node.id, child_index)
                for child_index, child in reversed(children)
            )
        else:
            node = graph.add(str(current), atom=current)
            node.at = position
        if parent is None:
            root = node.id
        elif not graph.connect(parent, node.id):
            raise RuntimeError(f"failed to import child {index} of {atom}")
    if root is None:
        raise RuntimeError(f"building {atom} added no node")
    return root
