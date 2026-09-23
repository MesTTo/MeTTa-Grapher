"""Purpose: resolve grapher policy from ordinary equations in a PeTTa space.
Assumes: setting equations use ``(= (setting FAMILY KEY) VALUE)`` heads and an
optional ``animation-progress`` equation is pure.
Guarantees: only equations stored directly in the selected named space override
typed defaults; missing values fall back, while empty, ambiguous, unknown, or
ill-typed settings fail with the setting path in the error. The animation law
is compiled through PeTTa's bound function namespace for offline renderers.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_settings.py tests/test_motion.py; commit=a3976d4d20143472fb9aafd3cb9b2019fe58f47e]
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

from metta import Atom, Expression, Grounded, S, Space, Symbol

from .activation import (
    DEFAULT_ACTIVATION_GLOW,
    ActivationGlow,
    require_activation_glow,
)
from .gif import (
    DEFAULT_HOLD_MS,
    DEFAULT_MAX_FRAMES,
    DEFAULT_MORPH_MS,
    DEFAULT_STEP_MS,
)
from .field import (
    CAMERA_RELEASE,
    MAX_STAGE_GROWTH,
    MAX_ZOOM,
    MIN_SCALE,
    PACK_EFFORT,
)
from .reduction import DEFAULT_MAX_EVENTS
from .motion import (
    DEFAULT_PROGRESS_CURVE,
    DEFAULT_SETTLE_CURVE,
    ProgressCurve,
    SettleCurve,
    compile_progress_curve,
    compile_settle_curve,
    require_progress_curve,
    require_settle_curve,
)
from .substitution import (
    DEFAULT_SUBSTITUTION_MOTION,
    SubstitutionMotion,
    require_substitution_motion,
)

DEFAULT_SETTINGS_SPACE = "&mettagrapher"

_MAX_DIMENSION = 4096
_MAX_FRAMES = 360
_MAX_STEPS = 10_000
_MAX_EVENTS = 10_000_000
_MAX_INFERENCES = 1_000_000_000
_MAX_MILLISECONDS = 60_000


def _integer(name: str, value: Any, maximum: int) -> None:
    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or not 1 <= value <= maximum
    ):
        raise ValueError(
            f"{name} must be an integer from 1 to {maximum}, got {value!r}"
        )


def _milliseconds(name: str, value: Any, *, positive: bool = False) -> None:
    lower = 1 if positive else 0
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or not lower <= value <= _MAX_MILLISECONDS
    ):
        raise ValueError(
            f"{name} must be a finite number from {lower} to {_MAX_MILLISECONDS}, "
            f"got {value!r}"
        )


#: Past this the image stops being one anyone can look at: the stage is
#: already allowed to be sixteen times the nominal one in each direction.
_MAX_STAGE_GROWTH = 16.0


@dataclass(frozen=True)
class GrapherSettings:
    """The typed fallback and resolved value of ``&mettagrapher`` equations."""

    gif_view: str = "blocks"
    editor_view: str = "graph"
    width: int = 720
    scale: float = 1.0
    frames_per_step: int | None = None
    max_frames: int = DEFAULT_MAX_FRAMES
    max_steps: int = 300
    max_events: int = DEFAULT_MAX_EVENTS
    #: The engine steps ONE evidence channel may spend on one call. The
    #: derivation is meta-interpreted and searches: deriving
    #: `(compilefib)`, which compiles a `fib` and then calls it, does not
    #: return at all, while the same derivation under a bound refuses in
    #: 0.07s at 1e6 and 1.27s at 2e7
    #: [measured 2026-09-03, ai-tmp/probe_derivation_bound.py]. A channel
    #: that reaches the bound costs detail and says so, exactly as one
    #: that exceeds `max_events` does.
    max_inferences: int = 2_000_000
    show_pruned: bool = False
    #: How long the packer may search for the arrangement that draws the
    #: forms largest, in DETERMINISTIC time rather than seconds, so the same
    #: program packs the same way on a fast machine and a slow one. CP-SAT
    #: is anytime and the greedy placement is hinted in, so a smaller budget
    #: costs how large the drawing is and never the drawing itself; 0 takes
    #: the greedy answer.
    pack_effort: float = PACK_EFFORT
    #: The smallest a graph node is drawn and how far the stage may grow to
    #: reach it. Both default to `field`'s, which is where they are documented.
    min_scale: float = MIN_SCALE
    max_stage_growth: float = MAX_STAGE_GROWTH
    hold_ms: float = DEFAULT_HOLD_MS
    step_ms: float = DEFAULT_STEP_MS
    morph_ms: float = DEFAULT_MORPH_MS
    #: How much the camera may zoom back IN from one turn to the next. It pulls
    #: OUT at once, because not pulling out crops. 1.0 holds the whole run at
    #: its widest moment; a large number is a raw per-turn fit, which snaps.
    camera_release: float = CAMERA_RELEASE
    #: How much a form that is NOT the call being reduced drifts toward
    #: the middle of what is on screen once a neighbour arrives or leaves.
    #: 1 is the damped physical settling `field.drifted` describes; 0 holds
    #: everything still and moves only what the active call lands on, so
    #: the gap a call leaves when it answers stands open for the rest of
    #: the run.
    drift: float = 1.0
    autoplay: bool = True
    loop: bool = False
    progress_curve: ProgressCurve = DEFAULT_PROGRESS_CURVE
    #: How a form TRAVELS, which is allowed to overshoot where the
    #: progress curve is not.
    settle_curve: SettleCurve = DEFAULT_SETTLE_CURVE
    activation_glow: ActivationGlow = DEFAULT_ACTIVATION_GLOW
    substitution_motion: SubstitutionMotion = DEFAULT_SUBSTITUTION_MOTION

    def __post_init__(self) -> None:
        if self.gif_view not in ("blocks", "graph", "side-by-side"):
            raise ValueError(
                "gif_view must be 'blocks', 'graph', or 'side-by-side', got "
                f"{self.gif_view!r}"
            )
        if self.editor_view not in ("graph", "blocks"):
            raise ValueError(
                f"editor_view must be 'graph' or 'blocks', got {self.editor_view!r}"
            )
        _integer("width", self.width, _MAX_DIMENSION)
        if (
            isinstance(self.scale, bool)
            or not isinstance(self.scale, (int, float))
            or not math.isfinite(self.scale)
            or self.scale <= 0
        ):
            raise ValueError(
                f"scale must be a finite number greater than 0, got {self.scale!r}"
            )
        scaled_width = round(self.width * self.scale)
        _integer("scaled width", scaled_width, _MAX_DIMENSION)
        # A floor above MAX_ZOOM can never be reached, and a growth limit below
        # 1 would shrink the very thing it is asked to protect; both are
        # mistakes worth naming here rather than silently doing nothing.
        if (
            isinstance(self.min_scale, bool)
            or not isinstance(self.min_scale, (int, float))
            or not math.isfinite(self.min_scale)
            or not 0 <= self.min_scale <= MAX_ZOOM
        ):
            raise ValueError(
                f"min_scale must be a number from 0 to {MAX_ZOOM}, "
                f"got {self.min_scale!r}"
            )
        if (
            isinstance(self.max_stage_growth, bool)
            or not isinstance(self.max_stage_growth, (int, float))
            or not math.isfinite(self.max_stage_growth)
            or not 1 <= self.max_stage_growth <= _MAX_STAGE_GROWTH
        ):
            raise ValueError(
                f"max_stage_growth must be a number from 1 to {_MAX_STAGE_GROWTH}, "
                f"got {self.max_stage_growth!r}"
            )
        if self.frames_per_step is not None:
            _integer("frames_per_step", self.frames_per_step, _MAX_FRAMES)
        _integer("max_frames", self.max_frames, _MAX_FRAMES)
        _integer("max_steps", self.max_steps, _MAX_STEPS)
        _integer("max_events", self.max_events, _MAX_EVENTS)
        _integer("max_inferences", self.max_inferences, _MAX_INFERENCES)
        for name in ("show_pruned", "autoplay", "loop"):
            if not isinstance(getattr(self, name), bool):
                raise TypeError(
                    f"{name} must be bool, got {type(getattr(self, name)).__name__}"
                )
        _milliseconds("hold_ms", self.hold_ms)
        _milliseconds("step_ms", self.step_ms, positive=True)
        _milliseconds("morph_ms", self.morph_ms)
        if (
            isinstance(self.pack_effort, bool)
            or not isinstance(self.pack_effort, (int, float))
            or not math.isfinite(self.pack_effort)
            or self.pack_effort < 0
        ):
            raise ValueError(
                f"pack_effort must be a non-negative number, got {self.pack_effort!r}"
            )
        if (
            isinstance(self.drift, bool)
            or not isinstance(self.drift, (int, float))
            or not math.isfinite(self.drift)
            or not 0.0 <= self.drift <= 1.0
        ):
            raise ValueError(
                f"drift must be a number from 0 to 1, got {self.drift!r}"
            )
        if (
            isinstance(self.camera_release, bool)
            or not isinstance(self.camera_release, (int, float))
            or not math.isfinite(self.camera_release)
            or self.camera_release < 1
        ):
            raise ValueError(
                "camera_release must be a finite number of at least 1, got "
                f"{self.camera_release!r}"
            )
        require_progress_curve(self.progress_curve)
        require_settle_curve(self.settle_curve)
        require_activation_glow(self.activation_glow)
        require_substitution_motion(self.substitution_motion)

    def to_json(self) -> dict[str, Any]:
        """Return grouped MeTTa-setting names for diagnostics and browser data."""
        return {
            "output": {
                "view": self.gif_view,
                "width": self.width,
                "scale": self.scale,
                "maxFrames": self.max_frames,
                "packEffort": self.pack_effort,
            },
            "editor": {"view": self.editor_view},
            "animation": {
                "framesPerStep": self.frames_per_step,
                "holdMs": self.hold_ms,
                "stepMs": self.step_ms,
                "morphMs": self.morph_ms,
                "cameraRelease": self.camera_release,
                "drift": self.drift,
                "progressCurve": self.progress_curve.to_json(),
                "settleCurve": self.settle_curve.to_json(),
            },
            "evaluation": {
                "maxSteps": self.max_steps,
                "maxEvents": self.max_events,
                "maxInferences": self.max_inferences,
                "showPruned": self.show_pruned,
            },
            "playback": {"autoplay": self.autoplay, "loop": self.loop},
            "activationGlow": self.activation_glow.to_json(),
            "substitutionMotion": self.substitution_motion.to_json(),
        }


DEFAULT_GRAPHER_SETTINGS = GrapherSettings()


def _grounded(atom: Atom, path: str) -> Any:
    if not isinstance(atom, Grounded):
        raise TypeError(f"{path} must evaluate to a grounded value, got {atom}")
    return atom.value


def _float(atom: Atom, path: str) -> float:
    value = _grounded(atom, path)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{path} must evaluate to a number, got {atom}")
    if not math.isfinite(value):
        raise ValueError(f"{path} must evaluate to a finite number, got {atom}")
    return float(value)


def _int(atom: Atom, path: str) -> int:
    value = _grounded(atom, path)
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{path} must evaluate to an integer, got {atom}")
    return value


def _bool(atom: Atom, path: str) -> bool:
    value = _grounded(atom, path)
    if not isinstance(value, bool):
        raise TypeError(f"{path} must evaluate to True or False, got {atom}")
    return value


def _choice(*choices: str) -> Callable[[Atom, str], str]:
    def read(atom: Atom, path: str) -> str:
        value = str(atom) if isinstance(atom, Symbol) else _grounded(atom, path)
        if not isinstance(value, str) or value not in choices:
            joined = ", ".join(repr(choice) for choice in choices)
            raise ValueError(f"{path} must evaluate to one of {joined}, got {atom}")
        return value

    return read


def _optional_int(atom: Atom, path: str) -> int | None:
    if isinstance(atom, Symbol) and str(atom) == "auto":
        return None
    return _int(atom, path)


Reader = Callable[[Atom, str], Any]
SettingSpec = tuple[str, Reader]

_SETTING_SPECS: dict[tuple[str, str], SettingSpec] = {
    ("output", "view"): ("gif_view", _choice("blocks", "graph", "side-by-side")),
    ("output", "width"): ("width", _int),
    ("output", "scale"): ("scale", _float),
    ("output", "max-frames"): ("max_frames", _int),
    ("output", "min-scale"): ("min_scale", _float),
    ("output", "max-stage-growth"): ("max_stage_growth", _float),
    ("output", "pack-effort"): ("pack_effort", _float),
    ("editor", "view"): ("editor_view", _choice("graph", "blocks")),
    ("animation", "frames-per-step"): ("frames_per_step", _optional_int),
    ("animation", "hold-ms"): ("hold_ms", _float),
    ("animation", "step-ms"): ("step_ms", _float),
    ("animation", "morph-ms"): ("morph_ms", _float),
    ("animation", "camera-release"): ("camera_release", _float),
    ("animation", "drift"): ("drift", _float),
    ("evaluation", "max-steps"): ("max_steps", _int),
    ("evaluation", "max-events"): ("max_events", _int),
    ("evaluation", "max-inferences"): ("max_inferences", _int),
    ("evaluation", "show-pruned"): ("show_pruned", _bool),
    ("playback", "autoplay"): ("autoplay", _bool),
    ("playback", "loop"): ("loop", _bool),
}

_ACTIVATION_SPECS: dict[str, tuple[str, Reader]] = {
    "expansion": ("expansion", _float),
    "blur": ("blur", _float),
    "opacity": ("opacity", _float),
}

_SUBSTITUTION_SPECS: dict[str, tuple[str, Reader]] = {
    "curve-distance-ratio": ("curve_distance_ratio", _float),
    "curve-min-bend": ("curve_min_bend", _float),
    "curve-max-bend": ("curve_max_bend", _float),
    "fan-spacing": ("fan_spacing", _float),
    "overlap-padding": ("overlap_padding", _float),
    "stroke-width": ("stroke_width", _float),
    "target-stroke-width": ("target_stroke_width", _float),
    "target-glow-start": ("target_glow_start", _float),
    "target-glow-exit-fraction": ("target_glow_exit_fraction", _float),
    "route-opacity": ("route_opacity", _float),
    "source-opacity": ("source_opacity", _float),
    "source-anchor-ratio": ("source_anchor_ratio", _float),
    "materialize-scale-start": ("materialize_scale_start", _float),
    "materialize-move-start": ("materialize_move_start", _float),
    "fanout-split-start-ratio": ("fanout_split_start_ratio", _float),
    "fanout-split-end-ratio": ("fanout_split_end_ratio", _float),
    "arrow-length-ratio": ("arrow_length_ratio", _float),
    "arrow-min-length": ("arrow_min_length", _float),
    "arrow-max-length": ("arrow_max_length", _float),
    "arrow-width-ratio": ("arrow_width_ratio", _float),
    "arrow-reveal-start": ("arrow_reveal_start", _float),
    "trail-opacity": ("trail_opacity", _float),
    "trail-ghost-opacity": ("trail_ghost_opacity", _float),
    "enter-fraction": ("enter_fraction", _float),
    "exit-fraction": ("exit_fraction", _float),
    "arrival-stagger": ("arrival_stagger", _float),
    "path-samples": ("path_samples", _int),
}

def _setting_path(atom: Atom) -> tuple[str, str] | None:
    if not isinstance(atom, Expression) or not atom.children:
        return None
    if isinstance(atom.children[0], Symbol) and str(atom.children[0]) == "setting":
        raise ValueError(
            f"&mettagrapher settings must be equations, got stored fact {atom}"
        )
    if not (
        len(atom.children) == 3
        and isinstance(atom.children[0], Symbol)
        and str(atom.children[0]) == "="
        and isinstance(atom.children[1], Expression)
    ):
        return None
    head = atom.children[1]
    if not head.children or not (
        isinstance(head.children[0], Symbol) and str(head.children[0]) == "setting"
    ):
        return None
    if len(head.children) != 3 or not all(
        isinstance(child, Symbol) for child in head.children[1:]
    ):
        raise ValueError(
            f"&mettagrapher setting heads must be (setting FAMILY KEY), got {head}"
        )
    return str(head.children[1]), str(head.children[2])


def _settings_space(context: Space, name: str) -> Space:
    if not isinstance(context, Space):
        raise TypeError(f"context must be a metta Space, got {type(context).__name__}")
    if not isinstance(name, str) or not name.startswith("&"):
        raise ValueError(
            f"settings_space must be a MeTTa space name starting with &, got {name!r}"
        )
    return context.metta.space(name)


def settings_from_space(
    context: Space,
    settings_space: str = DEFAULT_SETTINGS_SPACE,
    *,
    fallback: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
) -> GrapherSettings:
    """Evaluate locally declared setting equations and merge them over fallback."""
    if not isinstance(fallback, GrapherSettings):
        raise TypeError(
            f"fallback must be a GrapherSettings, got {type(fallback).__name__}"
        )
    configuration = _settings_space(context, settings_space)
    return settings_from_configuration(configuration, fallback=fallback)


def settings_from_configuration(
    configuration: Space,
    *,
    fallback: GrapherSettings = DEFAULT_GRAPHER_SETTINGS,
) -> GrapherSettings:
    """Resolve settings from an already opened configuration-space handle."""
    if not isinstance(configuration, Space):
        raise TypeError(
            f"configuration must be a metta Space, got {type(configuration).__name__}"
        )
    if not isinstance(fallback, GrapherSettings):
        raise TypeError(
            f"fallback must be a GrapherSettings, got {type(fallback).__name__}"
        )
    declared: set[tuple[str, str]] = set()
    for atom in configuration.atoms():
        path = _setting_path(atom)
        if path is None:
            continue
        if (
            path not in _SETTING_SPECS
            and not (path[0] == "substitution" and path[1] in _SUBSTITUTION_SPECS)
            and not (path[0] == "activation" and path[1] in _ACTIVATION_SPECS)
        ):
            raise ValueError(
                f"unsupported {configuration.name} setting "
                f"(setting {path[0]} {path[1]})"
            )
        declared.add(path)
    progress_curve = compile_progress_curve(configuration)
    settle_curve = compile_settle_curve(configuration)
    if (
        not declared
        and progress_curve == fallback.progress_curve
        and settle_curve == fallback.settle_curve
    ):
        return fallback

    settings_changes: dict[str, Any] = {}
    activation_changes: dict[str, Any] = {}
    motion_changes: dict[str, Any] = {}
    for family, key in sorted(declared):
        path = f"(setting {family} {key})"
        query = S.setting(S[family], S[key])
        answers = configuration.eval(query)
        if len(answers) != 1:
            raise ValueError(
                f"{configuration.name} {path} must evaluate to exactly one value, "
                f"got {len(answers)}"
            )
        if family == "substitution":
            attribute, reader = _SUBSTITUTION_SPECS[key]
            motion_changes[attribute] = reader(answers[0], path)
        elif family == "activation":
            attribute, reader = _ACTIVATION_SPECS[key]
            activation_changes[attribute] = reader(answers[0], path)
        else:
            attribute, reader = _SETTING_SPECS[(family, key)]
            settings_changes[attribute] = reader(answers[0], path)
    motion = replace(fallback.substitution_motion, **motion_changes)
    activation = replace(fallback.activation_glow, **activation_changes)
    return replace(
        fallback,
        progress_curve=progress_curve,
        settle_curve=settle_curve,
        activation_glow=activation,
        substitution_motion=motion,
        **settings_changes,
    )


def require_grapher_settings(value: Any) -> GrapherSettings:
    """Return a settings value or fail at the public API boundary."""
    if not isinstance(value, GrapherSettings):
        raise TypeError(
            f"settings must be a GrapherSettings, got {type(value).__name__}"
        )
    return value


def override_settings(
    settings: GrapherSettings,
    **overrides: Any,
) -> GrapherSettings:
    """Apply non-None explicit API values over resolved MeTTa settings."""
    require_grapher_settings(settings)
    unknown = set(overrides).difference(GrapherSettings.__dataclass_fields__)
    if unknown:
        raise TypeError(f"unknown GrapherSettings override(s): {sorted(unknown)!r}")
    changes = {name: value for name, value in overrides.items() if value is not None}
    return replace(settings, **changes) if changes else settings
