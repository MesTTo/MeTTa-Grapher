"""Purpose: prove completed PeTTa runs are analysed into substitution, joins, and
nondeterministic frontier animations shared by pages and direct renderers.
Guarantees: factorial exposes hollow rule variables and a transfer frame before bindings, while
superpose and rule nondeterminism widen one frontier without losing answers;
hyperpose preserves observed completion order and duplicate occurrences while
excluding nested worker calls from the fork frontier.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import threading

import pytest
from metta import S, V, parse

import pettagrapher as pg
from pettagrapher.anim import TraceEvent, reduction_payload
from pettagrapher.reduction import _parallel_trace_frames
from pettagrapher.serialize import parse_program

_PETTA_BACKWARD_CHAINER = """
(= (prove $_ (: ax-k (imp $p (imp $q $p))))
   (: ax-k (imp $p (imp $q $p))))
(= (prove $_ (: ax-s
      (imp (imp $p (imp $q $r)) (imp (imp $p $q) (imp $p $r)))))
   (: ax-s
      (imp (imp $p (imp $q $r)) (imp (imp $p $q) (imp $p $r)))))
(= (prove (S $k) (: (mp $f $x) $b))
   (let* (((: $f (imp $a $b)) (prove $k (: $f (imp $a $b))))
          ((: $x $a) (prove $k (: $x $a))))
     (: (mp $f $x) $b)))
