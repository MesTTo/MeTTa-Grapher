"""Purpose: prove PeTTa equations compile one shared host-free motion law.
Guarantees: default and custom policies use the bound function namespace,
invalid answer sets fail, and direct renderers consume the compiled samples.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_motion.py tests/test_settings.py; commit=ddf32421b12b353b375265742044d656a455031f]
"""

from __future__ import annotations

from contextlib import contextmanager

import pytest

import pettagrapher as pg


@contextmanager
def _configuration(metta, name):
    configuration = metta.metta.space(name)
    configuration.clear()
    try:
        yield configuration
    finally:
        configuration.drop()


def test_progress_curve_uses_css_linear_piecewise_interpolation():
    curve = pg.ProgressCurve((0.0, 0.25, 1.0))
    assert curve.at(-1) == 0
    assert curve.at(0.25) == 0.125
    assert curve.at(0.75) == 0.625
    assert curve.at(2) == 1
    assert curve.to_json() == [0.0, 0.25, 1.0]


def test_default_policy_is_compiled_without_mutating_configuration(metta):
    name = "&pg-motion-default"
    with _configuration(metta, name) as configuration:
        before = tuple(map(str, configuration.atoms()))
        settings = pg.settings_from_space(metta, name)
        after = tuple(map(str, configuration.atoms()))
    assert before == after == ()
    assert settings is pg.DEFAULT_GRAPHER_SETTINGS
    assert settings.progress_curve is pg.DEFAULT_PROGRESS_CURVE
    assert settings.progress_curve.at(0.25) == pytest.approx(0.103515625)


def test_animation_progress_can_call_helpers_in_its_petta_space(metta):
    name = "&pg-motion-helper"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (square $x) (* $x $x))
            (= (animation-progress $t) (square $t))
            """
        )
        settings = pg.settings_from_space(metta, name)
    assert settings.progress_curve.at(0.25) == pytest.approx(0.0625)
    assert settings.to_json()["animation"]["progressCurve"][16] == pytest.approx(
        0.0625
    )


def test_python_define_is_an_idiomatic_animation_policy_door(metta):
    name = "&pg-motion-define"
    with _configuration(metta, name) as configuration:

        @configuration.define(name="animation-progress")
        def animation_progress(t):
            return t * t * (3 - 2 * t)

        settings = pg.settings_from_space(metta, name)
        assert animation_progress(0.25).one() == pytest.approx(0.15625)
    assert settings.progress_curve.at(0.25) == pytest.approx(0.15625)


@pytest.mark.parametrize(
    ("source", "error", "message"),
    [
        (
            "(= (animation-progress $t) (empty))",
            ValueError,
            "must answer exactly once",
        ),
        (
            "(= (animation-progress $t) $t) (= (animation-progress $t) $t)",
            ValueError,
            "must answer exactly once",
        ),
        (
            "(= (animation-progress $t) curved)",
            TypeError,
            "must answer a finite number",
        ),
        (
            "(= (animation-progress $t) (+ $t 1))",
            ValueError,
            "progress sample .* must be from 0 to 1",
        ),
        (
            "(= (animation-progress $x $y) $x)",
            ValueError,
            "must take one progress argument",
        ),
        (
            "(animation-progress 0.5)",
            ValueError,
            "must be an equation",
        ),
    ],
)
def test_invalid_animation_policies_fail_at_compilation(
    metta,
    source,
    error,
    message,
):
    name = "&pg-motion-invalid"
    with _configuration(metta, name) as configuration:
        configuration.run(source)
        with pytest.raises(error, match=message):
            pg.settings_from_space(metta, name)


@pytest.mark.parametrize("view", ["blocks", "graph"])
def test_direct_renderers_use_the_compiled_petta_curve(metta, view):
    source = "(= (pick $x) (if (> $x 0) $x 0))\n!(pick 2)"
    default_frames, *_ = pg.reduction_svgs(
        source,
        space=metta,
        view=view,
        frames_per_step=4,
    )
    name = "&pg-motion-linear"
    with _configuration(metta, name) as configuration:
        configuration.run("(= (animation-progress $t) $t)")
        linear_frames, *_ = pg.reduction_svgs(
            source,
            space=metta,
            settings_space=name,
            view=view,
            frames_per_step=4,
        )
    assert default_frames[1] != linear_frames[1]
    assert default_frames[-1] == linear_frames[-1]


def test_standalone_players_embed_the_compiled_curve(metta):
    name = "&pg-motion-player"
    with _configuration(metta, name) as configuration:
        configuration.run("(= (animation-progress $t) $t)")
        page = pg.reduction_page(
            metta,
            "(+ 1 2)",
            settings_space=name,
            autoplay=False,
        )
        editor = pg.editor_page(
            "(+ 1 2)",
            space=metta,
            settings_space=name,
        )
    assert '"progressCurve":[0.0,0.015625,0.03125' in page
    assert "const progressCurve = payload.settings.animation.progressCurve" in page
    assert '"progressCurve":[0.0,0.015625,0.03125' in editor
    assert "payload.settings.animation.progressCurve" in editor


def test_the_settle_law_overshoots_and_costs_no_engine_crossing(metta):
    """A form arrives with give in it, and working out how much is arithmetic.

    A program that writes its own law is stating policy and is evaluated. The
    default is a constant, so asking for it must not copy a space, store
    equations, or evaluate anything.
    """
    name = "&pg-settle-default"
    with _configuration(metta, name) as configuration:
        before = list(configuration.space_names())
        compiled = pg.compile_settle_curve(configuration)
        assert list(configuration.space_names()) == before, "it made a space"
        assert list(configuration.atoms()) == [], "it stored equations"

    assert compiled is pg.DEFAULT_SETTLE_CURVE
    assert compiled.samples[0] == 0.0
    assert compiled.samples[-1] == 1.0
    peak = max(compiled.samples)
    assert 1.02 < peak < 1.10, "a spring with give, not one out of control"
    # And it is past its destination in the LATER part of the step, which is
    # what reads as settling rather than as bouncing off the start.
    assert compiled.samples.index(peak) > len(compiled.samples) // 2


def test_a_program_can_write_its_own_settle_law(metta):
    """The same door `animation-progress` opens: the drawing's motion is an
    equation a program can replace.
    """
    name = "&pg-settle-linear"
    with _configuration(metta, name) as configuration:
        configuration.run("(= (animation-settle $t) $t)")
        compiled = pg.compile_settle_curve(configuration)

    assert compiled.samples == tuple(
        index / (pg.CURVE_SAMPLE_COUNT - 1) for index in range(pg.CURVE_SAMPLE_COUNT)
    )
    assert max(compiled.samples) == 1.0, "a linear law does not overshoot"
