"""Purpose: drive the real localhost bridge through HTTP and verify PeTTa
evaluation, traces, scratch isolation, directive watching, and error paths.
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
        directive_space=name,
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
        assert traced["trace"]["events"][-1]["answer"] == "8"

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


def test_serve_synthesizes_only_the_unobservable_builtin_boundary(metta):
    name = "&pettagrapher_builtin_trace_test"
    with _directive_space(metta, name), pg.serve(
        metta, "(+ 1 2)", directive_space=name
    ) as server:
        _, traced = _post(server, "/api/trace", {"source": "(+ 1 2)"})
    assert traced["syntheticBoundary"] is True
    assert [event["kind"] for event in traced["trace"]["events"]] == ["call", "exit"]
    assert traced["trace"]["events"][-1]["answer"] == "3"


def test_evaluate_runs_every_non_definition_head_and_trace_uses_the_last(metta):
    name = "&pettagrapher_multiple_queries_test"
    source = "(= (pg-next $x) (+ $x 1))\n(pg-next 1)\n(pg-next 4)"
    with _directive_space(metta, name), pg.serve(
        metta, source, directive_space=name
    ) as server:
        _, evaluated = _post(server, "/api/evaluate", {"source": source})
        _, traced = _post(server, "/api/trace", {"source": source})
    assert evaluated == {
        "answers": ["2", "5"],
        "groups": [["2"], ["5"]],
        "queries": ["(pg-next 1)", "(pg-next 4)"],
    }
    assert traced["query"] == "(pg-next 4)"


def test_evaluation_uses_a_discarded_scratch_space(metta):
    name = "&pettagrapher_scratch_test"
    stored_before = [str(atom) for atom in metta.atoms()]
    source = "(= (pg-temporary) 17)\n(pg-temporary)"
    with _directive_space(metta, name), pg.serve(
        metta, source, directive_space=name
    ) as server:
        assert _post(server, "/api/evaluate", {"source": source})[1]["answers"] == ["17"]
    assert [str(atom) for atom in metta.atoms()] == stored_before


@pytest.mark.parametrize(
    ("path", "body", "message"),
    [
        ("/api/evaluate", {}, "require only the source field"),
        ("/api/trace", {"source": ""}, "at least one top-level"),
        ("/api/directives", {"source": "x"}, "empty JSON object"),
    ],
)
def test_serve_surfaces_invalid_requests(metta, path, body, message):
    name = "&pettagrapher_request_test"
    with _directive_space(metta, name), pg.serve(
        metta, "(f 1)", directive_space=name
    ) as server:
        with pytest.raises(HTTPError) as refusal:
            _post(server, path, body)
        error = json.loads(refusal.value.read().decode("utf-8"))["error"]
        refusal.value.close()
    assert message in error


def test_serve_rejects_non_loopback_hosts(metta):
    with pytest.raises(ValueError, match="127.0.0.1 or localhost"):
        pg.serve(metta, "(f 1)", host="0.0.0.0")
