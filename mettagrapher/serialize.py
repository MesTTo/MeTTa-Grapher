"""Purpose: parse whole MeTTa programs with comments and top-level query
markers, compose editable node graphs back into PeTTa atoms, and serialize
graphs as deterministic source or position-preserving typed JSON data.
Assumes: PeTTa's public forms() is the grammar authority; the local scanner
only locates top-level query markers and must agree with those parsed forms.
Guarantees: unchanged imported atoms retain their species and opaque identity
in memory; JSON marks custom values as display fallbacks and source export
refuses values without an exact reader spelling; a top-level ``!`` marker
survives source -> graph -> source and source -> JSON -> source, riding the
head node it belongs to. This module owns the head rule every other module
reads: query_indexes says which forms a program runs, traced_claim says what
an assertion head is about, and prepare_source_query loads everything before
one chosen head, answering the earlier lines that raised rather than stopping
at them.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from metta import Atom, Expression, Grounded, Handle, Space, Symbol, Variable, forms
from metta.errors import MettaError

from .model import Graph, GraphNode, atom_to_graph


@dataclass(frozen=True)
class TopForm:
    """One parsed top-level atom and whether source prefixed it with ``!``."""

    atom: Atom
    bang: bool = False
    #: The form's own source, which is how a DEFINITION is loaded. `Space.add`
    #: compiles an equation's `&self` against the process home rather than
    #: against the space it is added to, so a definition has to be RUN where it
    #: is meant to fire. See `store_forms`. Empty for a form built by hand
    #: rather than read from a program.
    source: str = ""


def store_forms(space: Space, forms: Sequence[TopForm]) -> None:
    """Put a program's own forms into the space they will run in.

    A DEFINITION is loaded by RUNNING its source. `Space.add` compiles an
    equation's `&self` against the process home rather than against the space
    it is added to, so `(= (children-of $p) (match &self (parent $p $c) $c))`
    added to a scratch answered nothing there while the same source run in the
    same scratch answered: `ch02/03-a-rule.metta` was drawn with all three of
    its match-based tests answering `()`, and PeTTa running the same file
    passes them [measured 2026-09-03, ai-tmp/probe_load_door.py]. Two other
    doors also compile it correctly, the engine's own `(add-atoms &self ...)`
    and `Space.run`; running the source is the one that leaves `&self` in the
    STORED atom, and the drawing shows what the program wrote.

    A `!`-marked form here is a call being stored as DATA rather than run, so
    it is added: running it would perform the very call this is not
    performing. Forms are batched by kind in source ORDER, so the space holds
    them in the order the program wrote them, which is the order they are
    drawn in.
    """
    batch: list[TopForm] = []

    def flush() -> None:
        if not batch:
            return
        if batch[0].bang:
            space.add(*(form.atom for form in batch))
        else:
            space.run("\n".join(form.source for form in batch))
        batch.clear()

    for form in forms:
        if batch and batch[0].bang != form.bang:
            flush()
        batch.append(form)
    flush()


def is_definition(atom: Atom) -> bool:
    """Return whether one top-level atom declares an equation or type."""
    return (
        isinstance(atom, Expression)
        and bool(atom.children)
        and isinstance(atom.children[0], Symbol)
        and str(atom.children[0]) in ("=", ":")
    )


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
            return False
        following = self.source[next_position]
        return following == "(" or following.isspace()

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
    """Parse with PeTTa and preserve top-level ``!`` as document metadata."""
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    try:
        parsed = forms(source)
    except Exception as error:
        raise ValueError(f"could not parse MeTTa program: {error}") from error
    reader = _ProgramReader(source)
    located: list[tuple[str, bool]] = []
    while True:
        reader.skip_trivia()
        if reader.done():
            break
        bang = reader.bang_prefix()
        if bang:
            reader.position += 1
            reader.skip_trivia()
            # PeTTa treats a trailing query marker, including one followed
            # only by comments, as an incomplete form rather than an atom.
            if reader.done():
                break
        atom_source = reader.read_atom_source()
        located.append((atom_source, bang))

    if len(located) != len(parsed):
        raise ValueError(
            "pettagrapher's query-marker locator found "
            f"{len(located)} forms but PeTTa parsed {len(parsed)}; "
            "the document locator and PeTTa reader disagree"
        )

    result: list[TopForm] = []
    for index, ((atom_source, bang), atom) in enumerate(zip(located, parsed, strict=True)):
        try:
            isolated = forms(atom_source)
        except Exception as error:
            raise ValueError(
                f"could not validate top-level MeTTa form {index} {atom_source!r}: {error}"
            ) from error
        contextual_bang_symbol = atom_source == "!" and not bang and str(atom) == "!"
        if not contextual_bang_symbol and (
            len(isolated) != 1 or not _same_atom(isolated[0], atom)
        ):
            raise ValueError(
                f"top-level MeTTa form {index} {atom_source!r} does not match "
                "the atom PeTTa parsed for the complete document"
            )
        result.append(TopForm(atom, bang, atom_source))
    return result


def parse_program(source: str) -> list[Atom]:
    """Parse a whole program into atoms without evaluating it."""
    return [form.atom for form in parse_program_tops(source)]


#: The space grapher directives are written into, either as `(style ...)`
#: wrapping them or as an explicit `(add-atom &mettagrapher ...)`.
DIRECTIVE_SPACE = "&mettagrapher"


def is_configuration(atom: Atom, space: str = DIRECTIVE_SPACE) -> bool:
    """Whether one form writes to the grapher's configuration space.

    A configuration write is a DIRECTIVE, not a call: it says how to draw, not
    what to compute. Animating one is meaningless, and running it as a traced
    call runs it several times, because deciding what to draw evaluates the
    call to answer it, to trace it and to derive it. A program that configured
    its own output width therefore wrote that width three times and could not
    read it back.
    """
    if not isinstance(atom, Expression) or len(atom.children) != 3:
        return False
    head, target, _value = atom.children
    return (
        isinstance(head, Symbol)
        and str(head) == "add-atom"
        and isinstance(target, Symbol)
        and str(target) == space
    )


def split_directives(forms: Sequence[TopForm]) -> tuple[list[TopForm], list[str]]:
    """Separate a program's own forms from the grapher directives in it.

    Directives are presentation, not program: the editor keeps them out of the
    graph, so anything that has to line up with what the editor draws has to
    split them off the same way. The server and the editor disagreeing here
    would leave the animation one head out of step with the canvas.
    """
    content: list[TopForm] = []
    directives: list[str] = []
    for form in forms:
        atom = form.atom
        children = atom.children if isinstance(atom, Expression) else ()
        head = children[0] if children else None
        if isinstance(head, Symbol) and str(head) == "style":
            directives.extend(str(child) for child in children[1:])
        elif (
            isinstance(head, Symbol)
            and str(head) == "add-atom"
            and len(children) == 3
            and isinstance(children[1], Symbol)
            and str(children[1]) == DIRECTIVE_SPACE
        ):
            directives.append(str(children[2]))
        else:
            content.append(form)
    return content, directives


#: Assertion forms whose FIRST argument is the computation, not the assertion.
#: PeTTa's own examples are simultaneously its test suite, so 225 of the 236
#: programs end `!(test <form> <expected>)`; the corpus README says outright
#: that "the form on the left is the program and the value on the right is the
#: claim". Animating the wrapper draws the comparison and hides the program.
ASSERTION_WRAPPERS = ("test", "assertEqual", "assertEqualToResult")


def query_indexes(
    forms: Sequence[TopForm],
    configuration: str = DIRECTIVE_SPACE,
) -> tuple[list[int], bool]:
    """Which forms source-order evaluation runs, and whether ``!`` marked them.

    A program that marks anything with ``!`` is taken at its word: only the
    marked forms run, and everything else is a definition to load. A program
    that marks nothing runs every non-definition atom.

    A configuration write is not among them. It says how to draw rather than
    what to compute, so it is loaded and run as setup and never counted as a
    call. This is the ONE place that decides, because a head is addressed by
    its number: the browser that lists a program's heads and the server that
    resolves the number a browser sends must be reading the same list.
    """
    explicit = any(form.bang for form in forms)
    indexes = [
        index
        for index, form in enumerate(forms)
        if (form.bang or (not explicit and not is_definition(form.atom)))
        and not is_configuration(form.atom, configuration)
    ]
    return indexes, explicit


def traced_claim(atom: Atom) -> Atom:
    """The computation an assertion is about, or the atom itself.

    Unwrapping repeats because the wrappers nest: a program writes
    `!(test (assertEqual (+ 1 2) (- 6 3)) True)` and the computation being
    shown is two layers in.
    """
    while (
        isinstance(atom, Expression)
        and len(atom.children) >= 2
        and isinstance(atom.children[0], Symbol)
        and str(atom.children[0]) in ASSERTION_WRAPPERS
    ):
        atom = atom.children[1]
    return atom


def program_forms(source: str) -> list[TopForm]:
    """A program's own forms, with the grapher directives split off."""
    forms = parse_program_tops(source)
    if not forms:
        raise ValueError("source must contain at least one top-level MeTTa atom")
    content, _directives = split_directives(forms)
    return content


