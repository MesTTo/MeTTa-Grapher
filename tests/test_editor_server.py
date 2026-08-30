"""Purpose: drive the real localhost bridge through HTTP and verify PeTTa
evaluation, traces, scratch isolation, directive watching, and error paths.
Guarantees: explicit queries execute in source order, Space.copy() retains base
equations, and the directive standing query exists only for the server lifetime.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import json
from contextlib import contextmanager
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest
from metta import parse

import pettagrapher as pg


def _post(server, path, body, *, content_type="application/json"):
    request = Request(
        server.url + path,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": content_type},
        method="POST",
    )
    with urlopen(request, timeout=30) as response:
        return response.status, json.load(response)


@contextmanager
def _directive_space(metta, name):
    space = metta.metta.space(name)
    space.clear()
    try:
        yield space
    finally:
        space.drop()


def test_serve_drives_real_evaluate_trace_and_directive_routes(metta):
    name = "&pettagrapher_server_test"
    source = "(= (pg-double $x) (+ $x $x))\n(pg-double 4)"
    with _directive_space(metta, name) as directives, pg.serve(
        metta,
        source,
        configuration_space=name,
        autoplay=False,
        loop=True,
    ) as server:
        with urlopen(server.url + "/", timeout=30) as response:
            page = response.read().decode("utf-8")
            assert response.status == 200
            assert '"apiBase":""' in page
        assert _post(server, "/api/evaluate", {"source": source}) == (
            200,
            {
                "answers": ["8"],
                "groups": [["8"]],
                "queries": ["(pg-double 4)"],
            },
        )
        _, traced = _post(server, "/api/trace", {"source": source})
        assert traced["query"] == "(pg-double 4)"
        assert traced["syntheticBoundary"] is False
        assert traced["trace"]["autoplay"] is False
        assert traced["trace"]["loop"] is True
        assert traced["trace"]["events"][-1]["answer"] == ["8"]
        assert [event["kind"] for event in traced["trace"]["events"][:4]] == [
            "query",
            "rule",
            "substitute",
            "bind",
        ]

        directives.add(
            parse("(color pg-double red)"),
            parse("(highlight pg-double)"),
            parse("(size pg-double -9)"),
        )
        _, watched = _post(server, "/api/directives", {})
        assert watched["directives"] == [
            "(color pg-double red)",
            "(highlight pg-double)",
            "(size pg-double -9)",
        ]
        assert len(watched["version"]) == 64
        directives.remove(parse("(highlight pg-double)"))
        _, removed = _post(server, "/api/directives", {})
        assert removed["directives"] == [
            "(color pg-double red)",
            "(size pg-double -9)",
        ]
        assert removed["version"] != watched["version"]


def test_serve_synthesizes_only_the_unobservable_builtin_boundary(metta):
    name = "&pettagrapher_builtin_trace_test"
    with _directive_space(metta, name), pg.serve(
        metta, "(+ 1 2)", configuration_space=name
    ) as server:
        _, traced = _post(server, "/api/trace", {"source": "(+ 1 2)"})
    assert traced["syntheticBoundary"] is True
    assert [event["kind"] for event in traced["trace"]["events"]] == [
        "query",
        "answer",
    ]
    assert traced["trace"]["events"][-1]["answer"] == ["3"]


def test_serve_can_include_failed_nondeterministic_branches(metta):
    name = "&pettagrapher_pruned_trace_test"
    source = (
        "(= (pg-choose) (superpose ((pg-dead) live)))\n"
        "(= (pg-dead) (empty))\n"
        "(pg-choose)"
    )
    with _directive_space(metta, name), pg.serve(
        metta,
        source,
            configuration_space=name,
        show_pruned=True,
        max_events=1_000,
    ) as server:
        _, traced = _post(server, "/api/trace", {"source": source})

    assert any(event["kind"] == "prune" for event in traced["trace"]["events"])
    assert traced["trace"]["events"][-1]["answer"] == ["live"]


def test_evaluate_runs_every_non_definition_head_and_trace_uses_the_last(metta):
    name = "&pettagrapher_multiple_queries_test"
    source = "(= (pg-next $x) (+ $x 1))\n(pg-next 1)\n(pg-next 4)"
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        _, evaluated = _post(server, "/api/evaluate", {"source": source})
        _, traced = _post(server, "/api/trace", {"source": source})
    assert evaluated == {
        "answers": ["2", "5"],
        "groups": [["2"], ["5"]],
        "queries": ["(pg-next 1)", "(pg-next 4)"],
    }
    assert traced["query"] == "(pg-next 4)"


def test_explicit_queries_execute_in_source_order(metta):
    name = "&pettagrapher_ordered_queries_test"
    source = (
        "(= (pg-ordered) first)\n"
        "!(pg-ordered)\n"
        "(= (pg-ordered) second)\n"
        "!(pg-ordered)"
    )
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        _, evaluated = _post(server, "/api/evaluate", {"source": source})
    assert evaluated["queries"] == ["(pg-ordered)", "(pg-ordered)"]
    assert evaluated["groups"] == [["first"], ["first", "second"]]


def test_evaluation_uses_a_discarded_scratch_space(metta):
    name = "&pettagrapher_scratch_test"
    stored_before = [str(atom) for atom in metta]
    source = "(= (pg-temporary) 17)\n(pg-temporary)"
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        assert _post(server, "/api/evaluate", {"source": source})[1]["answers"] == ["17"]
    assert [str(atom) for atom in metta] == stored_before


def test_scratch_copy_keeps_base_equations(metta):
    name = "&pettagrapher_copy_test"
    with metta.copy() as base:
        base.run("(= (pg-base-double $x) (+ $x $x))")
        with _directive_space(metta, name), pg.serve(
            base, "!(pg-base-double 6)", configuration_space=name
        ) as server:
            _, evaluated = _post(
                server,
                "/api/evaluate",
                {"source": "!(pg-base-double 6)"},
            )
    assert evaluated["answers"] == ["12"]


def test_visual_mappers_evaluate_each_node_in_a_discarded_petta_copy(metta):
    name = "&pettagrapher_mapper_test"
    source = "(= (pg-score 1) 10)\n(= (pg-score 2) 30)\n(pair 1 2)"
    stored_before = [str(atom) for atom in metta]
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        _, mapped = _post(
            server,
            "/api/map",
            {
                "source": source,
                "functions": ["pg-score", "(pg-missing-function)"],
                "nodes": ["1", "2", "unknown"],
            },
        )
    assert mapped == {"values": [[10.0, 30.0, None], [None, None, None]]}
    assert [str(atom) for atom in metta] == stored_before


def test_directive_subscription_is_cancelled_with_the_server(metta):
    name = "&pettagrapher_subscription_test"

    def reflected():
        return [
            str(atom)
            for atom in metta.metta.space("&metta")
            if str(atom).startswith(f"(subscription {name} ")
        ]

    with _directive_space(metta, name):
        assert reflected() == []
        with pg.serve(metta, "(f 1)", configuration_space=name):
            assert len(reflected()) == 1
        assert reflected() == []


def test_configuration_equations_update_future_traces_and_explicit_options_win(metta):
    name = "&pettagrapher_live_settings_test"
    first = parse("(= (setting animation morph-ms) 700)")
    second = parse("(= (setting animation morph-ms) 900)")
    with _directive_space(metta, name) as configuration:
        configuration.add(first, parse("(= (setting editor view) blocks)"))
        with pg.serve(
            metta,
            "(+ 1 2)",
            configuration_space=name,
            morph_ms=333,
        ) as server:
            _, initial = _post(server, "/api/directives", {})
            assert initial["settings"]["editor"]["view"] == "blocks"
            assert initial["settings"]["animation"]["morphMs"] == 333
            _, traced = _post(server, "/api/trace", {"source": "(+ 1 2)"})
            assert traced["trace"]["duration"] == 333

            configuration.remove(first)
            configuration.add(second)
            _, changed = _post(server, "/api/directives", {})
            assert changed["version"] != initial["version"]
            assert changed["settings"]["animation"]["morphMs"] == 333
            _, retraced = _post(server, "/api/trace", {"source": "(+ 1 2)"})
            assert retraced["trace"]["duration"] == 333

        with pg.serve(
            metta,
            "(+ 1 2)",
            configuration_space=name,
        ) as server:
            _, inherited = _post(server, "/api/trace", {"source": "(+ 1 2)"})
            assert inherited["trace"]["duration"] == 900


def test_invalid_initial_directive_cancels_subscription_before_serve_fails(metta):
    name = "&pettagrapher_invalid_initial_directive_test"

    def reflected():
        return any(
            str(atom).startswith(f"(subscription {name} ")
            for atom in metta.metta.space("&metta")
        )

    with _directive_space(metta, name) as directives:
        directives.add(parse("(unsupported target)"))
        with pytest.raises(ValueError, match="not a supported grapher directive"):
            pg.serve(metta, "(f 1)", configuration_space=name)
        assert reflected() is False


@pytest.mark.parametrize(
    ("path", "body", "message"),
    [
        ("/api/evaluate", {}, "require only the source field"),
        ("/api/trace", {"source": ""}, "at least one top-level"),
        ("/api/directives", {"source": "x"}, "empty JSON object"),
        ("/api/map", {"source": "x"}, "source, functions, and nodes"),
    ],
)
def test_serve_surfaces_invalid_requests(metta, path, body, message):
    name = "&pettagrapher_request_test"
    with _directive_space(metta, name), pg.serve(
        metta, "(f 1)", configuration_space=name
    ) as server:
        with pytest.raises(HTTPError) as refusal:
            _post(server, path, body)
        error = json.loads(refusal.value.read().decode("utf-8"))["error"]
        refusal.value.close()
    assert message in error


def test_serve_rejects_non_loopback_hosts(metta):
    with pytest.raises(ValueError, match="127.0.0.1 or localhost"):
        pg.serve(metta, "(f 1)", host="0.0.0.0")
