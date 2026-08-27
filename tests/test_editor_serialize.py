"""Purpose: prove editable graphs round-trip through JSON, canonical MeTTa
source, whole-program parsing, and PeTTa's own parser over generated atoms.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from hypothesis import given, settings
from metta import parse, testing
from metta.atoms import Grounded

from pettagrapher.model import Graph, atom_to_graph
from pettagrapher.serialize import (
    from_json,
    from_source,
    graph_to_atoms,
    parse_leaf,
    parse_program,
    parse_program_tops,
    to_json,
    to_source,
)


def test_hand_built_graph_composes_by_screen_order():
    graph = Graph()
    plus = graph.add("+", x=0)
    ten = graph.add("10", x=10)
    times = graph.add("*", x=100)
    left = graph.add("25", x=90)
    right = graph.add("2", x=110)
    graph.connect(plus.id, times.id)
    graph.connect(plus.id, ten.id)
    graph.connect(times.id, right.id)
    graph.connect(times.id, left.id)
    assert [str(atom) for atom in graph_to_atoms(graph)] == ["(+ 10 (* 25 2))"]


def test_lone_expression_head_and_compound_head_remain_distinct():
    for source in ("f", "(f)", "((f $x) y)", "()"):
        graph = atom_to_graph([parse(source)])
        assert str(graph_to_atoms(graph)[0]) == source


def test_json_round_trip_preserves_ids_positions_and_edge_order():
    graph = Graph()
    first = graph.add("f", node_id="a", x=0, y=0)
    second = graph.add("x", node_id="b", x=90, y=80)
    graph.connect(first.id, second.id)
    data = to_json(graph)
    assert data == {
        "nodes": [
            {"id": "a", "name": "f", "kind": "symbol", "x": 0, "y": 0},
            {"id": "b", "name": "x", "kind": "symbol", "x": 90, "y": 80},
        ],
        "edges": [["a", "b"]],
    }
    restored = from_json(data)
    assert to_json(restored) == data


def test_program_reader_handles_comments_strings_queries_and_several_forms():
    source = '; heading\n(parent Tom Bob)\n! ; query\n(parent Tom "Liz; Jr")'
    forms = parse_program_tops(source)
    assert [str(form.atom) for form in forms] == [
        "(parent Tom Bob)",
        '(parent Tom "Liz; Jr")',
    ]
    assert [form.bang for form in forms] == [False, True]
    assert [str(atom) for atom in parse_program(source)] == [
        "(parent Tom Bob)",
        '(parent Tom "Liz; Jr")',
    ]
    assert parse_leaf("$x") == parse("$x")
    assert parse_leaf("(x)") is None


def test_source_round_trip_uses_petta_parse_for_every_saved_head():
    graph = from_source("(+ 10 (* 25 2))\n(parent Tom Bob)")
    source = to_source(graph)
    assert source == "(+ 10 (* 25 2))\n(parent Tom Bob)"
    assert [parse(line) for line in source.splitlines()] == graph_to_atoms(graph)


@settings(max_examples=200, deadline=None)
@given(testing.atoms(max_leaves=10))
def test_property_atom_graph_serialize_metta_parse_identity(atom):
    graph = atom_to_graph([atom])
    source = to_source(graph)
    reparsed = parse(source)
    assert reparsed == atom
    assert graph_to_atoms(from_json(to_json(graph))) == [atom]
    assert graph_to_atoms(from_source(source)) == [atom]


def test_the_false_atom_survives_the_round_trip():
    """Grounded(False) is the one atom Python reads as falsy, so composing a
    leaf with `parse_leaf(name) or Symbol(name)` turned the node named False
    into the SYMBOL False. Pinned because the property above only catches it
    when hypothesis happens to draw a bare boolean."""
    for atom in (Grounded(False), Grounded(True), Grounded(0), Grounded("")):
        graph = atom_to_graph([atom])
        assert graph_to_atoms(from_json(to_json(graph))) == [atom], atom
        assert graph_to_atoms(from_source(to_source(graph))) == [atom], atom
    nested = parse("(and False True)")
    assert graph_to_atoms(atom_to_graph([nested])) == [nested]
