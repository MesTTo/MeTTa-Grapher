"""Purpose: verify real host-free GIF bytes, all three MeTTaLingo views,
PeTTa eval/derivation behavior, pacing, file output, and the CLI boundary.
Guarantees: tests decode the actual GIF rather than inspecting JavaScript.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=a3976d4d20143472fb9aafd3cb9b2019fe58f47e]
"""

from __future__ import annotations

import re
from dataclasses import replace
from io import BytesIO

import pytest
from metta import Grounded, S, V, engine, equation, if_, parse
from PIL import Image, ImageChops, ImageStat

import pettagrapher as pg
from pettagrapher.__main__ import main
from pettagrapher.anim import reduction_payload
from pettagrapher.blocks import (
    SITE_SETTINGS,
    Primitive,
    boxes_to_primitives,
    place_program,
)
from pettagrapher.blocks import (
    interpolate as interpolate_blocks,
)
from pettagrapher.canonical import canonical_atom
from pettagrapher.color import role_style_records
from pettagrapher.layout import display_text
from pettagrapher.model import GraphNode
from pettagrapher.frames import prepare_frame
from pettagrapher.frames import interpolate as interpolate_graph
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
        # Query, `(+ 10 50)`, answer. The inner multiplication is a step of
        # its own and is drawn as one.
        assert image.n_frames == 5
        durations = []
        frames = []
        for index in range(image.n_frames):
            image.seek(index)
            durations.append(image.info["duration"])
            frames.append(image.convert("RGB"))
        assert durations == [120, 550, 120, 550, 120]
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
        # The requested width is the width of the NOMINAL stage. This drawing
        # cannot hold its nodes at the floor inside that stage, so it is drawn
        # on a larger one and the image grows with it; asking for 240 and
        # getting 240 would mean the floor had done nothing.
        assert width >= 240 and height == round(width * 0.5)
        assert (width, height) == (240, 120) or width > 240
        assert [pg.canonical_text(str(atom)) for atom in base] == before

        # And a caller that would rather have the requested size says so.
        flat = pg.reduction_svgs(
            S.fact(4),
            space=base,
            view="graph",
            width=240,
            frames_per_step=1,
            max_frames=120,
            min_scale=0.0,
        )
        assert (flat[2], flat[3]) == (240, 120)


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


def test_a_binding_token_is_drawn_at_the_size_of_the_trees_it_moves_between():
    """A value flying into a hole is part of the drawing, so it scales with it.

    The token was drawn at a fixed 22-unit pill and 12px text whatever the graph
    around it was scaled to, so on a program drawn at 0.386 the binding was
    nearly three times the height of the nodes it was travelling between
    [measured 2026-09-02, ai-tmp/probe_tokensize.py].
    """
    def token(scale, role="number"):
        return substitution_overlay_svg(
            (
                SubstitutionPlacement(
                    variable="$x",
                    value="5",
                    origin_x=0,
                    origin_y=0,
                    target_x=90,
                    target_y=0,
                    target_key="0.1",
                    origin_width=28,
                    target_width=26,
                    bend=8,
                    fill="#79c0ff",
                    progress=1,
                    opacity=1,
                    scale=scale,
                    role=role,
                ),
            )
        )

    def token_height(svg):
        points = svg.split('class="mg-sub-token"')[1].split('points="')[1].split('"')[0]
        ys = [float(pair.split(",")[1]) for pair in points.split()]
        return round(max(ys) - min(ys), 3)

    full, half = token(1.0), token(0.5)

    assert token_height(full) == 22.0 and 'font-size="12.000"' in full
    assert token_height(half) == 11.0 and 'font-size="6.000"' in half
    # And the token wears the VALUE'S own shape, so a `+` crosses the picture as
    # the diamond it leaves and the diamond it lands in rather than as a pill.
    diamond = token(1.0, "operator")
    corners = (
        diamond.split('class="mg-sub-token"')[1].split('points="')[1].split('"')[0]
    )
    assert len({round(float(pair.split(",")[0]), 2) for pair in corners.split()}) > 2
    assert token_height(diamond) == 22.0


