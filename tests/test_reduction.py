"""Purpose: prove completed PeTTa runs are analysed into substitution, joins, and
nondeterministic frontier animations shared by pages and direct renderers.
Guarantees: factorial exposes the selected equation as a visual runtime
expression before bindings, while
superpose and rule nondeterminism widen one frontier without losing answers;
hyperpose preserves observed completion order and duplicate occurrences while
excluding nested worker calls from the fork frontier.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""

from __future__ import annotations

import threading

import pytest
from metta import Atom, S, Space, V, parse
from metta.derivation import Step
from metta.errors import EngineError, ResourceLimitError

import mettagrapher as pg
from mettagrapher.anim import (
    STAGE_WIDTH,
    TraceEvent,
    reduction_graph_frames,
    reduction_payload,
)
from mettagrapher.reduction import (
    Collected,
    _aliased_equation,
    _eval_successors,
    _parallel_trace_frames,
    _step_states,
)
from mettagrapher.canonical import canonical_atom
from mettagrapher.serialize import parse_program
from mettagrapher.field import MAX_ZOOM
from mettagrapher.substitution import DEFAULT_SUBSTITUTION_MOTION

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


def test_completed_factorial_run_stages_selected_equation_then_binding(metta):
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    assert tuple(map(str, reduction.answers)) == ("6",)
    assert [frame.kind for frame in reduction.frames[:5]] == [
        "query",
        "rule",
        "substitute",
        "bind",
        "rule",
    ]
    # The call HOLDS STILL while the equation it matched comes in beside it,
    # takes its values and becomes bound. It is the same term in all three
    # frames, and the instance is the second head.
    equation = "(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))"
    assert tuple(map(str, reduction.frames[1].frontier)) == ("(fact 3)", equation)
    assert tuple(map(str, reduction.frames[2].frontier)) == ("(fact 3)", equation)
    assert tuple(map(str, reduction.frames[3].frontier)) == (
        "(fact 3)",
        "(= (fact 3) (if (> 3 0) (* 3 (fact (- 3 1))) 1))",
    )
    assert tuple(map(str, reduction.frames[4].frontier)) == (
        "(if (> 3 0) (* 3 (fact (- 3 1))) 1)",
    )
    # And the instance is named apart from the call, so a renderer knows which
    # head a value leaves and which head it lands in.
    assert [len(frame.matches) for frame in reduction.frames[:5]] == [0, 1, 1, 1, 0]
    assert reduction.frames[1].label == f"match against {equation}"
    assert reduction.frames[2].label == (
        "move the call's values into the equation's variables"
    )
    assert reduction.frames[3].label == "materialize the bound equation"
    assert reduction.frames[4].label == "reduce the bound equation to its body"
    # A recursive call keeps the enclosing term on screen and puts the
    # instance beside it rather than inside it.
    assert any(
        tuple(map(str, frame.frontier)) == ("(* 3 (fact 2))", equation)
        for frame in reduction.frames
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
        str(frame.matches[0].bindings[0][1])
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
        ("(choose a)", "(= (choose $a) (superpose ($a (next $a))))"),
        ("(choose a)", "(= (choose $a) (superpose ($a (next $a))))"),
        ("(choose a)", "(= (choose a) (superpose (a (next a))))"),
        ("(superpose (a (next a)))",),
        ("a", "(next a)"),
        ("a", "(next a)", "(= (next a) b)"),
        ("a", "b"),
    ]
    # Two answers out of ONE equation is one instance drawn once, not one per
    # answer: the branch is in the body, not in which equation matched.
    assert [len(frame.matches) for frame in reduction.frames] == [0, 1, 1, 1, 0, 0, 1, 0]
    assert reduction.frames[5].kind == "branch"
    assert reduction.frames[5].label == "branch into 2 alternatives"
    # An instance arriving beside a call adds a head without branching
    # anything, so no earlier frame is called a branch either.
    assert [frame.kind for frame in reduction.frames].count("branch") == 1


def test_two_matching_rules_are_one_answer_frontier(metta):
    with metta.metta.space() as space:
        space.run("(= (coin) Heads)\n(= (coin) Tails)")
        reduction = pg.reduction_trace(space, S.coin())

    assert tuple(map(str, reduction.answers)) == ("Heads", "Tails")
    # Two equations really do both match `(coin)`, so both are drawn beside
    # it: showing one would say the other never ran.
    assert tuple(map(str, reduction.frames[1].frontier)) == (
        "(coin)",
        "(= (coin) Heads)",
        "(= (coin) Tails)",
    )
    assert len(reduction.frames[1].matches) == 2
    assert tuple(map(str, reduction.frames[-1].frontier)) == ("Heads", "Tails")
    assert reduction.frames[-1].kind == "answer"


def test_zero_argument_rule_still_becomes_a_visual_runtime_equation(metta):
    with metta.metta.space() as space:
        space.run("(= (zero) 0)")
        reduction = pg.reduction_trace(space, S.zero())

    assert [frame.kind for frame in reduction.frames] == ["query", "rule", "answer"]
    assert tuple(map(str, reduction.frames[1].frontier)) == ("(zero)", "(= (zero) 0)")
    assert [match.bindings for match in reduction.frames[1].matches] == [()]


def test_non_equation_reductions_do_not_invent_a_visual_rule(metta):
    builtin = pg.reduction_trace(metta, S["+"](1, 2))

    assert [frame.kind for frame in builtin.frames] == ["query", "answer"]
    with pytest.raises(ValueError, match="query does not reduce"):
        pg.reduction_trace(metta, S.unknown())


def test_substitutions_are_branch_grouped_motion_metadata(metta):
    with metta.metta.space() as space:
        space.run("(= (pair $x $y) (result $x $y))")
        reduction = pg.reduction_trace(space, S.pair(S.alpha, S.beta))

    payload = reduction_payload(reduction)
    substitution_event = next(
        event for event in payload["events"] if event["substitutions"]
    )
    # One group per match: which cell the values come out of, which cell they
    # go into, and what was bound. `(coin)` matching two equations at once is
    # why the cells travel with the context rather than with the frame.
    assert substitution_event["substitutions"] == [
        {
            "from": "h0",
            "into": "h0~m0",
            "bindings": [
                {
                    "variable": "$a",
                    # Where the value sat in the call, which is how a renderer
                    # finds the node it came from rather than searching for one
                    # that carries the same text.
                    "path": [1],
                    "value": "alpha",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
                {
                    "variable": "$b",
                    "path": [2],
                    "value": "beta",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
            ],
            # And where each value STANDS once the body has replaced the call.
            # `(result $x $y)` puts both of them one position further along,
            # which is what makes a binding taken from there a step later the
            # same value carried on rather than a coincidence of spelling.
            "carried": [
                {
                    "variable": "$a",
                    "path": [1],
                    "value": "alpha",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
                {
                    "variable": "$b",
                    "path": [2],
                    "value": "beta",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
            ],
            # And every hole of the equation each value fills, in the order the
            # equation is WRITTEN. That order is the order the value propagates
            # down the term, and a drawing that looked for the holes by matching
            # a node's text against the variable's name found them in painting
            # order instead [reported 2026-09-06].
            "holes": [
                {
                    "variable": "$a",
                    "path": [1, 1],
                    "value": "alpha",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
                {
                    "variable": "$b",
                    "path": [1, 2],
                    "value": "beta",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
                {
                    "variable": "$a",
                    "path": [2, 1],
                    "value": "alpha",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
                {
                    "variable": "$b",
                    "path": [2, 2],
                    "value": "beta",
                    "role": "symbol",
                    "glyphColor": "#e6edf3",
                },
            ],
        }
    ]
    substitution_frame = next(
        frame for frame in payload["frames"] if frame["substitutions"]
    )
    substitution_index = payload["frames"].index(substitution_frame)
    source_frame = payload["frames"][substitution_index - 1]
    assert {item["value"] for item in substitution_frame["substitutions"]} == {
        "alpha",
        "beta",
    }
    assert all(
        item["originX"] != item["targetX"] or item["originY"] != item["targetY"]
        for item in substitution_frame["substitutions"]
    )
    assert source_frame["substitutionSources"] == substitution_frame["substitutions"]
    # Both ends belong to the frame that draws them, and the token's source
    # phase is drawn on the frame before, so the origin has to be the same node
    # in the same place there. Reading it out of an earlier arrangement is what
    # let a token appear at a coordinate that by then held nothing.
    for frame in (substitution_frame, source_frame):
        nodes = {node["key"]: node for node in frame["nodes"]}
        records = frame.get("substitutions") or frame["substitutionSources"]
        assert records
        for item in records:
            origin = nodes[item["sourceKey"]]
            # The FIRST hop of a value leaves the node in the call that holds
            # it; every hop after that leaves the hole the hop before it filled,
            # which is drawn as the variable it still is. See
            # `test_the_call_stays_on_screen_while_its_values_move`.
            assert origin["text"] in (item["value"], item["variable"])
            assert (origin["x"], origin["y"]) == (item["originX"], item["originY"])
            assert nodes[item["targetKey"]]["text"] == item["variable"]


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
    assert len(transfer["substitutions"]) == 4
    assert {item["value"] for item in transfer["substitutions"]} == {"3"}
    assert (
        len({(item["targetX"], item["targetY"]) for item in transfer["substitutions"]})
        == 4
    )
    # In the EQUATION INSTANCE. The call keeps its own `3` on screen beside it,
    # which is the node all four of these come from.
    instance = {item["targetKey"].split(".", 1)[0] for item in transfer["substitutions"]}
    assert instance == {"h0~m0"}
    holes = [node for node in transfer["nodes"] if node["text"] == "$a"]
    values = [
        node
        for node in materialized["nodes"]
        if node["text"] == "3" and node["cell"] in instance
    ]
    assert len(holes) == len(values) == 4
    assert all(node["hollow"] and node["role"] == "variable" for node in holes)
    assert all(not node["hollow"] and node["role"] == "number" for node in values)
    body_values = [
        node
        for node in payload["frames"][transfer_index + 2]["nodes"]
        if node["text"] == "3"
    ]
    assert len(body_values) == 3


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


def test_collapse_turns_a_stack_of_alternatives_into_one_term(metta):
    """`collapse` gathers many answers into one expression, and that turn IS
    the drawing.

    Both phases used to hold the collected term already, so nothing changed
    between them, and a labelled horizontal rule was swept across the picture
    to say what had happened instead of showing it. Now the alternatives stand
    apart as their own terms and then become the members of a single one: a
    stack becomes a row.
    """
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
    waiting = reduction.frames[wait_index]
    passed = reduction.frames[wait_index + 1]
    assert tuple(map(str, waiting.frontier)) == ("a", "b", "c")
    assert tuple(map(str, passed.frontier)) == ("(a b c)",)
    assert reduction.answers == reduction.frames[-1].frontier

    payload = reduction_payload(reduction)
    drawn_wait = payload["frames"][wait_index]
    drawn_pass = payload["frames"][wait_index + 1]

    # Nothing is drawn to say what happened; what happened is on screen. Each
    # alternative is a term of its own, standing apart.
    assert not any(
        region["style"] == "rule" for region in drawn_wait.get("regions", ())
    )
    assert not any(
        region["style"] == "rule" for region in drawn_pass.get("regions", ())
    )
    assert not any(node["role"] == "join" for node in drawn_wait["nodes"])
    parents = {node["key"]: node["parent"] for node in drawn_wait["nodes"]}
    members = [node for node in drawn_wait["nodes"] if node["text"] in ("a", "b", "c")]
    assert len(members) == 3
    assert all(parents[node["key"]] is None for node in members), "each stands alone"

    # And then they are ONE term. `(a b c)` is drawn the way every headed
    # expression is, with its first member as the term's own node and the rest
    # hanging off it, so the three that stood apart now share one tree.
    gathered = {
        node["text"]: node
        for node in drawn_pass["nodes"]
        if node["text"] in ("a", "b", "c")
    }
    assert len(gathered) == 3
    assert gathered["a"]["parent"] is None
    assert gathered["b"]["parent"] == gathered["a"]["key"]
    assert gathered["c"]["parent"] == gathered["a"]["key"]


def test_collapse_over_hyperpose_retains_the_parallel_completion_stream(metta):
    with metta.metta.space() as space:
        reduction = pg.reduction_trace(
            space,
            parse_program("(collapse (hyperpose ((+ 1 1) (+ 2 2))))")[0],
        )

    parallel = [frame for frame in reduction.frames if frame.kind == "parallel"]
    assert tuple(map(str, parallel[0].frontier)) == ("(+ 1 1)", "(+ 2 2)")
    # Which lane finishes first is a race, so the claim is that the frontier IS
    # the collapse result in the collapse's own order, not that the race lands
    # a particular way. Pinning ("2", "4") pinned one outcome of the race and
    # failed on two runs in five.
    completed = tuple(str(child) for child in reduction.answers[0].children)
    assert sorted(completed) == ["2", "4"]
    assert tuple(map(str, parallel[-1].frontier)) == completed
    assert "collapse result preserves completion order" in parallel[-1].label
    assert [frame.kind for frame in reduction.frames][-3:] == [
        "join-wait",
        "join-pass",
        "answer",
    ]


def test_hyperpose_accumulates_the_public_completion_stream_in_observed_order(metta):
    """One frame per branch that finished, each holding every branch so far.

    The probe forces the branches to COMPLETE one at a time and in rank order,
    which is what makes the accumulation observable. It cannot force the order
    the engine COLLECTS them in, and those are different things: the frames
    read the public trace and the answers come back from `Space.eval`, and
    PeTTa promises no relation between them. Pinning either to `0, 1, 2` failed
    about twice in fifteen runs on a loaded machine and passed twenty-five
    times running on an idle one [measured 2026-09-03]. What pettagrapher owns
    is that it invents no order and drops no branch, and that is what is
    asserted.
    """
    with metta.metta.space() as space:
        # Generous because these are the two places a loaded machine shows up
        # as a test failure, and the probe is waiting on the engine's own
        # workers rather than on anything with a deadline of its own.
        rendezvous = threading.Barrier(3, timeout=60)
        condition = threading.Condition()
        completed = [0]

        @space.op(name="pg-ordered-completion", effect="writesState")
        def ordered_completion(rank: int) -> int:
            rendezvous.wait()
            with condition:
                if not condition.wait_for(
                    lambda: completed[0] % 3 == rank,
                    timeout=60,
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
    frontiers = [tuple(map(str, frame.frontier)) for frame in parallel]

    # The fan, as written: every branch at once, in source order.
    assert frontiers[0] == (
        "(ordered-branch 2)",
        "(ordered-branch 0)",
        "(ordered-branch 1)",
    )
    # Then one frame per branch that finished, each extending the one before it
    # by exactly that branch. Nothing is dropped, nothing appears twice, and
    # nothing arrives before the frame that introduces it.
    accumulated = frontiers[1:]
    assert [len(frontier) for frontier in accumulated] == [1, 2, 3]
    for earlier, later in zip(accumulated, accumulated[1:]):
        assert later[: len(earlier)] == earlier
    assert set(accumulated[-1]) == {"0", "1", "2"}
    assert sorted(map(str, reduction.answers)) == ["0", "1", "2"]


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
        # A step budget CUTS the explanation and says so. It does not refuse
        # the call: the answers are the engine's and are not the budget's to
        # spend, so what a short budget costs is the middle of the drawing.
        cut = pg.reduction_trace(space, query, max_steps=3)
        assert len(cut.frames) <= 4
        assert cut.frames[-1].kind == "answer"
        assert tuple(map(str, cut.frames[-1].frontier)) == ("2", "2")
        assert any(reason.startswith("steps: ") for reason in cut.missing)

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


_SPLIT_FACTORIAL = "(= (fact $a) (if (> $a 0) (* $a (fact (- $b 1))) 1))"


def test_an_equation_instance_naming_one_variable_twice_is_realigned(metta):
    """The stored equation says which occurrences are one variable.

    A fired equation arrives as a renamed instance of a stored one. A
    renaming that spends two names on one source variable leaves a body the
    call cannot bind through, and evaluating that body raises rather than
    reduces. Unifying the instance with the stored equation puts the
    occurrences back on one name; an instance that is already uniform
    unifies too and comes back alpha-equivalent to itself.
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        uniform = parse("(= (fact $a) (if (> $a 0) (* $a (fact (- $a 1))) 1))")
        realigned = _aliased_equation(space, parse(_SPLIT_FACTORIAL))
        untouched = _aliased_equation(space, uniform)

    assert realigned is not None
    # One source variable, back under one name. PeTTa answers the variables
    # themselves rather than their names, because a name cannot say whether it
    # means a variable or a symbol on a surface that has both.
    assert realigned.vars == (V.a,)
    assert untouched is not None
    assert untouched.alpha_eq(uniform)


