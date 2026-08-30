"""Purpose: verify real host-free GIF bytes, all three MeTTaLingo views,
PeTTa eval/derivation behavior, pacing, file output, and the CLI boundary.
Guarantees: tests decode the actual GIF rather than inspecting JavaScript.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest -q tests/test_editor_page.py tests/test_raster.py tests/test_graph_parity.py tests/test_grapher.py tests/test_settings.py -k 'not user_equation_uses_atom_reduction_and_preserves_the_caller_space'; commit=38f03d832023bf39bf17ede216179c7a0e568247]
"""

from __future__ import annotations

import math
import re
from io import BytesIO

import pytest
from metta import Grounded, S, V, engine, equation, if_, parse
from PIL import Image, ImageChops, ImageStat

import pettagrapher as pg
from pettagrapher.__main__ import main
from pettagrapher.blocks import (
    SITE_SETTINGS,
    BlockMotion,
    Primitive,
    boxes_to_primitives,
    place_program,
)
from pettagrapher.blocks import (
    interpolate as interpolate_blocks,
)
from pettagrapher.substitution import (
    DEFAULT_SUBSTITUTION_MOTION,
    SubstitutionPlacement,
    geometry_records,
    interpolate_substitutions,
    substitution_overlay_svg,
    substitution_records,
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
    transfer = next(frame for frame in frames if 'class="mg-sub-arrow"' in frame)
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
    assert source.count('d="M 0.000 0.000 Q') == 3


def test_overlapping_source_and_hole_use_one_moving_token_without_a_micro_arrow():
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
    assert 'class="mg-sub-source"' not in source
    assert source.count('class="mg-sub-token"') == 1
    assert 'class="mg-sub-arrow"' not in source


def test_one_keyed_source_token_fans_out_only_after_destinations_separate():
    def placement(target_x, target_y, progress, fill="#79c0ff"):
        return SubstitutionPlacement(
            variable="$x",
            value="5",
            origin_x=20,
            origin_y=30,
            target_x=target_x,
            target_y=target_y,
            target_key=f"{target_x}:{target_y}",
            origin_width=28,
            target_width=26,
            bend=0,
            fill=fill,
            progress=progress,
            opacity=1,
            source_key="call.0",
        )

    source_hold = substitution_overlay_svg(
        (
            placement(20, 100, 0),
            placement(120, 100, 0, "#2b313b"),
            placement(220, 100, 0, "#21262d"),
        )
    )
    separated = substitution_overlay_svg(
        (
            placement(20, 100, 1),
            placement(120, 100, 1),
            placement(220, 100, 1),
        )
    )

    assert source_hold.count('class="mg-sub-token"') == 1
    assert 'transform="translate(20.000 30.000)"' in source_hold
    assert separated.count('class="mg-sub-token"') == 3


def test_source_screen_anchor_survives_an_interpolated_camera_change():
    record = (
        {
            "variable": "$x",
            "value": "5",
            "originX": 0,
            "originY": 0,
            "sourceScreenX": 230,
            "sourceScreenY": 170,
            "targetX": 100,
            "targetY": 80,
            "targetKey": "h0",
            "originWidth": 28,
            "targetWidth": 26,
            "bend": 8,
            "fill": "#2b313b",
            "textColor": "#79c0ff",
        },
    )
    viewport = {"panX": 50, "panY": 20, "scale": 2}

    placement = interpolate_substitutions((), record, 0.25, viewport=viewport)[0]

    assert viewport["panX"] + viewport["scale"] * placement.origin_x == 230
    assert viewport["panY"] + viewport["scale"] * placement.origin_y == 170
    assert placement.fill == "#2b313b"
    assert placement.text_color == "#79c0ff"


def test_binding_visual_style_comes_from_the_bound_atom_type():
    class CustomValue:
        def __str__(self):
            return "custom"

    records = substitution_records(
        (
            (
                ("integer", Grounded(2)),
                ("custom", Grounded(CustomValue())),
            ),
        )
    )

    assert records == [
        [
            {
                "variable": "$integer",
                "value": "2",
                "role": "number",
                "glyphColor": "#79c0ff",
            },
            {
                "variable": "$custom",
                "value": "<CustomValue>",
                "role": "symbol",
                "glyphColor": "#e6edf3",
            },
        ]
    ]


def test_block_binding_combines_destination_background_with_typed_glyph_color():
    records = geometry_records(
        ((('a', Grounded(2)),),),
        [
            {
                "key": "t:[0,1,1]",
                "text": "$a",
                "x": 80,
                "y": 13,
                "width": 30,
                "fill": "#1b1d23",
            }
        ],
        [
            [
                {
                    "key": "t:[0,1]",
                    "text": "2",
                    "x": 60,
                    "y": 13,
                    "width": 20,
                    "fill": "#79c0ff",
                }
            ]
        ],
        fallback_x=0,
        fallback_y=0,
        target_fills={"t:[0,1,1]": "#21262d"},
    )

    assert records[0]["fill"] == "#21262d"
    assert records[0]["role"] == "number"
    assert records[0]["textColor"] == "#79c0ff"


def test_materialization_handoff_keeps_the_token_after_routes_have_faded():
    record = (
        {
            "variable": "$x",
            "value": "4",
            "originX": 0,
            "originY": 0,
            "targetX": 100,
            "targetY": 0,
            "targetKey": "h0",
            "originWidth": 28,
            "targetWidth": 26,
            "bend": 8,
            "fill": "#79c0ff",
        },
    )
    placements = interpolate_substitutions(
        record,
        (),
        0.5,
        DEFAULT_SUBSTITUTION_MOTION,
    )

    assert len(placements) == 1
    assert placements[0].opacity == 0
    assert placements[0].token_opacity == 0.5
    assert placements[0].target_opacity == 0
    source = substitution_overlay_svg(placements)
    assert 'class="mg-sub-source"' not in source
    assert 'class="mg-sub-arrow"' not in source
    assert 'class="mg-sub-token"' in source
    assert 'class="mg-sub-token"' in source and 'opacity="0.500"' in source


def test_target_glow_rises_only_on_arrival_then_decays_once():
    record = (
        {
            "variable": "$x",
            "value": "4",
            "originX": 0,
            "originY": 0,
            "targetX": 100,
            "targetY": 0,
            "targetKey": "h0",
            "originWidth": 28,
            "targetWidth": 26,
            "bend": 8,
            "fill": "#79c0ff",
        },
    )

    entering = [
        interpolate_substitutions((), record, amount)[0].target_opacity
        for amount in (0.5, 0.72, 0.8, 0.9, 1.0)
    ]
    exiting = [
        interpolate_substitutions(record, (), amount)[0].target_opacity
        for amount in (0.0, 0.1, 0.2, 0.3)
    ]

    assert entering[:2] == [0, 0]
    assert entering == sorted(entering)
    assert entering[-1] == 1
    assert exiting == sorted(exiting, reverse=True)
    assert exiting[0] == 1
    assert exiting[-1] == pytest.approx(0.1)


def test_block_materialization_expands_from_zero_to_the_final_glyph_size(metta):
    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        "(= (pick $x) (if (> $x 0) $x 0))\n!(pick 5)",
        space=metta,
        view="blocks",
        width=240,
        frames_per_step=8,
    )
    materialized_sizes = []
    for frame in frames:
        sizes = [
            float(value)
            for value in re.findall(
                r'<text[^>]*font-size="([0-9.]+)"[^>]*>5</text>', frame
            )
            if not math.isclose(float(value), 12.0)
            and float(value) < SITE_SETTINGS.font_size
        ]
        if sizes:
            materialized_sizes.append(min(sizes))

    runs = [[materialized_sizes[0]]]
    for size in materialized_sizes[1:]:
        if size < runs[-1][-1]:
            runs.append([size])
        else:
            runs[-1].append(size)
    arrival_sizes = max(
        (run for run in runs if len(run) > 1),
        key=lambda run: run[-1],
    )
    assert arrival_sizes == sorted(arrival_sizes)
    assert arrival_sizes[0] < 1
    assert arrival_sizes[-1] > SITE_SETTINGS.font_size * 0.85


