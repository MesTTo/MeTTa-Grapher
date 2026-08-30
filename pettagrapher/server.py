"""Purpose: host the structural editor on loopback and bridge its evaluate,
reduction-analysis, and live visual-directive requests to one PeTTa instance.
The PeTTa engine stays server-side because its SWI-Prolog runtime cannot run
inside the generated browser page.
Assumes: m is a PeTTa Space from the curated root API.
Guarantees: each request uses Space.copy(), completes Atom evaluation before
visual analysis, and preserves source-order query semantics; directive
snapshots are subscription-invalidated.
Owns resources: EditorServer.close() stops HTTP, cancels the standing query,
then closes the one-worker PeTTa pool, reporting every cleanup failure.
Guarded by: _DirectiveSnapshot._lock protects callback invalidation and cache state.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import hashlib
import json
import math
import threading
from collections.abc import Mapping
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlsplit

from metta import Atom, Expression, Space, Symbol, Undefined, V

from .anim import reduction_payload
from .canonical import canonical_atom
from .completions import known_symbols
from .editor import editor_page
from .reduction import reduction_trace
from .serialize import TopForm, parse_program_tops
from .settings import (
    DEFAULT_GRAPHER_SETTINGS,
    DEFAULT_SETTINGS_SPACE,
    GrapherSettings,
    override_settings,
    settings_from_configuration,
    settings_from_space,
)
from .substitution import SubstitutionMotion

_MAX_REQUEST_BYTES = 2 * 1024 * 1024
_LOOPBACK_HOSTS = frozenset(("127.0.0.1", "localhost"))
_DIRECTIVES = {
    "background": 2,
    "color": 3,
    "highlight": 2,
    "focus": 2,
    "label": 3,
    "shade": 3,
    "shade-by": 2,
    "size": 3,
    "size-by": 2,
}


class EditorServer:
    """A running loopback editor server. ``close()`` releases every thread."""

    def __init__(
        self,
        httpd: ThreadingHTTPServer,
        http_thread: threading.Thread,
        engine_pool: Any,
        directive_snapshot: _DirectiveSnapshot,
    ) -> None:
        self._httpd = httpd
        self._http_thread = http_thread
        self._engine_pool = engine_pool
        self._directive_snapshot = directive_snapshot
        self._closed = False
        self.host, self.port = httpd.server_address[:2]
        self.url = f"http://{self.host}:{self.port}"

    def close(self) -> None:
        """Stop accepting HTTP requests and release the engine worker."""
        if self._closed:
            return
        self._closed = True
        failures: list[BaseException] = []
        try:
            self._httpd.shutdown()
        except BaseException as error:  # noqa: BLE001 - cleanup aggregates every failure
            failures.append(error)
        try:
            self._httpd.server_close()
        except BaseException as error:  # noqa: BLE001 - cleanup aggregates every failure
            failures.append(error)
        try:
            self._http_thread.join(timeout=10)
            if self._http_thread.is_alive():
                failures.append(
                    RuntimeError("editor HTTP thread did not stop within 10 seconds")
                )
        except BaseException as error:  # noqa: BLE001 - cleanup aggregates every failure
            failures.append(error)
        try:
            self._engine_pool.submit(self._directive_snapshot.close).result(timeout=30)
        except BaseException as error:  # noqa: BLE001 - cleanup aggregates every failure
            failures.append(error)
        try:
            self._engine_pool.close()
        except BaseException as error:  # noqa: BLE001 - cleanup aggregates every failure
            failures.append(error)
        if len(failures) == 1:
            raise failures[0]
        if failures:
            raise BaseExceptionGroup("editor server cleanup failed", failures)

    def __enter__(self) -> EditorServer:  # noqa: PYI034
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        try:
            self.close()
        except BaseException as cleanup_error:
            if exc is None:
                raise
            raise BaseExceptionGroup(
                "editor body and cleanup both failed",
                [exc, cleanup_error],
            ) from None


class _DirectiveSnapshot:
    """A validated directive cache invalidated by PeTTa write events."""

    def __init__(self, space: Space) -> None:
        self._space = space
        self._lock = threading.Lock()
        self._dirty = True
        self._sources: list[str] = []
        self._settings: dict[str, Any] = {}
        self._version = ""
        self._subscription = space.subscribe(
            V.pettagrapher_directive,
            self._changed,
            on="both",
        )

    def _changed(self, _event: Any) -> None:
        with self._lock:
            self._dirty = True

    def read(self) -> dict[str, Any]:
        with self._lock:
            if self._dirty:
                settings = settings_from_configuration(self._space)
                self._sources = _directive_sources(self._space)
                self._version = hashlib.sha256(
                    "\0".join(sorted(str(atom) for atom in self._space)).encode("utf-8")
                ).hexdigest()
                self._dirty = False
                self._settings = settings.to_json()
            return {
                "directives": list(self._sources),
                "settings": self._settings,
                "version": self._version,
            }

    def close(self) -> None:
        self._subscription.cancel()


def _engine_surface(m: Any) -> Space:
    """Refuse anything but the public PeTTa Space type before startup."""
    if not isinstance(m, Space):
        raise TypeError(f"m must be a metta Space, got {type(m).__name__}")
    return m


def _program_forms(source: str) -> list[TopForm]:
    forms = parse_program_tops(source)
    if not forms:
        raise ValueError("edited source must contain at least one top-level MeTTa atom")
    return forms


def _definition(form: TopForm) -> bool:
    atom = form.atom
    return (
        isinstance(atom, Expression)
        and bool(atom.children)
        and isinstance(atom.children[0], Symbol)
        and str(atom.children[0]) in ("=", ":")
    )


def _query_indexes(forms: list[TopForm]) -> tuple[list[int], bool]:
    explicit = any(form.bang for form in forms)
    indexes = [
        index
        for index, form in enumerate(forms)
        if form.bang or (not explicit and not _definition(form))
    ]
    return indexes, explicit


def _answer_text(answer: Atom | Undefined) -> str:
    if isinstance(answer, Undefined):
        value = canonical_atom(answer.value)
        return f"Undefined({value}, why={answer.why})"
    return str(canonical_atom(answer))


def _evaluate(m: Space, source: str) -> dict[str, Any]:
    forms = _program_forms(source)
    query_indexes, explicit = _query_indexes(forms)
    groups: list[list[Atom | Undefined]] = []
    with m.copy() as scratch:
        if explicit:
            for form in forms:
                if form.bang:
                    groups.append(list(scratch.eval(form.atom)))
                else:
                    scratch.add(form.atom)
        else:
            scratch.add(*(form.atom for form in forms))
            groups.extend(list(scratch.eval(forms[index].atom)) for index in query_indexes)
    return {
        "answers": [_answer_text(answer) for group in groups for answer in group],
        "groups": [[_answer_text(answer) for answer in group] for group in groups],
        "queries": [str(forms[index].atom) for index in query_indexes],
    }


@contextmanager
def _scratch_for_trace(
    m: Space,
    forms: list[TopForm],
    query_index: int,
    explicit: bool,
):
    with m.copy() as scratch:
        if explicit:
            for form in forms[:query_index]:
                if form.bang:
                    scratch.eval(form.atom)
                else:
                    scratch.add(form.atom)
        else:
            scratch.add(*(form.atom for form in forms))
        yield scratch


def _trace(
    m: Space,
    source: str,
    *,
    settings: GrapherSettings,
) -> dict[str, Any]:
    forms = _program_forms(source)
    query_indexes, explicit = _query_indexes(forms)
    if not query_indexes:
        raise ValueError("edited source has no non-definition head to trace")
    query_index = query_indexes[-1]
    query = forms[query_index]
    with _scratch_for_trace(m, forms, query_index, explicit) as scratch:
        reduction = reduction_trace(
            scratch,
            query.atom,
            max_steps=settings.max_steps,
            show_pruned=settings.show_pruned,
            max_events=settings.max_events,
        )
    return {
        "trace": reduction_payload(reduction, settings=settings),
        "query": str(query.atom),
        "syntheticBoundary": reduction.boundary_only,
    }


def _directive_sources(space: Space) -> list[str]:
    result: list[str] = []
    for index, atom in enumerate(space):
        if not isinstance(atom, Expression) or not atom.children or not isinstance(atom.children[0], Symbol):
            raise ValueError(f"{space.name} atom {index} is not a grapher directive: {atom}")
        operation = str(atom.children[0])
        if operation in ("=", ":"):
            continue
        expected = _DIRECTIVES.get(operation)
        if expected is None or len(atom.children) != expected:
            raise ValueError(f"{space.name} atom {index} is not a supported grapher directive: {atom}")
        if operation in ("size", "shade"):
            try:
                size = float(str(atom.children[2]))
            except ValueError as error:
                raise ValueError(f"{space.name} size directive must use a finite number: {atom}") from error
            if not math.isfinite(size):
                raise ValueError(f"{space.name} size directive must use a finite number: {atom}")
        result.append(str(atom))
    return sorted(result)


def _strict_json(data: bytes) -> Any:
    def object_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"duplicate JSON field {key!r}")
            result[key] = value
        return result

    try:
        return json.loads(data.decode("utf-8"), object_pairs_hook=object_pairs)
    except UnicodeDecodeError as error:
        raise ValueError("request body must be UTF-8 JSON") from error
    except json.JSONDecodeError as error:
        raise ValueError(f"request body must be valid JSON: {error.msg}") from error


def _source_request(value: Any) -> str:
    if not isinstance(value, Mapping):
        raise TypeError("request JSON must be an object")
    if set(value) != {"source"}:
        raise ValueError("evaluate and trace requests require only the source field")
    source = value["source"]
    if not isinstance(source, str):
        raise TypeError("request source must be a string")
    return source


def _empty_request(value: Any) -> None:
    if not isinstance(value, Mapping) or value:
        raise ValueError("directive requests require an empty JSON object")


def _single_atom(source: str, field: str, index: int) -> Atom:
    """Parse one mapper function or node through PeTTa's public forms API."""
    if not isinstance(source, str):
        raise TypeError(f"mapper {field}[{index}] must be MeTTa source text")
    parsed = parse_program_tops(source)
    if len(parsed) != 1 or parsed[0].bang:
        raise ValueError(f"mapper {field}[{index}] must contain exactly one atom")
    return parsed[0].atom


