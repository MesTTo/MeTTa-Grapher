"""Purpose: prove MeTTa equations configure every renderer through one policy.
Guarantees: explicit API values override ``&mettagrapher`` and missing settings
fall back, while invalid, empty, ambiguous, and unknown equations fail loudly.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a5cb00ea6e716bc1b3016ca9f676c5c5ac420af0]
"""

from __future__ import annotations

import json
import re
from contextlib import contextmanager

import pytest

import mettagrapher as pg
from mettagrapher.settings import GrapherSettings

_TRACE_DATA = re.compile(
    r'<script id="mg-trace-data" type="application/json">(.*?)</script>',
    re.DOTALL,
)
_EDITOR_DATA = re.compile(
    r'<script id="pe-data" type="application/json">(.*?)</script>',
    re.DOTALL,
)


@contextmanager
def _configuration(metta, name):
    configuration = metta.metta.space(name)
    configuration.clear()
    try:
        yield configuration
    finally:
        configuration.drop()


def _payload(page, pattern):
    match = pattern.search(page)
    assert match is not None
    return json.loads(match.group(1))


def test_the_node_size_floor_and_its_growth_limit_are_checked():
    """A floor above the zoom cap can never be reached and a growth limit below
    one would shrink the very thing it protects; both are mistakes, not
    settings that quietly do nothing.
    """
    for value in (-1, 5, float("nan"), float("inf"), True, "0.75"):
        with pytest.raises(ValueError, match="min_scale"):
            GrapherSettings(min_scale=value)
    for value in (0.5, 0, 99, float("nan"), True, "2.5"):
        with pytest.raises(ValueError, match="max_stage_growth"):
            GrapherSettings(max_stage_growth=value)

    # And the ends of the range are accepted: zero turns the floor off.
    assert GrapherSettings(min_scale=0.0).min_scale == 0.0
    assert GrapherSettings(max_stage_growth=1.0).max_stage_growth == 1.0


def test_missing_equations_return_the_typed_fallback(metta):
    with _configuration(metta, "&pg-settings-empty"):
        settings = pg.settings_from_space(metta, "&pg-settings-empty")
    assert settings is pg.DEFAULT_GRAPHER_SETTINGS
    assert settings.activation_glow is pg.DEFAULT_ACTIVATION_GLOW
    assert settings.substitution_motion is pg.DEFAULT_SUBSTITUTION_MOTION