def head_index(
    forms: Sequence[TopForm],
    head: int | None,
    configuration: str = DIRECTIVE_SPACE,
) -> tuple[int, bool]:
    """Which form one head NUMBER names, and whether ``!`` marked the program.

    A head number counts the queries, not the forms, because that is how a
    reader counts them and how a browser lists them. ``None`` means the last,
    which is what a program's own final ``!`` line asks about.
    """
    candidates, explicit = query_indexes(forms, configuration)
    if not candidates:
        raise ValueError("source has no query; add a non-definition atom")
    if head is None:
        return candidates[-1], explicit
    if isinstance(head, bool) or not isinstance(head, int):
        raise TypeError(f"head must be an int index, got {type(head).__name__}")
    if not 0 <= head < len(candidates):
        raise ValueError(
            f"source has {len(candidates)} queries, so head {head} is out of range"
        )
    return candidates[head], explicit


def prepare_source_query(
    scratch: Space,
    source: str,
    head: int | None = None,
) -> tuple[Atom, list[str]]:
    """Load everything before one query, then answer the claim it makes.

    ``head`` selects which query by its index among the ones ``query_indexes``
    found, defaulting to the last, which is what a program's own final ``!``
    line asks about. The atom answered is the traced claim, so a program that
    ends in an assertion animates the computation the assertion is about.

    Each earlier ``!`` line is run on its own and the ones that raise are
    answered beside the query rather than ending the load. A program whose
    third check deliberately fails is still a program whose eighth head is
    worth watching, and a whole chapter of PeTTa's corpus is about refusals.
    Loading is still all-or-nothing about ORDER: everything before the chosen
    head runs, in source order, so the head sees the space the program built.
    """
    if not isinstance(scratch, Space):
        raise TypeError(f"scratch must be a metta Space, got {type(scratch).__name__}")
    forms = program_forms(source)
    query_index, explicit = head_index(forms, head)
    skipped: list[str] = []
    if explicit:
        for form in forms[:query_index]:
            if not form.bang:
                store_forms(scratch, (form,))
                continue
            try:
                scratch.eval(form.atom)
            except MettaError as error:
                skipped.append(f"{form.atom}: {type(error).__name__}: {error}")
    else:
        store_forms(scratch, forms)
    return traced_claim(forms[query_index].atom), skipped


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
    """The atom one node and everything under it spells, depth as DATA.

    Post-order over an explicit stack, for the reason every other walk here is:
    a term is as deep as a program makes it, and `ch12` builds 2,500 nested
    `S`. Recursing per level raised `RecursionError` at about 1,000, which took
    out `graph_to_atoms` and so the editor writing a deep program back to
    source, and `graph._matches` and so every directive drawn over one
    [measured 2026-09-05].
    """
    #: The node, and whether its children have already been pushed.
    stack: list[tuple[GraphNode, bool]] = [(node, False)]
    composed: dict[str, Atom | None] = {}
    while stack:
        current, expanded = stack.pop()
        kids = graph.sorted_children(current.id)
        if not expanded and kids:
            stack.append((current, True))
            stack.extend((child, False) for child in reversed(kids))
            continue
        children = [
            atom for child in kids if (atom := composed[child.id]) is not None
        ]
        if current.kind == "list":
            composed[current.id] = Expression(children)
            continue
        if current.kind == "dot":
            composed[current.id] = (
                None
                if not children
                else children[0] if len(children) == 1 else Expression(children)
            )
            continue
        leaf = (
            current.atom
            if current.atom is not None and str(current.atom) == current.name
            else parse_leaf(current.name)
        )
        if leaf is None:
            leaf = Symbol(current.name)
        composed[current.id] = Expression([leaf, *children]) if children else leaf
    return composed[node.id]