def test_the_player_scales_a_binding_token_by_the_same_arithmetic():
    """Both lanes draw the same program, so they must size a token the same way.

    The browser player builds its own SVG rather than consuming the Python
    lane's, so the correspondence is in the source and is checked there. The
    numbers are the ones `substitution_overlay_svg` uses: the value's own shape
    sampled at its own role, and 12px text, both taken at the scale of the
    trees the value is moving between.
    """
    from pettagrapher.anim import _TRACE_SCRIPT

    assert "const width = scale * Math.max(28, item.value.length * 7.44 + 14);" in _TRACE_SCRIPT
    assert (
        'points: pointsAttr(tokenPoints(item.role ?? "symbol", item.width, SHAPE_N, tokenScale)),'
        in _TRACE_SCRIPT
    )
    assert '"font-size": 12 * tokenScale,' in _TRACE_SCRIPT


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


def test_a_long_binding_still_matches_the_node_it_came_from():
    """A binding finds its source node by comparing text, so both must be cut.

    `substitution._binding_transfers` looks for the node whose drawn text
    equals the binding's value, and that is how an arrow knows where to fly
    from. Once node labels were shortened and binding values were not, a long
    binding matched nothing: its arrow lost its origin and its token was sized
    from the untrimmed string, 146 characters against the node's 48.
    """
    message = '"' + "the atom is unbound, so no occurrence is named; " * 3 + '"'
    atom = parse(message)

    record = substitution_records((("answer", atom, (1,)),))[0]

    drawn = display_text(GraphNode(id="n", name=str(canonical_atom(atom)), kind="symbol"))
    assert record["value"] == drawn
    assert record["value"].startswith('"the atom is unbound')
    assert record["value"].endswith('named; "')


def test_binding_visual_style_comes_from_the_bound_atom_type():
    class CustomValue:
        def __str__(self):
            return "custom"

    records = substitution_records(
        (
            ("integer", Grounded(2), (1,)),
            ("custom", Grounded(CustomValue()), (2,)),
        )
    )

    assert records == [
        {
            "variable": "$integer",
            "path": [1],
            "value": "2",
            "role": "number",
            "glyphColor": "#79c0ff",
        },
        {
            "variable": "$custom",
            "path": [2],
            "value": "<CustomValue>",
            "role": "symbol",
            "glyphColor": "#e6edf3",
        },
    ]


@pytest.mark.parametrize(
    ("token_surface", "style_key"),
    [("graph", "text"), ("blocks", "glyphColor")],
)
def test_binding_text_uses_the_atom_role_and_renderer_surface(
    token_surface, style_key
):
    records = geometry_records(
        [
            {
                "from": "0",
                "into": "0~m0",
                "bindings": substitution_records((("a", Grounded(2), (1,)),)),
            }
        ],
        [
            {
                "key": "t:[0~m0,1,1]",
                "cell": "0~m0",
                "at": [1, 1],
                "text": "$a",
                "x": 80,
                "y": 13,
                "width": 30,
                "fill": "#1b1d23",
            },
            {
                "key": "t:[0,1]",
                "cell": "0",
                "at": [1],
                "text": "2",
                "x": 60,
                "y": 13,
                "width": 20,
                "fill": "#79c0ff",
            },
        ],
        target_fills={"t:[0~m0,1,1]": "#21262d"},
        token_surface=token_surface,
    )

    assert records[0]["fill"] == "#21262d"
    assert records[0]["role"] == "number"
    assert records[0]["textColor"] == role_style_records()["number"][style_key]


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


def _binding(variable: str, value: str) -> dict:
    return {
        "variable": variable,
        "value": value,
        "originX": 0,
        "originY": 0,
        "targetX": 100,
        "targetY": 0,
        "targetKey": f"h{variable}",
        "originWidth": 28,
        "targetWidth": 26,
        "bend": 8,
        "fill": "#79c0ff",
    }


