"""Purpose: test bootstrap for the pettagrapher repository. Locates the petta
library and the PeTTa runtime in a sibling checkout (or through the
PETTA_PYTHON and PETTA_PATH environment variables) and provides the same
`metta` fixture the library's own suite uses.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

import os
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1]


def _petta_python() -> Path:
    override = os.environ.get("PETTA_PYTHON")
    candidates = [Path(override)] if override else [
        HERE.parent / "PyPeTTa1" / "PeTTa" / "python",
        HERE.parent / "PeTTa" / "python",
    ]
    for candidate in candidates:
        if (candidate / "petta" / "__init__.py").exists():
            return candidate
    raise RuntimeError(
        "petta was not found; set PETTA_PYTHON to a PeTTa checkout's "
        "python/ directory"
    )


_PYTHON = _petta_python()
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(_PYTHON))
os.environ.setdefault("PETTA_PATH", str(_PYTHON.parent))


@pytest.fixture(scope="session")
def metta():
    from petta import MeTTa

    return MeTTa(petta_path=os.environ["PETTA_PATH"])