def compose_atom(graph: Graph, node_id: str) -> Atom | None:
    """Compose the atom rooted at one node, or ``None`` for an empty dot."""
    node = graph.nodes.get(node_id)
    return None if node is None else _compose(graph, node)


def _head_atoms(graph: Graph) -> list[tuple[GraphNode, Atom]]:
    """Each parentless node that composes, with the atom it composes to."""
    if not isinstance(graph, Graph):
        raise TypeError(f"graph must be Graph, got {type(graph).__name__}")
    return [
        (head, atom)
        for head in graph.heads()
        if (atom := _compose(graph, head)) is not None
    ]


def graph_to_atoms(graph: Graph) -> list[Atom]:
    """Compose one atom per parentless node in graph insertion order."""
    return [atom for _head, atom in _head_atoms(graph)]


def to_json(graph: Graph) -> dict[str, list[Any]]:
    """Snapshot graph state, including portable retained atom species."""
    if not isinstance(graph, Graph):
        raise TypeError(f"graph must be Graph, got {type(graph).__name__}")
    nodes: list[dict[str, Any]] = []
    for node in graph.nodes.values():
        record: dict[str, Any] = {
            "id": node.id,
            "name": node.name,
            "kind": node.kind,
            "x": node.x,
            "y": node.y,
        }
        if node.atom is not None and str(node.atom) == node.name:
            record["atom"] = _portable_atom(node.atom, f"graph node {node.id!r}")
        if node.bang:
            record["bang"] = True
        nodes.append(record)
    edges = [
        [node.id, child_id]
        for node in graph.nodes.values()
        for child_id in graph.children_of(node.id)
    ]
    return {"nodes": nodes, "edges": edges}


