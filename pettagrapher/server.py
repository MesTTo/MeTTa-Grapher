"""Purpose: host the structural editor on loopback and bridge its evaluate,
trace, and live visual-directive requests to one supplied PeTTa instance.
The PeTTa engine stays server-side because its SWI-Prolog runtime cannot run
inside the generated browser page.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import hashlib
import json
import math
import queue
import threading
from collections.abc import Mapping
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlsplit

from petta.atoms import Expr, Sym
from petta.trace import TraceEvent

from .anim import trace_payload
from .canonical import canonical_atom
from .completions import known_symbols
from .editor import editor_page
from .serialize import TopForm, parse_program_tops

_MAX_REQUEST_BYTES = 2 * 1024 * 1024
_LOOPBACK_HOSTS = frozenset(("127.0.0.1", "localhost"))
_DIRECTIVES = {
    "color": 3,
    "highlight": 2,
    "focus": 2,
    "size": 3,
}


class EditorServer:
    """A running loopback editor server. ``close()`` releases every thread."""

    def __init__(
        self,
        httpd: ThreadingHTTPServer,
        http_thread: threading.Thread,
        work: queue.Queue[Any],
        engine_thread: threading.Thread,
    ) -> None:
        self._httpd = httpd
        self._http_thread = http_thread
        self._work = work
        self._engine_thread = engine_thread
        self._closed = False
        self.host, self.port = httpd.server_address[:2]
        self.url = f"http://{self.host}:{self.port}"

    def close(self) -> None:
        """Stop accepting HTTP requests and detach the engine worker."""
        if self._closed:
            return
        self._closed = True
        self._httpd.shutdown()
        self._httpd.server_close()
        self._http_thread.join(timeout=10)
        http_alive = self._http_thread.is_alive()
        self._work.put(None)
        self._engine_thread.join(timeout=10)
        engine_alive = self._engine_thread.is_alive()
        if http_alive:
            raise RuntimeError("editor HTTP thread did not stop within 10 seconds")
        if engine_alive:
            raise RuntimeError("editor engine thread did not stop within 10 seconds")

    # Python 3.10 has no typing.Self, and core dependencies stay stdlib plus petta.
    def __enter__(self) -> EditorServer:  # noqa: PYI034
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        self.close()


def _engine_surface(m: Any) -> None:
    missing = [name for name in ("atoms", "fresh_space", "space") if not callable(getattr(m, name, None))]
    if missing:
        raise TypeError(f"m must provide callable {', '.join(missing)} methods")


def _split_program(source: str) -> tuple[list[TopForm], list[TopForm]]:
    forms = parse_program_tops(source)
    if not forms:
        raise ValueError("edited source must contain at least one top-level MeTTa atom")
    explicit_queries = [form for form in forms if form.bang]
    if explicit_queries:
        return [form for form in forms if not form.bang], explicit_queries
    queries = [form for form in forms if not _definition(form)]
    return forms, queries


def _definition(form: TopForm) -> bool:
    atom = form.atom
    return (
        isinstance(atom, Expr)
        and bool(atom.children)
        and isinstance(atom.children[0], Sym)
        and str(atom.children[0]) in ("=", ":")
    )


@contextmanager
def _load_scratch(m: Any, program: list[TopForm]):
    with m.fresh_space() as scratch:
        base_atoms = list(m.atoms())
        if base_atoms:
            scratch.add(*base_atoms)
        if program:
            scratch.run("\n".join(str(form.atom) for form in program), atomic=True)
        yield scratch


def _evaluate(m: Any, source: str) -> dict[str, Any]:
    program, queries = _split_program(source)
    with _load_scratch(m, program) as scratch:
        groups = (
            scratch.run("\n".join(f"!{form.atom}" for form in queries))
            if queries
            else []
        )
    return {
        "answers": [str(canonical_atom(answer)) for group in groups for answer in group],
        "groups": [[str(canonical_atom(answer)) for answer in group] for group in groups],
        "queries": [str(form.atom) for form in queries],
    }


def _fallback_events(m: Any, program: list[TopForm], query: TopForm) -> list[TraceEvent]:
    with _load_scratch(m, program) as scratch:
        groups = scratch.run(f"!{query.atom}")
    answers = groups[0] if groups else []
    events = [TraceEvent(0, "call", query.atom, None)]
    events.extend(TraceEvent(0, "exit", query.atom, answer) for answer in answers)
    return events


def _trace(
    m: Any,
    source: str,
    *,
    autoplay: bool,
    loop: bool,
) -> dict[str, Any]:
    program, queries = _split_program(source)
    if not queries:
        raise ValueError("edited source has no non-definition head to trace")
    query = queries[-1]
    with _load_scratch(m, program) as scratch:
        events = list(scratch.trace(f"!{query.atom}"))
    synthetic = False
    if not events:
        events = _fallback_events(m, program, query)
        synthetic = True
    return {
        "trace": trace_payload(events, autoplay=autoplay, loop=loop),
        "query": str(query.atom),
        "syntheticBoundary": synthetic,
    }


def _directive_sources(m: Any, space_name: str) -> list[str]:
    result: list[str] = []
    for index, atom in enumerate(m.space(space_name).atoms()):
        if not isinstance(atom, Expr) or not atom.children or not isinstance(atom.children[0], Sym):
            raise ValueError(f"{space_name} atom {index} is not a grapher directive: {atom}")
        operation = str(atom.children[0])
        expected = _DIRECTIVES.get(operation)
        if expected is None or len(atom.children) != expected:
            raise ValueError(f"{space_name} atom {index} is not a supported grapher directive: {atom}")
        if operation == "size":
            try:
                size = float(str(atom.children[2]))
            except ValueError as error:
                raise ValueError(f"{space_name} size directive must use a finite number: {atom}") from error
            if not math.isfinite(size):
                raise ValueError(f"{space_name} size directive must use a finite number: {atom}")
        result.append(str(atom))
    return sorted(result)


def _directives(m: Any, space_name: str) -> dict[str, Any]:
    sources = _directive_sources(m, space_name)
    signature = hashlib.sha256("\0".join(sources).encode("utf-8")).hexdigest()
    return {"directives": sources, "version": signature}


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


def serve(
    m: Any,
    source: str = "",
    title: str = "MeTTa editor",
    host: str = "127.0.0.1",
    port: int = 0,
    *,
    directive_space: str = "&grapher",
    autoplay: bool = True,
    loop: bool = False,
) -> EditorServer:
    """Serve one editor and its PeTTa bridge on a loopback HTTP address.

    Each request executes in a fresh scratch space seeded from ``m``. Edited
    definitions and evaluation side effects are discarded with that scratch.
    A persistent worker thread owns every call into the shared SWI runtime.
    """
    _engine_surface(m)
    if not isinstance(source, str):
        raise TypeError(f"source must be str, got {type(source).__name__}")
    if not isinstance(title, str):
        raise TypeError(f"title must be str, got {type(title).__name__}")
    if host not in _LOOPBACK_HOSTS:
        raise ValueError(f"editor host must be 127.0.0.1 or localhost, got {host!r}")
    if isinstance(port, bool) or not isinstance(port, int) or not 0 <= port <= 65535:
        raise ValueError("editor port must be an integer from 0 through 65535")
    if not isinstance(directive_space, str) or not directive_space.startswith("&"):
        raise ValueError("directive_space must be a MeTTa space name starting with &")
    if not isinstance(autoplay, bool) or not isinstance(loop, bool):
        raise TypeError("autoplay and loop must be bool")

    initial_directives = _directive_sources(m, directive_space)
    names = known_symbols(m)
    page = editor_page(
        source,
        title,
        autoplay=autoplay,
        loop=loop,
        known_names=names,
        directives=initial_directives,
        served=True,
    ).encode("utf-8")

    work: queue.Queue[Any] = queue.Queue()
    ready: queue.SimpleQueue[Any] = queue.SimpleQueue()

    def handle(operation: str, request: Any) -> dict[str, Any]:
        if operation == "evaluate":
            return _evaluate(m, _source_request(request))
        if operation == "trace":
            return _trace(
                m,
                _source_request(request),
                autoplay=autoplay,
                loop=loop,
            )
        if operation == "directives":
            _empty_request(request)
            return _directives(m, directive_space)
        raise ValueError(f"unknown editor operation {operation!r}")

    def worker() -> None:
        import petta as package

        try:
            package.janus.attach_engine()
        except Exception as error:  # noqa: BLE001
            ready.put((False, f"{type(error).__name__}: {error}"))
            return
        ready.put((True, None))
        try:
            while True:
                item = work.get()
                if item is None:
                    return
                operation, request, reply = item
                try:
                    reply.put((True, handle(operation, request)))
                except Exception as error:  # noqa: BLE001
                    reply.put((False, f"{type(error).__name__}: {error}"))
        finally:
            package.janus.detach_engine()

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
                if operation not in ("evaluate", "trace", "directives"):
                    self._json({"error": f"unknown path {self.path!r}"}, 404)
                    return
                reply: queue.SimpleQueue[Any] = queue.SimpleQueue()
                work.put((operation, request, reply))
                ok, answer = reply.get(timeout=600)
                if ok:
                    self._json(answer)
                else:
                    self._json({"error": answer}, 400)
            except Exception as error:  # noqa: BLE001
                self._json({"error": f"{type(error).__name__}: {error}"}, 400)

        def log_message(self, *args: Any) -> None:
            return

    httpd = ThreadingHTTPServer((host, port), Handler)
    engine_thread = threading.Thread(target=worker, name="pettagrapher-engine", daemon=True)
    engine_thread.start()
    try:
        worker_ready, worker_error = ready.get(timeout=30)
    except queue.Empty as error:
        httpd.server_close()
        raise RuntimeError("editor engine worker did not start within 30 seconds") from error
    if not worker_ready:
        httpd.server_close()
        engine_thread.join(timeout=10)
        raise RuntimeError(f"editor engine worker failed to start: {worker_error}")
    http_thread = threading.Thread(target=httpd.serve_forever, name="pettagrapher-http", daemon=True)
    http_thread.start()
    return EditorServer(httpd, http_thread, work, engine_thread)
