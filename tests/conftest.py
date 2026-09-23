"""Purpose: test bootstrap for the pettagrapher repository. Locates the metta
library and the PeTTa runtime in the workspace checkout (or through the
METTA_PYTHON and METTA_PATH environment variables) and provides the same
`metta` fixture the library's own suite uses.
Assumes: the release named by `package.json`'s `referenceKernel.checkout` is on
disk unless METTA_PYTHON names the directory holding the `metta` package.
Guarantees: discovery either yields that one checkout or raises naming every
path it checked. It never selects a second tree, and it never lets an
already-imported `metta` from elsewhere stand in for the one it found.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import json
import os
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1]

def _pinned_checkout() -> Path:
    """The reference release `package.json` pins; provision with npm run pin-reference.

    Read rather than spelled out, so the release is named in ONE place and the
    Python, the TypeScript and the gate cannot disagree about which engine they
    are testing.
    """
    with open(HERE / "package.json") as handle:
        return HERE / json.load(handle)["referenceKernel"]["checkout"]


#: The one checkout tested against when METTA_PYTHON says nothing. There is
#: deliberately no second candidate. The list that used to sit here fell
#: through to an unrelated checkout whose `metta` package had a different
#: shape, and the ImportError that produced named a missing symbol rather
#: than the wrong tree it came from.
WORKSPACE_PYTHON = _pinned_checkout() / "extensions" / "python"

#: The library package, relative to the directory METTA_PYTHON names.
PACKAGE_MARKER = Path("metta") / "__init__.py"

#: The engine entry point, relative to a runtime tree. `metta` consults
#: whichever of the two a tree carries, so discovery accepts either.
ENGINE_MARKERS = (Path("engine") / "main.pl", Path("src") / "main.pl")


def _runtime_root(package_dir: Path) -> Path | None:
    """The PeTTa runtime tree `package_dir` belongs to, or None.

    Two shapes, both of which `metta` itself resolves: a wheel bundles the
    runtime under `metta/_runtime`, and a source checkout keeps it at the
    checkout root, two levels above `extensions/python`.
    """
    for root in (package_dir / "metta" / "_runtime", package_dir.parent.parent):
        if any((root / marker).exists() for marker in ENGINE_MARKERS):
            return root
    return None


def _refuse(candidate: Path, source: str, reason: str) -> RuntimeError:
    """Build the one refusal, naming what was wanted and where it was sought."""
    hint = ""
    if (candidate / "extensions" / "python" / PACKAGE_MARKER).exists():
        hint = (
            f"\n{candidate} IS a PeTTa checkout, but METTA_PYTHON names the\n"
            f"directory holding the `metta` package, one level further in:\n"
            f"  {candidate / 'extensions' / 'python'}\n"
        )
    elif (candidate / "metta" / "__init__.py").exists() or (
        candidate / "python" / "metta" / "__init__.py"
    ).exists():
        hint = (
            f"\n{candidate} carries the older layout, which kept the library\n"
            f"at python/metta. It moved to extensions/python and the package is\n"
            f"named `metta`; a checkout without that move is too old for this\n"
            f"suite, whatever else it can still import.\n"
        )
    return RuntimeError(
        f"the PeTTa workspace checkout was not found: {reason}.\n"
        f"  source:  {source}\n"
        f"  looked at:  {candidate}\n"
        f"  wanted:  {PACKAGE_MARKER}  (the library package)\n"
        f"           ../../engine/main.pl or ../../src/main.pl  (its engine)\n"
        f"{hint}"
        f"\nSet METTA_PYTHON to the directory holding the `metta` package:\n"
        f"  METTA_PYTHON={WORKSPACE_PYTHON}\n"
        f"\nThere is no second candidate on purpose. Discovery used to fall\n"
        f"through to whatever else was on disk, and a wrong checkout fails\n"
        f"later, somewhere that says nothing about the cause."
    )


def _petta_python() -> tuple[Path, Path]:
    """The directory holding the `metta` package and its runtime tree.

    Refuses with the paths it checked rather than trying anywhere else.
    """
    override = os.environ.get("METTA_PYTHON")
    candidate = (Path(override) if override else WORKSPACE_PYTHON).expanduser()
    candidate = candidate.resolve()
    source = "METTA_PYTHON" if override else f"the workspace beside {HERE}"

    if not (candidate / PACKAGE_MARKER).exists():
        raise _refuse(candidate, source, f"no {PACKAGE_MARKER} there")
    runtime = _runtime_root(candidate)
    if runtime is None:
        raise _refuse(
            candidate, source, "the `metta` package is there but its engine is not"
        )
    return candidate, runtime


_PYTHON, _RUNTIME = _petta_python()
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(_PYTHON))
os.environ.setdefault("METTA_PATH", str(_RUNTIME))
# Exported so a subprocess this suite starts (an example, the packaged
# CLI) discovers the same checkout instead of repeating the search and
# possibly landing somewhere else.
os.environ.setdefault("METTA_PYTHON", str(_PYTHON))

# Confirm the `metta` that actually imports is the one discovered above. A
# copy already imported by a plugin, or installed earlier on sys.path, would
# otherwise answer here, and every later failure would describe that copy's
# surface while naming nothing that leads back to it.
import metta as _metta

_IMPORTED_FROM = Path(_metta.__file__).resolve().parent.parent
if _IMPORTED_FROM != _PYTHON:
    raise RuntimeError(
        f"`import metta` answered a different tree than discovery found.\n"
        f"  discovered:  {_PYTHON}\n"
        f"  imported:    {_IMPORTED_FROM}\n"
        f"Something imported `metta` before this conftest ran, or an "
        f"installed copy shadows the checkout. Uninstall it, or point "
        f"METTA_PYTHON at the copy you mean to test against."
    )


@pytest.fixture(scope="session")
def metta():
    """The context home on the discovered runtime, as PeTTa's own suite spells
    it. ``Space(metta_path=...)`` owns ``&self`` without consuming the first
    generated child-space name.
    """
    return _metta.Space(metta_path=os.environ["METTA_PATH"])
