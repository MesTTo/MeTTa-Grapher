"""Purpose: verify real host-free GIF bytes, all three MeTTaLingo views,
PeTTa eval/derivation behavior, pacing, file output, and the CLI boundary.
Guarantees: tests decode the actual GIF rather than inspecting JavaScript.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
"""

from __future__ import annotations

import re
from io import BytesIO

import pytest
from metta import S, V, engine, equation, if_
from PIL import Image, ImageChops, ImageStat

import pettagrapher as pg
from pettagrapher.__main__ import main
from pettagrapher.substitution import (
    SubstitutionPlacement,
    substitution_overlay_svg,
)


@pytest.mark.parametrize("view", ["blocks", "graph", "side-by-side"])
def test_builtin_reduction_encodes_real_gif_views_without_a_host(metta, view):
    query = S["+"](10, S["*"](25, 2))
    payload = pg.gif(
        query,
        space=metta,
        view=view,
        width=160,
        frames_per_step=2,
        max_frames=8,
    )

    assert payload.startswith(b"GIF89a")
    with Image.open(BytesIO(payload)) as image:
        assert image.width == 160
        assert image.n_frames == 3
        durations = []
        frames = []
        for index in range(image.n_frames):
            image.seek(index)
            durations.append(image.info["duration"])
            frames.append(image.convert("RGB"))
        assert durations == [120, 550, 120]
        difference = ImageChops.difference(frames[0], frames[-1])
        assert sum(ImageStat.Stat(difference).mean) > 1


def test_user_equation_uses_atom_reduction_and_preserves_the_caller_space(metta):
    with metta.metta.space() as base:
        base += equation(S.fact(V.n)).to(if_(S[">"](V.n, 0), V.n * S.fact(V.n - 1), 1))
        before = [pg.canonical_text(str(atom)) for atom in base]
        frames, durations, width, height, synthetic = pg.reduction_svgs(
            S.fact(4),
            space=base,
            view="graph",
            width=240,
            frames_per_step=1,
            max_frames=120,
        )

        assert synthetic is False
        assert len(frames) == len(durations) > 2
        assert (width, height) == (240, 120)
        assert [pg.canonical_text(str(atom)) for atom in base] == before


def test_direct_gif_bytes_are_deterministic(metta):
    options = {
        "space": metta,
        "view": "graph",
        "width": 128,
        "frames_per_step": 1,
    }
    assert pg.gif(S["+"](20, 22), **options) == pg.gif(S["+"](20, 22), **options)


def test_program_source_and_atom_sequence_keep_petta_as_the_evaluator(metta):
    source = "(= (double $x) (* $x 2))\n!(double 21)"
    source_gif = pg.gif(source, space=metta, width=128, frames_per_step=1)
    atoms_gif = pg.gif(
        [equation(S.double(V.x)).to(V.x * 2), S.double(21)],
        space=metta,
        width=128,
        frames_per_step=1,
    )
    assert source_gif.startswith(b"GIF89a")
    assert atoms_gif.startswith(b"GIF89a")


def test_write_reduction_gif_and_cli_create_files(metta, tmp_path):
    direct = pg.save_gif(
        tmp_path / "direct.gif",
        S["+"](20, 22),
        space=metta,
        width=96,
        frames_per_step=1,
    )
    assert direct.read_bytes().startswith(b"GIF89a")

    source = tmp_path / "program.metta"
    source.write_text("!(+ 20 22)\n", encoding="utf-8")
    output = tmp_path / "cli.gif"
    assert (
        main(
            [
                "gif",
                str(source),
                "-o",
                str(output),
                "--width",
                "96",
                "--scale",
                "2",
            ]
        )
        == 0
    )
    assert output.read_bytes().startswith(b"GIF89a")
    with Image.open(output) as image:
        assert image.width == 192


def test_cli_source_equations_configure_resolution_when_flags_are_omitted(tmp_path):
    name = "&pettagrapher_cli_settings_test"
    configuration = engine().self.metta.space(name)
    configuration.clear()
    source = tmp_path / "configured.metta"
    source.write_text(
        f"!(add-atom {name} (= (setting output width) 90))\n"
        f"!(add-atom {name} (= (setting output scale) 2))\n"
        "!(+ 20 22)\n",
        encoding="utf-8",
    )
    output = tmp_path / "configured.gif"
    try:
        assert (
            main(
                [
                    "gif",
                    str(source),
                    "-o",
                    str(output),
                    "--configuration-space",
                    name,
                ]
            )
            == 0
        )
        with Image.open(output) as image:
            assert image.width == 180
    finally:
        configuration.drop()