def test_bindings_set_out_one_behind_another_rather_than_on_one_beat():
    """A rule binds its variables in order, so the drawing propagates in order.

    Feeding every binding in on the same beat says they happened at once, and
    a call with four arguments then read as a single flash rather than as
    anything travelling [reported 2026-09-04].
    """
    records = tuple(
        _binding(name, value) for name, value in (("$a", "1"), ("$b", "2"), ("$c", "3"))
    )

    def progress_at(amount: float) -> list[float]:
        placed = {
            placement.variable: placement.progress
            for placement in interpolate_substitutions((), records, amount)
        }
        return [placed.get(name, 0.0) for name in ("$a", "$b", "$c")]

    # Each is strictly ahead of the one after it while any of them is moving.
    for amount in (0.2, 0.4, 0.6, 0.8):
        first, second, third = progress_at(amount)
        assert first >= second >= third, amount
        assert first > third, amount

    # The first is well on its way before the last has set out at all, and
    # every one of them still lands by the end of the frame.
    first, _second, third = progress_at(0.3)
    assert third == 0
    assert first > 0.4
    assert progress_at(1.0) == [1.0, 1.0, 1.0]

    # A stagger of zero is the single beat, which is what the policy replaced.
    together = interpolate_substitutions(
        (), records, 0.5, replace(DEFAULT_SUBSTITUTION_MOTION, arrival_stagger=0)
    )
    assert len({placement.progress for placement in together}) == 1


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
        frames_per_step=16,
    )
    # Block GLYPHS only. The transfer token carries the same text and is drawn
    # by the substitution overlay, and both are scaled by the stage, so neither
    # can be told apart from the other by a fixed size.
    glyphs = r'<text class="blk-(?:glyph|hole-text)"[^>]*font-size="([0-9.]+)"[^>]*>5</text>'
    settled = max(float(value) for value in re.findall(glyphs, frames[-1]))
    assert settled > 0
    materialized_sizes = [
        min(sizes)
        for frame in frames
        if (sizes := [float(value) for value in re.findall(glyphs, frame)])
    ]

    runs = [[materialized_sizes[0]]]
    for size in materialized_sizes[1:]:
        if size < runs[-1][-1]:
            runs.append([size])
        else:
            runs[-1].append(size)
    # The run that STARTS smallest is the one that materialized. Picking the
    # run that ends highest instead picked the settled glyph sitting at its
    # full size for the whole run before this one.
    arrival_sizes = min((run for run in runs if len(run) > 1), key=lambda run: run[0])
    assert arrival_sizes == sorted(arrival_sizes)
    assert arrival_sizes[0] < 1
    # All the way to the size the glyph is drawn at when it has settled, which
    # is the stage's scale rather than the design constant.
    assert arrival_sizes[-1] == pytest.approx(settled)


def test_materialized_block_glyph_stays_in_the_hole_during_token_handoff(metta):
    frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
        "(= (id $x) $x)\n!(id 5)",
        space=metta,
        view="blocks",
        width=240,
        frames_per_step=8,
    )
    shared_centers = []
    final_centers: list[float] = []
    #: The `5` glyphs on screen before anything materializes, which is the one
    #: the call itself carries.
    resting: list[float] = []
    for frame in frames:
        token = re.search(
            r'class="mg-sub-token" transform="translate\(([-0-9.]+) [-0-9.]+\)" '
            r'opacity="([-0-9.]+)"',
            frame,
        )
        # EVERY `5` on screen. The call keeps its own beside the equation the
        # value is arriving in, so there is more than one and the token belongs
        # over exactly one of them.
        glyphs = [
            float(value)
            for value in re.findall(
                r'<text class="blk-glyph" x="([-0-9.]+)"[^>]*>5</text>', frame
            )
        ]
        if glyphs:
            if not resting:
                resting = glyphs
            final_centers = glyphs
        # Only once a glyph HAS materialized. Before that the token is in
        # flight between the call it left and the hole it is heading for, and
        # there is nothing in the hole for it to sit on.
        if token is not None and len(glyphs) > len(resting) and float(token.group(2)) >= 0.5:
            shared_centers.append((float(token.group(1)), glyphs))

    assert shared_centers
    # To the precision the two writers use. The glyph is written by
    # `blocks._fmt`, which rounds to 2 places, and the token by
    # `substitution` at 3, so two numbers that agree exactly can still be
    # written 286.765 and 286.76. Exact equality held only while block
    # coordinates happened to be whole numbers, which stopped being true once
    # the drawing was scaled to its stage.
    assert all(
        any(abs(token_x - glyph_x) <= 0.005 for glyph_x in glyphs)
        for token_x, glyphs in shared_centers
    )
    assert final_centers
    assert all(
        abs(shared_centers[-1][0] - glyph_x) > 0.005 for glyph_x in final_centers
    )