def _mapper_request(value: Any) -> tuple[str, list[Atom], list[Atom]]:
    """Validate and parse a data-driven visual mapper request."""
    if not isinstance(value, Mapping):
        raise TypeError("mapper request JSON must be an object")
    if set(value) != {"source", "functions", "nodes"}:
        raise ValueError(
            "mapper requests require only source, functions, and nodes fields"
        )
    source = value["source"]
    functions = value["functions"]
    nodes = value["nodes"]
    if not isinstance(source, str):
        raise TypeError("mapper source must be a string")
    if not isinstance(functions, list) or not functions:
        raise TypeError("mapper functions must be a non-empty JSON array")
    if not isinstance(nodes, list):
        raise TypeError("mapper nodes must be a JSON array")
    if len(functions) > 64:
        raise ValueError("mapper request may contain at most 64 functions")
    if len(nodes) > 10_000:
        raise ValueError("mapper request may contain at most 10000 nodes")
    return (
        source,
        [_single_atom(item, "functions", index) for index, item in enumerate(functions)],
        [_single_atom(item, "nodes", index) for index, item in enumerate(nodes)],
    )


def _first_finite_number(answers: list[Atom | Undefined]) -> float | None:
    """Return the first numeric result, matching MeTTaLingo's mapper rule."""
    for answer in answers:
        if isinstance(answer, Undefined):
            continue
        try:
            value = float(str(answer))
        except ValueError:
            continue
        if math.isfinite(value):
            return value
    return None