def test_materialized_block_glyph_stays_in_the_hole_during_token_handoff(metta):
    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        "(= (id $x) $x)\n!(id 5)",
        space=metta,
        view="blocks",
        width=240,
        frames_per_step=8,
    )
    shared_centers = []
    final_center = None
    for frame in frames:
        token = re.search(
            r'class="mg-sub-token" transform="translate\(([-0-9.]+) [-0-9.]+\)" '
            r'opacity="([-0-9.]+)"',
            frame,
        )
        glyph = re.search(
            r'<text class="blk-glyph" x="([-0-9.]+)"[^>]*>5</text>', frame
        )
        if glyph is not None:
            final_center = float(glyph.group(1))
        if token is not None and glyph is not None and float(token.group(2)) >= 0.5:
            shared_centers.append((float(token.group(1)), float(glyph.group(1))))

    assert shared_centers
    assert all(token_x == glyph_x for token_x, glyph_x in shared_centers)
    assert final_center is not None
    assert final_center != shared_centers[-1][0]


def test_persistent_block_paths_switch_topology_inside_a_non_collapsing_box():
    before = Primitive(
        "path",
        "b:0",
        path="M 0 0 C 0 0 10 0 10 10 C 10 10 0 10 0 0 Z",
        fill="#2b313b",
    )
    after = Primitive(
        "path",
        "b:0",
        path=("M 0 0 C 0 0 5 0 5 5 C 5 5 10 5 10 10 C 10 10 5 10 5 5 C 5 5 0 5 0 0 Z"),
        fill="#2b313b",
    )

    before_bridge = interpolate_blocks([before], [after], 0.49)[0]
    halfway = interpolate_blocks([before], [after], 0.5)
    after_bridge = interpolate_blocks([before], [after], 0.51)[0]

    assert len(halfway) == 1
    assert halfway[0].key == "b:0"
    assert halfway[0].opacity == 1
    assert before_bridge.path.count(" C ") == 2
    assert halfway[0].path.count(" C ") == 2
    assert after_bridge.path.count(" C ") == 4
    for primitive in (before_bridge, halfway[0], after_bridge):
        values = [
            float(value)
            for value in re.findall(r"-?\d+(?:\.\d+)?", primitive.path)
        ]
        assert max(values[0::2]) - min(values[0::2]) > 5
        assert max(values[1::2]) - min(values[1::2]) > 5