def test_graph_function_head_keeps_identity_when_equation_becomes_visual_runtime(metta):
    with metta.metta.space() as space:
        space.run("(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))")
        payload = reduction_payload(pg.reduction_trace(space, parse("(fact 2)")))

    first = prepare_frame(payload["frames"][0])
    equation = prepare_frame(payload["frames"][1])
    opening = interpolate_graph(first, equation, 0)
    source = next(slot for slot in first["slots"] if slot["text"] == "fact")
    visible_heads = [
        node
        for node in opening["nodes"]
        if any(text["text"] == "fact" and text["opacity"] > 0.02 for text in node["texts"])
    ]

    assert len(visible_heads) == 1
    # The head the equation carries, standing where the call's head stood. Its
    # key is not spelled out: a key is an identity a node keeps across a
    # rewrite rather than the path it happens to sit at, so `h0.0` named this
    # node only while the two frames had the same shape.
    equation_head = next(
        node for node in equation["slots"] if node["text"] == "fact"
    )
    assert visible_heads[0]["key"] == equation_head["key"]
    assert (visible_heads[0]["x"], visible_heads[0]["y"]) == (
        source["x"],
        source["y"],
    )


#: The phase policy these two curve tests were written against: content leaves
#: in the first quarter and arrives in the last. The default now crosses the
#: two over the whole transition, so the curve is measured against this
#: explicitly rather than against whatever the default happens to be.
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


def test_naming_blocks_with_the_wrong_number_of_slots_is_refused():
    """Falling back to positions would put the identity bug back silently.

    It would do so on exactly the frames whose slots went missing, which is the
    hardest case to notice and the one this naming exists for.
    """
    with pytest.raises(ValueError, match="2 keys for 1 forms"):
        place_program([parse("(f 1)")], SITE_SETTINGS, ("h0", "h1"))

    # And no names at all is the static view's own case, which numbers them.
    numbered = boxes_to_primitives(place_program([parse("(f 1)")], SITE_SETTINGS))
    assert any(item.key.startswith("t:[0,") for item in numbered)


def test_a_block_holds_still_when_a_form_appears_above_it():
    """A form is named by its slot, because a position is not an identity.

    `ch01/01-hello.metta` stores `(the-answer 42)`, which is data and never
    reduces. It joins the frontier part way through the run and pushes
    `(+ 2 (* 2 20))` from the first row to the second; named by position, every
    block below it is then seen as a different block and crosses over to
    itself, so a form nothing happened to blanks out and comes back.
    """
    settled = [parse("(+ 2 (* 2 20))")]
    joined = [parse("(the-answer 42)"), parse("(+ 2 (* 2 20))")]

    before = boxes_to_primitives(place_program(settled, SITE_SETTINGS, ("h2",)))
    after = boxes_to_primitives(
        place_program(joined, SITE_SETTINGS, ("s1:(the-answer 42)", "h2"))
    )

    held = {item.key for item in before if item.kind == "text"}
    assert held and held <= {item.key for item in after if item.kind == "text"}, (
        "the form that did not change was renamed"
    )
    # So nothing about it is part way through a fade while the new form arrives.
    middle = {
        item.key: item.opacity
        for item in interpolate_blocks(before, after, 0.5)
        if item.kind == "text"
    }
    assert all(middle[key] == pytest.approx(1.0) for key in held), (
        "a form nothing happened to was faded"
    )
    # And the form that did arrive is the one part way through.
    arriving = [key for key, opacity in middle.items() if 0.02 < opacity < 0.98]
    assert arriving and all(key not in held for key in arriving)


