"""Purpose: define the shared shape-preserving activation-glow policy.
Guarantees: activation uses a slightly dilated and softly blurred copy of the
active SVG silhouette; invalid geometry fails before rendering.
[source: https://github.com/performous/performous/blob/4451926e81e0988eca4989dbae9f9ab9a0c996be/data/themes/default/notebarfs_hi.svg#L70-L121; commit=38f03d832023bf39bf17ede216179c7a0e568247]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ActivationGlow:
    """Geometry and opacity for the active expression's silhouette."""

    expansion: float = 2.5
    blur: float = 0.85
    opacity: float = 0.52

    def __post_init__(self) -> None:
        for name in ("expansion", "blur", "opacity"):
            value = getattr(self, name)
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
            ):
                raise ValueError(f"{name} must be a finite number")
        if self.expansion <= 0:
            raise ValueError("expansion must be greater than 0")
        if self.blur < 0:
            raise ValueError("blur must be non-negative")
        if not 0 <= self.opacity <= 1:
            raise ValueError("opacity must be from 0 through 1")

    def to_json(self) -> dict[str, float]:
        """Return the browser spelling of this validated policy."""
        return {
            "expansion": self.expansion,
            "blur": self.blur,
            "opacity": self.opacity,
        }


DEFAULT_ACTIVATION_GLOW = ActivationGlow()


def require_activation_glow(value: Any) -> ActivationGlow:
    """Return an activation policy or fail at the public API boundary."""
    if not isinstance(value, ActivationGlow):
        raise TypeError(
            "activation_glow must be an ActivationGlow, got "
            f"{type(value).__name__}"
        )
    return value