def test_a_split_instance_still_materializes_a_ground_bound_equation(metta):
    """The step is explained rather than refused or evaluated non-ground."""
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        step = Step(
            call=parse("(fact 3)"),
            answer=parse("6"),
            equation=parse(_SPLIT_FACTORIAL),
            children=(),
        )
        states = _step_states(step, space, 64)

    # The call holds still and the bound equation is the instance beside it.
    bound = [state for state in states if state.kind == "bind"]
    assert str(bound[0].atom) == "(fact 3)"
    assert str(bound[0].match) == "(= (fact 3) (if (> 3 0) (* 3 (fact (- 3 1))) 1))"
    # This derivation reports no nested step at all, so every recursive call
    # after the first is one the WALK found by asking the space what the term
    # rewrites to. It draws them the same way, which is what makes the whole
    # recursion visible rather than a jump from the body to the answer.
    assert [str(state.atom) for state in bound[1:]] == [
        "(* 3 (fact 2))",
        "(* 3 (* 2 (fact 1)))",
        "(* 3 (* 2 (* 1 (fact 0))))",
    ]
    assert [str(state.match) for state in bound[1:]] == [
        "(= (fact 2) (if (> 2 0) (* 2 (fact (- 2 1))) 1))",
        "(= (fact 1) (if (> 1 0) (* 1 (fact (- 1 1))) 1))",
        "(= (fact 0) (if (> 0 0) (* 0 (fact (- 0 1))) 1))",
    ]


