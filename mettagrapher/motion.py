"""Purpose: compile PeTTa-authored animation progress into an offline curve.
Assumes: ``animation-progress`` is pure and answers one finite number for each
input from 0 through 1.
Guarantees: the sampled curve starts at 0, ends at 1, never moves backwards,
and uses the same piecewise-linear interpolation in Python and browser output.
[source: https://www.w3.org/TR/2024/WD-css-easing-2-20240829/#linear-easing-function-output; commit=ddf32421b12b353b375265742044d656a455031f]
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_motion.py tests/test_settings.py; commit=ddf32421b12b353b375265742044d656a455031f]
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from metta import Expression, Space, Symbol
from metta.errors import EngineError

ANIMATION_PROGRESS = "animation-progress"
#: The second law: how a form TRAVELS, as opposed to how everything else about
#: a step is timed. It is separate because it is allowed to overshoot, and
#: overshooting a colour or an opacity is meaningless where overshooting a
#: position is the whole point of it.
ANIMATION_SETTLE = "animation-settle"
CURVE_SAMPLE_COUNT = 65
_ENDPOINT_TOLERANCE = 1e-9

#: How far past its destination a form may travel before coming back. Enough
#: to read as give, little enough that nothing looks thrown: the default law
#: overshoots by 4.7%.
SETTLE_OVERSHOOT = 0.35


def _validated(samples: Any, name: str, low: float, high: float) -> list[float]:
    """The checks both curves share: finite, bounded, and pinned at each end."""
    if not isinstance(samples, tuple) or len(samples) < 2:
        raise TypeError("samples must be a tuple containing at least two numbers")
    normalized: list[float] = []
    for index, value in enumerate(samples):
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise TypeError(
                f"{name} sample {index} must be a finite number, got {value!r}"
            )
        sample = float(value)
        if not low - _ENDPOINT_TOLERANCE <= sample <= high + _ENDPOINT_TOLERANCE:
            raise ValueError(
                f"{name} sample {index} must be from {low:g} to {high:g}, got {sample!r}"
            )
        normalized.append(min(high, max(low, sample)))
    if not math.isclose(normalized[0], 0.0, abs_tol=_ENDPOINT_TOLERANCE):
        raise ValueError(f"the first {name} sample must be 0, got {normalized[0]!r}")
    if not math.isclose(normalized[-1], 1.0, abs_tol=_ENDPOINT_TOLERANCE):
        raise ValueError(f"the last {name} sample must be 1, got {normalized[-1]!r}")
    normalized[0] = 0.0
    normalized[-1] = 1.0
    return normalized


@dataclass(frozen=True)
class _SampledCurve:
    """A timing law compiled to samples and read by linear interpolation.

    Both laws are READ the same way and differ only in what they are allowed to
    be, so the reading is here and the validation is in each. They stay
    separate types because a settle law may go past 1 and a progress law may
    not, and nothing that takes one should accept the other.
    """

    samples: tuple[float, ...]

    def at(self, amount: float) -> float:
        """Linearly interpolate the compiled curve at one bounded clock value."""
        if (
            isinstance(amount, bool)
            or not isinstance(amount, (int, float))
            or not math.isfinite(amount)
        ):
            raise TypeError(f"amount must be a finite number, got {amount!r}")
        bounded = min(1.0, max(0.0, float(amount)))
        position = bounded * (len(self.samples) - 1)
        left = min(len(self.samples) - 2, math.floor(position))
        fraction = position - left
        return self.samples[left] + (self.samples[left + 1] - self.samples[left]) * fraction

    def to_json(self) -> list[float]:
        """Return the compact browser representation of this compiled law."""
        return list(self.samples)


@dataclass(frozen=True)
class ProgressCurve(_SampledCurve):
    """A bounded monotone timing law compiled for host-free interpolation."""

    def __post_init__(self) -> None:
        normalized = _validated(self.samples, "progress", 0.0, 1.0)
        for index, (previous, current) in enumerate(
            zip(normalized, normalized[1:]),
            start=1,
        ):
            if current + _ENDPOINT_TOLERANCE < previous:
                raise ValueError(
                    "progress samples must not move backwards; "
                    f"sample {index - 1} is {previous!r} and sample {index} is "
                    f"{current!r}"
                )
        object.__setattr__(self, "samples", tuple(normalized))


def _smootherstep(amount: Any) -> Any:
    """The default law, lowered by ``@Space.define`` into a PeTTa equation."""
    return amount * amount * amount * (amount * (amount * 6 - 15) + 10)


DEFAULT_PROGRESS_CURVE = ProgressCurve(
    tuple(
        float(_smootherstep(index / (CURVE_SAMPLE_COUNT - 1)))
        for index in range(CURVE_SAMPLE_COUNT)
    )
)


@dataclass(frozen=True)
class SettleCurve(_SampledCurve):
    """How a form TRAVELS between two frames, overshoot allowed.

    The same shape as a progress curve and deliberately not the same type: a
    settle law may go past 1 and come back, and everything a progress curve
    times -- an opacity, a colour blend, how far one outline has become
    another -- is meaningless past its end. So position gets this and the rest
    keeps the monotone law.
    """

    def __post_init__(self) -> None:
        object.__setattr__(
            self,
            "samples",
            tuple(
                _validated(
                    self.samples, "settle", -SETTLE_OVERSHOOT, 1 + SETTLE_OVERSHOOT
                )
            ),
        )


#: The default settle law: the step response of a damped spring, normalised to
#: start at 0 and end at 1. Damping 0.65 of critical and a frequency that puts
#: the single overshoot at 4.7% two thirds of the way through, so a form that
#: moves arrives with give in it rather than stopping dead, and settles well
#: inside the step rather than still wobbling when the next one starts.
#:
#: Plain Python, because it is arithmetic and there is no program in it. It was
#: briefly PeTTa equations calling `math.exp`, `math.cos` and `math.sin`
#: through `py-call`, which meant copying a space, storing four equations and
#: evaluating them sixty-five times to arrive at a number Python already had.
#: Stating a policy in the language is worth an engine crossing; computing a
#: constant is not.
SETTLE_DAMPED = 3.9
SETTLE_FREQUENCY = 4.559
SETTLE_PHASE = 0.8556
SETTLE_NORMAL = 1.0202083616529332


def _damped_spring(amount: float) -> float:
    """The default settle law: a damped spring's unit step response.

    Normalised by its own value at 1 so the curve starts exactly at 0 and ends
    exactly at 1, which is what a timing law has to do however far it wanders
    in between.
    """
    return (
        1
        - math.exp(-SETTLE_DAMPED * amount)
        * (
            math.cos(SETTLE_FREQUENCY * amount)
            + SETTLE_PHASE * math.sin(SETTLE_FREQUENCY * amount)
        )
    ) / SETTLE_NORMAL


DEFAULT_SETTLE_CURVE = SettleCurve(
    tuple(
        _damped_spring(index / (CURVE_SAMPLE_COUNT - 1))
        for index in range(CURVE_SAMPLE_COUNT)
    )
)


def _progress_head(atom: Any, name: str = ANIMATION_PROGRESS) -> bool:
    if not isinstance(atom, Expression) or not atom.children:
        return False
    if isinstance(atom.children[0], Symbol) and str(atom.children[0]) == name:
        raise ValueError(f"{name} must be an equation, got stored fact {atom}")
    if not (
        len(atom.children) == 3
        and isinstance(atom.children[0], Symbol)
        and str(atom.children[0]) == "="
    ):
        return False
    head = atom.children[1]
    if not (
        isinstance(head, Expression)
        and head.children
        and isinstance(head.children[0], Symbol)
        and str(head.children[0]) == name
    ):
        return False
    if len(head.children) != 2:
        raise ValueError(f"{name} must take one progress argument, got {head}")
    return True


def _sample_curve(
    policy: Space,
    name: str = ANIMATION_PROGRESS,
    build: Any = ProgressCurve,
) -> Any:
    progress = policy.fn[name]
    samples: list[float] = []
    for index in range(CURVE_SAMPLE_COUNT):
        amount = index / (CURVE_SAMPLE_COUNT - 1)
        try:
            value = progress(amount).one()
        except EngineError as error:
            raise ValueError(
                f"{policy.name} ({name} {amount:g}) must answer "
                f"exactly once: {error}"
            ) from error
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise TypeError(
                f"{policy.name} ({name} {amount:g}) must answer a "
                f"finite number, got {value!r}"
            )
        samples.append(float(value))
    try:
        return build(tuple(samples))
    except (TypeError, ValueError) as error:
        raise type(error)(f"{policy.name} {name}: {error}") from error


def compile_progress_curve(configuration: Space) -> ProgressCurve:
    """The program's own timing law, or the default one, without the engine.

    A program that writes `(= (animation-progress $t) ...)` is stating policy,
    and reading it means evaluating it, so that path goes through PeTTa. The
    DEFAULT is arithmetic with no program in it, so it is arithmetic here:
    computing it used to copy the space, lower a Python function into
    equations, and evaluate them sixty-five times to arrive at a number Python
    already had.
    """
    if not isinstance(configuration, Space):
        raise TypeError(
            f"configuration must be a metta Space, got {type(configuration).__name__}"
        )
    if any(_progress_head(atom) for atom in configuration.atoms()):
        return _sample_curve(configuration)
    return DEFAULT_PROGRESS_CURVE


def compile_settle_curve(configuration: Space) -> SettleCurve:
    """The program's own motion law, or the default one, without the engine."""
    if not isinstance(configuration, Space):
        raise TypeError(
            f"configuration must be a metta Space, got {type(configuration).__name__}"
        )
    if any(_progress_head(atom, ANIMATION_SETTLE) for atom in configuration.atoms()):
        return _sample_curve(configuration, ANIMATION_SETTLE, SettleCurve)
    return DEFAULT_SETTLE_CURVE


def require_settle_curve(value: Any) -> SettleCurve:
    """Return a settle curve or fail at a public settings boundary."""
    if not isinstance(value, SettleCurve):
        raise TypeError(
            f"settle_curve must be a SettleCurve, got {type(value).__name__}"
        )
    return value


def require_progress_curve(value: Any) -> ProgressCurve:
    """Return a progress curve or fail at a public settings boundary."""
    if not isinstance(value, ProgressCurve):
        raise TypeError(
            f"progress_curve must be a ProgressCurve, got {type(value).__name__}"
        )
    return value
