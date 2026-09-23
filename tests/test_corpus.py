"""Purpose: prove a directory of MeTTa programs indexes into browsable
examples, that a program's listed heads are the ones the editor actually
animates, and that a program which cannot be indexed is listed with its reason
rather than dropped.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from pathlib import Path

import pytest

from mettagrapher.corpus import by_slug, read, scan
from mettagrapher.serialize import prepare_source_query


def _corpus(root: Path) -> Path:
    sources = root / "corpus"
    (sources / "ch01" / "01-first-section").mkdir(parents=True)
    (sources / "ch02").mkdir(parents=True)
    (sources / "_fixtures").mkdir(parents=True)
    (sources / "ch01" / "01-first-section" / "double.metta").write_text(
        "(= (double $x) (+ $x $x))\n!(test (double 4) 8)\n!(double 5)\n",
        encoding="utf-8",
    )
    (sources / "ch01" / "only-defines.metta").write_text(
        "(= (unused $x) $x)\n", encoding="utf-8"
    )
    (sources / "ch02" / "twice.metta").write_text(
        "(= (twice $x) (* 2 $x))\n!(twice 3)\n", encoding="utf-8"
    )
    (sources / "_fixtures" / "control.metta").write_text("!(deliberate", encoding="utf-8")
    return sources


def test_a_program_is_named_by_its_file_and_grouped_by_its_directory(tmp_path):
    """A corpus nests sections inside chapters, and a sidebar row is narrow.

    Grouping by the first path part alone leaves nine rows all reading
    `04-01-a-space-is-where-a-program-lives/...` and truncating identically.
    """
    examples = scan(_corpus(tmp_path))

    assert [example.slug for example in examples] == [
        "ch01/01-first-section/double.metta",
        "ch01/only-defines.metta",
        "ch02/twice.metta",
    ]
    nested = examples[0]
    assert nested.chapter == "ch01/01-first-section"
    assert nested.name == "double.metta"
    assert examples[1].chapter == "ch01"


def test_a_head_is_the_computation_its_assertion_is_about(tmp_path):
    """PeTTa's own corpus ends nearly every program in `!(test <form> <value>)`.

    The form on the left is the program and the value on the right is the
    claim, so animating the wrapper draws the comparison and hides the
    program.
    """
    examples = scan(_corpus(tmp_path))

    assert by_slug(examples, "ch01/01-first-section/double.metta").heads == (
        "(double 4)",
        "(double 5)",
    )


def test_every_listed_head_is_the_one_the_editor_animates(tmp_path, metta):
    """The index and the trace must not carry two copies of the head rule.

    A browser that numbers a program's heads and a server that resolves the
    number are the same rule read twice; if they disagree, clicking the second
    head plays the third.
    """
    example = by_slug(scan(_corpus(tmp_path)), "ch01/01-first-section/double.metta")

    for index, head in enumerate(example.heads):
        with metta.copy() as scratch:
            query, skipped = prepare_source_query(scratch, example.source, index)
            assert str(query) == head
            assert skipped == []


def test_a_program_with_no_head_is_listed_with_its_reason(tmp_path):
    example = by_slug(scan(_corpus(tmp_path)), "ch01/only-defines.metta")

    assert example.heads == ()
    assert example.refusal is not None
    assert "only defines" in example.refusal


def test_a_program_that_does_not_parse_is_listed_rather_than_dropped(tmp_path):
    sources = tmp_path / "corpus"
    sources.mkdir()
    (sources / "broken.metta").write_text("!(unbalanced\n", encoding="utf-8")

    examples = scan(sources)

    assert len(examples) == 1
    assert examples[0].slug == "broken.metta"
    assert examples[0].chapter == ""
    assert examples[0].refusal is not None
    assert examples[0].heads == ()


def test_the_corpus_skips_the_deliberate_negative_controls(tmp_path):
    """`_fixtures` holds programs written to fail, which the corpus's own
    runners exclude too.
    """
    slugs = {example.slug for example in scan(_corpus(tmp_path))}

    assert not any(slug.startswith("_fixtures/") for slug in slugs)


def test_the_summary_carries_the_index_but_never_the_source(tmp_path):
    """Only the index travels with the page; a program's text is fetched when
    it is opened, so a large corpus does not become a large page.
    """
    summary = by_slug(scan(_corpus(tmp_path)), "ch02/twice.metta").summary()

    assert summary == {
        "slug": "ch02/twice.metta",
        "chapter": "ch02",
        "name": "twice.metta",
        "heads": 1,
        "refusal": None,
    }


def test_an_unknown_slug_is_refused_by_name(tmp_path):
    examples = scan(_corpus(tmp_path))

    with pytest.raises(ValueError, match="no example named 'ch02/absent.metta'"):
        by_slug(examples, "ch02/absent.metta")


def test_a_missing_corpus_is_named_rather_than_indexing_nothing(tmp_path):
    with pytest.raises(NotADirectoryError, match="no MeTTa corpus"):
        scan(tmp_path / "absent")


def test_an_unreadable_program_carries_its_own_failure(tmp_path):
    """Indexing a directory must not stop at the first file it cannot read."""
    missing = tmp_path / "gone.metta"

    example = read(missing, "gone.metta")

    assert example.refusal is not None
    assert "FileNotFoundError" in example.refusal
    assert example.source == ""
