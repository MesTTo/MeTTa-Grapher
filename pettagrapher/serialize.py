"""Purpose: parse whole MeTTa programs with comments and top-level query
markers, compose editable node graphs back into PeTTa atoms, and serialize
graphs as deterministic source or position-preserving JSON data.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from metta.atoms import Atom, Expression, Symbol, parse

from .model import Graph, GraphNode, atom_to_graph


@dataclass(frozen=True)
class TopForm:
    """One parsed top-level atom and whether source prefixed it with ``!``."""

    atom: Atom
    bang: bool = False


class _ProgramReader:
    """A source scanner matching MeTTaLingo's program-level trivia rules."""

    def __init__(self, source: str) -> None:
        self.source = source
        self.position = 0

    def done(self) -> bool:
        return self.position >= len(self.source)

    def skip_trivia(self) -> None:
        while not self.done():
            character = self.source[self.position]
            if character.isspace():
                self.position += 1
                continue
            if character == ";":
                newline = self.source.find("\n", self.position)
                self.position = len(self.source) if newline < 0 else newline + 1
                continue
            return

    def bang_prefix(self) -> bool:
        if self.done() or self.source[self.position] != "!":
            return False
        next_position = self.position + 1
        if next_position >= len(self.source):
            return True
        following = self.source[next_position]
        return following == "(" or following == ";" or following.isspace()

    def read_atom_source(self, depth: int = 0) -> str:
        self.skip_trivia()
        if self.done():
            raise ValueError("expected a MeTTa atom after the query marker")
        character = self.source[self.position]
        if character == ")":
            raise ValueError("unexpected right bracket in MeTTa source")
        if character == "(":
            if depth >= 4096:
                raise ValueError("MeTTa expression nesting is deeper than 4096")
            self.position += 1
            items: list[str] = []
            while True:
                self.skip_trivia()
                if self.done():
                    raise ValueError("unbalanced '(' in MeTTa source")
                if self.source[self.position] == ")":
                    self.position += 1
                    return f"({' '.join(items)})"
                items.append(self.read_atom_source(depth + 1))
        if character == '"':
            return self.read_string_source()
        return self.read_word_source()

    def read_string_source(self) -> str:
        start = self.position
        self.position += 1
        escaped = False
        while not self.done():
            character = self.source[self.position]
            self.position += 1
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == '"':
                return self.source[start : self.position]
        raise ValueError("unterminated string literal in MeTTa source")

    def read_word_source(self) -> str:
        start = self.position
        word = ""
        while not self.done():
            character = self.source[self.position]
            delimiter = (
                character in "()"
                or character.isspace()
                or (character == ";" and not word.startswith("$"))
                or (character == '"' and not word)
            )
            if delimiter:
                break
            word += character
            self.position += 1
        if not word:
            raise ValueError(
                f"could not read a MeTTa token at source offset {start}"
            )
        return word


def parse_program_tops(source: str) -> list[TopForm]:
    """Parse every top-level form, preserving exact ``!`` query markers."""
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    reader = _ProgramReader(source)
    forms: list[TopForm] = []
    while True:
        reader.skip_trivia()
        if reader.done():
            return forms
        bang = reader.bang_prefix()
        if bang:
            reader.position += 1
            reader.skip_trivia()
        atom_source = reader.read_atom_source()
        try:
            atom = parse(atom_source)
        except Exception as error:
            raise ValueError(
                f"could not parse top-level MeTTa form {atom_source!r}: {error}"
            ) from error
        forms.append(TopForm(atom, bang))


def parse_program(source: str) -> list[Atom]:
    """Parse a whole program into atoms without evaluating it."""
    return [form.atom for form in parse_program_tops(source)]


def parse_leaf(source: str) -> Atom | None:
    """Parse exactly one non-expression atom, or answer ``None``."""
    if not isinstance(source, str):
        raise TypeError(f"leaf source must be str, got {type(source).__name__}")
    try:
        forms = parse_program_tops(source)
    except ValueError:
        return None
    if len(forms) != 1 or forms[0].bang or isinstance(forms[0].atom, Expression):
        return None
    return forms[0].atom


