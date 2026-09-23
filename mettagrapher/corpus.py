"""Purpose: index a directory of MeTTa programs into browsable examples, and
name every head each program offers the animator.
Assumes: PeTTa's reader is available, because deciding what a program's heads
are means parsing it; scanning does not evaluate anything.
Guarantees: every ``.metta`` file under the root is listed, including one that
does not parse, which carries its refusal instead of disappearing; slugs are
the relative paths, so they are stable across scans and safe to use as ids.
Fails when: the root is not a directory, or a slug names a path outside it.
Decides: `_fixtures` directories are skipped, which is what the corpus's own
runners do with their deliberate negative controls.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from .serialize import parse_program_tops, query_indexes, traced_claim


@dataclass(frozen=True)
class Example:
    """One program in a corpus, and the heads it offers the animator."""

    path: Path
    #: The relative path, "/"-joined. Stable, and the id the browser sends back.
    slug: str
    #: The directory the program sits in, relative to the corpus root, and
    #: empty for a program at the root. This is the whole directory rather than
    #: its first part: PeTTa's corpus nests a chapter into sections, and nine
    #: programs whose names all begin `04-01-a-space-is-where-a-program-lives/`
    #: are indistinguishable in a sidebar once the row truncates.
    chapter: str
    #: The file's own name, which is what a reader recognises.
    name: str
    source: str
    #: One entry per traceable head, holding the claim that head is about, so
    #: `!(test (fact 5) 120)` reads as `(fact 5)`.
    heads: tuple[str, ...]
    refusal: str | None = None

    def summary(self) -> dict[str, object]:
        """The index record: everything but the source, which is fetched later."""
        return {
            "slug": self.slug,
            "chapter": self.chapter,
            "name": self.name,
            "heads": len(self.heads),
            "refusal": self.refusal,
        }


def read(path: Path, slug: str) -> Example:
    """Index one program, answering its refusal rather than raising it."""
    chapter, _, name = slug.rpartition("/")
    try:
        source = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as error:
        return Example(path, slug, chapter, name, "", (), f"{type(error).__name__}: {error}")
    try:
        forms = parse_program_tops(source)
    except ValueError as error:
        return Example(path, slug, chapter, name, source, (), str(error))
    indexes, _explicit = query_indexes(forms)
    if not indexes:
        return Example(
            path, slug, chapter, name, source, (),
            "the program only defines, so it has no head to reduce",
        )
    heads = tuple(str(traced_claim(forms[index].atom)) for index in indexes)
    return Example(path, slug, chapter, name, source, heads)


def scan(root: Path) -> list[Example]:
    """Index every ``.metta`` program under ``root``, in corpus order."""
    if not isinstance(root, Path):
        raise TypeError(f"corpus root must be pathlib.Path, got {type(root).__name__}")
    if not root.is_dir():
        raise NotADirectoryError(f"no MeTTa corpus at {root}")
    found = sorted(
        path for path in root.rglob("*.metta") if "_fixtures" not in path.parts
    )
    return [read(path, path.relative_to(root).as_posix()) for path in found]


def by_slug(examples: list[Example], slug: str) -> Example:
    """The one example a browser asked for, by the id the index gave it."""
    if not isinstance(slug, str):
        raise TypeError(f"example slug must be a string, got {type(slug).__name__}")
    for example in examples:
        if example.slug == slug:
            return example
    raise ValueError(f"no example named {slug!r} in this corpus")