def test_equations_can_compute_grouped_settings_with_petta_eval(metta):
    name = "&pg-settings-computed"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (twice $x) (* 2 $x))
            (= (setting output view) graph)
            (= (setting output width) (twice 160))
            (= (setting output scale) (/ 3 2))
            (= (setting editor view) blocks)
            (= (setting animation frames-per-step) auto)
            (= (setting animation morph-ms) 720)
            (= (setting evaluation show-pruned) True)
            (= (setting playback autoplay) False)
            (= (setting substitution arrow-max-length) 11)
            (= (setting substitution path-samples) 24)
            (= (setting substitution materialize-move-start) 0.6)
            """
        )
        settings = pg.settings_from_space(metta, name)
    assert settings.gif_view == "graph"
    assert settings.width == 320
    assert settings.scale == 1.5
    assert settings.editor_view == "blocks"
    assert settings.frames_per_step is None
    assert settings.morph_ms == 720
    assert settings.show_pruned is True
    assert settings.autoplay is False
    assert settings.substitution_motion.arrow_max_length == 11
    assert settings.substitution_motion.path_samples == 24
    assert settings.substitution_motion.materialize_move_start == 0.6


def test_every_documented_equation_maps_to_the_typed_policy(metta):
    name = "&pg-settings-complete"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (setting output view) side-by-side)
            (= (setting output width) 240)
            (= (setting output scale) 1.25)
            (= (setting output max-frames) 200)
            (= (setting output pack-effort) 0.5)
            (= (setting editor view) graph)
            (= (setting animation frames-per-step) 7)
            (= (setting animation hold-ms) 90)
            (= (setting animation step-ms) 15)
            (= (setting animation morph-ms) 600)
            (= (setting animation camera-release) 1.2)
            (= (setting animation drift) 0.5)
            (= (setting evaluation max-steps) 400)
            (= (setting evaluation max-events) 200000)
            (= (setting evaluation max-inferences) 3000000)
            (= (setting evaluation show-pruned) True)
            (= (setting playback autoplay) False)
            (= (setting playback loop) True)
            (= (setting activation expansion) 3.5)
            (= (setting activation blur) 1.25)
            (= (setting activation opacity) 0.45)
            (= (setting substitution curve-distance-ratio) 0.1)
            (= (setting substitution curve-min-bend) 4)
            (= (setting substitution curve-max-bend) 20)
            (= (setting substitution fan-spacing) 2)
            (= (setting substitution overlap-padding) 7)
            (= (setting substitution stroke-width) 1.5)
            (= (setting substitution target-stroke-width) 3)
            (= (setting substitution target-glow-start) 0.75)
            (= (setting substitution target-glow-exit-fraction) 0.3)
            (= (setting substitution route-opacity) 0.6)
            (= (setting substitution source-opacity) 0.7)
            (= (setting substitution source-anchor-ratio) 0)
            (= (setting substitution materialize-scale-start) 0.1)
            (= (setting substitution materialize-move-start) 0.6)
            (= (setting substitution fanout-split-start-ratio) 0.2)
            (= (setting substitution fanout-split-end-ratio) 0.8)
            (= (setting substitution arrow-length-ratio) 0.08)
            (= (setting substitution arrow-min-length) 5)
            (= (setting substitution arrow-max-length) 11)
            (= (setting substitution arrow-width-ratio) 0.6)
            (= (setting substitution arrow-reveal-start) 0.8)
            (= (setting substitution trail-opacity) 0.5)
            (= (setting substitution trail-ghost-opacity) 0.25)
            (= (setting substitution enter-fraction) 0.4)
            (= (setting substitution exit-fraction) 0.25)
            (= (setting substitution arrival-stagger) 0.4)
            (= (setting substitution path-samples) 16)
            """
        )
        settings = pg.settings_from_space(metta, name)

    assert settings.to_json() == {
        "output": {
            "view": "side-by-side",
            "width": 240,
            "scale": 1.25,
            "maxFrames": 200,
            "packEffort": 0.5,
        },
        "editor": {"view": "graph"},
        "animation": {
            "framesPerStep": 7,
            "holdMs": 90.0,
            "stepMs": 15.0,
            "morphMs": 600.0,
            "cameraRelease": 1.2,
            "drift": 0.5,
            "progressCurve": pg.DEFAULT_PROGRESS_CURVE.to_json(),
            "settleCurve": pg.DEFAULT_SETTLE_CURVE.to_json(),
        },
        "evaluation": {
            "maxSteps": 400,
            "maxEvents": 200000,
            "maxInferences": 3000000,
            "showPruned": True,
        },
        "playback": {"autoplay": False, "loop": True},
        "activationGlow": {
            "expansion": 3.5,
            "blur": 1.25,
            "opacity": 0.45,
        },
        "substitutionMotion": {
            "curveDistanceRatio": 0.1,
            "curveMinBend": 4.0,
            "curveMaxBend": 20.0,
            "fanSpacing": 2.0,
            "overlapPadding": 7.0,
            "strokeWidth": 1.5,
            "targetStrokeWidth": 3.0,
            "targetGlowStart": 0.75,
            "targetGlowExitFraction": 0.3,
            "routeOpacity": 0.6,
            "sourceOpacity": 0.7,
            "sourceAnchorRatio": 0.0,
            "materializeScaleStart": 0.1,
            "materializeMoveStart": 0.6,
            "fanoutSplitStartRatio": 0.2,
            "fanoutSplitEndRatio": 0.8,
            "arrowLengthRatio": 0.08,
            "arrowMinLength": 5.0,
            "arrowMaxLength": 11.0,
            "arrowWidthRatio": 0.6,
            "arrowRevealStart": 0.8,
            "trailOpacity": 0.5,
            "trailGhostOpacity": 0.25,
            "enterFraction": 0.4,
            "exitFraction": 0.25,
            "arrivalStagger": 0.4,
            "pathSamples": 16,
        },
    }


