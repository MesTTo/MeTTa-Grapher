"""Purpose: port MeTTaLingo's editor graph model expectations for node
identity, ordered edges, mutation, cycle rejection, screen ordering, roots,
and position-preserving clones.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import random

import pytest

from pettagrapher.model import Graph


def _has_cycle(graph):
    white, gray, black = 0, 1, 2
    colors = {}

    def visit(node_id):
        colors[node_id] = gray
        for child_id in graph.children_of(node_id):
            color = colors.get(child_id, white)
            if color == gray or (color == white and visit(child_id)):
                return True
        colors[node_id] = black
        return False

    return any(
        colors.get(node_id, white) == white and visit(node_id)
        for node_id in graph.nodes
    )


def test_node_defaults_and_ids_are_stable_per_document():
    first = Graph()
    second = Graph()
    assert first.add("foo").id == "n0"
    assert first.add("bar").id == "n1"
    assert second.add("foo").id == "n0"
    assert first.nodes["n0"].kind == "symbol"
    assert (first.nodes["n0"].x, first.nodes["n0"].y) == (0, 0)


def test_connect_disconnect_remove_move_and_order():
    graph = Graph()
    parent = graph.add("+")
    first = graph.add("1")
    second = graph.add("2")
    assert graph.connect(parent.id, first.id)
    assert graph.connect(parent.id, second.id)
    assert graph.children_of(parent.id) == [first.id, second.id]
    assert graph.parents_of(first.id) == [parent.id]
    graph.move(second.id, 12.5, -3)
    assert (second.x, second.y) == (12.5, -3)
    assert graph.disconnect(parent.id, first.id)
    assert graph.children_of(parent.id) == [second.id]
    assert graph.parents_of(first.id) == []
    assert graph.remove(second.id)
    assert second.id not in graph.nodes
    assert graph.children_of(parent.id) == []


def test_connect_rejects_illegal_edges_and_random_connects_stay_acyclic():
    generator = random.Random(1234567)
    for _ in range(40):
        graph = Graph()
        identities = [graph.add(f"v{index}").id for index in range(12)]
        assert not graph.connect(identities[0], identities[0])
        assert not graph.connect(identities[0], "missing")
        for _ in range(60):
            graph.connect(generator.choice(identities), generator.choice(identities))
            assert not _has_cycle(graph)


def test_screen_order_ties_break_by_vertical_position():
    graph = Graph()
    head = graph.add("-")
    left = graph.add("5", x=10)
    right = graph.add("3", x=100)
    top = graph.add("top", x=100, y=-50)
    graph.connect(head.id, right.id)
    graph.connect(head.id, top.id)
    graph.connect(head.id, left.id)
    assert [node.name for node in graph.sorted_children(head.id)] == [
        "5",
        "top",
        "3",
    ]


def test_heads_shared_roots_and_clone_match_the_typescript_contract():
    graph = Graph()
    root = graph.add("root", x=1, y=2)
    middle = graph.add("middle", x=3, y=4)
    leaf = graph.add("leaf", x=5, y=6)
    other = graph.add("other", x=7, y=8)
    graph.connect(root.id, middle.id)
    graph.connect(middle.id, leaf.id)
    graph.connect(other.id, leaf.id)
    assert sorted(node.name for node in graph.find_heads(leaf.id)) == [
        "other",
        "root",
    ]
    copied = graph.clone()
    assert list(copied.nodes.values()) == list(graph.nodes.values())
    assert copied.children_of(root.id) == [middle.id]
    copied.move(root.id, 99, 100)
    assert (graph.nodes[root.id].x, graph.nodes[root.id].y) == (1, 2)


def test_coordinates_and_unknown_moves_hard_error():
    graph = Graph()
    node = graph.add("x")
    with pytest.raises(ValueError, match="finite"):
        graph.move(node.id, float("nan"), 0)
    with pytest.raises(KeyError, match="missing"):
        graph.move("missing", 0, 0)

