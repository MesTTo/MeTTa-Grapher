"""Purpose: prove the corpus gallery isolates every program, reports every
refusal, and writes an index whatever the mix.
Guarantees: a program that renders becomes a self-contained page, a program
that only defines is refused by name, a program that never returns is bounded
by its deadline rather than taken as a hang, and one program's engine state
never reaches the next.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import signal
from pathlib import Path

import pytest

from pettagrapher import gallery
from pettagrapher.gallery import render, write_gallery


def _corpus(root: Path) -> Path:
    sources = root / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch02").mkdir(parents=True)
    (sources / "ch01" / "double.metta").write_text(
        "(= (double $x) (+ $x $x))\n!(double 4)\n", encoding="utf-8"
    )
    (sources / "ch01" / "only-defines.metta").write_text(
        "(= (unused $x) $x)\n", encoding="utf-8"
    )
    (sources / "ch02" / "twice.metta").write_text(
        "(= (twice $x) (* 2 $x))\n!(twice 3)\n", encoding="utf-8"
    )
    return sources


def test_a_program_that_reduces_becomes_a_page_that_needs_no_server(tmp_path):
    sources = _corpus(tmp_path)
    entries = write_gallery(sources, tmp_path / "out")

    drawn = {entry.title: entry for entry in entries if entry.rendered}
    assert set(drawn) == {"ch01/double.metta", "ch02/twice.metta"}
    assert drawn["ch01/double.metta"].query == "(double 4)"

    page = (tmp_path / "out" / "pages" / "ch01__double.metta.html").read_text(
        encoding="utf-8"
    )
    # Self-contained: the reduction is embedded, so a page opened from disk
    # plays without the engine that drew it.
    assert "<script" in page
    assert "http://" not in page.replace("http://www.w3.org", "")
    # The page IS the editor. A gallery entry opens the same surface the served
    # editor is: both graph and blocks views, the program's source, the frame
    # stepper and GIF export, offline. Evaluating a change still needs a server,
    # which is what apiBase being null says.
    assert 'id="pe-prev"' in page and 'id="pe-next"' in page
    assert 'id="pe-source"' in page and 'id="pe-export-gif"' in page
    assert '"apiBase":null' in page
    assert '"trace":{' in page


def test_a_page_drawn_from_an_incomplete_load_says_so(tmp_path):
    """A whole chapter of PeTTa's corpus is about refusals, so an earlier line
    that raises must not stop the drawing. It must also not vanish: the page
    was drawn from a space those lines did not finish building.
    """
    sources = tmp_path / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch01" / "partial.metta").write_text(
        "(= (triple $x) (* 3 $x))\n!(> $unbound 0)\n!(triple 5)\n", encoding="utf-8"
    )

    entries = write_gallery(sources, tmp_path / "out")

    assert entries[0].rendered
    assert entries[0].query == "(triple 5)"
    assert len(entries[0].skipped) == 1
    assert "sufficiently instantiated" in entries[0].skipped[0]
    index = (tmp_path / "out" / "index.html").read_text(encoding="utf-8")
    assert "1 thing missing from this drawing" in index
    assert "pg-partial" in index


def test_a_program_with_no_head_is_refused_by_name(tmp_path):
    sources = _corpus(tmp_path)
    entries = write_gallery(sources, tmp_path / "out")

    refused = next(entry for entry in entries if not entry.rendered)
    assert refused.title == "ch01/only-defines.metta"
    assert "only defines" in (refused.refusal or "")


def test_the_index_lists_every_program_and_counts_what_was_drawn(tmp_path):
    sources = _corpus(tmp_path)
    write_gallery(sources, tmp_path / "out")

    index = (tmp_path / "out" / "index.html").read_text(encoding="utf-8")
    assert "2 of 3 programs rendered" in index
    for title in ("ch01/double.metta", "ch01/only-defines.metta", "ch02/twice.metta"):
        assert title in index
    # The chapters are the corpus's own directories, each carrying its tally.
    assert "ch01</h2>" not in index
    assert "ch01 &middot; 1/2" in index
    assert "ch02 &middot; 1/1" in index


def test_a_program_that_never_returns_is_bounded_by_its_deadline(tmp_path):
    """A corpus holds servers and loops, and one of them must not take the run.

    The deadline is the whole point of rendering each program in its own
    process: a single engine cannot be interrupted from the outside once a
    program has stopped answering.
    """
    sources = tmp_path / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch01" / "spins.metta").write_text(
        "(= (spin) (spin))\n!(spin)\n", encoding="utf-8"
    )

    entries = write_gallery(sources, tmp_path / "out", timeout=5.0)
    assert len(entries) == 1
    assert not entries[0].rendered
    assert entries[0].refusal is not None


def test_a_renderer_killed_by_a_signal_says_the_engine_crashed(tmp_path, monkeypatch):
    """A native crash leaves no traceback to quote, so the signal is the report.

    The engine segfaulted partway through a corpus walk on 2026-09-02, on a
    program that renders perfectly on its own. `the renderer exited -11` reads
    as a program this tool cannot draw; it was the engine dying underneath it,
    and only the signal number said so.
    """
    monkeypatch.setattr(
        gallery, "_DRIVER", "import os, signal\nos.kill(os.getpid(), signal.SIGSEGV)"
    )
    sources = tmp_path / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch01" / "crashes.metta").write_text("!(anything)\n", encoding="utf-8")

    entries = write_gallery(sources, tmp_path / "out", timeout=30.0)

    assert len(entries) == 1
    assert not entries[0].rendered
    assert entries[0].refusal == (
        f"the engine crashed: {signal.strsignal(signal.SIGSEGV)}"
    )


def test_one_programs_definitions_never_reach_the_next(tmp_path):
    """Each program is drawn against its own engine, not the one before it.

    Examples register operations, open spaces and start loops, so a shared
    engine would draw the tenth program against nine programs' leftovers.
    """
    sources = tmp_path / "corpus"
    (sources / "ch01").mkdir(parents=True)
    (sources / "ch01" / "defines-shared.metta").write_text(
        "(= (shared) 1)\n!(shared)\n", encoding="utf-8"
    )
    (sources / "ch01" / "wants-shared.metta").write_text(
        "!(shared)\n", encoding="utf-8"
    )

    entries = write_gallery(sources, tmp_path / "out")
    outcomes = {entry.title: entry.rendered for entry in entries}
    assert outcomes["ch01/defines-shared.metta"] is True
    # `shared` was defined by the file before it and must not answer here.
    assert outcomes["ch01/wants-shared.metta"] is False


def test_a_missing_corpus_is_named_rather_than_producing_an_empty_gallery(tmp_path):
    with pytest.raises(NotADirectoryError, match="no MeTTa corpus"):
        write_gallery(tmp_path / "absent", tmp_path / "out")


def test_one_render_answers_its_own_refusal_instead_of_raising(tmp_path):
    sources = tmp_path / "corpus"
    sources.mkdir()
    program = sources / "broken.metta"
    program.write_text("(= (only) 1)\n", encoding="utf-8")

    entry = render(
        program, tmp_path / "broken.html", title="broken.metta", timeout=30.0
    )
    assert not entry.rendered
    assert entry.refusal is not None