def test_only_equations_local_to_the_configuration_space_override(metta):
    metta.run("(= (setting output scale) 3)")
    with _configuration(metta, "&pg-settings-local-only"):
        settings = pg.settings_from_space(metta, "&pg-settings-local-only")
    assert settings.scale == 1


@pytest.mark.parametrize(
    ("source", "error", "message"),
    [
        (
            "(= (setting output scale) 2) (= (setting output scale) 3)",
            ValueError,
            "must evaluate to exactly one value, got 2",
        ),
        (
            "(= (setting output scale) (empty))",
            ValueError,
            "must evaluate to exactly one value, got 0",
        ),
        (
            "(= (setting output unknown) 2)",
            ValueError,
            "unsupported .* setting",
        ),
        (
            "(= (setting output width) wide)",
            TypeError,
            "must evaluate to a grounded value",
        ),
        (
            "(setting output scale 2)",
            ValueError,
            "settings must be equations",
        ),
        (
            (
                "(= (setting substitution arrow-min-length) 12) "
                "(= (setting substitution arrow-max-length) 4)"
            ),
            ValueError,
            "arrow_min_length must not exceed arrow_max_length",
        ),
    ],
)
def test_invalid_setting_equations_fail_instead_of_falling_back(
    metta,
    source,
    error,
    message,
):
    name = "&pg-settings-invalid"
    with _configuration(metta, name) as configuration:
        configuration.run(source)
        with pytest.raises(error, match=message):
            pg.settings_from_space(metta, name)


def test_direct_svg_uses_equations_and_explicit_options_win(metta):
    name = "&pg-settings-render"
    source = "(= (pick $x) (if (> $x 0) $x 0))\n!(pick 5)"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (setting output view) graph)
            (= (setting output width) 120)
            (= (setting output scale) 2)
            (= (setting substitution stroke-width) 3.25)
            (= (setting substitution target-stroke-width) 4.75)
            (= (setting activation expansion) 4)
            (= (setting activation blur) 0.75)
            (= (setting activation opacity) 0.4)
            """
        )
        frames, _durations, width, _height, _synthetic = pg.reduction_svgs(
            source,
            space=metta,
            settings_space=name,
            frames_per_step=4,
        )
        overridden, _durations, explicit_width, _height, _synthetic = pg.reduction_svgs(
            source,
            space=metta,
            settings_space=name,
            view="blocks",
            width=100,
            scale=1,
            frames_per_step=1,
        )
    assert width == 240
    assert 'viewBox="0 0 800 440"' in frames[0]
    transfer = next(frame for frame in frames if 'class="mg-sub-arrow"' in frame)
    assert 'class="mg-sub-arrow"' in transfer
    assert 'stroke-width="3.250"' in transfer
    assert any('stroke-width="4.75"' in frame for frame in frames)
    active = next(
        frame for frame in frames if 'class="mg-activation-silhouette"' in frame
    )
    assert 'radius="4"' in active
    assert 'stdDeviation="0.75"' in active
    assert explicit_width == 100
    assert 'class="blk-block"' in overridden[0]


def test_source_can_populate_the_configuration_space_before_direct_render(metta):
    name = "&pg-settings-source"
    with _configuration(metta, name):
        source = (
            f"!(add-atom {name} (= (setting output width) 120))\n"
            f"!(add-atom {name} (= (setting output scale) 2))\n"
            "!(+ 1 2)"
        )
        _frames, _durations, width, _height, _synthetic = pg.reduction_svgs(
            source,
            space=metta,
            settings_space=name,
            frames_per_step=1,
        )
    assert width == 240


def test_source_configuration_precedes_standalone_page_resolution(metta):
    name = "&pg-settings-page-source"
    with _configuration(metta, name):
        source = (
            f"!(add-atom {name} (= (setting output width) 200))\n"
            f"!(add-atom {name} (= (setting output scale) 2))\n"
            "!(+ 1 2)"
        )
        page = pg.reduction_page(
            metta,
            source,
            settings_space=name,
            autoplay=False,
        )
    assert _payload(page, _TRACE_DATA)["gif"]["width"] == 400


def test_reduction_and_editor_pages_share_the_resolved_policy(metta):
    name = "&pg-settings-pages"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (setting output width) 320)
            (= (setting output scale) 1.5)
            (= (setting editor view) blocks)
            (= (setting animation morph-ms) 810)
            (= (setting playback autoplay) False)
            (= (setting substitution overlap-padding) 9)
            (= (setting activation expansion) 3)
            """
        )
        reduction_page = pg.reduction_page(metta, "(+ 1 2)", settings_space=name)
        editor_page = pg.editor_page("(f 1)", space=metta, settings_space=name)
        reduction = _payload(reduction_page, _TRACE_DATA)
        editor = _payload(editor_page, _EDITOR_DATA)
    assert reduction["autoplay"] is False
    assert reduction["duration"] == 810
    assert reduction["gif"]["width"] == 480
    assert reduction["gif"]["height"] == 264
    assert reduction["settings"]["animation"]["progressCurve"] == (
        pg.DEFAULT_PROGRESS_CURVE.to_json()
    )
    assert reduction["substitutionMotion"]["overlapPadding"] == 9
    assert reduction["activationGlow"]["expansion"] == 3
    assert editor["initialView"] == "blocks"
    assert editor["settings"]["animation"]["morphMs"] == 810
    assert editor["settings"]["animation"]["progressCurve"] == (
        pg.DEFAULT_PROGRESS_CURVE.to_json()
    )
    assert editor["settings"]["substitutionMotion"]["overlapPadding"] == 9
    assert editor["settings"]["activationGlow"]["expansion"] == 3
    for source in (reduction_page, editor_page):
        assert "motion.arrowLengthRatio" in source
        assert "motion.arrowMinLength" in source
        assert "motion.arrowMaxLength" in source
        assert "motion.arrowWidthRatio" in source
        assert "motion.pathSamples" in source
    assert (
        ".mg-sub-arrow { fill: none; stroke: #f2cc60; stroke-width:"
        not in reduction_page
    )
    assert ".mg-node-shape { stroke-width:" not in reduction_page
    assert '"stroke-width":motion.strokeWidth' in reduction_page
    assert "motion.targetStrokeWidth-visibleWidth" in editor_page
    assert "motion.targetGlowStart" in editor_page
    assert "motion.sourceAnchorRatio" in editor_page
    assert "mg-activation-silhouette" in reduction_page
    assert 'operator="dilate"' in reduction_page