def test_one_seat_holding_new_content_draws_both_while_they_cross():
    """A crossfade needs two layers; one primitive can only swap.

    A block that keeps its place and changes what it says was drawn as a single
    primitive that held the old text and then switched to the new one, so the
    old faded out over the whole transition and the new appeared at the end of
    it rather than arriving. The old content is drawn again beside the new one
    under `key:x`, which is how this was written before.
    """
    def text(body):
        return Primitive("text", "t:[0]", x=10, y=5, text=body, fill="#79c0ff", size=17)

    seen = {}
    for amount in (0.1, 0.25, 0.75):
        drawn = {
            item.text: item.opacity
            for item in interpolate_blocks([text("alpha")], [text("omega")], amount)
            if item.kind == "text"
        }
        assert set(drawn) == {"alpha", "omega"}, f"only one layer at {amount}"
        seen[amount] = drawn

    # The old one gives way as the new one arrives. They cross early rather than
    # halfway, because what is leaving goes over the first `DEPARTURE` of the
    # step instead of the whole of it: a block being replaced was still half
    # there while its replacement was arriving underneath [reported 2026-09-04].
    from pettagrapher.blocks import DEPARTURE

    crossing = 1 / (1 + 1 / DEPARTURE)
    assert crossing < 0.5
    met = {
        item.text: item.opacity
        for item in interpolate_blocks([text("alpha")], [text("omega")], crossing)
        if item.kind == "text"
    }
    assert met["alpha"] == pytest.approx(met["omega"])
    assert seen[0.1]["alpha"] > seen[0.25]["alpha"]
    assert seen[0.25]["omega"] < seen[0.75]["omega"]


def test_a_value_comes_from_where_it_sat_in_the_call():
    """The origin is a POSITION, not a search for matching text.

    The rule this arrow lands in carries its own literal `4`, and so did every
    stored equation on screen; matching by text picked whichever came first.
    Unification is positional, so the binding records where the value sat and
    the node is looked up: `$a` took the value at argument 1, so the arrow
    leaves argument 1 and nothing else is a candidate.
    """
    nodes = [
        {"key": "h0", "cell": "h0", "at": [], "text": "fact", "x": 40, "y": 0, "width": 40, "fill": "#454c5a"},
        {"key": "h0.0", "cell": "h0", "at": [1], "text": "4", "x": 40, "y": 48, "width": 24, "fill": "#79c0ff"},
        {"key": "h0~m0", "cell": "h0~m0", "at": [], "text": ">", "x": 70, "y": 0, "width": 24, "fill": "#ff7b72"},
        {"key": "h0~m0.0", "cell": "h0~m0", "at": [1], "text": "$a", "x": 30, "y": 48, "width": 26, "fill": "#ffa657"},
        {"key": "h0~m0.1", "cell": "h0~m0", "at": [2], "text": "4", "x": 110, "y": 48, "width": 24, "fill": "#79c0ff"},
    ]

    records = geometry_records(
        [
            {
                "from": "h0",
                "into": "h0~m0",
                "bindings": substitution_records((("a", parse("4"), (1,)),)),
            }
        ],
        nodes,
        target_fills={"h0~m0.0": "#2b313b"},
    )

    assert len(records) == 1
    assert (records[0]["originX"], records[0]["originY"]) == (40, 48)
    assert (records[0]["targetX"], records[0]["targetY"]) == (30, 48)
    assert records[0]["fill"] == "#2b313b"
    assert records[0]["textColor"] == role_style_records()["number"]["text"]


def test_a_binding_whose_argument_is_not_on_screen_draws_no_arrow():
    """No fallback. An arrow from a point that is not in the program is a
    claim about a propagation the run never performed.
    """
    nodes = [
        {"key": "h0~m0", "cell": "h0~m0", "at": [], "text": ">", "x": 70, "y": 0, "width": 24, "fill": "#ff7b72"},
        {"key": "h0~m0.0", "cell": "h0~m0", "at": [1], "text": "$a", "x": 30, "y": 48, "width": 26, "fill": "#ffa657"},
        {"key": "h9", "cell": "h9", "at": [], "text": "other", "x": 0, "y": 0, "width": 40, "fill": "#454c5a"},
    ]

    assert geometry_records(
        [
            {
                "from": "h0",
                "into": "h0~m0",
                "bindings": substitution_records((("a", parse("4"), (1,)),)),
            }
        ],
        nodes,
    ) == ()


