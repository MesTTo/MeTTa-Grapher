"""Purpose: remove PeTTa's process-local numeric variable suffixes from
rendered output while preserving author-written MeTTa variable names.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import re

from metta import Atom, Expression, Variable

_ENGINE_VARIABLE = re.compile(r"^_\d+$")
_ENGINE_VARIABLE_TEXT = re.compile(r"\$_\d+")


def canonical_atom(atom: Atom) -> Atom:
    """Rename engine-generated variables by first-appearance order."""
    if not isinstance(atom, Atom):
        raise TypeError(f"atom must be a metta Atom, got {type(atom).__name__}")
    names: dict[str, str] = {}
    rebuilt: dict[int, Atom] = {}
    stack: list[tuple[Atom, bool]] = [(atom, False)]
    while stack:
        current, expanded = stack.pop()
        identity = id(current)
        if identity in rebuilt:
            continue
        if isinstance(current, Expression):
            if not expanded:
                stack.append((current, True))
                stack.extend((child, False) for child in reversed(current.children))
                continue
            rebuilt[identity] = Expression([rebuilt[id(child)] for child in current.children])
        elif isinstance(current, Variable) and _ENGINE_VARIABLE.fullmatch(current.name):
            name = names.setdefault(current.name, f"_{len(names)}")
            rebuilt[identity] = Variable(name)
        else:
            rebuilt[identity] = current
    return rebuilt[id(atom)]


def canonical_text(text: str) -> str:
    """Rename engine-generated variables inside diagnostic text."""
    if not isinstance(text, str):
        raise TypeError(f"text must be str, got {type(text).__name__}")
    names: dict[str, str] = {}

    def replace(match: re.Match[str]) -> str:
        original = match.group(0)
        return names.setdefault(original, f"$_{len(names)}")

    return _ENGINE_VARIABLE_TEXT.sub(replace, text)