def test_a_term_the_engine_declines_contributes_no_successor(metta):
    """Asking what a subterm reduces to is a question, so a refusal answers it.

    `(- $x 1)` runs the subtraction backwards with two unknowns and `(> $n 0)`
    compares an unbound variable; PeTTa raises for both rather than answering,
    and it is right to. Every caller of this probe is asking about a term the
    completed run has already decided, so a refusal means "no successor" and
    the drawing continues. The run that decides the answers is Space.eval in
    reduction_trace, and it still raises.
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        assert _eval_successors(space, parse("(- $x 1)")) == []
        assert _eval_successors(space, parse("(> $n 0)")) == []
        assert [str(atom) for atom in _eval_successors(space, parse("(fact 3)"))] == [
            "6"
        ]


def test_a_stopped_run_is_not_reported_as_a_term_with_no_successor(metta):
    """A limit means the run was cut short, which is not the same as a refusal.

    Swallowing a stop here would draw a shorter animation than the program
    has and call it complete. PeTTa's own engine states the rule in the same
    words: an interrupt is a stopped program pretending it succeeded.
    """
    with metta.metta.space() as space:
        space.run("(= (spin $n) (spin (+ $n 1)))")
        with space.limits(inferences=100_000), pytest.raises(ResourceLimitError):
            _eval_successors(space, parse("(spin 0)"))


def test_realignment_refuses_an_equation_the_instance_is_not_a_renaming_of(metta):
    """Unification finds a candidate; alpha-equivalence is what accepts it.

    A space may hold several equations for one head, and the host matcher
    keeps its historical no-occurs-check behaviour, so `(= (f $a) $a)` unifies
    with `(= (f $x) (h $x))` by binding $x to a term containing itself. Those
    bindings would collapse variables that are not one, so a realignment is
    kept only when the result is a renaming of the equation it was aligned
    against.
    """
    with metta.metta.space() as space:
        space.run("(= (f $x) (h $x))")
        aligned = _aliased_equation(space, parse("(= (f $a) $a)"))

    assert aligned is None


def test_realignment_picks_the_equation_the_instance_is_a_renaming_of(metta):
    """A head with several equations still realigns against the right one.

    Unification finds a candidate and alpha-equivalence accepts it, so a
    space holding both a base case and a recursive one does not let the base
    case answer for an instance of the recursive one.
    """
    with metta.metta.space() as space:
        space.run("(= (g 0) 1)")
        space.run("(= (g $n) (* $n (g (- $n 1))))")
        realigned = _aliased_equation(space, parse("(= (g $a) (* $a (g (- $b 1))))"))
        base = _aliased_equation(space, parse("(= (g 0) 1)"))

    assert str(realigned) == "(= (g $a) (* $a (g (- $a 1))))"
    assert str(base) == "(= (g 0) 1)"


def test_a_substitution_lands_without_moving_the_graph(metta):
    """A frame differing from its neighbour only in a leaf's text moves nothing.

    A node's width is a fixed-width formula with a 24 pixel floor, so `$a`
    packs two pixels wider than the `3` that replaces it. Laid out frame by
    frame, every node in the equation drifted left as the binding materialized
    rather than the value landing in the slot that was waiting for it
    [measured before this: 14 of 14 nodes moved, the furthest by 8 pixels].
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    frames = reduction_graph_frames(reduction.frames, DEFAULT_SUBSTITUTION_MOTION)
    still: list[int] = []
    for index in range(len(frames) - 1):
        before = {node["key"]: node["x"] for node in frames[index]["nodes"]}
        after = {node["key"]: node["x"] for node in frames[index + 1]["nodes"]}
        if set(before) != set(after):
            continue
        still.append(index)
        assert before == after, (
            f"frame {index} ({reduction.frames[index].kind}) and "
            f"{index + 1} ({reduction.frames[index + 1].kind}) carry the same "
            f"nodes, so none of them may move"
        )

    # Four recursion depths, each staging rule, substitute and bind over one
    # shape: the assertion above is reached rather than skipped.
    assert len(still) == 8


def test_a_contraction_never_pairs_two_unrelated_nodes(metta):
    """A frame's node is only ever matched with the node it came from.

    A key used to be a node's PATH, so lifting a subtree renamed everything
    inside it: `(if True (* 3 ...) 1)` -> `(* 3 ...)` moved the branch from
    h0.1 to h0, and the player, which pairs frames by key, morphed `if` into
    `*`, `True` into `3` and `*` into `fact`. Mid-transition it drew `True`
    hanging off `*` with the 3 adrift. The only pairing that may cross a text
    change now is a hole being filled, which is the substitution itself.
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    frames = reduction_graph_frames(reduction.frames, DEFAULT_SUBSTITUTION_MOTION)
    crossings: list[tuple[str, str, str]] = []
    for index in range(len(frames) - 1):
        before = {node["key"]: node["text"] for node in frames[index]["nodes"]}
        after = {node["key"]: node["text"] for node in frames[index + 1]["nodes"]}
        crossings.extend(
            (reduction.frames[index].kind, before[key], after[key])
            for key in before.keys() & after.keys()
            if before[key] != after[key]
        )

    assert crossings, "the reduction pairs nothing at all, so this proves nothing"
    assert all(kind == "substitute" and text == "$a" for kind, text, _ in crossings)


def test_a_discarded_redex_splits_from_what_replaced_it(metta):
    """The survivor splits off; the parent fades where it stands.

    `(if True (* 3 ...) 1)` keeps the branch and discards `if`, the condition
    it consumed and the arm it did not take. The branch KEEPS ITS IDENTITY and
    moves to where the redex was, and the three discarded nodes are simply
    gone from the next frame -- they are not carried into the survivor, which
    read as the parent eating its child [reported 2026-09-02].
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    frames = reduction_graph_frames(reduction.frames, DEFAULT_SUBSTITUTION_MOTION)
    branch = next(
        index
        for index, frame in enumerate(reduction.frames)
        if str(frame.frontier[0]).startswith("(if True")
    )
    texts = {node["key"]: node["text"] for node in frames[branch]["nodes"]}
    after = {node["key"]: node["text"] for node in frames[branch + 1]["nodes"]}

    # The three discarded nodes leave, and nothing in the next frame carries
    # their keys.
    assert {"if", "True"} <= set(texts.values())
    departed = {key for key in texts if key not in after}
    assert {texts[key] for key in departed} == {"if", "True", "1"}
    # And the branch that survived is the SAME node, under the same key.
    survivor = next(key for key, text in after.items() if text == "\u00d7")
    assert texts.get(survivor) == "\u00d7"