(prove (S (S Z)) (: $x (imp (imp p (imp p q)) (imp p q))))
"""


def test_completed_factorial_run_is_analysed_into_silhouette_then_binding(metta):
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    assert tuple(map(str, reduction.answers)) == ("6",)
    assert [frame.kind for frame in reduction.frames[:4]] == [
        "query",
        "rule",
        "substitute",
        "bind",
    ]
    assert tuple(map(str, reduction.frames[1].frontier)) == (
        "(if (> $a 0) (* $a (fact (- $a 1))) 1)",
    )
    assert tuple(map(str, reduction.frames[2].frontier)) == (
        "(if (> $a 0) (* $a (fact (- $a 1))) 1)",
    )
    assert tuple(map(str, reduction.frames[3].frontier)) == (
        "(if (> 3 0) (* 3 (fact (- 3 1))) 1)",
    )
    assert reduction.frames[2].label == "move bound values into matching variable holes"
    assert reduction.frames[3].label == "materialize the substituted expression"
    assert any(
        "(* 3 (if (> $a 0)" in str(frame.frontier[0]) for frame in reduction.frames
    )
    recursive_calls = [
        str(frame.frontier[0])
        for frame in reduction.frames
        if frame.kind == "reduce" and "(fact " in str(frame.frontier[0])
    ]
    assert any("(fact 2)" in call for call in recursive_calls)
    assert any("(fact 1)" in call for call in recursive_calls)
    assert any("(fact 0)" in call for call in recursive_calls)
    assert [
        str(frame.binding_sets[0][0][1])
        for frame in reduction.frames
        if frame.kind == "substitute"
    ] == ["3", "2", "1", "0"]
    assert tuple(map(str, reduction.frames[-1].frontier)) == ("6",)


def test_superpose_widens_the_final_frontier_from_completed_answers(metta):
    reduction = pg.reduction_trace(metta, parse("(superpose (a b))"))
    assert tuple(map(str, reduction.answers)) == ("a", "b")
    assert [frame.kind for frame in reduction.frames] == ["query", "answer"]
    assert tuple(map(str, reduction.frames[-1].frontier)) == ("a", "b")
    payload = reduction_payload(reduction)
    assert payload["roleStyles"]["symbol"]["fill"] == "#454c5a"
    assert payload["roleStyles"]["variable"]["border"] == "#ffa657"
    assert payload["roleStyles"]["number"]["glyphColor"] == "#79c0ff"
    assert payload["roleStyles"]["symbol"]["glyphColor"] == "#e6edf3"
    assert payload["frontiers"] == [["(superpose (a b))"], ["a", "b"]]
    assert len(payload["frames"][-1]["nodes"]) == 2


def test_superpose_branches_before_a_selected_user_rule_reduces(metta):
    with metta.metta.space() as space:
        space.run("(= (choose $x) (superpose ($x (next $x))))\n(= (next a) b)")
        reduction = pg.reduction_trace(space, S.choose(S.a))

    frontiers = [tuple(map(str, frame.frontier)) for frame in reduction.frames]
    assert frontiers == [
        ("(choose a)",),
        ("(superpose ($a (next $a)))",),
        ("(superpose ($a (next $a)))",),
        ("(superpose (a (next a)))",),
        ("a", "(next a)"),
        ("a", "b"),
    ]
    assert reduction.frames[4].kind == "branch"
    assert reduction.frames[4].label == "branch into 2 alternatives"


def test_two_matching_rules_are_one_answer_frontier(metta):
    with metta.metta.space() as space:
        space.run("(= (coin) Heads)\n(= (coin) Tails)")
        reduction = pg.reduction_trace(space, S.coin())

    assert tuple(map(str, reduction.answers)) == ("Heads", "Tails")
    assert tuple(map(str, reduction.frames[-1].frontier)) == ("Heads", "Tails")
    assert reduction.frames[-1].kind == "answer"


def test_substitutions_are_branch_grouped_motion_metadata(metta):
    with metta.metta.space() as space:
        space.run("(= (pair $x $y) (result $x $y))")
        reduction = pg.reduction_trace(space, S.pair(S.alpha, S.beta))

    payload = reduction_payload(reduction)
    substitution_event = next(
        event for event in payload["events"] if event["substitutions"]
    )
    assert substitution_event["substitutions"] == [
        [
            {
                "variable": "$a",
                "value": "alpha",
                "role": "symbol",
                "glyphColor": "#e6edf3",
            },
            {
                "variable": "$b",
                "value": "beta",
                "role": "symbol",
                "glyphColor": "#e6edf3",
            },
        ]
    ]
    substitution_frame = next(
        frame for frame in payload["frames"] if frame["substitutions"]
    )
    substitution_index = payload["frames"].index(substitution_frame)
    source_frame = payload["frames"][substitution_index - 1]
    origin_frame = payload["frames"][substitution_index - 2]
    assert {item["value"] for item in substitution_frame["substitutions"]} == {
        "alpha",
        "beta",
    }
    assert all(
        item["originX"] != item["targetX"] or item["originY"] != item["targetY"]
        for item in substitution_frame["substitutions"]
    )
    assert source_frame["substitutionSources"] == substitution_frame["substitutions"]
    source_nodes = {node["key"]: node for node in origin_frame["nodes"]}
    source_viewport = origin_frame["viewport"]
    target_viewport = substitution_frame["viewport"]
    assert all(
        source_nodes[item["sourceKey"]]["text"] == item["value"]
        and item["sourceScreenX"]
        == source_viewport["panX"]
        + source_viewport["scale"] * source_nodes[item["sourceKey"]]["x"]
        and item["sourceScreenY"]
        == source_viewport["panY"]
        + source_viewport["scale"] * source_nodes[item["sourceKey"]]["y"]
        and item["sourceScreenX"]
        == target_viewport["panX"] + target_viewport["scale"] * item["originX"]
        and item["sourceScreenY"]
        == target_viewport["panY"] + target_viewport["scale"] * item["originY"]
        for item in source_frame["substitutionSources"]
    )


def test_one_value_transfers_into_every_hole_before_semantic_shapes_materialize(metta):
    with metta.metta.space() as space:
        space.run("(= (duplicate $x) (if $x (pair $x $x) no))")
        payload = reduction_payload(pg.reduction_trace(space, S.duplicate(3)))

    transfer_index = next(
        index
        for index, event in enumerate(payload["events"])
        if event["kind"] == "substitute"
    )
    transfer = payload["frames"][transfer_index]
    materialized = payload["frames"][transfer_index + 1]
    assert len(transfer["substitutions"]) == 3
    assert {item["value"] for item in transfer["substitutions"]} == {"3"}
    assert (
        len({(item["targetX"], item["targetY"]) for item in transfer["substitutions"]})
        == 3
    )
    holes = [node for node in transfer["nodes"] if node["text"] == "$a"]
    values = [node for node in materialized["nodes"] if node["text"] == "3"]
    assert len(holes) == len(values) == 3
    assert all(node["hollow"] and node["role"] == "variable" for node in holes)
    assert all(not node["hollow"] and node["role"] == "number" for node in values)


def test_show_pruned_exposes_failed_branch_without_changing_answers(metta):
    with metta.metta.space() as space:
        space.run("(= (choose) (superpose ((dead) live)))\n(= (dead) (empty))")
        hidden = pg.reduction_trace(space, S.choose())
        shown = pg.reduction_trace(space, S.choose(), show_pruned=True)

    assert tuple(map(str, hidden.answers)) == ("live",)
    assert tuple(map(str, shown.answers)) == ("live",)
    assert all(frame.kind != "prune" for frame in hidden.frames)
    pruned = [frame for frame in shown.frames if frame.kind == "prune"]
    assert tuple(map(str, pruned[0].frontier)) == ("(pruned (dead))",)
    assert tuple(map(str, shown.frames[-1].frontier)) == ("live",)


def test_hyperpose_uses_simultaneous_lanes_and_completion_order_without_a_stack(metta):
    with metta.metta.space() as space:
        space.run("(= (hsq $x) (* $x $x))")
        reduction = pg.reduction_trace(
            space,
            S.hyperpose((S.hsq(1), S.hsq(2), S.hsq(3))),
        )

    assert sorted(map(str, reduction.answers)) == ["1", "4", "9"]
    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert tuple(map(str, parallel[0].frontier)) == (
        "(hsq 1)",
        "(hsq 2)",
        "(hsq 3)",
    )
    assert parallel[0].label == "start 3 parallel branches"
    assert len(parallel) == 4
    assert parallel[-1].label.endswith("public trace has no branch identity")
    assert tuple(map(str, reduction.frames[-1].frontier)) == tuple(
        map(str, reduction.answers)
    )


def test_collapse_adds_a_wait_and_pass_barrier_after_completed_evaluation(metta):
    with metta.metta.space() as space:
        reduction = pg.reduction_trace(
            space,
            parse_program("(collapse (superpose (a b c)))")[0],
        )

    kinds = [frame.kind for frame in reduction.frames]
    wait_index = kinds.index("join-wait")
    assert kinds[wait_index : wait_index + 3] == [
        "join-wait",
        "join-pass",
        "answer",
    ]
    assert tuple(map(str, reduction.frames[wait_index].frontier)) == ("(a b c)",)
    assert (
        reduction.frames[wait_index].frontier
        == reduction.frames[wait_index + 1].frontier
    )
    assert reduction.answers == reduction.frames[-1].frontier
    payload = reduction_payload(reduction)
    wait = payload["frames"][wait_index]
    passed = payload["frames"][wait_index + 1]
    wait_bar = next(node for node in wait["nodes"] if node["role"] == "join")
    pass_bar = next(node for node in passed["nodes"] if node["role"] == "join")
    wait_value = next(node for node in wait["nodes"] if node["text"] == "a")
    pass_value = next(node for node in passed["nodes"] if node["text"] == "a")
    assert wait_bar["y"] == pass_bar["y"]
    assert wait_value["key"] == pass_value["key"]
    assert wait_value["y"] > wait_bar["y"] > pass_value["y"]


def test_collapse_over_hyperpose_retains_the_parallel_completion_stream(metta):
    with metta.metta.space() as space:
        reduction = pg.reduction_trace(
            space,
            parse_program("(collapse (hyperpose ((+ 1 1) (+ 2 2))))")[0],
        )

    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert tuple(map(str, parallel[0].frontier)) == ("(+ 1 1)", "(+ 2 2)")
    assert tuple(map(str, parallel[-1].frontier)) == ("2", "4")
    assert "collapse result preserves completion order" in parallel[-1].label
    assert [frame.kind for frame in reduction.frames][-3:] == [
        "join-wait",
        "join-pass",
        "answer",
    ]


def test_hyperpose_accumulates_the_public_completion_stream_in_observed_order(metta):
    with metta.metta.space() as space:
        rendezvous = threading.Barrier(3, timeout=5)
        condition = threading.Condition()
        completed = [0]

        @space.op(name="pg-ordered-completion", effect="writesState")
        def ordered_completion(rank: int) -> int:
            rendezvous.wait()
            with condition:
                if not condition.wait_for(
                    lambda: completed[0] % 3 == rank,
                    timeout=5,
                ):
                    raise RuntimeError("ordered completion probe timed out")
                completed[0] += 1
                condition.notify_all()
            return rank

        space.run("(= (ordered-branch $rank) (pg-ordered-completion $rank))")
        reduction = pg.reduction_trace(
            space,
            S.hyperpose(
                (
                    S.ordered_branch(2),
                    S.ordered_branch(0),
                    S.ordered_branch(1),
                )
            ),
        )

    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert [tuple(map(str, frame.frontier)) for frame in parallel] == [
        ("(ordered-branch 2)", "(ordered-branch 0)", "(ordered-branch 1)"),
        ("0",),
        ("0", "1"),
        ("0", "1", "2"),
    ]
    assert tuple(map(str, reduction.answers)) == ("0", "1", "2")


def test_hyperpose_does_not_promote_nested_matching_exits_to_lane_completions():
    branch = S.walk(V.item)
    events = [
        TraceEvent(0, "call", S.walk(3)),
        TraceEvent(1, "call", S.walk(2)),
        TraceEvent(1, "exit", S.walk(2), S.nested),
        TraceEvent(0, "exit", S.walk(3), S.done),
    ]

    frames = _parallel_trace_frames(
        events,
        (branch,),
        show_pruned=False,
        pruned_indices=frozenset(),
    )

    assert [tuple(map(str, frame.frontier)) for frame in frames] == [
        ("(walk $item)",),
        ("done",),
    ]


def test_rule_wrapped_hyperpose_uses_eval_and_trace_when_petta_has_no_derivation(metta):
    with metta.metta.space() as space:
        space.run(
            "(= (hsq $x) (* $x $x))\n"
            "(= (parallel-squares) (hyperpose ((hsq 1) (hsq 2) (hsq 3))))"
        )
        reduction = pg.reduction_trace(space, S.parallel_squares())

    assert sorted(map(str, reduction.answers)) == ["1", "4", "9"]
    assert any(frame.kind == "parallel" for frame in reduction.frames)
    assert reduction.boundary_only is False


def test_hyperpose_can_expose_a_failed_parallel_lane(metta):
    reduction = pg.reduction_trace(
        metta,
        S.hyperpose((S.empty(), S.live)),
        show_pruned=True,
    )
    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert tuple(map(str, reduction.answers)) == ("live",)
    assert any("(pruned (empty))" in str(atom) for atom in parallel[-1].frontier)


def test_hyperpose_preserves_duplicate_answer_occurrences(metta):
    with metta.metta.space() as space:
        space.run("(= (same-answer $source) 2)")
        query = S.hyperpose((S.same_answer(S.a), S.same_answer(S.b)))
        reduction = pg.reduction_trace(space, query)
        with pytest.raises(RuntimeError, match="visual reduction exceeded max_steps=3"):
            pg.reduction_trace(space, query, max_steps=3)

    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert tuple(map(str, reduction.answers)) == ("2", "2")
    assert [tuple(map(str, frame.frontier)) for frame in parallel] == [
        ("(same-answer a)", "(same-answer b)"),
        ("2",),
        ("2", "2"),
    ]
    assert tuple(map(str, reduction.frames[-1].frontier)) == ("2", "2")
    payload = reduction_payload(reduction)
    assert payload["frontiers"][-1] == ["2", "2"]
    assert [node["text"] for node in payload["frames"][-1]["nodes"]] == ["2", "2"]


def test_petta_backward_chainer_exposes_recursive_and_nondeterministic_trace(metta):
    program = parse_program(_PETTA_BACKWARD_CHAINER)
    with metta.metta.space() as space:
        space.add(*program[:-1])
        ordinary = pg.reduction_trace(space, program[-1], max_steps=1_000)
        transparent = pg.reduction_trace(
            space,
            program[-1],
            max_steps=1_000,
            show_pruned=True,
        )

    assert tuple(map(str, ordinary.answers)) == tuple(map(str, transparent.answers))
    assert sum(frame.label.startswith("call depth") for frame in ordinary.frames) == 8
    assert sum(frame.label.startswith("exit depth") for frame in ordinary.frames) == 12
    assert sum(frame.kind == "bind" for frame in ordinary.frames) == 13
    assert sum(frame.kind == "prune" for frame in transparent.frames) == 6
    assert transparent.frames[-1].kind == "answer"


@pytest.mark.parametrize(
    ("kwargs", "exception", "message"),
    [
        ({"show_pruned": "yes"}, TypeError, "show_pruned"),
        ({"max_events": 0}, ValueError, "max_events"),
    ],
)
def test_pruning_options_are_validated(metta, kwargs, exception, message):
    with pytest.raises(exception, match=message):
        pg.reduction_trace(metta, S["+"](1, 2), **kwargs)