@pytest.mark.parametrize(
    "kwargs",
    [
        {"arrow_reveal_start": 1},
        {"target_glow_start": 1},
        {"target_glow_exit_fraction": 0},
        {"source_anchor_ratio": 1.1},
        {"materialize_scale_start": -0.1},
        {"fanout_split_start_ratio": 0.7, "fanout_split_end_ratio": 0.7},
        {"fanout_split_start_ratio": 0.8, "fanout_split_end_ratio": 0.7},
        {"enter_fraction": 0},
        {"exit_fraction": 1.1},
        {"path_samples": 1},
        {"target_stroke_width": 0},
    ],
)
def test_substitution_motion_validates_every_generalized_boundary(kwargs):
    with pytest.raises(ValueError):
        pg.SubstitutionMotion(**kwargs)


@pytest.mark.parametrize(
    "kwargs",
    [
        {"expansion": 0},
        {"blur": -0.1},
        {"opacity": -0.1},
        {"opacity": 1.1},
    ],
)
def test_activation_glow_validates_shape_effect_boundaries(kwargs):
    with pytest.raises(ValueError):
        pg.ActivationGlow(**kwargs)


def test_the_readability_floor_is_a_setting_like_every_other_policy(metta):
    """How large a drawing insists on being is rendering policy.

    It reached the CLI and `GrapherSettings` without reaching the one place a
    program configures its own rendering, so a program could not say it while
    every other visual decision could.
    """
    name = "&pg-settings-floor"
    with _configuration(metta, name) as configuration:
        configuration.run(
            """
            (= (setting output min-scale) 1.25)
            (= (setting output max-stage-growth) (* 2 1.5))
            """
        )
        settings = pg.settings_from_space(metta, name)

    assert settings.min_scale == 1.25
    assert settings.max_stage_growth == 3.0