def _compose(graph: Graph, node: GraphNode) -> Atom | None:
    children = [
        atom
        for child in graph.sorted_children(node.id)
        if (atom := _compose(graph, child)) is not None
    ]
    if node.kind == "list":
        return Expression(children)
    if node.kind == "dot":
        if not children:
            return None
        return children[0] if len(children) == 1 else Expression(children)
    # `or` would be wrong here: Grounded(False) is the one atom Python reads
    # as falsy, so `parse_leaf(name) or Symbol(name)` turned the node named
    # "False" into the SYMBOL False and lost the boolean on every round trip.
    leaf = parse_leaf(node.name)
    if leaf is None:
        leaf = Symbol(node.name)
    return Expression([leaf, *children]) if children else leaf


def compose_atom(graph: Graph, node_id: str) -> Atom | None:
    """Compose the atom rooted at one node, or ``None`` for an empty dot."""
    node = graph.nodes.get(node_id)
    return None if node is None else _compose(graph, node)


def graph_to_atoms(graph: Graph) -> list[Atom]:
    """Compose one atom per parentless node in graph insertion order."""
    if not isinstance(graph, Graph):
        raise TypeError(f"graph must be Graph, got {type(graph).__name__}")
    return [
        atom
        for head in graph.heads()
        if (atom := _compose(graph, head)) is not None
    ]


def to_json(graph: Graph) -> dict[str, list[Any]]:
    """Snapshot nodes, positions, and ordered edges as JSON-ready data."""
    if not isinstance(graph, Graph):
        raise TypeError(f"graph must be Graph, got {type(graph).__name__}")
    nodes = [
        {
            "id": node.id,
            "name": node.name,
            "kind": node.kind,
            "x": node.x,
            "y": node.y,
        }
        for node in graph.nodes.values()
    ]
    edges = [
        [node.id, child_id]
        for node in graph.nodes.values()
        for child_id in graph.children_of(node.id)
    ]
    return {"nodes": nodes, "edges": edges}


def _required(record: Mapping[str, Any], key: str, where: str) -> Any:
    if key not in record:
        raise ValueError(f"{where} is missing required field {key!r}")
    return record[key]


def from_json(value: Mapping[str, Any]) -> Graph:
    """Rebuild a graph from strict position-preserving JSON data."""
    if not isinstance(value, Mapping):
        raise TypeError(f"graph JSON must be a mapping, got {type(value).__name__}")
    nodes = _required(value, "nodes", "graph JSON")
    edges = _required(value, "edges", "graph JSON")
    if isinstance(nodes, (str, bytes)) or not isinstance(nodes, Sequence):
        raise TypeError("graph JSON nodes must be a sequence")
    if isinstance(edges, (str, bytes)) or not isinstance(edges, Sequence):
        raise TypeError("graph JSON edges must be a sequence")
    graph = Graph()
    for index, raw_node in enumerate(nodes):
        where = f"graph JSON nodes[{index}]"
        if not isinstance(raw_node, Mapping):
            raise TypeError(f"{where} must be a mapping")
        graph.add(
            _required(raw_node, "name", where),
            kind=_required(raw_node, "kind", where),
            x=_required(raw_node, "x", where),
            y=_required(raw_node, "y", where),
            node_id=_required(raw_node, "id", where),
        )
    for index, raw_edge in enumerate(edges):
        where = f"graph JSON edges[{index}]"
        if (
            isinstance(raw_edge, (str, bytes))
            or not isinstance(raw_edge, Sequence)
            or len(raw_edge) != 2
        ):
            raise TypeError(f"{where} must be a two-item sequence")
        parent_id, child_id = raw_edge
        if not isinstance(parent_id, str) or not isinstance(child_id, str):
            raise TypeError(f"{where} node ids must be strings")
        if not graph.connect(parent_id, child_id):
            raise ValueError(
                f"{where} is an unknown, duplicate, self, or cyclic edge"
            )
    return graph


def to_source(graph: Graph) -> str:
    """Serialize one graph head per canonical MeTTa source line."""
    return "\n".join(str(atom) for atom in graph_to_atoms(graph))


def from_source(source: str) -> Graph:
    """Parse a whole MeTTa program and lay it out as an editable graph."""
    return atom_to_graph(parse_program(source))