def test_block_geometry_moves_one_axis_at_a_time():
    before = Primitive(
        "path",
        "b:[0]",
        path="M 0 0 C 0 0 10 0 10 10 C 10 10 0 10 0 0 Z",
        tx=0,
        ty=0,
        fill="#21262d",
        stroke="#3d444d",
    )
    after = Primitive(
        "path",
        "b:[0]",
        path="M 0 20 C 0 20 30 20 30 40 C 30 40 0 40 0 20 Z",
        tx=40,
        ty=60,
        fill="#2b313b",
        stroke="#3d444d",
    )

    horizontal = interpolate_blocks(
        [before], [after], 0.25, BlockMotion(axis_split=0.5)
    )[0]
    vertical = interpolate_blocks([before], [after], 0.75, BlockMotion(axis_split=0.5))[
        0
    ]

    horizontal_values = [
        float(value) for value in re.findall(r"-?\d+(?:\.\d+)?", horizontal.path)
    ]
    before_values = [
        float(value) for value in re.findall(r"-?\d+(?:\.\d+)?", before.path)
    ]
    after_values = [
        float(value) for value in re.findall(r"-?\d+(?:\.\d+)?", after.path)
    ]
    vertical_values = [
        float(value) for value in re.findall(r"-?\d+(?:\.\d+)?", vertical.path)
    ]
    assert horizontal.ty == before.ty
    assert horizontal_values[1::2] == before_values[1::2]
    assert vertical.tx == after.tx
    assert vertical_values[0::2] == after_values[0::2]


def test_new_block_content_expands_from_its_structural_parent_without_ghosting():
    parent = Primitive(
        "path",
        "b:[0]",
        path="M 0 0 C 0 0 40 0 40 20 C 40 20 0 20 0 0 Z",
        fill="#2b313b",
        stroke="#3d444d",
    )
    new_text = Primitive(
        "text",
        "t:[0,1]",
        x=70,
        y=40,
        text="fact",
        fill="#e6edf3",
        size=17,
    )

    late = interpolate_blocks([parent], [parent, new_text], 0.8)
    entering = next(item for item in late if item.key == new_text.key)

    assert entering.opacity == 1
    assert 0 < entering.size < new_text.size


def test_changed_block_layout_hands_content_off_without_double_exposure():
    before = boxes_to_primitives(place_program([parse("(fact 2)")]))
    after = boxes_to_primitives(
        place_program([parse("(if (> $a 0) (* $a (fact (- $a 1))) 1)")])
    )
    motion = BlockMotion(content_exit_end=0.35, content_enter_start=0.65)

    leaving = interpolate_blocks(before, after, 0.2, motion)
    handoff = interpolate_blocks(before, after, 0.5, motion)
    entering = interpolate_blocks(before, after, 0.8, motion)

    visible = lambda primitives: {
        item.text
        for item in primitives
        if item.kind == "text" and item.size > 0.01 and item.opacity > 0.02
    }
    assert "2" in visible(leaving)
    assert "if" not in visible(leaving)
    assert visible(handoff) == set()
    assert "2" not in visible(entering)
    assert "if" in visible(entering)