def test_every_edge_joins_two_nodes_of_its_own_frame(metta):
    """An edge names two nodes the frame actually has, under their keys.

    The renderer looks a placement up by the edge's endpoints and draws
    nothing when either is missing, so an endpoint left under an old name
    unhooks the edge and the nodes it held float unattached.
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    frames = reduction_graph_frames(reduction.frames, DEFAULT_SUBSTITUTION_MOTION)
    for index, frame in enumerate(frames):
        keys = {node["key"] for node in frame["nodes"]}
        for edge in frame["edges"]:
            assert edge["a"] in keys, (index, edge["a"], sorted(keys))
            assert edge["b"] in keys, (index, edge["b"], sorted(keys))
            assert edge["key"] == f"{edge['a']}>{edge['b']}"


def test_every_node_names_a_parent_its_frame_holds(metta):
    """A parent link points at a node of the same frame, or at nothing."""
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    frames = reduction_graph_frames(reduction.frames, DEFAULT_SUBSTITUTION_MOTION)
    for index, frame in enumerate(frames):
        keys = {node["key"] for node in frame["nodes"]}
        for node in frame["nodes"]:
            assert node["parent"] is None or node["parent"] in keys, (
                index,
                node["key"],
                node["parent"],
            )


def _belts(metta, source, **kwargs):
    """Every frame's answer belt, for one program run.

    The base is emptied first because these tests share one engine, so without
    it a run inherits whatever the tests before it added and the drawn SPACE is
    not this program's. Emptied rather than CLEARED: `Space.clear` unregisters
    the module's own predicates for the rest of the process, which broke every
    Python `define` and every `get-type` in the tests that ran afterwards
    [measured 2026-09-03]. See `pettagrapher.emptied`.
    """
    from mettagrapher.anim import program_reduction, reduction_graph_frames

    pg.emptied(metta)
    with pg.isolated(metta) as scratch:
        frames, queries, skipped, _boundary = program_reduction(
            scratch, source, max_steps=64, **kwargs
        )
    drawn = reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)
    return frames, queries, skipped, [frame.get("tray") for frame in drawn]


def test_a_program_runs_its_calls_in_order_and_the_answers_land_in_order(metta):
    """A program is a sequence of calls, and the belt is what it produced.

    Only a SETTLED answer reaches the belt: the steps a call passes through on
    the way are reductions, not results. The call then comes off the line, so
    the last frame shows the answers and nothing still waiting to run.
    """
    frames, queries, _skipped, belts = _belts(
        metta, "!(+ 40 2)\n(the-answer 42)\n!(+ 2 (* 2 20))"
    )

    assert [str(query) for query in queries] == ["(+ 40 2)", "(+ 2 (* 2 20))"]
    assert belts[0] is None, "nothing has answered yet"
    assert [item["text"] for item in belts[-1]["items"]] == ["42", "42"]
    # The data form never ran, so it is still standing; both calls have gone.
    assert [str(atom) for atom in frames[-1].frontier] == ["(the-answer 42)"]


def test_only_a_settled_answer_reaches_the_belt(metta):
    """An intermediate step is a reduction, not a result."""
    _frames, _queries, _skipped, belts = _belts(
        metta, "(= (pg-belt $n) (* 2 (+ $n 1)))\n!(pg-belt 3)"
    )

    reached = [
        tuple(item["text"] for item in belt["items"])
        for belt in belts
        if belt is not None
    ]
    # "(+ 3 1)" and "(* 2 4)" are steps on the way and never land.
    assert set(reached) == {("8",)}


def test_the_belt_shows_the_answers_that_fit_and_counts_the_rest(metta):
    """A program that answers a bajillion times shows a sliding window.

    The window is sized by the VIEWPORT rather than by the answer count, and
    fills from the newest backwards, which is what makes it a belt: work comes
    off the line at the right and the oldest falls off the left.
    """
    _frames, _queries, _skipped, belts = _belts(
        metta, "\n".join(f"!(+ {index} 0)" for index in range(40))
    )
    final = belts[-1]

    assert final["total"] == 40
    assert final["hidden"] > 0, "40 answers do not fit across one viewport"
    assert len(final["items"]) + final["hidden"] == final["total"]
    # The window holds the most recent answers, in order.
    assert [item["text"] for item in final["items"]] == [
        str(index) for index in range(40 - len(final["items"]), 40)
    ]
    # Every item sits inside the well.
    for item in final["items"]:
        assert final["x"] <= item["x"] - item["width"] / 2
        assert item["x"] + item["width"] / 2 <= final["x"] + final["width"]


def test_a_parallel_call_splits_the_belt_the_way_it_splits_above(metta):
    """Hyperpose runs a call several ways at once, so the belt splits too.

    A lane is the order a completion was OBSERVED in. PeTTa's public trace
    carries no branch identity, so the belt does not claim one.
    """
    _frames, _queries, _skipped, belts = _belts(
        metta, "!(hyperpose ((+ 1 1) (+ 2 2) (+ 3 3)))"
    )
    final = belts[-1]

    assert final["lanes"] == 3
    assert sorted(item["text"] for item in final["items"]) == ["2", "4", "6"]
    assert sorted(item["lane"] for item in final["items"]) == [0, 1, 2]
    # A taller belt, because it has three tracks rather than one.
    assert final["height"] > 44


def test_a_sequential_call_keeps_the_belt_to_one_track(metta):
    """Superpose is nondeterminism, not multithreading, so it does not split."""
    _frames, _queries, _skipped, belts = _belts(metta, "!(superpose (a b c))")
    final = belts[-1]

    assert final["lanes"] == 1
    assert [item["text"] for item in final["items"]] == ["a", "b", "c"]


def test_an_arriving_answer_travels_from_the_call_it_came_out_of(metta):
    """The belt is a conveyor, so an answer ENTERS it from somewhere.

    Where it came from is recorded while a key is still the program slot that
    names it, because the alignment pass mints identities afterwards and the
    slot name is no longer there to look up.
    """
    _frames, _queries, _skipped, belts = _belts(metta, "!(+ 40 2)\n!(+ 1 1)")

    arriving = [
        item
        for belt in belts
        if belt is not None
        for item in belt["items"]
        if "originX" in item
    ]
    assert len(arriving) == 2, "each answer arrives exactly once"
    for item in arriving:
        assert item["originY"] != item["y"], "an arrival travels"


def test_one_call_refusing_does_not_end_the_program(metta):
    """A whole chapter of PeTTa's corpus is about refusals."""
    _frames, queries, skipped, belts = _belts(
        metta, "!(> $pg-open 0)\n!(+ 1 1)"
    )

    assert len(skipped) == 1
    assert "sufficiently instantiated" in skipped[0]
    assert [str(query) for query in queries] == ["(> $pg-open 0)", "(+ 1 1)"]
    assert [item["text"] for item in belts[-1]["items"]] == ["2"]


def test_a_program_whose_every_call_refuses_says_so(metta):
    from mettagrapher.anim import program_reduction

    with metta.copy() as scratch, pytest.raises(ValueError, match="instantiated"):
        program_reduction(scratch, "!(> $pg-open 0)", max_steps=64)


def test_naming_a_head_animates_that_call_alone(metta):
    """The corpus browser asks for one call; the rest is context that holds."""
    frames, queries, _skipped, belts = _belts(
        metta, "!(+ 40 2)\n!(+ 1 1)\n!(+ 2 2)", head=1
    )

    assert [str(query) for query in queries] == ["(+ 1 1)"]
    assert [item["text"] for item in belts[-1]["items"]] == ["2"]
    # The calls it was not asked about are still standing, unrun.
    assert [str(atom) for atom in frames[-1].frontier] == ["(+ 40 2)", "(+ 2 2)"]


def _drawn(metta, source, **kwargs):
    from mettagrapher.anim import program_reduction, reduction_graph_frames

    pg.emptied(metta)
    with metta.copy() as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch, source, max_steps=64, **kwargs
        )
    return reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)


def test_a_form_nothing_rewrites_never_moves_and_never_merges(metta):
    """`(the-answer 42)` is an atom. Nothing writes to it, so it stays put.

    It used to be paired with the answer of an unrelated call, because both
    read `42`: the answer took its key and flew out of it, and the atom faded
    back in beside the call as something new. Two top-level forms are
    independent, and no pass may pair across them.
    """
    drawn = _drawn(metta, "!(+ 40 2)\n(the-answer 42)\n!(+ 2 (* 2 20))")

    # `(the-answer 42)` is an ATOM, so it is drawn from the space rather than
    # from the source, and its slot is what the atom IS.
    slot = "s1:(the-answer 42)"
    places = [
        {(node["key"], node["text"]): (node["x"], node["y"])
         for node in frame["nodes"] if node.get("slot") == slot}
        for frame in drawn
    ]
    # It is absent until the program loads that line, which is the space
    # filling up, and from then on it never moves again.
    present = [place for place in places if place]
    assert places[0] == {}, "the space held it before the program said it"
    assert present, "the atom never reached the space"
    assert all(place == present[0] for place in present), "the atom moved"
    assert {text for _key, text in present[0]} == {"the-answer", "42"}


def test_the_atomspace_recedes_and_the_call_holds_the_middle(metta):
    """A program's data is the space its calls run in, not the thing to watch.

    It is lifted out of the row of calls and sunk toward the canvas, the way
    the field behind a diagram recedes rather than being cut away, so the step
    that is actually happening is what the eye lands on.
    """
    drawn = _drawn(metta, "!(+ 40 2)\n(the-answer 42)\n!(+ 2 (* 2 20))")
    # The first frame the atom is in: the program loads it after the first
    # call, so the space does not hold it before then.
    opening = next(
        frame
        for frame in drawn
        if any(node["text"] == "the-answer" for node in frame["nodes"])
    )
    atom = next(node for node in opening["nodes"] if node["text"] == "the-answer")
    call = next(
        node for node in opening["nodes"] if node.get("slot") == "h2" and not node["leaf"]
    )

    assert atom["scale"] < call["scale"], "the atomspace is drawn smaller"
    assert atom["borderOpacity"] < call["borderOpacity"], "and dimmer"


def test_a_call_brightens_as_its_turn_approaches(metta):
    """A program reads as something about to happen, not a row of equal things."""
    drawn = _drawn(metta, "!(+ 1 1)\n!(+ 2 2)\n!(+ 3 3)")
    opening = drawn[0]

    def strength(slot):
        node = next(n for n in opening["nodes"] if n.get("slot") == slot and not n["leaf"])
        return node["borderOpacity"]

    # h0 is reducing now, h1 is next, h2 is after that.
    assert strength("h0") > strength("h1") >= strength("h2")


def test_a_call_alone_on_the_stage_is_given_the_whole_stage(metta):
    """A drawing with no atomspace around it has nothing to share with.

    A stored equation IS atomspace and is lifted with the rest of it; the rule
    that fires is drawn inside the reduction, where it belongs, so the copy
    sitting in the program is context rather than the thing to watch.
    """
    drawn = _drawn(metta, "!(+ 1 (* 2 3))")
    nodes = drawn[0]["nodes"]
    left = min(node["x"] - node["width"] / 2 for node in nodes)
    right = max(node["x"] + node["width"] / 2 for node in nodes)
    top = min(node["y"] for node in nodes)
    bottom = max(node["y"] for node in nodes)

    assert (left + right) / 2 == pytest.approx(STAGE_WIDTH / 2, abs=1.0)
    # It is the only thing here, so it is drawn as large as the ceiling allows
    # rather than at the size it was measured at.
    # Drawn as large as the ceiling allows. MAX_ZOOM is that ceiling: one
    # small call is drawn large, not blown up to fill a canvas it has nothing
    # to put in.
    assert all(node["scale"] == pytest.approx(MAX_ZOOM) for node in nodes)
    assert right - left > 0.2 * STAGE_WIDTH
    assert bottom > top, "a call keeps its own depth"

    with_equation = _drawn(metta, "(= (pg-solo $n) (+ $n 1))\n!(pg-solo 4)")
    stored = next(
        node
        for node in with_equation[0]["nodes"]
        if str(node.get("slot", "")).startswith("s")
    )
    call = next(
        node for node in with_equation[0]["nodes"] if node.get("slot") == "h1"
    )
    # Where in the field the atomspace lands is the packing's business; that it
    # is smaller and dimmer than the call is the claim.
    assert stored["scale"] < call["scale"]
    assert stored["borderOpacity"] < call["borderOpacity"]