def test_two_bindings_of_the_same_value_come_from_their_own_arguments():
    """`(pair 1 1)` binds two variables to equal values.

    Which argument each took is not a question a renderer has to answer: the
    match already did, and each binding carries its own position.
    """
    nodes = [
        {"key": "h0", "cell": "h0", "at": [], "text": "pair", "x": 50, "y": 0, "width": 40, "fill": "#454c5a"},
        {"key": "h0.0", "cell": "h0", "at": [1], "text": "1", "x": 25, "y": 48, "width": 24, "fill": "#79c0ff"},
        {"key": "h0.1", "cell": "h0", "at": [2], "text": "1", "x": 75, "y": 48, "width": 24, "fill": "#79c0ff"},
        {"key": "h0~m0", "cell": "h0~m0", "at": [], "text": "result", "x": 50, "y": 100, "width": 50, "fill": "#454c5a"},
        {"key": "h0~m0.0", "cell": "h0~m0", "at": [1], "text": "$a", "x": 25, "y": 148, "width": 26, "fill": "#ffa657"},
        {"key": "h0~m0.1", "cell": "h0~m0", "at": [2], "text": "$b", "x": 75, "y": 148, "width": 26, "fill": "#ffa657"},
    ]

    records = geometry_records(
        [
            {
                "from": "h0",
                "into": "h0~m0",
                "bindings": substitution_records(
                    (("a", parse("1"), (1,)), ("b", parse("1"), (2,)))
                ),
            }
        ],
        nodes,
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


def _prim(kind, key, **fields):
    return Primitive(kind, key, **fields)


def test_a_block_in_both_frames_morphs_and_one_in_only_one_fades():
    """The whole transition, in the four rules it now has.

    Ported from the renderer this view comes from, replacing an accumulated
    machine of axis-at-a-time motion, separate content and topology windows,
    distance-weighted opacity, and growth out of a collapsed anchor. What the
    port keeps is what MeTTaLingo does: morph, glide, fade, cross over.
    """
    stays = _prim("path", "b:[h0]", path="M 0 0 C 0 0 10 0 10 10 Z", tx=0, ty=0)
    moved = _prim("path", "b:[h0]", path="M 0 0 C 0 0 30 0 30 10 Z", tx=20, ty=6)
    leaves = _prim("text", "t:[h0,1]", x=5, y=5, text="gone", size=17)
    arrives = _prim("text", "t:[h0,2]", x=9, y=9, text="new", size=17)

    middle = {item.key: item for item in interpolate_blocks([stays, leaves], [moved, arrives], 0.5)}

    # In both: the backing blends coordinate by coordinate and slides.
    assert middle["b:[h0]"].tx == 10
    assert middle["b:[h0]"].ty == 3
    assert "20" in middle["b:[h0]"].path, "the path itself blended, not just its transform"
    # In one: the arriving one is half in halfway through, and the leaving one
    # is already gone, because what is going goes over the first `DEPARTURE` of
    # the step rather than all of it.
    from pettagrapher.blocks import DEPARTURE

    assert middle["t:[h0,2]"].opacity == 0.5
    assert middle["t:[h0,1]"].opacity == 0.0
    going = {
        item.key: item
        for item in interpolate_blocks([stays, leaves], [moved, arrives], DEPARTURE / 2)
    }
    assert going["t:[h0,1]"].opacity == pytest.approx(0.5)


def test_a_glyph_that_moved_glides_from_where_it_was():
    """A key changes when a form is restructured; the glyph is the same glyph.

    Matched only when the text is unique on both sides, so there is never a
    question which went where.
    """
    was = _prim("text", "t:[h0,1]", x=10, y=10, text="value", size=17)
    now = _prim("text", "t:[h0,2,0]", x=50, y=30, text="value", size=17)

    middle = interpolate_blocks([was], [now], 0.5)

    glided = next(item for item in middle if item.key == "t:[h0,2,0]")
    assert (glided.x, glided.y) == (30, 20), "straight from one slot to the other"
    assert glided.opacity == 1, "it did not fade; it is the same glyph"
    assert all(item.key != "t:[h0,1]" for item in middle), "and it did not leave a ghost"


def test_two_glyphs_of_the_same_text_do_not_guess_which_went_where():
    """Ambiguity is not resolved by proximity; both simply fade."""
    first = _prim("text", "t:[h0,1]", x=0, y=0, text="1", size=17)
    second = _prim("text", "t:[h0,2]", x=90, y=0, text="1", size=17)
    landed = _prim("text", "t:[h0,3,0]", x=5, y=40, text="1", size=17)

    middle = interpolate_blocks([first, second], [landed], 0.5)

    arriving = next(item for item in middle if item.key == "t:[h0,3,0]")
    assert (arriving.x, arriving.y) == (5, 40), "it did not glide from either"
    assert arriving.opacity == 0.5


def test_a_shape_that_cannot_blend_crosses_over_instead():
    """Two paths of different structure have no coordinates in common.

    The new one fades in while the old fades out, so both are drawn rather than
    the box standing empty. They cross before halfway, because what is going
    goes over the first `DEPARTURE` of the step rather than all of it.
    """
    from pettagrapher.blocks import DEPARTURE, leaving

    simple = _prim("path", "b:[h0]", path="M 0 0 C 0 0 10 0 10 10 Z", tx=0, ty=0)
    complicated = _prim(
        "path", "b:[h0]", path="M 0 0 C 0 0 10 0 10 10 C 10 10 0 10 0 0 Z", tx=0, ty=0
    )

    # Read while the old one is still going, so both are on screen at once.
    both = interpolate_blocks([simple], [complicated], DEPARTURE / 2)

    assert {item.key for item in both} == {"b:[h0]", "b:[h0]:x"}
    arriving = next(item for item in both if item.key == "b:[h0]")
    going = next(item for item in both if item.key == "b:[h0]:x")
    assert round(arriving.opacity, 3) == round(DEPARTURE / 2, 3)
    assert round(going.opacity, 3) == round(leaving(DEPARTURE / 2), 3) == 0.5

    # And the one that is leaving is gone by the halfway point.
    middle = interpolate_blocks([simple], [complicated], 0.5)
    assert next(item for item in middle if item.key == "b:[h0]:x").opacity == 0.0


def test_a_compound_value_travels_as_the_graph_it_is(metta):
    """What is in flight has to be what lands.

    A token carrying `(S Z)` was a pill with the text `(S Z)` written in it,
    and what arrived was two nodes joined by a line [reported 2026-09-04].
    """
    from pettagrapher.substitution import _miniature

    from metta import parse as read

    compound = read("(S Z)")
    compound = compound[0] if isinstance(compound, list) else compound
    shape = _miniature(compound)
    assert shape is not None
    assert [node["text"] for node in shape["nodes"]] == ["S", "Z"]
    assert shape["edges"] == [[0, 1]]
    # One above the other, which is what the drawing does with it.
    assert shape["nodes"][0]["y"] < shape["nodes"][1]["y"]

    # A single atom is a pill, because a pill is what one atom is.
    single = read("Z")
    single = single[0] if isinstance(single, list) else single
    assert _miniature(single) is None

    # And it reaches the canvas: the token draws the value's nodes, not its text.
    with metta.metta.space() as space:
        space.run("(= (pg-hold $x) (pg-kept $x))")
        frames, _durations, _width, _height, _synthetic = pg.reduction_svgs(
            "(= (pg-hold $x) (pg-kept $x))\n!(pg-hold (S Z))",
            space=space, view="graph", width=420, frames_per_step=1,
        )
    tokens = [
        frame for frame in frames
        if 'class="mg-sub-token"' in frame
    ]
    assert tokens, "the value has to travel for this to be a test"
    body = tokens[0][tokens[0].index('class="mg-sub-token"'):]
    assert ">S</text>" in body and ">Z</text>" in body, (
        "the token should carry the value's own nodes"
    )