def test_rule_unfold_keeps_the_source_argument_inside_the_structural_container():
    before = boxes_to_primitives(place_program([parse("(fact 2)")]))
    after = boxes_to_primitives(
        place_program([parse("(if (> $a 0) (* $a (fact (- $a 1))) 1)")])
    )

    midpoint = interpolate_blocks(before, after, 0.5)
    root = next(item for item in midpoint if item.key == "b:[0]")
    values = [float(value) for value in re.findall(r"-?\d+(?:\.\d+)?", root.path)]
    absolute_x = [value + root.tx for value in values[0::2]]
    absolute_y = [value + root.ty for value in values[1::2]]

    source_argument = next(
        item for item in before if item.kind == "text" and item.text == "2"
    )
    assert min(absolute_x) <= source_argument.x <= max(absolute_x)
    assert min(absolute_y) <= source_argument.y <= max(absolute_y)
    assert max(absolute_x) > min(absolute_x)
    assert max(absolute_y) > min(absolute_y)
    assert root.opacity == 1


def test_entering_block_content_tracks_the_parent_axis_before_scaling_in():
    before = boxes_to_primitives(place_program([parse("(fact 2)")]))
    after = boxes_to_primitives(
        place_program([parse("(if (> $a 0) (* $a (fact (- $a 1))) 1)")])
    )

    entering = interpolate_blocks(before, after, 0.875)
    visible_text = [
        item
        for item in entering
        if item.kind == "text" and item.size > 0.01 and item.opacity > 0.02
    ]

    assert visible_text
    assert max(item.y for item in visible_text) - min(item.y for item in visible_text) > 20


def test_only_the_persistent_root_container_is_visible_before_content_entry():
    before = boxes_to_primitives(place_program([parse("(fact 2)")]))
    after = boxes_to_primitives(
        place_program([parse("(if (> $a 0) (* $a (fact (- $a 1))) 1)")])
    )

    before_entry = interpolate_blocks(before, after, 0.625)
    visible_paths = []
    for item in before_entry:
        if item.kind != "path":
            continue
        values = [
            float(value)
            for value in re.findall(r"-?\d+(?:\.\d+)?", item.path)
        ]
        width = max(values[0::2]) - min(values[0::2])
        height = max(values[1::2]) - min(values[1::2])
        if width * height > 1:
            visible_paths.append(item.key)

    assert visible_paths == ["b:[0]"]


def test_substitution_origin_comes_from_the_last_changed_call_not_a_rule_literal():
    call = [
        {"key": "h0", "text": "fact", "x": 40, "y": 0, "width": 40, "fill": "#454c5a"},
        {"key": "h0.0", "text": "4", "x": 40, "y": 48, "width": 24, "fill": "#79c0ff"},
    ]
    rule = [
        {"key": "h0", "text": ">", "x": 70, "y": 0, "width": 24, "fill": "#ff7b72"},
        {"key": "h0.0", "text": "$a", "x": 30, "y": 48, "width": 26, "fill": "#ffa657"},
        {"key": "h0.1", "text": "4", "x": 110, "y": 48, "width": 24, "fill": "#79c0ff"},
    ]
    records = geometry_records(
        ((("a", parse("4")),),),
        rule,
        [call, [dict(node) for node in rule]],
        fallback_x=999,
        fallback_y=999,
        target_fills={"h0.0": "#2b313b"},
    )

    assert len(records) == 1
    assert (records[0]["originX"], records[0]["originY"]) == (40, 48)
    assert (records[0]["targetX"], records[0]["targetY"]) == (30, 48)
    assert records[0]["fill"] == "#2b313b"
    assert records[0]["textColor"] == "#79c0ff"


def test_equal_bindings_use_distinct_equal_valued_call_arguments_when_available():
    call = [
        {"key": "h0", "text": "pair", "x": 50, "y": 0, "width": 40, "fill": "#454c5a"},
        {"key": "h0.0", "text": "1", "x": 25, "y": 48, "width": 24, "fill": "#79c0ff"},
        {"key": "h0.1", "text": "1", "x": 75, "y": 48, "width": 24, "fill": "#79c0ff"},
    ]
    rule = [
        {
            "key": "h0",
            "text": "result",
            "x": 50,
            "y": 0,
            "width": 50,
            "fill": "#454c5a",
        },
        {"key": "h0.0", "text": "$a", "x": 25, "y": 48, "width": 26, "fill": "#ffa657"},
        {"key": "h0.1", "text": "$b", "x": 75, "y": 48, "width": 26, "fill": "#ffa657"},
    ]
    records = geometry_records(
        ((("a", parse("1")), ("b", parse("1"))),),
        rule,
        [call],
        fallback_x=999,
        fallback_y=999,
    )

    assert [(record["originX"], record["originY"]) for record in records] == [
        (25, 48),
        (75, 48),
    ]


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