def test_the_forms_are_packed_into_the_shape_of_the_viewport(metta):
    """A row of forms is a long thin strip, and the camera fits their union.

    A strip spends the whole of its scale on width and leaves the height
    empty, so twelve calls in one row drew each one tiny. The row width is
    chosen to make the arrangement match the shape of the viewport instead,
    which is what a squarified treemap does with its rows. Measured against
    the single row this replaced: 0.476 to 0.807, a 70% larger drawing.
    """
    drawn = _drawn(metta, "\n".join(f"!(+ {index} {index})" for index in range(12)))
    roots = [node for node in drawn[0]["nodes"] if node["parent"] is None]

    assert len({round(node["y"]) for node in roots}) > 1, "still one row"
    boxes = [
        (node["x"] - node["width"] / 2, node["x"] + node["width"] / 2, node["y"])
        for frame in drawn
        for node in frame["nodes"]
    ]
    width = max(box[1] for box in boxes) - min(box[0] for box in boxes)
    height = max(box[2] for box in boxes) - min(box[2] for box in boxes)
    assert width / height < 6.0, "still a strip"
    # What the arrangement is FOR: the drawing covers the stage it is fitted
    # into, on both axes. A row filled the width and a tenth of the height.
    scale = drawn[0]["viewport"]["scale"]
    assert width * scale > 0.6 * 704
    assert height * scale > 0.4 * 276


def test_a_tree_that_grows_does_not_drag_itself_upward(metta):
    """A slot is aligned by the top it RESERVED, not by what one frame holds.

    Centring a tree on its own extent made it bob as it grew, which is motion
    in the one thing that must not move.
    """
    drawn = _drawn(metta, "(the-answer 42)\n!(+ 1 (* 2 (+ 3 4)))")
    tops = [
        min(node["y"] for node in frame["nodes"] if node.get("slot") == "h1")
        for frame in drawn
        if any(node.get("slot") == "h1" for node in frame["nodes"])
    ]

    assert len(set(tops)) == 1, "the call's top edge moved between frames"


def test_a_call_never_resizes_when_the_turn_passes_to_it(metta):
    """Which call is live is said by brightness and by the middle, not by size.

    A call waiting its turn used to be drawn at 0.78 and grow to 1.0 when its
    turn came. That resized it by 28% at the handover, which is big enough to
    notice and small enough to read as a wobble rather than as an event
    [measured 2026-09-01 on ch01/01-hello.metta: 1.191 then 1.5269]. Every call
    is now one size, and the atomspace is the thing that is smaller, because it
    is not a call.
    """
    drawn = _drawn(metta, "(the-answer 42)\n!(+ 1 1)\n!(+ 2 2)")

    def sized(frame, slot):
        found = [n["scale"] for n in frame["nodes"] if n.get("slot") == slot]
        return found[0] if found else None

    opening = drawn[0]
    assert sized(opening, "s1:(the-answer 42)") < sized(opening, "h1")
    assert sized(opening, "h1") == sized(opening, "h2"), "two calls, two sizes"

    # And it holds for the whole run, across the turn passing from h1 to h2.
    seen = {sized(frame, "h2") for frame in drawn if sized(frame, "h2") is not None}
    assert len(seen) == 1, f"h2 was drawn at {sorted(seen)}"


def test_a_form_drawn_small_keeps_full_size_gaps(metta):
    """A form is laid out AT its size, not laid out full size and shrunk.

    Shrinking a layout shrinks the gaps in it too: the atomspace at 0.45 had
    two labels six pixels apart and they read as one word. A form is therefore
    laid out at its own size with the gaps left alone, and only then zoomed
    with everything else in its box -- a zoom takes the boxes and the gaps
    together, so the gap a reader sees between two labels never closes up
    relative to the labels themselves.
    """
    drawn = _drawn(metta, "(= (pg-wide-name $x) (pg-other-name $x))\n!(+ 1 1)")
    small = [
        node
        for node in drawn[0]["nodes"]
        if str(node.get("slot", "")).startswith("s")
    ]
    call = next(node for node in drawn[0]["nodes"] if node.get("slot") == "h1")

    assert small and all(node["scale"] < call["scale"] for node in small)
    rows: dict[float, list] = {}
    for node in small:
        rows.setdefault(round(node["y"], 1), []).append(node)
    checked = 0
    for row in rows.values():
        row.sort(key=lambda node: node["x"])
        for left, right in zip(row, row[1:], strict=False):
            gap = (right["x"] - right["width"] / 2) - (left["x"] + left["width"] / 2)
            # GAP is 14 at scale 1, so the claim is that it survived the zoom
            # in proportion rather than being spent on the boxes.
            assert gap >= 13.9 * left["scale"], (
                f"{left['text']} and {right['text']} are {gap:.1f} apart "
                f"at scale {left['scale']:.2f}"
            )
            checked += 1
    assert checked, "no two labels shared a row to compare"


def test_the_camera_frames_what_the_turn_holds(metta):
    """One drawing, framed closer or wider; never a second layout.

    The arrangement divides the stage between the boxes once and a form keeps
    its place, so this is a camera over a fixed world: everything it does is a
    similarity and nothing moves relative to anything else. What it may do is
    pull out when a turn brings a lot on screen and ease back in when it
    clears, which is the picture doing what the program is doing.

    Fitting every frame exactly is what jitters -- `!(fact 4)` crosses between
    894 units of width and about 400 five times in one run -- so the camera
    pulls out at once, because easing outward would crop, and eases back in at
    no more than `CAMERA_RELEASE` per turn.
    """
    from mettagrapher.anim import CAMERA_RELEASE, TRAY_MARGIN
    from mettagrapher.field import MAX_ZOOM

    drawn = _drawn(metta, "!(+ 1 1)\n!(+ 1 (* 2 (+ 3 (* 4 (+ 5 6)))))")
    band = max(
        (frame["tray"]["height"] for frame in drawn if frame.get("tray")), default=0.0
    )
    inset = 0.0 if band == 0 else band + 2 * TRAY_MARGIN

    scales = [frame["viewport"]["scale"] for frame in drawn]
    assert len(set(scales)) > 1, "the camera has to move for this to prove anything"
    for before, after in zip(scales, scales[1:], strict=False):
        assert after <= before * CAMERA_RELEASE + 1e-9, (
            f"the camera zoomed in from {before:.3f} to {after:.3f} in one turn"
        )

    fits = []
    for frame in drawn:
        if not frame["nodes"]:
            # The last frame of a program holds nothing: every call has
            # answered and what they answered is on the belt.
            fits.append(MAX_ZOOM)
            continue
        viewport = frame["viewport"]
        room = (
            float(frame["stage"]["width"]),
            float(frame["stage"]["height"]) - inset,
        )
        edges = [
            (
                node["x"] - node["width"] / 2,
                node["x"] + node["width"] / 2,
                node["y"] - 12,
                node["y"] + 12,
            )
            for node in frame["nodes"]
        ] + [
            (
                float(box["x"]),
                float(box["x"]) + float(box["width"]),
                float(box["y"]),
                float(box["y"]) + float(box["height"]),
            )
            for box in frame["regions"]
        ]
        for left, right, top, bottom in edges:
            for value, limit in (
                (viewport["panX"] + viewport["scale"] * left, room[0]),
                (viewport["panX"] + viewport["scale"] * right, room[0]),
                (viewport["panY"] + viewport["scale"] * top, room[1]),
                (viewport["panY"] + viewport["scale"] * bottom, room[1]),
            ):
                assert -1e-6 <= value <= limit + 1e-6, (
                    f"the camera cropped {value:.1f} out of 0..{limit:.0f}"
                )
        span = (
            max(right for _l, right, _t, _b in edges)
            - min(left for left, _r, _t, _b in edges),
            max(bottom for _l, _r, _t, bottom in edges)
            - min(top for _l, _r, top, _b in edges),
        )
        fits.append(min(MAX_ZOOM, room[0] / max(1e-6, span[0]), room[1] / max(1e-6, span[1])))
    # The largest legal camera at i is bounded by every frame j, including
    # future growth. This checks optimal framing without a layout-specific
    # median coverage threshold.
    for i, scale in enumerate(scales):
        if not drawn[i]["nodes"]:
            assert scale == 1
            continue
        expected = min(fit * CAMERA_RELEASE ** abs(i - j) for j, fit in enumerate(fits))
        assert scale == pytest.approx(expected)