@pytest.mark.parametrize("view", ["blocks", "graph"])
def test_substitution_arrows_are_embedded_in_direct_svg_frames(metta, view):
    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        "(= (pick $x) (if (> $x 0) $x 0))\n!(pick 5)",
        space=metta,
        view=view,
        width=240,
        frames_per_step=1,
    )
    transfer = next(frame for frame in frames if "mg-substitutions" in frame)
    assert '<path class="mg-sub-arrow"' in transfer
    assert '<polygon class="mg-sub-arrowhead"' in transfer
    assert 'class="mg-sub-target"' not in transfer
    assert 'stroke="#f2cc60"' in transfer
    assert 'stroke-width="2' in transfer
    assert 'stroke-dasharray="5 4"' not in transfer
    assert ">5</text>" in transfer
    assert "{ $a" not in transfer


def test_substitution_arrowhead_scales_with_visible_curve_length():
    def placement(distance, bend=8):
        return SubstitutionPlacement(
            variable="$x",
            value="5",
            origin_x=0,
            origin_y=0,
            target_x=distance,
            target_y=0,
            target_key="0.1",
            origin_width=28,
            target_width=26,
            bend=bend,
            fill="#79c0ff",
            progress=0.5,
            opacity=1,
        )

    source = substitution_overlay_svg(
        (placement(120), placement(120, 80), placement(200)),
    )
    points = [
        [tuple(map(float, point.split(","))) for point in item.split()]
        for item in re.findall(
            r'<polygon class="mg-sub-arrowhead" points="([^"]+)', source
        )
    ]

    def head_length(vertices):
        tip, left, right = vertices
        return (
            (tip[0] - (left[0] + right[0]) / 2) ** 2
            + (tip[1] - (left[1] + right[1]) / 2) ** 2
        ) ** 0.5

    assert len(points) == 3
    assert head_length(points[0]) < head_length(points[1])
    assert head_length(points[0]) < head_length(points[2])
    assert (
        source.count('pathLength="1" stroke-dasharray="1" stroke-dashoffset="0.500"')
        == 3
    )


def test_overlapping_source_and_hole_use_one_local_token_without_a_micro_arrow():
    placement = SubstitutionPlacement(
        variable="$x",
        value="5",
        origin_x=0,
        origin_y=0,
        target_x=10,
        target_y=0,
        target_key="0.1",
        origin_width=28,
        target_width=26,
        bend=8,
        fill="#79c0ff",
        progress=1,
        opacity=1,
    )
    source = substitution_overlay_svg((placement,))
    assert source.count('class="mg-sub-source"') == 1
    assert 'class="mg-sub-token"' not in source
    assert 'class="mg-sub-arrow"' not in source


def test_default_sampling_preserves_smooth_motion_under_the_total_budget(metta):
    frames, durations, width, height, _synthetic = pg.reduction_svgs(
        "(= (id $x) $x)\n!(id alpha)",
        space=metta,
        view="graph",
    )
    assert (width, height) == (720, 360)
    assert 20 < len(frames) <= 360
    assert durations[0] == durations[-1] == 120
    assert min(duration for duration in durations[1:-1] if duration) >= 10


def test_show_pruned_is_independent_from_raster_frame_sampling(metta):
    source = "(= (choose) (superpose ((dead) live)))\n(= (dead) (empty))\n!(choose)"
    sparse, *_ = pg.reduction_svgs(
        source,
        space=metta,
        view="graph",
        width=160,
        frames_per_step=1,
        max_steps=20,
        max_events=1_000,
        show_pruned=True,
    )
    smooth, *_ = pg.reduction_svgs(
        source,
        space=metta,
        view="graph",
        width=160,
        frames_per_step=3,
        max_steps=20,
        max_events=1_000,
        show_pruned=True,
    )
    assert any("pruned" in frame for frame in sparse)
    assert len(smooth) == 1 + 3 * (len(sparse) - 1)


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"view": "unknown"}, "view"),
        ({"width": 0}, "width"),
        ({"frames_per_step": 0}, "frames_per_step"),
        ({"max_frames": 0}, "max_frames"),
        ({"max_steps": 0}, "max_steps"),
        ({"max_events": 0}, "max_events"),
        ({"scale": 0}, "scale"),
        ({"scale": float("inf")}, "scale"),
    ],
)
def test_direct_gif_rejects_invalid_options(metta, kwargs, message):
    with pytest.raises(ValueError, match=message):
        pg.gif(S["+"](1, 2), space=metta, **kwargs)
