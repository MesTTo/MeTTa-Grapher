"""Purpose: render a directory of MeTTa programs to one browsable gallery of
self-contained reduction pages, and report what refused to render and why.
Assumes: ``python -m mettagrapher`` can be re-entered as a subprocess with the
caller's environment, which is how each program gets its own engine.
Guarantees: one program per process, so a corpus holding servers, event loops
and deliberately non-terminating programs cannot hang or poison the rest; a
program that refuses, crashes or overruns its deadline is listed with the
reason rather than dropped; the index is written whatever the mix.
Owns resources: each rendering owns one subprocess and is waited on with a
deadline; nothing outlives the call.
Decides: the traced head is the LAST one serialize.query_indexes finds, which
is what a file's own final `!` line asks about, and the per-program deadline is
60s. The page written is an editor page carrying its reduction, so a gallery
page opened from disk is the same surface the served editor is.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import html
import json
import os
import signal
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

#: Deep recursions are the interesting ones to look at and the slow ones to
#: draw, so the cap is generous rather than tight.
DEFAULT_MAX_STEPS = 64

#: One program's whole budget. The corpus holds servers, an event loop and a
#: deliberate non-terminating control, and a gallery that hangs on one of them
#: is worse than one that says which.
DEFAULT_TIMEOUT = 60.0

#: Run in a fresh interpreter, once per program. A single process cannot do
#: this: examples register operations, open spaces and start loops, so the
#: tenth program would be drawn against the state the first nine left behind,
#: and one that never returns would take the gallery with it.
_DRIVER = r"""
import json, sys
from pathlib import Path

from metta import engine
import mettagrapher as pg
from mettagrapher.corpus import read
from mettagrapher.anim import program_reduction
from mettagrapher.analysis import relative_to

source_path, page_path, report_path = sys.argv[1], sys.argv[2], sys.argv[3]
max_steps = int(sys.argv[4])


def answer(payload):
    # The answer goes to a FILE, never to stdout. The engine is SWI-Prolog and
    # writes through the file descriptor rather than through sys.stdout, so an
    # example that prints its own test results lands in the captured stream
    # whatever Python rebinds, and reading the answer back from there found the
    # program's output instead of this driver's.
    open(report_path, "w", encoding="utf-8").write(json.dumps(payload))


# corpus.read owns the head rule, so the static pages, the live editor and the
# corpus index cannot disagree about which head a program offers.
example = read(Path(source_path), Path(source_path).name)
if example.refusal is not None:
    answer({"refusal": example.refusal})
    raise SystemExit(0)
query = example.heads[-1]

# The program is LOADED, not run: its own `!` lines are its test suite and its
# side effects, so running them here would run them twice. prepare_source_query
# loads everything before the head and answers the claim the head makes.
try:
    m = engine().self
    # Against the example's OWN directory, so a program that imports its
    # neighbour finds it: source text carries no directory of its own.
    with m.copy() as scratch, relative_to(scratch, example.path.parent):
        frames, _queries, skipped, boundary = program_reduction(
            scratch, example.source, max_steps=max_steps
        )
    # The page IS the editor, with the program run embedded: graph and blocks
    # views, the source, frame-by-frame stepping and GIF export, all without a
    # server. Evaluating a change still needs one.
    page = pg.editor_page(
        example.source,
        example.name,
        trace=frames,
        autoplay=False,
        loop=True,
    )
except BaseException as error:
    answer({"refusal": f"{type(error).__name__}: {error}", "query": query})
    raise SystemExit(0)
open(page_path, "w", encoding="utf-8").write(page)
answer({"query": query, "bytes": len(page), "skipped": skipped})
"""


@dataclass(frozen=True)
class Rendered:
    """One program's outcome: a written page, or the refusal that stopped it."""

    source_path: Path
    title: str
    href: str | None
    query: str | None
    refusal: str | None
    #: Earlier ``!`` lines that raised while loading. The page was still drawn,
    #: but from a space those lines did not finish building, so the index says
    #: so rather than presenting the drawing as the whole program.
    skipped: tuple[str, ...] = ()

    @property
    def rendered(self) -> bool:
        """Whether this program became a page."""
        return self.href is not None