def test_a_program_writing_through_self_does_not_outlive_its_scratch(metta):
    """`Space.copy()` looks like isolation, and through one door it is not.

    `Space.run` resolves `&self` to the space it is called on, so a write made
    that way stays in the copy. `Space.eval` resolves it to the ambient space,
    so the same write made that way lands in the BASE and is still there when
    the copy has gone [measured 2026-09-01]. Every handle onto an engine sees
    that same `&self`, so the next program drawn sees it too: untreated,
    `ch01/01-hello.metta` was drawn holding five `(parent ...)` facts left
    behind by `ch02/04-the-whole-program.metta`.

    The scratch is the AMBIENT space, so both doors resolve `&self` to it and
    the write never reaches the base at all.
    """
    pg.emptied(metta)
    leak = parse_program("!(add-atom &self (pg-isolated-leak a b))")[0]
    with pg.isolated(metta) as scratch:
        scratch.eval(leak)
        # Where the write went, and where it did not.
        assert any("pg-isolated-leak" in str(atom) for atom in scratch.atoms())
        assert not any("pg-isolated-leak" in str(atom) for atom in metta.atoms())

    assert not any("pg-isolated-leak" in str(atom) for atom in metta.atoms())


def test_isolation_puts_back_what_was_there_before(metta):
    """Restoring is not the same as emptying: a program runs against what the
    space already holds, and that has to survive.
    """
    pg.emptied(metta)
    metta.run("(= (pg-kept $x) (+ $x 1))\n(pg-fact 7)")
    # Compared through the canonical reader, because putting a space back
    # renames the machine variables in a stored equation: `$_1` becomes `$_5`
    # and the atom is the same atom.
    def readable():
        return sorted(str(canonical_atom(atom)) for atom in metta.atoms())

    before = readable()
    leak = parse_program("!(add-atom &self (pg-extra 1))")[0]

    with pg.isolated(metta) as scratch:
        scratch.eval(leak)

    assert readable() == before
    # And the equation still fires, so this restored a space rather than a list.
    assert metta.fn["pg-kept"](7).one() == 8
    pg.emptied(metta)


def test_a_space_the_program_bound_does_not_outlive_it_either(metta):
    """A program that binds its own space leaves that space behind too, and the
    next program would then be drawn with a box round something it never said.
    """
    pg.emptied(metta)
    before = set(metta.space_names())

    with pg.isolated(metta) as scratch:
        scratch.run(
            "!(bind! &pg-scratch-space (new-space))\n"
            "!(add-atom &pg-scratch-space (pg-inner 1))"
        )
        assert set(scratch.space_names()) - before, "the program bound nothing"

    assert set(metta.space_names()) - before == set()


def test_a_wide_parallel_call_does_not_give_the_belt_the_whole_stage():
    """The answers must not take more room than the program that made them.

    One lane is 15.5% of the stage, which is what a sequential program costs.
    Six lanes at the full lane height wanted 49.5%, which is half the picture
    spent on the belt [measured 2026-09-01, ai-notes/ai-open-items.md]. Lanes
    are squeezed first, because a shorter lane says the same thing in smaller
    type; only when the type would drop below 8 point are the extra ones left
    out, with a note, exactly as items that scroll off the back already are.
    """
    from mettagrapher.anim import (
        STAGE_HEIGHT,
        TRAY_BUDGET,
        TRAY_ITEM_HEIGHT,
        TRAY_MARGIN,
        TRAY_TEXT_SIZE,
        _tray_view,
    )

    ceiling = TRAY_BUDGET * STAGE_HEIGHT
    for lanes in (1, 2, 3, 4, 5, 6, 8, 12):
        collected = tuple(
            Collected(f"h0#{index}", parse_program("(answer 1)")[0], index, lanes)
            for index in range(lanes)
        )
        tray = _tray_view(collected)
        band = tray["height"] + 2 * TRAY_MARGIN
        assert band <= ceiling + 1e-6, f"{lanes} lanes took {band:.1f} of {ceiling:.1f}"
        font = TRAY_TEXT_SIZE * tray["itemHeight"] / TRAY_ITEM_HEIGHT
        assert font >= 8.0, f"{lanes} lanes drew {font:.1f} point answers"
        assert tray["lanes"] + tray["hiddenLanes"] == lanes, "a lane went missing"
        if tray["hiddenLanes"]:
            assert "lane" in tray["note"]
        # Every answer is still on the belt, whatever happened to its track.
        assert len(tray["items"]) == lanes


def test_one_lane_is_drawn_exactly_as_it_always_was():
    """The squeeze must not touch the common case."""
    from mettagrapher.anim import (
        TRAY_ITEM_HEIGHT,
        TRAY_LANE_HEIGHT,
        _tray_view,
    )

    tray = _tray_view((Collected("h0#0", parse_program("(answer 1)")[0]),))

    assert tray["laneHeight"] == TRAY_LANE_HEIGHT
    assert tray["itemHeight"] == TRAY_ITEM_HEIGHT
    assert tray["fontSize"] == 12.0
    assert tray["note"] == ""


def _hyperpose(metta, ways):
    branches = " ".join(f"(+ {index} {index})" for index in range(1, ways + 1))
    return _drawn(metta, f"!(collapse (hyperpose ({branches})))")


def test_a_fan_splits_the_screen_and_only_while_it_is_fanned(metta):
    """Panes belong to the frame that shows the BRANCHES, and to no other.

    `reduction._parallel_trace_frames` writes one frame holding the branches
    and then one frame per completion, each holding the answers so far. Only
    the first is a fan. Drawing a pane per completion says six things are
    running when what is on screen is two answers.
    """
    drawn = _hyperpose(metta, 6)
    panes = [
        [region for region in frame["regions"] if region["style"] == "parallel"]
        for frame in drawn
    ]

    fanned = [index for index, found in enumerate(panes) if found]
    assert len(fanned) == 1, "more than one frame drew branch panes"
    assert len(panes[fanned[0]]) == 6, "a six way fan drew a different number"
    assert all(
        region["style"] == "space"
        for index, frame in enumerate(drawn)
        if index != fanned[0]
        for region in frame["regions"]
        if region["style"] != "rule"
    )


def test_branches_drawn_alike_get_panes_drawn_alike(metta):
    """Six identical branches must not get six different boxes.

    A branch and the call it came out of shared a placement cell once, so the
    first branch was measured at the size of the whole
    `(collapse (hyperpose ...))` term and its pane came out three times its
    siblings' [measured 2026-09-01]. They are named apart now, and so are the
    answers that follow, which are a third thing again.
    """
    drawn = _hyperpose(metta, 6)
    fan = next(
        frame
        for frame in drawn
        if any(region["style"] == "parallel" for region in frame["regions"])
    )
    panes = [region for region in fan["regions"] if region["style"] == "parallel"]

    assert len({(round(p["width"], 3), round(p["height"], 3)) for p in panes}) == 1

    # And every branch is inside its own pane, at a size worth reading.
    by_cell = {str(p["key"]).split("/")[-1]: p for p in panes}
    checked = 0
    for node in fan["nodes"]:
        box = by_cell.get(node["cell"])
        if box is None:
            continue
        assert box["x"] - 1 <= node["x"] - node["width"] / 2
        assert node["x"] + node["width"] / 2 <= box["x"] + box["width"] + 1
        checked += 1
    assert checked, "no branch was matched to a pane"
    assert min(node["scale"] for node in fan["nodes"]) > 0.5, "drawn too small to read"


def test_a_call_that_answers_nothing_is_drawn_rather_than_refused(metta):
    """No answers is an OUTCOME. A match that finds nothing, and a call whose
    console input never arrives, both reduce to no results; that is `(empty)`
    and it is what the engine reports. Refusing to draw it made
    `ch22.../06-greedy_chess.metta` report "execution failed" for a program
    that ran fine and simply had nothing to say without a terminal.
    """
    with metta.metta.space() as space:
        space.run("(parent tom bob)")
        reduction = pg.reduction_trace(space, parse("(match &self (uncle $x) $x)"))

    assert reduction.answers == ()
    assert reduction.frames[0].kind == "query"
    assert reduction.frames[-1].kind == "answer"
    assert reduction.frames[-1].frontier == ()
    # The label may not claim answers that are not there.
    assert reduction.frames[-1].label == "completed with no answers"


def _trace_refuses(monkeypatch):
    """Make the trace channel refuse, whatever the engine's own bound does.

    Forcing it with `max_events=1` used to work because the engine refused at
    its bound; it now answers the events it recorded up to that point, so a
    bound is no longer a refusal. What is under test here is pettagrapher's
    handling of a channel that cannot supply, not the engine's bound policy,
    so the refusal is made directly.
    """
    def refuse(self, *args, **kwargs):
        raise EngineError("trace refused for the test")

    monkeypatch.setattr(Space, "trace", refuse, raising=True)


def test_evidence_a_channel_cannot_supply_costs_detail_and_not_the_call(
    metta, monkeypatch
):
    """`Space.eval` decides the answers; the trace and the derivation explain
    them. A channel that refuses therefore leaves a boundary drawing plus a
    stated reason, rather than taking the whole call down with it. Before this,
    `ch22.../04-matespace2.metta` answered in 6.6s and was unrenderable because
    its trace exceeded 100000 events in 1.8s.
    """
    with metta.metta.space() as space:
        space.run("(= (double $x) (* 2 $x))")
        _trace_refuses(monkeypatch)
        reduction = pg.reduction_trace(space, parse("(double 21)"))

    assert tuple(map(str, reduction.answers)) == ("42",)
    assert reduction.frames[0].kind == "query"
    assert reduction.frames[-1].kind == "answer"
    assert any(reason.startswith("trace: ") for reason in reduction.missing)