def _map_visuals(m: Space, request: Any) -> dict[str, Any]:
    """Evaluate ``(FUNC node)`` for every visual mapper and graph node."""
    source, functions, nodes = _mapper_request(request)
    program = parse_program_tops(source)
    with m.copy() as scratch:
        scratch.add(*(form.atom for form in program))
        values: list[list[float | None]] = []
        for function in functions:
            mapped: list[float | None] = []
            for node in nodes:
                try:
                    answers = list(scratch.eval(Expression((function, node))))
                except Exception:  # noqa: BLE001 - one undefined visual value is skipped
                    mapped.append(None)
                    continue
                mapped.append(_first_finite_number(answers))
            values.append(mapped)
    return {"values": values}


def _setup_editor_state(
    m: Space,
    configuration_space: str,
) -> tuple[_DirectiveSnapshot, dict[str, Any], set[str], GrapherSettings]:
    snapshot = _DirectiveSnapshot(m.metta.space(configuration_space))
    try:
        return (
            snapshot,
            snapshot.read(),
            known_symbols(m),
            settings_from_space(m, configuration_space),
        )
    except BaseException as error:
        try:
            snapshot.close()
        except BaseException as cleanup_error:  # noqa: BLE001 - preserve both failures
            raise BaseExceptionGroup(
                "directive setup and cancellation failed",
                [error, cleanup_error],
            ) from None
        raise


