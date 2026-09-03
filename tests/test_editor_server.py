"""Purpose: drive the real localhost bridge through HTTP and verify PeTTa
evaluation, traces, scratch isolation, directive watching, and error paths.
Guarantees: explicit queries execute in source order, Space.copy() retains base
equations, and the directive standing query exists only for the server lifetime.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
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
    # The last beat is the call coming off the line into the answer belt, which
    # is a frame the reduction does not have and the presentation does.
    assert [event["kind"] for event in traced["trace"]["events"]] == [
        "query",
        "answer",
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


def test_play_runs_the_whole_program_one_call_after_another(metta):
    """A program is a sequence of calls, and Play runs it.

    Each call reduces in turn, in source order, and the answer it settles on
    comes off the line into the belt, so the last frame holds every answer the
    program produced, in the order it produced them. Animating only the last
    call showed an eighth of what PeTTa's own corpus computes.
    """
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
    assert traced["query"] == "(pg-next 1), (pg-next 4)"
    frames = traced["trace"]["frames"]
    belts = [frame.get("tray") for frame in frames]
    assert belts[0] is None, "nothing has answered yet, so there is no belt"
    assert [item["text"] for item in belts[-1]["items"]] == ["2", "5"]
    assert belts[-1]["lanes"] == 1
    # The program empties of CALLS as they come off the line. What is left is
    # the SPACE they ran in, which is where the equation lives.
    last = {str(node.get("slot", "")) for node in frames[-1]["nodes"]}
    assert last, "the space is not drawn"
    assert all(slot.startswith("s") for slot in last), "a call is still standing"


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


def _corpus(root):
    sources = root / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch01" / "double.metta").write_text(
        "(= (pg-double $x) (+ $x $x))\n!(test (pg-double 4) 8)\n!(pg-double 5)\n",
        encoding="utf-8",
    )
    (sources / "ch01" / "only-defines.metta").write_text(
        "(= (pg-unused $x) $x)\n", encoding="utf-8"
    )
    return sources


def test_serve_browses_a_corpus_and_opens_one_program_in_the_editor(metta, tmp_path):
    """The gallery IS the editor: the page carries the index, and a program's
    source arrives on demand so a large corpus is not a large page.
    """
    name = "&pettagrapher_corpus_test"
    with _directive_space(metta, name), pg.serve(
        metta, "(f 1)", configuration_space=name, examples=_corpus(tmp_path)
    ) as server:
        with urlopen(server.url + "/", timeout=30) as response:
            page = response.read().decode("utf-8")
        index = json.loads(
            page.split('<script id="pe-data" type="application/json">')[1]
            .split("</script>")[0]
        )["examples"]
        assert [entry["slug"] for entry in index] == [
            "ch01/double.metta",
            "ch01/only-defines.metta",
        ]
        assert index[0]["heads"] == 2
        assert index[1]["heads"] == 0
        assert "only defines" in index[1]["refusal"]
        # The source is NOT in the index; the page fetches it when opened.
        assert "pg-double" not in json.dumps(index)

        status, answer = _post(
            server, "/api/example", {"slug": "ch01/double.metta"}
        )
        assert status == 200
        assert answer["source"].startswith("(= (pg-double $x)")
        # The heads listed are the computations the assertions are about.
        assert answer["heads"] == ["(pg-double 4)", "(pg-double 5)"]

        with pytest.raises(HTTPError) as refusal:
            _post(server, "/api/example", {"slug": "ch01/absent.metta"})
        error = json.loads(refusal.value.read().decode("utf-8"))["error"]
        refusal.value.close()
        assert "no example named" in error


def test_a_trace_animates_the_head_it_is_asked_for(metta, tmp_path):
    """A program holds as many heads as it has `!` lines, and PeTTa's corpus
    averages seven. Naming the head is how a browser walks all of them; leaving
    it out keeps the editor's own meaning, which is the last.
    """
    name = "&pettagrapher_head_test"
    source = "(= (pg-double $x) (+ $x $x))\n!(test (pg-double 4) 8)\n!(pg-double 5)\n"
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        _status, first = _post(server, "/api/trace", {"source": source, "head": 0})
        _status, whole = _post(server, "/api/trace", {"source": source})
        # Naming a head animates that call alone; leaving it out runs the
        # program, which is every call in source order.
        assert first["query"] == "(pg-double 4)"
        assert whole["query"] == "(pg-double 4), (pg-double 5)"

        with pytest.raises(HTTPError) as refusal:
            _post(server, "/api/trace", {"source": source, "head": 9})
        error = json.loads(refusal.value.read().decode("utf-8"))["error"]
        refusal.value.close()
        assert "head 9 is out of range" in error


def test_a_served_example_imports_its_neighbours(metta, tmp_path):
    """The slug says which file the buffer came from, and its imports need it.

    A program reaches the server as TEXT, and text has no directory, so a
    relative `import!` would otherwise resolve against wherever the server was
    started. Four of PeTTa's own example programs refuse for exactly that.
    """
    (tmp_path / "neighbour.metta").write_text("(= (borrowed) 7)\n", encoding="utf-8")
    program = tmp_path / "uses-neighbour.metta"
    program.write_text("!(import! &self neighbour)\n!(borrowed)\n", encoding="utf-8")
    source = program.read_text(encoding="utf-8")

    name = "&pettagrapher_example_import_test"
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name, examples=tmp_path
    ) as server:
        # Without the slug the import has nowhere to resolve against, every
        # head of this program depends on it, and a program with no head left
        # is a refusal rather than an empty drawing.
        with pytest.raises(HTTPError) as refusal:
            _post(server, "/api/trace", {"source": source})
        reason = json.loads(refusal.value.read().decode("utf-8"))["error"]
        refusal.value.close()
        assert "import" in reason, reason

        _status, with_slug = _post(
            server, "/api/trace", {"source": source, "slug": "uses-neighbour.metta"}
        )

    assert with_slug["trace"]["frames"]
    assert with_slug["query"] == "(import! &self neighbour), (borrowed)"


def test_a_trace_slug_the_corpus_does_not_hold_is_not_an_error(metta):
    """An unknown slug leaves the engine's own default, which is what a buffer
    nobody opened from the corpus should get anyway."""
    name = "&pettagrapher_unknown_slug_test"
    source = "(= (pg-halve $x) (/ $x 2))\n!(pg-halve 8)\n"
    with _directive_space(metta, name), pg.serve(
        metta, source, configuration_space=name
    ) as server:
        _status, answer = _post(
            server, "/api/trace", {"source": source, "slug": "no/such/program.metta"}
        )
    assert answer["query"] == "(pg-halve 8)"


def test_an_earlier_line_that_raises_is_reported_rather_than_fatal(metta):
    """A whole chapter of PeTTa's corpus is about refusals, and a program whose
    third check deliberately fails is still a program whose last head is worth
    watching. The failure is answered beside the trace, not swallowed.
    """
    name = "&pettagrapher_skipped_test"
    # An unknown head is an ordinary unevaluated MeTTa value, not a failure,
    # so the line that raises has to genuinely raise: comparing an unbound
    # variable is a refusal the engine states.
    source = (
        "(= (pg-triple $x) (* 3 $x))\n"
        "!(> $pg-unbound 0)\n"
        "!(pg-triple 5)\n"
    )
    with _directive_space(metta, name), pg.serve(
        metta, "(f 1)", configuration_space=name
    ) as server:
        _status, answer = _post(server, "/api/trace", {"source": source})

    assert answer["query"] == "(> $pg-unbound 0), (pg-triple 5)"
    assert len(answer["skipped"]) == 1
    assert "sufficiently instantiated" in answer["skipped"][0]
    # The refusing call still came off the line, and the one after it ran.
    assert answer["trace"]["events"][-1]["answer"] == ["15"]


def test_one_engine_call_inside_a_request_cannot_run_forever(metta, tmp_path):
    """A corpus holds programs that do not terminate, and browsing one of them
    must cost that request rather than the server. The worker runs inside the
    shared SWI runtime and cannot be interrupted from outside, so the bound has
    to be the engine's own.
    """
    name = "&pettagrapher_bound_test"
    source = "(= (pg-spin $n) (pg-spin (+ $n 1)))\n!(pg-spin 0)\n"
    with _directive_space(metta, name), pg.serve(
        metta, "(f 1)", configuration_space=name, call_seconds=2.0
    ) as server:
        with pytest.raises(HTTPError) as refusal:
            _post(server, "/api/trace", {"source": source})
        refusal.value.close()
        # The server is still answering, which is the whole point of the bound.
        assert _post(server, "/api/evaluate", {"source": "!(+ 1 2)"})[0] == 200


def test_a_program_writing_through_self_does_not_reach_the_next_request(metta):
    """One request's writes must not be in the next request's picture.

    `Space.copy()` clones the atoms into an anonymous space but does not
    rebind `&self`, so a term evaluated in the scratch still resolves `&self`
    to the engine's ambient space: the write lands in the BASE and outlives
    the request. Every handle onto an engine sees that same `&self`, so the
    next program drawn sees it too. `ch01/01-hello.metta` was drawn holding
    five `(parent ...)` facts left behind by `ch02/04-the-whole-program.metta`
    [measured 2026-09-01, ai-tmp/probe_leak.py].

    `reduction.isolated` runs a program in a space CONTEXT of its own, which
    is the door that rebinds `&self`, so the write lands where the reader is
    looking and the base is never touched. The request also SEES its own
    write: `(space-atom-count &self)` counts the atom the line before it added,
    which is what PeTTa's own `ch02/01-facts.metta` asserts and what the
    drawing was getting wrong in the other direction.
    """
    with metta.metta.space() as base:
        source = "!(add-atom &self (pg-leak tom bob))\n!(space-atom-count &self)"
        first = _evaluate_through(base, source)
        second = _evaluate_through(base, source)
        left_behind = [atom for atom in base.atoms() if "pg-leak" in str(atom)]

    try:
        assert first["answers"][0] == "True"
        assert first["answers"][1] == "1", "the request cannot see its own write"
        assert first["answers"][1] == second["answers"][1], (
            "the second request saw the first request's write"
        )
        assert left_behind == []
        assert not any("pg-leak" in str(atom) for atom in metta.atoms())
    finally:
        # If the isolation ever regresses, do not leave the atom behind for
        # every other test in this file to trip over.
        for atom in [atom for atom in metta.atoms() if "pg-leak" in str(atom)]:
            metta.remove(atom)


def _evaluate_through(base, source):
    from pettagrapher.server import _evaluate

    return _evaluate(base, source, "&mettagrapher")


def test_serve_rejects_non_loopback_hosts(metta):
    with pytest.raises(ValueError, match="127.0.0.1 or localhost"):
        pg.serve(metta, "(f 1)", host="0.0.0.0")