def test_an_evidence_refusal_travels_with_the_program_rather_than_vanishing(
    metta, monkeypatch
):
    """A three-frame drawing of a program that ran for six seconds has to be
    able to say why it is three frames.
    """
    from mettagrapher.anim import program_reduction

    pg.emptied(metta)
    with metta.copy() as scratch:
        _trace_refuses(monkeypatch)
        _frames, _queries, skipped, _boundary = program_reduction(
            scratch, "(= (double $x) (* 2 $x))\n!(double 21)\n"
        )

    assert any("trace: " in note for note in skipped)


def test_the_stage_holds_every_piece_of_furniture_drawn_on_it(metta):
    """A viewer that fits the stage has to see the whole drawing.

    The answer belt runs along the bottom of the stage and each space's box and
    name inside it, so if either could fall outside the reported stage then
    fitting would still crop them and the numbers would say otherwise. This is
    what lets the editor rest on a fit instead of panning.
    """
    from mettagrapher.anim import program_reduction, reduction_graph_frames

    pg.emptied(metta)
    with metta.copy() as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch,
            "(= (double $x) (* 2 $x))\n!(double 21)\n!(double 3)\n",
            max_steps=64,
        )
    drawn = reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)

    trays = [frame.get("tray") for frame in drawn]
    assert any(tray for tray in trays), "this program has to answer to be a test"
    for frame, tray in zip(drawn, trays, strict=True):
        stage = frame["stage"]
        camera = frame["viewport"]
        for region in frame.get("regions", ()):
            left = camera["panX"] + camera["scale"] * region["x"]
            top = camera["panY"] + camera["scale"] * region["y"]
            assert left >= -1e-6
            assert top >= -1e-6
            assert left + camera["scale"] * region["width"] <= stage["width"] + 1e-6
            assert top + camera["scale"] * region["height"] <= stage["height"] + 1e-6
        if not tray:
            continue
        assert tray["x"] >= 0
        assert tray["y"] + tray["height"] <= stage["height"] + 1e-6
        assert tray["x"] + tray["width"] <= stage["width"] + 1e-6


def test_a_binding_lands_only_in_the_call_that_is_reducing(metta):
    """If a value is arriving in a hole, that hole is part of what is happening.

    Every node whose text matched the variable used to be a destination, so a
    program whose equations share variable names fired a token into each of
    them -- including the stored equations, which are drawn RECEDED precisely
    because they are not the call being reduced. On
    `ch05/06-specializecyclic.metta`, whose five equations all bind `$a` and
    `$b`, 79 of 100 tokens flew into a receded equation.
    """
    from mettagrapher.anim import (
        _active_slots,
        _firing_slots,
        program_reduction,
        reduction_graph_frames,
    )

    source = "\n".join(
        [
            "(= (g1 $a $b) (if (== $b 0) done (g2 $a $b)))",
            "(= (g2 $a $b) (g1 $a (- $b 1)))",
            "(= (g3 $a $b) ($a $b))",
            "!(g1 + 1)",
        ]
    )
    pg.emptied(metta)
    with metta.copy() as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch, source, max_steps=64
        )
    drawn = reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)
    firing = _firing_slots(frames)

    carried = 0
    for semantic, frame in zip(frames, drawn, strict=True):
        records = frame.get("substitutions") or []
        if not records:
            continue
        by_key = {node["key"]: node for node in frame["nodes"]}
        active = _active_slots(semantic)
        # The stored equations are on screen and spell the same variables.
        assert any(
            str(node.get("slot") or "") not in firing
            and str(node.get("text") or "").startswith("$")
            for node in frame["nodes"]
        ), "the receded equations have to be on screen for this to prove anything"
        for record in records:
            carried += 1
            slot = str((by_key.get(record["targetKey"]) or {}).get("slot") or "")
            assert slot in active, (
                f"{record['variable']} landed in {slot!r}, which is not the "
                f"call being reduced ({sorted(active)})"
            )
    assert carried, "this program has to carry bindings to be a test"


def test_the_call_stays_on_screen_while_its_values_move(metta):
    """The origin of every arrow is a node of the frame that draws it.

    The equation used to be drawn in the call's own place, which erased the
    call for exactly the three frames whose subject is where its values went:
    the token appeared at a coordinate that had held the argument two frames
    earlier and by then held nothing. 582 of the corpus's 720 arrows started
    that way, in neither the frame that drew them nor the frame before
    [measured 2026-09-02, ai-tmp/sweep_gone.py].
    """
    from mettagrapher.anim import program_reduction, reduction_graph_frames

    source = "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)"
    pg.emptied(metta)
    with metta.copy() as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch, source, max_steps=64
        )
    drawn = reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)

    carried = 0
    for index, (semantic, frame) in enumerate(zip(frames, drawn, strict=True)):
        records = frame.get("substitutions") or []
        if not records:
            continue
        here = {node["key"]: node for node in frame["nodes"]}
        # The token's SOURCE phase is drawn on the frame before, so the origin
        # has to be that frame's node in that frame's place too.
        earlier = {node["key"]: node for node in drawn[index - 1]["nodes"]}
        assert index > 0
        for record in records:
            carried += 1
            where = (record["originX"], record["originY"])
            for nodes, when in ((here, "this frame"), (earlier, "the frame before")):
                node = nodes.get(record["sourceKey"])
                assert node is not None, (
                    f"{record['value']} leaves {record['sourceKey']}, which is "
                    f"not drawn in {when}"
                )
                assert (node["x"], node["y"]) == where
                # The FIRST hop of a value leaves the node in the call that
                # holds it. Every hop after that leaves the hole the hop before
                # it filled, which is drawn as the variable it still is -- the
                # instance is unbound until the bind step -- with the value that
                # just landed sitting on it. That is what makes the value read
                # as propagating down the equation rather than appearing in
                # every hole at once [reported 2026-09-06].
                assert node["text"] in (record["value"], record["variable"])
    assert carried, "this program has to carry bindings to be a test"


def test_a_nested_call_binds_from_its_own_argument(metta):
    """A binding's position is where its value sits in the term ON SCREEN.

    `(fact 2)` inside `(* 3 (fact 2))` binds `$n` to the 2 at [2, 1]. The match
    records [1], which is where the value sits in the CALL, so the enclosing
    term's own path to that call has to be prefixed or the arrow leaves the 3.
    """
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        reduction = pg.reduction_trace(space, parse("(fact 3)"))

    depths = {
        str(frame.frontier[0]): frame.matches[0].bindings[0]
        for frame in reduction.frames
        if frame.kind == "substitute"
    }
    assert depths["(fact 3)"] == ("a", parse("3"), (1,))
    assert depths["(* 3 (fact 2))"] == ("a", parse("2"), (2, 1))
    assert depths["(* 3 (* 2 (fact 1)))"] == ("a", parse("1"), (2, 2, 1))
    assert depths["(* 3 (* 2 (* 1 (fact 0))))"] == ("a", parse("0"), (2, 2, 2, 1))


def test_two_equations_matching_one_call_keep_their_bindings_apart(metta):
    """Each context belongs to ONE instance, so it fills only that one's holes.

    `(pick 5)` matches two equations at once and both are drawn. A flat list of
    contexts with one set of destination cells would fire each context into
    every hole on screen, so the same value would arrive twice in each
    equation.
    """
    with metta.metta.space() as space:
        space.run("(= (pick $x) (left $x))\n(= (pick $y) (right $y))")
        payload = reduction_payload(pg.reduction_trace(space, S.pick(5)))

    event = next(event for event in payload["events"] if event["substitutions"])
    assert [group["from"] for group in event["substitutions"]] == ["h0", "h0"]
    assert [group["into"] for group in event["substitutions"]] == ["h0~m0", "h0~m1"]

    frame = next(frame for frame in payload["frames"] if frame["substitutions"])
    into = {}
    for record in frame["substitutions"]:
        into.setdefault(record["targetKey"].split(".", 1)[0], set()).add(
            record["targetKey"]
        )
    assert sorted(into) == ["h0~m0", "h0~m1"]
    # Two holes in each, and the value reaches each hole once.
    assert [len(keys) for keys in into.values()] == [2, 2]
    assert len(frame["substitutions"]) == 4


def test_a_public_trace_binding_with_no_equation_draws_no_arrow():
    """No fallback. A call that binds its own variable has no source on screen.

    The public trace reports `(foo $a)` entering and `(foo 3)` leaving: the 3
    was produced INSIDE the call rather than taken from a term beside it, and
    there is no equation on screen for it to arrive in. The hole filling
    between those two frames is the whole of what happened, and an arrow would
    have to invent both ends.
    """
    from dataclasses import dataclass

    from mettagrapher.anim import binding_groups
    from mettagrapher.reduction import _trace_frames

    @dataclass(frozen=True)
    class Event:
        depth: int
        kind: str
        term: Atom
        answer: Atom | None = None

    frames = _trace_frames(
        [
            Event(1, "call", parse("(foo $a)")),
            Event(1, "exit", parse("(foo 3)"), parse("True")),
        ],
        include_success=True,
        include_failed=False,
    )

    assert [frame.kind for frame in frames] == ["query", "substitute", "bind", "reduce"]
    assert [tuple(map(str, frame.frontier)) for frame in frames] == [
        ("(foo $a)",),
        ("(foo $a)",),
        ("(foo 3)",),
        ("True",),
    ]
    for frame in frames:
        assert frame.matches == ()
        assert binding_groups(frame) == ()