def _cleanup_startup(
    engine_pool: Any,
    snapshot: _DirectiveSnapshot | None,
    httpd: ThreadingHTTPServer | None,
) -> list[BaseException]:
    failures: list[BaseException] = []
    if httpd is not None:
        try:
            httpd.server_close()
        except BaseException as error:  # noqa: BLE001 - startup cleanup aggregates failures
            failures.append(error)
    if snapshot is not None:
        try:
            engine_pool.submit(snapshot.close).result(timeout=30)
        except BaseException as error:  # noqa: BLE001 - startup cleanup aggregates failures
            failures.append(error)
    try:
        engine_pool.close()
    except BaseException as error:  # noqa: BLE001 - startup cleanup aggregates failures
        failures.append(error)
    return failures


def serve(
    m: Any,
    source: str = "",
    title: str = "MeTTa editor",
    host: str = "127.0.0.1",
    port: int = 0,
    *,
    configuration_space: str = DEFAULT_SETTINGS_SPACE,
    autoplay: bool | None = None,
    loop: bool | None = None,
    max_steps: int | None = None,
    show_pruned: bool | None = None,
    max_events: int | None = None,
    view: str | None = None,
    width: int | None = None,
    scale: float | None = None,
    frames_per_step: int | None = None,
    max_frames: int | None = None,
    hold_ms: float | None = None,
    step_ms: float | None = None,
    morph_ms: float | None = None,
    substitution_motion: SubstitutionMotion | None = None,
) -> EditorServer:
    """Serve one editor and its PeTTa bridge on a loopback HTTP address.

    Each request executes in a fresh scratch space seeded from ``m``. Edited
    definitions and evaluation side effects are discarded with that scratch.
    A persistent worker thread owns every call into the shared SWI runtime.
    """
    m = _engine_surface(m)
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    if host not in _LOOPBACK_HOSTS:
        raise ValueError(f"editor host must be 127.0.0.1 or localhost, got {host!r}")
    if isinstance(port, bool) or not isinstance(port, int) or not 0 <= port <= 65535:
        raise ValueError("editor port must be an integer from 0 through 65535")
    if not isinstance(configuration_space, str) or not configuration_space.startswith("&"):
        raise ValueError(
            "configuration_space must be a MeTTa space name starting with &"
        )

    explicit_settings = {
        "autoplay": autoplay,
        "loop": loop,
        "max_steps": max_steps,
        "show_pruned": show_pruned,
        "max_events": max_events,
        "editor_view": view,
        "width": width,
        "scale": scale,
        "frames_per_step": frames_per_step,
        "max_frames": max_frames,
        "hold_ms": hold_ms,
        "step_ms": step_ms,
        "morph_ms": morph_ms,
        "substitution_motion": substitution_motion,
    }
    override_settings(DEFAULT_GRAPHER_SETTINGS, **explicit_settings)

    engine_pool = m.pool(workers=1)
    snapshot: _DirectiveSnapshot | None = None
    httpd: ThreadingHTTPServer | None = None
    try:
        snapshot, initial_state, names, space_settings = engine_pool.submit(
            _setup_editor_state,
            m,
            configuration_space,
        ).result(timeout=30)
        initial_settings = override_settings(
            space_settings,
            **explicit_settings,
        )
        page = editor_page(
            source,
            title,
            known_names=names,
            directives=initial_state["directives"],
            served=True,
            settings=initial_settings,
        ).encode("utf-8")
    except BaseException as error:
        cleanup_failures = _cleanup_startup(engine_pool, snapshot, httpd)
        if cleanup_failures:
            raise BaseExceptionGroup(
                "editor startup and cleanup failed",
                [error, *cleanup_failures],
            ) from None
        raise
    assert snapshot is not None

    def current_settings() -> GrapherSettings:
        return override_settings(
            settings_from_space(m, configuration_space),
            **explicit_settings,
        )

    def handle(operation: str, request: Any) -> dict[str, Any]:
        if operation == "evaluate":
            return _evaluate(m, _source_request(request))
        if operation == "trace":
            return _trace(
                m,
                _source_request(request),
                settings=current_settings(),
            )
        if operation == "directives":
            _empty_request(request)
            result = snapshot.read()
            result["settings"] = current_settings().to_json()
            return result
        if operation == "map":
            return _map_visuals(m, request)
        raise ValueError(f"unknown editor operation {operation!r}")

    class Handler(BaseHTTPRequestHandler):
        def _headers(self, status: int, content_type: str, length: int) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()

        def _json(self, value: dict[str, Any], status: int = 200) -> None:
            body = json.dumps(value, ensure_ascii=True, sort_keys=True, separators=(",", ":")).encode("utf-8")
            self._headers(status, "application/json; charset=utf-8", len(body))
            self.wfile.write(body)

        def _same_origin(self) -> bool:
            origin = self.headers.get("Origin")
            if origin is None:
                return True
            parsed = urlsplit(origin)
            return parsed.scheme == "http" and parsed.netloc == self.headers.get("Host")

        def do_GET(self) -> None:
            if self.path == "/":
                self._headers(200, "text/html; charset=utf-8", len(page))
                self.wfile.write(page)
            elif self.path == "/health":
                self._json({"status": "ok"})
            else:
                self._json({"error": f"unknown path {self.path!r}"}, 404)

        def do_POST(self) -> None:
            if not self._same_origin():
                self._json({"error": "cross-origin editor requests are refused"}, 403)
                return
            content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if content_type != "application/json":
                self._json({"error": "Content-Type must be application/json"}, 415)
                return
            try:
                length = int(self.headers.get("Content-Length", ""))
                if not 0 <= length <= _MAX_REQUEST_BYTES:
                    raise ValueError(f"request body exceeds {_MAX_REQUEST_BYTES} bytes")
                request = _strict_json(self.rfile.read(length))
                operation = self.path.removeprefix("/api/") if self.path.startswith("/api/") else ""
                if operation not in ("evaluate", "trace", "directives", "map"):
                    self._json({"error": f"unknown path {self.path!r}"}, 404)
                    return
                answer = engine_pool.submit(handle, operation, request).result(timeout=600)
                self._json(answer)
            except Exception as error:  # noqa: BLE001
                self._json({"error": f"{type(error).__name__}: {error}"}, 400)

        def log_message(self, *args: Any) -> None:
            return

    try:
        httpd = ThreadingHTTPServer((host, port), Handler)
    except BaseException as error:
        cleanup_failures = _cleanup_startup(engine_pool, snapshot, httpd)
        if cleanup_failures:
            raise BaseExceptionGroup(
                "editor HTTP startup and cleanup failed",
                [error, *cleanup_failures],
            ) from None
        raise
    http_thread = threading.Thread(target=httpd.serve_forever, name="pettagrapher-http", daemon=True)
    http_thread.start()
    return EditorServer(httpd, http_thread, engine_pool, snapshot)
