"""Purpose: rank graph-editor symbol completions from MeTTa's common
forms, the current graph, and symbols stored in a supplied PeTTa space.
Guarantees: known_symbols consumes the public Space collection protocol and
never depends on the hidden atoms implementation module.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from metta import Atom, Expression, Symbol

STDLIB = (
    "if",
    "case",
    "let",
    "let*",
    "match",
    "superpose",
    "collapse",
    "empty",
    "unify",
    "quote",
    "sealed",
    "car-atom",
    "cdr-atom",
    "cons-atom",
    "decons-atom",
    "get-type",
    "get-metatype",
    "assertEqual",
    "assertAlphaEqual",
    "add-atom",
    "remove-atom",
    "bind!",
    "new-space",
    "&self",
    "+",
    "-",
    "*",
    "/",
    "%",
    "==",
    "!=",
    "<",
    ">",
    "<=",
    ">=",
    "and",
    "or",
    "not",
)


def _atom_symbols(atom: Atom) -> set[str]:
    names: set[str] = set()
    stack = [atom]
    while stack:
        current = stack.pop()
        if isinstance(current, Symbol):
            names.add(str(current))
        elif isinstance(current, Expression):
            stack.extend(reversed(current.children))
    return names


def known_symbols(space: Any) -> set[str]:
    """Collect symbols from a PeTTa space's stored atoms and builtins."""
    try:
        atoms = iter(space)
    except TypeError as error:
        raise TypeError("space must implement the PeTTa Space collection protocol") from error
    names: set[str] = set()
    for index, atom in enumerate(atoms):
        if not isinstance(atom, Atom):
            raise TypeError(f"space item {index} must be a metta Atom")
        names.update(_atom_symbols(atom))
    builtins = getattr(space, "builtins", None)
    if callable(builtins):
        names.update(name for name in builtins() if isinstance(name, str))
    return names


def _is_subsequence(query: str, name: str) -> bool:
    position = 0
    for character in name:
        if position < len(query) and character == query[position]:
            position += 1
    return position == len(query)


def _match_score(name: str, query: str) -> int:
    if name == query:
        return 100
    if name.startswith(query):
        return 80
    if query in name:
        return 50
    return 20 if _is_subsequence(query, name) else 0


def completions_for(
    prefix: str,
    space: Any | None = None,
    limit: int = 9,
    *,
    names: Iterable[str] = (),
) -> list[str]:
    """Answer exact, prefix, substring, then subsequence matches."""
    if not isinstance(prefix, str):
        raise TypeError(f"prefix must be str, got {type(prefix).__name__}")
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 0:
        raise ValueError("completion limit must be a non-negative integer")
    query = prefix.lower()
    if not query or limit == 0:
        return []
    pool = set(STDLIB)
    for index, name in enumerate(names):
        if not isinstance(name, str):
            raise TypeError(f"names[{index}] must be str")
        pool.add(name)
    if space is not None:
        pool.update(known_symbols(space))
    scored = [
        (candidate, _match_score(candidate.lower(), query))
        for candidate in pool
    ]
    return [
        candidate
        for candidate, score in sorted(
            (item for item in scored if item[1] > 0),
            key=lambda item: (-item[1], len(item[0]), item[0]),
        )[:limit]
    ]
