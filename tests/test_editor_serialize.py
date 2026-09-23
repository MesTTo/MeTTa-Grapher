"""Purpose: prove editable graphs round-trip through JSON, canonical MeTTa
source, whole-program parsing, retained Atom identity, and explicit custom
value display fallbacks.
Guarantees: tests distinguish in-memory semantic identity from portable JSON
and source boundaries, including Symbol spellings that resemble grounded data.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from fractions import Fraction

import pytest
from hypothesis import given, settings
from metta import Grounded, S, Symbol, parse, testing

from mettagrapher.model import Graph, atom_to_graph
from mettagrapher.serialize import (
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


def test_program_reader_uses_petta_bang_and_comment_semantics():
    adjacent = parse_program_tops("!; comment\n(foo)")
    assert [str(form.atom) for form in adjacent] == ["!", "(foo)"]
    assert [form.bang for form in adjacent] == [False, False]

    separated = parse_program_tops("! ; comment\n(foo)")
    assert [str(form.atom) for form in separated] == ["(foo)"]
    assert [form.bang for form in separated] == [True]
    assert parse_program_tops("! ; incomplete query") == []


def test_program_reader_accepts_contextually_fresh_anonymous_variables():
    source = (
        "(= (bc $_ (: ax₁ (→ $𝜑 (→ $𝜓 $𝜑)))) "
        "(: ax₁ (→ $𝜑 (→ $𝜓 $𝜑))))\n"
        "!(bc (S Z) (: $x (→ 𝜑 𝜑)))"
    )
    parsed = parse_program_tops(source)
    assert len(parsed) == 2
    assert parsed[0].bang is False
    assert parsed[1].bang is True


def test_source_round_trip_uses_petta_parse_for_every_saved_head():
    graph = from_source("(+ 10 (* 25 2))\n(parent Tom Bob)")
    source = to_source(graph)
    assert source == "(+ 10 (* 25 2))\n(parent Tom Bob)"
    assert [parse(line) for line in source.splitlines()] == graph_to_atoms(graph)


def test_the_query_marker_survives_the_round_trip():
    """`!` is the whole of MeTTa's directive, so losing it changes the program.

    A program that marks anything runs only what it marked and loads the rest.
    Dropping the markers turned every query into a stored atom and stopped the
    earlier `!` lines from running at all, which is most of a real program's
    setup. The marker rides the HEAD node, because a program's heads are its
    parentless nodes.
    """
    program = "!(+ 40 2)\n(the-answer 42)\n!(+ 2 (* 2 20))"
    graph = from_source(program)

    assert to_source(graph) == program
    assert [node.bang for node in graph.heads()] == [True, False, True]
    # JSON is the editor's wire format, and carries the marker only where it
    # is set, so an unmarked graph's JSON is what it was before markers.
    assert to_source(from_json(to_json(graph))) == program
    assert "bang" not in to_json(from_source("(a b)"))["nodes"][0]


def test_a_marker_is_dormant_while_its_node_has_a_parent():
    """The marker is a property of a head. Give the node a parent and it goes
    quiet; make it a head again and it speaks, which is what the graph draws.
    """
    graph = from_source("!(+ 1 2)\n(g h)")
    marked, host = graph.heads()
    assert marked.bang is True

    assert graph.connect(host.id, marked.id)
    assert "!" not in to_source(graph)
    assert marked.bang is True

    assert graph.disconnect(host.id, marked.id)
    assert "!(+ 1 2)" in to_source(graph).splitlines()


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


def test_in_memory_graphs_retain_lookalike_symbols_and_custom_grounded_identity():
    payload = object()
    custom = Grounded(payload)
    atom = S.f(Symbol("42"), custom)
    rebuilt = graph_to_atoms(atom_to_graph([atom]))[0]
    assert rebuilt == atom
    assert rebuilt.children[2].value is payload


def test_portable_json_tags_atom_species_and_marks_custom_fallbacks(metta):
    portable = [
        Symbol("42"),
        Grounded(False),
        Grounded(10**100),
        Grounded(-0.0),
        Grounded("text"),
    ]
    for atom in portable:
        graph = atom_to_graph([atom])
        assert graph_to_atoms(from_json(to_json(graph))) == [atom]

    payload = object()
    custom_graph = atom_to_graph([Grounded(payload)])
    custom_data = to_json(custom_graph)
    assert custom_data["nodes"][0]["atom"][:2] == ["fallback", "builtins.object"]
    assert graph_to_atoms(from_json(custom_data)) == [Symbol(str(Grounded(payload)))]

    rational_data = to_json(atom_to_graph([Grounded(Fraction(2, 3))]))
    assert rational_data["nodes"][0]["atom"][:2] == [
        "fallback",
        "fractions.Fraction",
    ]

    handle_graph = atom_to_graph([metta])
    assert graph_to_atoms(handle_graph) == [metta]
    handle_data = to_json(handle_graph)
    assert handle_data["nodes"][0]["atom"] == [
        "fallback",
        type(metta).__name__,
        str(metta),
    ]
    assert graph_to_atoms(from_json(handle_data)) == [Symbol(str(metta))]


def test_source_export_refuses_atoms_without_an_exact_reader_spelling():
    for atom in (Symbol("42"), Grounded(object())):
        with pytest.raises(ValueError, match="no lossless PeTTa source spelling"):
            to_source(atom_to_graph([atom]))