def test_a_bound_value_and_its_line_stay_solid_while_the_token_leaves(metta):
    """A call keeps its own argument while the value flies out of it.

    A node hands off INTO the token on the beat the token appears, and used to
    be held unavailable on the next beat as well -- so on the transfer beat the
    call's own argument entered from nothing, and the edge holding it faded in
    with it. `(h (justdata haha 30) 40)` blinked both of its values and both of
    their lines off and back on every time it bound [reported 2026-09-02].
    """
    from mettagrapher.anim import program_reduction, reduction_graph_frames
    from mettagrapher.frames import interpolate, prepare_frame

    source = (
        "(= (h (justdata haha $a) $b) (+ $a $b))\n!(h (justdata haha 30) 40)"
    )
    pg.emptied(metta)
    with metta.copy() as scratch:
        frames, _queries, _skipped, _boundary = program_reduction(
            scratch, source, max_steps=64
        )
    drawn = reduction_graph_frames(frames, DEFAULT_SUBSTITUTION_MOTION)
    transfer = next(
        index
        for index, frame in enumerate(frames)
        if frame.kind == "substitute"
    )
    prepared = [prepare_frame(frame) for frame in drawn]
    settled = len(
        [edge for edge in prepared[transfer]["edges"] if edge.get("colorA")]
    )
    assert settled, "this program has to draw edges for the test to prove anything"

    for amount in (0.0, 0.1, 0.25, 0.5, 0.75, 1.0):
        between = interpolate(
            prepared[transfer - 1],
            prepared[transfer],
            amount,
            DEFAULT_SUBSTITUTION_MOTION,
        )
        solid = [edge for edge in between["edges"] if edge["opacity"] > 0.99]
        assert len(solid) == settled, (
            f"at {amount} only {len(solid)} of {settled} lines are solid"
        )


def test_a_let_shows_the_pattern_taking_the_value(metta):
    """A binder matches a pattern against a value and hands the body what it
    bound, which is the shape of an equation firing and is drawn the same way.

    The engine's own binder does the matching, so PeTTa's list patterns bind
    here too. Where each value SAT is a separate claim: unification is
    positional and cons matching is not, and `$Tail` is a term that sits
    nowhere in `(1 2 3 4 5 6)` at all, so the values are drawn landing without
    an arrow saying where they came from.
    """
    with metta.metta.space() as space:
        reduction = pg.reduction_trace(
            space, parse("(let (cons $Head $Tail) (1 2 3 4 5 6) ($Head $Tail))")
        )

    assert tuple(map(str, reduction.answers)) == ("(1 (2 3 4 5 6))",)
    kinds = [frame.kind for frame in reduction.frames]
    assert kinds[:3] == ["query", "rule", "bind"]
    assert [str(match.atom) for match in reduction.frames[1].matches] == [
        "(cons $Head $Tail)"
    ]
    assert [str(match.atom) for match in reduction.frames[2].matches] == [
        "(cons 1 (2 3 4 5 6))"
    ]
    assert all(not match.bindings for match in reduction.frames[2].matches)


def test_a_let_over_a_structural_pattern_still_routes_its_values(metta):
    """The positions are stated exactly when the correspondence is positional."""
    with metta.metta.space() as space:
        reduction = pg.reduction_trace(
            space, parse("(let (pair $a $b) (pair 1 2) ($b $a))")
        )

    assert tuple(map(str, reduction.answers)) == ("(2 1)",)
    moving = [frame for frame in reduction.frames if frame.kind == "substitute"]
    assert [
        (name, str(value), path)
        for frame in moving
        for match in frame.matches
        for name, value, path in match.bindings
    ] == [("a", "1", (2, 1)), ("b", "2", (2, 2))]


def test_a_cons_headed_equation_is_drawn_firing(metta):
    """The stored equations of a head are read by SHAPE, so a pattern PeTTa
    matches and the host unifier cannot still arrives.

    Asking the space for `(= (len (1 2 3)) $body)` -- the obvious query --
    answers nothing for `(= (len (cons $Head $Tail)) ...)`, because the stored
    `=` atom does not unify with the call structurally even though the engine
    fires it. Asking for `(= (len $argument) $body)` answers every `len`
    equation with its own pattern, and the engine's binder aligns it.
    """
    with metta.metta.space() as space:
        space.run(
            "(= (len ()) 0)\n"
            "(= (len (cons $Head $Tail)) (let $N0 (len $Tail) (+ $N0 1)))"
        )
        reduction = pg.reduction_trace(space, parse("(len (1 2 3))"))

    assert tuple(map(str, reduction.answers)) == ("3",)
    fired = [
        str(match.atom)
        for frame in reduction.frames
        if frame.kind == "rule"
        for match in frame.matches
    ]
    assert "(= (len (cons $a $b)) (let $c (len $b) (+ $c 1)))" in fired
    # And the destructuring itself: the pattern materialises over the tuple,
    # once per level, which is the whole of what the recursion does.
    bound = [
        str(canonical_atom(match.atom))
        for frame in reduction.frames
        if frame.kind == "bind"
        for match in frame.matches
    ]
    assert [text for text in bound if text.startswith("(=")] == [
        "(= (len (cons 1 (2 3))) (let $_0 (len (2 3)) (+ $_0 1)))",
        "(= (len (cons 2 (3))) (let $_0 (len (3)) (+ $_0 1)))",
        "(= (len (cons 3 ())) (let $_0 (len ()) (+ $_0 1)))",
    ]


def test_a_public_trace_call_is_drawn_inside_the_calls_it_is_nested_in(metta):
    """PeTTa's trace carries a nesting DEPTH and no enclosing term, so what a
    nested call can be drawn as is one of the calls that are open at that
    moment. Drawing each event alone put a whole recursion through one
    unconnected node.
    """
    from mettagrapher.reduction import _trace_frames

    events = [
        TraceEvent(0, "call", parse("(top)"), None),
        TraceEvent(1, "call", parse("(fib 2)"), None),
        TraceEvent(2, "call", parse("(fib 1)"), None),
        TraceEvent(2, "exit", parse("(fib 1)"), parse("1")),
        TraceEvent(1, "exit", parse("(fib 2)"), parse("1")),
        TraceEvent(0, "exit", parse("(top)"), parse("1")),
    ]
    frames = _trace_frames(events, include_success=True, include_failed=False)

    assert [tuple(map(str, frame.frontier)) for frame in frames] == [
        ("(fib 2)",),
        ("(fib 2)", "(fib 1)"),
        ("(fib 2)", "1"),
        ("1",),
    ]


def test_widened_alternatives_are_named_apart(metta):
    """Two answers of one call are two heads, and two heads sharing a cell are
    one node: `(coin)` widening to `Heads` and `Tails` gave both the cell `h2`
    and drew them as the same node key, so one answer was not on screen.
    """
    from mettagrapher.anim import frames_in_program

    with metta.metta.space() as space:
        space.run("(= (coin) Heads)\n(= (coin) Tails)")
        reduction = pg.reduction_trace(space, S.coin())

    composed = frames_in_program(reduction.frames, [], [], "h0", [], {})
    final = composed[-1]
    assert tuple(map(str, final.frontier)) == ("Heads", "Tails")
    assert final.slots == ("h0", "h0~1")


def test_the_equation_being_matched_is_drawn_in_a_box_of_its_own(metta):
    """A space and a fan are memberships; the rule firing is not one of them.

    The equation drawn beside a call is the one thing on screen that is not
    part of the program's own data, so it gets a box of its own, solid where
    the other two are dashed, and it is there for exactly the frames the match
    is. A box holding nothing is not drawn at all: left at the room it was
    allocated, the rule's box was an empty outline 299x321 on the frame before
    the rule arrived.
    """
    from mettagrapher.anim import frames_payload, program_reduction
    from mettagrapher.settings import DEFAULT_GRAPHER_SETTINGS as bounds

    pg.emptied(metta)
    with pg.isolated(metta) as scratch:
        frames, _queries, _skipped, boundary = program_reduction(
            scratch,
            "(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))\n!(fact 3)",
            bounds=lambda: (
                bounds.max_steps,
                bounds.show_pruned,
                bounds.max_events,
                bounds.max_inferences,
            ),
        )
    payload = frames_payload(frames, settings=bounds, synthetic_boundary=boundary)

    styles = [
        {str(region["key"]): str(region["style"]) for region in frame["regions"]}
        for frame in payload["frames"]
    ]
    matching = [
        index
        for index, frame in enumerate(frames)
        if any(match for match in frame.matches)
    ]
    assert matching, "the run has to match something for this to prove anything"
    for index, drawn in enumerate(styles):
        rule = [key for key, style in drawn.items() if style == "rule"]
        assert rule == (["rule:h1"] if index in matching else []), index
    assert all("space:&self" in drawn for drawn in styles)