def _bang_from_json(value: Any, where: str) -> bool:
    if not isinstance(value, bool):
        raise TypeError(f"{where} bang must be true or false")
    return value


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
            atom=_portable_atom_from_json(raw_node["atom"], where)
            if "atom" in raw_node
            else None,
            bang=_bang_from_json(raw_node.get("bang", False), where),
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
    """Serialize graph heads that have an exact PeTTa reader spelling."""
    return "\n".join(
        f"!{_source_atom(atom)}" if head.bang else _source_atom(atom)
        for head, atom in _head_atoms(graph)
    )


def from_source(source: str) -> Graph:
    """Parse a whole MeTTa program and lay it out as an editable graph."""
    forms = parse_program_tops(source)
    return atom_to_graph(
        [form.atom for form in forms], bangs=[form.bang for form in forms]
    )


def _same_atom(left: Atom, right: Atom) -> bool:
    """Species-preserving equality modulo PeTTa's fresh anonymous variables."""
    pending = [(left, right)]
    left_variables: dict[str, str] = {}
    right_variables: dict[str, str] = {}
    while pending:
        first, second = pending.pop()
        if type(first) is not type(second):
            return False
        if isinstance(first, Expression):
            if len(first.children) != len(second.children):
                return False
            pending.extend(zip(first.children, second.children, strict=True))
        elif isinstance(first, Variable):
            first_machine = first.name.startswith("_")
            second_machine = second.name.startswith("_")
            if first_machine != second_machine:
                return False
            if not first_machine and first.name != second.name:
                return False
            if first_machine:
                mapped_right = left_variables.setdefault(first.name, second.name)
                mapped_left = right_variables.setdefault(second.name, first.name)
                if mapped_right != second.name or mapped_left != first.name:
                    return False
        elif first != second:
            return False
    return True


def _source_atom(atom: Atom) -> str:
    source = str(atom)
    try:
        parsed = forms(source)
    except Exception as error:
        raise ValueError(
            f"atom {atom!r} has no lossless PeTTa source spelling: {error}"
        ) from error
    if len(parsed) != 1 or not _same_atom(parsed[0], atom):
        raise ValueError(
            f"atom {atom!r} has no lossless PeTTa source spelling; "
            f"PeTTa reads {source!r} as {parsed!r}"
        )
    return source


def _portable_atom(atom: Atom, where: str) -> list[Any]:
    if isinstance(atom, Handle):
        return ["fallback", type(atom).__name__, str(atom)]
    if isinstance(atom, Symbol):
        return ["symbol", atom.name]
    if isinstance(atom, Variable):
        return ["variable", atom.name]
    if isinstance(atom, Grounded):
        value = atom.value
        if type(value) is bool:
            return ["boolean", value]
        if type(value) is str:
            return ["string", value]
        if type(value) is int:
            return ["integer", str(value)]
        if type(value) is float:
            return ["float", value.hex()]
        qualified = f"{type(value).__module__}.{type(value).__qualname__}"
        return ["fallback", qualified, str(atom)]
    raise ValueError(
        f"{where} retains unsupported atom species {type(atom).__name__}"
    )


def _portable_atom_from_json(value: Any, where: str) -> Atom:
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence) or not value:
        raise TypeError(f"{where} atom must be a non-empty tagged sequence")
    tag, *payload = value
    if tag in ("symbol", "variable", "string"):
        if len(payload) != 1 or not isinstance(payload[0], str):
            raise TypeError(f"{where} {tag} atom must carry one string")
        constructors = {"symbol": Symbol, "variable": Variable, "string": Grounded}
        return constructors[tag](payload[0])
    if tag == "fallback":
        if len(payload) != 2 or not all(isinstance(item, str) for item in payload):
            raise TypeError(
                f"{where} fallback atom must carry a type name and display string"
            )
        return Symbol(payload[1])
    if tag == "boolean":
        if len(payload) != 1 or type(payload[0]) is not bool:
            raise TypeError(f"{where} boolean atom must carry one bool")
        return Grounded(payload[0])
    if tag in ("integer", "float"):
        if len(payload) != 1 or not isinstance(payload[0], str):
            raise TypeError(f"{where} {tag} atom must carry one string")
        try:
            number = int(payload[0]) if tag == "integer" else float.fromhex(payload[0])
        except ValueError as error:
            raise ValueError(f"{where} has invalid {tag} atom {payload[0]!r}") from error
        return Grounded(number)
    raise ValueError(f"{where} uses unknown portable atom tag {tag!r}")