def _kill_session(child: subprocess.Popen) -> None:
    """End the program and everything it started, not just the interpreter."""
    try:
        os.killpg(os.getpgid(child.pid), signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        child.kill()


def render(
    source_path: Path,
    page_path: Path,
    *,
    title: str,
    max_steps: int = DEFAULT_MAX_STEPS,
    timeout: float = DEFAULT_TIMEOUT,
) -> Rendered:
    """Render one program in its own interpreter, answering every refusal."""
    report = page_path.with_suffix(".report.json")
    report.unlink(missing_ok=True)
    # The child inherits PYTHONPATH, never the parent's sys.path, so a parent
    # started from a checkout rather than an install left it unable to import
    # the very package running it.
    environment = os.environ.copy()
    inherited = [entry for entry in sys.path if entry and Path(entry).is_dir()]
    existing = environment.get("PYTHONPATH", "")
    environment["PYTHONPATH"] = os.pathsep.join(
        [*inherited, *([existing] if existing else [])]
    )
    command = [
        sys.executable,
        "-c",
        _DRIVER,
        str(source_path),
        str(page_path),
        str(report),
        str(max_steps),
    ]
    # Its OWN session, so the deadline reaches everything the program started.
    # A corpus holds servers and event loops, and killing only the interpreter
    # leaves those running and holding their ports for the rest of the sweep.
    with subprocess.Popen(  # noqa: S603 - this package, on paths it was given
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env=environment,
        start_new_session=True,
    ) as child:
        try:
            _out, errors = child.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            _kill_session(child)
            child.communicate()
            return Rendered(
                source_path, title, None, None, f"did not finish within {timeout:g}s"
            )
        finished = subprocess.CompletedProcess(
            command, child.returncode, "", errors or ""
        )
    if not report.exists():
        detail = (finished.stderr or "").strip().splitlines()
        if detail:
            reason = detail[-1]
        elif finished.returncode < 0:
            # A native crash kills the renderer before Python can write a
            # traceback, so the signal is the only evidence left that the
            # engine died rather than this being a program the tool cannot
            # draw. Seen once: the engine segfaulted partway through a corpus
            # walk, on a program that renders on its own [2026-09-02].
            signalled = signal.strsignal(-finished.returncode)
            reason = f"the engine crashed: {signalled or finished.returncode}"
        else:
            reason = f"the renderer exited {finished.returncode}"
        return Rendered(source_path, title, None, None, reason)
    answered = json.loads(report.read_text(encoding="utf-8"))
    report.unlink(missing_ok=True)
    if "refusal" in answered:
        return Rendered(
            source_path, title, None, answered.get("query"), answered["refusal"]
        )
    return Rendered(
        source_path,
        title,
        page_path.name,
        answered.get("query"),
        None,
        tuple(answered.get("skipped", ())),
    )


def _card(entry: Rendered) -> str:
    query = html.escape(entry.query or "")
    name = html.escape(entry.title)
    if entry.rendered:
        raised = (
            ""
            if not entry.skipped
            else f'<span class="pg-why">{len(entry.skipped)} thing'
            f'{"" if len(entry.skipped) == 1 else "s"} missing from this '
            f'drawing: {html.escape("; ".join(entry.skipped))}</span>'
        )
        return (
            f'<a class="pg-card{" pg-partial" if entry.skipped else ""}" '
            f'href="pages/{html.escape(entry.href or "")}">'
            f'<span class="pg-name">{name}</span>'
            f'<code class="pg-query">{query}</code>{raised}</a>'
        )
    return (
        '<div class="pg-card pg-refused">'
        f'<span class="pg-name">{name}</span>'
        f'<code class="pg-query">{query}</code>'
        f'<span class="pg-why">{html.escape(entry.refusal or "")}</span></div>'
    )


_STYLE = """
:root{color-scheme:dark}
body{margin:0;background:#0d1117;color:#c9d1d9;
 font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}
header{position:sticky;top:0;z-index:2;background:#161b22;
 border-bottom:1px solid #30363d;padding:14px 20px;display:flex;gap:16px;
 align-items:baseline;flex-wrap:wrap}
h1{font-size:15px;margin:0;letter-spacing:.08em;text-transform:uppercase}
.pg-count{color:#8b949e}
main{padding:20px;display:grid;gap:26px}
h2{font-size:12px;margin:0 0 10px;color:#8b949e;letter-spacing:.1em;
 text-transform:uppercase;font-weight:600}
.pg-grid{display:grid;gap:8px;
 grid-template-columns:repeat(auto-fill,minmax(340px,1fr))}
.pg-card{display:grid;gap:4px;padding:10px 12px;border:1px solid #30363d;
 border-radius:8px;background:#161b22;text-decoration:none;color:inherit;
 min-width:0}
a.pg-card:hover{border-color:#58a6ff;background:#1c2129}
.pg-name{color:#e6edf3;overflow-wrap:anywhere}
.pg-query{color:#79c0ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg-refused{opacity:.72;border-style:dashed}
.pg-partial{border-color:#9e6a03}
.pg-refused .pg-name{color:#f85149}
.pg-why{color:#8b949e;overflow-wrap:anywhere}
"""


def write_gallery(
    sources: Path,
    output: Path,
    *,
    max_steps: int = DEFAULT_MAX_STEPS,
    timeout: float = DEFAULT_TIMEOUT,
    on_result: object | None = None,
) -> list[Rendered]:
    """Render every `.metta` file under `sources` into `output`.

    The index groups by the directory each program sits in, which is the
    corpus's own chapter order, and lists the refusals beside the pages, so
    the gallery is a report on the renderer as much as a gallery of it.
    """
    if not isinstance(sources, Path) or not isinstance(output, Path):
        raise TypeError("gallery paths must be pathlib.Path values")
    if not sources.is_dir():
        raise NotADirectoryError(f"no MeTTa corpus at {sources}")
    pages = output / "pages"
    pages.mkdir(parents=True, exist_ok=True)

    # `_fixtures` holds the corpus's deliberate negative controls, which its
    # own runners exclude too. corpus.scan applies the same rule.
    found = sorted(
        path for path in sources.rglob("*.metta") if "_fixtures" not in path.parts
    )
    entries: list[Rendered] = []
    for path in found:
        relative = path.relative_to(sources)
        entry = render(
            path,
            pages / (str(relative).replace("/", "__") + ".html"),
            title=str(relative),
            max_steps=max_steps,
            timeout=timeout,
        )
        entries.append(entry)
        if callable(on_result):
            on_result(entry)

    groups: dict[str, list[Rendered]] = {}
    for entry in entries:
        chapter = entry.source_path.relative_to(sources).parts[0]
        groups.setdefault(chapter, []).append(entry)

    drawn = sum(1 for entry in entries if entry.rendered)
    sections = [
        f"<section><h2>{html.escape(chapter)} &middot; "
        f"{sum(1 for entry in group if entry.rendered)}/{len(group)}</h2>"
        f'<div class="pg-grid">'
        + "\n".join(_card(entry) for entry in group)
        + "</div></section>"
        for chapter, group in sorted(groups.items())
    ]
    (output / "index.html").write_text(
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
        "<title>pettagrapher gallery</title>\n"
        f"<style>{_STYLE}</style>\n</head>\n<body>\n"
        "<header><h1>pettagrapher gallery</h1>"
        f'<span class="pg-count">{drawn} of {len(entries)} programs rendered '
        f"&middot; {html.escape(str(sources))}</span></header>\n<main>\n"
        + "\n".join(sections)
        + "\n</main>\n</body>\n</html>\n",
        encoding="utf-8",
    )
    return entries
